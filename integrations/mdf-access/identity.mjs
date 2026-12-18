// Shared by the client and the trusted provisioning process. No credentials here.
export const roles = new Set(['Vendedor','Jefe de Bodega','Bodeguero / Operario',
  'Chofer / Conductor','Peoneta / Cuadrilla Carga','Encargado de Despacho',
  'Administrador','Transportista','Post-Venta','Otro Personal'])

export const masterUid='mdf-master'
export const masterName='ADMINISTRADOR MAESTRO'
export function isMaster(uid,c){
  return uid===masterUid && c?.mdfMaster===true && c.mdfId==='master' &&
    c.mdfName===masterName && c.mdfRole==='Administrador' && c.mdfStaff===true
}

export async function alias(name) {
  if(typeof name!=='string') throw Error('Usuario inválido')
  const key=name.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('es-CL')
  if(!key||key.length>120||/[\p{C}]/u.test(key)) throw Error('Usuario inválido')
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  // Internal identifier only. No email is sent or required from employees.
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')+'@staff.mdf.invalid'
}

export function session(uid,claims) {
  if(!uid || claims?.firebase?.sign_in_provider!=='password'||claims.mdfStaff!==true||
    !roles.has(claims.mdfRole)||!claims.mdfId||typeof claims.mdfName!=='string'||!claims.mdfName.trim())
    throw Error('Cuenta sin autorización MDF')
  const master=isMaster(uid,claims)
  if((uid===masterUid||claims.mdfId==='master'||claims.mdfMaster===true)&&!master)
    throw Error('Identidad maestra inconsistente')
  return Object.freeze({uid,isMaster:master,id:claims.mdfId,nombre:claims.mdfName,rol:claims.mdfRole})
}
