
import React, { useState, useEffect } from 'react';
import { 
  Database, RefreshCw, Settings, ShieldAlert, AlertTriangle, 
  Zap, Activity, CheckCircle2, ShieldCheck, ZapOff, Ghost,
  Users, Lock, Unlock, Volume2, VolumeX, Plus, Trash2, Key, Globe, Copy, Check,
  Table as TableIcon, Server, HardDrive, UserPlus, Shield,
  SearchCode, Eye, EyeOff, UploadCloud,
  FileText, Package, Wallet, 
  Boxes, Truck, Layers, Edit3, Archive, FileSpreadsheet, FileJson, Smartphone, Shuffle
} from 'lucide-react';
import { useStore } from '../store/GlobalContext';
import { StaffMember, StaffRole } from '../types';
import { VentasArchiveModal } from '../components/VentasArchiveModal';
import { exportSalesToExcel, exportSalesToJSON } from '../utils/salesBackup';
import { isLautaroOrFardolandia } from '../utils/partnerUtils';
import {
  isLegacyPlaintextPin,
  hasConfiguredPin,
  generateRandomPin,
  isReservedMasterName,
  validatePinFormat
} from '../utils/authSecurity';

import EquiposAutorizados from '../components/EquiposAutorizados';

export default function Configuracion() {
  const { 
    settings, updateSettings, playSound, syncWithCloud, pushToCloud,
    isSyncing, lastSync, staff, addStaff, updateStaff, removeStaff, sales, stock, purchases,
    clearAllSales, resetToMasterStock, addCarrier, carriers, removeCarrier,
    fixDuplicateStock, fixDuplicateStockByName, purgeUnusedStock, deleteAllSales,
    commissionValues, pagoReenfardado, updateAppValues, currentUser,
    isMasterAdmin, masterSecurity, verifyMasterPin, updateMasterPin, migrateLegacyStaffPins,
    testDispatchWebhook
  } = useStore();
  
  const [activeTab, setActiveTab] = useState<'RED' | 'STAFF' | 'DB' | 'SISTEMA' | 'CARRIERS' | 'VALORES' | 'ARCHIVE'>('RED');
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [apiUrl, setApiUrl] = useState(settings.cloudUrl);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState('569');
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showStaffPin, setShowStaffPin] = useState(false);
  const [copiedGeneratedPin, setCopiedGeneratedPin] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffFeedback, setStaffFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [migratingPins, setMigratingPins] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Cambio de Clave Maestra (Solo Administrador Maestro)
  const [masterPinForm, setMasterPinForm] = useState({ currentPin: '', newPin: '', confirmPin: '' });
  const [showMasterPins, setShowMasterPins] = useState(false);
  const [masterPinSaving, setMasterPinSaving] = useState(false);
  const [masterPinFeedback, setMasterPinFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleTestWebhook = async () => {
    if (!settings.webhookSalidaDespachoUrl) {
      alert("Por favor ingresa primero la URL del Webhook.");
      return;
    }
    setTestLoading(true);
    setTestResult(null);
    playSound('click');
    try {
      const res = await testDispatchWebhook(testPhone);
      setTestResult(res);
      if (res.success) {
        playSound('success');
      }
    } catch (err: any) {
      setTestResult({ success: false, message: err?.message || 'Error de red o conexión' });
    } finally {
      setTestLoading(false);
    }
  };

  const [formComisiones, setFormComisiones] = useState<Record<string, number>>({});
  const [formReenfardado, setFormReenfardado] = useState<number>(0);

  useEffect(() => {
    const defaults: Record<string, number> = {
      'Fardo Normal ($3.000)': 3000,
      'Fardo Promoción ($1.500)': 1500,
      'Medio Fardo ($1.500)': 1500,
      'Lote ($1.000)': 1000,
      'Mayorista ($1.500)': 1500,
      'Paca Grande ($8.000)': 8000,
    };
    if (commissionValues) {
      setFormComisiones({ ...defaults, ...commissionValues });
    } else {
      setFormComisiones(defaults);
    }
    setFormReenfardado(pagoReenfardado || 4000);
  }, [commissionValues, pagoReenfardado]);
  
  const [newStaff, setNewStaff] = useState({
    nombre: '',
    rol: StaffRole.VENDEDOR as StaffRole | string,
    pin: '',
    tieneAccesoSistema: true,
    activo: true
  });

  const legacyPlaintextCount = staff.filter(m => isLegacyPlaintextPin(m)).length;

  const filteredStaff = staff.filter(member => {
    if (!staffSearch.trim()) return true;
    const q = staffSearch.trim().toLowerCase();
    return (
      (member.nombre || '').toLowerCase().includes(q) ||
      String(member.rol || '').toLowerCase().includes(q)
    );
  });

  const handleForceActivate = async () => {
    playSound('success');
    updateSettings({ dbConnected: true, cloudUrl: apiUrl, lastError: null });
    await syncWithCloud();
    alert("🚀 VINCULACIÓN V17.3: Sincronización completa.");
  };

  const handleEmergencyRestore = async () => {
    if (confirm("⚠️ ¿FORZAR RESCATE? Se subirán todos los datos que ves en el 'Inspector Local' a la nube. Esto sobrescribirá lo que haya en el Excel con tus datos de este PC.")) {
      try {
        await pushToCloud(sales, stock, staff, purchases);
        alert("✅ ÉXITO: Los datos locales han sido inyectados en la nube.");
        playSound('success');
      } catch (e) {
        alert("❌ Error en el rescate: " + (e as Error).message);
      }
    }
  };

  const handleMasterStockReset = async () => {
    if (!isMasterAdmin) {
      alert("🔒 Acción exclusiva de la cuenta ADMINISTRADOR MAESTRO.");
      return;
    }
    if (confirm("🚨 ADVERTENCIA MÁXIMA: Esta acción es IRREVERSIBLE. Se ELIMINARÁ todo tu inventario actual de la base de datos y se reemplazará por la lista maestra oficial (solo productos con stock inicial). ¿Estás ABSOLUTAMENTE seguro?")) {
      const pin = prompt("Por seguridad, ingresa la Clave Maestra:");
      if (pin && await verifyMasterPin(pin)) {
        resetToMasterStock();
        playSound('success');
        alert("✅ ÉXITO: El inventario ha sido reiniciado a la base maestra filtrada.");
      } else {
        alert("Clave Maestra Incorrecta.");
      }
    }
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(apiUrl);
    alert("URL Copiada.");
  };

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setNewStaff({
      nombre: '',
      rol: StaffRole.VENDEDOR,
      pin: '',
      tieneAccesoSistema: true,
      activo: true
    });
    setShowStaffPin(false);
    setCopiedGeneratedPin(false);
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffFeedback(null);

    if (!isMasterAdmin) {
      setStaffFeedback({
        type: 'error',
        message: 'Solo la cuenta ADMINISTRADOR MAESTRO puede crear o modificar usuarios, perfiles y contraseñas.'
      });
      return;
    }

    const cleanName = newStaff.nombre.trim().toUpperCase();
    if (!cleanName) {
      setStaffFeedback({ type: 'error', message: 'Por favor ingresa el nombre del colaborador.' });
      return;
    }

    if (isReservedMasterName(cleanName)) {
      setStaffFeedback({
        type: 'error',
        message: 'Ese nombre está reservado exclusivamente para la cuenta Administrador Maestro.'
      });
      return;
    }

    const editingTarget = editingStaffId ? staff.find(m => m.id === editingStaffId) : null;
    const cleanPin = newStaff.pin.trim();

    if (newStaff.tieneAccesoSistema) {
      const alreadyHasPin = editingTarget ? hasConfiguredPin(editingTarget) : false;
      if (!editingStaffId || !alreadyHasPin) {
        const pinCheck = validatePinFormat(cleanPin);
        if (!pinCheck.valid) {
          setStaffFeedback({ type: 'error', message: pinCheck.message || 'Ingresa una clave válida (4 a 8 caracteres).' });
          return;
        }
      } else if (cleanPin.length > 0) {
        const pinCheck = validatePinFormat(cleanPin);
        if (!pinCheck.valid) {
          setStaffFeedback({ type: 'error', message: pinCheck.message || 'Ingresa una clave válida (4 a 8 caracteres).' });
          return;
        }
      }
    }

    setStaffSaving(true);
    try {
      if (editingStaffId) {
        await updateStaff(editingStaffId, {
          nombre: cleanName,
          rol: newStaff.rol,
          tieneAccesoSistema: newStaff.tieneAccesoSistema,
          soloNomina: !newStaff.tieneAccesoSistema,
          activo: newStaff.activo,
          ...(cleanPin.length > 0 ? { pin: cleanPin } : {})
        });
        setStaffFeedback({
          type: 'success',
          message: cleanPin.length > 0
            ? `Perfil y contraseña de ${cleanName} actualizados y cifrados. Cualquier sesión activa con la clave anterior se cerró automáticamente.`
            : `Perfil de ${cleanName} actualizado correctamente.`
        });
      } else {
        await addStaff({
          nombre: cleanName,
          rol: newStaff.rol,
          tieneAccesoSistema: newStaff.tieneAccesoSistema,
          soloNomina: !newStaff.tieneAccesoSistema,
          activo: newStaff.activo,
          pin: newStaff.tieneAccesoSistema ? cleanPin : ''
        });
        setStaffFeedback({
          type: 'success',
          message: `Usuario ${cleanName} creado correctamente con clave protegida.`
        });
      }
      resetStaffForm();
      playSound('success');
    } catch (err: any) {
      setStaffFeedback({
        type: 'error',
        message: err?.message || 'No se pudo guardar el usuario.'
      });
    } finally {
      setStaffSaving(false);
    }
  };

  const handleChangeMasterPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMasterPinFeedback(null);

    if (!isMasterAdmin) {
      setMasterPinFeedback({
        type: 'error',
        message: 'Solo la cuenta ADMINISTRADOR MAESTRO puede cambiar la clave maestra.'
      });
      return;
    }

    if (masterPinForm.newPin.trim() !== masterPinForm.confirmPin.trim()) {
      setMasterPinFeedback({
        type: 'error',
        message: 'La nueva clave maestra y su confirmación no coinciden.'
      });
      return;
    }

    setMasterPinSaving(true);
    try {
      const res = await updateMasterPin(masterPinForm.currentPin, masterPinForm.newPin);
      if (res.success) {
        setMasterPinForm({ currentPin: '', newPin: '', confirmPin: '' });
        setShowMasterPins(false);
        setMasterPinFeedback({ type: 'success', message: res.message });
        playSound('success');
      } else {
        setMasterPinFeedback({ type: 'error', message: res.message });
      }
    } catch (err: any) {
      setMasterPinFeedback({ type: 'error', message: err?.message || 'Error al actualizar la clave maestra.' });
    } finally {
      setMasterPinSaving(false);
    }
  };

  const handleMigrateLegacyPins = async () => {
    if (!isMasterAdmin) return;
    setMigratingPins(true);
    setStaffFeedback(null);
    try {
      const count = await migrateLegacyStaffPins();
      setStaffFeedback({
        type: 'success',
        message: count > 0
          ? `Se cifraron ${count} clave(s) antiguas exitosamente. Ya no quedan contraseñas en texto plano en la base de datos.`
          : 'Todas las contraseñas ya se encontraban cifradas.'
      });
      playSound('success');
    } catch (err: any) {
      setStaffFeedback({ type: 'error', message: err?.message || 'Error al cifrar contraseñas.' });
    } finally {
      setMigratingPins(false);
    }
  };

  const handleToggleStaffActive = async (member: StaffMember) => {
    if (!isMasterAdmin) return;
    setStaffFeedback(null);
    try {
      const nextActive = member.activo === false;
      await updateStaff(member.id, { activo: nextActive });
      setStaffFeedback({
        type: 'success',
        message: nextActive
          ? `Cuenta de ${member.nombre} reactivada.`
          : `Cuenta de ${member.nombre} suspendida. Su sesión activa fue revocada.`
      });
      playSound('click');
    } catch (err: any) {
      setStaffFeedback({ type: 'error', message: err?.message || 'No se pudo cambiar el estado.' });
    }
  };

  const handleClearSales = async () => {
    if (!isMasterAdmin) {
      alert("🔒 Acción exclusiva de la cuenta ADMINISTRADOR MAESTRO.");
      return;
    }
    if (confirm("⚠️ ADVERTENCIA: ¿Estás seguro de eliminar TODAS las ventas del sistema?")) {
      const pin = prompt("Ingresa Clave Maestra:");
      if (pin && await verifyMasterPin(pin)) {
        await deleteAllSales();
        playSound('success');
        alert("Ventas eliminadas.");
      } else {
        alert("Clave Maestra Incorrecta.");
      }
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-10 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-4xl font-black text-slate-900 tracking-tight flex items-center gap-3 uppercase">
            <Settings className="text-slate-400" size={32} /> Panel Maestro V17.3
          </h2>
          <p className="text-slate-500 italic font-medium">Gestión de Nube, Personal y Seguridad</p>
        </div>
        
        <div className="flex bg-slate-200 p-1.5 rounded-[24px] shadow-inner overflow-x-auto">
          {[
            { id: 'RED', label: 'Red', icon: Globe, masterOnly: false },
            { id: 'ARCHIVE', label: 'Respaldo & Archivo', icon: Archive, masterOnly: false },
            { id: 'STAFF', label: isMasterAdmin ? 'Usuarios y Claves' : 'Usuarios (Solo Maestro)', icon: isMasterAdmin ? Users : Lock, masterOnly: true },
            { id: 'DB', label: 'Rescate DB', icon: Server, masterOnly: false },
            { id: 'VALORES', label: 'Valores y Comisiones', icon: Wallet, masterOnly: false },
            { id: 'CARRIERS', label: 'Transportistas', icon: Truck, masterOnly: false },
            { id: 'SISTEMA', label: 'Sistema', icon: Activity, masterOnly: false }
          ].map(tab => (
            <button 
              key={tab.id}
              onClick={() => { setActiveTab(tab.id as any); playSound('click'); }}
              className={`px-6 py-3 rounded-[20px] font-black text-[10px] uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === tab.id ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500'}`}
            >
              <tab.icon size={14} className="inline mr-2" /> {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8">
        {/* PESTAÑA RED */}
        {activeTab === 'RED' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in slide-in-from-left duration-500">
            <div className="lg:col-span-2 space-y-8">
              <div className="bg-slate-900 p-10 rounded-[48px] border-2 border-slate-800 shadow-2xl">
                <div className="space-y-8">
                  <div className="flex items-center gap-6">
                    <div className="w-20 h-20 rounded-[30px] flex items-center justify-center transition-all bg-emerald-500 shadow-[0_0_30px_rgba(16,185,129,0.4)]">
                      <Globe size={40} className="text-white" />
                    </div>
                    <div>
                      <p className="text-emerald-400 text-[10px] font-black uppercase tracking-[0.3em] mb-1">Estado del Sistema</p>
                      <h3 className="text-3xl font-black text-white uppercase tracking-tighter">
                        FIREBASE CONECTADO
                      </h3>
                      <p className="text-slate-400 text-[10px] font-bold uppercase mt-2">
                        Sincronización en tiempo real activa.
                      </p>
                    </div>
                  </div>

                  <div className="bg-emerald-600/10 border-2 border-emerald-500/30 p-8 rounded-[40px] space-y-4">
                    <h4 className="text-white font-black text-sm uppercase italic">Sincronización en Vivo</h4>
                    <p className="text-slate-400 text-[11px] font-medium leading-relaxed">
                      La base de datos se encuentra operando con Google Firebase Firestore. Todos los cambios realizados por cualquier usuario se reflejarán instantáneamente en todos los dispositivos conectados.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-[48px] border border-slate-100 shadow-xl text-center space-y-6 h-fit">
              <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto mb-6">
                <ShieldAlert size={32} />
              </div>
              <h4 className="text-lg font-black text-slate-900 uppercase tracking-tighter">Seguridad Nube</h4>
              <p className="text-slate-500 text-xs font-medium leading-relaxed mb-6">
                Al estar en modo local, es importante no borrar los datos de navegación (caché/cookies) de este navegador, ya que aquí reside la base de datos temporal.
              </p>
              <div className="space-y-3">
                 <div className="p-4 bg-slate-50 rounded-2xl flex justify-between items-center">
                    <span className="text-[9px] font-black text-slate-400 uppercase">Personal</span>
                    <span className="font-black text-slate-900">{staff.length}</span>
                 </div>
                 <div className="p-4 bg-slate-50 rounded-2xl flex justify-between items-center">
                    <span className="text-[9px] font-black text-slate-400 uppercase">Compras</span>
                    <span className="font-black text-slate-900">{purchases.length}</span>
                 </div>
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA PERSONAL — EXCLUSIVA ADMINISTRADOR MAESTRO */}
        {activeTab === 'STAFF' && (
          !isMasterAdmin ? (
            <div className="max-w-2xl mx-auto w-full bg-white p-12 rounded-[48px] border-2 border-red-100 shadow-xl text-center space-y-6 animate-in fade-in duration-300">
              <div className="w-20 h-20 bg-red-50 text-red-600 rounded-[28px] flex items-center justify-center mx-auto border border-red-100 shadow-inner">
                <Lock size={38} />
              </div>
              <div className="space-y-2">
                <span className="inline-block px-3 py-1 bg-slate-900 text-amber-400 rounded-full text-[10px] font-black uppercase tracking-widest">
                  Acceso Exclusivo • Administrador Maestro
                </span>
                <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
                  Gestión de Usuarios y Contraseñas Bloqueada
                </h3>
                <p className="text-sm text-slate-500 font-medium leading-relaxed max-w-lg mx-auto">
                  Por seguridad, la configuración de usuarios, asignación o cambio de perfiles/roles y el cambio de contraseñas solo pueden ser realizados desde la cuenta <strong className="text-slate-900">ADMINISTRADOR MAESTRO</strong>.
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 font-semibold">
                Sesión actual: <span className="font-black text-slate-900 uppercase">{currentUser?.nombre}</span> ({currentUser?.rol})
              </div>
            </div>
          ) : (
            <div className="space-y-8 animate-in slide-in-from-right duration-500">
              {/* BLOQUE 1: SEGURIDAD DE LA CUENTA ADMINISTRADOR MAESTRO */}
              <div className="bg-slate-900 text-white p-8 md:p-10 rounded-[44px] border border-slate-800 shadow-2xl space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <ShieldCheck size={28} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-xl font-black uppercase tracking-tight">Clave del Administrador Maestro</h3>
                        {masterSecurity?.isCustomPin ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black uppercase">
                            Cifrada y Personalizada
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase">
                            PIN por defecto activo
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 font-medium mt-1">
                        {masterSecurity?.updatedAt
                          ? `Última actualización: ${new Date(masterSecurity.updatedAt).toLocaleString('es-CL')}. Al cambiar esta clave se cerrarán otras sesiones maestras abiertas.`
                          : 'Se recomienda cambiar la clave por defecto (2024) de inmediato para evitar filtraciones.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMasterPins(v => !v)}
                    className="self-start md:self-auto px-4 py-2 bg-white/10 hover:bg-white/15 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-colors"
                  >
                    {showMasterPins ? <EyeOff size={14} /> : <Eye size={14} />}
                    {showMasterPins ? 'Ocultar campos' : 'Ver al escribir'}
                  </button>
                </div>

                <form onSubmit={handleChangeMasterPin} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1.5 ml-1">Clave Maestra Actual</label>
                    <input
                      required
                      type={showMasterPins ? 'text' : 'password'}
                      maxLength={8}
                      placeholder="••••"
                      value={masterPinForm.currentPin}
                      onChange={e => setMasterPinForm({ ...masterPinForm, currentPin: e.target.value })}
                      className="w-full px-4 py-3.5 bg-slate-800 border border-slate-700 rounded-2xl text-white font-black tracking-widest text-center outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1.5 ml-1">Nueva Clave (4-8 caract.)</label>
                    <input
                      required
                      type={showMasterPins ? 'text' : 'password'}
                      minLength={4}
                      maxLength={8}
                      placeholder="Nueva clave"
                      value={masterPinForm.newPin}
                      onChange={e => setMasterPinForm({ ...masterPinForm, newPin: e.target.value })}
                      className="w-full px-4 py-3.5 bg-slate-800 border border-slate-700 rounded-2xl text-white font-black tracking-widest text-center outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1.5 ml-1">Confirmar Nueva Clave</label>
                    <input
                      required
                      type={showMasterPins ? 'text' : 'password'}
                      minLength={4}
                      maxLength={8}
                      placeholder="Repetir clave"
                      value={masterPinForm.confirmPin}
                      onChange={e => setMasterPinForm({ ...masterPinForm, confirmPin: e.target.value })}
                      className="w-full px-4 py-3.5 bg-slate-800 border border-slate-700 rounded-2xl text-white font-black tracking-widest text-center outline-none focus:border-emerald-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={masterPinSaving}
                    className="w-full py-3.5 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg transition-all disabled:opacity-50"
                  >
                    {masterPinSaving ? 'Guardando...' : 'Cambiar Clave Maestra'}
                  </button>
                </form>

                {masterPinFeedback && (
                  <div className={`p-4 rounded-2xl text-xs font-bold flex items-center gap-2 border ${
                    masterPinFeedback.type === 'success'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-red-500/15 text-red-300 border-red-500/30'
                  }`}>
                    {masterPinFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                    <span>{masterPinFeedback.message}</span>
                  </div>
                )}
              </div>

              <EquiposAutorizados />

              {/* AVISO DE MIGRACIÓN DE CLAVES LEGADAS EN TEXTO PLANO */}
              {legacyPlaintextCount > 0 && (
                <div className="bg-amber-50 border-2 border-amber-200 p-6 rounded-[32px] flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-md">
                      <Key size={22} />
                    </div>
                    <div>
                      <h4 className="font-black text-amber-950 text-sm uppercase">
                        {legacyPlaintextCount} cuenta(s) con clave en formato antiguo detectadas
                      </h4>
                      <p className="text-xs text-amber-900/80 font-medium mt-0.5 max-w-2xl">
                        Cifra todas las claves existentes en un clic para eliminar cualquier contraseña visible en la base de datos. Los colaboradores seguirán ingresando con su clave actual hasta que decidas cambiarla.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleMigrateLegacyPins}
                    disabled={migratingPins}
                    className="px-6 py-3.5 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg transition-all disabled:opacity-50 shrink-0"
                  >
                    {migratingPins ? 'Cifrando...' : 'Cifrar Claves Ahora'}
                  </button>
                </div>
              )}

              {/* FEEDBACK GENERAL DE USUARIOS */}
              {staffFeedback && (
                <div className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between gap-3 border ${
                  staffFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                }`}>
                  <div className="flex items-center gap-2">
                    {staffFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                    <span>{staffFeedback.message}</span>
                  </div>
                  <button type="button" onClick={() => setStaffFeedback(null)} className="text-[10px] font-black uppercase opacity-60 hover:opacity-100">
                    Cerrar
                  </button>
                </div>
              )}

              {/* BLOQUE 2: CREAR / EDITAR USUARIO + LISTA DE PERSONAL */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1 bg-white p-8 md:p-10 rounded-[48px] border border-slate-100 shadow-xl h-fit">
                  <div className="flex items-center gap-4 mb-6">
                    <div className="w-12 h-12 bg-emerald-500 text-white rounded-2xl flex items-center justify-center shadow-lg">
                      <UserPlus size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tighter">
                        {editingStaffId ? 'Editar Perfil y Clave' : 'Nuevo Usuario'}
                      </h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Control exclusivo Maestro
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleAddStaff} className="space-y-5">
                    <div>
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block ml-2">Nombre</label>
                      <input
                        required
                        type="text"
                        placeholder="EJ: CARLA PEREZ"
                        className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-2xl font-bold uppercase outline-none focus:border-emerald-500"
                        value={newStaff.nombre}
                        onChange={e => setNewStaff({ ...newStaff, nombre: e.target.value.toUpperCase() })}
                      />
                    </div>

                    <div>
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block ml-2">Perfil / Rol del Usuario</label>
                      <select 
                        className="w-full px-5 py-3.5 bg-slate-50 border-2 border-slate-100 rounded-2xl font-bold uppercase outline-none focus:border-emerald-500" 
                        value={newStaff.rol} 
                        onChange={e => setNewStaff({ ...newStaff, rol: e.target.value as StaffRole })}
                      >
                        {Object.values(StaffRole).map(role => (
                          <option key={role} value={role}>{role}</option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setNewStaff(prev => ({ ...prev, tieneAccesoSistema: !prev.tieneAccesoSistema, pin: !prev.tieneAccesoSistema ? prev.pin : '' }))}
                        className={`p-3 rounded-2xl border-2 text-left transition-all ${
                          newStaff.tieneAccesoSistema
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-500'
                        }`}
                      >
                        <p className="text-[9px] font-black uppercase tracking-wider">Acceso App</p>
                        <p className="text-xs font-black mt-0.5">{newStaff.tieneAccesoSistema ? 'Con Login' : 'Solo Nómina'}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setNewStaff(prev => ({ ...prev, activo: !prev.activo }))}
                        className={`p-3 rounded-2xl border-2 text-left transition-all ${
                          newStaff.activo
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-red-50 border-red-300 text-red-700'
                        }`}
                      >
                        <p className="text-[9px] font-black uppercase tracking-wider opacity-70">Estado</p>
                        <p className="text-xs font-black mt-0.5">{newStaff.activo ? 'Activa' : 'Suspendida'}</p>
                      </button>
                    </div>

                    {newStaff.tieneAccesoSistema && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                            {editingStaffId ? 'Nueva Clave (opcional)' : 'Clave / PIN (4-8 caract.)'}
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const generated = generateRandomPin(4);
                                setNewStaff(prev => ({ ...prev, pin: generated }));
                                setShowStaffPin(true);
                                setCopiedGeneratedPin(false);
                                playSound('click');
                              }}
                              className="text-[9px] font-black text-indigo-600 hover:text-indigo-800 uppercase flex items-center gap-1"
                              title="Generar PIN aleatorio de 4 dígitos"
                            >
                              <Shuffle size={11} /> Generar
                            </button>
                            {newStaff.pin.trim().length >= 4 && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(newStaff.pin.trim());
                                  setCopiedGeneratedPin(true);
                                  setTimeout(() => setCopiedGeneratedPin(false), 2000);
                                }}
                                className="text-[9px] font-black text-emerald-600 hover:text-emerald-800 uppercase flex items-center gap-1"
                              >
                                {copiedGeneratedPin ? <Check size={11} /> : <Copy size={11} />}
                                {copiedGeneratedPin ? 'Copiado' : 'Copiar'}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="relative">
                          <input
                            required={!editingStaffId}
                            type={showStaffPin ? 'text' : 'password'}
                            maxLength={8}
                            placeholder={editingStaffId ? 'Dejar vacío para mantener' : '••••'}
                            className="w-full px-5 pr-12 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-center text-xl font-black tracking-widest outline-none focus:border-emerald-500"
                            value={newStaff.pin}
                            onChange={e => setNewStaff({ ...newStaff, pin: e.target.value })}
                          />
                          <button
                            type="button"
                            onClick={() => setShowStaffPin(v => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700"
                            title={showStaffPin ? 'Ocultar clave' : 'Mostrar clave'}
                          >
                            {showStaffPin ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>

                        <p className="text-[10px] text-slate-400 font-medium px-1 leading-relaxed">
                          Las claves se guardan cifradas y nunca se muestran en pantalla. Cambiar una clave cierra automáticamente cualquier sesión activa del usuario.
                        </p>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={staffSaving}
                      className={`w-full py-5 text-white rounded-3xl font-black text-xs uppercase tracking-widest shadow-xl transition-all disabled:opacity-50 ${editingStaffId ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200' : 'bg-slate-900 hover:bg-black'}`}
                    >
                      {staffSaving ? 'GUARDANDO...' : editingStaffId ? 'GUARDAR CAMBIOS' : 'CREAR USUARIO'}
                    </button>

                    {editingStaffId && (
                      <button 
                        type="button" 
                        onClick={() => {
                          resetStaffForm();
                          playSound('click');
                        }}
                        className="w-full py-4 bg-slate-100 text-slate-500 hover:bg-slate-200 rounded-2xl font-bold text-xs uppercase tracking-widest transition-all"
                      >
                        CANCELAR EDICIÓN
                      </button>
                    )}
                  </form>
                </div>
 
                <div className="lg:col-span-2 bg-white p-8 md:p-10 rounded-[48px] border border-slate-100 shadow-xl space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tighter">Personal y Perfiles ({staff.length})</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                        Las contraseñas están ocultas para evitar filtraciones
                      </p>
                    </div>
                    <input
                      type="text"
                      placeholder="Buscar por nombre o rol..."
                      value={staffSearch}
                      onChange={e => setStaffSearch(e.target.value)}
                      className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 w-full sm:w-64"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredStaff.map(member => {
                      const hasAccess = member.tieneAccesoSistema !== false && member.soloNomina !== true;
                      const isEncrypted = Boolean(member.pinHash && member.pinSalt);
                      const isLegacy = isLegacyPlaintextPin(member);
                      const isSuspended = member.activo === false;

                      return (
                        <div
                          key={member.id}
                          className={`p-5 rounded-3xl border flex flex-col justify-between gap-4 transition-all ${
                            editingStaffId === member.id
                              ? 'bg-emerald-50/70 border-emerald-400 ring-2 ring-emerald-500/20'
                              : isSuspended
                                ? 'bg-red-50/40 border-red-100'
                                : 'bg-slate-50 border-slate-100'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                                isSuspended ? 'bg-red-100 text-red-500' : 'bg-white text-slate-500 shadow-xs'
                              }`}>
                                {isSuspended ? <Lock size={18} /> : <Shield size={18} />}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-black text-slate-900 uppercase text-xs truncate">{member.nombre}</p>
                                  {isLautaroOrFardolandia(member) && (
                                    <span className="bg-purple-100 text-purple-800 text-[8px] font-black px-1.5 py-0.5 rounded uppercase border border-purple-200">
                                      Partner Fardolandia
                                    </span>
                                  )}
                                  {isSuspended && (
                                    <span className="bg-red-100 text-red-700 text-[8px] font-black px-1.5 py-0.5 rounded uppercase">
                                      Suspendida
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] font-bold text-emerald-600 uppercase mt-0.5">{member.rol}</p>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200/70">
                            <div className="flex flex-col gap-0.5">
                              {!hasAccess ? (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black text-slate-500 uppercase">
                                  Solo Nómina (Sin login)
                                </span>
                              ) : isEncrypted ? (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black text-emerald-700 uppercase">
                                  <Lock size={10} /> Clave Protegida (Cifrada)
                                </span>
                              ) : isLegacy ? (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black text-amber-700 uppercase">
                                  <AlertTriangle size={10} /> Clave Legado (Sin cifrar)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black text-red-600 uppercase">
                                  Sin clave asignada
                                </span>
                              )}
                              {member.pinUpdatedAt && hasAccess && (
                                <span className="text-[9px] text-slate-400 font-semibold">
                                  Actualizada: {new Date(member.pinUpdatedAt).toLocaleDateString('es-CL')}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button 
                                type="button"
                                onClick={() => {
                                  setEditingStaffId(member.id);
                                  setNewStaff({
                                    nombre: member.nombre,
                                    rol: member.rol,
                                    pin: '',
                                    tieneAccesoSistema: hasAccess,
                                    activo: member.activo !== false
                                  });
                                  setShowStaffPin(false);
                                  setStaffFeedback(null);
                                  playSound('click');
                                }}
                                className="p-2.5 text-indigo-600 bg-white hover:bg-indigo-50 border border-slate-200 rounded-xl transition-all"
                                title="Editar Perfil o Cambiar Contraseña"
                              >
                                <Edit3 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStaffActive(member)}
                                className={`p-2.5 bg-white border border-slate-200 rounded-xl transition-all ${
                                  isSuspended
                                    ? 'text-emerald-600 hover:bg-emerald-50'
                                    : 'text-amber-600 hover:bg-amber-50'
                                }`}
                                title={isSuspended ? 'Reactivar Cuenta' : 'Suspender Acceso'}
                              >
                                {isSuspended ? <Unlock size={15} /> : <Lock size={15} />}
                              </button>
                              {confirmDeleteId === member.id ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await removeStaff(member.id);
                                      setConfirmDeleteId(null);
                                      if (editingStaffId === member.id) resetStaffForm();
                                      setStaffFeedback({ type: 'success', message: `Usuario ${member.nombre} eliminado.` });
                                      playSound('click');
                                    } catch (err: any) {
                                      setStaffFeedback({ type: 'error', message: err?.message || 'Error al eliminar.' });
                                    }
                                  }}
                                  className="px-2.5 py-2 bg-red-600 text-white rounded-xl text-[9px] font-black uppercase"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button 
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(member.id);
                                    setTimeout(() => setConfirmDeleteId(prev => prev === member.id ? null : prev), 4000);
                                  }}
                                  className="p-2.5 text-red-500 bg-white hover:bg-red-50 border border-slate-200 rounded-xl transition-all"
                                  title="Eliminar Usuario"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )
        )}

        {/* PESTAÑA TRANSPORTISTAS */}
        {activeTab === 'CARRIERS' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in slide-in-from-right duration-500">
            <div className="lg:col-span-1 bg-white p-10 rounded-[48px] border border-slate-100 shadow-xl h-fit">
              <div className="flex items-center gap-4 mb-8">
                <div className="w-12 h-12 bg-amber-500 text-white rounded-2xl flex items-center justify-center shadow-lg"><Truck size={24} /></div>
                <h3 className="text-xl font-black uppercase tracking-tighter">Nuevo Transportista</h3>
              </div>
              <form onSubmit={(e) => {
                e.preventDefault();
                const form = e.target as HTMLFormElement;
                const input = form.elements.namedItem('carrierName') as HTMLInputElement;
                if (input.value.trim()) {
                  addCarrier(input.value.trim());
                  input.value = '';
                  playSound('success');
                }
              }} className="space-y-6">
                <div>
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block ml-2">Nombre / Empresa</label>
                  <input required name="carrierName" type="text" className="w-full px-6 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl font-bold uppercase outline-none" placeholder="EJ: JUAN PEREZ" />
                </div>
                <button type="submit" className="w-full py-5 bg-slate-900 text-white rounded-3xl font-black text-xs uppercase tracking-widest hover:bg-black shadow-xl">AGREGAR A LA LISTA</button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white p-10 rounded-[48px] border border-slate-100 shadow-xl">
              <h3 className="text-xl font-black uppercase tracking-tighter mb-8">Transportistas Habilitados</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {carriers.map(carrier => (
                  <div key={carrier} className="p-6 bg-slate-50 rounded-3xl border border-slate-100 flex items-center justify-between group">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-slate-400"><Truck size={20} /></div>
                      <div>
                        <p className="font-black text-slate-900 uppercase text-xs">{carrier}</p>
                        <p className="text-[9px] font-bold text-emerald-500 uppercase">ACTIVO</p>
                      </div>
                    </div>
                    <button onClick={() => removeCarrier(carrier)} className="p-3 text-red-400 hover:bg-red-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA DB SQL - RESCATE */}
        {activeTab === 'DB' && (
          <div className="max-w-4xl mx-auto w-full space-y-10 animate-in zoom-in duration-500">
            {/* INYECTOR MAESTRO */}
            <div className="bg-emerald-600 p-10 rounded-[48px] border border-emerald-500 shadow-2xl relative overflow-hidden text-white">
              <div className="absolute top-0 right-0 p-8 opacity-10 text-white"><Boxes size={120} /></div>
              <div className="relative z-10 space-y-6">
                <h3 className="text-3xl font-black uppercase tracking-tighter">Inyector de Base de Datos Maestra</h3>
                <p className="text-emerald-100 text-xs font-bold leading-relaxed max-w-xl">
                  Si solo ves 2 productos, presiona este botón para sobreescribir el inventario actual con los 315 productos precargados (Abrigos, Blusas, Buzos, etc.).
                </p>
                <button 
                  onClick={handleMasterStockReset}
                  className="w-full py-6 bg-white text-emerald-600 rounded-[32px] font-black text-lg uppercase tracking-widest shadow-xl hover:bg-emerald-50 transition-all flex items-center justify-center gap-4"
                >
                  <Database size={24} /> RESTAURAR BASE MAESTRA (315 PRODUCTOS)
                </button>
              </div>
            </div>

            {/* Inspector de Memoria */}
            <div className="bg-slate-900 p-10 rounded-[48px] border border-slate-800 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 opacity-10 text-white"><SearchCode size={120} /></div>
              <div className="relative z-10 space-y-8">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-blue-500/20 text-blue-400 rounded-2xl flex items-center justify-center border border-blue-500/30">
                    <Eye size={28} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white uppercase tracking-tighter">Inspector de Memoria Local</h3>
                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Lo que este PC tiene guardado actualmente</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Ventas', count: sales.length, icon: FileText, color: 'blue' },
                    { label: 'Fardos', count: stock.length, icon: Package, color: 'emerald' },
                    { label: 'Personal', count: staff.length, icon: Users, color: 'purple' },
                    { label: 'Compras', count: purchases.length, icon: Wallet, color: 'amber' }
                  ].map(stat => (
                    <div key={stat.label} className="bg-white/5 border border-white/10 p-6 rounded-3xl text-center">
                      <stat.icon size={20} className={`mx-auto mb-3 text-${stat.color}-400`} />
                      <p className="text-[9px] font-black text-slate-500 uppercase mb-1">{stat.label}</p>
                      <p className="text-3xl font-black text-white">{stat.count}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white p-10 rounded-[48px] border border-slate-100 shadow-xl">
              <div className="flex items-center gap-4 mb-10">
                <div className="w-16 h-16 bg-red-600 text-white rounded-[24px] flex items-center justify-center shadow-xl">
                  <ShieldAlert size={32} />
                </div>
                <div>
                  <h3 className="text-2xl font-black uppercase tracking-tighter text-red-600">Protocolo de Rescate V17.3</h3>
                  <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Usa esto si perdiste datos tras sincronizar</p>
                </div>
              </div>

              <div className="p-10 bg-red-50 rounded-[40px] border-2 border-red-100 space-y-6">
                <div className="flex items-center gap-3">
                   <AlertTriangle className="text-red-600" size={24} />
                   <h4 className="text-red-900 font-black text-sm uppercase italic">¿Ves datos arriba pero no en la App?</h4>
                </div>
                <p className="text-red-800/70 text-[11px] font-medium leading-relaxed">
                  Si el Inspector de Memoria muestra que tienes <b>"Compras"</b> anotadas, pero tu lista de proveedores está vacía, presiona el botón de abajo. Esto forzará a la nube a recibir tus datos locales.
                </p>
                <button 
                  onClick={handleEmergencyRestore}
                  className="w-full py-6 bg-red-600 hover:bg-red-700 text-white rounded-[28px] font-black text-sm uppercase tracking-widest shadow-xl flex items-center justify-center gap-3 transition-all active:scale-95"
                >
                   <UploadCloud size={24} /> FORZAR SUBIDA MANUAL A LA NUBE
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA SISTEMA / PREFERENCIAS */}
        {activeTab === 'SISTEMA' && (
          <div className="max-w-4xl mx-auto w-full space-y-8 animate-in zoom-in duration-500">
            <div className="bg-white p-10 rounded-[48px] border border-slate-100 shadow-xl">
              <div className="flex items-center gap-4 mb-10">
                <div className="w-16 h-16 bg-blue-600 text-white rounded-[24px] flex items-center justify-center shadow-xl">
                  <Activity size={32} />
                </div>
                <div>
                  <h3 className="text-2xl font-black uppercase tracking-tighter text-slate-900">Preferencias del Sistema</h3>
                  <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Feedback y Limpieza de Datos</p>
                </div>
              </div>

              <div className="space-y-8">
                {/* Control de Sonido */}
                <div className="flex items-center justify-between p-8 bg-slate-50 rounded-[32px] border border-slate-100">
                  <div className="flex items-center gap-5">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${settings.soundEnabled ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200 text-slate-400'}`}>
                      {settings.soundEnabled ? <Volume2 size={24} /> : <VolumeX size={24} />}
                    </div>
                    <div>
                      <p className="font-black text-slate-900 uppercase text-xs">Efectos Sonoros</p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Activar/Desactivar avisos de audio</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      updateSettings({ soundEnabled: !settings.soundEnabled });
                      if (!settings.soundEnabled) playSound('click');
                    }}
                    className={`w-20 h-10 rounded-full p-1 transition-all ${settings.soundEnabled ? 'bg-emerald-500' : 'bg-slate-300'}`}
                  >
                    <div className={`w-8 h-8 bg-white rounded-full shadow-md transition-all transform ${settings.soundEnabled ? 'translate-x-10' : 'translate-x-0'}`}></div>
                  </button>
                </div>

                {/* Notificación Automática por WhatsApp en Salida de Despachos */}
                <div className="flex items-center justify-between p-8 bg-slate-50 rounded-[32px] border border-slate-100">
                  <div className="flex items-center gap-5">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${settings.autoOpenWhatsAppOnDispatch !== false ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200 text-slate-400'}`}>
                      <Smartphone size={24} />
                    </div>
                    <div>
                      <p className="font-black text-slate-900 uppercase text-xs">WhatsApp Automático en Salidas de Despacho</p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
                        Abre y prepara WhatsApp automáticamente al confirmar salida a Domicilio y Agencia
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      const next = !(settings.autoOpenWhatsAppOnDispatch !== false);
                      updateSettings({ autoOpenWhatsAppOnDispatch: next });
                      playSound('click');
                    }}
                    className={`w-20 h-10 rounded-full p-1 transition-all ${settings.autoOpenWhatsAppOnDispatch !== false ? 'bg-emerald-500' : 'bg-slate-300'}`}
                  >
                    <div className={`w-8 h-8 bg-white rounded-full shadow-md transition-all transform ${settings.autoOpenWhatsAppOnDispatch !== false ? 'translate-x-10' : 'translate-x-0'}`}></div>
                  </button>
                </div>

                {/* Modo Jefe de Bodega: Sin interacción de WhatsApp */}
                <div className="flex items-center justify-between p-8 bg-blue-50/60 rounded-[32px] border border-blue-100">
                  <div className="flex items-center gap-5">
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${settings.bodegaInteractsWithWhatsApp !== true ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-400'}`}>
                      <Truck size={24} />
                    </div>
                    <div>
                      <p className="font-black text-slate-900 uppercase text-xs">Modo Jefe de Bodega (Sin WhatsApp)</p>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tight max-w-lg">
                        El Jefe de Bodega solo confirma la salida física sin interrupciones ni ventanas de WhatsApp. Los avisos se derivan en vivo a la vendedora asignada o al webhook.
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      const current = settings.bodegaInteractsWithWhatsApp === true;
                      updateSettings({ bodegaInteractsWithWhatsApp: !current });
                      playSound('click');
                    }}
                    className={`w-20 h-10 rounded-full p-1 transition-all ${settings.bodegaInteractsWithWhatsApp !== true ? 'bg-blue-600' : 'bg-slate-300'}`}
                  >
                    <div className={`w-8 h-8 bg-white rounded-full shadow-md transition-all transform ${settings.bodegaInteractsWithWhatsApp !== true ? 'translate-x-10' : 'translate-x-0'}`}></div>
                  </button>
                </div>

                {/* Webhook para Envío 100% Automático Desatendido */}
                <div className="p-8 bg-slate-50 rounded-[32px] border border-slate-100 space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-purple-100 text-purple-700 rounded-2xl flex items-center justify-center shrink-0">
                        <Globe size={24} />
                      </div>
                      <div>
                        <h4 className="font-black text-slate-900 uppercase text-xs">Webhook para Envío 100% Automático de WhatsApp</h4>
                        <p className="text-[11px] text-slate-500 font-medium leading-relaxed max-w-xl">
                          Ideal para cuando el <strong>Jefe de Bodega</strong> confirma la salida física: el sistema dispara este Webhook en segundo plano para que el cliente reciba su WhatsApp de inmediato sin que el personal de bodega deba tocar WhatsApp.
                        </p>
                      </div>
                    </div>
                    {settings.webhookSalidaDespachoUrl && (
                      <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-black uppercase flex items-center gap-1 shrink-0">
                        <CheckCircle2 size={12} /> Activo
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">URL de Webhook POST</label>
                      <input 
                        type="url"
                        placeholder="https://hook.make.com/... o https://api.ultramsg.com/... o Evolution API"
                        defaultValue={settings.webhookSalidaDespachoUrl || ''}
                        onBlur={(e) => updateSettings({ webhookSalidaDespachoUrl: e.target.value.trim() })}
                        className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:border-purple-500 shadow-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Token de Autorización (Bearer Token Opcional)</label>
                      <input 
                        type="text"
                        placeholder="Token, API Key o Bearer..."
                        defaultValue={settings.webhookSalidaDespachoToken || ''}
                        onBlur={(e) => updateSettings({ webhookSalidaDespachoToken: e.target.value.trim() })}
                        className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:border-purple-500 shadow-xs"
                      />
                    </div>
                  </div>

                  {/* Herramienta de Prueba de Webhook en Vivo */}
                  <div className="p-5 bg-white rounded-2xl border border-slate-200/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                        <Smartphone size={14} className="text-purple-600" /> Probar Conexión de Webhook en Vivo
                      </span>
                      <span className="text-[10px] text-slate-400 font-bold">Envía un paquete de prueba al servidor</span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      <div className="w-full sm:flex-1">
                        <input
                          type="text"
                          value={testPhone}
                          onChange={(e) => setTestPhone(e.target.value)}
                          placeholder="Número WhatsApp de prueba: 569..."
                          className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleTestWebhook}
                        disabled={testLoading || !settings.webhookSalidaDespachoUrl}
                        className="w-full sm:w-auto px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-black text-xs uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm active:scale-95 flex items-center justify-center gap-2 shrink-0"
                      >
                        <RefreshCw size={13} className={testLoading ? 'animate-spin' : ''} />
                        <span>{testLoading ? 'Probando...' : 'Probar Envío Webhook'}</span>
                      </button>
                    </div>

                    {testResult && (
                      <div className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                        testResult.success ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'
                      }`}>
                        {testResult.success ? <CheckCircle2 size={16} className="text-emerald-600 shrink-0" /> : <AlertTriangle size={16} className="text-red-600 shrink-0" />}
                        <span>{testResult.message}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Zona de Peligro: Limpieza */}
                <div className="p-8 border-2 border-dashed border-red-100 rounded-[32px] space-y-6">
                   <div className="flex items-center gap-4">
                      <AlertTriangle className="text-red-500" size={24} />
                      <h4 className="text-red-600 font-black text-sm uppercase">Mantenimiento de Temporada</h4>
                   </div>
                   <p className="text-slate-500 text-[11px] font-medium leading-relaxed italic">
                     Utiliza esta opción al iniciar una nueva temporada o año fiscal.
                   </p>
                  <button 
                    onClick={handleClearSales}
                    className="w-full py-5 bg-red-50 text-red-600 border-2 border-red-200 rounded-[24px] font-black text-xs uppercase tracking-widest hover:bg-red-600 hover:text-white transition-all flex items-center justify-center gap-3"
                   >
                     <Trash2 size={18} /> PURGAR HISTORIAL DE VENTAS (RESET)
                   </button>
                </div>

                {/* Mantenimiento y Unificación */}
                <div className="p-8 border-2 border-dashed border-emerald-100 rounded-[32px] space-y-6">
                   <div className="flex items-center gap-4">
                      <ShieldCheck className="text-emerald-500" size={24} />
                      <h4 className="text-emerald-600 font-black text-sm uppercase">Mantenimiento y Unificación</h4>
                   </div>
                   
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <button 
                       onClick={() => {
                           if(confirm("¿UNIFICAR POR CÓDIGO? Se sumará el stock de los productos duplicados con el mismo código oficial.")) {
                               fixDuplicateStock();
                           }
                       }}
                       disabled={isSyncing}
                       className="w-full py-5 bg-blue-50 text-blue-600 border-2 border-blue-100 rounded-[24px] font-black text-xs uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                     >
                       <RefreshCw size={18} className={isSyncing ? 'animate-spin' : ''} /> 
                       {isSyncing ? 'PROCESANDO...' : '1.- UNIFICAR POR CÓDIGO'}
                     </button>

                     <button 
                       onClick={() => {
                           if(confirm("¿UNIFICAR POR NOMBRE? Se sumará el stock de productos con el mismo nombre exacto.")) {
                               fixDuplicateStockByName();
                           }
                       }}
                       disabled={isSyncing}
                       className="w-full py-5 bg-amber-50 text-amber-600 border-2 border-amber-100 rounded-[24px] font-black text-xs uppercase tracking-widest hover:bg-amber-600 hover:text-white transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                     >
                       <Layers size={18} className={isSyncing ? 'animate-spin' : ''} /> 
                       {isSyncing ? 'PROCESANDO...' : '2.- UNIFICAR POR NOMBRE'}
                     </button>
                   </div>

                   <div className="pt-4 border-t border-slate-100 space-y-4">
                     <p className="text-slate-500 text-[11px] font-medium leading-relaxed italic">
                        <b>Limpieza Agresiva:</b> Elimina productos con stock 0 que nunca han tenido ventas para mantener el catálogo limpio.
                     </p>
                     <button 
                       onClick={() => purgeUnusedStock()}
                       disabled={isSyncing}
                       className="w-full py-5 bg-red-50 text-red-600 border-2 border-red-100 rounded-[24px] font-black text-xs uppercase tracking-widest hover:bg-red-100 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                     >
                       <Trash2 size={18} /> 
                       {isSyncing ? 'PURGANDO...' : '3.- PURGA STOCK'}
                     </button>
                   </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PESTAÑA VALORES / COMISIONES */}
        {activeTab === 'VALORES' && (
          <div className="max-w-4xl mx-auto w-full space-y-8 animate-in zoom-in duration-500">
            <div className="bg-white p-10 rounded-[48px] border border-slate-100 shadow-xl">
              <div className="flex items-center gap-4 mb-10">
                <div className="w-16 h-16 bg-amber-500 text-white rounded-[24px] flex items-center justify-center shadow-xl">
                  <Wallet size={32} />
                </div>
                <div>
                  <h3 className="text-2xl font-black uppercase tracking-tighter text-slate-900">Configuración de Valores</h3>
                  <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Modificar Comisiones y Pagos por Producción</p>
                </div>
              </div>

              <form onSubmit={async (e) => {
                e.preventDefault();
                await updateAppValues(formComisiones, formReenfardado);
                alert("✅ Valores actualizados correctamente.");
              }} className="space-y-8">
                {/* Comisiones */}
                <div className="p-8 bg-slate-50 rounded-[32px] border border-slate-100 space-y-6">
                  <h4 className="text-slate-800 font-black text-sm uppercase flex items-center gap-2">
                    <Edit3 size={18} className="text-amber-500" /> Comisiones por Tipo de Fardo
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {Object.keys(formComisiones).map((key) => (
                      <div key={key} className="space-y-2">
                        <label className="text-xs font-black text-slate-500 uppercase tracking-tight block">
                          {key}
                        </label>
                        <div className="relative">
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                          <input
                            type="number"
                            value={formComisiones[key] ?? ''}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              setFormComisiones({ ...formComisiones, [key]: val });
                            }}
                            className="w-full pl-8 pr-4 py-4 bg-white border-2 border-slate-100 rounded-2xl font-bold outline-none focus:border-amber-500 transition-all text-slate-800"
                            placeholder="0"
                            required
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Producción por Reenfardado */}
                <div className="p-8 bg-slate-50 rounded-[32px] border border-slate-100 space-y-6">
                  <h4 className="text-slate-800 font-black text-sm uppercase flex items-center gap-2">
                    <Boxes size={18} className="text-amber-500" /> Pago de Producción (Reenfardado)
                  </h4>
                  <div className="space-y-2 max-w-md">
                    <label className="text-xs font-black text-slate-500 uppercase tracking-tight block">
                      Monto a pagar por cada fardo reenfardado
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                      <input
                        type="number"
                        value={formReenfardado ?? ''}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 0;
                          setFormReenfardado(val);
                        }}
                        className="w-full pl-8 pr-4 py-4 bg-white border-2 border-slate-100 rounded-2xl font-bold outline-none focus:border-amber-500 transition-all text-slate-800"
                        placeholder="4000"
                        required
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-5 bg-amber-500 text-white rounded-[24px] font-black text-xs uppercase tracking-widest hover:bg-amber-600 active:scale-[0.98] transition-all flex items-center justify-center gap-3 shadow-lg shadow-amber-500/20"
                >
                  <UploadCloud size={18} /> Guardar Valores Configurados
                </button>
              </form>
            </div>
          </div>
        )}

        {/* PESTAÑA RESPALDO Y ARCHIVO HISTÓRICO */}
        {activeTab === 'ARCHIVE' && (
          <div className="max-w-4xl mx-auto w-full space-y-8 animate-in zoom-in duration-500">
            <div className="bg-slate-900 p-10 rounded-[48px] border-2 border-slate-800 shadow-2xl relative overflow-hidden text-white">
              <div className="absolute top-0 right-0 p-8 opacity-10 text-white"><Archive size={140} /></div>
              <div className="relative z-10 space-y-6">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-emerald-500 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
                    <Archive size={32} />
                  </div>
                  <div>
                    <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest">
                      Optimización y Rendimiento
                    </span>
                    <h3 className="text-3xl font-black uppercase tracking-tight text-white mt-1">
                      Repositorio Histórico de Ventas
                    </h3>
                  </div>
                </div>

                <p className="text-slate-300 text-xs font-medium leading-relaxed max-w-2xl">
                  Archiva de forma segura las ventas antiguas para descongestionar la memoria de los teléfonos y computadores de los vendedores y despachadores. Podrás descargar respaldos completos en <b>Excel (.xlsx)</b> y <b>JSON</b>, además de consultar o restaurar ventas cuando lo necesites.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="bg-white/5 border border-white/10 p-5 rounded-3xl">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Ventas Activas en Sistema</p>
                    <p className="text-3xl font-black text-emerald-400 mt-1">{sales.length}</p>
                    <p className="text-[10px] text-slate-400 mt-1 font-bold">Cargadas en teléfonos y PCs</p>
                  </div>
                  <div className="bg-white/5 border border-white/10 p-5 rounded-3xl">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Copia Offline Rápida</p>
                    <p className="text-xs font-black text-white mt-2">Exporta en 1 clic tus ventas a Excel</p>
                    <button
                      onClick={() => {
                        exportSalesToExcel(sales, `Respaldo_Completo_Ventas_${new Date().toISOString().substring(0, 10)}`, 'Todas_Las_Ventas');
                        playSound('success');
                      }}
                      className="mt-2 text-xs font-black text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 uppercase tracking-wider"
                    >
                      <FileSpreadsheet size={14} /> Descargar Excel Actual
                    </button>
                  </div>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row gap-4">
                  <button
                    onClick={() => { setIsArchiveModalOpen(true); playSound('click'); }}
                    className="flex-1 py-5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black rounded-3xl text-sm uppercase tracking-wider transition-all shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-3 active:scale-95"
                  >
                    <Archive size={20} /> ABRIR HERRAMIENTA DE ARCHIVO Y RESPALDO
                  </button>
                </div>
              </div>
            </div>

            {/* Tarjeta de Respaldo Rápido de Base de Datos */}
            <div className="bg-white p-8 rounded-[48px] border border-slate-100 shadow-xl space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center">
                  <HardDrive size={24} />
                </div>
                <div>
                  <h4 className="text-lg font-black text-slate-900 uppercase">Descargas Directas de Seguridad</h4>
                  <p className="text-xs text-slate-500 font-medium">Guarda una copia de seguridad en tu equipo</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  onClick={() => {
                    exportSalesToExcel(sales, `Respaldo_Ventas_Excel_${new Date().toISOString().substring(0, 10)}`);
                    playSound('success');
                  }}
                  className="p-6 bg-slate-50 hover:bg-emerald-50 text-slate-800 hover:text-emerald-900 border-2 border-slate-200 hover:border-emerald-300 rounded-3xl font-black text-xs uppercase tracking-wider flex items-center gap-3 transition-all text-left shadow-sm"
                >
                  <FileSpreadsheet size={24} className="text-emerald-600" />
                  <div>
                    <p className="text-sm font-black">Descargar Excel (.xlsx)</p>
                    <p className="text-[10px] text-slate-500 font-bold mt-0.5">{sales.length} ventas formateadas</p>
                  </div>
                </button>

                <button
                  onClick={() => {
                    exportSalesToJSON(sales, `Respaldo_Ventas_JSON_${new Date().toISOString().substring(0, 10)}`);
                    playSound('success');
                  }}
                  className="p-6 bg-slate-50 hover:bg-blue-50 text-slate-800 hover:text-blue-900 border-2 border-slate-200 hover:border-blue-300 rounded-3xl font-black text-xs uppercase tracking-wider flex items-center gap-3 transition-all text-left shadow-sm"
                >
                  <FileJson size={24} className="text-blue-600" />
                  <div>
                    <p className="text-sm font-black">Descargar JSON (.json)</p>
                    <p className="text-[10px] text-slate-500 font-bold mt-0.5">Estructura pura de base de datos</p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal de Repositorio de Respaldo y Archivo Histórico de Ventas */}
      <VentasArchiveModal 
        isOpen={isArchiveModalOpen}
        onClose={() => setIsArchiveModalOpen(false)}
      />
    </div>
  );
}
