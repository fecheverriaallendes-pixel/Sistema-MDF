import { StaffMember, StaffRole } from '../types';

export const MASTER_ADMIN_ID = 'master';
export const MASTER_ADMIN_NAME = 'ADMINISTRADOR MAESTRO';
export const LEGACY_DEFAULT_MASTER_PIN = '2024';

export interface AuthSessionUser {
  id?: string;
  nombre: string;
  rol: StaffRole;
  isMaster?: boolean;
  pinVersion?: string;
}

export interface MasterSecurityConfig {
  pinHash: string;
  pinSalt: string;
  updatedAt: string;
  updatedBy: string;
  isCustomPin: boolean;
}

const RESERVED_MASTER_NAMES = new Set([
  'ADMINISTRADOR MAESTRO',
  'ADMIN MAESTRO',
  'MASTER',
  'SUPERADMIN',
  'SUPER ADMIN',
  'SUPER ADMINISTRADOR'
]);

export function normalizeAccountName(name?: string | null): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function isReservedMasterName(name?: string | null): boolean {
  const normalized = normalizeAccountName(name);
  if (!normalized) return false;
  return RESERVED_MASTER_NAMES.has(normalized) || normalized.includes('ADMINISTRADOR MAESTRO');
}

export function isMasterAdminUser(user?: Partial<AuthSessionUser> | null): boolean {
  if (!user) return false;
  if (user.isMaster === true) return true;
  if (user.id === MASTER_ADMIN_ID) return true;
  // Compatibilidad con sesiones previas abiertas antes de agregar el campo `isMaster`
  return (
    !user.id &&
    user.rol === StaffRole.ADMIN &&
    normalizeAccountName(user.nombre) === MASTER_ADMIN_NAME
  );
}

// Compact pure-JS SHA-256 fallback for environments where crypto.subtle is unavailable (e.g. non-HTTPS LAN)
function sha256Fallback(message: string): string {
  const utf8 = unescape(encodeURIComponent(message));
  const bytes: number[] = [];
  for (let i = 0; i < utf8.length; i++) {
    bytes.push(utf8.charCodeAt(i));
  }

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) {
    bytes.push(0);
  }
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  bytes.push((highBits >>> 24) & 0xff, (highBits >>> 16) & 0xff, (highBits >>> 8) & 0xff, highBits & 0xff);
  bytes.push((lowBits >>> 24) & 0xff, (lowBits >>> 16) & 0xff, (lowBits >>> 8) & 0xff, lowBits & 0xff);

  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < bytes.length; offset += 64) {
    const w = new Array<number>(64);
    for (let i = 0; i < 16; i++) {
      w[i] =
        (bytes[offset + i * 4] << 24) |
        (bytes[offset + i * 4 + 1] << 16) |
        (bytes[offset + i * 4 + 2] << 8) |
        bytes[offset + i * 4 + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map(v => v.toString(16).padStart(8, '0')).join('');
}

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const normalizedPin = pin.trim();
  const payload = `mdf-pin-v1:${salt}:${normalizedPin}`;

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  return sha256Fallback(payload);
}

export async function createPinHashRecord(pin: string): Promise<{ pinHash: string; pinSalt: string }> {
  const pinSalt = generateSalt(16);
  const pinHash = await hashPinWithSalt(pin, pinSalt);
  return { pinHash, pinSalt };
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPinAgainstHash(pin: string, pinHash?: string, pinSalt?: string): Promise<boolean> {
  if (!pin || !pinHash || !pinSalt) return false;
  const candidate = await hashPinWithSalt(pin, pinSalt);
  return timingSafeEqualString(candidate, pinHash);
}

export async function verifyStaffMemberPin(member: Partial<StaffMember> | null | undefined, inputPin: string): Promise<boolean> {
  if (!member || !inputPin) return false;
  const cleaned = inputPin.trim();
  if (!cleaned) return false;

  if (member.pinHash && member.pinSalt) {
    return verifyPinAgainstHash(cleaned, member.pinHash, member.pinSalt);
  }

  // Compatibilidad con cuentas antiguas que aún tienen PIN en texto plano hasta que el Maestro las migre
  if (member.pin && member.pin.trim().length > 0) {
    return timingSafeEqualString(member.pin.trim(), cleaned);
  }

  return false;
}

export function hasConfiguredPin(member?: Partial<StaffMember> | null): boolean {
  if (!member) return false;
  return Boolean((member.pinHash && member.pinSalt) || (member.pin && member.pin.trim().length > 0));
}

export function isLegacyPlaintextPin(member?: Partial<StaffMember> | null): boolean {
  if (!member) return false;
  return Boolean(member.pin && member.pin.trim().length > 0 && !(member.pinHash && member.pinSalt));
}

export function validatePinFormat(pin: string): { valid: boolean; message?: string } {
  const cleaned = pin.trim();
  if (cleaned.length < 4 || cleaned.length > 8) {
    return { valid: false, message: 'La clave / PIN debe tener entre 4 y 8 caracteres.' };
  }
  if (/\s/.test(cleaned)) {
    return { valid: false, message: 'La clave / PIN no puede contener espacios.' };
  }
  return { valid: true };
}

export function generateRandomPin(length = 4): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map(b => String(b % 10))
    .join('');
}
