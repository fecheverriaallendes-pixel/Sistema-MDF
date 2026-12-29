import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { MonitorSmartphone, RefreshCw } from 'lucide-react';
import { auth, db } from '../firebase';
import { AUTHORIZED_DEVICES, AuthorizedDevice, DEVICES, DeviceRecord, shortCode } from '../utils/deviceRegistry';

export default function EquiposAutorizados() {
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid || null);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [allowed, setAllowed] = useState<Record<string, AuthorizedDevice>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = async () => {
    setBusy(true);
    setMessage('');
    try {
      const [a, b] = await Promise.all([getDocs(collection(db, DEVICES)), getDocs(collection(db, AUTHORIZED_DEVICES))]);
      setDevices(a.docs.map(d => d.data() as DeviceRecord));
      setAllowed(Object.fromEntries(b.docs.map(d => [d.id, d.data() as AuthorizedDevice])));
    } catch {
      setMessage('Este equipo todavía no puede administrar la lista. Autorízalo primero desde Firebase.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => onAuthStateChanged(auth, u => { setUid(u?.uid || null); if (u) void load(); }), []);

  const sorted = useMemo(() => [...devices].sort((x, y) =>
    Number(!!allowed[x.uid]?.activo) - Number(!!allowed[y.uid]?.activo) || (y.ultimaVez || '').localeCompare(x.ultimaVez || '')
  ), [devices, allowed]);
  const pending = sorted.filter(d => !allowed[d.uid]?.activo).length;

  const change = async (d: DeviceRecord, approve: boolean) => {
    if (!approve && !confirm(`¿Quitar la autorización de ${d.descripcion}, usado por ${d.ultimoUsuario}?`)) return;
    setBusy(true);
    try {
      const target = doc(db, AUTHORIZED_DEVICES, d.uid);
      if (approve) {
        await setDoc(target, { activo: true, admin: false, etiqueta: `${d.ultimoUsuario} · ${d.descripcion}`.slice(0, 120), aprobadoEn: new Date().toISOString() });
      } else {
        await deleteDoc(target);
      }
      await load();
    } catch {
      setMessage('No se pudo guardar el cambio. No se modificó ningún acceso.');
      setBusy(false);
    }
  };

  return (
    <section className="bg-white p-8 rounded-[32px] border border-slate-200 shadow-sm space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0"><MonitorSmartphone size={24} /></div>
          <div>
            <h3 className="text-lg font-black text-slate-900">Equipos autorizados</h3>
            <p className="text-sm text-slate-500">{pending ? `${pending} por aprobar` : 'Sin equipos por aprobar'} · Por ahora la lista no bloquea a nadie.</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy || !uid} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold flex items-center gap-2 disabled:opacity-50">
          <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Actualizar
        </button>
      </div>
      <p className="text-sm text-slate-600">
        {uid ? <>Código de este equipo: <strong>{shortCode(uid)}</strong> <span className="block text-xs text-slate-400 break-all select-all">{uid}</span></> : 'Este equipo aún no tiene código: falta activar el ingreso anónimo en Firebase.'}
      </p>
      {message && <p role="alert" className="p-3 rounded-xl bg-amber-50 text-amber-800 text-sm font-semibold">{message}</p>}
      <ul className="divide-y divide-slate-100">
        {sorted.map(d => {
          const ok = !!allowed[d.uid]?.activo, own = d.uid === uid, admin = !!allowed[d.uid]?.admin;
          return (
            <li key={d.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">{d.ultimoUsuario} <span className="font-medium text-slate-500">· {d.descripcion}</span></p>
                <p className="text-xs text-slate-500">Código {shortCode(d.uid)} · Último uso {new Date(d.ultimaVez).toLocaleString('es-CL')}{own ? ' · Este equipo' : ''}{admin ? ' · Administra' : ''}</p>
              </div>
              {!(own || admin) && (
                <button type="button" disabled={busy} onClick={() => void change(d, !ok)} className={`px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-50 ${ok ? 'bg-slate-100 text-slate-700' : 'bg-emerald-600 text-white'}`}>
                  {ok ? 'Quitar' : 'Aprobar'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
