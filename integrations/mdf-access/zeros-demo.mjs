import assert from 'node:assert/strict'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {scan,applyZeros} from './zero-stock.mjs'
assert.equal(process.env.GCLOUD_PROJECT,'demo-mdf-access')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8086')
const app=initializeApp({projectId:'demo-mdf-access'})
const db=getFirestore(app)
try{
 const s=db.collection('stock'),batch=db.batch()
 for(let i=0;i<245;i++)batch.create(s.doc(String(i)),{
  codigo:'MDF-'+(i===244?243:i),stockActual:i===240?1:0,disponible:i!==240&&i!==241,precioSugerido:150000
 })
 await batch.commit()
 const a=await scan(db)
 assert.equal(a.zeros.length,241)
 await assert.rejects(applyZeros(db,a.zeros))
 await s.doc('242').delete()
 const b=await scan(db)
 assert.equal(b.skipped,2)
 assert.equal(b.zeros.length,240)
 assert.deepEqual(b.held,[{codigo:'MDF-240',saldo:1}])
 await s.doc('0').update({stockActual:3})
 await assert.rejects(applyZeros(db,b.zeros))
 const c=await scan(db)
 assert.equal(c.zeros.length,239)
 console.log('OK: reposición concurrente bloquea todo el lote')
 await s.doc('0').update({stockActual:0})
 await applyZeros(db,(await scan(db)).zeros)
 const end=await scan(db)
 assert.equal(end.zeros.length,0)
 assert.deepEqual(end.held,b.held)
 for(const d of (await s.get()).docs){
   assert.equal(d.data().stockActual,d.id==='240'?1:0)
   assert.equal(d.data().precioSugerido,150000)
   assert.equal(d.data().disponible,Number(d.id)>=243)
 }
 console.log('OK: 240 agotados, sin cambiar saldos, precios, duplicados ni bloqueos con saldo positivo')
}finally{await deleteApp(app)}
