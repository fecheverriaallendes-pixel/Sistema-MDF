import {createHash} from 'node:crypto'
import {publicItem} from './catalog.mjs'
import {held} from '../mdf-sync/rules.mjs'
function check(ok){if(!ok)throw Error('Revisar datos o disponibilidad')}
export async function sale(db,user,input){
 check(process.env.GCLOUD_PROJECT==='demo-mdf-access'&&process.env.FIRESTORE_EMULATOR_HOST==='127.0.0.1:8086')
 const raw=input.items??[{codigoFardo:input.codigo,cantidad:input.cantidad}]
 check(Array.isArray(raw)&&raw.length>0&&raw.length<=40)
 const lines=new Map()
 for(const item of raw){
   const {codigoFardo:sku,cantidad,valorUnitario}=item
   check(typeof sku==='string'&&/^MDF-[A-Z0-9-]{1,50}$/.test(sku)&&!held.has(sku))
   check(Number.isSafeInteger(cantidad)&&cantidad>0&&cantidad<=10000)
   const last=lines.get(sku)
   check(!last||last.valorUnitario===valorUnitario)
   lines.set(sku,{codigoFardo:sku,cantidad:cantidad+(last?.cantidad||0),valorUnitario})
 }
 const values={}
 for(const k of ['cliente','telefono','direccion','rut','agencia','tipoDespacho','observaciones']){
   const s=input[k]??''
   check(typeof s==='string'&&s.length<=(k==='observaciones'?600:180))
   values[k]=s.trim()
 }
 check(values.cliente&&['','Retiro en Bodega','Agencia','Domicilio'].includes(values.tipoDespacho))
 const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex')
 const tipoVenta=input.tipoVenta??(lines.size>1?'Nota de Venta':'Normal')
 check(['Nota de Venta','Live TikTok','Normal'].includes(tipoVenta))
 const signature=hash([values,tipoVenta,Array.from(lines.values())])
 const ref=db.collection('sales').doc(hash([user.uid,input.id]))
 const counter=db.doc('config/sales_counter')
 return db.runTransaction(async tx=>{
   const old=await tx.get(ref)
   if(old.exists){
     check(old.data().vendedorUid===user.uid&&old.data().signature===signature)
     return {id:ref.id,numeroVenta:old.data().numeroVenta,total:old.data().total,duplicate:true}
   }
   const current=await tx.get(counter)
   const latest=await tx.get(db.collection('sales').orderBy('numeroVenta','desc').limit(1))
   const numeroVenta=Math.max(current.data()?.lastSaleNumber??0,latest.docs[0]?.data().numeroVenta??0)+1
   check(Number.isSafeInteger(numeroVenta)&&numeroVenta>0)
   const updates=[],items=[]
   let total=0
   for(const line of lines.values()){
     const {codigoFardo,cantidad}=line
     const snapshot=await tx.get(db.collection('stock').where('codigo','==',codigoFardo).limit(2))
     check(snapshot.size===1)
     const doc=snapshot.docs[0],item=publicItem(doc.data())
     check(item&&cantidad<=item.stockActual)
     const valorUnitario=item.precioSugerido
     check(line.valorUnitario===undefined||line.valorUnitario===valorUnitario)
     total+=valorUnitario*cantidad
     check(Number.isSafeInteger(total))
     items.push({codigoFardo,cantidad,valorUnitario})
     updates.push([doc.ref,item.stockActual-cantidad])
   }
   const timestamp=new Date().toISOString()
   const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago',dateStyle:'short',timeStyle:'medium'}).format(new Date(timestamp))
   const [fecha,hora]=date.split(' ')
   for(const [doc,stockActual] of updates)tx.update(doc,{stockActual,disponible:stockActual>0})
   tx.set(counter,{lastSaleNumber:numeroVenta},{merge:true})
   tx.create(ref,{...values,...(items.length===1?items[0]:{}),id:ref.id,numeroVenta,signature,
     items,total,fecha,hora,timestamp,tipoVenta,
     vendedorUid:user.uid,vendedor:user.nombre,status:'Pendiente',enviado:false,
     estadoDespacho:'En Preparación',estadoPago:'Pendiente'})
   return {id:ref.id,total,numeroVenta}
 })
}
