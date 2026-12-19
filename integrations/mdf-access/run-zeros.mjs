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
