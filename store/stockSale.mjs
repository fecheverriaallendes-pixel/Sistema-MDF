// Use the balance read inside the Firestore transaction, including on retry.
export function afterSale(before, units) {
  if (!Number.isSafeInteger(before) || !Number.isSafeInteger(units) || units < 1)
    throw new Error('Revisa el saldo y la cantidad del producto antes de vender.');
  if (units > before) throw new Error('Stock insuficiente. Actualiza el saldo antes de vender.');
  const stockActual = before - units;
  return { stockActual, disponible: stockActual > 0 };
}
