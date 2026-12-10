import { CommissionType, StockItem } from '../types';
import { shouldApplyBlackFridayPromoCommission } from './blackFridayOffers';

export function findStockItemByCode(
  stock: StockItem[],
  codigo?: string
): StockItem | undefined {
  const normalizedCode = (codigo || '').trim().toUpperCase();
  if (!normalizedCode) return undefined;
  return stock.find(
    (item) => (item.codigo || '').trim().toUpperCase() === normalizedCode
  );
}

export function getEffectiveUnitPrice(
  valorUnitario?: number,
  total?: number,
  cantidad?: number
): number {
  const unit = Number(valorUnitario);
  if (Number.isFinite(unit) && unit > 0) {
    return unit;
  }
  const tot = Number(total);
  const qty = Number(cantidad) > 0 ? Number(cantidad) : 1;
  if (Number.isFinite(tot) && tot > 0) {
    return tot / qty;
  }
  return 0;
}

export function isPriceBelowStockPrice(
  referencePrice?: number,
  unitPrice?: number
): boolean {
  const ref = Number(referencePrice);
  const price = Number(unitPrice);
  return Number.isFinite(ref) && ref > 0 && Number.isFinite(price) && price > 0 && price < ref;
}

export interface ResolveCommissionParams {
  codigo?: string;
  requested?: CommissionType;
  variante?: string;
  esMayorista?: boolean;
  valorUnitario?: number;
  total?: number;
  cantidad?: number;
  precioStockReferencia?: number;
  fecha?: string;
  stock: StockItem[];
  /**
   * Cuando es true (ej. al registrar o recalcular una venta nueva), también revisa
   * el flag `promocion` actual del ítem en stock. En vistas históricas/reportes
   * se deja false para respetar el estado guardado de promociones pasadas del stock.
   */
  checkStockPromoFlag?: boolean;
}

export interface ResolvedCommissionResult {
  tipoComision: CommissionType;
  isAutoPromoByPrice: boolean;
  referenceStockPrice?: number;
  unitPrice: number;
  matchedStock?: StockItem;
}

/**
 * Resuelve el tipo de comisión para un fardo/producto de una venta.
 * Regla clave: Si el producto existe en stock con precioSugerido > 0 y el precio unitario
 * vendido es menor al precio de stock, un fardo normal se marca automáticamente como
 * CommissionType.FARDO_PROMO ($1.500), preservando categorías especiales (Paca Grande,
 * Mayorista, Lote y Medio Fardo).
 */
export function resolveCommissionForSaleEntry(
  params: ResolveCommissionParams
): ResolvedCommissionResult {
  const {
    codigo,
    requested,
    variante,
    esMayorista = false,
    valorUnitario,
    total,
    cantidad,
    precioStockReferencia,
    fecha,
    stock,
    checkStockPromoFlag = false,
  } = params;

  const uppercaseCode = (codigo || '').trim().toUpperCase();
  const variantUpper = (variante || '').trim().toUpperCase();
  const matchedStock = findStockItemByCode(stock, uppercaseCode);

  const referenceStockPrice =
    typeof precioStockReferencia === 'number' && precioStockReferencia > 0
      ? precioStockReferencia
      : matchedStock && Number(matchedStock.precioSugerido) > 0
        ? Number(matchedStock.precioSugerido)
        : undefined;

  const unitPrice = getEffectiveUnitPrice(valorUnitario, total, cantidad);
  const belowStockPrice = isPriceBelowStockPrice(referenceStockPrice, unitPrice);

  // 1. Paca Grande ($8.000) siempre mantiene su categoría especial
  if (
    requested === CommissionType.PACA_GRANDE ||
    variantUpper.includes('PACA GRANDE') ||
    matchedStock?.categoria === 'PACA GRANDE' ||
    matchedStock?.unidad === 'PACA GRANDE'
  ) {
    return {
      tipoComision: CommissionType.PACA_GRANDE,
      isAutoPromoByPrice: false,
      referenceStockPrice,
      unitPrice,
      matchedStock,
    };
  }

  // 2. Venta Mayorista ($1.500)
  if (esMayorista || requested === CommissionType.MAYORISTA) {
    return {
      tipoComision: CommissionType.MAYORISTA,
      isAutoPromoByPrice: false,
      referenceStockPrice,
      unitPrice,
      matchedStock,
    };
  }

  // 3. Lote ($1.000) - nunca subir a promo ($1.500)
  if (
    requested === CommissionType.LOTE ||
    matchedStock?.categoria === 'LOTE' ||
    matchedStock?.unidad === 'LOTE' ||
    uppercaseCode.startsWith('L') ||
    variantUpper.includes('LOTE')
  ) {
    return {
      tipoComision: CommissionType.LOTE,
      isAutoPromoByPrice: false,
      referenceStockPrice,
      unitPrice,
      matchedStock,
    };
  }

  // 4. Medio Fardo ($1.500)
  if (
    requested === CommissionType.MEDIO_FARDO ||
    matchedStock?.unidad === 'MEDIO FARDO' ||
    variantUpper.includes('MEDIO')
  ) {
    return {
      tipoComision: CommissionType.MEDIO_FARDO,
      isAutoPromoByPrice: false,
      referenceStockPrice,
      unitPrice,
      matchedStock,
    };
  }

  // 5. Regla automática: precio de venta menor al precio registrado en stock -> Fardo Promoción ($1.500)
  if (belowStockPrice) {
    return {
      tipoComision: CommissionType.FARDO_PROMO,
      isAutoPromoByPrice: true,
      referenceStockPrice,
      unitPrice,
      matchedStock,
    };
  }

  // 6. Promoción por Black Friday, promoción marcada en stock o seleccionada manualmente
  if (
    requested === CommissionType.FARDO_PROMO ||
    (checkStockPromoFlag && Boolean(matchedStock?.promocion)) ||
    shouldApplyBlackFridayPromoCommission(uppercaseCode, fecha)
  ) {
    return {
      tipoComision: CommissionType.FARDO_PROMO,
      isAutoPromoByPrice: false,
      referenceStockPrice,
      unitPrice,
      matchedStock,
    };
  }

  // 7. Fardo Normal ($3.000)
  return {
    tipoComision: CommissionType.FARDO_NORMAL,
    isAutoPromoByPrice: false,
    referenceStockPrice,
    unitPrice,
    matchedStock,
  };
}
