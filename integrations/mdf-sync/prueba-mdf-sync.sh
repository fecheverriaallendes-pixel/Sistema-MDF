#!/usr/bin/env bash
# Prueba de lectura exclusiva de MDF Sync en cuaderno-mdf.
set +x
set -euo pipefail
umask 077
[[ -t 0 && -t 2 && $# == 0 ]] || { echo "Abre una terminal interactiva sin argumentos."; exit 1; }
unset FIRESTORE_EMULATOR_HOST FIREBASE_CONFIG GOOGLE_APPLICATION_CREDENTIALS NODE_OPTIONS NODE_EXTRA_CA_CERTS NODE_TLS_REJECT_UNAUTHORIZED
[[ "$(gcloud config get-value project)" == cuaderno-mdf ]] || { echo "Selecciona cuaderno-mdf."; exit 1; }
export GOOGLE_CLOUD_PROJECT=cuaderno-mdf
work=$(mktemp -d)
trap 'unset MDF_TEMP_VALUE; rm -rf -- "$work"' EXIT
cd "$work"
node -e 'if(parseInt(process.versions.node)<20)process.exit(1)' || { echo 'Se requiere Node 20 o superior'; exit 1; }
npm install --registry=https://registry.npmjs.org --ignore-scripts --no-fund --no-audit --no-save firebase-admin@13.10.0
cat > rules.mjs <<'END_JS'
import {createHmac,timingSafeEqual} from 'node:crypto'
export const shop='gm4n2r-da.myshopify.com'
export const location='gid://shopify/Location/91655930010'
// Excepciones solicitadas por el titular. No dependen del indicador disponible.
export const manualSku=sku=>sku==='MDF-641'||sku==='MDF-870'
const confirmedPrices=new Map([['MDF-1183',250000],['MDF-1191',150000],['MDF-466',6000]])
export function confirmedPriceOK({codigo,precioSugerido,unidad}){
  return !confirmedPrices.has(codigo) || (precioSugerido===confirmedPrices.get(codigo) &&
    (codigo!=='MDF-466'||unidad==='PIEZA'))
}
// Exclude historic cancellations even after the SKU holds are lifted.
const cancelledOrders=new Set([19108251467930,19108751769754])
export function plan(row,variant,restock) {
  const {codigo:sku,tipo,precioSugerido:price,stockActual:qty}=row
  if(manualSku(sku)) return {block:"gestión manual"}
  if(confirmedPrices.has(sku) && (!confirmedPriceOK(row)||!variant||Number(variant.price)!==price)) return {block:'verificar precio confirmado'}
  if(variant?.product?.status==='ARCHIVED') return {block:'ficha archivada'}
  if(!/^MDF-[A-Z0-9-]+$/.test(sku)||typeof tipo!=='string'||!tipo.trim()||
    !Number.isSafeInteger(qty)||qty<0||!Number.isSafeInteger(price)||price<1||
    (price<10000 && row.unidad!=='PIEZA')) return {block:'datos o precio'}
  if(row.disponible!==undefined && row.disponible!==(qty>0)) return {block:'disponibilidad contradictoria'}
  if(!variant) return qty ? {draft:true} : {}
  if(variant.sku!==sku||variant.inventoryPolicy!=='DENY'||!variant.inventoryItem.tracked)
    return {block:'verificar variante'}
  const q=Object.fromEntries((variant.inventoryItem.inventoryLevel?.quantities||[]).map(x=>[x.name,x.quantity]))
  if(!Number.isInteger(q.available)||q.committed!==0||q.reserved!==0) return {block:'ubicación o reserva'}
  if(!Number.isSafeInteger(Number(variant.price))||Number(variant.price)<=0) return {block:'precio Shopify inválido'}
  if(price>Number(variant.price)*2) return {block:'revisar aumento superior al doble'}
  if(price<Number(variant.price)*0.5) return {block:'rebaja mayor al 50%'}
  const result={}
  if(price!==Number(variant.price)) result.price=price
  if(qty<q.available) result.quantity=qty
  if(qty>q.available) {
    if(restock?.sku===sku && restock.before===q.available && restock.after===qty && q.available>=0)
      result.quantity=qty
    else result.review='aumento pendiente de conciliación'
  }
  return result
}
export function signed(raw,signature,secret){
  const expected=createHmac('sha256',secret).update(raw).digest()
  const actual=Buffer.from(signature||'','base64')
  return actual.length===expected.length&&timingSafeEqual(expected,actual)
}
export function lines(order){
  if(cancelledOrders.has(order.id)||!Number.isSafeInteger(order.id)||order.test||order.cancelled_at||order.financial_status!=='paid'||!order.line_items?.length)
    throw Error('revisar pedido')
  const items=new Map()
  for(const {sku,quantity} of order.line_items){
    if(!/^MDF-[A-Z0-9-]+$/.test(sku)||!Number.isSafeInteger(quantity)||quantity<1) throw Error('revisar línea')
    const total=(items.get(sku)||0)+quantity
    if(!Number.isSafeInteger(total)) throw Error('revisar total')
    items.set(sku,total)
  }
  return items
}
END_JS
cat > preview.mjs <<'END_JS'
import {plan,shop,location} from './rules.mjs'
export const catalogQuery=`query Catalog($after:String,$loc:ID!){shop{myshopifyDomain currencyCode} location(id:$loc){id isActive} productVariants(first:65,after:$after){pageInfo{hasNextPage endCursor} nodes{sku price product{status} inventoryPolicy inventoryItem{tracked inventoryLevel(locationId:$loc){quantities(names:["available","committed","reserved"]){name quantity}}}}}}`
export const ordersQuery=`query CheckOrderAccess{orders(first:1){nodes{id}}}`
export const identityQuery='query AppCheck{currentAppInstallation{id accessScopes{handle}}}'
export async function readShop(api){
 const {currentAppInstallation:app}=await api(identityQuery)
 if(app?.id!=='gid://shopify/AppInstallation/1102888042650')throw Error('Instalación distinta')
 const permissions=new Set(app.accessScopes.map(x=>x.handle))
 for(const scope of ['write_products','read_locations','write_inventory','read_orders'])
   if(!permissions.has(scope))throw Error('Falta un permiso')
 const variants=[],cursors=new Set()
 let after=null
 do{
   const d=await api(catalogQuery,{loc:location,after})
   if(d.shop.myshopifyDomain!==shop||d.shop.currencyCode!=='CLP'||d.location?.id!==location||!d.location.isActive)
     throw Error('Tienda o ubicación distinta')
   const {nodes,pageInfo}=d.productVariants
   variants.push(...nodes)
   if(!pageInfo.hasNextPage)break
   after=pageInfo.endCursor
   if(!after||cursors.has(after)||cursors.size>=100)throw Error('Paginación incompleta')
   cursors.add(after)
 }while(true)
 if(!variants.length||!Array.isArray((await api(ordersQuery)).orders?.nodes))throw Error('Lectura incompleta')
 return variants
}
export function preview(rows,variants){
 if(!rows.length||!variants.length)throw Error('Catálogo vacío')
 const totals={},issues=[]
 const group=(data,key)=>{
   const map=new Map()
   for(const x of data){
     const k=x[key]
     if(typeof k!=='string'||!/^MDF-[A-Z0-9-]{1,80}$/.test(k)){
       totals['Código inválido '+key]=(totals['Código inválido '+key]||0)+1
       continue
     }
     if(!map.has(k))map.set(k,[])
     map.get(k).push(x)
   }
   return map
 }
 const m=group(rows,'codigo'),s=group(variants,'sku')
 for(const sku of new Set([...s.keys(),...m.keys()])){
   const a=m.get(sku)||[],b=s.get(sku)||[],row=a[0],v=b[0]
   const add=(label,detail=true)=>{
     totals[label]=(totals[label]||0)+1
     if(detail)issues.push([sku,label])
   }
   if(a.length>1||b.length>1){add('Código duplicado');continue}
   if(!row){add('Solo Shopify');continue}
   if(!v&&row.stockActual===0){add('Sin saldo ni ficha web',false);continue}
   const action=plan(row,v)
   if(action.block)add(action.block)
   else if(action.draft)add('Candidato a borrador')
   else if(action.price||action.quantity!==undefined||action.review)
     add([action.price?'Precio':'',action.quantity!==undefined?'Baja':'',action.review?'Revisar aumento':''].filter(Boolean).join(' + '))
   else add('Coinciden',false)
 }
 return {totals,issues}
}

export function detail(rows,variants,issues){
 const number=x=>Number.isSafeInteger(x)?x:'-'
 return issues.map(([code,label])=>{
   const m=rows.filter(r=>r.codigo===code),s=variants.filter(v=>v.sku===code)
   if(m.length>1||s.length>1)return [code,label]
   const row=m[0],v=s[0],available=v?.inventoryItem?.inventoryLevel?.quantities?.find(q=>q.name==='available')?.quantity
   const flag=row?.disponible===true?'sí':row?.disponible===false?'no':'-'
   const risk=v?.product?.status==='ACTIVE' && available>0 && row?.stockActual===0
   return [code,label,'| MDF',number(row?.stockActual),'| Disponible',flag,'| Web',number(available),
     ['ACTIVE','DRAFT','ARCHIVED'].includes(v?.product?.status)?v.product.status:'-',risk?'REVISAR SOBREVENTA':'']
 })
}
END_JS
cat > check-live.mjs <<'END_JS'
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
END_JS
unset MDF_TEMP_VALUE
IFS= read -rs -p 'Secret de MDF Sync (oculto, solo para esta prueba): ' MDF_TEMP_VALUE
echo
printf '%s' "$MDF_TEMP_VALUE" | node check-live.mjs
