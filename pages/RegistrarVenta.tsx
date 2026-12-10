
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Save, 
  Zap, 
  ClipboardList, 
  CheckCircle2, 
  User, 
  Phone, 
  DollarSign, 
  Package, 
  MapPin, 
  Tag, 
  Truck, 
  CreditCard, 
  FileText, 
  ChevronRight, 
  Coins, 
  Building2, 
  Home, 
  Boxes, 
  Sparkles, 
  MessageSquare, 
  Clock, 
  Info,
  Check,
  Store,
  Trash2,
  Search,
  AlertCircle,
  BookOpen,
  ShieldCheck,
  Sun,
  Snowflake,
  CloudSun,
  Calendar,
  Weight,
  Shirt,
  AlertTriangle
} from 'lucide-react';
import { useStore } from '../store/GlobalContext';
import { Sale, SaleType, SaleStatus, StaffRole, CommissionType, DispatchType, StockItem } from '../types';
import RutClientLookupModal from '../components/RutClientLookupModal';
import ProductFichaModal from '../components/ProductFichaModal';
import { getSeasonBadgeStyle, getQualityBadgeStyle } from '../utils/productCharacteristics';
import { cleanRut, formatRut, exactMatchRut, validateRut, getUnifiedClients, UnifiedClient } from '../utils/rutUtils';
import { isLautaroOrFardolandia } from '../utils/partnerUtils';
import { getPendingSalesForClient } from '../utils/clientPendingSales';
import { findStockItemByCode, resolveCommissionForSaleEntry } from '../utils/commissionUtils';

