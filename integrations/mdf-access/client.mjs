import {browserSessionPersistence,setPersistence,signInWithEmailAndPassword,signOut} from 'firebase/auth'
import {alias,session} from './identity.mjs'

// Use on a staging Firebase app. No local role, anonymous sign-in or fallback PIN.
export async function loginMdf(auth,name,password){
  if(auth.app.name!=='mdf-access-preview'||auth.currentUser) throw Error('Usa una sesión secundaria independiente')
  try{
    await setPersistence(auth,browserSessionPersistence)
    const result=await signInWithEmailAndPassword(auth,await alias(name),password)
    const token=await result.user.getIdTokenResult(true)
    return session(result.user.uid,token.claims)
  }catch{
    await signOut(auth)
    throw Error('No pudimos iniciar sesión. Revisa tus datos o consulta al administrador.')
  }
}
export const logoutMdf=auth=>{if(auth.app.name!=='mdf-access-preview') throw Error('Sesión protegida');return signOut(auth)}
