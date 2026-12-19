import React from 'react'
import {createRoot} from 'react-dom/client'
import {MemoryRouter} from 'react-router-dom'
import RegistrarVenta from '../../pages/RegistrarVenta'
import Ventas from '../../pages/Ventas'
import Stock from '../../pages/Stock'
import Despachos from '../../pages/Despachos'
import PostVenta from '../../pages/PostVenta'
import {ScopedStore} from './ScopedStore'

const screens=[
  ['registrar','Registrar venta',RegistrarVenta],
  ['ventas','Ventas',Ventas],
  ['stock','Inventario',Stock],
  ['despachos','Despachos',Despachos],
  ['casos','Posventa',PostVenta]
] as const

export function mountScreens(slot:HTMLElement,profile:any,call:Function){
  const root=createRoot(slot)
  const available=screens.filter(([action])=>profile.actions.includes(action))
  let generation=0
  let current=''
  const open=async(action:string)=>{
    const screen=available.find(([key])=>key===action)
    if(!screen)return
    current=action
    const seq=++generation
    const [,label,View]=screen
    root.render(<p>Consultando {label}…</p>)
    try{
      const data:any={}
      const queries:Record<string,string[]>={registrar:['catalogo','ventas'],ventas:['catalogo','ventas'],stock:['stock'],despachos:['stock','despachos'],casos:['casos']}
      await Promise.all(queries[action].map(async k=>{data[k]=await call(k)}))
      if(seq!==generation)return
      const currentUser={id:profile.id,nombre:profile.name,rol:profile.role}
      const stock=(data.stock||data.catalogo||[]).map((x:any)=>({...x,id:x.codigo,proveedor:x.proveedor||'',disponible:x.stockActual>0}))
      let requestId=crypto.randomUUID()
      const addSale=async (form:any)=>{
        const fields=['cliente','telefono','direccion','rut','agencia','tipoDespacho','observaciones','tipoVenta']
        const values=Object.fromEntries(fields.map(key=>[key,form[key]]))
        const items=(form.items||[form]).map(({codigoFardo,cantidad,valorUnitario}:any)=>({codigoFardo,cantidad,valorUnitario}))
        try{
          const sale=await call('registrar',{...values,id:requestId,items})
          requestId=crypto.randomUUID()
          return sale
        }catch(error){
          window.alert('Registro no confirmado. Revisa disponibilidad y precio antes de repetir la venta.')
          throw error
        }
      }
      const store={addSale,
        currentUser,staff:[currentUser],stock,sales:(data.ventas||data.despachos||[]).map((s:any)=>({telefono:'',direccion:'',fecha:s.timestamp?.slice(0,10)||'',...s})),
        customers:[],deletedSales:[],labelPrintLogs:[],stockHistory:[],valesEntrada:[],
        incidents:data.casos||[],coupons:[],carriers:[],settings:{},playSound:()=>{},getSalePrintLogs:()=>[]
      }
      root.render(<section data-screen={action}>
        <strong>{label} · {action==='registrar'?'Registro de prueba':'Vista de consulta del piloto'}</strong>
        <p>{action==='registrar'?'Solo datos ficticios. Las ventas quedan pendientes de pago y se valida el precio de catálogo.':'Usa el panel de prueba para registrar cambios.'}</p>
        <div inert={action!=='registrar'}><ScopedStore.Provider value={store}>
          <React.Fragment key={action}><MemoryRouter><View/></MemoryRouter></React.Fragment>
        </ScopedStore.Provider></div>
      </section>)
    }catch{if(seq===generation)root.render(<p>No se pudo verificar el acceso.</p>)}
  }
  const nav=document.createElement('nav')
  nav.setAttribute('aria-label','Pantallas del Cuaderno')
  for(const [key,label] of available){
    const btn=document.createElement('button')
    btn.textContent='Ver '+label
    btn.onclick=()=>void open(key)
    nav.append(btn)
  }
  slot.before(nav)
  return {refresh:()=>current&&open(current),dispose:()=>{generation++;nav.remove();root.unmount()}}
}
