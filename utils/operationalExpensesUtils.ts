import { auth } from '../firebase';

export enum FirestoreOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: FirestoreOperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleOperationalFirestoreError(
  error: unknown,
  operationType: FirestoreOperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

export function formatIsoToChile(isoDate?: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function parseIsoLocal(isoDate: string): Date {
  const parts = isoDate.split('-').map(Number);
  if (parts.length === 3 && !parts.some(isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  return new Date();
}

export function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Calcula el sábado de reembolso correspondiente a una fecha ISO (YYYY-MM-DD).
 * - Lunes a Sábado: sábado de esa misma semana.
 * - Domingo: sábado de la semana siguiente (+6 días), ya que ocurre después del cierre del sábado anterior.
 */
export function getSaturdayForDate(isoDate: string): string {
  const d = parseIsoLocal(isoDate);
  const day = d.getDay(); // 0 = Domingo, 1 = Lunes ... 6 = Sábado
  const daysUntilSaturday = day === 0 ? 6 : 6 - day;
  const sat = new Date(d);
  sat.setDate(d.getDate() + daysUntilSaturday);
  return toIsoDate(sat);
}

/**
 * Obtiene el rango de una semana de reembolso (Domingo/Lunes hasta el Sábado de pago) a partir de un sábado ISO.
 */
export function getWeekInfoFromSaturday(isoSaturday: string): {
  isoSaturday: string;
  isoStart: string;
  startCL: string;
  saturdayCL: string;
  label: string;
} {
  const sat = parseIsoLocal(isoSaturday);
  const start = new Date(sat);
  // Semana operativa: Domingo anterior (o Lunes) hasta Sábado. Usamos Lunes a Sábado para la etiqueta estándar,
  // aunque cualquier gasto de domingo mapea automáticamente a este sábado.
  start.setDate(sat.getDate() - 5);
  const isoStart = toIsoDate(start);
  const startCL = formatIsoToChile(isoStart);
  const saturdayCL = formatIsoToChile(isoSaturday);
  return {
    isoSaturday,
    isoStart,
    startCL,
    saturdayCL,
    label: `Semana del ${startCL} al Sábado ${saturdayCL}`,
  };
}

/**
 * Calcula el sábado de reembolso para un offset semanal (0 = semana actual, -1 = semana pasada, +1 = próxima).
 */
export function getSaturdayForWeekOffset(offset: number): string {
  const baseSat = parseIsoLocal(getSaturdayForDate(getTodayISO()));
  baseSat.setDate(baseSat.getDate() + offset * 7);
  return toIsoDate(baseSat);
}

export const EXPENSE_SUBCATEGORIES = {
  CHOFER_CAMION: [
    'Combustible / Petróleo',
    'Peaje / TAG',
    'Estacionamiento',
    'Colación / Viático',
    'Vulcanización / Taller',
    'Lavado / Mantención',
    'Carga / Descarga / Flete',
    'Otros Camión',
  ],
  GASTOS_VARIOS: [
    'Insumos Bodega / Embalaje',
    'Artículos de Aseo / Oficina',
    'Servicios / Envíos / Encomiendas',
    'Alimentación / Equipo',
    'Reparaciones / Ferretería',
    'Caja Chica / Trámites',
    'Otros Varios',
  ],
} as const;
