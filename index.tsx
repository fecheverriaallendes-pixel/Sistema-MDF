/// <reference types="vite/client" />
import React from 'react';
import ReactDOM from 'react-dom/client';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('No se encontró el contenedor de MDF');

async function start(root: HTMLElement) {
  if (import.meta.env.MODE === 'mdf-demo') {
    const {mountDemo} = await import('./integrations/mdf-access/CuadernoDemo');
    await mountDemo(root);
    return;
  }
  const [{default: App}, {StoreProvider}] = await Promise.all([
    import('./App'), import('./store/GlobalContext')
  ]);
  ReactDOM.createRoot(root).render(
    <React.StrictMode><StoreProvider><App /></StoreProvider></React.StrictMode>
  );
}
void start(rootElement);
