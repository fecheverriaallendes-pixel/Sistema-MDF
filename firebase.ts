import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import firebaseConfig from './firebase-applet-config.json';

// Limpiar claves antiguas/pesadas de localStorage que pueden saturar la cuota de 5MB del navegador
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (
        key.startsWith('firestore_') ||
        key === 'mdf_sales' ||
        key === 'mdf_stock' ||
        key === 'mdf_stock_history' ||
        key === 'mdf_label_prints' ||
        key === 'mdf_deleted_sales' ||
        key === 'mdf_salary_deductions'
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {}
    });
  } catch {}
}

const app = initializeApp(firebaseConfig);

// Copia local compartida entre pestañas. Al recargar o reconectar antes de 30 minutos, Firestore
// envía solo lo que cambió en vez de cobrar de nuevo todas las ventas. Los cambios siguen llegando
// en vivo. Si el navegador no permite guardar datos, Firebase usa memoria, como antes.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
    cacheSizeBytes: 200 * 1024 * 1024
  })
}, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
