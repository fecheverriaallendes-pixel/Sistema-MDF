import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, runTransaction, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { planInventoryUpdate } from '../inventory-pilot.mjs';

const projectId = 'demo-mdf-staging';
const authUrl = 'http://127.0.0.1:9099';
const documentsUrl = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;
const sku = 'MDF-PILOT-001';

async function seed(path, fields) {
  const response = await fetch(`${documentsUrl}/${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [
      k, typeof v === 'number' ? { integerValue: String(v) }
        : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v },
    ])) }),
  });
  assert.equal(response.ok, true, `Emulator seed failed at ${path}: ${response.status}`);
}

function client(name) {
  const app = initializeApp({ projectId, apiKey: 'demo-mdf-staging' }, name);
  const auth = getAuth(app);
  const db = getFirestore(app);
  connectAuthEmulator(auth, authUrl, { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}

const denied = error => error.code === 'permission-denied';
const seller = client('seller');
const visitor = client('visitor');
const outsider = client('outsider');

try {
  await seed(`stock/${sku}`, { codigo: sku, stockActual: 4, precioSugerido: 150000 });
  await seed(`catalog_public/${sku}`, { codigo: sku, stockActual: 4, precioSugerido: 150000 });
  await assert.rejects(getDoc(doc(visitor.db, 'stock', sku)), denied);
  await assert.rejects(getDocs(collection(visitor.db, 'sales')), denied);
  assert.equal((await getDoc(doc(visitor.db, 'catalog_public', sku))).data().stockActual, 4);
  await assert.rejects(updateDoc(doc(visitor.db, 'catalog_public', sku), { stockActual: 900 }), denied);

  const other = await createUserWithEmailAndPassword(outsider.auth, 'outsider@example.test', 'pilot-fixture-password');
  await assert.rejects(setDoc(doc(outsider.db, 'pilot_staff_identity', other.user.uid), {
    enabled: true, rol: 'Administrador',
  }), denied);
  await assert.rejects(getDoc(doc(outsider.db, 'stock', sku)), denied);

  const cred = await createUserWithEmailAndPassword(seller.auth, 'seller@example.test', 'pilot-fixture-password');
  const uid = cred.user.uid;
  await seed(`pilot_staff_identity/${uid}`, { nombre: 'Vendedor de prueba', rol: 'Vendedor', enabled: true });
  const stockRef = doc(seller.db, 'stock', sku);
  const saleRef = doc(seller.db, 'sales', 'pilot-sale-1');
  await assert.rejects(updateDoc(stockRef, { stockActual: 2, pilotLastSaleId: saleRef.id }), denied);

  await runTransaction(seller.db, async transaction => {
    const stock = await transaction.get(stockRef);
    const quantity = stock.data().stockActual;
    assert.equal(quantity, 4);
    transaction.set(saleRef, { pilotStaffUid: uid, pilotStockQuantities: { [sku]: 1 }, numeroVenta: 2001 });
    transaction.set(doc(seller.db, 'sale_numbers', '2001'), { saleId: saleRef.id });
    transaction.set(doc(seller.db, 'config', 'sales_counter'), { lastSaleNumber: 2001 });
    transaction.update(stockRef, { stockActual: quantity - 1, pilotLastSaleId: saleRef.id });
  });

  const remaining = (await getDoc(stockRef)).data().stockActual;
  assert.equal(remaining, 3);
  const plan = planInventoryUpdate(sku, remaining, [{
    sku,
    inventoryItem: { id: 'demo-only', tracked: true, inventoryLevel: { quantities: [{ name: 'available', quantity: 4 }] } },
  }]);
  assert.equal(plan.changeFromQuantity, 4);
  assert.equal(plan.quantity, 3);

  const oversized = writeBatch(seller.db);
  const secondSale = doc(seller.db, 'sales', 'pilot-oversized');
  oversized.set(secondSale, { pilotStaffUid: uid, pilotStockQuantities: { [sku]: 4 }, numeroVenta: 2002 });
  oversized.update(stockRef, { stockActual: -1, pilotLastSaleId: secondSale.id });
  await assert.rejects(oversized.commit(), denied);
  assert.equal((await getDoc(stockRef)).data().stockActual, 3);
  await signOut(seller.auth);
  await assert.rejects(getDoc(doc(seller.db, 'stock', sku)), denied);
  console.log('Piloto local verificado: acceso, venta atómica, protección de stock y comparación con Shopify simulado.');
} finally {
  await Promise.all([seller, visitor, outsider].map(({ app }) => deleteApp(app)));
}
