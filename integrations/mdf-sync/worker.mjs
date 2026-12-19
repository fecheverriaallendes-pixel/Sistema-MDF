import {initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {shop,location,plan,signed} from './rules.mjs'
import {verifyPaid} from './verify-paid.mjs'
import {receive} from './orders.mjs'

const env=process.env
const live=env.MODE==='apply'&&env.RULES_VERIFIED==='yes'
if(!env.DATABASE_ID||!env.CLIENT_ID||!env.CLIENT_SECRET) throw Error('Configuración incompleta')
const db=getFirestore(initializeApp(),env.DATABASE_ID)
let token,expiry=0
async function api(query,variables={}){
  if(Date.now()>=expiry){
    const auth=await fetch('https://'+shop+'/admin/oauth/access_token',{
      method:'POST',body:new URLSearchParams({grant_type:'client_credentials',client_id:env.CLIENT_ID,client_secret:env.CLIENT_SECRET}),
      signal:AbortSignal.timeout(15000)})
    if(!auth.ok) throw Error('autorización')
    const result=await auth.json()
    token=result.access_token
    expiry=Date.now()+(result.expires_in-90)*1000
  }
  const res=await fetch('https://'+shop+'/admin/api/2026-10/graphql.json',{
    method:'POST',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':token},
    body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(20000)})
  if(!res.ok) throw Error('Shopify '+res.status)
  const {data,errors}=await res.json()
  if(errors?.length||!data||Object.values(data).some(x=>x?.userErrors?.length)) throw Error('Revisar operación Shopify')
  return data
}
async function sync(sku,restock){
  if(!/^MDF-[A-Z0-9-]+$/.test(sku)) return console.warn('Código inválido')
  const match=await db.collection('stock').where('codigo','==',sku).limit(2).get()
  if(match.size!==1) return console.warn(sku,'ausente o duplicado')
  const doc=match.docs[0], row=doc.data()
  const {productVariants,shop:store}=await api(`query($q:String!,$loc:ID!){
    shop{myshopifyDomain currencyCode}
    productVariants(first:2,query:$q){nodes{id product{id status} sku price inventoryPolicy
      inventoryItem{id tracked inventoryLevel(locationId:$loc){quantities(names:["available","committed","reserved"]){name quantity}}}}}}`,
    {q:'sku:"'+sku+'"',loc:location})
  if(store.myshopifyDomain!==shop||store.currencyCode!=='CLP') throw Error('Tienda incorrecta')
  if(productVariants.nodes.length>1) return console.warn(sku,'duplicado')
  const v=productVariants.nodes[0], action=plan(row,v,restock?.version.isEqual(doc.updateTime)?restock:undefined)
  if(!Object.keys(action).length) return
  console.log(live?'plan':'simulación',sku,action)
  if(!live||action.block||!(await doc.ref.get()).updateTime?.isEqual(doc.updateTime)) return
  if(action.draft){
    const input={title:row.tipo.trim(),handle:'catalogo-'+sku.toLowerCase(),status:'DRAFT',
      productOptions:[{name:'Title',values:[{name:'Default Title'}]}],
      variants:[{sku,price:String(row.precioSugerido),inventoryPolicy:'DENY',inventoryItem:{tracked:true},
        optionValues:[{optionName:'Title',name:'Default Title'}],
        inventoryQuantities:[{locationId:location,name:'available',quantity:row.stockActual}]}]}
    await api('mutation($input:ProductSetInput!){productSet(input:$input,synchronous:true){product{id} userErrors{message}}}',{input})
    return
  }
  if(action.price) await api('mutation($p:ID!,$v:[ProductVariantsBulkInput!]!){productVariantsBulkUpdate(productId:$p,variants:$v){userErrors{message}}}',
    {p:v.product.id,v:[{id:v.id,price:String(action.price)}]})
  if(action.quantity!==undefined){
    const before=v.inventoryItem.inventoryLevel.quantities.find(x=>x.name==='available').quantity
    await api('mutation($i:InventorySetQuantitiesInput!,$key:String!){inventorySetQuantities(input:$i) @idempotent(key:$key){userErrors{message}}}',
      {key:randomUUID(),i:{name:'available',reason:'correction',quantities:[{locationId:location,inventoryItemId:v.inventoryItem.id,
        changeFromQuantity:before,quantity:action.quantity}]}})
  }
}
const pending=new Set(), previous=new Map(), increases=new Map()
let busy=false
function enqueue(codes){
  for(const code of codes) pending.add(code)
  if(!busy) void drain()
}
async function drain(){
  busy=true
  while(pending.size){
    const sku=pending.values().next().value
    pending.delete(sku)
    const event=increases.get(sku)
    increases.delete(sku)
    try{await sync(sku,event)}catch(e){console.error(sku,e.message)}
    await sleep(200)
  }
  busy=false
}
db.collection('stock').onSnapshot(snap=>{
  const changed=[]
  for(const {type,doc} of snap.docChanges()){
    const {codigo:sku,stockActual:after}=doc.data()
    const old=previous.get(doc.id)
    increases.delete(sku)
    if(old && old.sku!==sku) increases.delete(old.sku)
    if(type==='removed'){
      previous.delete(doc.id)
      console.warn('Eliminado, revisar en Shopify',sku)
      continue
    }
    if(type==='modified' && old?.sku===sku && Number.isSafeInteger(old.qty) && after>old.qty)
      increases.set(sku,{sku,before:old.qty,after,version:doc.updateTime})
    previous.set(doc.id,{sku,qty:after})
    changed.push(sku)
  }
  enqueue(changed)
},()=>process.exit(1))
setInterval(async()=>{
  try{enqueue((await db.collection('stock').select('codigo').get()).docs.map(d=>d.data().codigo))}
  catch{console.error('No se pudo conciliar')}
},300000)

createServer(async(req,res)=>{
  const end=code=>{res.writeHead(code);res.end()}
  if(req.method!=='POST'||req.url!=='/orders/paid') return end(404)
  try{
    const chunks=[]
    let bytes=0
    for await(const chunk of req){bytes+=chunk.length;if(bytes>5000000)return end(413);chunks.push(chunk)}
    const raw=Buffer.concat(chunks)
    if(req.headers['x-shopify-shop-domain']!==shop||req.headers['x-shopify-topic']!=='orders/paid'||
      !signed(raw,req.headers['x-shopify-hmac-sha256'],env.CLIENT_SECRET)) return end(401)
    if(!live||env.ORDER_SYNC!=='enabled') return end(503)
    const order=await verifyPaid(api,JSON.parse(raw),env.START_AT)
    if(!order)return end(200)
    console.log(order.id,await receive(db,order))
    end(200)
  }catch{console.error('Pedido pendiente de revisión');end(503)}
}).listen(Number(env.PORT||8080))
