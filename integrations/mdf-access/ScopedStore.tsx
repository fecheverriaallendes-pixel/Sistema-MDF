import React from 'react'
// This provider is only substituted in the isolated mdf-demo build.
export const ScopedStore=React.createContext<any>(null)
export function useStore(){
  const value=React.useContext(ScopedStore)
  if(!value)throw Error('Falta la sesión verificada')
  return value
}
