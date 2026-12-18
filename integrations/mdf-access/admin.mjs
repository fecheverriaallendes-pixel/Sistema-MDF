import {roles,masterUid,isMaster} from './identity.mjs'

// Only the private server environment can designate the owner and recovery admins.
// Neither localStorage nor staff documents participate in authorization.
const admin='Administrador'
const validUid=x=>typeof x==='string' && /^mdf-[-A-Za-z0-9_]{1,90}$/.test(x)
function check(ok){if(!ok)throw Error('Acceso denegado')}
function active(record,uid){
  const c=record.customClaims
  check(record.uid===uid && !record.disabled && c?.mdfStaff===true &&
    'mdf-'+c.mdfId===uid && roles.has(c.mdfRole) && typeof c.mdfName==='string' && c.mdfName.trim())
  return c
}
export async function manage(auth,config,token,input,now=Math.floor(Date.now()/1000)){
  const {owner,protectedIds}=config
  check(owner===masterUid&&Array.isArray(protectedIds)&&protectedIds.every(validUid))
  const blocked=new Set([owner,'mdf-master',...protectedIds])
  const t=await auth.verifyIdToken(token,true)
  check(t.uid===owner && t.firebase?.sign_in_provider==='password' &&
    Number.isSafeInteger(t.auth_time)&&now>=t.auth_time&&now-t.auth_time<=300 &&
    isMaster(owner,t))
  check(isMaster(owner,active(await auth.getUser(owner),owner)))
  if(input?.action==='verify') return {verified:true}
  check(config.enabled===true)
  if(input?.action==='list'){
    const result=[]
    let cursor
    do{
      const page=await auth.listUsers(500,cursor)
      for(const u of page.users){
        if(!validUid(u.uid)||blocked.has(u.uid)||u.disabled||!u.customClaims?.mdfStaff||u.customClaims.mdfRole===admin)continue
        const c=active(u,u.uid)
        result.push({uid:u.uid,name:c.mdfName,role:c.mdfRole})
      }
      cursor=page.pageToken
    }while(cursor)
    return {users:result}
  }
  check(input?.action==='reset'&&validUid(input.uid)&&!blocked.has(input.uid))
  const {uid,password}=input
  check(typeof password==='string'&&password.length>=14&&password.length<=128&&password.trim()===password)
  const target=active(await auth.getUser(uid),uid)
  check(target.mdfRole!==admin && target.mdfName===input.name)
  await auth.updateUser(uid,{password})
  try{await auth.revokeRefreshTokens(uid)}catch{return {changed:true,reviewSessions:true}}
  return {changed:true,reviewSessions:false}
}
