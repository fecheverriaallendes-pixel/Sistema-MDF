import assert from 'node:assert/strict'
import {initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {getAuth} from 'firebase-admin/auth'
import {initializeApp as app} from 'firebase/app'
import {initializeAuth,inMemoryPersistence,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth'
import {provision} from './provision.mjs'
import {alias} from './identity.mjs'
import {team} from './team.mjs'
import {manage} from './admin.mjs'
const projectId='demo-mdf-access'
assert.equal(process.env.GCLOUD_PROJECT,projectId)
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8086')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
const server=initializeApp({projectId}),db=getFirestore(server),auth=getAuth(server)
async function create(id,role){
 const name='Demo '+id, key=crypto.randomUUID()+'!A7'
 await provision(auth,{id,name,role},key)
 const client=initializeAuth(app({projectId,apiKey:'demo-only'},id),{persistence:inMemoryPersistence})
 connectAuthEmulator(client,'http://127.0.0.1:9099',{disableWarnings:true})
 const {user}=await signInWithEmailAndPassword(client,await alias(name),key)
 const token=await user.getIdToken()
 await assert.rejects(manage(auth,{owner:'mdf-master',protectedIds:[],enabled:true},token,{action:'list'}))
 return (action,data={})=>team(auth,db,token,{action,...data})
}
const sell=await create('seller','Vendedor'),other=await create('other','Vendedor')
const pack=await create('warehouse','Jefe de Bodega'),dispatch=await create('delivery','Encargado de Despacho')
const support=await create('support','Post-Venta')
const noRole=await create('other2','Otro Personal')
await assert.rejects(noRole('perfil'))
const item=db.doc('stock/one')
await item.set({codigo:'MDF-500',tipo:'Lote demo',stockActual:3,precioSugerido:120000,precioCosto:27000})
const sale={id:'demo',codigo:'MDF-500',cantidad:2,cliente:'Cliente ficticio',total:1,rol:'Administrador'}
const {id,total}=await sell('registrar',sale)
assert.equal(total,240000)
assert.equal((await sell('registrar',sale)).duplicate,true)
await assert.rejects(sell('registrar',{...sale,cantidad:1}))
await assert.rejects(other('registrar',sale))
assert.equal((await item.get()).data().stockActual,1)
assert.equal((await other('ventas')).length,0)
assert.equal((await sell('ventas')).length,1)
assert.equal('precioCosto' in (await sell('catalogo'))[0],false)
console.log('OK: ventas propias, precio de servidor, stock y reintento')
for(const call of [sell,other,pack,dispatch,support]){
 for(const action of ['config','personal','sueldos','cambiarClave','editarPrecio','pagar'])await assert.rejects(call(action,{id,rol:'Administrador'}))
}
for(const call of [sell,dispatch,support])await assert.rejects(call('preparar',{id}))
for(const call of [sell,pack,support])await assert.rejects(call('despachar',{id}))
for(const call of [sell,pack,dispatch])await assert.rejects(call('casos'))
assert.equal('precioCosto' in (await pack('stock'))[0],false)
assert.equal('total' in (await dispatch('despachos'))[0],false)
await assert.rejects(dispatch('despachar',{id}))
await pack('preparar',{id})
await assert.rejects(dispatch('despachar',{id}))
await db.doc('sales/'+id).update({tipoDespacho:'Domicilio',estadoPago:'Pagado'})
await dispatch('despachar',{id})
await assert.rejects(dispatch('despachar',{id}))
assert.equal((await db.doc('sales/'+id).get()).data().estadoDespacho,'En Ruta')
console.log('OK: preparación y despacho por perfiles distintos, sin editar pagos')
await db.doc('incidents/case').set({estado:'Nuevo',couponValue:9000,comments:[]})
await support('comentar',{id:'case',text:'Revisado',couponValue:100})
const doc=(await db.doc('incidents/case').get()).data()
assert.equal(doc.couponValue,9000)
assert.equal(doc.comments[0].user,'Demo support')
assert.equal('couponValue' in (await support('casos'))[0],false)
await auth.setCustomUserClaims('mdf-support',{mdfStaff:false})
await assert.rejects(support('casos'))
console.log('OK: posventa, permisos retirados, protección del Maestro y datos privados')
const second=db.doc('stock/two')
await second.set({codigo:'MDF-600',tipo:'Prueba B',precioSugerido:90000,stockActual:2})
const note={id:'nota',cliente:'Demo',items:[{codigoFardo:'MDF-600',cantidad:1},{codigoFardo:'MDF-500',cantidad:2}]}
await assert.rejects(sell('registrar',note))
assert.equal((await second.get()).data().stockActual,2)
note.items[1].cantidad=1
note.items[0].valorUnitario=90
await assert.rejects(sell('registrar',note))
note.items[0].valorUnitario=90000
const result=await sell('registrar',note)
assert.equal(result.total,210000)
assert.equal(result.numeroVenta,2)
assert.equal((await sell('registrar',note)).duplicate,true)
assert.equal((await item.get()).data().stockActual,0)
assert.equal((await second.get()).data().stockActual,1)
assert.equal((await db.doc('config/sales_counter').get()).data().lastSaleNumber,2)
console.log('OK: nota de dos artículos, bloqueo por stock y precio, numeración y reintento')
const protectedRow=db.doc('stock/protected')
await protectedRow.set({codigo:'MDF-1183',tipo:'Demo',stockActual:1,precioSugerido:25000,disponible:true})
const last={id:'ultimo',cliente:'Demo',codigo:'MDF-1183',cantidad:1}
await assert.rejects(sell('registrar',last))
await protectedRow.update({precioSugerido:250000})
const attempts=await Promise.allSettled([sell('registrar',last),other('registrar',last)])
assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1)
const winner=attempts[0].status==='fulfilled'?sell:other
assert.equal((await winner('registrar',last)).duplicate,true)
const final=(await protectedRow.get()).data()
assert.equal(final.stockActual,0)
assert.equal(final.disponible,false)
assert.equal((await db.doc('config/sales_counter').get()).data().lastSaleNumber,3)
console.log('OK: precio protegido, dos vendedores para una unidad y reintento')
import {readiness} from './readiness.mjs'
import {provisionMaster} from './provision.mjs'
await provisionMaster(auth,crypto.randomUUID()+'A!2')
await provision(auth,{id:'backup',name:'ADMINISTRADOR RESPALDO',role:'Administrador'},crypto.randomUUID()+'B!3')
for(const [name,extra] of [['seller',{}],['unknown',{}],['nomina',{soloNomina:true}],['inactive',{activo:false}]]){
 await db.doc('staff/'+name).set({nombre:'Nunca mostrar',rol:'Vendedor',tieneAccesoSistema:true,...extra})
}
await db.doc('stock/zero').set({stockActual:0,disponible:true})
await db.doc('stock/hold').set({stockActual:1,disponible:false})
const summary=await readiness(db,auth)
assert.equal(summary['Maestro habilitado'],'sí')
assert.equal(summary['Respaldo habilitado'],'sí')
assert.equal(summary.Vendedor,2)
assert.equal(summary['Sin coincidencia de ID y rol'],1)
assert.equal(summary['Saldo cero marcado disponible'],1)
assert.equal(summary['Saldo positivo marcado no disponible'],1)
assert.ok(!JSON.stringify(summary).includes('Nunca mostrar'))
console.log('OK: diagnóstico de equipo y disponibilidad sin datos personales')
import {receive} from '../mdf-sync/orders.mjs'
import {catalog} from './catalog-server.mjs'
const special=['MDF-641','MDF-870']
for(const codigo of special){
 await db.doc('stock/'+codigo).set({codigo,tipo:'Demo',stockActual:1,disponible:false,precioSugerido:140000})
}
const visible=await catalog(db)
for(const codigo of special){
 assert.ok(visible.some(r=>r.codigo===codigo))
 assert.ok(!(await sell('catalogo')).some(r=>r.codigo===codigo))
 await assert.rejects(sell('registrar',{id:'check-'+codigo,cliente:'Demo',codigo,cantidad:1}))
}
const order={id:223344,financial_status:'paid',line_items:[...special,'MDF-600'].map(sku=>({sku,quantity:1}))}
assert.equal(await receive(db,order),'manual-review')
assert.equal(await receive(db,order),'duplicate')
assert.equal((await second.get()).data().stockActual,0)
assert.deepEqual((await db.doc('mdfSyncOrders/223344').get()).data().manualReview,{'MDF-641':1,'MDF-870':1})
for(const codigo of special){
 const data=(await db.doc('stock/'+codigo).get()).data()
 assert.equal(data.stockActual,1)
 assert.equal(data.disponible,false)
}
console.log('OK: consulta pública, excepciones, pedido mixto y reintento')
await db.terminate()
