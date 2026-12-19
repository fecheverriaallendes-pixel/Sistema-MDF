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
cat > alta.mjs <<'NODE'
import {initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const uid='mdf-master', name='ADMINISTRADOR MAESTRO'
const email=createHash('sha256').update(name.toLowerCase()).digest('hex')+'@staff.mdf.invalid'
const claims={mdfId:'master',mdfStaff:true,mdfRole:'Administrador',mdfName:name,mdfMaster:true}
const auth=getAuth(initializeApp({projectId:'cuaderno-mdf'}))
let created=false
try {
  const {users}=await auth.getUsers([{uid},{email}])
  if(users.length) throw Error('reserved')
  if(process.argv[2]==='check') {
    console.log('Identidad disponible en cuaderno-mdf.')
  } else {
    const password=readFileSync(0,'utf8')
    if(password.length<14 || password.length>128 || password!==password.trim()) throw Error('password')
    await auth.createUser({uid,email,password,disabled:true})
    created=true
    await auth.setCustomUserClaims(uid,claims)
    const verify=async disabled=>{
      const row=await auth.getUser(uid)
      if(row.disabled!==disabled || row.email!==email || row.uid!==uid ||
        !Object.entries(claims).every(([k,v])=>row.customClaims?.[k]===v)) throw Error('verify')
    }
    await verify(true)
    await auth.updateUser(uid,{disabled:false})
    await verify(false)
    console.log('Cuenta maestra creada y verificada. Falta probar el inicio de sesión.')
  }
} catch(e) {
  console.error(e.message==='reserved'?'Ya existe el identificador. Sin cambios.':
    e.message==='password'?'La clave debe tener 14 a 128 caracteres sin espacios en los extremos.':
    'Alta interrumpida. '+(e.code||'Revisar configuración.'))
  if(created) console.error('Revisa el estado del usuario mdf-master en Firebase antes de continuar.')
  process.exitCode=1
}
NODE
node alta.mjs check
echo "Crear ADMINISTRADOR MAESTRO en Firebase Authentication de cuaderno-mdf. Conserva tu clave en un gestor seguro."
IFS= read -rs -p 'Nueva contraseña exclusiva de 14 a 128 caracteres: ' mdf_new_key
echo
IFS= read -rs -p 'Repite la contraseña: ' mdf_repeat_key
echo
[[ "$mdf_new_key" == "$mdf_repeat_key" ]] || { echo 'Las claves no coinciden. Sin cambios.'; exit 1; }
printf '%s' "$mdf_new_key" | node alta.mjs
