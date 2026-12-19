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
