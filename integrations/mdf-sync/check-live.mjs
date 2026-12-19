import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {readFileSync} from 'node:fs'
import {shop} from './rules.mjs'
import {detail,preview,readShop,catalogQuery,identityQuery,ordersQuery} from './preview.mjs'
let stage='configuración',app
try{
 if(process.env.FIRESTORE_EMULATOR_HOST||process.env.GOOGLE_CLOUD_PROJECT!=='cuaderno-mdf')throw Error()
 const secret=readFileSync(0,'utf8').trim()
 if(!secret)throw Error()
 stage='autenticación de MDF Sync'
 const auth=await fetch('https://'+shop+'/admin/oauth/access_token',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
   body:new URLSearchParams({grant_type:'client_credentials',client_id:'4081f5daf241cf2c80b8239128912ace',client_secret:secret})})
 if(!auth.ok)throw Error()
 const {access_token}=await auth.json()
 if(!access_token)throw Error()
 const variants=await readShop(async(query,variables={})=>{
   stage=new Map([[identityQuery,'instalación y permisos'],[catalogQuery,'catálogo y bodega'],[ordersQuery,'lectura de pedidos']]).get(query)
   if(!stage)throw Error()
   const res=await fetch('https://'+shop+'/admin/api/2026-10/graphql.json',{
    method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':access_token},
    body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(20000)})
   if(!res.ok)throw Error()
   const body=await res.json()
   if(body.errors?.length||!body.data)throw Error()
   return body.data
 })
 stage='lectura del stock de MDF'
 app=initializeApp({projectId:'cuaderno-mdf'})
 const snap=await getFirestore(app,'(default)').collection('stock').select('codigo','tipo','precioSugerido','stockActual','disponible','unidad').get()
 stage='comparación'
 const rows=snap.docs.map(d=>d.data()),result=preview(rows,variants)
 for(const line of detail(rows,variants,result.issues))console.log(...line)
 console.log('MDF Sync | Bodega 27 | Lectura de pedidos OK | Shopify',variants.length,'| MDF',snap.size)
 console.table(result.totals)
 console.log('Prueba completada. Sin escrituras en Shopify ni MDF.')
}catch{
 console.error('Prueba detenida en '+stage+'. No compartas credenciales.')
 process.exitCode=1
}finally{if(app)await deleteApp(app)}
