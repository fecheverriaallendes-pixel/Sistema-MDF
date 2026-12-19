#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
{
 head -14 alta-maestro.sh | sed 's/unset FIREBASE_AUTH_EMULATOR_HOST/unset FIRESTORE_EMULATOR_HOST NODE_TLS_REJECT_UNAUTHORIZED NODE_EXTRA_CA_CERTS FIREBASE_AUTH_EMULATOR_HOST/'
 for f in identity.mjs readiness.mjs; do
   echo "cat > $f <<'MODULE'"
   cat "$f"
   echo MODULE
 done
 cat <<'END'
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
END
} > revisar-accesos-mdf.sh
bash -n revisar-accesos-mdf.sh
