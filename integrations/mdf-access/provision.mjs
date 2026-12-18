import {alias,roles,masterName} from './identity.mjs'

// Only the trusted administrator supplies the verified roster, never public Firestore.
export async function provision(auth,profile,password){
  const key=String(profile.name).normalize('NFKD').replace(/\p{M}/gu,'').trim().toUpperCase().replace(/\s+/gu,' ')
  if(String(profile.id).toLowerCase()==='master'||[masterName,'ADMIN MAESTRO','MASTER','SUPERADMIN','SUPER ADMIN','SUPER ADMINISTRADOR'].includes(key))
    throw Error('Identidad reservada')
  return create(auth,profile,password,false)
}

// Private operator only. Never expose as an endpoint or import a legacy PIN.
export async function provisionMaster(auth,password){
  return create(auth,{name:masterName,id:'master',role:'Administrador'},password,true)
}

async function create(auth,{name,id,role},password,mdfMaster){
  if(!roles.has(role)||!/^[-A-Za-z0-9_]{1,90}$/.test(id)||typeof id!=='string'||
    typeof password!=='string'||password.length<14||password.length>128||password.trim()!==password)
    throw Error('Revisa identidad, rol y longitud de la clave nueva')
  const email=await alias(name)
  const uid='mdf-'+id
  // createUser rejects duplicate UIDs and usernames. Never adopt an existing account.
  await auth.createUser({uid,email,password,disabled:true})
  await auth.setCustomUserClaims(uid,{mdfMaster,mdfStaff:true,mdfRole:role,mdfId:id,mdfName:name.trim()})
  await auth.updateUser(uid,{disabled:false})
  return uid
}
