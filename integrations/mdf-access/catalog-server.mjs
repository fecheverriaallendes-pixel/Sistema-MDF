import {publicItem} from './catalog.mjs'
import {isMaster} from './identity.mjs'
const fields=['codigo','tipo','categoria','unidad','temporada','generoSegmento','estilo','tallas','pesoKg','peso','calidad','descripcion','proveedor','precioSugerido','stockActual','disponible']

export async function catalog(db){
  const docs=await db.collection('stock').where('stockActual','>',0).select(...fields).get()
  const seen=new Set(),duplicates=new Set(),items=[]
  for(const doc of docs.docs){
    const row=doc.data()
    if(seen.has(row.codigo))duplicates.add(row.codigo)
    seen.add(row.codigo)
    const item=publicItem(row)
    if(item) items.push(item)
  }
  return items.filter(x=>!duplicates.has(x.codigo))
}

export async function inventorySummary(auth,db,token){
  const t=await auth.verifyIdToken(token,true)
  if(t.firebase?.sign_in_provider!=='password'||!isMaster(t.uid,t))throw Error('Acceso denegado')
  const owner=await auth.getUser(t.uid)
  if(owner.disabled||!isMaster(owner.uid,owner.customClaims))throw Error('Acceso denegado')
  const snapshot=await db.collection('stock').select('stockActual').get()
  return {articles:snapshot.size,available:snapshot.docs.filter(d=>d.data().stockActual>0).length}
}
