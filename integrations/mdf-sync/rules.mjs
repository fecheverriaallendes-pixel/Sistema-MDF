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
