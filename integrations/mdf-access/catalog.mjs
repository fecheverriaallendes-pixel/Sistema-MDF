import {confirmedPriceOK} from "../mdf-sync/rules.mjs"
// Return null to remove an entry from the public projection. Never copy raw documents.
export function publicItem(row){
  const {codigo,stockActual,precioSugerido,unidad}=row??{}
  if(!confirmedPriceOK(row??{})||row.disponible===false||typeof codigo!=='string'||!/^MDF-[A-Z0-9-]+$/.test(codigo)||
    !Number.isSafeInteger(stockActual)||stockActual<1||
    !Number.isSafeInteger(precioSugerido)||precioSugerido<1||
    (unidad!=='PIEZA'&&precioSugerido<10000)) return null
  const out={id:codigo,codigo,stockActual,precioSugerido}
  for(const key of ['tipo','proveedor','categoria','unidad','temporada','generoSegmento','estilo','tallas','pesoKg','peso','calidad','descripcion']){
    const x=row[key]
    if(typeof x==='string'||Number.isFinite(x)) out[key]=x
  }
  return out.tipo?out:null
}
