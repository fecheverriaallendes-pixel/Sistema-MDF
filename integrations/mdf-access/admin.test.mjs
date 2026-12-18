import test from 'node:test'
import assert from 'node:assert/strict'
import {manage} from './admin.mjs'
const cfg={owner:'mdf-owner',protectedIds:['mdf-backup'],enabled:true}
const input={action:'reset',uid:'mdf-staff',name:'Prueba',password:crypto.randomUUID()}
function fixture(overrides={}){
 const changes=[]
 const getUser=async uid=>({uid,customClaims:{mdfId:uid.slice(4),mdfStaff:true,mdfName:'Prueba',mdfRole:uid==='mdf-staff'?'Vendedor':'Administrador'}})
 const auth={verifyIdToken:async(_,check)=>{
   assert.equal(check,true)
   return {uid:cfg.owner,mdfStaff:true,mdfRole:'Administrador',firebase:{sign_in_provider:'password'},auth_time:990,...overrides}
 },getUser,updateUser:async(uid,fields)=>changes.push([uid,Object.keys(fields)]),revokeRefreshTokens:async uid=>changes.push(uid)}
 return {auth,changes,run:(body=input,config=cfg)=>manage(auth,config,'test',body,1000)}
}
test('primero verifica sin autorizar cambios',async()=>{
 const f=fixture(),config={...cfg,enabled:false}
 assert.deepEqual(await f.run({action:'verify'},config),{verified:true})
 await assert.rejects(f.run(input,config))
 assert.deepEqual(f.changes,[])
})
test('protege dueño, maestro, respaldo y administradores',async()=>{
 const f=fixture()
 for(const uid of [cfg.owner,'mdf-master','mdf-backup','mdf-admin2']) await assert.rejects(f.run({...input,uid}))
 assert.deepEqual(f.changes,[])
})
test('no confía en sesión vieja, anónima, otro usuario ni rol local',async()=>{
 for(const override of [{auth_time:400},{firebase:{sign_in_provider:'anonymous'}},{uid:'mdf-other'},{mdfRole:'Vendedor'}]){
   const f=fixture(override)
   await assert.rejects(f.run())
   assert.equal(f.changes.length,0)
 }
})
test('rechaza cambio de identidad, nombre distinto y clave corta',async()=>{
 const f=fixture()
 for(const patch of [{uid:'unknown'},{name:'Otro'},{password:'1234'}])await assert.rejects(f.run({...input,...patch}))
 assert.equal(f.changes.length,0)
})
test('sólo cambia clave del trabajador y revoca sesiones',async()=>{
 const f=fixture()
 assert.deepEqual(await f.run(),{changed:true,reviewSessions:false})
 assert.deepEqual(f.changes,[[input.uid,['password']],input.uid])
})
test('si falla revocación informa el cambio sin repetirlo',async()=>{
 const f=fixture()
 f.auth.revokeRefreshTokens=async()=>{throw Error()}
 assert.deepEqual(await f.run(),{changed:true,reviewSessions:true})
 assert.equal(f.changes.length,1)
})
