import test from 'node:test'
import assert from 'node:assert/strict'
import {alias,session} from './identity.mjs'
import {provision} from './provision.mjs'
import {publicItem,saleItem} from './catalog.mjs'
test('alias estable y sin correo personal',async()=>{
 assert.equal(await alias('  Ana   Pérez '),await alias('ANA PÉREZ'))
 assert.notEqual(await alias('Ana Pérez'),await alias('Ana Perez'))
 await assert.rejects(alias(' '))
})
test('sesión sin permisos, anónima o con rol inválido denegada',()=>{
 const claims={firebase:{sign_in_provider:'password'},mdfStaff:true,mdfRole:'Vendedor',mdfId:'7',mdfName:'Ana'}
 assert.equal(session('uid',claims).rol,'Vendedor')
 for(const change of [{mdfStaff:false},{firebase:{sign_in_provider:'anonymous'}},{mdfRole:'unknown'}])
   assert.throws(()=>session('uid',{...claims,...change}))
})
test('no habilitar cuenta si falló la asignación de permisos',async()=>{
 const calls=[]
 const auth={createUser:async data=>calls.push(data.disabled),setCustomUserClaims:async()=>{throw Error('mock')},updateUser:async()=>calls.push(false)}
 const row={id:'7',role:'Vendedor',name:'Ana'}
 await assert.rejects(provision(auth,row,'1234'))
 await assert.rejects(provision(auth,row,crypto.randomUUID()))
 assert.deepEqual(calls,[true])
})
test('no copiar costos, datos privados, campos nuevos o anidados',()=>{
 const r={codigo:'MDF-123',tipo:'Prueba',precioSugerido:250000,stockActual:1}
 assert.deepEqual(publicItem({...r,precioCosto:12,usuario:'a',tallas:{otro:2}}),{...r,id:r.codigo})
 assert.equal(publicItem({...r,stockActual:0}),null)
 assert.equal(publicItem({...r,precioSugerido:250}),null)
})
import {team} from './team.mjs'
test('el módulo de ventas carga y rechaza una ejecución fuera del emulador',async()=>{
  assert.equal(typeof team,'function')
  await assert.rejects(team(null,null,null,{action:'registrar'}))
})
test('protecciones también aplican al catálogo de lectura',()=>{
  for(const [codigo,precioSugerido,unidad] of [['MDF-1183',250000,'FARDO'],['MDF-1191',150000,'FARDO'],['MDF-466',6000,'PIEZA']]){
    const row={tipo:'Lote',codigo,precioSugerido,unidad,stockActual:1}
    assert.ok(publicItem(row))
    assert.equal(publicItem({...row,precioSugerido:precioSugerido/10}),null)
    assert.equal(saleItem({...row,disponible:false}),null)
    assert.equal(publicItem({...row,stockActual:0,disponible:true}),null)
  }
})
test('catálogo público por saldo, indicador interno separado',()=>{
 for(const codigo of ['MDF-641','MDF-870','MDF-123']){
  const row={codigo,stockActual:1,disponible:false,tipo:'Prueba',precioSugerido:140000}
  assert.equal(publicItem(row).stockActual,1)
  assert.equal(saleItem(row),null)
  assert.equal(publicItem({...row,stockActual:0,disponible:true}),null)
  assert.equal('disponible' in publicItem(row),false)
 }
})
