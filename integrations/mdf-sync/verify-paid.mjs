import {shop,lines} from './rules.mjs'
export const paidQuery=`query VerifyPaid($id:ID!){shop{myshopifyDomain currencyCode} order(id:$id){id test createdAt cancelledAt displayFinancialStatus currencyCode edited lineItems(first:100){pageInfo{hasNextPage endCursor} nodes{sku quantity currentQuantity}}}}`

// A signed event can be late. Check current Shopify state before touching MDF.
export async function verifyPaid(api,event,startAt){
 const start=Date.parse(startAt)
 if(!Number.isFinite(start)||!/(Z|[+-]\d{2}:\d{2})$/.test(startAt))throw Error('corte inválido')
 if(!Number.isSafeInteger(event.id)||event.id<=0)throw Error('identificador inválido')
 const id='gid://shopify/Order/'+event.id
 const {shop:store,order}=await api(paidQuery,{id})
 if(store?.myshopifyDomain!==shop||store.currencyCode!=='CLP'||order?.id!==id)
   throw Error('tienda o pedido incorrecto')
 const created=Date.parse(order.createdAt)
 if(!Number.isFinite(created))throw Error('fecha inválida')
 if(created<start||order.test||order.cancelledAt)return null
 if(order.cancelledAt!==null||order.test!==false||order.edited!==false||
   order.displayFinancialStatus!=='PAID'||order.currencyCode!=='CLP'||
   order.lineItems?.pageInfo?.hasNextPage!==false)throw Error('revisar estado o edición')
 const current={id:event.id,financial_status:'paid',line_items:order.lineItems.nodes}
 if(current.line_items.some(x=>x.quantity!==x.currentQuantity))throw Error('cantidad modificada')
 const expected=lines(current),announced=lines(event)
 if(expected.size!==announced.size||[...expected].some(([k,v])=>announced.get(k)!==v))
   throw Error('líneas distintas')
 return current
}
