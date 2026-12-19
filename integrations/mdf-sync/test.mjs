import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,signed} from './rules.mjs'
import {receive} from './orders.mjs'
const sku='MDF-9999',row={codigo:sku,tipo:'Short',precioSugerido:250000,stockActual:0}
const v={sku,price:'250000',inventoryPolicy:'DENY',inventoryItem:{tracked:true,inventoryLevel:{quantities:[{name:'available',quantity:2},{name:'committed',quantity:0},{name:'reserved',quantity:0}]}}}
test('alta en borrador sólo con existencias',()=>{
 assert.deepEqual(plan(row),{})
 assert.deepEqual(plan({...row,stockActual:1}),{draft:true})
})
test('protege precio y permite pieza',()=>{
 assert.ok(plan({...row,precioSugerido:250}).block)
 assert.ok(plan({...row,precioSugerido:6000,unidad:'PIEZA',stockActual:1}).draft)
})
test('bloquea los dos incidentes',()=>{
 for(const codigo of ['MDF-1183','MDF-1191'])assert.ok(plan({...row,codigo}).block)
})
test('agotado, reservas y aumentos',()=>{
 assert.equal(plan(row,v).quantity,0)
 assert.ok(plan({...row,stockActual:3},v).review)
 const other=structuredClone(v)
 other.inventoryItem.inventoryLevel.quantities[1].quantity=1
 assert.ok(plan(row,other).block)
})
test('rechaza firma falsa',()=>assert.equal(signed(Buffer.from('x'),'xxx','test'),false))
test('dos eventos de un pedido descuentan una vez',async()=>{
 let exists=false,stock=5
 const db={collection:()=>({doc:()=>1,where:()=>({limit:()=>2})}),runTransaction:fn=>fn({
 get:async key=>key===1?{exists}:{size:1,docs:[{ref:'x',data:()=>({stockActual:stock})}]},
 update:(_,data)=>{stock=data.stockActual},create:()=>{exists=true}})}
 const order={id:123,financial_status:'paid',line_items:[{sku,quantity:1},{sku,quantity:2}]}
 assert.equal(await receive(db,order),'applied')
 assert.equal(await receive(db,order),'duplicate')
 assert.equal(stock,2)
})
test('reposición sólo con saldo anterior y destino exactos',()=>{
 const item={...row,stockActual:5},event={sku,before:2,after:5}
 assert.equal(plan(item,v,event).quantity,5)
 for(const patch of [{sku:'MDF-005'},{before:3},{after:4}]){
   assert.equal(plan(item,v,{...event,...patch}).quantity,undefined)
 }
 assert.equal(plan(item,v).quantity,undefined)
 const reserved=structuredClone(v)
 reserved.inventoryItem.inventoryLevel.quantities[1].quantity=1
 assert.ok(plan(item,reserved,event).block)
})
test('pedido rechazado si hay faltantes, sin aplicar parte de la venta',async()=>{
 let writes=0
 const db={collection:()=>({doc:()=>1,where:(_,__,code)=>({limit:()=>code})}),runTransaction:fn=>fn({
 get:async key=>key===1?{exists:false}:{size:1,docs:[{ref:key,data:()=>({stockActual:key===sku?10:0})}]},
 update:()=>writes++,create:()=>writes++})}
 await assert.rejects(receive(db,{id:333,financial_status:'paid',line_items:[{sku,quantity:1},{sku:'MDF-003',quantity:2}]}))
 assert.equal(writes,0)
})
test('pedidos 1001 y 1002 no descuentan incluso si llega un evento pagado antiguo sin cancelled_at',async()=>{
 for(const id of [19108251467930,19108751769754]){
  await assert.rejects(receive({}, {id,financial_status:'paid',line_items:[{sku,quantity:1}]}),/revisar pedido/)
 }
})
test('cambio de escala en ambos sentidos, precio inválido y disponibilidad contradictoria',()=>{
 for(const price of ['0','250','no definido','250000000']){
  assert.ok(plan(row,{...v,price}).block)
 }
 assert.ok(plan({...row,disponible:false,stockActual:1}).block)
 assert.ok(plan({...row,disponible:true},v).block)
 assert.deepEqual(plan({...row,stockActual:1,disponible:true}),{draft:true})
})
import {verifyPaid} from './verify-paid.mjs'
const event={id:5678,financial_status:'paid',line_items:[{sku,quantity:2}]}
const start='2026-12-18T00:00:00-03:00'
const check=(patch={},cut=start,domain='gm4n2r-da.myshopify.com')=>verifyPaid(async(_,args)=>({
 shop:{myshopifyDomain:domain,currencyCode:'CLP'},
 order:{id:args.id,createdAt:'2026-12-19T16:00:00Z',test:false,cancelledAt:null,edited:false,
 displayFinancialStatus:'PAID',currencyCode:'CLP',lineItems:{pageInfo:{hasNextPage:false},nodes:[{sku,quantity:2,currentQuantity:2}]},...patch}
}),event,cut)
test('pago vigente se verifica contra Shopify',async()=>assert.equal((await check()).id,event.id))
test('pago tardío cancelado, prueba o previo al corte no se procesa',async()=>{
 for(const patch of [{cancelledAt:'2026-12-19T16:28:33Z'},{test:true},{createdAt:'2026-12-10T12:00:00Z'}])
   assert.equal(await check(patch),null)
})
test('edición, tienda distinta, faltantes, reembolso o líneas diferentes se detienen',async()=>{
 for(const patch of [{edited:true},{displayFinancialStatus:'REFUNDED'},{id:'otra'},{currencyCode:'USD'},
   {lineItems:{pageInfo:{hasNextPage:true},nodes:[]}},
   {lineItems:{pageInfo:{hasNextPage:false},nodes:[{sku,quantity:1,currentQuantity:1}]}}])
   await assert.rejects(check(patch))
 await assert.rejects(check({},start,'otra.myshopify.com'))
 await assert.rejects(check({},'2026-12-17'))
})
test('reserva en bodega o dato de reserva ausente impide modificar la ficha',()=>{
 const copy=structuredClone(v)
 copy.inventoryItem.inventoryLevel.quantities[2].quantity=1
 assert.ok(plan(row,copy).block)
 copy.inventoryItem.inventoryLevel.quantities.pop()
 assert.ok(plan(row,copy).block)
})
import {readShop,preview,identityQuery,catalogQuery,ordersQuery} from './preview.mjs'
import {lines,shop,location} from './rules.mjs'
const access={id:'gid://shopify/AppInstallation/1102888042650',accessScopes:['write_products','read_orders','read_locations','write_inventory'].map(handle=>({handle}))}
const catalog=(after)=>({shop:{myshopifyDomain:shop,currencyCode:'CLP'},location:{id:location,isActive:true},productVariants:{nodes:[{...v,sku:after?'MDF-200':sku}],pageInfo:{hasNextPage:!after,endCursor:'next'}}})
const simulate=async(query,vars)=>query===identityQuery?{currentAppInstallation:access}:query===catalogQuery?catalog(vars.after):query===ordersQuery?{orders:{nodes:[]}}:assert.fail()
test('lectura paginada sin mutaciones, también con tienda sin pedidos',async()=>{
 assert.deepEqual((await readShop(simulate)).map(i=>i.sku),[sku,'MDF-200'])
})
test('rechaza otra instalación, permiso ausente, cursor repetido y ubicación incorrecta',async()=>{
 for(const bad of [{...access,id:'otra'},{...access,accessScopes:[]}]){
   await assert.rejects(readShop(async()=>({currentAppInstallation:bad})),/Instalación|permiso/)
 }
 for(const bad of [catalog(null),{...catalog(null),location:{id:location,isActive:false}}]){
   await assert.rejects(readShop(async q=>q===catalogQuery?bad:simulate(q)),/Paginación|ubicación/)
 }
})
test('no duplica productos ni imprime claves o datos de fichas en los diagnósticos',()=>{
 const report=preview([row,row,{...row,codigo:'MDF-NEW',stockActual:2,tipo:'PRIVADO'}],[v])
 assert.deepEqual(report.issues,[[sku,'Código duplicado'],['MDF-NEW','Candidato a borrador']])
 assert.ok(!JSON.stringify(report).includes('PRIVADO'))
})
test('los pedidos cancelados se excluyen por ID y los SKU aceptan ventas nuevas a precio confirmado',()=>{
 for(const [codigo,precioSugerido] of [['MDF-1183',250000],['MDF-1191',150000],['MDF-466',6000]]){
   const item={...row,codigo,precioSugerido,unidad:codigo==='MDF-466'?'PIEZA':'FARDO'}
   const variant={...v,sku:codigo,price:String(precioSugerido)}
   assert.equal(plan(item,variant).quantity,0)
   assert.ok(plan({...item,precioSugerido:precioSugerido/1000},variant).block)
   assert.ok(plan(item,{...variant,price:'150'}).block)
   assert.equal(lines({...event,line_items:[{sku:codigo,quantity:1}]}).get(codigo),1)
 }
})
test('ficha archivada no se actualiza',()=>assert.ok(plan(row,{...v,product:{status:'ARCHIVED'}}).block))
import {detail} from './preview.mjs'
test('detalle de posibles sobreventas sin exponer datos libres',()=>{
 const rows=[{...row,disponible:true,tipo:'privado'}],vars=[{...v,product:{status:'ACTIVE'}}]
 const out=detail(rows,vars,preview(rows,vars).issues)
 assert.deepEqual(out,[[sku,'disponibilidad contradictoria','| MDF',0,'| Disponible','sí','| Web',2,'ACTIVE','REVISAR SOBREVENTA']])
 assert.deepEqual(detail([row,row],vars,[[sku,'Código duplicado']]),[[sku,'Código duplicado']])
 assert.equal(detail([],vars,[[sku,'Solo Shopify']])[0][3],'-')
})
import {afterSale} from '../../store/stockSale.mjs'
test('última unidad actualiza disponibilidad junto al saldo',()=>{
  assert.deepEqual(afterSale(1,1),{stockActual:0,disponible:false})
  assert.deepEqual(afterSale(728,2),{stockActual:726,disponible:true})
  assert.deepEqual(afterSale(5,2+3),{stockActual:0,disponible:false})
})
test('un reintento con stock agotado o datos inválidos no deja stock negativo',()=>{
  for(const args of [[0,1],[2,3],[undefined,1],['3',1],[2,-1],[2,0],[2,0.5]])
    assert.throws(()=>afterSale(...args))
})
test('excepciones permanecen manuales incluso al cambiar indicador, precio o saldo',()=>{
 for(const codigo of ['MDF-641','MDF-870']){
  const variant={...v,sku:codigo}
  for(const stockActual of [0,1,3])for(const disponible of [false,true,undefined]){
    const item={...row,codigo,stockActual,disponible}
    for(const target of [undefined,variant,{...variant,price:'140000'}])
      assert.deepEqual(plan(item,target,{sku:codigo,before:2,after:stockActual}),{block:'gestión manual'})
  }
 }
})
