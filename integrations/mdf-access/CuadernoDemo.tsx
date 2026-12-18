import React, { useEffect, useState } from 'react'
import {createRoot} from 'react-dom/client'
import {initializeApp} from 'firebase/app'
import {getAuth,connectAuthEmulator,onAuthStateChanged} from 'firebase/auth'
import CatalogoVista from '../../pages/CatalogoVista'
import {mountAccess} from './preview.mjs'
import type { StockItem } from '../../types'

function PublicCatalog(){
  const [items,setItems]=useState<StockItem[]|null>(null)
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    const c=new AbortController()
    fetch('/api/catalogo',{credentials:'omit',cache:'no-store',signal:c.signal})
      .then(async response=>{
        if(!response.ok)throw Error()
        const data=await response.json()
        if(!Array.isArray(data))throw Error()
        setItems(data)
      }).catch(()=>{if(!c.signal.aborted)setFailed(true)})
    return ()=>c.abort()
  },[])
  if(failed)return <p role="alert">No pudimos cargar el catálogo. Vuelve a intentarlo.</p>
  return items===null?<p>Cargando catálogo…</p>:<CatalogoVista stock={items}/>
}

export async function mountDemo(root:HTMLElement){
  if(!['localhost','127.0.0.1'].includes(location.hostname))throw Error('Solo entorno local')
  window.addEventListener('hashchange',()=>location.reload())
  if(location.hash==='#/catalogo-publico'){
    createRoot(root).render(<PublicCatalog/>)
    return
  }
  const app=initializeApp({projectId:'demo-mdf-access',apiKey:'demo-only'},'mdf-access-preview')
  const auth=getAuth(app)
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true})
  await mountAccess(root,auth)
  const summary=document.createElement('p')
  root.appendChild(summary)
  onAuthStateChanged(auth,async user=>{
    summary.textContent=''
    if(!user || user.uid!=='mdf-master')return
    try{
      const response=await fetch('/api/resumen',{cache:'no-store',headers:{Authorization:'Bearer '+await user.getIdToken()}})
      if(!response.ok)throw Error()
      const data=await response.json()
      if(auth.currentUser===user)summary.textContent='Inventario de prueba · '+data.articles+' artículos · '+data.available+' con stock'
    }catch{if(auth.currentUser===user)summary.textContent='Inventario restringido'}
  })
}
