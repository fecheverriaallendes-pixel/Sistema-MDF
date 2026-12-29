// Registro silencioso de equipos. Nunca bloquea, cierra sesiones ni muestra avisos al equipo:
// si algo falla, la aplicación sigue funcionando exactamente igual.
import type { AuthSessionUser } from './authSecurity';

export const DEVICES = 'equipos';
export const AUTHORIZED_DEVICES = 'equipos_autorizados';
export const REFRESH_MS = 12 * 60 * 60 * 1000;

export interface DeviceRecord {
  uid: string;
  descripcion: string;
  ultimoUsuario: string;
  ultimoRol: string;
  primeraVez: string;
  ultimaVez: string;
}

export interface AuthorizedDevice {
  activo: boolean;
  admin: boolean;
  etiqueta: string;
  aprobadoEn: string;
}

// Código corto para reconocer un equipo en pantalla sin mostrar el identificador completo.
export const shortCode = (uid: string) => uid.slice(0, 6).toUpperCase();

export function describeDevice(ua: string): string {
  const system = /iPhone/.test(ua) ? 'iPhone'
    : /iPad/.test(ua) ? 'iPad'
    : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows'
    : /Macintosh|Mac OS X/.test(ua) ? 'Mac'
    : /Linux/.test(ua) ? 'Linux' : 'Equipo';
  const browser = /Edg(A|iOS)?\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /SamsungBrowser\//.test(ua) ? 'Samsung Internet'
    : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  return `${system} · ${browser}`;
}

export function nextRecord(
  uid: string, user: Pick<AuthSessionUser, 'nombre' | 'rol'>, ua: string,
  previous: Partial<DeviceRecord> | null, now: Date
): DeviceRecord | null {
  const nombre = String(user.nombre || '').trim().slice(0, 80);
  const rol = String(user.rol || '').slice(0, 40);
  if (!uid || !nombre) return null;
  const last = Date.parse(previous?.ultimaVez || '');
  if (previous?.ultimoUsuario === nombre && previous?.ultimoRol === rol &&
    Number.isFinite(last) && now.getTime() - last < REFRESH_MS) return null;
  return {
    uid, descripcion: describeDevice(ua), ultimoUsuario: nombre, ultimoRol: rol,
    primeraVez: previous?.primeraVez || now.toISOString(), ultimaVez: now.toISOString()
  };
}

export interface RegistryStore {
  read: (uid: string) => Promise<Partial<DeviceRecord> | null>;
  write: (uid: string, record: DeviceRecord) => Promise<void>;
}

export async function registerDevice(
  uid: string | null | undefined, user: Pick<AuthSessionUser, 'nombre' | 'rol'> | null,
  ua: string, store: RegistryStore, now = new Date()
): Promise<'omitido' | 'vigente' | 'registrado' | 'error'> {
  if (!uid || !user) return 'omitido';
  try {
    const record = nextRecord(uid, user, ua, await store.read(uid), now);
    if (!record) return 'vigente';
    await store.write(uid, record);
    return 'registrado';
  } catch {
    return 'error';
  }
}
