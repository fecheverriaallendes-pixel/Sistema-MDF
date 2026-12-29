import test from 'node:test';
import assert from 'node:assert/strict';
import { describeDevice, nextRecord, registerDevice, REFRESH_MS } from './deviceRegistry';
const user = { nombre: 'Vendedora Prueba', rol: 'VENDEDOR' as any };
const now = new Date('2026-12-29T14:00:00Z');
const win = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36';
const memory = () => { const m = new Map<string, any>(); let writes = 0;
  return { m, count: () => writes, read: async (u: string) => m.get(u) || null, write: async (u: string, r: any) => { writes++; m.set(u, r); } }; };
test('reconoce los equipos comunes', () => {
  assert.equal(describeDevice(win), 'Windows · Chrome');
  assert.equal(describeDevice(win + ' Edg/130.0'), 'Windows · Edge');
  assert.equal(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1'), 'iPhone · Safari');
  assert.equal(describeDevice('Mozilla/5.0 (Linux; Android 15) Chrome/130.0 Mobile Safari/537.36'), 'Android · Chrome');
});
test('sin identificador o sin sesión no hace nada', async () => {
  const s = memory();
  assert.equal(await registerDevice(null, user, win, s, now), 'omitido');
  assert.equal(await registerDevice('abc', null, win, s, now), 'omitido');
  assert.equal(s.count(), 0);
});
test('registra una vez y no repite escrituras en 12 horas', async () => {
  const s = memory();
  assert.equal(await registerDevice('abc', user, win, s, now), 'registrado');
  assert.equal(await registerDevice('abc', user, win, s, new Date(+now + REFRESH_MS - 1)), 'vigente');
  const later = new Date(+now + REFRESH_MS);
  assert.equal(await registerDevice('abc', user, win, s, later), 'registrado');
  assert.equal(s.count(), 2);
  assert.equal(s.m.get('abc').primeraVez, now.toISOString());
});
test('si cambia la persona del equipo, lo actualiza', async () => {
  const s = memory();
  await registerDevice('abc', user, win, s, now);
  assert.equal(await registerDevice('abc', { ...user, nombre: 'Bodega Prueba' }, win, s, now), 'registrado');
});
test('un error de la base nunca llega a la aplicación', async () => {
  const fail = async () => { throw new Error('permission-denied'); };
  assert.equal(await registerDevice('abc', user, win, { read: fail, write: fail }, now), 'error');
});
test('no guarda claves ni datos extra de la sesión', () => {
  const r = nextRecord('abc', { ...user, pinVersion: 'x', id: '9' } as any, win, null, now)!;
  assert.deepEqual(Object.keys(r).sort(), ['descripcion', 'primeraVez', 'uid', 'ultimaVez', 'ultimoRol', 'ultimoUsuario']);
});
