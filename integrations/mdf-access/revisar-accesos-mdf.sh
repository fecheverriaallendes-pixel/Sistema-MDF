#!/usr/bin/env bash
# Ejecutar con bash en Google Cloud Shell. Nunca pasar claves como argumentos.
set +x
set -euo pipefail
umask 077
[[ -t 0 && -t 1 && $# == 0 ]] || exit 1
[[ "$(gcloud config get-value project)" == cuaderno-mdf ]] || { echo "Selecciona cuaderno-mdf en Google Cloud antes de continuar."; exit 1; }
unset FIRESTORE_EMULATOR_HOST NODE_TLS_REJECT_UNAUTHORIZED NODE_EXTRA_CA_CERTS FIREBASE_AUTH_EMULATOR_HOST FIREBASE_CONFIG GOOGLE_APPLICATION_CREDENTIALS NODE_OPTIONS
export GOOGLE_CLOUD_PROJECT=cuaderno-mdf
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
node -e 'if(parseInt(process.versions.node)<20)process.exit(1)' || { echo 'Se requiere Node 20 o superior'; exit 1; }
npm install --registry=https://registry.npmjs.org --ignore-scripts --no-fund --no-audit --no-save firebase-admin@13.10.0
cat > identity.mjs <<'MODULE'
// Shared by the client and the trusted provisioning process. No credentials here.
export const roles = new Set(['Vendedor','Jefe de Bodega','Bodeguero / Operario',
  'Chofer / Conductor','Peoneta / Cuadrilla Carga','Encargado de Despacho',
  'Administrador','Transportista','Post-Venta','Otro Personal'])

export const masterUid='mdf-master'
export const masterName='ADMINISTRADOR MAESTRO'
export function isMaster(uid,c){
  return uid===masterUid && c?.mdfMaster===true && c.mdfId==='master' &&
    c.mdfName===masterName && c.mdfRole==='Administrador' && c.mdfStaff===true
}

export async function alias(name) {
  if(typeof name!=='string') throw Error('Usuario inválido')
  const key=name.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('es-CL')
  if(!key||key.length>120||/[\p{C}]/u.test(key)) throw Error('Usuario inválido')
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  // Internal identifier only. No email is sent or required from employees.
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')+'@staff.mdf.invalid'
}

export function session(uid,claims) {
  if(!uid || claims?.firebase?.sign_in_provider!=='password'||claims.mdfStaff!==true||
    !roles.has(claims.mdfRole)||!claims.mdfId||typeof claims.mdfName!=='string'||!claims.mdfName.trim())
    throw Error('Cuenta sin autorización MDF')
  const master=isMaster(uid,claims)
  if((uid===masterUid||claims.mdfId==='master'||claims.mdfMaster===true)&&!master)
    throw Error('Identidad maestra inconsistente')
  return Object.freeze({uid,isMaster:master,id:claims.mdfId,nombre:claims.mdfName,rol:claims.mdfRole})
}
MODULE
cat > readiness.mjs <<'MODULE'
import {isMaster,roles} from './identity.mjs'
export async function readiness(db,auth){
 const staff=await db.collection('staff').select('rol','activo','tieneAccesoSistema','soloNomina').get()
 const active=staff.docs.filter(d=>{
   const x=d.data()
   return x.activo!==false&&x.tieneAccesoSistema!==false&&x.soloNomina!==true
 })
 const ids=['mdf-master','mdf-backup',...active.map(d=>'mdf-'+d.id).filter(i=>/^mdf-[-a-zA-Z0-9_]{1,90}$/.test(i))]
 const users=new Map(),unique=[...new Set(ids)]
 for(let i=0;i<unique.length;i+=100){
   const r=await auth.getUsers(unique.slice(i,i+100).map(uid=>({uid})))
   for(const u of r.users)if(!u.disabled)users.set(u.uid,u.customClaims)
 }
 const b=users.get('mdf-backup')
 const summary={
  'Maestro habilitado':isMaster('mdf-master',users.get('mdf-master'))?'sí':'revisar',
  'Respaldo habilitado':b?.mdfId==='backup'&&b.mdfMaster===false&&b.mdfStaff===true&&b.mdfName==='ADMINISTRADOR RESPALDO'&&b.mdfRole==='Administrador'?'sí':'revisar',
  'Fichas con posible acceso':active.length,
  'Acceso por confirmar':0,
  'Sin coincidencia de ID y rol':0
 }
 for(const d of active){
   const x=d.data(),c=users.get('mdf-'+d.id)
   const key=roles.has(x.rol)?x.rol:'Rol sin clasificar'
   summary[key]=(summary[key]||0)+1
   if(x.tieneAccesoSistema!==true)summary['Acceso por confirmar']++
   if(['master','backup'].includes(d.id)||!roles.has(x.rol)||c?.mdfStaff!==true||c.mdfMaster!==false||c.mdfRole!==x.rol||c.mdfId!==d.id)summary['Sin coincidencia de ID y rol']++
 }
 const stock=await db.collection('stock').select('stockActual','disponible').get()
 summary['Saldo cero marcado disponible']=0
 summary['Saldo positivo marcado no disponible']=0
 summary['Saldo o indicador inválido']=0
 for(const d of stock.docs){
   const {stockActual:q,disponible:f}=d.data()
   if(!Number.isSafeInteger(q)||q<0||typeof f!=='boolean')summary['Saldo o indicador inválido']++
   else if(q===0&&f)summary['Saldo cero marcado disponible']++
   else if(q>0&&!f)summary['Saldo positivo marcado no disponible']++
 }
 return summary
}
MODULE
cat > report.mjs <<'NODE'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'
import {readiness} from './readiness.mjs'
const app=initializeApp({projectId:'cuaderno-mdf'})
try{
 console.table(await readiness(getFirestore(app,'(default)'),getAuth(app)))
 console.log('Solo lectura. Los conteos no acreditan acceso efectivo ni reglas seguras.')
}catch{
 console.error('No fue posible completar el diagnóstico de Auth y Firestore. Sin escrituras.')
 process.exitCode=1
}finally{await deleteApp(app)}
NODE
node report.mjs
