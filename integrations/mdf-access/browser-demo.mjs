import {team} from './team.mjs'
import {receive} from '../mdf-sync/orders.mjs'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'
import {catalog,inventorySummary} from './catalog-server.mjs'
import {masterUid} from './identity.mjs'
import {endpoint} from './endpoint.mjs'
import {provisionMaster,provision} from './provision.mjs'
const projectId='demo-mdf-access'
assert.equal(process.env.GCLOUD_PROJECT,projectId)
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
const server=getAuth(initializeApp({projectId}))
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8086')
const db=getFirestore()
const row={codigo:'MDF-001',tipo:'POLERÓN DEMO',proveedor:'PRUEBA',unidad:'FARDO',stockActual:5,precioSugerido:150000,precioCosto:71001,privado:'NO_PUBLICAR'}
for(const [id,data] of Object.entries({a:row,b:{...row,codigo:'MDF-002',stockActual:0},c:{...row,codigo:'MDF-003',precioSugerido:250}})){
  await db.collection('stock').doc(id).set(data)
}
const products=await catalog(db)
assert.equal(products.length,1)
assert.equal(products[0].codigo,'MDF-001')
assert.ok(!/NO_PUBLICAR|precioCosto|71001/.test(JSON.stringify(products)))
const url='http://127.0.0.1:8086/v1/projects/'+projectId+'/databases/(default)/documents/'
for(const collection of ['staff','stock','sales','config','mdfSyncOrders','incidents','sale_numbers']){
  const read=await fetch(url+collection)
  assert.equal(read.status,403)
  const write=await fetch(url+collection+'/blocked',{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{"fields":{}}'})
  assert.equal(write.status,403)
}
console.log('OK: bloqueados accesos directos a siete colecciones y filtrado de catálogo')
const demoRoles=[['Jefe de Bodega',['stock']],['Encargado de Despacho',['stock','despachos']],['Post-Venta',['casos']]]
const extraKey=crypto.randomUUID()+'X8!'
for(const [i,[role]] of demoRoles.entries())await provision(server,{name:'Prueba '+i,id:'demo'+i,role},extraKey)
const password=crypto.randomUUID()+'A9!'
await provisionMaster(server,password)
await provision(server,{name:'Equipo Demo',id:'01',role:'Vendedor'},crypto.randomUUID()+'A9!')
const origin='https://127.0.0.1:9443'
const config={origin,owner:masterUid,protectedIds:[],enabled:false}
const handler=endpoint(server,config)
const result=await build({bundle:true,write:false,entryPoints:['../../index.tsx'],
  define:{'import.meta.env.MODE':'"mdf-demo"'},external:['./App'],plugins:[{name:'demo-context',setup(b){
    b.onResolve({filter:/\/store\/GlobalContext$/},()=>({path:process.cwd()+'/ScopedStore.tsx'}))
  }}],metafile:true})
assert.ok(!Object.keys(result.metafile.inputs).some(x=>x.includes('GlobalContext')))
const today=new Date().toISOString()
await db.doc('sales/order').set({vendedorUid:'mdf-01',numeroVenta:200,cliente:'Comprador ficticio',fecha:today.slice(0,10),hora:'11:00',timestamp:today,status:'Pendiente',tipoVenta:'Normal',codigoFardo:'MDF-001',cantidad:1,valorUnitario:150000,total:150000,estadoPago:'Pagado',estadoDespacho:'En Preparación',tipoDespacho:'Domicilio',vendedor:'Equipo Demo',telefono:'',direccion:'Prueba'})
await db.doc('incidents/example').set({codigoCaso:'PV-001',cliente:'Comprador ficticio',telefono:'',estado:'Nuevo',canal:'WhatsApp',motivo:'Consulta de prueba',prioridad:'Media',responsable:'Prueba',createdAt:today,updatedAt:today})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(5000)
 page.on("requestfailed",r=>console.log(new URL(r.url()).pathname,r.failure()?.errorText))
 page.on('pageerror',e=>console.log(e.message.slice(0,140)))
 await page.route('**/*',async route=>{
   const req=route.request()
   if(req.url().startsWith('http://127.0.0.1:9099/')){
     const response=await route.fetch({maxRedirects:0})
     return route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':origin}})
   }
   if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script src="/app.js"></script></body></html>'})
   if(req.url()===origin+'/assets/mdf-logo.png' && existsSync('../../public/assets/mdf-logo.png'))return route.fulfill({path:'../../public/assets/mdf-logo.png'})
   if(req.url()===origin+'/app.js')return route.fulfill({contentType:'application/javascript',body:result.outputFiles[0].text})
   if(req.url()===origin+'/api/catalogo')return route.fulfill({json:await catalog(db)})
   if(req.url()===origin+'/api/equipo'){
     try{
       const token=(await req.allHeaders()).authorization.slice(7)
       const json=await team(server,db,token,req.postDataJSON())
       return route.fulfill({json})
     }catch{return route.fulfill({status:403})}
   }
   if(req.url()===origin+'/api/resumen'){
     try{
       const token=(await req.allHeaders()).authorization.slice(7)
       return route.fulfill({json:await inventorySummary(server,db,token)})
     }catch{return route.fulfill({status:403})}
   }
   if(req.url()!==origin+'/api/mdf-access')return route.abort()
   let status
   await handler({method:req.method(),headers:await req.allHeaders(),body:req.postDataJSON()},
     {setHeader(){},status(code){status=code;return this},json(json){return route.fulfill({status,json})},end(){return route.fulfill({status,body:''})}})
 })
 await page.goto(origin+'/#/catalogo-publico')
 await page.getByText('POLERÓN DEMO',{exact:true}).first().waitFor()
 assert.ok(!/NO_PUBLICAR|71001|MDF-002|MDF-003/.test(await page.locator('body').innerText()))
 console.log('OK: pantalla pública de Cuaderno MDF en Chromium')
 const order={id:123456,financial_status:'paid',line_items:[{sku:'MDF-001',quantity:2}]}
 const events=await Promise.all([receive(db,order),receive(db,order)])
 assert.deepEqual(events.sort(),['applied','duplicate'])
 assert.equal((await catalog(db))[0].stockActual,3)
 await assert.rejects(receive(db,{...order,id:123457,line_items:[...order.line_items,{sku:'MDF-002',quantity:1}]}))
 assert.equal((await catalog(db))[0].stockActual,3)
 assert.equal((await db.collection('mdfSyncOrders').get()).size,1)
 await page.reload()
 await page.getByText('POLERÓN DEMO',{exact:true}).first().waitFor()
 await page.getByText('3',{exact:true}).first().waitFor()
 console.log('OK: pedido duplicado simultáneo descontado una vez, fallo parcial revertido, catálogo actualizado')
 await page.goto(origin+'/')
 await page.reload()
 const login=async value=>{
   await page.locator('input[type=password]').fill(value)
   await page.getByText('Entrar',{exact:true}).click()
 }
 const checkScreens=async actions=>{
    const nav=page.getByRole('navigation',{name:'Pantallas del Cuaderno'})
    await nav.waitFor()
    assert.equal(await nav.locator('button').count(),actions.length)
    for(const [i,action] of actions.entries()){
      await nav.locator('button').nth(i).click()
      const region=page.locator('[data-screen="'+action+'"]')
      await region.locator('div > *').first().waitFor({state:'attached'})
      if(action==='registrar'){
        await region.getByPlaceholder('NOMBRE COMPLETO DEL CLIENTE').fill('DEMO LOCAL')
        await region.locator('input[type=tel]').fill('000000000')
        await region.locator('input[list=stock-suggestions]').fill('MDF-001')
        await region.getByPlaceholder('VALOR',{exact:true}).fill('150000')
        await region.locator('button[type=submit]').click()
        for(let n=0;n<25;n++){
          const snapshot=await db.doc('stock/a').get()
          if(snapshot.data().stockActual===2)break
          await new Promise(done=>setTimeout(done,100))
        }
        assert.equal((await db.doc('stock/a').get()).data().stockActual,2)
        assert.equal((await db.doc('config/sales_counter').get()).data().lastSaleNumber,201)
        console.log('OK: venta desde formulario real en emulador')
      }
      console.log('OK: pantalla '+action)
    }
 }
 await login(crypto.randomUUID())
 await page.getByText(/No se pudo iniciar/).waitFor()
 await login(password)
 await page.getByText(/3 artículos · 2 con stock/).waitFor()
 const verify=page.getByText('Verificar mi acceso')
 await verify.click()
 await page.getByText(/Los cambios siguen bloqueados/).waitFor()
 assert.equal(await page.locator('select').isDisabled(),true)
 config.enabled=true
 await verify.click()
 await page.getByText(/Elige un trabajador/).waitFor()
 assert.equal(await page.locator('select option').count(),5)
 await page.locator('select').selectOption('mdf-01')
 const key=crypto.randomUUID()+'X8!'
 for(const field of await page.locator('fieldset input').all())await field.fill(key)
 page.once('dialog',d=>d.accept())
 await page.getByText('Guardar clave').click()
 await page.getByText(/Clave actualizada/).waitFor()
 await page.getByText('Cerrar sesión de prueba').click()
 await page.getByText(/Sesión de prueba cerrada/).waitFor()
 await page.getByLabel('Usuario',{exact:true}).fill('Equipo Demo')
 await login(key)
 await page.getByText('Mis ventas',{exact:true}).waitFor()
 await checkScreens(['registrar','ventas'])
 assert.equal(await verify.count(),0)
 assert.equal(await page.getByText('Enviar a ruta',{exact:true}).count(),0)
 await page.getByText('Cerrar sesión de prueba').click()
 await page.getByText(/Sesión de prueba cerrada/).waitFor()
 for(const [i,[role,actions]] of demoRoles.entries()){
   await page.getByLabel('Usuario',{exact:true}).fill('Prueba '+i)
   await login(extraKey)
   await checkScreens(actions)
   await page.getByText('Cerrar sesión de prueba').click()
   await page.getByText(/Sesión de prueba cerrada/).waitFor()
 }
 await page.getByLabel('Usuario',{exact:true}).fill('ADMINISTRADOR MAESTRO')
 await login(password)
 await verify.waitFor()
 console.log('OK: formulario, verificación previa, renovación, cierre y reingreso maestro')
}finally{await browser.close()}
