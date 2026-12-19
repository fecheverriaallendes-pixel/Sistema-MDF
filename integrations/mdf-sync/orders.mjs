import {lines,manualSku} from './rules.mjs'
export async function receive(db,order){
  const items=lines(order)
  const marker=db.collection('mdfSyncOrders').doc(String(order.id))
  return db.runTransaction(async tx=>{
    if((await tx.get(marker)).exists) return 'duplicate'
    const updates=[],manual=[]
    for(const [sku,count] of items){
      if(manualSku(sku)){manual.push([sku,count]);continue}
      const found=await tx.get(db.collection('stock').where('codigo','==',sku).limit(2))
      if(found.size!==1) throw Error('SKU desconocido o duplicado')
      const doc=found.docs[0], before=doc.data().stockActual
      if(!Number.isSafeInteger(before)||before<count) throw Error('revisar cantidad')
      updates.push([doc.ref,before-count])
    }
    for(const [ref,stockActual] of updates) tx.update(ref,{stockActual,disponible:stockActual>0})
    tx.create(marker,{items:Object.fromEntries(items),manualReview:Object.fromEntries(manual),receivedAt:new Date()})
    return manual.length?'manual-review':'applied'
  })
}
