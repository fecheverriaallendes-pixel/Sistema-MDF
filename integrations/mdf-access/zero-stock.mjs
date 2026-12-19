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
