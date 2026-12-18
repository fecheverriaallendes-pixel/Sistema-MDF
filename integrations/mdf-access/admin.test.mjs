import test from 'node:test'
import assert from 'node:assert/strict'
import {manage} from './admin.mjs'
const cfg={owner:'mdf-master',protectedIds:['mdf-backup'],enabled:true}
const input={action:'reset',uid:'mdf-staff',name:'Prueba',password:crypto.randomUUID()}
function fixture(overrides={}){
 const changes=[]
 const getUser=async uid=>({uid,customClaims:{mdfId:uid.slice(4),mdfStaff:true,mdfName:uid===cfg.owner?'ADMINISTRADOR MAESTRO':'Prueba',mdfMaster:uid===cfg.owner,mdfRole:uid==='mdf-staff'?'Vendedor':'Administrador'}})
 const auth={verifyIdToken:async(_,check)=>{
   assert.equal(check,true)
   return {uid:cfg.owner,mdfId:'master',mdfMaster:true,mdfName:'ADMINISTRADOR MAESTRO',mdfStaff:true,mdfRole:'Administrador',firebase:{sign_in_provider:'password'},auth_time:990,...overrides}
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
import {provisionMaster,provision} from './provision.mjs'
import {session} from './identity.mjs'
test('el alta normal nunca puede crear la identidad maestra',async()=>{
 for(const user of [{name:'Otro',id:'master'},{name:' Administrador  Maestro ',id:'2'}])
  await assert.rejects(provision({}, {...user,role:'Administrador'},crypto.randomUUID()),/reservada/)
})
test('alta maestra aislada y sin sobrescribir cuentas existentes',async()=>{
 const calls=[]
 const password=crypto.randomUUID()
 const auth={createUser:async u=>{assert.equal(u.disabled,true);calls.push(u.uid)},
 setCustomUserClaims:async(uid,c)=>calls.push(session(uid,{...c,firebase:{sign_in_provider:'password'}}).isMaster),
 updateUser:async(uid,u)=>calls.push(u.disabled)}
 await provisionMaster(auth,password)
 assert.deepEqual(calls,['mdf-master',true,false])
 auth.createUser=async()=>{throw Error('duplicado')}
 await assert.rejects(provisionMaster(auth,password),/duplicado/)
 assert.equal(calls.length,3)
})
test('una cuenta administradora normal no reemplaza al maestro',async()=>{
 const f=fixture({uid:'mdf-other'})
 await assert.rejects(f.run({action:'verify'},{...cfg,owner:'mdf-other'}))
 await assert.rejects(fixture({mdfMaster:false}).run())
 const stale=fixture()
 stale.auth.getUser=async uid=>({uid,customClaims:{mdfId:'master',mdfName:'ADMINISTRADOR MAESTRO',mdfStaff:true,mdfRole:'Administrador',mdfMaster:false}})
 await assert.rejects(stale.run())
 assert.deepEqual(stale.changes,[])
})
