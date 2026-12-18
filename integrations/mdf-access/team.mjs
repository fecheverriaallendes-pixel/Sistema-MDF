import {session} from './identity.mjs'
import {publicItem} from './catalog.mjs'
import {randomUUID} from 'node:crypto'

const sales=['catalogo','ventas','registrar']
const warehouse=['stock','pedidos','preparar']
const dispatch=['stock','despachos','despachar']
const support=['casos','comentar']
const permissions=new Map([
 ['Vendedor',sales],['Jefe de Bodega',warehouse],['Encargado de Despacho',dispatch],
 ['Post-Venta',support],['Administrador',[...new Set([...sales,...warehouse,...dispatch,...support])]]
])
function requireOk(valid){if(!valid)throw Error('Operación no permitida')}
export async function actor(auth,token){
 const decoded=await auth.verifyIdToken(token,true)
 const user=session(decoded.uid,decoded)
 const account=await auth.getUser(user.uid)
 const c=account.customClaims
 requireOk(!account.disabled&&account.uid===user.uid&&user.uid==='mdf-'+user.id&&
  c?.mdfStaff===true&&c.mdfId===user.id&&c.mdfRole===user.rol&&c.mdfName===user.nombre&&
  c.mdfMaster===decoded.mdfMaster)
 return user
}
export function allowed(role){return [...(permissions.get(role)||[])]}
const pick=(d,keys)=>Object.fromEntries(keys.filter(k=>['string','number','boolean'].includes(typeof d[k])).map(k=>[k,d[k]]))
const idOK=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(id)
const words=(value,n)=>typeof value==='string'&&value.trim().length>0&&value.length<=n
export async function team(auth,db,token,input){
 // Demo operations must not write to the live project.
 requireOk(process.env.FIRESTORE_EMULATOR_HOST==='127.0.0.1:8086'&&process.env.GCLOUD_PROJECT==='demo-mdf-access')
 const user=await actor(auth,token)
 const actions=allowed(user.rol)
 const action=input?.action
 requireOk(actions.length&&input&&Object.getPrototypeOf(input)===Object.prototype)
 if(action==='perfil')return {role:user.rol,actions}
 requireOk(actions.includes(action))
 const stock=db.collection('stock'),orders=db.collection('sales'),cases=db.collection('incidents')
 if(action==='catalogo'||action==='stock'){
   const docs=(await stock.get()).docs
   if(action==='catalogo')return docs.map(d=>publicItem(d.data())).filter(Boolean)
   return docs.map(d=>pick(d.data(),['codigo','tipo','stockActual','unidad']))
 }
 if(['ventas','despachos','pedidos'].includes(action)){
   const query=user.rol==='Vendedor'?orders.where('vendedorUid','==',user.uid):orders
   const keys=action==='pedidos'?['numeroVenta','codigoFardo','cantidad','estadoDespacho']:action==='ventas'?['numeroVenta','cliente','cantidad','total','estadoPago','codigoFardo']:['numeroVenta','cliente','telefono','direccion','agencia','estadoDespacho','codigoFardo','cantidad']
   return (await query.limit(100).get()).docs.filter(d=>action!=='pedidos'||(!d.data().preparadoPor&&d.data().estadoDespacho==='En Preparación')).map(d=>({id:d.id,...pick(d.data(),keys)}))
 }
 if(action==='casos')return (await cases.limit(100).get()).docs.map(d=>({id:d.id,...pick(d.data(),['codigoCaso','cliente','telefono','motivo','estado'])}))
 requireOk(idOK(input.id)|| (action!=='registrar'&&typeof input.id==='string'&&/^[A-Za-z0-9_-]{91,190}$/.test(input.id)))
 if(action==='registrar'){
   const {codigo,cantidad,cliente,id}=input
   requireOk(typeof codigo==='string'&&/^MDF-[A-Z0-9-]+$/.test(codigo)&&Number.isSafeInteger(cantidad)&&cantidad>0&&words(cliente,120))
   const ref=orders.doc(user.uid+'_'+id)
   return db.runTransaction(async tx=>{
     const previous=await tx.get(ref)
     if(previous.exists){
       const old=previous.data()
       requireOk(old.vendedorUid===user.uid&&old.codigoFardo===codigo&&old.cantidad===cantidad&&old.cliente===cliente)
       return {id:ref.id,duplicate:true}
     }
     const matches=await tx.get(stock.where('codigo','==',codigo).limit(2))
     requireOk(matches.size===1)
     const doc=matches.docs[0],product=publicItem(doc.data())
     requireOk(product&&product.stockActual>=cantidad&&!['MDF-1191','MDF-1183'].includes(codigo))
     const total=cantidad*product.precioSugerido
     requireOk(Number.isSafeInteger(total))
     const remaining=product.stockActual-cantidad
     tx.update(doc.ref,{stockActual:remaining,disponible:remaining>0})
     tx.create(ref,{vendedorUid:user.uid,vendedor:user.nombre,cliente,codigoFardo:codigo,cantidad,total,valorUnitario:product.precioSugerido,estadoPago:'Pendiente',estadoDespacho:'En Preparación',timestamp:new Date().toISOString()})
     return {id:ref.id,total}
   })
 }
 if(action==='comentar'){
   requireOk(words(input.text,800))
   const ref=cases.doc(input.id)
   return db.runTransaction(async tx=>{
     const doc=await tx.get(ref)
     requireOk(doc.exists&&doc.data().estado!=='Cerrado')
     const now=new Date().toISOString()
     tx.update(ref,{updatedAt:now,comments:[...(doc.data().comments||[]),{id:randomUUID(),timestamp:now,user:user.nombre,text:input.text.trim()}]})
     return {ok:true}
   })
 }
 requireOk(action==='preparar'||action==='despachar')
 const ref=orders.doc(input.id)
 return db.runTransaction(async tx=>{
   const doc=await tx.get(ref)
   requireOk(doc.exists)
   const row=doc.data()
   if(action==='preparar'){
     requireOk(row.estadoDespacho==='En Preparación'&&!row.preparadoPor)
     tx.update(ref,{preparadoPor:user.uid})
   }else{
     requireOk(row.estadoDespacho==='En Preparación'&&row.preparadoPor&&row.estadoPago==='Pagado'&&row.tipoDespacho==='Domicilio')
     tx.update(ref,{estadoDespacho:'En Ruta',despachadoPor:user.uid})
   }
   return {ok:true}
 })
}