export default function RegistrarVenta() {
  const { stock, staff, customers, sales, addSale, playSound, currentUser } = useStore();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'QUICK' | 'NORMAL' | 'NOTA_VENTA'>('QUICK');
  const [esMayorista, setEsMayorista] = useState(false);
  const [success, setSuccess] = useState(false);
  const [lastRegisteredNumber, setLastRegisteredNumber] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [clientSearch, setClientSearch] = useState('');
  const [isRutLookupOpen, setIsRutLookupOpen] = useState(false);
  const [foundClientFeedback, setFoundClientFeedback] = useState<string | null>(null);
  const [detectedClientConflict, setDetectedClientConflict] = useState<UnifiedClient | null>(null);
  const [items, setItems] = useState<{codigoFardo: string, cantidad: number, valorUnitario: number, esManual?: boolean, tipoComision?: CommissionType, esMayorista?: boolean, precioStockReferencia?: number, esPromoPorPrecio?: boolean}[]>([]);
  const [newItem, setNewItem] = useState({codigoFardo: '', cantidad: 1, valorUnitario: 0, esManual: false, tipoComision: CommissionType.FARDO_NORMAL});
  const [viewingFichaItem, setViewingFichaItem] = useState<StockItem | null>(null);

  const unifiedClients = useMemo(() => {
    return getUnifiedClients(customers, sales);
  }, [customers, sales]);

  const toggleMayorista = (active: boolean) => {
    setEsMayorista(active);
    playSound('click');
    if (active) {
      setNewItem(prev => {
        const res = resolveCommissionForSaleEntry({
          codigo: prev.codigoFardo,
          valorUnitario: prev.valorUnitario,
          esMayorista: true,
          stock,
          checkStockPromoFlag: true
        });
        return { ...prev, tipoComision: res.tipoComision };
      });
      setItems(prev => prev.map(it => {
        const res = resolveCommissionForSaleEntry({
          codigo: it.codigoFardo,
          valorUnitario: it.valorUnitario,
          esMayorista: true,
          stock,
          checkStockPromoFlag: true
        });
        return {
          ...it,
          tipoComision: res.tipoComision,
          esMayorista: res.tipoComision === CommissionType.MAYORISTA,
          esPromoPorPrecio: res.isAutoPromoByPrice
        };
      }));
      setFormData(prev => {
        const res = resolveCommissionForSaleEntry({
          codigo: prev.codigoFardo,
          variante: prev.variante,
          valorUnitario: prev.valorUnitario,
          esMayorista: true,
          stock,
          checkStockPromoFlag: true
        });
        return { ...prev, tipoComision: res.tipoComision };
      });
    } else {
      const getStandardCommission = (codigo?: string, valorUnitario?: number, variante?: string) => {
        return resolveCommissionForSaleEntry({
          codigo,
          variante,
          valorUnitario,
          esMayorista: false,
          stock,
          checkStockPromoFlag: true
        });
      };
      setNewItem(prev => ({
        ...prev,
        tipoComision: getStandardCommission(prev.codigoFardo, prev.valorUnitario).tipoComision
      }));
      setItems(prev => prev.map(it => {
        const resolved = getStandardCommission(it.codigoFardo, it.valorUnitario);
        return {
          ...it,
          esMayorista: false,
          tipoComision: it.tipoComision === CommissionType.MAYORISTA
            ? resolved.tipoComision
            : it.tipoComision,
          esPromoPorPrecio: it.tipoComision === CommissionType.MAYORISTA
            ? resolved.isAutoPromoByPrice
            : it.esPromoPorPrecio
        };
      }));
      setFormData(prev => ({
        ...prev,
        tipoComision: getStandardCommission(prev.codigoFardo, prev.valorUnitario, prev.variante).tipoComision
      }));
    }
  };
  
  const vendedores = useMemo(() => {
    return staff.filter(m => m.rol === StaffRole.VENDEDOR || isLautaroOrFardolandia(m));
  }, [staff]);

  const quickNameRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState<{
    cliente: string;
    vendedor: string;
    telefono: string;
    rut: string;
    codigoFardo: string;
    esManual: boolean;
    variante: string;
    valorUnitario: number;
    cantidad: number;
    direccion: string;
    estadoPago: string;
    tipoComision: CommissionType;
    juntaCompra: string;
    observaciones: string;
    tipoDespacho?: DispatchType;
    agencia?: string;
  }>({
    cliente: '',
    vendedor: '',
    telefono: '',
    rut: '',
    codigoFardo: '',
    esManual: true,
    variante: '', // Se completará después en ventas rápidas
    valorUnitario: 0,
    cantidad: 1,
    direccion: '',
    estadoPago: 'Pendiente',
    tipoComision: CommissionType.FARDO_NORMAL,
    juntaCompra: 'DESPACHO INMEDIATO',
    observaciones: '',
    tipoDespacho: undefined,
    agencia: ''
  });

  const handleClientChange = (name: string) => {
    const uppercaseVal = name.toUpperCase();
    setFormData(prev => ({ ...prev, cliente: uppercaseVal }));
    if (detectedClientConflict) setDetectedClientConflict(null);

    const trimmed = uppercaseVal.trim();
    if (!trimmed) {
      if (foundClientFeedback) setFoundClientFeedback(null);
      return;
    }

    // Check if the user selected or typed an EXACT full name of an existing client
    const exactMatches = unifiedClients.filter(c => c.nombre.trim().toUpperCase() === trimmed);
    if (exactMatches.length === 1) {
      const match = exactMatches[0];
      // Only auto-fill if RUT is not already populated or matches
      if (!formData.rut || exactMatchRut(match.rut, formData.rut)) {
        setFormData(prev => ({
          ...prev,
          cliente: match.nombre.toUpperCase(),
          telefono: prev.telefono || match.telefono || '',
          rut: prev.rut || (match.rut ? formatRut(match.rut) : ''),
          direccion: prev.direccion || match.direccion || ''
        }));
        if (match.rut) {
          setFoundClientFeedback(`✓ Cliente registrado: ${match.nombre} (RUT: ${formatRut(match.rut)})`);
          playSound('pop');
        }
      }
    }
  };

  const handleRutChange = (val: string) => {
    // Only update the field while typing - NEVER aggressively overwrite form while typing!
    setFormData(prev => ({ ...prev, rut: val.toUpperCase() }));
    if (detectedClientConflict) setDetectedClientConflict(null);
    if (foundClientFeedback) setFoundClientFeedback(null);
  };

  const verifyAndApplyRut = (rawRut: string) => {
    const clean = cleanRut(rawRut);
    if (!clean || clean.length < 7) {
      if (rawRut.trim()) {
        setFormData(prev => ({ ...prev, rut: formatRut(rawRut) }));
      }
      return;
    }

    const formatted = formatRut(rawRut);
    setFormData(prev => ({ ...prev, rut: formatted }));

    // Search for an EXACT RUT match only (never partial / substring)
    const found = unifiedClients.find(c => exactMatchRut(c.rut, clean));

    if (found) {
      const currentName = formData.cliente.trim().toUpperCase();
      const foundName = found.nombre.trim().toUpperCase();

      // If no client name has been typed yet, or if it matches the registered name:
      if (!currentName || currentName === foundName) {
        setFormData(prev => ({
          ...prev,
          cliente: found.nombre.toUpperCase(),
          telefono: found.telefono || prev.telefono,
          direccion: found.direccion || prev.direccion,
          rut: formatRut(found.rut || formatted)
        }));
        setDetectedClientConflict(null);
        setFoundClientFeedback(`✓ Cliente cargado por RUT: ${found.nombre}`);
        playSound('pop');
      } else {
        // CONFLICT: The salesperson typed a different name, but the RUT belongs to someone else
        // Do NOT silently overwrite - show conflict notice
        setDetectedClientConflict(found);
        playSound('click');
      }
    } else {
      setDetectedClientConflict(null);
      if (validateRut(clean)) {
        setFoundClientFeedback(`✓ RUT verificado (nuevo cliente)`);
      }
    }
  };

  const handleRutBlur = () => {
    if (formData.rut) {
      verifyAndApplyRut(formData.rut);
    }
  };

  const handleSelectClientFromLookup = (selected: { nombre: string; rut: string; telefono: string; direccion: string }) => {
    setFormData(prev => ({
      ...prev,
      cliente: selected.nombre.toUpperCase(),
      rut: selected.rut,
      telefono: selected.telefono || prev.telefono,
      direccion: selected.direccion || prev.direccion
    }));
    setDetectedClientConflict(null);
    setFoundClientFeedback(`✓ Cliente cargado desde buscador: ${selected.nombre} (${selected.rut})`);
  };

  const handleItemCodeChange = (code: string, isNotaVenta: boolean) => {
    const uppercaseCode = code.toUpperCase();
    const foundItem = findStockItemByCode(stock, uppercaseCode);
    const price = foundItem ? foundItem.precioSugerido : 0;
    const esManual = !foundItem;
    const isPacaGrande = Boolean(foundItem && (foundItem.categoria === 'PACA GRANDE' || foundItem.unidad === 'PACA GRANDE'));

    const resolved = resolveCommissionForSaleEntry({
      codigo: uppercaseCode,
      valorUnitario: price,
      esMayorista: isNotaVenta || mode === 'NORMAL' ? esMayorista : false,
      variante: isPacaGrande ? 'PACA GRANDE' : (isNotaVenta ? undefined : formData.variante),
      stock,
      checkStockPromoFlag: true
    });
    
    if (isNotaVenta) {
      setNewItem(prev => ({...prev, codigoFardo: uppercaseCode, valorUnitario: price, tipoComision: resolved.tipoComision, esManual}));
    } else {
      setFormData(prev => ({
          ...prev, 
          codigoFardo: uppercaseCode, 
          valorUnitario: price,
          tipoComision: resolved.tipoComision,
          variante: isPacaGrande ? 'PACA GRANDE' : prev.variante,
          esManual
      }));
    }
  };

  const handleUnitPriceChange = (rawValue: string, isNotaVenta: boolean) => {
    const numericPrice = rawValue === '' ? 0 : Number(rawValue);
    if (isNotaVenta) {
      setNewItem(prev => {
        const resolved = resolveCommissionForSaleEntry({
          codigo: prev.codigoFardo,
          valorUnitario: numericPrice,
          esMayorista,
          stock,
          checkStockPromoFlag: true
        });
        return {
          ...prev,
          valorUnitario: numericPrice,
          tipoComision: resolved.tipoComision
        };
      });
    } else {
      setFormData(prev => {
        const resolved = resolveCommissionForSaleEntry({
          codigo: prev.codigoFardo,
          variante: prev.variante,
          valorUnitario: numericPrice,
          esMayorista: mode === 'NORMAL' ? esMayorista : false,
          stock,
          checkStockPromoFlag: true
        });
        return {
          ...prev,
          valorUnitario: numericPrice,
          tipoComision: resolved.tipoComision
        };
      });
    }
  };

  const calculatedTotal = mode === 'NOTA_VENTA' 
    ? items.reduce((acc, item) => acc + item.valorUnitario * item.cantidad, 0)
    : (formData.valorUnitario * (formData.cantidad || 1));

  useEffect(() => {
    if (mode === 'QUICK') quickNameRef.current?.focus();
  }, [mode, success]);

  useEffect(() => {
    if (currentUser?.nombre && !formData.vendedor) {
      setFormData(prev => ({ ...prev, vendedor: currentUser.nombre }));
    }
  }, [currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    const isQuick = mode === 'QUICK';
    const isNotaVenta = mode === 'NOTA_VENTA';
    
    if (isNotaVenta) {
      if (items.length === 0) {
        alert("⚠️ Por favor agrega al menos un producto a la lista antes de registrar la nota de venta.");
        return;
      }
      for (const item of items) {
        const foundStockItem = stock.find(s => s.codigo === item.codigoFardo.trim().toUpperCase());
        if (foundStockItem) {
          if (foundStockItem.stockActual <= 0) {
            alert(`⚠️ Error: El fardo ${foundStockItem.codigo} está agotado (Stock actual: ${foundStockItem.stockActual}). No se puede registrar la venta.`);
            return;
          }
          if (foundStockItem.stockActual < item.cantidad) {
            alert(`⚠️ Error: El fardo ${foundStockItem.codigo} no tiene stock suficiente (Stock actual: ${foundStockItem.stockActual}, Solicitado: ${item.cantidad}). No se puede registrar la venta.`);
            return;
          }
        }
      }
    } else {
      const selectedStockItem = formData.codigoFardo ? stock.find(s => s.codigo === formData.codigoFardo.trim().toUpperCase()) : null;
      if (selectedStockItem) {
        if (selectedStockItem.stockActual <= 0) {
          alert(`⚠️ Error: El fardo ${selectedStockItem.codigo} está agotado (Stock actual: ${selectedStockItem.stockActual}). No se puede registrar la venta.`);
          return;
        }
        if (selectedStockItem.stockActual < (formData.cantidad || 1)) {
          alert(`⚠️ Error: El fardo ${selectedStockItem.codigo} no tiene stock suficiente (Stock actual: ${selectedStockItem.stockActual}, Solicitado: ${formData.cantidad || 1}). No se puede registrar la venta.`);
          return;
        }
      }
    }
    
    // Determine dispatch fields cleanly
    let finalTipoDespacho = formData.tipoDespacho;
    let finalAgencia = formData.agencia;

    if (formData.juntaCompra && (formData.juntaCompra === 'RETIRO BODEGA' || formData.juntaCompra.includes('RETIRO'))) {
      finalTipoDespacho = DispatchType.RETIRO;
      finalAgencia = 'RETIRO BODEGA';
    } else if (!isQuick && !finalTipoDespacho) {
      finalTipoDespacho = DispatchType.AGENCIA;
    }

    const isPartnerSale = isLautaroOrFardolandia(formData.vendedor);

    const singleItemResolved = resolveCommissionForSaleEntry({
      codigo: formData.codigoFardo,
      requested: formData.tipoComision,
      variante: formData.variante,
      esMayorista: !isQuick && esMayorista,
      valorUnitario: formData.valorUnitario,
      cantidad: formData.cantidad || 1,
      stock,
      checkStockPromoFlag: true
    });

    const finalItems = isNotaVenta
      ? items.map(item => {
          const itemResolved = resolveCommissionForSaleEntry({
            codigo: item.codigoFardo,
            requested: item.tipoComision,
            esMayorista,
            valorUnitario: item.valorUnitario,
            cantidad: item.cantidad,
            stock,
            checkStockPromoFlag: true
          });
          return {
            ...item,
            tipoComision: itemResolved.tipoComision,
            esMayorista: itemResolved.tipoComision === CommissionType.MAYORISTA,
            precioStockReferencia: itemResolved.referenceStockPrice,
            esPromoPorPrecio: itemResolved.isAutoPromoByPrice
          };
        })
      : undefined;

    const finalData = {
      ...formData,
      esPartner: isPartnerSale ? true : undefined,
      nombreEmpresa: isPartnerSale ? 'Fardolandia' : undefined,
      tipoVenta: isQuick ? SaleType.LIVE : isNotaVenta ? SaleType.NOTA_VENTA : SaleType.NORMAL,
      esMayorista: !isQuick && esMayorista,
      tipoComision: singleItemResolved.tipoComision,
      precioStockReferencia: !isNotaVenta ? singleItemResolved.referenceStockPrice : undefined,
      esPromoPorPrecio: !isNotaVenta ? singleItemResolved.isAutoPromoByPrice : undefined,
      items: finalItems,
      total: isNotaVenta ? items.reduce((acc, item) => acc + item.valorUnitario * item.cantidad, 0) : formData.valorUnitario * (formData.cantidad || 1),
      status: SaleStatus.PENDIENTE,
      datosCompletos: !isQuick,
      variante: isQuick ? '' : formData.variante, 
      tipoDespacho: finalTipoDespacho,
      agencia: finalAgencia,
      juntaCompra: formData.juntaCompra || 'DESPACHO INMEDIATO',
      observaciones: formData.observaciones || ''
    };

    console.log("Final data to be saved:", finalData);
    console.log("Items to be saved:", items);

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      const createdSale = await addSale(finalData);
      setLastRegisteredNumber(createdSale?.numeroVenta ?? null);
      setSuccess(true);
      playSound('success');
      
      setFormData({
        cliente: '', 
        vendedor: formData.vendedor, 
        telefono: '', 
        rut: '',
        codigoFardo: '', 
        esManual: true, 
        variante: isQuick ? '' : 'FARDO', 
        valorUnitario: 0, 
        cantidad: 1, 
        direccion: '', 
        estadoPago: 'Pendiente', 
        tipoComision: CommissionType.FARDO_NORMAL,
        juntaCompra: 'DESPACHO INMEDIATO', 
        observaciones: '', 
        tipoDespacho: undefined,
        agencia: ''
      });
      setItems([]);
      setEsMayorista(false);
      setNewItem({codigoFardo: '', cantidad: 1, valorUnitario: 0, esManual: false, tipoComision: CommissionType.FARDO_NORMAL});
      
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error("No se pudo completar el registro de la venta:", err);
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const selectedStockItem = formData.codigoFardo ? findStockItemByCode(stock, formData.codigoFardo) : null;
  const selectedNewItemStock = newItem.codigoFardo ? findStockItemByCode(stock, newItem.codigoFardo) : null;
  const activeFardoItem = (mode === 'NOTA_VENTA' ? selectedNewItemStock : selectedStockItem) || null;
  const singlePriceCommissionPreview = useMemo(
    () =>
      resolveCommissionForSaleEntry({
        codigo: formData.codigoFardo,
        requested: formData.tipoComision,
        variante: formData.variante,
        esMayorista: mode === 'NORMAL' ? esMayorista : false,
        valorUnitario: formData.valorUnitario,
        cantidad: formData.cantidad || 1,
        stock,
        checkStockPromoFlag: true
      }),
    [formData.codigoFardo, formData.tipoComision, formData.variante, formData.valorUnitario, formData.cantidad, mode, esMayorista, stock]
  );
  const notaItemCommissionPreview = useMemo(
    () =>
      resolveCommissionForSaleEntry({
        codigo: newItem.codigoFardo,
        requested: newItem.tipoComision,
        esMayorista,
        valorUnitario: newItem.valorUnitario,
        cantidad: newItem.cantidad || 1,
        stock,
        checkStockPromoFlag: true
      }),
    [newItem.codigoFardo, newItem.tipoComision, newItem.valorUnitario, newItem.cantidad, esMayorista, stock]
  );
  const isJuntaSelected = formData.juntaCompra === 'JUNTA COMPRA';

  // Check if this client already has pending undispatched sales in the system
  const clientPendingInSales = useMemo(() => {
    if (!formData.cliente.trim() && !formData.rut.trim() && !formData.telefono.trim()) {
      return null;
    }
    const dummySale: Partial<Sale> = {
      id: 'new_temp_sale',
      cliente: formData.cliente,
      rut: formData.rut,
      telefono: formData.telefono,
      vendedor: formData.vendedor || currentUser?.nombre || ''
    };
    const res = getPendingSalesForClient(dummySale as Sale, sales);
    return res.hasPendingPurchases ? res : null;
  }, [formData.cliente, formData.rut, formData.telefono, formData.vendedor, currentUser?.nombre, sales]);

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
        <div>
          <h2 className="text-4xl font-black text-slate-900 tracking-tight uppercase">Terminal de Ventas</h2>
          <p className="text-slate-500 font-medium italic">Selecciona el flujo operativo Cuaderno MDF</p>
        </div>
        <div className="flex bg-slate-200 p-1.5 rounded-[24px] shadow-inner w-full sm:w-auto">
          <button 
            onClick={() => { setMode('QUICK'); playSound('click'); }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-3 px-8 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest transition-all ${mode === 'QUICK' ? 'bg-emerald-500 text-white shadow-xl' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <Zap size={20} /> Modo Live
          </button>
          <button 
            onClick={() => { setMode('NORMAL'); playSound('click'); }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-3 px-8 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest transition-all ${mode === 'NORMAL' ? 'bg-blue-600 text-white shadow-xl' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <ClipboardList size={20} /> Venta Normal
          </button>
          <button 
            onClick={() => { setMode('NOTA_VENTA'); playSound('click'); }}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-3 px-8 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest transition-all ${mode === 'NOTA_VENTA' ? 'bg-amber-600 text-white shadow-xl' : 'text-slate-500 hover:text-slate-900'}`}
          >
            <FileText size={20} /> Nota de Venta
          </button>
        </div>
      </div>

      {success && (
        <div className="bg-emerald-500 text-white px-8 py-6 rounded-[32px] flex items-center gap-4 animate-bounce shadow-2xl shadow-emerald-500/30">
          <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center"><CheckCircle2 size={32} /></div>
          <div>
            <p className="font-black text-xl uppercase italic">
              ¡Operación Exitosa!{lastRegisteredNumber ? ` Venta #${lastRegisteredNumber}` : ''}
            </p>
            <p className="text-emerald-100 text-sm font-bold">
              {lastRegisteredNumber
                ? `Folio único #${lastRegisteredNumber} asignado y guardado en el sistema central.`
                : 'Venta registrada en el sistema central.'}
            </p>
          </div>
        </div>
      )}

      <div className={`bg-white rounded-[48px] border-2 transition-all shadow-[0_40px_80px_-20px_rgba(0,0,0,0.1)] overflow-hidden ${mode === 'QUICK' ? 'border-emerald-100' : mode === 'NOTA_VENTA' ? 'border-amber-100' : 'border-blue-100'}`}>
        <div className={`p-8 border-b flex items-center justify-between ${mode === 'QUICK' ? 'bg-emerald-50/30 border-emerald-100' : mode === 'NOTA_VENTA' ? 'bg-amber-50/30 border-amber-100' : 'bg-blue-50/30 border-blue-100'}`}>
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg ${mode === 'QUICK' ? 'bg-emerald-500' : mode === 'NOTA_VENTA' ? 'bg-amber-600' : 'bg-blue-600'}`}>
              {mode === 'QUICK' ? <Zap size={24} /> : mode === 'NOTA_VENTA' ? <FileText size={24} /> : <ClipboardList size={24} />}
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900 uppercase">{mode === 'QUICK' ? 'Captura Rápida TikTok' : mode === 'NOTA_VENTA' ? 'Nota de Venta Múltiple' : 'Venta con Detalle Completo'}</h3>
              <p className="text-slate-500 text-xs font-medium italic">{mode === 'QUICK' ? 'Campos optimizados para fluidez del Live' : 'Información completa para logística y facturación'}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-8 sm:p-10 space-y-8">
          {/* Conflicto detectado si el RUT pertenece a otro cliente */}
          {detectedClientConflict && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4.5 bg-amber-50 border-2 border-amber-300 rounded-3xl text-amber-950 shadow-sm animate-in fade-in">
              <div className="flex items-start sm:items-center gap-3">
                <AlertCircle size={22} className="text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                <div className="text-xs">
                  <p className="font-black text-amber-950 uppercase tracking-wide">
                    Atención: Coincidencia de RUT con cliente registrado
                  </p>
                  <p className="mt-0.5 text-amber-800 font-medium">
                    El RUT <strong>{formatRut(formData.rut)}</strong> está registrado en el sistema como <strong>{detectedClientConflict.nombre}</strong> (actualmente escribiste: <span className="font-black underline">{formData.cliente}</span>).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setFormData(prev => ({
                      ...prev,
                      cliente: detectedClientConflict.nombre.toUpperCase(),
                      telefono: detectedClientConflict.telefono || prev.telefono,
                      direccion: detectedClientConflict.direccion || prev.direccion,
                      rut: formatRut(detectedClientConflict.rut || prev.rut)
                    }));
                    setFoundClientFeedback(`✓ Se cargaron los datos de ${detectedClientConflict.nombre}`);
                    setDetectedClientConflict(null);
                    playSound('pop');
                  }}
                  className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black transition-colors shadow-sm"
                >
                  Cargar datos de {detectedClientConflict.nombre.split(' ')[0]}
                </button>
                <button
                  type="button"
                  onClick={() => setDetectedClientConflict(null)}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-colors"
                >
                  Conservar "{formData.cliente}"
                </button>
              </div>
            </div>
          )}

          {foundClientFeedback && (
            <div className="flex items-center justify-between px-5 py-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-bold animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                <span>{foundClientFeedback}</span>
              </div>
              <button 
                type="button" 
                onClick={() => setFoundClientFeedback(null)} 
                className="text-emerald-600 hover:text-emerald-800 ml-2 font-black"
              >
                ✕
              </button>
            </div>
          )}

          {/* Cliente, WhatsApp, Vendedor */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            <div className="md:col-span-1">
              <div className="flex items-center justify-between mb-3 ml-2">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  <User size={14} className="text-blue-500" /> Cliente
                </label>
                <button
                  type="button"
                  onClick={() => setIsRutLookupOpen(true)}
                  className="text-[10px] font-black text-blue-600 hover:text-blue-800 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 transition-colors"
                  title="Buscar cliente por RUT"
                >
                  <CreditCard size={12} />
                  <span>Buscar por RUT</span>
                </button>
              </div>
              <input 
                ref={quickNameRef} 
                required 
                list="customers-suggestions" 
                type="text" 
                className="w-full px-7 py-5 bg-slate-50 border-2 border-slate-100 rounded-[24px] text-xl font-black focus:border-blue-500 outline-none transition-all uppercase" 
                placeholder="NOMBRE COMPLETO DEL CLIENTE" 
                value={formData.cliente} 
                onChange={(e) => handleClientChange(e.target.value)}
              />
              <datalist id="customers-suggestions">
                {unifiedClients.slice(0, 50).map(c => (
                  <option key={c.id} value={c.nombre} label={c.rut ? `RUT: ${formatRut(c.rut)}` : undefined} />
                ))}
              </datalist>
            </div>
            
            <div className="md:col-span-1">
              <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-2">
                <Phone size={14} className="text-emerald-500" /> WhatsApp / Teléfono
              </label>
              <input required type="tel" className="w-full px-7 py-5 bg-slate-50 border-2 border-slate-100 rounded-[24px] text-xl font-black focus:border-emerald-500 outline-none transition-all" placeholder="+569..." value={formData.telefono} onChange={(e) => setFormData({...formData, telefono: e.target.value})}/>
            </div>

            <div className="md:col-span-1">
              <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-2">Vendedora Asignada</label>
              <select required className="w-full px-7 py-5 bg-slate-50 border-2 border-slate-100 rounded-[24px] text-lg font-black focus:border-slate-900 outline-none transition-all appearance-none" value={formData.vendedor} onChange={(e) => setFormData({...formData, vendedor: e.target.value})}>
                <option value="">ELEGIR VENDEDORA...</option>
                {vendedores.map(v => ( <option key={v.id} value={v.nombre}>{v.nombre}{isLautaroOrFardolandia(v) ? ' (FARDOLANDIA)' : ''}</option> ))}
              </select>
            </div>
          </div>
          
          {/* RUT y Dirección */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
            <div className="md:col-span-1">
              <div className="flex items-center justify-between mb-3 ml-2">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  <CreditCard size={14} className="text-blue-500" /> RUT Cliente {mode === 'QUICK' ? '(Opcional en Live)' : ''}
                </label>
                <button
                  type="button"
                  onClick={() => setIsRutLookupOpen(true)}
                  className="text-[10px] font-black text-blue-600 hover:text-blue-800 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 transition-colors"
                  title="Abrir buscador por RUT"
                >
                  <Search size={11} />
                  <span>Buscador RUT</span>
                </button>
              </div>
              <div className="relative">
                <input 
                  required={mode !== 'QUICK'} 
                  type="text" 
                  className="w-full px-7 py-5 pr-28 bg-slate-50 border-2 border-slate-100 rounded-[24px] font-black text-lg focus:border-blue-500 outline-none transition-all uppercase" 
                  placeholder="12.345.678-9 (o sin puntos)" 
                  value={formData.rut} 
                  onChange={(e) => handleRutChange(e.target.value)}
                  onBlur={handleRutBlur}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleRutBlur();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (formData.rut.trim()) {
                      verifyAndApplyRut(formData.rut);
                    } else {
                      setIsRutLookupOpen(true);
                    }
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors"
                  title="Verificar RUT o buscar cliente"
                >
                  <Search size={12} />
                  <span>Verificar</span>
                </button>
              </div>
            </div>
            <div className="md:col-span-1">
              <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-2"><MapPin size={14} className="text-blue-500" /> Dirección Despacho {mode === 'QUICK' ? '(Opcional en Live)' : ''}</label>
              <textarea required={mode !== 'QUICK'} className="w-full px-7 py-4 bg-slate-50 border-2 border-slate-100 rounded-[24px] font-black text-lg uppercase resize-none h-24" placeholder="CALLE, NÚMERO, COMUNA, CIUDAD" value={formData.direccion} onChange={(e) => setFormData({...formData, direccion: e.target.value.toUpperCase()})}/>
            </div>
          </div>

          {/* Banner de Alerta: Clienta con compras pendientes de despacho (WhatsApp multicompra) */}
          {clientPendingInSales && (
            <div className="p-5 rounded-[28px] bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-amber-500/5 border-2 border-amber-300 shadow-sm space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm animate-pulse">
                  <AlertTriangle size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-xs font-black uppercase text-amber-950 tracking-tight">
                      ¡Aviso WhatsApp: Esta clienta ya tiene {clientPendingInSales.totalPendingCount} compra(s) pendiente(s) de despacho!
                    </h4>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-200 text-amber-900">
                      Coincidencia Cliente
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-900/90 font-medium mt-0.5">
                    Tiene <strong>{clientPendingInSales.totalPendingBultos} fardos/bultos</strong> en espera de despacho en bodega.
                    {clientPendingInSales.hasDifferentVendedora && (
                      <span className="block mt-0.5 font-bold text-amber-950">
                        ⚠️ Estas compras fueron ingresadas por distintas vendedoras ({clientPendingInSales.distinctVendedoras.join(', ')}).
                      </span>
                    )}
                  </p>
                  
                  {/* List of other sales */}
                  <div className="mt-2.5 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {clientPendingInSales.relatedSales.map(({ sale: s, bultos, esMismaVendedora, matchReason }) => (
                      <div key={s.id} className="p-2.5 bg-white/95 rounded-xl border border-amber-200 text-xs flex items-center justify-between shadow-2xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-slate-900">Venta #{s.numeroVenta}</span>
                            <span className="text-slate-500 font-bold">({bultos} {bultos === 1 ? 'fardo' : 'fardos'})</span>
                            <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${esMismaVendedora ? 'bg-slate-100 text-slate-700' : 'bg-rose-100 text-rose-800'}`}>
                              Vendedora: {s.vendedor || 'General'}
                            </span>
                            <span className="font-mono text-[9px] text-slate-400 font-bold bg-slate-50 px-1 py-0.5 rounded">
                              {matchReason}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-mono font-black text-slate-800">${(s.total || 0).toLocaleString('es-CL')}</span>
                          <span className="text-[10px] text-slate-400 font-medium ml-2">{s.fecha}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({ ...prev, juntaCompra: 'JUNTA COMPRA' }));
                        playSound('success');
                      }}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase shadow-xs transition-colors flex items-center gap-1.5 active:scale-95"
                    >
                      <Boxes size={14} /> Activar JUNTA COMPRA para Consolidar
                    </button>
                    <span className="text-[10px] text-amber-800/80 font-semibold italic">
                      Recomendado: así bodega agrupa todos sus fardos y no despacha por partes.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Selector de Modalidad: JUNTA COMPRA / DESPACHO INMEDIATO / RETIRO */}
          <div className={`p-6 sm:p-7 rounded-[32px] border-2 transition-all ${isJuntaSelected ? 'bg-indigo-50/70 border-indigo-200 shadow-md' : 'bg-slate-50 border-slate-100'}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Boxes size={20} className={isJuntaSelected ? 'text-indigo-600' : 'text-slate-600'} />
                <div>
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider">Modalidad de Despacho & Junta Compra</span>
                  <p className="text-[11px] text-slate-500 font-medium">¿La clienta despacha ahora o acumula sus compras de la semana?</p>
                </div>
              </div>
              <span className={`self-start sm:self-auto px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                isJuntaSelected
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm animate-pulse'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}>
                {isJuntaSelected ? '📦 Modo Junta Compra Activo' : '🚚 Despacho Inmediato'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Opción 1: Despacho Inmediato */}
              <button
                type="button"
                onClick={() => {
                  setFormData(prev => ({
                    ...prev, 
                    juntaCompra: 'DESPACHO INMEDIATO',
                    tipoDespacho: prev.tipoDespacho === DispatchType.RETIRO ? DispatchType.AGENCIA : prev.tipoDespacho
                  }));
                  playSound('click');
                }}
                className={`p-4 rounded-[22px] font-black text-xs uppercase tracking-wider transition-all flex items-center gap-3 border-2 text-left ${
                  formData.juntaCompra === 'DESPACHO INMEDIATO'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100/80 hover:border-slate-300'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${formData.juntaCompra === 'DESPACHO INMEDIATO' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  <Truck size={20} />
                </div>
                <div>
                  <div className="font-black">Despacho Inmediato</div>
                  <div className={`text-[10px] font-medium normal-case ${formData.juntaCompra === 'DESPACHO INMEDIATO' ? 'text-slate-200' : 'text-slate-500'}`}>
                    Enviar a bodega para salida
                  </div>
                </div>
              </button>

              {/* Opción 2: JUNTA COMPRA */}
              <button
                type="button"
                onClick={() => {
                  setFormData(prev => ({
                    ...prev, 
                    juntaCompra: 'JUNTA COMPRA'
                  }));
                  playSound('click');
                }}
                className={`p-4 rounded-[22px] font-black text-xs uppercase tracking-wider transition-all flex items-center gap-3 border-2 text-left relative overflow-hidden ${
                  isJuntaSelected
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xl shadow-indigo-600/30'
                    : 'bg-white text-indigo-900 border-indigo-200 hover:bg-indigo-50 hover:border-indigo-300'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isJuntaSelected ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'}`}>
                  <Boxes size={20} />
                </div>
                <div>
                  <div className="font-black flex items-center gap-1.5">
                    JUNTA COMPRA
                    <span className="bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded text-[8px] font-black">
                      SEMANAL
                    </span>
                  </div>
                  <div className={`text-[10px] font-medium normal-case ${isJuntaSelected ? 'text-indigo-100' : 'text-slate-500'}`}>
                    Custodiar y acumular en bodega
                  </div>
                </div>
              </button>

              {/* Opción 3: Retiro */}
              <button
                type="button"
                onClick={() => {
                  setFormData(prev => ({
                    ...prev, 
                    juntaCompra: 'RETIRO BODEGA',
                    tipoDespacho: DispatchType.RETIRO,
                    agencia: 'RETIRO BODEGA'
                  }));
                  playSound('click');
                }}
                className={`p-4 rounded-[22px] font-black text-xs uppercase tracking-wider transition-all flex items-center gap-3 border-2 text-left ${
                  formData.juntaCompra.includes('RETIRO')
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100/80 hover:border-slate-300'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${formData.juntaCompra.includes('RETIRO') ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  <Package size={20} />
                </div>
                <div>
                  <div className="font-black">Retiro en Bodega</div>
                  <div className={`text-[10px] font-medium normal-case ${formData.juntaCompra.includes('RETIRO') ? 'text-slate-200' : 'text-slate-500'}`}>
                    Cliente retira en bodega
                  </div>
                </div>
              </button>
            </div>

            {/* Banner explicativo Junta Compra */}
            {isJuntaSelected && (
              <div className="mt-4 p-4 bg-indigo-100/90 border border-indigo-300/80 rounded-2xl flex items-start gap-3 animate-in fade-in duration-300">
                <Sparkles size={20} className="text-indigo-700 shrink-0 mt-0.5" />
                <div className="text-xs text-indigo-950">
                  <p className="font-black uppercase tracking-wide">📦 Opción Junta Compra Seleccionada:</p>
                  <p className="mt-0.5 font-medium leading-relaxed">
                    Esta venta quedará en <strong>Custodia Temporal en Bodega</strong>. Aparecerá en el indicador del <strong>Dashboard</strong> y en la pestaña <strong>Junta Compra</strong> de Despachos para consolidar todos los fardos que la clienta compre en la semana.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Opción Venta Mayorista (Automática a $1.500) */}
          {(mode === 'NOTA_VENTA' || mode === 'NORMAL') && (
            <div className={`p-5 rounded-[32px] border-2 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              esMayorista 
                ? 'bg-purple-50/80 border-purple-300 shadow-md shadow-purple-500/10' 
                : 'bg-slate-50/70 border-slate-200'
            }`}>
              <div className="flex items-center gap-3.5">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
                  esMayorista ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30' : 'bg-slate-200 text-slate-500'
                }`}>
                  <Store size={24} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black uppercase text-slate-800 tracking-tight">Venta Mayorista</span>
                    {esMayorista ? (
                      <span className="px-2.5 py-0.5 bg-purple-600 text-white text-[10px] font-black rounded-full uppercase tracking-wider animate-pulse">
                        Activada • Comisión $1.500 c/u
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-slate-200 text-slate-600 text-[9px] font-black rounded-full uppercase tracking-wider">
                        Estándar
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {esMayorista 
                      ? 'Todos los productos agregados calcularán automáticamente una comisión de $1.500 por unidad/fardo.'
                      : 'Activa esta opción cuando bajes precios por volumen para que la comisión se ajuste automáticamente a $1.500.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleMayorista(!esMayorista)}
                className={`px-5 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shrink-0 ${
                  esMayorista 
                    ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-lg shadow-purple-600/30' 
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-2 border-slate-200'
                }`}
              >
                {esMayorista && <Check size={16} />}
                {esMayorista ? 'Mayorista Activado ($1.500)' : 'Activar Venta Mayorista'}
              </button>
            </div>
          )}

          {/* Productos y Códigos */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
             <div className="relative">
              <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 ml-4"><Package size={18} className="text-blue-500" /> {mode === 'NOTA_VENTA' ? 'Agregar Producto a la Lista' : 'Código de Fardo'}</label>
              
              {mode === 'NOTA_VENTA' ? (
                <div>
                  <div className="flex flex-wrap gap-2">
                      <input list="stock-suggestions" type="text" className="w-[120px] px-4 py-4 bg-slate-50 border-2 border-slate-100 rounded-[20px] font-black outline-none" placeholder="CODIGO" value={newItem.codigoFardo} onChange={(e) => handleItemCodeChange(e.target.value, true)}/>
                      <input type="number" className="w-16 px-2 py-4 bg-slate-50 border-2 border-slate-100 rounded-[20px] font-black outline-none" placeholder="CANT" value={newItem.cantidad} onChange={(e) => setNewItem({...newItem, cantidad: Number(e.target.value)})}/>
                      <input type="number" className={`w-24 px-4 py-4 bg-slate-50 border-2 rounded-[20px] font-black outline-none transition-colors ${notaItemCommissionPreview.isAutoPromoByPrice ? 'border-rose-400 bg-rose-50/60 text-rose-900' : 'border-slate-100'}`} placeholder="VALOR" value={newItem.valorUnitario || ''} onChange={(e) => handleUnitPriceChange(e.target.value, true)}/>
                      <select
                        className={`px-4 py-4 border-2 rounded-[20px] font-black outline-none text-[10px] transition-colors ${notaItemCommissionPreview.isAutoPromoByPrice ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-slate-50 border-slate-100'}`}
                        value={notaItemCommissionPreview.isAutoPromoByPrice ? CommissionType.FARDO_PROMO : newItem.tipoComision}
                        onChange={(e) => {
                          const nextVal = e.target.value as CommissionType;
                          if (notaItemCommissionPreview.isAutoPromoByPrice && nextVal === CommissionType.FARDO_NORMAL) {
                            return;
                          }
                          setNewItem({...newItem, tipoComision: nextVal});
                        }}
                      >
                          <option value={CommissionType.FARDO_NORMAL} disabled={notaItemCommissionPreview.isAutoPromoByPrice}>
                            {notaItemCommissionPreview.isAutoPromoByPrice ? 'FARDO ($3.000) · Bloqueado (< stock)' : 'FARDO ($3.000)'}
                          </option>
                          <option value={CommissionType.FARDO_PROMO}>PROMO ($1.500)</option>
                          <option value={CommissionType.MEDIO_FARDO}>MEDIO ($1.500)</option>
                          <option value={CommissionType.LOTE}>LOTE ($1.000)</option>
                          <option value={CommissionType.PACA_GRANDE}>PACA GRANDE ($8.000)</option>
                          <option value={CommissionType.MAYORISTA}>MAYORISTA ($1.500)</option>
                      </select>
                      <button type="button" onClick={() => { 
                          if(newItem.codigoFardo && newItem.cantidad > 0 && newItem.valorUnitario > 0) {
                              const foundStockItem = findStockItemByCode(stock, newItem.codigoFardo);
                              if (foundStockItem) {
                                  if (foundStockItem.stockActual <= 0) {
                                      alert(`⚠️ Error: El fardo ${foundStockItem.codigo} está agotado (Stock actual: ${foundStockItem.stockActual}). No se puede agregar.`);
                                      return;
                                  }
                                  if (foundStockItem.stockActual < newItem.cantidad) {
                                      alert(`⚠️ Error: El fardo ${foundStockItem.codigo} no tiene stock suficiente (Stock actual: ${foundStockItem.stockActual}, Solicitado: ${newItem.cantidad}). No se puede agregar.`);
                                      return;
                                  }
                              }
                              const resolvedItem = resolveCommissionForSaleEntry({
                                codigo: newItem.codigoFardo,
                                requested: newItem.tipoComision,
                                esMayorista,
                                valorUnitario: newItem.valorUnitario,
                                cantidad: newItem.cantidad,
                                stock,
                                checkStockPromoFlag: true
                              });
                              setItems([
                                ...items,
                                {
                                  ...newItem,
                                  tipoComision: resolvedItem.tipoComision,
                                  esMayorista: resolvedItem.tipoComision === CommissionType.MAYORISTA,
                                  precioStockReferencia: resolvedItem.referenceStockPrice,
                                  esPromoPorPrecio: resolvedItem.isAutoPromoByPrice
                                }
                              ]);
                              setNewItem({codigoFardo: '', cantidad: 1, valorUnitario: 0, esManual: false, tipoComision: esMayorista ? CommissionType.MAYORISTA : CommissionType.FARDO_NORMAL});
                          }
                      }} className="bg-amber-600 text-white rounded-2xl px-4 font-black text-lg hover:bg-amber-700">+</button>
                  </div>
                  {selectedNewItemStock && (
                    <div className="mt-3 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-wider">
                        {selectedNewItemStock.stockActual <= 0 ? (
                          <span className="text-red-500 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg inline-block">
                            ⚠️ ¡Agotado! (Stock: {selectedNewItemStock.stockActual} {selectedNewItemStock.unidad}s)
                          </span>
                        ) : selectedNewItemStock.stockActual < 3 ? (
                          <span className="text-amber-600 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg inline-block">
                            ⚠️ Stock bajo: solo quedan {selectedNewItemStock.stockActual} {selectedNewItemStock.unidad}s
                          </span>
                        ) : (
                          <span className="text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg inline-block">
                            ✅ Stock disponible: {selectedNewItemStock.stockActual} {selectedNewItemStock.unidad}s
                          </span>
                        )}
                        {selectedNewItemStock.precioSugerido > 0 && (
                          <span className="text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1.5 rounded-lg inline-block">
                            Precio lista: ${selectedNewItemStock.precioSugerido.toLocaleString('es-CL')}
                          </span>
                        )}
                      </div>
                      {notaItemCommissionPreview.isAutoPromoByPrice && (
                        <div className="p-3 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-start gap-2.5 text-rose-900 animate-in fade-in duration-200">
                          <Tag size={15} className="text-rose-600 shrink-0 mt-0.5" />
                          <div className="text-[11px] leading-snug">
                            <span className="font-black uppercase">Promoción automática aplicada (Comisión $1.500):</span>{' '}
                            <span className="font-semibold">
                              El precio ingresado (${newItem.valorUnitario.toLocaleString('es-CL')}) es menor al precio en stock (${(notaItemCommissionPreview.referenceStockPrice || 0).toLocaleString('es-CL')}).
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="flex gap-2">
                      <input required list="stock-suggestions" type="text" className="w-full px-8 py-6 bg-slate-50 border-2 border-slate-100 rounded-[28px] text-2xl font-black focus:border-blue-500 outline-none transition-all uppercase" placeholder="F-XXX" value={formData.codigoFardo} onChange={(e) => handleItemCodeChange(e.target.value, false)}/>
                      <input required type="number" className={`w-36 px-4 py-6 border-2 rounded-[28px] text-xl font-black outline-none transition-all ${singlePriceCommissionPreview.isAutoPromoByPrice ? 'bg-rose-50 border-rose-400 text-rose-900' : 'bg-slate-50 border-slate-100'}`} placeholder="VALOR" value={formData.valorUnitario || ''} onChange={(e) => handleUnitPriceChange(e.target.value, false)}/>
                  </div>
                  {selectedStockItem && (
                    <div className="mt-3 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-black uppercase tracking-wider">
                        {selectedStockItem.stockActual <= 0 ? (
                          <span className="text-red-500 bg-red-50 border border-red-100 px-3 py-1.5 rounded-xl inline-block">
                            ⚠️ ¡Producto agotado! Stock: {selectedStockItem.stockActual} {selectedStockItem.unidad}s
                          </span>
                        ) : selectedStockItem.stockActual < 3 ? (
                          <span className="text-amber-600 bg-amber-50 border border-amber-100 px-3 py-1.5 rounded-xl inline-block">
                            ⚠️ Stock bajo: solo quedan {selectedStockItem.stockActual} {selectedStockItem.unidad}s
                          </span>
                        ) : (
                          <span className="text-emerald-600 bg-emerald-50 border border-emerald-100 px-3 py-1.5 rounded-xl inline-block">
                            ✅ Stock disponible: {selectedStockItem.stockActual} {selectedStockItem.unidad}s
                          </span>
                        )}
                        {selectedStockItem.precioSugerido > 0 && (
                          <span className="text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-xl inline-block">
                            Precio lista: ${selectedStockItem.precioSugerido.toLocaleString('es-CL')}
                          </span>
                        )}
                      </div>
                      {singlePriceCommissionPreview.isAutoPromoByPrice && (
                        <div className="p-3.5 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-start gap-2.5 text-rose-900 animate-in fade-in duration-200">
                          <Tag size={16} className="text-rose-600 shrink-0 mt-0.5" />
                          <div className="text-xs leading-snug">
                            <span className="font-black uppercase">Venta marcada automáticamente como Promoción (Comisión $1.500):</span>{' '}
                            <span className="font-semibold">
                              El valor ingresado (${formData.valorUnitario.toLocaleString('es-CL')}) es inferior al precio en stock (${(singlePriceCommissionPreview.referenceStockPrice || 0).toLocaleString('es-CL')}).
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <datalist id="stock-suggestions">
                {stock.filter(s => s.disponible).map(s => ( <option key={s.id} value={s.codigo}>{s.tipo}{s.proveedor ? ` (${s.proveedor})` : ''} [Stock: {s.stockActual}]</option> ))}
              </datalist>
            </div>
            
            {mode === 'NOTA_VENTA' ? (
              <div className="max-h-48 overflow-y-auto bg-slate-50 border-2 border-slate-100 rounded-[28px] p-4">
                {items.length === 0 ? (
                  <p className="text-xs text-slate-400 font-bold p-4 text-center">No hay productos agregados</p>
                ) : (
                  items.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-center text-xs font-bold p-1.5 border-b border-slate-100 last:border-0 hover:bg-white/80 rounded-lg transition-colors">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{item.cantidad} x {stock.find(s => s.codigo === item.codigoFardo)?.tipo || item.codigoFardo}</span>
                            {(item.tipoComision === CommissionType.MAYORISTA || item.esMayorista) && (
                              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[9px] font-black rounded uppercase">Mayorista ($1.500)</span>
                            )}
                            {item.tipoComision === CommissionType.FARDO_PROMO && (
                              <span className="px-1.5 py-0.5 bg-rose-100 text-rose-700 text-[9px] font-black rounded uppercase">
                                {item.esPromoPorPrecio ? 'Promo Auto < Stock ($1.500)' : 'Promo ($1.500)'}
                              </span>
                            )}
                            {item.tipoComision === CommissionType.PACA_GRANDE && (
                              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 text-[9px] font-black rounded uppercase">Paca Grande ($8.000)</span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <span>${(item.valorUnitario * item.cantidad).toLocaleString()}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setItems(items.filter((_, i) => i !== idx));
                                playSound('click');
                              }}
                              className="text-slate-400 hover:text-red-500 p-1 transition-colors"
                              title="Eliminar producto"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                      </div>
                  ))
                )}
                <div className="border-t mt-2 pt-2 text-right font-black text-sm">
                    Total: ${calculatedTotal.toLocaleString()}
                </div>
              </div>
            ) : (
              <div className="flex flex-col justify-end">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 ml-2">
                  <MessageSquare size={14} className="text-indigo-500" /> Observaciones / Notas Vendedora (Opcional)
                </label>
                <input 
                  type="text" 
                  className="w-full px-7 py-5 bg-slate-50 border-2 border-slate-100 rounded-[24px] font-bold text-sm outline-none focus:border-indigo-500 transition-all" 
                  placeholder="Ej: Clienta junta fardos hasta el sábado, etc." 
                  value={formData.observaciones} 
                  onChange={(e) => setFormData({...formData, observaciones: e.target.value})}
                />
              </div>
            )}
          </div>

          {/* Ficha Técnica y Guía de Venta para evitar errores post-venta */}
          {activeFardoItem && (
            <div className="p-6 bg-gradient-to-br from-indigo-50/90 via-sky-50/60 to-purple-50/50 border-2 border-indigo-200/80 rounded-[32px] shadow-sm animate-in fade-in duration-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-indigo-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0">
                    <BookOpen size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black uppercase tracking-wider text-indigo-950">
                        Guía de Venta • Ficha del Fardo
                      </span>
                      <span className="text-[10px] bg-indigo-100 text-indigo-700 font-black px-2 py-0.5 rounded-full">
                        {activeFardoItem.codigo}
                      </span>
                      {activeFardoItem.proveedor && (
                        <span className="text-[10px] bg-slate-200 text-slate-700 font-bold px-2 py-0.5 rounded-full">
                          {activeFardoItem.proveedor}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-black text-slate-900 mt-0.5">
                      {activeFardoItem.tipo}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingFichaItem(activeFardoItem)}
                  className="self-start sm:self-auto px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-md shadow-indigo-600/20 active:scale-95 shrink-0"
                >
                  <Sparkles size={14} />
                  <span>Ver Ficha Completa & WhatsApp</span>
                </button>
              </div>

              {/* Especificaciones clave para la vendedora */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3.5">
                {/* Temporada */}
                <div className="p-3 bg-white/95 border border-slate-200/80 rounded-2xl flex flex-col justify-center">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Temporada</span>
                  <span className={`text-xs font-black mt-1 px-2.5 py-0.5 rounded-lg inline-block w-fit ${getSeasonBadgeStyle(activeFardoItem.temporada)}`}>
                    {activeFardoItem.temporada || 'Sin especificar'}
                  </span>
                </div>

                {/* Tallas / Edades */}
                <div className="p-3 bg-white/95 border border-slate-200/80 rounded-2xl flex flex-col justify-center">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Tallas / Edades</span>
                  <span className="text-xs font-black text-slate-800 mt-1 truncate" title={activeFardoItem.tallas || 'Sin especificar'}>
                    {activeFardoItem.tallas || 'Sin especificar'}
                  </span>
                </div>

                {/* Peso / Piezas */}
                <div className="p-3 bg-white/95 border border-slate-200/80 rounded-2xl flex flex-col justify-center">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Peso & Unidades</span>
                  <span className="text-xs font-black text-slate-800 mt-1">
                    {(activeFardoItem.pesoKg || activeFardoItem.peso) ? `${activeFardoItem.pesoKg || activeFardoItem.peso} kg • ` : ''}{activeFardoItem.piezasAprox ? `~${activeFardoItem.piezasAprox} pzas` : (activeFardoItem.unidad || 'FARDO')}
                  </span>
                </div>

                {/* Género / Segmento & Calidad */}
                <div className="p-3 bg-white/95 border border-slate-200/80 rounded-2xl flex flex-col justify-center">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Género & Calidad</span>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    <span className="text-xs font-black text-slate-800">
                      {activeFardoItem.generoSegmento || activeFardoItem.estilo || 'Sin especificar'}
                    </span>
                    {activeFardoItem.calidad && (
                      <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${getQualityBadgeStyle(activeFardoItem.calidad)}`}>
                        {activeFardoItem.calidad}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* ¿Qué trae realmente este fardo? */}
              {(activeFardoItem.descripcion || activeFardoItem.detallesPrendas) && (
                <div className="mt-3 p-3.5 bg-white/95 border border-indigo-100 rounded-2xl">
                  <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700 flex items-center gap-1.5 mb-1">
                    <Package size={13} />
                    <span>¿Qué trae realmente este fardo? (Explicar a la clienta):</span>
                  </div>
                  <p className="text-xs font-bold text-slate-700 leading-relaxed">
                    {activeFardoItem.detallesPrendas || activeFardoItem.descripcion}
                  </p>
                </div>
              )}

              {/* Advertencia / Consejo Vendedora */}
              {activeFardoItem.consejoVenta && (
                <div className="mt-2.5 p-3.5 bg-amber-500/10 border border-amber-300 rounded-2xl flex items-start gap-2.5">
                  <AlertCircle size={17} className="text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-black text-amber-950 uppercase tracking-wide">
                      ⚠️ Ojo Vendedora (Evita reclamos en post-venta):
                    </span>
                    <p className="font-bold text-amber-800 mt-0.5 leading-relaxed">
                      {activeFardoItem.consejoVenta}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Opciones de Despacho Detalladas para NOTA DE VENTA */}
          {mode === 'NOTA_VENTA' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-8 sm:p-10 bg-amber-50/30 rounded-[40px] border-2 border-amber-100 animate-in fade-in slide-in-from-top duration-500">
              <div className="md:col-span-2 space-y-4">
                <label className="flex items-center gap-2 text-[10px] font-black text-amber-600 uppercase tracking-widest mb-3 ml-2"><Truck size={14} /> Tipo de Transporte Final</label>
                <div className="flex bg-white p-1.5 rounded-[24px] border-2 border-amber-100 shadow-sm">
                  <button type="button" onClick={() => setFormData({...formData, tipoDespacho: DispatchType.AGENCIA, agencia: ''})} className={`flex-1 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest ${formData.tipoDespacho === DispatchType.AGENCIA ? 'bg-amber-600 text-white shadow-md' : 'text-slate-400'}`}>Agencia</button>
                  <button type="button" onClick={() => setFormData({...formData, tipoDespacho: DispatchType.DOMICILIO, agencia: ''})} className={`flex-1 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest ${formData.tipoDespacho === DispatchType.DOMICILIO ? 'bg-amber-600 text-white shadow-md' : 'text-slate-400'}`}>Domicilio</button>
                  <button type="button" onClick={() => setFormData({...formData, tipoDespacho: DispatchType.RETIRO, agencia: formData.agencia && formData.agencia.includes('RETIRO') ? formData.agencia : 'RETIRO BODEGA'})} className={`flex-1 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest ${formData.tipoDespacho === DispatchType.RETIRO ? 'bg-amber-600 text-white shadow-md' : 'text-slate-400'}`}>Retiro</button>
                </div>
                {formData.tipoDespacho === DispatchType.AGENCIA && <input required type="text" className="w-full px-7 py-5 bg-white border-2 border-amber-100 rounded-[24px] font-black uppercase" placeholder="NOMBRE DE LA AGENCIA (EJ: STARKEN, CHILEXPRESS)" value={formData.agencia || ''} onChange={(e) => setFormData({...formData, agencia: e.target.value.toUpperCase()})}/>}
                {formData.tipoDespacho === DispatchType.RETIRO && (
                  <div className="p-3 bg-amber-100/70 border border-amber-300/80 rounded-2xl flex items-center gap-2.5 text-xs font-bold text-amber-900 animate-in fade-in duration-300">
                    <Package size={16} className="text-amber-700 shrink-0" />
                    <span>El cliente retirará directamente en Bodega Central</span>
                  </div>
                )}
                <div>
                  <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-2">
                    <MessageSquare size={14} className="text-amber-500" /> Observaciones / Notas
                  </label>
                  <input 
                    type="text" 
                    className="w-full px-7 py-4 bg-white border-2 border-amber-100 rounded-[24px] font-bold text-sm outline-none" 
                    placeholder="Notas o indicaciones adicionales..." 
                    value={formData.observaciones} 
                    onChange={(e) => setFormData({...formData, observaciones: e.target.value})}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Opciones de Despacho Detalladas para VENTA NORMAL */}
          {mode === 'NORMAL' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-8 sm:p-10 bg-blue-50/30 rounded-[40px] border-2 border-blue-100 animate-in fade-in slide-in-from-top duration-500">
               <div className="md:col-span-2">
                <label className="flex items-center gap-2 text-[10px] font-black text-blue-600 uppercase tracking-widest mb-3 ml-2"><Tag size={14} /> Variante</label>
                <select required className="w-full px-7 py-5 bg-white border-2 border-blue-100 rounded-[24px] font-black text-lg" value={formData.variante} onChange={(e) => {
                    const newVar = e.target.value;
                    const resolved = resolveCommissionForSaleEntry({
                      codigo: formData.codigoFardo,
                      variante: newVar,
                      valorUnitario: formData.valorUnitario,
                      esMayorista,
                      stock,
                      checkStockPromoFlag: true
                    });
                    setFormData({...formData, variante: newVar, tipoComision: resolved.tipoComision});
                }}>
                    <option value="">ELEGIR...</option>
                    <option value="FARDO">FARDO</option>
                    <option value="MEDIO FARDO">MEDIO FARDO</option>
                    <option value="SACO">SACO</option>
                    <option value="LOTE">LOTE</option>
                    <option value="PACA GRANDE">PACA GRANDE</option>
                </select>
              </div>
              <div className="md:col-span-2 space-y-4">
                <label className="flex items-center gap-2 text-[10px] font-black text-blue-600 uppercase tracking-widest mb-3 ml-2"><Truck size={14} /> Tipo de Transporte Final</label>
                <div className="flex bg-white p-1.5 rounded-[24px] border-2 border-blue-100 shadow-sm">
                  <button type="button" onClick={() => setFormData({...formData, tipoDespacho: DispatchType.AGENCIA, agencia: ''})} className={`flex-1 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest ${formData.tipoDespacho === DispatchType.AGENCIA ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400'}`}>Agencia</button>
                  <button type="button" onClick={() => setFormData({...formData, tipoDespacho: DispatchType.DOMICILIO, agencia: ''})} className={`flex-1 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest ${formData.tipoDespacho === DispatchType.DOMICILIO ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400'}`}>Domicilio</button>
                  <button type="button" onClick={() => setFormData({...formData, tipoDespacho: DispatchType.RETIRO, agencia: formData.agencia && formData.agencia.includes('RETIRO') ? formData.agencia : 'RETIRO BODEGA'})} className={`flex-1 py-4 rounded-[20px] font-black text-xs uppercase tracking-widest ${formData.tipoDespacho === DispatchType.RETIRO ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400'}`}>Retiro</button>
                </div>
                {formData.tipoDespacho === DispatchType.AGENCIA && <input required type="text" className="w-full px-7 py-5 bg-white border-2 border-blue-100 rounded-[24px] font-black uppercase" placeholder="NOMBRE DE LA AGENCIA (EJ: STARKEN, CHILEXPRESS)" value={formData.agencia || ''} onChange={(e) => setFormData({...formData, agencia: e.target.value.toUpperCase()})}/>}
                {formData.tipoDespacho === DispatchType.RETIRO && (
                  <div className="p-3 bg-blue-100/70 border border-blue-300/80 rounded-2xl flex items-center gap-2.5 text-xs font-bold text-blue-900 animate-in fade-in duration-300">
                    <Package size={16} className="text-blue-700 shrink-0" />
                    <span>El cliente retirará directamente en Bodega Central</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Valor Final Venta */}
          <div className="bg-slate-900 p-8 sm:p-10 rounded-[40px] text-white shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1"><DollarSign size={18} className="text-emerald-400" /> Valor Final Venta ($)</label>
                <div className="text-4xl sm:text-5xl font-black text-emerald-400 tracking-tight">
                   ${calculatedTotal.toLocaleString()}
                </div>
              </div>
              {isJuntaSelected && (
                <div className="bg-indigo-950/80 border border-indigo-500/40 p-4 rounded-2xl text-left max-w-sm">
                  <div className="flex items-center gap-2 text-indigo-300 font-black text-xs uppercase">
                    <Boxes size={16} /> Junta Compra Activada
                  </div>
                  <p className="text-[11px] text-indigo-200/80 mt-1 font-medium">
                    El fardo se guardará en custodia hasta que la clienta ordene despachar el total de sus compras.
                  </p>
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className={`group w-full py-7 sm:py-8 rounded-[32px] text-white font-black text-2xl sm:text-3xl flex items-center justify-center gap-4 shadow-2xl transition-all active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed ${mode === 'QUICK' ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/30' : mode === 'NOTA_VENTA' ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/30' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/30'}`}
          >
            <Save size={32} /> {isSubmitting ? 'ASIGNANDO N° DE VENTA...' : mode === 'QUICK' ? 'REGISTRAR LIVE' : mode === 'NOTA_VENTA' ? 'REGISTRAR NOTA DE VENTA' : 'REGISTRAR VENTA COMPLETA'}
            {!isSubmitting && <ChevronRight size={28} className="group-hover:translate-x-2 transition-transform" />}
          </button>
        </form>
      </div>

      {/* Modal de Búsqueda de Clientes por RUT */}
      <RutClientLookupModal 
        isOpen={isRutLookupOpen}
        onClose={() => setIsRutLookupOpen(false)}
        onSelectClient={handleSelectClientFromLookup}
        initialRut={formData.rut}
      />

      {/* Modal de Ficha Técnica del Fardo */}
      {viewingFichaItem && (
        <ProductFichaModal 
          isOpen={!!viewingFichaItem}
          onClose={() => setViewingFichaItem(null)}
          item={viewingFichaItem}
        />
      )}
    </div>
  );
}
