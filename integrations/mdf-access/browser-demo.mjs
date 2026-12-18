import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {masterUid} from './identity.mjs'
import {endpoint} from './endpoint.mjs'
import {provisionMaster,provision} from './provision.mjs'
const projectId='demo-mdf-access'
assert.equal(process.env.GCLOUD_PROJECT,projectId)
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099')
const server=getAuth(initializeApp({projectId}))
const password=crypto.randomUUID()+'A9!'
await provisionMaster(server,password)
await provision(server,{name:'Equipo Demo',id:'01',role:'Vendedor'},crypto.randomUUID()+'A9!')
const origin='https://127.0.0.1:9443'
const config={origin,owner:masterUid,protectedIds:[],enabled:false}
const handler=endpoint(server,config)
const result=await build({bundle:true,write:false,stdin:{resolveDir:process.cwd(),contents:`
  import {initializeApp} from 'firebase/app'
  import {getAuth,connectAuthEmulator} from 'firebase/auth'
  import {mountAccess} from './preview.mjs'
  const auth=getAuth(initializeApp({projectId:'demo-mdf-access',apiKey:'demo-only'},'mdf-access-preview'))
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true})
  mountAccess(document.body,auth)
`}})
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
   if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"></head><body><script src="/app.js"></script></body></html>'})
   if(req.url()===origin+'/app.js')return route.fulfill({contentType:'application/javascript',body:result.outputFiles[0].text})
   if(req.url()!==origin+'/api/mdf-access')return route.abort()
   let status
   await handler({method:req.method(),headers:await req.allHeaders(),body:req.postDataJSON()},
     {setHeader(){},status(code){status=code;return this},json(json){return route.fulfill({status,json})},end(){return route.fulfill({status,body:''})}})
 })
 await page.goto(origin)
 const login=async value=>{
   await page.locator('input[type=password]').fill(value)
   await page.getByText('Entrar',{exact:true}).click()
 }
 await login(crypto.randomUUID())
 await page.getByText(/No se pudo iniciar/).waitFor()
 await login(password)
 const verify=page.getByText('Verificar mi acceso')
 await verify.click()
 await page.getByText(/Los cambios siguen bloqueados/).waitFor()
 assert.equal(await page.locator('select').isDisabled(),true)
 config.enabled=true
 await verify.click()
 await page.getByText(/Elige un trabajador/).waitFor()
 assert.equal(await page.locator('select option').count(),2)
 await page.locator('select').selectOption('mdf-01')
 const key=crypto.randomUUID()+'X8!'
 for(const field of await page.locator('fieldset input').all())await field.fill(key)
 page.once('dialog',d=>d.accept())
 await page.getByText('Guardar clave').click()
 await page.getByText(/Clave actualizada/).waitFor()
 await page.getByText('Cerrar sesión de prueba').click()
 await page.getByText(/Sesión de prueba cerrada/).waitFor()
 await login(password)
 await verify.waitFor()
 console.log('OK: formulario, verificación previa, renovación, cierre y reingreso maestro')
}finally{await browser.close()}
