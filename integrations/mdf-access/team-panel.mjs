import {mountScreens} from './Screens'
export async function mountTeam(root,auth){
  const who=auth.currentUser
  const area=document.createElement('section')
  const title=document.createElement('h2'),notice=document.createElement('p'),list=document.createElement('div')
  notice.setAttribute('role','status')
  async function call(action,data={}){
    if(!who||auth.currentUser!==who)throw Error()
    const response=await fetch('/api/equipo',{method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+await who.getIdToken()},
      body:JSON.stringify({...data,action})})
    if(!response.ok||who!==auth.currentUser)throw Error()
    return response.json()
  }
  const profile=await call('perfil')
  const {role,actions}=profile
  title.textContent=role
  area.append(title,notice,list)
  root.replaceChildren(area)
  const slot=document.createElement('div')
  area.append(slot)
  const views=mountScreens(slot,profile,call)
  const names={catalogo:'Catálogo',ventas:'Mis ventas',stock:'Inventario',pedidos:'Pedidos por preparar',despachos:'Despachos',casos:'Casos de posventa'}
  const buttons={preparar:'Marcar preparado',despachar:'Enviar a ruta',comentar:'Agregar comentario',registrar:'Registrar venta'}
  async function refresh(){
    const fragment=document.createDocumentFragment()
    for(const [view,label] of Object.entries(names)){
      if(!actions.includes(view))continue
      const heading=document.createElement('h3')
      heading.textContent=label
      fragment.append(heading)
      for(const row of await call(view)){
        const line=document.createElement('p')
        line.textContent=Object.entries(row).filter(([k])=>k!=='id').map(([,v])=>v).join(' · ')+' '
        const action=({catalogo:'registrar',pedidos:'preparar',despachos:'despachar',casos:'comentar'})[view]
        if(actions.includes(action)){
          const button=document.createElement('button')
          button.textContent=buttons[action]
          const data={id:row.id}
          button.onclick=async()=>{
            if(action==='registrar'&&!data.codigo){
              const cliente=window.prompt('Nombre ficticio del cliente')
              if(!cliente)return
              const cantidad=Number(window.prompt('Cantidad de prueba','1'))
              if(!Number.isSafeInteger(cantidad)||cantidad<1||cantidad>row.stockActual)return
              Object.assign(data,{id:crypto.randomUUID(),codigo:row.codigo,cliente,cantidad})
            }
            if(action==='comentar'){data.text=window.prompt('Comentario de prueba');if(!data.text)return}
            button.disabled=true
            try{
              await call(action,data)
              notice.textContent='Cambio guardado en la prueba.'
              await refresh()
              await views.refresh()
            }catch{notice.textContent='Revisa los datos y el estado del pedido antes de continuar.';button.disabled=false}
          }
          line.append(button)
        }
        fragment.append(line)
      }
    }
    list.replaceChildren(fragment)
  }
  try{await refresh()}catch(err){views.dispose();area.remove();throw err}
  return ()=>{views.dispose();area.remove()}
}
