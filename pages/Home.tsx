
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Zap, 
  Package, 
  PackagePlus,
  Settings, 
  LayoutDashboard,
  Truck,
  Lock,
  LogIn,
  ChevronRight,
  FileText,
  ShieldCheck,
  RefreshCw,
  Database,
  CloudOff,
  AlertTriangle,
  CheckCircle,
  Globe,
  Link as LinkIcon,
  BookOpen,
  LayoutGrid,
  List,
  FileCode2,
  HelpCircle,
  Coins,
  Wallet,
  Flame,
  Copy,
  Check,
  Tag,
  Calendar,
  TrendingUp,
  RotateCcw,
  Receipt
} from 'lucide-react';
import { useStore } from '../store/GlobalContext';
import { StaffRole, CommissionType } from '../types';
import { VendedoraShippingTracker } from '../components/VendedoraShippingTracker';
import { isLautaroOrFardolandia, FARDOLANDIA_LOGO_URL } from '../utils/partnerUtils';
import { resolveCommissionForSaleEntry } from '../utils/commissionUtils';
import { MASTER_ADMIN_ID, MASTER_ADMIN_NAME, isReservedMasterName } from '../utils/authSecurity';

const LOGO_URL = "https://i.ibb.co/qMyZQHYg/logo-sin-fondo-1.png";

