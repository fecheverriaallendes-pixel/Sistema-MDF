// Mount only in the isolated preview of Configuración > Usuarios y Claves.
// auth must be the secondary Firebase app. Never pass the legacy MDF session.
export function mountPanel(root,auth){
  const owner=auth.currentUser
  if(auth.app.name!=='mdf-access-preview'||!owner)throw Error('Inicia sesión para continuar')
  const ui=document.createElement('form')
  ui.innerHTML=`
    <h2>Claves del equipo</h2>
    <p>Los administradores están protegidos. Esta acción solo cambia la clave del trabajador que elijas.</p>
    <button type="button">Verificar mi acceso</button>
    <fieldset disabled>
      <legend>Renovar una clave</legend>
      <label>Trabajador <select required><option value="">Selecciona una cuenta</option></select></label>
      <label>Clave nueva <input type="password" required autocomplete="new-password" minlength="14" maxlength="128"></label>
      <label>Repite la clave <input type="password" required autocomplete="new-password" minlength="14" maxlength="128"></label>
      <button type="submit">Guardar clave</button>
    </fieldset>
    <p role="status" aria-live="polite"></p>`
  root.replaceChildren(ui)
  const status=ui.querySelector('[role=status]'), field=ui.querySelector('fieldset')
  const select=ui.querySelector('select'), verify=ui.querySelector('button')
  const [first,second]=ui.querySelectorAll('input')
  let users=[]
  const clear=()=>{first.value='';second.value=''}
  select.onchange=clear
  async function call(body){
    if(auth.currentUser?.uid!==owner.uid)throw Error()
    const token=await owner.getIdToken(true)
    const response=await fetch('/api/mdf-access',{method:'POST',redirect:'error',mode:'same-origin',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)})
    if(!response.ok)throw Error()
    return response.json()
  }
  verify.onclick=async()=>{
    status.textContent='Verificando acceso…'
    field.disabled=true
    verify.disabled=true
    clear()
    select.options.length=1
    try{
      const check=await call({action:'verify'})
      if(check.verified!==true)throw Error()
      status.textContent='Acceso verificado. Los cambios siguen bloqueados.'
      users=(await call({action:'list'})).users
      for(const u of users)select.add(new Option(u.name+' · '+u.role+' · '+u.uid,u.uid))
      field.disabled=users.length===0
      status.textContent=users.length?'Acceso verificado. Elige un trabajador.':'No hay cuentas de trabajadores habilitadas.'
    }catch{
      if(!status.textContent.startsWith('Acceso verificado. Los cambios'))status.textContent='Inicia sesión de nuevo para verificar tus permisos.'
    }finally{verify.disabled=false}
  }
  ui.onsubmit=async e=>{
    e.preventDefault()
    const u=users.find(x=>x.uid===select.value)
    if(!u||field.disabled)return
    if(first.value!==second.value||first.value.trim()!==first.value){
      status.textContent='Las claves deben coincidir y no tener espacios al inicio o al final.'
      return
    }
    if(!window.confirm('¿Cambiar la clave de '+u.name+' ('+u.uid+') y revocar sus sesiones?'))return
    field.disabled=true
    verify.disabled=true
    try{
      const result=await call({action:'reset',uid:u.uid,name:u.name,password:first.value})
      if(result.changed!==true)throw Error()
      status.textContent=result.reviewSessions?'Clave actualizada. Revisa las sesiones pendientes.':'Clave actualizada. Se solicitó la revocación de las sesiones anteriores.'
    }catch{status.textContent='No se pudo confirmar el cambio. Comprueba el acceso antes de repetirlo.'}
    finally{clear();select.value='';verify.disabled=false}
  }
  return ()=>{clear();ui.remove()}
}
