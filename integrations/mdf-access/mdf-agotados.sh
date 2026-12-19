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
cat > zero-stock.mjs <<'MODULE'
const valid=code=>typeof code==='string'&&/^MDF-[A-Z0-9-]{1,80}$/.test(code)
export async function scan(db){
 const {docs}=await db.collection('stock').select('codigo','stockActual','disponible').get()
 const n=new Map()
 for(const d of docs){const c=d.data().codigo;n.set(c,(n.get(c)||0)+1)}
 const zeros=[],held=[]
 let skipped=0
 for(const d of docs){
   const {codigo,stockActual:q,disponible:f}=d.data()
   if(!valid(codigo)||n.get(codigo)!==1||!Number.isSafeInteger(q)||q<0||typeof f!=='boolean'||!d.updateTime){
     skipped++;continue
   }
   if(q===0&&f)zeros.push(d)
   if(q>0&&!f)held.push({codigo,saldo:q})
 }
 return {zeros,held,skipped,total:docs.length}
}
export async function applyZeros(db,docs){
 if(!docs.length||docs.length>240||new Set(docs.map(d=>d.data().codigo)).size!==docs.length)
   throw Error('Lote inválido')
 const batch=db.batch()
 for(const d of docs){
   const r=d.data()
   if(d.ref.parent.path!=='stock'||!valid(r.codigo)||r.stockActual!==0||r.disponible!==true||!d.updateTime)
     throw Error('Fuera del alcance')
   batch.update(d.ref,{disponible:false},{lastUpdateTime:d.updateTime})
 }
 await batch.commit()
}
MODULE
cat > run-zeros.mjs <<'MODULE'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {createInterface} from 'node:readline/promises'
import {writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {scan,applyZeros} from './zero-stock.mjs'
if(!process.stdin.isTTY||!process.stdout.isTTY||process.env.GOOGLE_CLOUD_PROJECT!=='cuaderno-mdf'||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Se requiere Cloud Shell de cuaderno-mdf')
const app=initializeApp({projectId:'cuaderno-mdf'})
const db=getFirestore(app,'(default)')
let stage='lectura'
function report({zeros,held,skipped,total}){
 console.log('Fichas:',total,'| Cero con disponible sí:',zeros.length,'| Positivas bloqueadas:',held.length,'| Excluidas:',skipped)
 if(held.length)console.table(held)
}
async function main(){
 const before=await scan(db)
 report(before)
 const {zeros}=before
 if(!zeros.length||zeros.length>240){console.log('Sin cambios.');return}
 const file=join(homedir(),'mdf-agotados-'+Date.now()+'.json')
 const entries=zeros.map(d=>({id:d.id,...d.data(),version:d.updateTime.toDate().toISOString()}))
 stage='respaldo local'
 writeFileSync(file,JSON.stringify(entries,null,2),{flag:'wx',mode:0o600})
 console.log('Respaldo de los campos revisados en',file)
 console.log(zeros.map(d=>d.data().codigo).sort().join(' '))
 console.log('Solo se cambiará disponible a false en estas fichas con saldo cero. Enter cancela.')
 const token='AGOTADOS '+zeros.length
 const tty=createInterface({input:process.stdin,output:process.stdout})
 let answer
 try{answer=await tty.question('Para aplicar escribe '+token+' y pulsa Enter: ')}finally{tty.close()}
 if(answer!==token){console.log('Cancelado. Sin cambios.');return}
 stage='confirmación del lote'
 await applyZeros(db,zeros)
 stage='verificación posterior'
 console.log('Lote confirmado:',zeros.length)
 report(await scan(db))
}
try{await main()}catch(e){
 console.error('Interrupción en',stage)
 if(stage==='confirmación del lote'&&e.code===9)console.error('Cambió una ficha. Lote rechazado, revisar cantidades.')
 else if(stage==='confirmación del lote'||stage==='verificación posterior')console.error('Verifica el estado con revisar-accesos-mdf.sh antes de repetir.')
 else console.error('No se enviaron cambios.')
 process.exitCode=1
}finally{await deleteApp(app)}
MODULE
node run-zeros.mjs
