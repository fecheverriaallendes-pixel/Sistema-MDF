// Local-only end-to-end exercise. Requires a fresh Auth emulator.
import assert from 'node:assert/strict'
import {initializeApp as adminApp} from 'firebase-admin/app'
import {getAuth as adminAuth} from 'firebase-admin/auth'
import {initializeApp} from 'firebase/app'
import {initializeAuth,connectAuthEmulator,inMemoryPersistence,signInWithEmailAndPassword,signOut} from 'firebase/auth'
import {provision,provisionMaster} from './provision.mjs'
import {alias,masterName,masterUid,session} from './identity.mjs'
import {manage} from './admin.mjs'

const projectId='demo-mdf-access'
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
assert.equal(process.env.GCLOUD_PROJECT,projectId)
const server=adminAuth(adminApp({projectId}))
const client=name=>{
  const auth=initializeAuth(initializeApp({projectId,apiKey:'demo-mdf-only'},name),{persistence:inMemoryPersistence})
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true})
  return auth
}
const one=client('mdf-access-preview'),two=client('recovery'),staff=client('staff')
const cfg={owner:masterUid,protectedIds:['mdf-backup'],enabled:false}
const pw=()=>crypto.randomUUID()+'!9A'
const initial=pw(),replacement=pw(),staffKey=pw(),newStaffKey=pw()
const worker={id:'demo-1',role:'Vendedor',name:'Vendedor de prueba'}
const login=async(auth,name,password)=>{
  const {user}=await signInWithEmailAndPassword(auth,await alias(name),password)
  const result=await user.getIdTokenResult(true)
  return {identity:session(user.uid,result.claims),token:result.token}
}
await provisionMaster(server,initial)
await assert.rejects(provisionMaster(server,pw()),e=>e.code==='auth/uid-already-exists'||e.code==='auth/email-already-exists')
const uid=await provision(server,worker,staffKey)
const first=await login(one,masterName,initial)
assert.equal(first.identity.isMaster,true)
const verify=token=>manage(server,cfg,token,{action:'verify'})
assert.deepEqual(await verify(first.token),{verified:true})
assert.deepEqual(await verify((await login(two,masterName,initial)).token),{verified:true})
console.log('OK: acceso maestro independiente en dos sesiones y alta duplicada rechazada')
const seller=await login(staff,worker.name,staffKey)
await assert.rejects(verify(seller.token),/Acceso denegado/)
const reset={action:'reset',uid,name:worker.name,password:newStaffKey}
await assert.rejects(manage(server,cfg,first.token,reset),/Acceso denegado/)
const enabled={...cfg,enabled:true}
const list=await manage(server,enabled,first.token,{action:'list'})
assert.deepEqual(list.users.map(x=>x.uid),[uid])
await assert.rejects(manage(server,enabled,first.token,{...reset,uid:masterUid,name:masterName}),/Acceso denegado/)
assert.deepEqual(await manage(server,enabled,first.token,reset),{changed:true,reviewSessions:false})
await signOut(staff)
const invalid=e=>['auth/invalid-credential','auth/wrong-password','auth/invalid-login-credentials'].includes(e.code)
await assert.rejects(login(staff,worker.name,staffKey),invalid)
assert.equal((await login(staff,worker.name,newStaffKey)).identity.isMaster,false)
await verify(first.token)
console.log('OK: cambio de clave del vendedor sin afectar la sesión maestra')
await signOut(two)
// External project administrator restores only the synthetic master in demo.
await server.updateUser(masterUid,{password:replacement})
await server.revokeRefreshTokens(masterUid)
await assert.rejects(login(two,masterName,initial),invalid)
const restored=await login(two,masterName,replacement)
assert.equal(restored.identity.isMaster,true)
await verify(restored.token)
console.log('OK: recuperación independiente, clave anterior rechazada y rol conservado')
await Promise.all([one,two,staff].map(a=>signOut(a)))
