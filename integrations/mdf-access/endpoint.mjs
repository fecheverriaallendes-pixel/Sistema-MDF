import {manage} from './admin.mjs'
// Mount at /api/mdf-access on a private, same-origin HTTPS deployment.
// Inject an Admin Auth instance for the isolated project. Do not log request bodies.
export function endpoint(auth,config){
  return async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    if(req.method!=='POST'||!config.origin?.startsWith('https://')||
      req.headers.origin!==config.origin||!/^application\/json(;|$)/i.test(req.headers['content-type']||''))return res.status(403).end()
    const token=req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1]
    if(!token)return res.status(401).end()
    try{
      const result=await manage(auth,config,token,req.body)
      if(result.changed)console.info('mdf.reset',{actor:config.owner,target:req.body.uid,reviewSessions:result.reviewSessions})
      return res.status(200).json(result)
    }catch{return res.status(403).json({error:'Verifica tu acceso y la cuenta seleccionada.'})}
  }
}
