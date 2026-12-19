#!/usr/bin/env bash
# Ejecutar con bash en Google Cloud Shell. Nunca pasar claves como argumentos.
set +x
set -euo pipefail
umask 077
[[ -t 0 && -t 1 && $# == 0 ]] || exit 1
[[ "$(gcloud config get-value project)" == cuaderno-mdf ]] || { echo "Selecciona cuaderno-mdf en Google Cloud antes de continuar."; exit 1; }
unset FIREBASE_AUTH_EMULATOR_HOST FIREBASE_CONFIG GOOGLE_APPLICATION_CREDENTIALS NODE_OPTIONS
export GOOGLE_CLOUD_PROJECT=cuaderno-mdf
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
node -e 'if(parseInt(process.versions.node)<20)process.exit(1)' || { echo 'Se requiere Node 20 o superior'; exit 1; }
npm install --registry=https://registry.npmjs.org --ignore-scripts --no-fund --no-audit --no-save firebase-admin@13.10.0
cat > prueba.mjs <<'NODE'
import {initializeApp,applicationDefault} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const projectId='cuaderno-mdf', appId='1:572000073170:web:68e4cb81863730a6b7c40b'
const name='ADMINISTRADOR MAESTRO'
const email=createHash('sha256').update(name.toLowerCase()).digest('hex')+'@staff.mdf.invalid'
const credential=applicationDefault()
const auth=getAuth(initializeApp({projectId,credential}))
let stage='configuración de la aplicación'
try {
  const response=await fetch('https://firebase.googleapis.com/v1beta1/projects/'+projectId+'/webApps/'+appId+'/config',{
    headers:{Authorization:'Bearer '+(await credential.getAccessToken()).access_token},redirect:'error',signal:AbortSignal.timeout(20000)})
  if(!response.ok) throw Error()
  const config=await response.json()
  if(config.projectId!==projectId||config.appId!==appId||!config.apiKey) throw Error()
  stage='inicio de sesión con contraseña'
  const password=readFileSync(0,'utf8')
  if(!password) throw Error()
  const result=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(config.apiKey),{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})})
  const data=await result.json()
  if(!result.ok || !data.idToken){
    const code=data.error?.message
    if(['INVALID_LOGIN_CREDENTIALS','INVALID_PASSWORD','USER_DISABLED','TOO_MANY_ATTEMPTS_TRY_LATER','OPERATION_NOT_ALLOWED','EMAIL_NOT_FOUND'].includes(code)) console.log(code)
    throw Error()
  }
  stage='verificación de identidad y permisos'
  const user=await auth.verifyIdToken(data.idToken,true)
  if(user.uid!=='mdf-master'||user.email!==email||user.firebase?.sign_in_provider!=='password'||
     user.mdfName!==name||user.mdfMaster!==true||user.mdfStaff!==true||
     user.mdfId!=='master'||user.mdfRole!=='Administrador')throw Error()
  console.log('Acceso y rol de ADMINISTRADOR MAESTRO verificados en Firebase.')
} catch {
  console.error('Prueba detenida en '+stage+'.')
  process.exitCode=1
}
NODE
IFS= read -rs -p 'Contraseña de ADMINISTRADOR MAESTRO ya creada: ' mdf_test_password
echo
printf '%s' "$mdf_test_password" | node prueba.mjs
