import {mountTeam} from './team-panel.mjs'
import {loginMdf,logoutMdf} from './client.mjs'
import {masterName} from './identity.mjs'
import {mountPanel} from './panel.mjs'

// This isolated view never mounts on the default Firebase app.
export async function mountAccess(root,auth){
  if(auth.app.name!=='mdf-access-preview'||auth.app.options.projectId!=='demo-mdf-access'||!auth.emulatorConfig)
    throw Error('Solo disponible en el emulador local')
  await auth.authStateReady()
  if(auth.currentUser)throw Error('Conserva tu sesión abierta y usa una ventana privada para la prueba.')
  root.innerHTML=`<main lang="es"><small>CUADERNO MDF · ENTORNO DE PRUEBA</small>
    <h1>Acceso del equipo</h1>
    <p>Usa solo la cuenta de prueba. No escribas tu clave real.</p>
    <form><label>Usuario <input required autocomplete="off"></label>
    <label>Clave de prueba <input type="password" required autocomplete="off"></label>
    <button>Entrar</button></form>
    <p role="status"></p><section></section><button hidden type="button">Cerrar sesión de prueba</button></main>`
  const form=root.querySelector('form'),[user,key]=form.querySelectorAll('input')
  const submit=form.querySelector('button'),exit=root.querySelector('main > button')
  const msg=root.querySelector('p[role]'),slot=root.querySelector('section')
  user.value=masterName
  let dispose
  form.onsubmit=async event=>{
    event.preventDefault()
    submit.disabled=true
    try{
      const account=await loginMdf(auth,user.value,key.value)

      dispose=account.isMaster?mountPanel(slot,auth):await mountTeam(slot,auth)
      msg.textContent='Sesión de prueba iniciada.'
      form.hidden=true
      exit.hidden=false
    }catch{await logoutMdf(auth);slot.replaceChildren();msg.textContent='No se pudo iniciar sesión. Revisa la clave de prueba.'}
    finally{key.value='';submit.disabled=false}
  }
  exit.onclick=async()=>{
    await logoutMdf(auth)
    dispose?.()
    form.hidden=false
    exit.hidden=true
    msg.textContent='Sesión de prueba cerrada.'
  }
}
