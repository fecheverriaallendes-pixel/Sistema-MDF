/// <reference types="vite/client" />
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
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

export const localStaffPilot = import.meta.env.DEV && import.meta.env.VITE_MDF_LOCAL_STAFF_PILOT === '1';
const pilotProject = 'demo-mdf-staging';
const app = initializeApp(localStaffPilot ? {
  projectId: pilotProject,
  apiKey: 'demo-mdf-staging',
  authDomain: 'localhost',
  storageBucket: pilotProject + '.appspot.com',
} : firebaseConfig);

export const db = getFirestore(app, localStaffPilot ? '(default)' : firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

if (localStaffPilot) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}
