import {alias,roles} from './identity.mjs'

// Only the trusted administrator supplies the verified roster, never public Firestore.
export async function provision(auth,{name,id,role},password){
  if(!roles.has(role)||!/^[-A-Za-z0-9_]{1,90}$/.test(id)||typeof id!=='string'||
    typeof password!=='string'||password.length<14||password.length>128)
    throw Error('Revisa identidad, rol y longitud de la clave nueva')
  const email=await alias(name)
  const uid='mdf-'+id
  // createUser rejects duplicate UIDs and usernames. Never adopt an existing account.
  await auth.createUser({uid,email,password,disabled:true})
  await auth.setCustomUserClaims(uid,{mdfStaff:true,mdfRole:role,mdfId:id,mdfName:name.trim()})
  await auth.updateUser(uid,{disabled:false})
  return uid
}
