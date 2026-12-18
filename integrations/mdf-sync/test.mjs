import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,signed} from './rules.mjs'
import {receive} from './orders.mjs'
const sku='MDF-9999',row={codigo:sku,tipo:'Short',precioSugerido:250000,stockActual:0}
const v={sku,price:'250000',inventoryPolicy:'DENY',inventoryItem:{tracked:true,inventoryLevel:{quantities:[{name:'available',quantity:2},{name:'committed',quantity:0}]}}}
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
