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