export default function Home() {
  const { staff, stock, currentUser, masterSecurity, login, verifyMasterPin, verifyStaffPin, playSound, settings, updateSettings, syncWithCloud, isSyncing, sales, adjustments, commissionValues, updateSale, revertDispatchToPending } = useStore();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [loginForm, setLoginForm] = useState({ user: '', pin: '' });
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);
  const [syncFeedback, setSyncFeedback] = useState<{status: 'idle' | 'success' | 'error', msg: string}>({status: 'idle', msg: ''});
  const [copiedStockId, setCopiedStockId] = useState<string | null>(null);
  const [compWeekOffset, setCompWeekOffset] = useState<0 | -1>(0);

  // Generamos rango semanal idéntico a Comisiones.tsx
  const userWeekRange = useMemo(() => {
    try {
      const now = new Date();
      const currentDay = now.getDay() === 0 ? 7 : now.getDay();
      
      const start = new Date(now);
      start.setDate(now.getDate() - currentDay + 1 + (compWeekOffset * 7));
      start.setHours(0, 0, 0, 0);
      
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      
      return { start, end };
    } catch (e) {
      return { start: new Date(), end: new Date() };
    }
  }, [compWeekOffset]);

  // Filtrado de ventas del usuario logueado en la semana seleccionada
  const userCommissions = useMemo(() => {
    if (!currentUser || !currentUser.nombre) return { total: 0, fardosNormales: 0, promos: 0, totalAjustes: 0 };
    
    const userSales = (sales || []).filter(s => {
      if (!s || !s.fecha || typeof s.fecha !== 'string') return false;
      if (s.vendedor !== currentUser.nombre) return false;

      try {
        let saleDate: Date;
        if (s.fecha.includes('/')) {
            const parts = s.fecha.split('/');
            if (parts.length !== 3) return false;
            const [d, m, y] = parts;
            saleDate = new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0);
        } else {
            const parts = s.fecha.split('-');
            if (parts.length !== 3) return false;
            const [y, m, d] = parts;
            saleDate = new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0);
        }
        
        if (isNaN(saleDate.getTime())) return false;
        return saleDate >= userWeekRange.start && saleDate <= userWeekRange.end;
      } catch (e) {
        return false;
      }
    });

    let totalVal = 0;
    let fardosNormales = 0;
    let promos = 0;

    const effectiveCommissionValues: Record<string, number> = {
      [CommissionType.FARDO_NORMAL]: 3000,
      [CommissionType.FARDO_PROMO]: 1500,
      [CommissionType.MEDIO_FARDO]: 1500,
      [CommissionType.LOTE]: 1000,
      [CommissionType.MAYORISTA]: 1500,
      [CommissionType.PACA_GRANDE]: 8000,
      ...(commissionValues || {}),
    };

    userSales.forEach(s => {
      const processEntry = (
        tipo: CommissionType | undefined,
        qty: number,
        codigo: string,
        saleVariante?: string,
        valorUnitario?: number,
        total?: number,
        precioStockReferencia?: number,
        itemEsMayorista?: boolean
      ) => {
          const resolved = resolveCommissionForSaleEntry({
            codigo,
            requested: tipo,
            variante: saleVariante,
            esMayorista: Boolean(s.esMayorista || itemEsMayorista),
            valorUnitario,
            total,
            cantidad: qty,
            precioStockReferencia,
            fecha: s.fecha,
            stock,
            checkStockPromoFlag: false
          });
          const finalTipo = resolved.tipoComision;

          const commValue = (effectiveCommissionValues[finalTipo as string] || 0) * qty;
          totalVal += commValue;

          if (finalTipo === CommissionType.FARDO_NORMAL || finalTipo === CommissionType.PACA_GRANDE) {
            fardosNormales += qty;
          } else {
            promos += qty;
          }
      };

      if (s.items && s.items.length > 0) {
          s.items.forEach(item => {
              processEntry(
                item.tipoComision,
                item.cantidad,
                item.codigoFardo,
                s.variante,
                item.valorUnitario,
                item.valorUnitario * item.cantidad,
                item.precioStockReferencia,
                item.esMayorista
              );
          });
      } else {
          processEntry(
            s.tipoComision,
            s.cantidad || 1,
            s.codigoFardo || '',
            s.variante,
            s.valorUnitario,
            s.total,
            s.precioStockReferencia,
            s.esMayorista
          );
      }
    });

    // Sumar/restar ajustes del usuario para esa misma semana
    let totalAjustes = 0;
    const userAdjustments = (adjustments || []).filter(a => {
      if (a.vendedor !== currentUser.nombre) return false;
      try {
        const parts = a.fecha.split('/');
        if (parts.length !== 3) return false;
        const [d, m, y] = parts;
        const adjDate = new Date(Number(y), Number(m) - 1, Number(d));
        return adjDate >= userWeekRange.start && adjDate <= userWeekRange.end;
      } catch (e) {
        return false;
      }
    });

    userAdjustments.forEach(a => {
      totalAjustes += a.monto;
    });

    return {
      total: totalVal + totalAjustes,
      fardosNormales,
      promos,
      totalAjustes
    };
  }, [sales, adjustments, currentUser, userWeekRange, stock, commissionValues]);

  const isPartnerUser = isLautaroOrFardolandia(currentUser?.nombre);

  const partnerWeeklyMetrics = useMemo(() => {
    if (!isPartnerUser || !currentUser) return null;
    const userSales = (sales || []).filter(s => {
      if (!s || !s.fecha || typeof s.fecha !== 'string') return false;
      if (!isLautaroOrFardolandia(s.vendedor)) return false;
      try {
        let saleDate: Date;
        if (s.fecha.includes('/')) {
            const parts = s.fecha.split('/');
            if (parts.length !== 3) return false;
            const [d, m, y] = parts;
            saleDate = new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0);
        } else {
            const parts = s.fecha.split('-');
            if (parts.length !== 3) return false;
            const [y, m, d] = parts;
            saleDate = new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0);
        }
        if (isNaN(saleDate.getTime())) return false;
        return saleDate >= userWeekRange.start && saleDate <= userWeekRange.end;
      } catch (e) {
        return false;
      }
    });

    const totalVendido = userSales.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
    const totalFardos = userSales.reduce((acc, s) => {
      if (s.items && s.items.length > 0) {
        return acc + s.items.reduce((sum, it) => sum + (Number(it.cantidad) || 0), 0);
      }
      return acc + (Number(s.cantidad) || 1);
    }, 0);
    const totalOrdenes = userSales.length;

    return { totalVendido, totalFardos, totalOrdenes, count: userSales.length };
  }, [sales, isPartnerUser, currentUser, userWeekRange]);
  
  // Estado para vincular URL desde el inicio
  const [setupUrl, setSetupUrl] = useState('');

  const allAvailableUsers = [
    { id: MASTER_ADMIN_ID, nombre: MASTER_ADMIN_NAME, rol: StaffRole.ADMIN, isMaster: true },
    ...staff
      .filter(u => u.activo && u.tieneAccesoSistema !== false && !u.soloNomina && !isReservedMasterName(u.nombre))
      .map(u => ({ id: u.id, nombre: u.nombre, rol: u.rol as StaffRole, isMaster: false }))
  ];

  const handleManualSync = async () => {
      playSound('click');
      const success = await syncWithCloud();
      if (success) {
          setSyncFeedback({status: 'success', msg: '¡Sincronización Exitosa!'});
          playSound('success');
      } else {
          setSyncFeedback({status: 'error', msg: settings.lastError || 'Error de conexión'});
      }
      setTimeout(() => setSyncFeedback({status: 'idle', msg: ''}), 3000);
  };

  const handleInitialSetup = async () => {
    if (!setupUrl.includes('script.google.com')) {
      alert("⚠️ URL Inválida. Debe ser el link de tu Google Apps Script (terminado en /exec).");
      return;
    }
    setLoading(true);
    updateSettings({ cloudUrl: setupUrl, dbConnected: true });
    playSound('success');
    // Esperar un momento a que el estado se asiente y sincronizar
    setTimeout(async () => {
      const success = await syncWithCloud();
      if (!success) {
        alert("❌ No se pudo conectar. Verifica que el script esté desplegado como 'Anyone' (Cualquiera).");
      }
      setLoading(false);
    }, 1000);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    if (lockedUntil > now) {
      const seconds = Math.ceil((lockedUntil - now) / 1000);
      setError(`Demasiados intentos fallidos. Espera ${seconds} segundos.`);
      return;
    }

    setLoading(true);
    setError(null);
    playSound('click');

    try {
      let authenticated = false;

      if (loginForm.user === MASTER_ADMIN_NAME) {
        authenticated = await verifyMasterPin(loginForm.pin);
        if (authenticated) {
          setFailedAttempts(0);
          setLockedUntil(0);
          setLoginForm(prev => ({ ...prev, pin: '' }));
          login(MASTER_ADMIN_NAME, StaffRole.ADMIN, {
            id: MASTER_ADMIN_ID,
            isMaster: true,
            pinVersion: masterSecurity?.updatedAt || ''
          });
          return;
        }
      } else {
        const staffMember = staff.find(
          u =>
            u.nombre === loginForm.user &&
            u.activo &&
            u.tieneAccesoSistema !== false &&
            !u.soloNomina &&
            !isReservedMasterName(u.nombre)
        );
        if (staffMember) {
          authenticated = await verifyStaffPin(staffMember, loginForm.pin);
          if (authenticated) {
            setFailedAttempts(0);
            setLockedUntil(0);
            setLoginForm(prev => ({ ...prev, pin: '' }));
            login(staffMember.nombre, staffMember.rol as StaffRole, {
              id: staffMember.id,
              isMaster: false,
              pinVersion: staffMember.pinUpdatedAt || ''
            });
            return;
          }
        }
      }

      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      setLoginForm(prev => ({ ...prev, pin: '' }));
      if (nextAttempts >= 5) {
        setLockedUntil(Date.now() + 30000);
        setFailedAttempts(0);
        setError('Demasiados intentos fallidos. Acceso bloqueado temporalmente por 30 segundos.');
      } else {
        setError('CLAVE / PIN INCORRECTO');
      }
    } catch {
      setError('No se pudo validar la clave. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  const menuOptions = [
    { 
      name: 'Modo Live TikTok', 
      desc: 'Registro ultra-rápido de ventas en vivo', 
      icon: Zap, 
      path: '/registrar',
      color: 'bg-emerald-500',
      shadow: 'shadow-emerald-500/30',
      roles: [StaffRole.ADMIN, StaffRole.VENDEDOR]
    },
    { 
      name: 'Ventas y Clientes', 
      desc: 'Historial completo y base de datos', 
      icon: FileText, 
      path: '/ventas',
      color: 'bg-blue-600',
      shadow: 'shadow-blue-600/30',
      roles: [StaffRole.ADMIN, StaffRole.VENDEDOR]
    },
    { 
      name: 'Devoluciones', 
      desc: 'Registro de devoluciones y descuentos', 
      icon: RotateCcw, 
      path: '/devoluciones',
      color: 'bg-rose-600',
      shadow: 'shadow-rose-600/30',
      roles: [StaffRole.ADMIN]
    },
    { 
      name: 'Bodega y Stock', 
      desc: 'Inventario físico, crear productos y carga masiva', 
      icon: Package, 
      path: '/stock',
      color: 'bg-slate-900',
      shadow: 'shadow-slate-900/40',
      roles: [StaffRole.ADMIN, StaffRole.BODEGA]
    },
    { 
      name: 'Vale de Entrada', 
      desc: 'Ingreso de cargamentos y contenedores completos', 
      icon: Truck, 
      path: '/stock?action=vale',
      color: 'bg-emerald-600',
      shadow: 'shadow-emerald-600/30',
      roles: [StaffRole.ADMIN, StaffRole.BODEGA]
    },
    { 
      name: 'Crear Producto', 
      desc: 'Añadir nuevo fardo o pieza al stock', 
      icon: PackagePlus, 
      path: '/stock?action=add',
      color: 'bg-teal-600',
      shadow: 'shadow-teal-600/30',
      roles: [StaffRole.ADMIN, StaffRole.BODEGA]
    },
    { 
      name: 'Logística Despacho', 
      desc: 'Control de envíos y etiquetado masivo', 
      icon: Truck, 
      path: '/despachos',
      color: 'bg-amber-500',
      shadow: 'shadow-amber-500/30',
      roles: [StaffRole.ADMIN, StaffRole.VENDEDOR, StaffRole.BODEGA, StaffRole.DESPACHO]
    },
    { 
      name: 'Nómina Comisiones', 
      desc: 'Gestión de pagos a vendedores', 
      icon: Coins, 
      path: '/comisiones',
      color: 'bg-purple-600',
      shadow: 'shadow-purple-600/30',
      roles: [StaffRole.ADMIN]
    },
    { 
      name: 'Pagos Proveedores', 
      desc: 'Control de pagos y abonos', 
      icon: Wallet, 
      path: '/proveedores',
      color: 'bg-indigo-600',
      shadow: 'shadow-indigo-600/30',
      roles: [StaffRole.ADMIN]
    },
    { 
      name: 'Gastos Operacionales', 
      desc: 'Gastos de choferes, varios, abonos y reembolsos de sábado', 
      icon: Receipt, 
      path: '/gastos-operacionales',
      color: 'bg-orange-600',
      shadow: 'shadow-orange-600/30',
      roles: [StaffRole.ADMIN]
    },
    { 
      name: 'Dashboard', 
      desc: 'Métricas y estadísticas', 
      icon: LayoutDashboard, 
      path: '/dashboard',
      color: 'bg-pink-600',
      shadow: 'shadow-pink-600/30',
      roles: [StaffRole.ADMIN, StaffRole.VENDEDOR, StaffRole.BODEGA, StaffRole.DESPACHO]
    },
    { 
      name: 'Configuración', 
      desc: 'Ajustes del sistema y base de datos', 
      icon: Settings, 
      path: '/configuracion',
      color: 'bg-slate-800',
      shadow: 'shadow-slate-800/30',
      roles: [StaffRole.ADMIN]
    }
  ];

  if (!currentUser) {
    return (
      <div className="fixed inset-0 flex items-center justify-center p-4 animate-gradient overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-red-400/30 blur-[150px] rounded-full animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-400/30 blur-[150px] rounded-full animate-pulse delay-700"></div>

        <div className="w-full max-w-xl z-10 animate-in fade-in zoom-in duration-1000 flex flex-col items-center">
          <div className="text-center mb-10 drop-shadow-2xl transition-transform">
            <img src={LOGO_URL} alt="Logo" className="w-48 sm:w-64 mx-auto mb-6 drop-shadow-2xl" />
            <h1 className="text-5xl sm:text-6xl font-black text-white tracking-tighter mb-2 uppercase">
              CUADERNO <span className="text-emerald-400 italic">MDF</span>
            </h1>
            <p className="text-white font-black uppercase tracking-[0.6em] text-[9px] opacity-80">PLATAFORMA OPERATIVA MULTIUSUARIO</p>
          </div>

          <div className="w-full max-w-md bg-white/10 backdrop-blur-3xl p-10 rounded-[56px] shadow-2xl border border-white/20">
                <form onSubmit={handleLogin} className="space-y-6">
                  {staff.length === 0 && (
                    <div className="space-y-3">
                        <div className="p-4 bg-emerald-500/20 border border-emerald-500/30 rounded-3xl text-center">
                            <p className="text-emerald-400 text-[10px] font-black uppercase tracking-widest mb-1">Firebase Activo</p>
                            <p className="text-white/70 text-xs font-medium">Ingresa con el Administrador Maestro para comenzar a configurar el sistema.</p>
                        </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-white/50 uppercase tracking-[0.2em] ml-6">PERFIL PROFESIONAL</label>
                    <select 
                      required
                      className="w-full px-8 py-5 bg-white border-none rounded-[28px] font-black text-slate-900 focus:ring-4 focus:ring-emerald-400/50 outline-none appearance-none transition-all shadow-xl"
                      value={loginForm.user}
                      onChange={(e) => setLoginForm({...loginForm, user: e.target.value})}
                    >
                      <option value="">ELIJA SU USUARIO...</option>
                      {allAvailableUsers.map(u => (
                        <option key={u.id} value={u.nombre}>{u.nombre} ({u.rol})</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-white/50 uppercase tracking-[0.2em] ml-6">CLAVE / PIN DE SEGURIDAD</label>
                    <input 
                      required
                      type="password"
                      placeholder="••••"
                      maxLength={8}
                      className="w-full px-8 py-5 bg-white border-none rounded-[28px] text-center text-4xl font-black tracking-[0.5em] text-slate-900 focus:ring-4 focus:ring-emerald-400/50 outline-none transition-all shadow-xl"
                      value={loginForm.pin}
                      onChange={(e) => setLoginForm({...loginForm, pin: e.target.value})}
                    />
                  </div>

                  {error && (
                    <div className="p-4 bg-red-600/90 text-white rounded-[24px] text-[10px] font-black text-center flex items-center justify-center gap-3 animate-shake">
                      <Lock size={14} /> {error}
                    </div>
                  )}

                  <button 
                    type="submit" disabled={loading || isSyncing}
                    className="w-full py-6 bg-slate-900 text-white rounded-[28px] font-black text-xl flex items-center justify-center gap-4 hover:bg-black transition-all shadow-2xl disabled:opacity-50"
                  >
                    {loading ? <RefreshCw className="animate-spin" /> : <LogIn size={24} />} 
                    {loading ? 'VALIDANDO...' : 'ENTRAR AL SISTEMA'}
                  </button>
                </form>
          </div>
        </div>
      </div>
    );
  }

  const canSeeCatalogue = currentUser.rol === StaffRole.ADMIN || currentUser.rol === StaffRole.VENDEDOR;

  return (
    <div className="min-h-full flex flex-col items-center justify-center py-10 px-4">
      <div className="text-center mb-12">
        <img src={LOGO_URL} alt="Logo" className="w-24 mx-auto mb-6 drop-shadow-2xl" />
        <h1 className="text-5xl font-black text-slate-900 tracking-tighter mb-2 uppercase">
          BIENVENIDO AL <span className="text-emerald-500 italic">MDF</span>
        </h1>
        <p className="text-slate-400 font-bold uppercase tracking-[0.4em] text-[10px] mb-8">Central de Inteligencia Logística</p>
        
        <div className="inline-flex items-center gap-3 px-6 py-2 bg-white rounded-full shadow-sm border border-slate-100 mb-8">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
            {currentUser.nombre} • Firebase Activo
          </span>
        </div>
      </div>

      {/* SECCIÓN RESUMEN DE VENTAS / COMISIONES */}
      {canSeeCatalogue && (
        <div className="w-full max-w-6xl mb-12 animate-in slide-in-from-top duration-700">
           <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-3">
                 <div className={`p-2.5 rounded-2xl ${isPartnerUser ? 'bg-purple-600' : 'bg-amber-500'} text-white shadow-md flex items-center justify-center`}>
                    {isPartnerUser ? (
                      <img src={FARDOLANDIA_LOGO_URL} alt="Fardolandia" className="w-6 h-6 object-contain rounded-full" />
                    ) : (
                      <Wallet size={22} />
                    )}
                 </div>
                 <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-black text-slate-900 uppercase tracking-tighter">
                        {isPartnerUser ? 'Mi Resumen Comercial • Fardolandia' : 'Mi Resumen de Comisiones'}
                      </h2>
                      {isPartnerUser && (
                        <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-purple-100 text-purple-800 border border-purple-200">
                          Partner Externo
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                      {isPartnerUser 
                        ? 'Tus métricas de ventas y fardos movilizados con el catálogo MDF'
                        : 'Tus estadísticas de venta personalizadas de la semana'
                      }
                    </p>
                 </div>
              </div>

              {/* Selector de periodo */}
              <div className="flex bg-slate-100 p-1 rounded-2xl self-start sm:self-auto border border-slate-200">
                 <button
                    onClick={() => { setCompWeekOffset(0); playSound('click'); }}
                    className={`px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${compWeekOffset === 0 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                 >
                    Esta Semana
                 </button>
                 <button
                    onClick={() => { setCompWeekOffset(-1); playSound('click'); }}
                    className={`px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${compWeekOffset === -1 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                 >
                    Semana Pasada
                 </button>
              </div>
           </div>

           {isPartnerUser ? (
             /* Bento Grid Partner Fardolandia */
             <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Card 1: Total Vendido */}
                <div className="relative bg-gradient-to-br from-purple-950 via-slate-900 to-slate-900 text-white rounded-[32px] p-6 shadow-xl overflow-hidden flex flex-col justify-between min-h-[140px] border border-purple-800/30">
                   <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/20 rounded-full blur-2xl"></div>
                   <div>
                      <span className="text-[9px] font-black text-purple-300 uppercase tracking-[0.22em]">Total Vendido Fardolandia</span>
                      <h3 className="text-4xl font-black tracking-tight mt-1 font-mono text-purple-100">
                         ${(partnerWeeklyMetrics?.totalVendido || 0).toLocaleString('es-CL')}
                      </h3>
                   </div>
                   <div className="flex items-center gap-1.5 text-slate-400 font-bold italic text-[9px] border-t border-white/5 pt-3 mt-4">
                      <Calendar size={12} />
                      Periodo: {userWeekRange.start.toLocaleDateString()} al {userWeekRange.end.toLocaleDateString()}
                   </div>
                </div>

                {/* Card 2: Fardos Vendidos */}
                <div className="bg-white border border-slate-100 rounded-[32px] p-6 shadow-xl flex flex-col justify-between min-h-[140px] relative overflow-hidden">
                   <div className="absolute top-0 right-0 w-20 h-20 bg-purple-500/5 rounded-full blur-xl"></div>
                   <div>
                      <div className="flex items-center justify-between">
                         <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">Fardos / Unidades</span>
                         <span className="px-2.5 py-0.5 bg-purple-50 text-purple-700 rounded-full text-[9px] font-extrabold uppercase border border-purple-100">Catálogo MDF</span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-2">
                         <h4 className="text-4xl font-black text-slate-800 tracking-tight">
                            {partnerWeeklyMetrics?.totalFardos || 0}
                         </h4>
                         <span className="text-xs font-semibold text-slate-400 uppercase font-mono">Fardos</span>
                      </div>
                   </div>
                   <div className="text-[9px] text-purple-700 font-black uppercase tracking-wider pt-3 border-t border-slate-50 mt-4 flex items-center justify-between font-bold">
                      <span>Rendimiento Fardolandia:</span>
                      <span className="font-mono text-xs">{partnerWeeklyMetrics?.totalFardos || 0} u. en la semana</span>
                   </div>
                </div>

                {/* Card 3: Órdenes Totales */}
                <div className="bg-white border border-slate-100 rounded-[32px] p-6 shadow-xl flex flex-col justify-between min-h-[140px] relative overflow-hidden">
                   <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/5 rounded-full blur-xl"></div>
                   <div>
                      <div className="flex items-center justify-between">
                         <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">Órdenes Registradas</span>
                         <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-[9px] font-extrabold uppercase">Sistema Activo</span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-2">
                         <h4 className="text-4xl font-black text-slate-800 tracking-tight">
                            {partnerWeeklyMetrics?.totalOrdenes || 0}
                         </h4>
                         <span className="text-xs font-semibold text-slate-400 uppercase font-mono">Ventas</span>
                      </div>
                   </div>
                   <div className="text-[9px] text-slate-500 font-extrabold uppercase tracking-wider pt-3 border-t border-slate-50 mt-4 flex items-center justify-between">
                      <span>Ticket Promedio:</span>
                      <span className="font-mono text-xs font-bold text-slate-800">
                        {partnerWeeklyMetrics?.totalOrdenes 
                          ? `$${Math.round(partnerWeeklyMetrics.totalVendido / partnerWeeklyMetrics.totalOrdenes).toLocaleString('es-CL')}`
                          : '$0'}
                      </span>
                   </div>
                </div>
             </div>
           ) : (
             /* Bento Grid Regular Staff Commissions */
             <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Card 1: Total a pago */}
                <div className="relative bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-[32px] p-6 shadow-xl overflow-hidden flex flex-col justify-between min-h-[140px]">
                   <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/10 rounded-full blur-2xl"></div>
                   <div>
                      <span className="text-[9px] font-black text-amber-400 uppercase tracking-[0.22em]">Total a Liquidar</span>
                      <h3 className="text-4xl font-black tracking-tight mt-1">
                         ${userCommissions.total.toLocaleString('es-CL')}
                      </h3>
                   </div>
                   <div className="flex items-center gap-1.5 text-slate-400 font-bold italic text-[9px] border-t border-white/5 pt-3 mt-4">
                      <Calendar size={12} />
                      Rango: {userWeekRange.start.toLocaleDateString()} al {userWeekRange.end.toLocaleDateString()}
                   </div>
                </div>

                {/* Card 2: Fardos Normales */}
                <div className="bg-white border border-slate-100 rounded-[32px] p-6 shadow-xl flex flex-col justify-between min-h-[140px] relative overflow-hidden">
                   <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/5 rounded-full blur-xl"></div>
                   <div>
                      <div className="flex items-center justify-between">
                         <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">Fardos Normales</span>
                         <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-[9px] font-extrabold uppercase">+$3.000 c/u</span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-2">
                         <h4 className="text-4xl font-black text-slate-800 tracking-tight">
                            {userCommissions.fardosNormales}
                         </h4>
                         <span className="text-xs font-semibold text-slate-400 uppercase font-mono">Vendidos</span>
                      </div>
                   </div>
                   <div className="text-[9px] text-emerald-600 font-black uppercase tracking-wider pt-3 border-t border-slate-50 mt-4 flex items-center justify-between font-bold">
                      <span>Subtotal:</span>
                      <span className="font-mono text-xs">${(userCommissions.fardosNormales * 3000).toLocaleString('es-CL')}</span>
                   </div>
                </div>

                {/* Card 3: Promociones / Ajustes */}
                <div className="bg-white border border-slate-100 rounded-[32px] p-6 shadow-xl flex flex-col justify-between min-h-[140px] relative overflow-hidden">
                   <div className="absolute top-0 right-0 w-20 h-20 bg-rose-500/5 rounded-full blur-xl"></div>
                   <div>
                      <div className="flex items-center justify-between">
                         <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">Promos y Ofertas</span>
                         <span className="px-2.5 py-0.5 bg-rose-50 text-rose-500 rounded-full text-[9px] font-extrabold uppercase">Varía</span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-2">
                         <h4 className="text-4xl font-black text-slate-800 tracking-tight">
                            {userCommissions.promos}
                         </h4>
                         <span className="text-xs font-semibold text-slate-400 uppercase font-mono">Vendidos</span>
                      </div>
                   </div>
                   <div className="text-[9px] text-slate-500 font-extrabold uppercase tracking-wider pt-3 border-t border-slate-50 mt-4">
                      {userCommissions.totalAjustes !== 0 ? (
                         <span className="flex items-center justify-between text-rose-500 font-bold">
                            <span>Ajustes:</span>
                            <span className="font-mono text-xs">{userCommissions.totalAjustes > 0 ? '+' : ''}${userCommissions.totalAjustes.toLocaleString('es-CL')}</span>
                         </span>
                      ) : (
                         <span className="text-slate-400 italic font-medium">Bono Especial Promocional</span>
                      )}
                   </div>
                </div>
             </div>
           )}
        </div>
      )}

      {/* SECCIÓN ESTADO DE ENVÍOS Y SEGUIMIENTO PARA VENDEDORAS */}
      {canSeeCatalogue && (
        <VendedoraShippingTracker 
          sales={sales}
          stock={stock}
          vendedoraName={currentUser?.nombre}
          isAdmin={currentUser?.rol === StaffRole.ADMIN}
          onUpdateSale={updateSale}
          onRevertToPending={(s) => revertDispatchToPending(s.id)}
          playSound={playSound}
        />
      )}

      {/* SECCIÓN CATÁLOGO RÁPIDO PARA VENDEDORES */}
      {canSeeCatalogue && (
        <div className="w-full max-w-6xl mb-12 animate-in slide-in-from-top duration-700">
           <div className="flex items-center gap-4 mb-6">
              <BookOpen size={24} className="text-emerald-500" />
              <h2 className="text-xl font-black text-slate-900 uppercase tracking-tighter">Módulo de Catálogo Maestro</h2>
           </div>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <button 
                onClick={() => { playSound('transition'); navigate('/catalogo?mode=digital'); }}
                className="group flex items-center justify-between p-8 bg-emerald-500 rounded-[40px] text-white shadow-xl hover:bg-emerald-600 transition-all hover:scale-[1.02] active:scale-95 text-left"
              >
                <div>
                  <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center mb-4"><LayoutGrid size={24} /></div>
                  <h3 className="text-2xl font-black uppercase tracking-tighter">Catálogo Digital</h3>
                  <p className="text-emerald-100 text-[10px] font-bold uppercase italic mt-1 tracking-widest">Especial para WhatsApp (Cuadrícula)</p>
                </div>
                <ChevronRight size={32} className="opacity-50 group-hover:opacity-100 transition-opacity" />
              </button>

              <button 
                onClick={() => { playSound('transition'); navigate('/catalogo?mode=print'); }}
                className="group flex items-center justify-between p-8 bg-slate-900 rounded-[40px] text-white shadow-xl hover:bg-black transition-all hover:scale-[1.02] active:scale-95 text-left"
              >
                <div>
                  <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center mb-4"><List size={24} /></div>
                  <h3 className="text-2xl font-black uppercase tracking-tighter">Lista de Precios</h3>
                  <p className="text-slate-400 text-[10px] font-bold uppercase italic mt-1 tracking-widest">Formato Impreso (Líneas)</p>
                </div>
                <ChevronRight size={32} className="opacity-50 group-hover:opacity-100 transition-opacity" />
            </button>
           </div>
        </div>
      )}

      {/* SECCIÓN DE PRODUCTOS EN PROMOCIÓN PARA VENDEDORES */}
      {canSeeCatalogue && (
         <div className="w-full max-w-6xl mb-12 animate-in slide-in-from-top duration-700 delay-100">
            <div className="flex items-center justify-between mb-6">
               <div className="flex items-center gap-4">
                  <div className="p-2.5 bg-rose-50 text-rose-500 rounded-2xl animate-pulse">
                     <Flame size={24} />
                  </div>
                  <div>
                     <h2 className="text-xl font-black text-slate-900 uppercase tracking-tighter">🔥 Productos en Promoción 🔥</h2>
                     <p className="text-xs text-rose-500 font-extrabold uppercase mt-0.5 tracking-wider">¡Comisión de venta especial de $1.500!</p>
                  </div>
               </div>
               
               <span className="hidden sm:inline-flex px-3.5 py-1.5 bg-rose-500 text-white rounded-full text-[10px] font-black uppercase tracking-widest shadow-md">
                  Campañas Activas
               </span>
            </div>

            {(() => {
               const promoItems = (stock || []).filter(item => item.promocion && item.stockActual > 0);
               if (promoItems.length === 0) {
                  return (
                     <div className="bg-white p-10 rounded-[36px] border border-slate-100 shadow-xl text-center space-y-3 relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-2 h-full bg-rose-500"></div>
                        <div className="w-14 h-14 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                           <Tag size={24} />
                        </div>
                        <p className="font-extrabold text-slate-800 text-base uppercase tracking-tight">Sin Ofertas Activas</p>
                        <p className="text-slate-400 text-xs font-medium max-w-md mx-auto leading-relaxed">No hay fardos etiquetados en promoción actualmente. Los administradores pueden marcar promociones directamente en la pestaña de <b className="text-slate-600">Bodega y Stock</b>.</p>
                     </div>
                  );
               }

               return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                     {promoItems.map((item) => {
                        const lowStock = item.stockActual <= 3;
                        const outOfStock = item.stockActual === 0;
                        const promoMessage = `🔥 ¡SUPER PROMOCIÓN! Fardo de "${item.tipo.toUpperCase()}" (${item.unidad}) código: *${item.codigo}* por sólo *$${item.precioSugerido?.toLocaleString('es-CL')}* CLP. ¡Aprovecha ya antes que se agote! 🚚💨 Quedan pocas unidades en nuestra bodega central. Contáctanos de inmediato.`;

                        const handleCopyMessage = () => {
                           navigator.clipboard.writeText(promoMessage);
                           setCopiedStockId(item.id);
                           playSound('success');
                           setTimeout(() => setCopiedStockId(null), 2500);
                        };

                        return (
                           <div key={item.id} className="relative bg-white rounded-[32px] border border-slate-100 shadow-xl overflow-hidden hover:shadow-2xl transition-all duration-300 flex flex-col justify-between p-6">
                              {/* Left Indicator bar */}
                              <div className="absolute top-0 left-0 w-1.5 h-full bg-rose-500"></div>
                              
                              {/* Header Card */}
                              <div className="space-y-3">
                                 <div className="flex justify-between items-start gap-2">
                                    <span className="inline-flex px-2 px-3.5 py-1 bg-slate-900 text-rose-450 text-[9px] font-black tracking-widest uppercase rounded-full border border-slate-800">
                                       PROMO
                                    </span>
                                    <span className={`text-[10px] uppercase font-black px-2.5 py-0.5 rounded-full ${
                                       outOfStock 
                                          ? 'bg-red-50 text-red-500' 
                                          : lowStock 
                                             ? 'bg-amber-50 text-amber-600 animate-pulse' 
                                             : 'bg-emerald-50 text-emerald-600'
                                    }`}>
                                       {outOfStock ? 'Sin Stock' : `${item.stockActual} disponibles`}
                                    </span>
                                 </div>

                                 <div className="space-y-0.5">
                                    <h4 className="font-mono text-[10px] font-bold text-slate-400 tracking-wider">CÓDIGO: {item.codigo}</h4>
                                    <h3 className="font-black text-slate-800 text-lg uppercase tracking-tight leading-tight line-clamp-2">
                                       {item.tipo}
                                    </h3>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest italic">{item.categoria || 'FARDO'} • {item.unidad}</p>
                                 </div>
                              </div>

                              {/* Price Container and Action buttons */}
                              <div className="mt-6 space-y-4">
                                 <div className="flex items-baseline justify-between border-t border-slate-100 pt-4">
                                    <div>
                                       <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Precio Oferta</span>
                                       <p className="text-2xl font-black text-slate-900 tracking-tight font-sans">
                                          ${item.precioSugerido?.toLocaleString('es-CL')}
                                       </p>
                                    </div>
                                    <div className="text-right">
                                       <span className="text-[9px] font-black text-rose-500 uppercase tracking-widest">Tu Comisión</span>
                                       <p className="text-sm font-extrabold text-rose-600 font-mono">+$1.500</p>
                                    </div>
                                 </div>

                                 <button 
                                    onClick={handleCopyMessage}
                                    className={`w-full py-3 px-4 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                                       copiedStockId === item.id 
                                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/10' 
                                          : 'bg-rose-50 hover:bg-rose-100 text-rose-600 active:scale-95'
                                    }`}
                                 >
                                    {copiedStockId === item.id ? (
                                       <>
                                          <Check size={14} /> ¡Mensaje Copiado!
                                       </>
                                    ) : (
                                       <>
                                          <Copy size={14} /> Mensaje WhatsApp
                                       </>
                                    )}
                                 </button>
                              </div>
                           </div>
                        );
                     })}
                  </div>
               );
            })()}
         </div>
      )}

      <div className="w-full max-w-6xl animate-in fade-in slide-in-from-bottom duration-1000">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {menuOptions
            .filter(opt => opt.roles.includes(currentUser.rol))
            .map((opt) => {
            const Icon = opt.icon;
            return (
              <Link 
                key={opt.path} 
                to={opt.path}
                onClick={() => playSound('transition')}
                className="group relative bg-white p-10 rounded-[48px] border border-slate-100 shadow-xl hover:shadow-2xl hover:-translate-y-3 transition-all duration-500 overflow-hidden"
              >
                <div className={`absolute top-0 right-0 w-32 h-32 ${opt.color} opacity-0 group-hover:opacity-10 rounded-full translate-x-10 -translate-y-10 transition-all duration-500`}></div>
                
                <div className={`w-14 h-14 ${opt.color} rounded-2xl flex items-center justify-center text-white mb-8 group-hover:scale-110 transition-transform duration-500 ${opt.shadow}`}>
                  <Icon size={24} />
                </div>
                
                <h3 className="text-xl font-black text-slate-900 mb-2 leading-none uppercase">{opt.name}</h3>
                <p className="text-slate-500 text-[10px] font-medium mb-8 leading-relaxed italic">{opt.desc}</p>
                
                <div className="flex items-center text-slate-900 font-black text-[11px] uppercase tracking-[0.2em]">
                  INGRESAR <ChevronRight size={16} className="ml-1 text-emerald-500 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
