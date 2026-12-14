import React, { useState, useMemo } from 'react';
import {
  Receipt,
  Truck,
  Wallet,
  Calendar,
  Clock,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Edit2,
  Trash2,
  Download,
  FileText,
  X,
  RotateCcw,
  ShieldAlert,
  ArrowDownCircle,
  Banknote,
  Layers,
  History,
  Check,
  UserCheck,
  Filter
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useStore } from '../store/GlobalContext';
import {
  StaffRole,
  OperationalExpense,
  OperationalExpenseAbono,
  OperationalExpenseCategory
} from '../types';
import {
  getTodayISO,
  getCurrentTimeHHMM,
  formatIsoToChile,
  getSaturdayForDate,
  getSaturdayForWeekOffset,
  getWeekInfoFromSaturday,
  EXPENSE_SUBCATEGORIES
} from '../utils/operationalExpensesUtils';

type TabKey = 'rendicion' | 'gastos' | 'abonos' | 'historial';

interface ResponsableGroup {
  key: string;
  responsable: string;
  categoria: OperationalExpenseCategory;
  camion?: string;
  expenses: OperationalExpense[];
  abonos: OperationalExpenseAbono[];
  totalGastos: number;
  totalAbonos: number;
  saldoNetoSemana: number;
  gastosPendientes: number;
  abonosPendientes: number;
  saldoPendienteSabado: number;
  gastosReembolsados: number;
  abonosAplicados: number;
  netoYaReembolsado: number;
  pendingExpenseIds: string[];
  pendingAbonoIds: string[];
  reimbursedExpenseIds: string[];
  appliedAbonoIds: string[];
  allSettled: boolean;
}

const normalizeGroupKey = (name: string) =>
  (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

const formatCLP = (val: number) => {
  const abs = Math.abs(Math.round(val || 0));
  return `${val < 0 ? '-' : ''}$${abs.toLocaleString('es-CL')}`;
};

export default function GastosOperacionales() {
  const {
    currentUser,
    staff,
    carriers,
    operationalExpenses,
    operationalExpenseAbonos,
    addOperationalExpense,
    updateOperationalExpense,
    deleteOperationalExpense,
    addOperationalExpenseAbono,
    updateOperationalExpenseAbono,
    deleteOperationalExpenseAbono,
    reimburseOperationalExpensesBatch,
    revertOperationalExpenseReimbursement,
    playSound
  } = useStore();

  const isAdmin = currentUser?.rol === StaffRole.ADMIN;

  // Week navigation (based on Saturday reimbursement date)
  const currentSaturdayIso = useMemo(() => getSaturdayForWeekOffset(0), []);
  const [selectedSaturday, setSelectedSaturday] = useState<string>(currentSaturdayIso);
  const [activeTab, setActiveTab] = useState<TabKey>('rendicion');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'TODOS' | OperationalExpenseCategory>('TODOS');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'PENDIENTE' | 'REEMBOLSADO'>('TODOS');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  // Feedback toast
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Expense Modal State
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<OperationalExpense | null>(null);
  const [expForm, setExpForm] = useState({
    categoria: 'CHOFER_CAMION' as OperationalExpenseCategory,
    subcategoria: 'Combustible / Petróleo',
    responsable: '',
    camion: '',
    detalle: '',
    fecha: getTodayISO(),
    hora: getCurrentTimeHHMM(),
    monto: '',
    semanaPago: currentSaturdayIso,
    observaciones: ''
  });
  const [savingExpense, setSavingExpense] = useState(false);

  // Abono Modal State
  const [isAbonoModalOpen, setIsAbonoModalOpen] = useState(false);
  const [editingAbono, setEditingAbono] = useState<OperationalExpenseAbono | null>(null);
  const [abonoForm, setAbonoForm] = useState({
    categoria: 'CHOFER_CAMION' as OperationalExpenseCategory,
    responsable: '',
    camion: '',
    detalle: 'Abono mitad de semana',
    fecha: getTodayISO(),
    hora: getCurrentTimeHHMM(),
    monto: '',
    metodo: 'Transferencia',
    semanaPago: currentSaturdayIso
  });
  const [savingAbono, setSavingAbono] = useState(false);

  // Saturday Settlement Modal State
  const [settlementTarget, setSettlementTarget] = useState<{
    title: string;
    subtitle: string;
    expenseIds: string[];
    abonoIds: string[];
    totalGastosPendientes: number;
    totalAbonosPendientes: number;
    saldoNeto: number;
  } | null>(null);
  const [settlementMetodo, setSettlementMetodo] = useState('Transferencia');
  const [settlementNota, setSettlementNota] = useState('');
  const [settling, setSettling] = useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'expense' | 'abono';
    id: string;
    label: string;
    amount: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const weekInfo = useMemo(() => getWeekInfoFromSaturday(selectedSaturday), [selectedSaturday]);

  const shiftWeek = (deltaWeeks: number) => {
    const [y, m, d] = selectedSaturday.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaWeeks * 7, 12, 0, 0);
    const nextIso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    setSelectedSaturday(nextIso);
    playSound('click');
  };

  // Smart suggestions for drivers / responsables & trucks
  const driverSuggestions = useMemo(() => {
    const names = new Map<string, { name: string; tag: string }>();

    // 1. Staff drivers / transportistas first
    (staff || []).forEach((s) => {
      if (!s.nombre) return;
      const roleStr = String(s.rol || '').toUpperCase();
      if (roleStr.includes('CHOFER') || roleStr.includes('TRANSPORT') || roleStr.includes('PEONETA')) {
        names.set(normalizeGroupKey(s.nombre), { name: s.nombre, tag: String(s.rol) });
      }
    });

    // 2. Carriers configured in system
    (carriers || []).forEach((c) => {
      if (!c || c.toLowerCase().includes('retiro local')) return;
      const k = normalizeGroupKey(c);
      if (!names.has(k)) {
        names.set(k, { name: c, tag: 'Transporte / Camión' });
      }
    });

    // 3. Previously used responsables in operational expenses or abonos
    operationalExpenses.forEach((e) => {
      if (e.categoria === 'CHOFER_CAMION' && e.responsable) {
        const k = normalizeGroupKey(e.responsable);
        if (!names.has(k)) {
          names.set(k, { name: e.responsable, tag: e.camion ? `Camión ${e.camion}` : 'Chofer registrado' });
        }
      }
    });
    operationalExpenseAbonos.forEach((a) => {
      if (a.categoria === 'CHOFER_CAMION' && a.responsable) {
        const k = normalizeGroupKey(a.responsable);
        if (!names.has(k)) {
          names.set(k, { name: a.responsable, tag: a.camion ? `Camión ${a.camion}` : 'Chofer registrado' });
        }
      }
    });

    // 4. Other active staff
    (staff || []).forEach((s) => {
      if (!s.nombre) return;
      const k = normalizeGroupKey(s.nombre);
      if (!names.has(k)) {
        names.set(k, { name: s.nombre, tag: String(s.rol || 'Personal') });
      }
    });

    return Array.from(names.values());
  }, [staff, carriers, operationalExpenses, operationalExpenseAbonos]);

  const miscSuggestions = useMemo(() => {
    const base = ['Gastos Varios', 'Caja Chica Bodega', 'Bodega Central', 'Administración'];
    const set = new Map<string, string>();
    base.forEach((b) => set.set(normalizeGroupKey(b), b));
    operationalExpenses.forEach((e) => {
      if (e.categoria === 'GASTOS_VARIOS' && e.responsable) {
        const k = normalizeGroupKey(e.responsable);
        if (!set.has(k)) set.set(k, e.responsable);
      }
    });
    return Array.from(set.values());
  }, [operationalExpenses]);

  const truckSuggestions = useMemo(() => {
    const map = new Map<string, string>();
    operationalExpenses.forEach((e) => {
      if (e.camion && e.camion.trim()) {
        map.set(normalizeGroupKey(e.camion), e.camion.trim());
      }
    });
    return Array.from(map.values());
  }, [operationalExpenses]);

  // Filter expenses & abonos for selected Saturday week
  const weekExpenses = useMemo(() => {
    return operationalExpenses
      .filter((e) => (e.semanaPago || getSaturdayForDate(e.fecha)) === selectedSaturday)
      .sort((a, b) => `${b.fecha}T${b.hora}`.localeCompare(`${a.fecha}T${a.hora}`));
  }, [operationalExpenses, selectedSaturday]);

  const weekAbonos = useMemo(() => {
    return operationalExpenseAbonos
      .filter((a) => (a.semanaPago || getSaturdayForDate(a.fecha)) === selectedSaturday)
      .sort((a, b) => `${b.fecha}T${b.hora}`.localeCompare(`${a.fecha}T${a.hora}`));
  }, [operationalExpenseAbonos, selectedSaturday]);

  // Grouped per Responsable / Driver for Saturday Settlement
  const responsableGroups = useMemo<ResponsableGroup[]>(() => {
    const map = new Map<string, ResponsableGroup>();

    const ensureGroup = (
      responsable: string,
      categoria: OperationalExpenseCategory,
      camion?: string
    ): ResponsableGroup => {
      const key = normalizeGroupKey(responsable || 'GASTOS VARIOS');
      let grp = map.get(key);
      if (!grp) {
        grp = {
          key,
          responsable: responsable || 'Gastos Varios',
          categoria,
          camion: camion || undefined,
          expenses: [],
          abonos: [],
          totalGastos: 0,
          totalAbonos: 0,
          saldoNetoSemana: 0,
          gastosPendientes: 0,
          abonosPendientes: 0,
          saldoPendienteSabado: 0,
          gastosReembolsados: 0,
          abonosAplicados: 0,
          netoYaReembolsado: 0,
          pendingExpenseIds: [],
          pendingAbonoIds: [],
          reimbursedExpenseIds: [],
          appliedAbonoIds: [],
          allSettled: false
        };
        map.set(key, grp);
      } else {
        if (!grp.camion && camion) grp.camion = camion;
        if (grp.categoria === 'GASTOS_VARIOS' && categoria === 'CHOFER_CAMION') {
          grp.categoria = 'CHOFER_CAMION';
        }
      }
      return grp;
    };

    weekExpenses.forEach((e) => {
      const grp = ensureGroup(e.responsable, e.categoria, e.camion);
      grp.expenses.push(e);
      grp.totalGastos += Number(e.monto) || 0;
      if (e.reembolsado) {
        grp.gastosReembolsados += Number(e.monto) || 0;
        grp.reimbursedExpenseIds.push(e.id);
      } else {
        grp.gastosPendientes += Number(e.monto) || 0;
        grp.pendingExpenseIds.push(e.id);
      }
    });

    weekAbonos.forEach((a) => {
      const grp = ensureGroup(a.responsable, a.categoria, a.camion);
      grp.abonos.push(a);
      grp.totalAbonos += Number(a.monto) || 0;
      if (a.aplicadoEnCierre) {
        grp.abonosAplicados += Number(a.monto) || 0;
        grp.appliedAbonoIds.push(a.id);
      } else {
        grp.abonosPendientes += Number(a.monto) || 0;
        grp.pendingAbonoIds.push(a.id);
      }
    });

    const groups = Array.from(map.values()).map((grp) => {
      const saldoNetoSemana = grp.totalGastos - grp.totalAbonos;
      const saldoPendienteSabado = grp.gastosPendientes - grp.abonosPendientes;
      const netoYaReembolsado = grp.gastosReembolsados - grp.abonosAplicados;
      const hasAnyItems = grp.expenses.length > 0 || grp.abonos.length > 0;
      const allSettled = hasAnyItems && grp.pendingExpenseIds.length === 0 && grp.pendingAbonoIds.length === 0;
      return {
        ...grp,
        saldoNetoSemana,
        saldoPendienteSabado,
        netoYaReembolsado,
        allSettled
      };
    });

    // Sort: pending first, then by highest total gastos
    groups.sort((a, b) => {
      if (a.allSettled !== b.allSettled) return a.allSettled ? 1 : -1;
      return b.totalGastos - a.totalGastos;
    });

    return groups;
  }, [weekExpenses, weekAbonos]);

  // Weekly KPIs
  const weekStats = useMemo(() => {
    const totalGastos = weekExpenses.reduce((acc, e) => acc + (Number(e.monto) || 0), 0);
    const totalChoferes = weekExpenses
      .filter((e) => e.categoria === 'CHOFER_CAMION')
      .reduce((acc, e) => acc + (Number(e.monto) || 0), 0);
    const totalVarios = weekExpenses
      .filter((e) => e.categoria === 'GASTOS_VARIOS')
      .reduce((acc, e) => acc + (Number(e.monto) || 0), 0);

    const totalAbonos = weekAbonos.reduce((acc, a) => acc + (Number(a.monto) || 0), 0);
    const gastosPendientes = weekExpenses
      .filter((e) => !e.reembolsado)
      .reduce((acc, e) => acc + (Number(e.monto) || 0), 0);
    const abonosPendientes = weekAbonos
      .filter((a) => !a.aplicadoEnCierre)
      .reduce((acc, a) => acc + (Number(a.monto) || 0), 0);

    const saldoPendienteSabado = gastosPendientes - abonosPendientes;
    const gastosReembolsados = totalGastos - gastosPendientes;
    const abonosAplicados = totalAbonos - abonosPendientes;
    const netoYaReembolsado = Math.max(0, gastosReembolsados - abonosAplicados);

    const pendingExpenseIds = weekExpenses.filter((e) => !e.reembolsado).map((e) => e.id);
    const pendingAbonoIds = weekAbonos.filter((a) => !a.aplicadoEnCierre).map((a) => a.id);

    return {
      totalGastos,
      totalChoferes,
      totalVarios,
      totalAbonos,
      gastosPendientes,
      abonosPendientes,
      saldoPendienteSabado,
      netoYaReembolsado,
      gastosCount: weekExpenses.length,
      abonosCount: weekAbonos.length,
      pendingExpenseIds,
      pendingAbonoIds
    };
  }, [weekExpenses, weekAbonos]);

  // Filtered lists for tabs
  const filteredGroups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return responsableGroups.filter((g) => {
      if (categoryFilter !== 'TODOS' && g.categoria !== categoryFilter) return false;
      if (statusFilter === 'PENDIENTE' && g.allSettled) return false;
      if (statusFilter === 'REEMBOLSADO' && !g.allSettled) return false;
      if (!q) return true;
      return (
        g.responsable.toLowerCase().includes(q) ||
        (g.camion || '').toLowerCase().includes(q) ||
        g.expenses.some((e) => e.detalle.toLowerCase().includes(q) || (e.subcategoria || '').toLowerCase().includes(q)) ||
        g.abonos.some((a) => a.detalle.toLowerCase().includes(q))
      );
    });
  }, [responsableGroups, searchTerm, categoryFilter, statusFilter]);

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return weekExpenses.filter((e) => {
      if (categoryFilter !== 'TODOS' && e.categoria !== categoryFilter) return false;
      if (statusFilter === 'PENDIENTE' && e.reembolsado) return false;
      if (statusFilter === 'REEMBOLSADO' && !e.reembolsado) return false;
      if (!q) return true;
      return (
        e.responsable.toLowerCase().includes(q) ||
        e.detalle.toLowerCase().includes(q) ||
        (e.camion || '').toLowerCase().includes(q) ||
        (e.subcategoria || '').toLowerCase().includes(q)
      );
    });
  }, [weekExpenses, searchTerm, categoryFilter, statusFilter]);

  const filteredAbonos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return weekAbonos.filter((a) => {
      if (categoryFilter !== 'TODOS' && a.categoria !== categoryFilter) return false;
      if (!q) return true;
      return (
        a.responsable.toLowerCase().includes(q) ||
        a.detalle.toLowerCase().includes(q) ||
        (a.camion || '').toLowerCase().includes(q) ||
        a.metodo.toLowerCase().includes(q)
      );
    });
  }, [weekAbonos, searchTerm, categoryFilter]);

  // Weekly History (all Saturdays that have activity)
  const weeklyHistory = useMemo(() => {
    const map = new Map<
      string,
      {
        isoSaturday: string;
        totalGastos: number;
        totalAbonos: number;
        gastosPendientes: number;
        abonosPendientes: number;
        gastosCount: number;
        abonosCount: number;
        reembolsadoTotal: number;
      }
    >();

    const ensureWeek = (sat: string) => {
      let item = map.get(sat);
      if (!item) {
        item = {
          isoSaturday: sat,
          totalGastos: 0,
          totalAbonos: 0,
          gastosPendientes: 0,
          abonosPendientes: 0,
          gastosCount: 0,
          abonosCount: 0,
          reembolsadoTotal: 0
        };
        map.set(sat, item);
      }
      return item;
    };

    operationalExpenses.forEach((e) => {
      const sat = e.semanaPago || getSaturdayForDate(e.fecha);
      const item = ensureWeek(sat);
      item.totalGastos += Number(e.monto) || 0;
      item.gastosCount += 1;
      if (e.reembolsado) {
        item.reembolsadoTotal += Number(e.monto) || 0;
      } else {
        item.gastosPendientes += Number(e.monto) || 0;
      }
    });

    operationalExpenseAbonos.forEach((a) => {
      const sat = a.semanaPago || getSaturdayForDate(a.fecha);
      const item = ensureWeek(sat);
      item.totalAbonos += Number(a.monto) || 0;
      item.abonosCount += 1;
      if (!a.aplicadoEnCierre) {
        item.abonosPendientes += Number(a.monto) || 0;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.isoSaturday.localeCompare(a.isoSaturday));
  }, [operationalExpenses, operationalExpenseAbonos]);

  // Live preview inside Abono modal for selected responsable
  const abonoResponsablePreview = useMemo(() => {
    if (!abonoForm.responsable.trim()) return null;
    const key = normalizeGroupKey(abonoForm.responsable);
    const targetSat = abonoForm.semanaPago || getSaturdayForDate(abonoForm.fecha);
    const expSum = operationalExpenses
      .filter((e) => (e.semanaPago || getSaturdayForDate(e.fecha)) === targetSat && normalizeGroupKey(e.responsable) === key)
      .reduce((acc, e) => acc + (Number(e.monto) || 0), 0);
    const aboSum = operationalExpenseAbonos
      .filter(
        (a) =>
          (a.semanaPago || getSaturdayForDate(a.fecha)) === targetSat &&
          normalizeGroupKey(a.responsable) === key &&
          a.id !== editingAbono?.id
      )
      .reduce((acc, a) => acc + (Number(a.monto) || 0), 0);
    const newMonto = Number(abonoForm.monto) || 0;
    return {
      expSum,
      aboSum,
      saldoDespues: expSum - (aboSum + newMonto)
    };
  }, [abonoForm, operationalExpenses, operationalExpenseAbonos, editingAbono]);

  // Modal openers
  const openNewExpenseModal = (preset?: {
    categoria?: OperationalExpenseCategory;
    responsable?: string;
    camion?: string;
  }) => {
    const today = getTodayISO();
    const defaultDate = getSaturdayForDate(today) === selectedSaturday ? today : weekInfo.isoStart;
    const cat = preset?.categoria || 'CHOFER_CAMION';
    setEditingExpense(null);
    setExpForm({
      categoria: cat,
      subcategoria: EXPENSE_SUBCATEGORIES[cat][0],
      responsable: preset?.responsable || (cat === 'GASTOS_VARIOS' ? 'Gastos Varios' : ''),
      camion: preset?.camion || '',
      detalle: '',
      fecha: defaultDate,
      hora: getCurrentTimeHHMM(),
      monto: '',
      semanaPago: selectedSaturday,
      observaciones: ''
    });
    setIsExpenseModalOpen(true);
    playSound('click');
  };

  const openEditExpenseModal = (expense: OperationalExpense) => {
    setEditingExpense(expense);
    setExpForm({
      categoria: expense.categoria,
      subcategoria: expense.subcategoria || EXPENSE_SUBCATEGORIES[expense.categoria][0],
      responsable: expense.responsable,
      camion: expense.camion || '',
      detalle: expense.detalle,
      fecha: expense.fecha,
      hora: expense.hora,
      monto: String(expense.monto),
      semanaPago: expense.semanaPago || getSaturdayForDate(expense.fecha),
      observaciones: expense.observaciones || ''
    });
    setIsExpenseModalOpen(true);
    playSound('click');
  };

  const openNewAbonoModal = (preset?: {
    categoria?: OperationalExpenseCategory;
    responsable?: string;
    camion?: string;
  }) => {
    const today = getTodayISO();
    const defaultDate = getSaturdayForDate(today) === selectedSaturday ? today : weekInfo.isoStart;
    const cat = preset?.categoria || 'CHOFER_CAMION';
    setEditingAbono(null);
    setAbonoForm({
      categoria: cat,
      responsable: preset?.responsable || (cat === 'GASTOS_VARIOS' ? 'Gastos Varios' : ''),
      camion: preset?.camion || '',
      detalle: 'Abono mitad de semana',
      fecha: defaultDate,
      hora: getCurrentTimeHHMM(),
      monto: '',
      metodo: 'Transferencia',
      semanaPago: selectedSaturday
    });
    setIsAbonoModalOpen(true);
    playSound('click');
  };

  const openEditAbonoModal = (abono: OperationalExpenseAbono) => {
    setEditingAbono(abono);
    setAbonoForm({
      categoria: abono.categoria,
      responsable: abono.responsable,
      camion: abono.camion || '',
      detalle: abono.detalle,
      fecha: abono.fecha,
      hora: abono.hora,
      monto: String(abono.monto),
      metodo: abono.metodo || 'Transferencia',
      semanaPago: abono.semanaPago || getSaturdayForDate(abono.fecha)
    });
    setIsAbonoModalOpen(true);
    playSound('click');
  };

  // Submit handlers
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const montoNum = Number(expForm.monto);
    if (!expForm.responsable.trim() || !expForm.detalle.trim() || !montoNum || montoNum <= 0) {
      showFeedback('error', 'Completa el responsable, detalle y un monto válido mayor a $0.');
      return;
    }

    setSavingExpense(true);
    try {
      const targetSat = expForm.semanaPago || getSaturdayForDate(expForm.fecha);
      if (editingExpense) {
        await updateOperationalExpense(editingExpense.id, {
          categoria: expForm.categoria,
          subcategoria: expForm.subcategoria,
          responsable: expForm.responsable.trim(),
          camion: expForm.categoria === 'CHOFER_CAMION' ? expForm.camion.trim() : '',
          detalle: expForm.detalle.trim(),
          fecha: expForm.fecha,
          hora: expForm.hora,
          monto: montoNum,
          semanaPago: targetSat,
          observaciones: expForm.observaciones.trim()
        });
        showFeedback('success', 'Gasto operacional actualizado correctamente.');
      } else {
        await addOperationalExpense({
          categoria: expForm.categoria,
          subcategoria: expForm.subcategoria,
          responsable: expForm.responsable.trim(),
          camion: expForm.categoria === 'CHOFER_CAMION' ? expForm.camion.trim() : undefined,
          detalle: expForm.detalle.trim(),
          fecha: expForm.fecha,
          hora: expForm.hora,
          monto: montoNum,
          semanaPago: targetSat,
          observaciones: expForm.observaciones.trim() || undefined
        });
        showFeedback('success', 'Gasto operacional registrado y asignado al reembolso del sábado.');
      }
      setSelectedSaturday(targetSat);
      setIsExpenseModalOpen(false);
    } catch (err: any) {
      showFeedback('error', err?.message || 'No se pudo guardar el gasto.');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleSaveAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    const montoNum = Number(abonoForm.monto);
    if (!abonoForm.responsable.trim() || !montoNum || montoNum <= 0) {
      showFeedback('error', 'Indica a quién se entrega el abono y un monto mayor a $0.');
      return;
    }

    setSavingAbono(true);
    try {
      const targetSat = abonoForm.semanaPago || getSaturdayForDate(abonoForm.fecha);
      if (editingAbono) {
        await updateOperationalExpenseAbono(editingAbono.id, {
          categoria: abonoForm.categoria,
          responsable: abonoForm.responsable.trim(),
          camion: abonoForm.categoria === 'CHOFER_CAMION' ? abonoForm.camion.trim() : '',
          detalle: abonoForm.detalle.trim() || 'Abono mitad de semana',
          fecha: abonoForm.fecha,
          hora: abonoForm.hora,
          monto: montoNum,
          metodo: abonoForm.metodo,
          semanaPago: targetSat
        });
        showFeedback('success', 'Abono de mitad de semana actualizado.');
      } else {
        await addOperationalExpenseAbono({
          categoria: abonoForm.categoria,
          responsable: abonoForm.responsable.trim(),
          camion: abonoForm.categoria === 'CHOFER_CAMION' ? abonoForm.camion.trim() : undefined,
          detalle: abonoForm.detalle.trim() || 'Abono mitad de semana',
          fecha: abonoForm.fecha,
          hora: abonoForm.hora,
          monto: montoNum,
          metodo: abonoForm.metodo,
          semanaPago: targetSat
        });
        showFeedback('success', 'Abono de mitad de semana registrado y descontado del saldo del sábado.');
      }
      setSelectedSaturday(targetSat);
      setIsAbonoModalOpen(false);
    } catch (err: any) {
      showFeedback('error', err?.message || 'No se pudo guardar el abono.');
    } finally {
      setSavingAbono(false);
    }
  };

  const handleConfirmSettlement = async () => {
    if (!settlementTarget) return;
    setSettling(true);
    try {
      await reimburseOperationalExpensesBatch(
        settlementTarget.expenseIds,
        settlementTarget.abonoIds,
        settlementMetodo,
        settlementNota.trim() || undefined
      );
      showFeedback('success', `Reembolso de sábado confirmado para ${settlementTarget.title}.`);
      setSettlementTarget(null);
      setSettlementNota('');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error al registrar el reembolso.');
    } finally {
      setSettling(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'expense') {
        await deleteOperationalExpense(deleteTarget.id);
        showFeedback('success', 'Gasto eliminado.');
      } else {
        await deleteOperationalExpenseAbono(deleteTarget.id);
        showFeedback('success', 'Abono eliminado.');
      }
      setDeleteTarget(null);
    } catch (err: any) {
      showFeedback('error', err?.message || 'No se pudo eliminar el registro.');
    } finally {
      setDeleting(false);
    }
  };

  // Export Week to Excel (.xlsx)
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const resumenRows = responsableGroups.map((g) => ({
      'Sábado Reembolso': formatIsoToChile(selectedSaturday),
      Categoría: g.categoria === 'CHOFER_CAMION' ? 'Chofer / Camión' : 'Gastos Varios',
      Responsable: g.responsable,
      'Camión / Patente': g.camion || '-',
      'Cant. Gastos': g.expenses.length,
      'Total Gastos ($)': g.totalGastos,
      'Abonos Mitad Semana ($)': g.totalAbonos,
      'Saldo Neto Sábado ($)': g.saldoNetoSemana,
      'Saldo Pendiente ($)': g.saldoPendienteSabado,
      Estado: g.allSettled ? 'REEMBOLSADO' : 'PENDIENTE SÁBADO'
    }));

    const gastosRows = weekExpenses.map((e) => ({
      Fecha: formatIsoToChile(e.fecha),
      Hora: e.hora,
      Categoría: e.categoria === 'CHOFER_CAMION' ? 'Chofer / Camión' : 'Gastos Varios',
      Concepto: e.subcategoria || '-',
      Responsable: e.responsable,
      Camión: e.camion || '-',
      Detalle: e.detalle,
      'Monto ($)': e.monto,
      Estado: e.reembolsado ? 'REEMBOLSADO' : 'PENDIENTE',
      'Método Reembolso': e.metodoReembolso || '-',
      'Registrado Por': e.registradoPor
    }));

    const abonosRows = weekAbonos.map((a) => ({
      Fecha: formatIsoToChile(a.fecha),
      Hora: a.hora,
      Categoría: a.categoria === 'CHOFER_CAMION' ? 'Chofer / Camión' : 'Gastos Varios',
      Responsable: a.responsable,
      Camión: a.camion || '-',
      Detalle: a.detalle,
      Método: a.metodo,
      'Monto Abonado ($)': a.monto,
      Estado: a.aplicadoEnCierre ? 'APLICADO EN CIERRE' : 'ACTIVO EN SEMANA',
      'Registrado Por': a.registradoPor
    }));

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(resumenRows.length ? resumenRows : [{ Info: 'Sin movimientos en la semana' }]),
      'Rendición Sábado'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(gastosRows.length ? gastosRows : [{ Info: 'Sin gastos en la semana' }]),
      'Detalle Gastos'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(abonosRows.length ? abonosRows : [{ Info: 'Sin abonos en la semana' }]),
      'Abonos Mitad Semana'
    );

    XLSX.writeFile(wb, `Gastos_Operacionales_Sabado_${selectedSaturday}.xlsx`);
    playSound('success');
  };

  // Export individual Saturday Settlement PDF voucher
  const handlePrintGroupPdf = (group: ResponsableGroup) => {
    const docPdf = new jsPDF();
    docPdf.setFontSize(16);
    docPdf.text('CUADERNO MDF - RENDICIÓN GASTOS OPERACIONALES', 14, 18);
    docPdf.setFontSize(10);
    docPdf.text(`${weekInfo.label}`, 14, 26);
    docPdf.text(`Responsable: ${group.responsable}${group.camion ? ` (${group.camion})` : ''}`, 14, 32);
    docPdf.text(`Categoría: ${group.categoria === 'CHOFER_CAMION' ? 'Chofer / Camión' : 'Gastos Varios'}`, 14, 38);
    docPdf.text(`Estado: ${group.allSettled ? 'REEMBOLSADO' : 'PENDIENTE DE REEMBOLSO SÁBADO'}`, 14, 44);

    // Gastos table
    autoTable(docPdf, {
      startY: 50,
      head: [['Fecha', 'Hora', 'Concepto', 'Detalle del Gasto', 'Monto']],
      body:
        group.expenses.length > 0
          ? group.expenses.map((e) => [
              formatIsoToChile(e.fecha),
              e.hora,
              e.subcategoria || '-',
              e.detalle,
              formatCLP(e.monto)
            ])
          : [['-', '-', '-', 'Sin gastos registrados', '$0']],
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 9 }
    });

    const afterExpensesY = (docPdf as any).lastAutoTable?.finalY || 90;

    // Abonos table
    docPdf.setFontSize(11);
    docPdf.text('Abonos a Mitad de Semana', 14, afterExpensesY + 10);
    autoTable(docPdf, {
      startY: afterExpensesY + 14,
      head: [['Fecha', 'Hora', 'Método', 'Detalle del Abono', 'Monto Abonado']],
      body:
        group.abonos.length > 0
          ? group.abonos.map((a) => [
              formatIsoToChile(a.fecha),
              a.hora,
              a.metodo,
              a.detalle,
              `-${formatCLP(a.monto)}`
            ])
          : [['-', '-', '-', 'Sin abonos a mitad de semana', '$0']],
      headStyles: { fillColor: [217, 119, 6] },
      styles: { fontSize: 9 }
    });

    const finalY = (docPdf as any).lastAutoTable?.finalY || afterExpensesY + 40;
    docPdf.setFillColor(241, 245, 249);
    docPdf.roundedRect(14, finalY + 8, 182, 28, 3, 3, 'F');
    docPdf.setFontSize(10);
    docPdf.text(`Total Gastos de la Semana: ${formatCLP(group.totalGastos)}`, 20, finalY + 16);
    docPdf.text(`Menos Abonos Mitad de Semana: -${formatCLP(group.totalAbonos)}`, 20, finalY + 23);
    docPdf.setFontSize(12);
    const labelSaldo =
      group.saldoNetoSemana >= 0
        ? `SALDO NETO A REEMBOLSAR SÁBADO: ${formatCLP(group.saldoNetoSemana)}`
        : `SALDO A FAVOR EMPRESA (VUELTO): ${formatCLP(Math.abs(group.saldoNetoSemana))}`;
    docPdf.text(labelSaldo, 20, finalY + 32);

    docPdf.save(`Rendicion_${group.responsable.replace(/\s+/g, '_')}_${selectedSaturday}.pdf`);
    playSound('success');
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-4 p-8">
        <ShieldAlert size={64} className="text-red-500" />
        <h2 className="text-2xl font-black text-slate-900 uppercase">Acceso Exclusivo Administrador</h2>
        <p className="text-slate-500 max-w-md">
          El módulo de Gastos Operacionales solo está disponible para cuentas con rol de Administrador.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`fixed top-20 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl border flex items-center gap-3 font-bold text-xs uppercase tracking-wider animate-in slide-in-from-top ${
            feedback.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-red-600 text-white border-red-500'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-slate-900 text-emerald-400 rounded-2xl flex items-center justify-center shadow-lg">
              <Receipt size={24} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase tracking-tight leading-none">
                Gastos Operacionales
              </h1>
              <p className="text-slate-500 text-xs sm:text-sm font-medium mt-1">
                Gastos de choferes por camión y gastos varios • Abonos a mitad de semana • Reembolso de sábados
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => openNewExpenseModal()}
            className="px-5 py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-slate-900/15 transition-all active:scale-95"
          >
            <Plus size={16} /> Nuevo Gasto
          </button>
          <button
            onClick={() => openNewAbonoModal()}
            className="px-5 py-3.5 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-amber-500/20 transition-all active:scale-95"
          >
            <ArrowDownCircle size={16} /> Abono Mitad Semana
          </button>
          <button
            onClick={handleExportExcel}
            className="px-4 py-3.5 bg-white hover:bg-slate-50 text-slate-700 border-2 border-slate-200 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2 transition-all"
          >
            <Download size={16} /> Excel
          </button>
        </div>
      </div>

      {/* Week Selector Bar (Cierre y Reembolso Sábados) */}
      <div className="bg-white p-4 sm:p-5 rounded-[28px] border-2 border-slate-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-start">
          <button
            onClick={() => shiftWeek(-1)}
            className="p-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors"
            title="Semana anterior"
          >
            <ChevronLeft size={18} />
          </button>

          <div className="text-center md:text-left px-2">
            <div className="flex items-center justify-center md:justify-start gap-2 flex-wrap">
              <Calendar size={15} className="text-emerald-600" />
              <span className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-tight">
                {weekInfo.label}
              </span>
            </div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
              Día de reembolso programado: <span className="text-emerald-600 font-black">Sábado {weekInfo.saturdayCL}</span>
            </p>
          </div>

          <button
            onClick={() => shiftWeek(1)}
            className="p-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl transition-colors"
            title="Semana siguiente"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap justify-center">
          {selectedSaturday !== currentSaturdayIso && (
            <button
              onClick={() => {
                setSelectedSaturday(currentSaturdayIso);
                playSound('click');
              }}
              className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all"
            >
              Volver a Semana Actual
            </button>
          )}

          {weekStats.pendingExpenseIds.length > 0 && (
            <button
              onClick={() => {
                setSettlementMetodo('Transferencia');
                setSettlementNota('');
                setSettlementTarget({
                  title: `Toda la Semana (Sábado ${weekInfo.saturdayCL})`,
                  subtitle: `${weekStats.pendingExpenseIds.length} gasto(s) pendiente(s) y ${weekStats.pendingAbonoIds.length} abono(s) de mitad de semana`,
                  expenseIds: weekStats.pendingExpenseIds,
                  abonoIds: weekStats.pendingAbonoIds,
                  totalGastosPendientes: weekStats.gastosPendientes,
                  totalAbonosPendientes: weekStats.abonosPendientes,
                  saldoNeto: weekStats.saldoPendienteSabado
                });
              }}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all"
            >
              <CheckCircle2 size={14} /> Reembolsar Toda la Semana
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-[28px] border-2 border-slate-100 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Gastos Semana</span>
            <div className="w-10 h-10 bg-slate-100 text-slate-700 rounded-xl flex items-center justify-center">
              <Receipt size={18} />
            </div>
          </div>
          <p className="text-3xl font-black text-slate-900 mt-3 tabular-nums">{formatCLP(weekStats.totalGastos)}</p>
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mt-3 pt-3 border-t border-slate-100">
            <span>Choferes: {formatCLP(weekStats.totalChoferes)}</span>
            <span>Varios: {formatCLP(weekStats.totalVarios)}</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-[28px] border-2 border-amber-100 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-amber-600 uppercase tracking-widest">Abonos Mitad Semana</span>
            <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center">
              <ArrowDownCircle size={18} />
            </div>
          </div>
          <p className="text-3xl font-black text-amber-600 mt-3 tabular-nums">
            {weekStats.totalAbonos > 0 ? `-${formatCLP(weekStats.totalAbonos)}` : '$0'}
          </p>
          <div className="text-[11px] font-bold text-slate-500 mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span>{weekStats.abonosCount} abono(s) entregados</span>
            <span className="text-amber-600">Se descuentan el sábado</span>
          </div>
        </div>

        <div className="bg-slate-900 text-white p-6 rounded-[28px] shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">
              {weekStats.saldoPendienteSabado < 0 ? 'Saldo a Favor (Vuelto)' : 'Por Reembolsar Sábado'}
            </span>
            <div className="w-10 h-10 bg-emerald-500/20 text-emerald-400 rounded-xl flex items-center justify-center">
              <Banknote size={18} />
            </div>
          </div>
          <p className="text-3xl font-black mt-3 tabular-nums">
            {formatCLP(Math.abs(weekStats.saldoPendienteSabado))}
          </p>
          <div className="text-[11px] font-bold text-slate-400 mt-3 pt-3 border-t border-white/10 flex items-center justify-between">
            <span>Gastos pend.: {formatCLP(weekStats.gastosPendientes)}</span>
            <span>{weekStats.pendingExpenseIds.length} mov.</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-[28px] border-2 border-emerald-100 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Ya Reembolsado</span>
            <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <p className="text-3xl font-black text-emerald-600 mt-3 tabular-nums">
            {formatCLP(weekStats.netoYaReembolsado)}
          </p>
          <div className="text-[11px] font-bold text-slate-500 mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span>Sábado {weekInfo.saturdayCL}</span>
            <span className="text-emerald-600 font-black">
              {weekStats.pendingExpenseIds.length === 0 && weekStats.gastosCount > 0 ? 'Semana Cerrada' : 'En curso'}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs + Search / Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="bg-white p-1.5 rounded-2xl border-2 border-slate-100 flex flex-wrap gap-1 shadow-sm w-fit">
          <button
            onClick={() => setActiveTab('rendicion')}
            className={`px-4 py-2.5 rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'rendicion' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <UserCheck size={14} /> Rendición Sábado ({responsableGroups.length})
          </button>
          <button
            onClick={() => setActiveTab('gastos')}
            className={`px-4 py-2.5 rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'gastos' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Receipt size={14} /> Detalle Gastos ({weekExpenses.length})
          </button>
          <button
            onClick={() => setActiveTab('abonos')}
            className={`px-4 py-2.5 rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'abonos' ? 'bg-amber-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <ArrowDownCircle size={14} /> Abonos Mitad Semana ({weekAbonos.length})
          </button>
          <button
            onClick={() => setActiveTab('historial')}
            className={`px-4 py-2.5 rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center gap-2 transition-all ${
              activeTab === 'historial' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <History size={14} /> Historial Semanal ({weeklyHistory.length})
          </button>
        </div>

        {activeTab !== 'historial' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar chofer, camión, detalle..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-slate-100 rounded-2xl text-xs font-bold text-slate-800 focus:border-slate-900 outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as any)}
              className="px-3.5 py-2.5 bg-white border-2 border-slate-100 rounded-2xl text-xs font-black text-slate-700 outline-none"
            >
              <option value="TODOS">Todas las categorías</option>
              <option value="CHOFER_CAMION">Chofer / Camión</option>
              <option value="GASTOS_VARIOS">Gastos Varios</option>
            </select>

            {activeTab !== 'abonos' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3.5 py-2.5 bg-white border-2 border-slate-100 rounded-2xl text-xs font-black text-slate-700 outline-none"
              >
                <option value="TODOS">Todos los estados</option>
                <option value="PENDIENTE">Pendientes Sábado</option>
                <option value="REEMBOLSADO">Reembolsados</option>
              </select>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: RENDICIÓN SÁBADO POR CHOFER / CUENTA */}
      {activeTab === 'rendicion' && (
        <div className="space-y-4">
          {filteredGroups.length === 0 ? (
            <div className="bg-white rounded-[32px] border-2 border-slate-100 p-12 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-50 text-slate-300 rounded-2xl flex items-center justify-center mx-auto">
                <Receipt size={32} />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 uppercase">
                  Sin gastos ni abonos en esta semana
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Registra gastos de choferes/camiones o gastos varios para calcular el reembolso del sábado {weekInfo.saturdayCL}.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => openNewExpenseModal({ categoria: 'CHOFER_CAMION' })}
                  className="px-5 py-3 bg-slate-900 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2"
                >
                  <Truck size={15} /> Gasto Chofer / Camión
                </button>
                <button
                  onClick={() => openNewExpenseModal({ categoria: 'GASTOS_VARIOS' })}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2"
                >
                  <Layers size={15} /> Gasto Vario
                </button>
              </div>
            </div>
          ) : (
            filteredGroups.map((group) => {
              const isExpanded = expandedGroups[group.key] !== false; // Expanded by default for fast audit
              return (
                <div
                  key={group.key}
                  className={`bg-white rounded-[32px] border-2 shadow-sm overflow-hidden transition-all ${
                    group.allSettled ? 'border-emerald-200/80' : 'border-slate-100'
                  }`}
                >
                  {/* Group Header */}
                  <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100">
                    <div className="flex items-start gap-4">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                          group.categoria === 'CHOFER_CAMION'
                            ? 'bg-slate-900 text-emerald-400'
                            : 'bg-indigo-100 text-indigo-700'
                        }`}
                      >
                        {group.categoria === 'CHOFER_CAMION' ? <Truck size={22} /> : <Wallet size={22} />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">
                            {group.responsable}
                          </h3>
                          {group.camion && (
                            <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded-lg text-[10px] font-black uppercase tracking-wider">
                              {group.camion}
                            </span>
                          )}
                          <span
                            className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                              group.categoria === 'CHOFER_CAMION'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-purple-50 text-purple-700'
                            }`}
                          >
                            {group.categoria === 'CHOFER_CAMION' ? 'Chofer / Camión' : 'Gastos Varios'}
                          </span>
                          {group.allSettled ? (
                            <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                              <CheckCircle2 size={12} /> Reembolsado
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 rounded-lg text-[10px] font-black uppercase tracking-wider">
                              Pendiente Sábado
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 font-semibold mt-1">
                          {group.expenses.length} gasto(s) • {group.abonos.length} abono(s) a mitad de semana
                        </p>
                      </div>
                    </div>

                    {/* Financial Strip */}
                    <div className="grid grid-cols-3 gap-3 sm:gap-5 bg-slate-50 px-4 py-3 rounded-2xl border border-slate-100">
                      <div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Total Gastos</p>
                        <p className="text-sm sm:text-base font-black text-slate-900 tabular-nums">
                          {formatCLP(group.totalGastos)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-amber-600 uppercase tracking-widest">Abonos Sem.</p>
                        <p className="text-sm sm:text-base font-black text-amber-600 tabular-nums">
                          {group.totalAbonos > 0 ? `-${formatCLP(group.totalAbonos)}` : '$0'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">
                          {group.allSettled
                            ? 'Reembolsado'
                            : group.saldoPendienteSabado < 0
                              ? 'Vuelto / A Favor'
                              : 'Saldo Sábado'}
                        </p>
                        <p
                          className={`text-sm sm:text-base font-black tabular-nums ${
                            group.allSettled
                              ? 'text-emerald-600'
                              : group.saldoPendienteSabado < 0
                                ? 'text-indigo-600'
                                : 'text-slate-900'
                          }`}
                        >
                          {group.allSettled
                            ? formatCLP(group.saldoNetoSemana)
                            : formatCLP(Math.abs(group.saldoPendienteSabado))}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions Row */}
                  <div className="px-5 sm:px-6 py-3 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
                    <button
                      onClick={() =>
                        setExpandedGroups((prev) => ({
                          ...prev,
                          [group.key]: !isExpanded
                        }))
                      }
                      className="text-[11px] font-black text-slate-500 hover:text-slate-900 uppercase tracking-wider"
                    >
                      {isExpanded ? 'Ocultar detalle de movimientos' : 'Ver detalle de movimientos'}
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() =>
                          openNewExpenseModal({
                            categoria: group.categoria,
                            responsable: group.responsable,
                            camion: group.camion
                          })
                        }
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center gap-1"
                      >
                        <Plus size={12} /> Gasto
                      </button>

                      <button
                        onClick={() =>
                          openNewAbonoModal({
                            categoria: group.categoria,
                            responsable: group.responsable,
                            camion: group.camion
                          })
                        }
                        className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center gap-1"
                      >
                        <ArrowDownCircle size={12} /> Abono Mitad Sem.
                      </button>

                      <button
                        onClick={() => handlePrintGroupPdf(group)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center gap-1"
                      >
                        <FileText size={12} /> PDF Rendición
                      </button>

                      {!group.allSettled ? (
                        <button
                          onClick={() => {
                            setSettlementMetodo('Transferencia');
                            setSettlementNota('');
                            setSettlementTarget({
                              title: group.responsable,
                              subtitle: `${group.pendingExpenseIds.length} gasto(s) pendiente(s) y ${group.pendingAbonoIds.length} abono(s) de mitad de semana`,
                              expenseIds: group.pendingExpenseIds,
                              abonoIds: group.pendingAbonoIds,
                              totalGastosPendientes: group.gastosPendientes,
                              totalAbonosPendientes: group.abonosPendientes,
                              saldoNeto: group.saldoPendienteSabado
                            });
                          }}
                          className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm"
                        >
                          <Check size={13} /> Confirmar Reembolso Sábado
                        </button>
                      ) : (
                        <button
                          onClick={async () => {
                            await revertOperationalExpenseReimbursement(
                              group.reimbursedExpenseIds,
                              group.appliedAbonoIds
                            );
                            showFeedback('success', `Reembolso de ${group.responsable} devuelto a pendiente.`);
                          }}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center gap-1"
                        >
                          <RotateCcw size={12} /> Revertir Cierre
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Itemized Expenses & Mid-week Abonos */}
                  {isExpanded && (
                    <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Gastos List */}
                      <div>
                        <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                          <Receipt size={13} className="text-slate-600" /> Gastos Registrados ({group.expenses.length})
                        </h4>
                        {group.expenses.length === 0 ? (
                          <p className="text-xs text-slate-400 italic py-4">Sin gastos cargados aún.</p>
                        ) : (
                          <div className="space-y-2.5">
                            {group.expenses.map((exp) => (
                              <div
                                key={exp.id}
                                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3 hover:border-slate-200 transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] font-black text-slate-500 flex items-center gap-1">
                                      <Calendar size={11} /> {formatIsoToChile(exp.fecha)}
                                    </span>
                                    <span className="text-[10px] font-black text-slate-400 flex items-center gap-1">
                                      <Clock size={11} /> {exp.hora}
                                    </span>
                                    {exp.subcategoria && (
                                      <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md text-[9px] font-black text-slate-600 uppercase">
                                        {exp.subcategoria}
                                      </span>
                                    )}
                                    {exp.reembolsado && (
                                      <span className="text-[9px] font-black text-emerald-600 uppercase">
                                        ✓ Reembolsado
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-sm font-bold text-slate-900 mt-1 break-words">{exp.detalle}</p>
                                  {exp.observaciones && (
                                    <p className="text-[11px] text-slate-500 mt-0.5 italic">{exp.observaciones}</p>
                                  )}
                                </div>
                                <div className="flex flex-col items-end shrink-0 gap-1.5">
                                  <span className="text-sm font-black text-slate-900 tabular-nums">
                                    {formatCLP(exp.monto)}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => openEditExpenseModal(exp)}
                                      className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-white rounded-lg transition-colors"
                                      title="Editar gasto"
                                    >
                                      <Edit2 size={13} />
                                    </button>
                                    <button
                                      onClick={() =>
                                        setDeleteTarget({
                                          kind: 'expense',
                                          id: exp.id,
                                          label: `${exp.responsable} - ${exp.detalle}`,
                                          amount: exp.monto
                                        })
                                      }
                                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                      title="Eliminar gasto"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Abonos List */}
                      <div>
                        <h4 className="text-[11px] font-black text-amber-600 uppercase tracking-widest mb-3 flex items-center gap-2">
                          <ArrowDownCircle size={13} /> Abonos a Mitad de Semana ({group.abonos.length})
                        </h4>
                        {group.abonos.length === 0 ? (
                          <div className="p-5 rounded-2xl border-2 border-dashed border-amber-100 bg-amber-50/30 text-center space-y-2">
                            <p className="text-xs font-bold text-slate-500">
                              No se han registrado abonos a mitad de semana para {group.responsable}.
                            </p>
                            <button
                              onClick={() =>
                                openNewAbonoModal({
                                  categoria: group.categoria,
                                  responsable: group.responsable,
                                  camion: group.camion
                                })
                              }
                              className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-black text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5"
                            >
                              <Plus size={12} /> Registrar Abono
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {group.abonos.map((abo) => (
                              <div
                                key={abo.id}
                                className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/70 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] font-black text-amber-800 flex items-center gap-1">
                                      <Calendar size={11} /> {formatIsoToChile(abo.fecha)}
                                    </span>
                                    <span className="text-[10px] font-black text-amber-700/80 flex items-center gap-1">
                                      <Clock size={11} /> {abo.hora}
                                    </span>
                                    <span className="px-2 py-0.5 bg-white border border-amber-200 rounded-md text-[9px] font-black text-amber-800 uppercase">
                                      {abo.metodo}
                                    </span>
                                    {abo.aplicadoEnCierre && (
                                      <span className="text-[9px] font-black text-emerald-700 uppercase">
                                        ✓ Aplicado
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-sm font-bold text-slate-900 mt-1 break-words">{abo.detalle}</p>
                                </div>
                                <div className="flex flex-col items-end shrink-0 gap-1.5">
                                  <span className="text-sm font-black text-amber-700 tabular-nums">
                                    -{formatCLP(abo.monto)}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => openEditAbonoModal(abo)}
                                      className="p-1.5 text-amber-700/60 hover:text-slate-900 hover:bg-white rounded-lg transition-colors"
                                      title="Editar abono"
                                    >
                                      <Edit2 size={13} />
                                    </button>
                                    <button
                                      onClick={() =>
                                        setDeleteTarget({
                                          kind: 'abono',
                                          id: abo.id,
                                          label: `Abono ${abo.responsable} - ${abo.detalle}`,
                                          amount: abo.monto
                                        })
                                      }
                                      className="p-1.5 text-amber-700/60 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                      title="Eliminar abono"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: DETALLE CRONOLÓGICO DE GASTOS */}
      {activeTab === 'gastos' && (
        <div className="bg-white rounded-[32px] border-2 border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Fecha / Hora
                  </th>
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Chofer / Cuenta
                  </th>
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Detalle del Gasto
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Monto
                  </th>
                  <th className="p-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Estado Sábado
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-slate-400 font-bold text-xs uppercase tracking-widest">
                      No hay gastos registrados para los filtros seleccionados
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-4 whitespace-nowrap">
                        <p className="text-xs font-black text-slate-900">{formatIsoToChile(exp.fecha)}</p>
                        <p className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mt-0.5">
                          <Clock size={11} /> {exp.hora}
                        </p>
                      </td>
                      <td className="p-4">
                        <p className="text-xs font-black text-slate-900 uppercase">{exp.responsable}</p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                              exp.categoria === 'CHOFER_CAMION'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-purple-50 text-purple-700'
                            }`}
                          >
                            {exp.categoria === 'CHOFER_CAMION' ? 'Chofer / Camión' : 'Varios'}
                          </span>
                          {exp.camion && (
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md text-[9px] font-black uppercase">
                              {exp.camion}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 max-w-md">
                        {exp.subcategoria && (
                          <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[9px] font-black uppercase mb-1">
                            {exp.subcategoria}
                          </span>
                        )}
                        <p className="text-sm font-bold text-slate-800">{exp.detalle}</p>
                        {exp.observaciones && (
                          <p className="text-[11px] text-slate-400 italic mt-0.5">{exp.observaciones}</p>
                        )}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <span className="text-base font-black text-slate-900 tabular-nums">
                          {formatCLP(exp.monto)}
                        </span>
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        {exp.reembolsado ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-50 text-emerald-700 rounded-xl text-[10px] font-black uppercase">
                            <CheckCircle2 size={12} /> Reembolsado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 bg-amber-50 text-amber-700 rounded-xl text-[10px] font-black uppercase">
                            Pendiente
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditExpenseModal(exp)}
                            className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
                            title="Editar"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'expense',
                                id: exp.id,
                                label: `${exp.responsable} - ${exp.detalle}`,
                                amount: exp.monto
                              })
                            }
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ABONOS A MITAD DE SEMANA */}
      {activeTab === 'abonos' && (
        <div className="bg-white rounded-[32px] border-2 border-slate-100 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50/40">
            <div>
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                Abonos Entregados a Mitad de Semana
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Todos los abonos registrados en esta semana se descuentan automáticamente del reembolso del sábado {weekInfo.saturdayCL}.
              </p>
            </div>
            <button
              onClick={() => openNewAbonoModal()}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus size={14} /> Agregar Abono
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Fecha / Hora
                  </th>
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Destinatario / Camión
                  </th>
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Detalle / Motivo
                  </th>
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Método
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Monto Abonado
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAbonos.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-slate-400 font-bold text-xs uppercase tracking-widest">
                      No hay abonos registrados en esta semana
                    </td>
                  </tr>
                ) : (
                  filteredAbonos.map((abo) => (
                    <tr key={abo.id} className="hover:bg-amber-50/30 transition-colors">
                      <td className="p-4 whitespace-nowrap">
                        <p className="text-xs font-black text-slate-900">{formatIsoToChile(abo.fecha)}</p>
                        <p className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mt-0.5">
                          <Clock size={11} /> {abo.hora}
                        </p>
                      </td>
                      <td className="p-4">
                        <p className="text-xs font-black text-slate-900 uppercase">{abo.responsable}</p>
                        {abo.camion && (
                          <span className="inline-block mt-1 px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md text-[9px] font-black uppercase">
                            {abo.camion}
                          </span>
                        )}
                      </td>
                      <td className="p-4 max-w-md">
                        <p className="text-sm font-bold text-slate-800">{abo.detalle}</p>
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-[10px] font-black uppercase">
                          {abo.metodo}
                        </span>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <span className="text-base font-black text-amber-600 tabular-nums">
                          -{formatCLP(abo.monto)}
                        </span>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditAbonoModal(abo)}
                            className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
                            title="Editar abono"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'abono',
                                id: abo.id,
                                label: `Abono ${abo.responsable} - ${abo.detalle}`,
                                amount: abo.monto
                              })
                            }
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                            title="Eliminar abono"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: HISTORIAL SEMANAL */}
      {activeTab === 'historial' && (
        <div className="bg-white rounded-[32px] border-2 border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="p-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Sábado de Reembolso
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Total Gastos
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Abonos Sem.
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Saldo Neto Sábado
                  </th>
                  <th className="p-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Estado
                  </th>
                  <th className="p-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Ir a Semana
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {weeklyHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-slate-400 font-bold text-xs uppercase tracking-widest">
                      Aún no hay historial de semanas registradas
                    </td>
                  </tr>
                ) : (
                  weeklyHistory.map((wk) => {
                    const info = getWeekInfoFromSaturday(wk.isoSaturday);
                    const neto = wk.totalGastos - wk.totalAbonos;
                    const pendiente = wk.gastosPendientes - wk.abonosPendientes;
                    const isClosed = wk.gastosPendientes === 0 && wk.abonosPendientes === 0;
                    return (
                      <tr key={wk.isoSaturday} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-4">
                          <p className="text-sm font-black text-slate-900">Sábado {info.saturdayCL}</p>
                          <p className="text-[11px] font-semibold text-slate-400">
                            {wk.gastosCount} gasto(s) • {wk.abonosCount} abono(s)
                          </p>
                        </td>
                        <td className="p-4 text-right font-black text-slate-900 tabular-nums">
                          {formatCLP(wk.totalGastos)}
                        </td>
                        <td className="p-4 text-right font-black text-amber-600 tabular-nums">
                          {wk.totalAbonos > 0 ? `-${formatCLP(wk.totalAbonos)}` : '$0'}
                        </td>
                        <td className="p-4 text-right font-black text-slate-900 tabular-nums">
                          {formatCLP(neto)}
                        </td>
                        <td className="p-4 text-center">
                          {isClosed ? (
                            <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-xl text-[10px] font-black uppercase">
                              Cerrada / Reembolsada
                            </span>
                          ) : (
                            <span className="px-3 py-1 bg-amber-50 text-amber-700 rounded-xl text-[10px] font-black uppercase">
                              Pendiente ({formatCLP(pendiente)})
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedSaturday(wk.isoSaturday);
                              setActiveTab('rendicion');
                              playSound('click');
                            }}
                            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black text-[10px] uppercase tracking-wider"
                          >
                            Ver Semana
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: NUEVO / EDITAR GASTO OPERACIONAL */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-[36px] shadow-2xl border border-slate-100 overflow-hidden my-auto">
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center">
                  <Receipt size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-black uppercase tracking-tight">
                    {editingExpense ? 'Editar Gasto Operacional' : 'Registrar Gasto Operacional'}
                  </h2>
                  <p className="text-[11px] text-slate-400 font-semibold">
                    Se acumula para reembolso del sábado correspondiente
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsExpenseModalOpen(false)}
                className="p-2 text-slate-400 hover:text-white rounded-xl"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Category Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl">
                <button
                  type="button"
                  onClick={() =>
                    setExpForm((prev) => ({
                      ...prev,
                      categoria: 'CHOFER_CAMION',
                      subcategoria: EXPENSE_SUBCATEGORIES.CHOFER_CAMION[0],
                      responsable: prev.responsable === 'Gastos Varios' ? '' : prev.responsable
                    }))
                  }
                  className={`py-3 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    expForm.categoria === 'CHOFER_CAMION'
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Truck size={15} /> Chofer / Camión
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setExpForm((prev) => ({
                      ...prev,
                      categoria: 'GASTOS_VARIOS',
                      subcategoria: EXPENSE_SUBCATEGORIES.GASTOS_VARIOS[0],
                      responsable: prev.responsable || 'Gastos Varios'
                    }))
                  }
                  className={`py-3 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    expForm.categoria === 'GASTOS_VARIOS'
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Wallet size={15} /> Gastos Varios
                </button>
              </div>

              {/* Responsable + Camión */}
              <div className={`grid grid-cols-1 ${expForm.categoria === 'CHOFER_CAMION' ? 'sm:grid-cols-2' : ''} gap-3`}>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    {expForm.categoria === 'CHOFER_CAMION' ? 'Chofer / Conductor *' : 'Responsable o Cuenta *'}
                  </label>
                  <input
                    type="text"
                    list={expForm.categoria === 'CHOFER_CAMION' ? 'op-drivers-list' : 'op-misc-list'}
                    required
                    maxLength={120}
                    placeholder={
                      expForm.categoria === 'CHOFER_CAMION' ? 'Ej: Juan Pérez, Augusto...' : 'Ej: Gastos Varios, Caja Chica...'
                    }
                    value={expForm.responsable}
                    onChange={(e) => setExpForm({ ...expForm, responsable: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-slate-900 outline-none"
                  />
                  <datalist id="op-drivers-list">
                    {driverSuggestions.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.tag}
                      </option>
                    ))}
                  </datalist>
                  <datalist id="op-misc-list">
                    {miscSuggestions.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>

                {expForm.categoria === 'CHOFER_CAMION' && (
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                      Camión / Patente (Opcional)
                    </label>
                    <input
                      type="text"
                      list="op-trucks-list"
                      maxLength={80}
                      placeholder="Ej: Camión 1 / Patente XXXX-00"
                      value={expForm.camion}
                      onChange={(e) => setExpForm({ ...expForm, camion: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-slate-900 outline-none"
                    />
                    <datalist id="op-trucks-list">
                      {truckSuggestions.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </div>
                )}
              </div>

              {/* Concepto / Subcategoria */}
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                  Tipo de Gasto
                </label>
                <select
                  value={expForm.subcategoria}
                  onChange={(e) => setExpForm({ ...expForm, subcategoria: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-slate-900 outline-none"
                >
                  {EXPENSE_SUBCATEGORIES[expForm.categoria].map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              {/* Detalle del Gasto */}
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                  Detalle del Gasto *
                </label>
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  placeholder="Ej: Carga petróleo Copec Ruta 5 Sur + boleta #4821, Peajes ida y vuelta..."
                  value={expForm.detalle}
                  onChange={(e) => setExpForm({ ...expForm, detalle: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-slate-900 outline-none resize-none"
                />
              </div>

              {/* Fecha, Hora, Monto */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={expForm.fecha}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setExpForm({
                        ...expForm,
                        fecha: nextDate,
                        semanaPago: nextDate ? getSaturdayForDate(nextDate) : expForm.semanaPago
                      });
                    }}
                    className="w-full px-3.5 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Hora *
                  </label>
                  <input
                    type="time"
                    required
                    value={expForm.hora}
                    onChange={(e) => setExpForm({ ...expForm, hora: e.target.value })}
                    className="w-full px-3.5 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Monto ($ CLP) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step={1}
                    placeholder="Ej: 45000"
                    value={expForm.monto}
                    onChange={(e) => setExpForm({ ...expForm, monto: e.target.value })}
                    className="w-full px-3.5 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-black text-slate-900 focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              {/* Assigned Saturday Info */}
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-800">
                  <Calendar size={16} />
                  <span className="text-xs font-black uppercase">
                    Sábado de Reembolso: {formatIsoToChile(expForm.semanaPago)}
                  </span>
                </div>
                {Number(expForm.monto) > 0 && (
                  <span className="text-sm font-black text-emerald-700 tabular-nums">
                    {formatCLP(Number(expForm.monto))}
                  </span>
                )}
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                  Observaciones / N° Boleta (Opcional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="Ej: Boleta física entregada en oficina"
                  value={expForm.observaciones}
                  onChange={(e) => setExpForm({ ...expForm, observaciones: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-900 focus:border-slate-900 outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-black text-xs uppercase tracking-widest"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg disabled:opacity-50"
                >
                  {savingExpense ? 'Guardando...' : editingExpense ? 'Guardar Cambios' : 'Registrar Gasto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NUEVO / EDITAR ABONO MITAD DE SEMANA */}
      {isAbonoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-[36px] shadow-2xl border border-slate-100 overflow-hidden my-auto">
            <div className="p-6 bg-amber-500 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                  <ArrowDownCircle size={22} />
                </div>
                <div>
                  <h2 className="text-lg font-black uppercase tracking-tight">
                    {editingAbono ? 'Editar Abono Mitad de Semana' : 'Nuevo Abono Mitad de Semana'}
                  </h2>
                  <p className="text-[11px] text-amber-100 font-semibold">
                    Se descuenta automáticamente del reembolso final del sábado
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAbonoModalOpen(false)}
                className="p-2 text-amber-100 hover:text-white rounded-xl"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveAbono} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Category Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl">
                <button
                  type="button"
                  onClick={() =>
                    setAbonoForm((prev) => ({
                      ...prev,
                      categoria: 'CHOFER_CAMION',
                      responsable: prev.responsable === 'Gastos Varios' ? '' : prev.responsable
                    }))
                  }
                  className={`py-3 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    abonoForm.categoria === 'CHOFER_CAMION'
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Truck size={15} /> Chofer / Camión
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAbonoForm((prev) => ({
                      ...prev,
                      categoria: 'GASTOS_VARIOS',
                      responsable: prev.responsable || 'Gastos Varios'
                    }))
                  }
                  className={`py-3 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    abonoForm.categoria === 'GASTOS_VARIOS'
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Wallet size={15} /> Gastos Varios
                </button>
              </div>

              <div className={`grid grid-cols-1 ${abonoForm.categoria === 'CHOFER_CAMION' ? 'sm:grid-cols-2' : ''} gap-3`}>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    {abonoForm.categoria === 'CHOFER_CAMION' ? 'Chofer que recibe el abono *' : 'Cuenta / Responsable *'}
                  </label>
                  <input
                    type="text"
                    list={abonoForm.categoria === 'CHOFER_CAMION' ? 'op-drivers-list-abono' : 'op-misc-list-abono'}
                    required
                    maxLength={120}
                    placeholder="Nombre del chofer o cuenta..."
                    value={abonoForm.responsable}
                    onChange={(e) => setAbonoForm({ ...abonoForm, responsable: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-amber-500 outline-none"
                  />
                  <datalist id="op-drivers-list-abono">
                    {responsableGroups
                      .filter((g) => g.categoria === 'CHOFER_CAMION')
                      .map((g) => (
                        <option key={`wk-${g.responsable}`} value={g.responsable}>
                          Gastos esta semana: {formatCLP(g.totalGastos)}
                        </option>
                      ))}
                    {driverSuggestions.map((d) => (
                      <option key={`drv-${d.name}`} value={d.name}>
                        {d.tag}
                      </option>
                    ))}
                  </datalist>
                  <datalist id="op-misc-list-abono">
                    {miscSuggestions.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>

                {abonoForm.categoria === 'CHOFER_CAMION' && (
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                      Camión / Patente (Opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      placeholder="Ej: Camión 1"
                      value={abonoForm.camion}
                      onChange={(e) => setAbonoForm({ ...abonoForm, camion: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-amber-500 outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={abonoForm.fecha}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setAbonoForm({
                        ...abonoForm,
                        fecha: nextDate,
                        semanaPago: nextDate ? getSaturdayForDate(nextDate) : abonoForm.semanaPago
                      });
                    }}
                    className="w-full px-3.5 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-amber-500 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Hora *
                  </label>
                  <input
                    type="time"
                    required
                    value={abonoForm.hora}
                    onChange={(e) => setAbonoForm({ ...abonoForm, hora: e.target.value })}
                    className="w-full px-3.5 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-amber-500 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Monto Abono ($ CLP) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step={1}
                    placeholder="Ej: 30000"
                    value={abonoForm.monto}
                    onChange={(e) => setAbonoForm({ ...abonoForm, monto: e.target.value })}
                    className="w-full px-3.5 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-black text-amber-700 focus:border-amber-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Método de Entrega
                  </label>
                  <select
                    value={abonoForm.metodo}
                    onChange={(e) => setAbonoForm({ ...abonoForm, metodo: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-amber-500 outline-none"
                  >
                    <option value="Transferencia">Transferencia</option>
                    <option value="Efectivo">Efectivo</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                    Sábado de Cierre Asociado
                  </label>
                  <div className="px-4 py-3 bg-amber-50 border-2 border-amber-100 rounded-2xl text-sm font-black text-amber-800">
                    Sábado {formatIsoToChile(abonoForm.semanaPago)}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                  Detalle / Motivo del Abono
                </label>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="Ej: Abono miércoles para combustible y peajes en ruta"
                  value={abonoForm.detalle}
                  onChange={(e) => setAbonoForm({ ...abonoForm, detalle: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 focus:border-amber-500 outline-none"
                />
              </div>

              {/* Live Impact Preview */}
              {abonoResponsablePreview && (
                <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-1.5">
                  <p className="text-[10px] font-black text-amber-400 uppercase tracking-widest">
                    Proyección para Sábado {formatIsoToChile(abonoForm.semanaPago)} ({abonoForm.responsable})
                  </p>
                  <div className="flex justify-between text-xs font-semibold text-slate-300">
                    <span>Gastos acumulados semana:</span>
                    <span className="tabular-nums font-bold">{formatCLP(abonoResponsablePreview.expSum)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-semibold text-amber-300">
                    <span>Abonos acumulados (incluyendo este):</span>
                    <span className="tabular-nums font-bold">
                      -{formatCLP(abonoResponsablePreview.aboSum + (Number(abonoForm.monto) || 0))}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-black pt-1.5 border-t border-white/10">
                    <span>
                      {abonoResponsablePreview.saldoDespues >= 0
                        ? 'Quedaría por reembolsar el sábado:'
                        : 'Saldo a favor empresa (vuelto):'}
                    </span>
                    <span className="text-emerald-400 tabular-nums">
                      {formatCLP(Math.abs(abonoResponsablePreview.saldoDespues))}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAbonoModalOpen(false)}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-black text-xs uppercase tracking-widest"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAbono}
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg disabled:opacity-50"
                >
                  {savingAbono ? 'Guardando...' : editingAbono ? 'Guardar Cambios' : 'Registrar Abono'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR REEMBOLSO DEL SÁBADO */}
      {settlementTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-[36px] shadow-2xl border border-slate-100 overflow-hidden">
            <div className="p-6 bg-emerald-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 size={24} />
                <div>
                  <h3 className="text-base font-black uppercase">Confirmar Reembolso Sábado</h3>
                  <p className="text-xs text-emerald-100 font-semibold">{settlementTarget.title}</p>
                </div>
              </div>
              <button onClick={() => setSettlementTarget(null)} className="p-1 text-emerald-100 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs font-semibold text-slate-500">{settlementTarget.subtitle}</p>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Gastos pendientes:</span>
                  <span className="tabular-nums">{formatCLP(settlementTarget.totalGastosPendientes)}</span>
                </div>
                <div className="flex justify-between text-xs font-bold text-amber-600">
                  <span>Abonos mitad de semana aplicados:</span>
                  <span className="tabular-nums">-{formatCLP(settlementTarget.totalAbonosPendientes)}</span>
                </div>
                <div className="flex justify-between text-base font-black text-slate-900 pt-2 border-t border-slate-200">
                  <span>
                    {settlementTarget.saldoNeto >= 0 ? 'Neto a Reembolsar:' : 'Vuelto a Recibir:'}
                  </span>
                  <span className="text-emerald-600 tabular-nums">
                    {formatCLP(Math.abs(settlementTarget.saldoNeto))}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                  Método de Reembolso
                </label>
                <select
                  value={settlementMetodo}
                  onChange={(e) => setSettlementMetodo(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold text-slate-900 outline-none"
                >
                  <option value="Transferencia">Transferencia</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1 block">
                  Nota de Cierre (Opcional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="Ej: Pagado sábado en efectivo en bodega"
                  value={settlementNota}
                  onChange={(e) => setSettlementNota(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-semibold text-slate-900 outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettlementTarget(null)}
                  className="px-5 py-3 bg-slate-100 text-slate-600 rounded-2xl font-black text-xs uppercase tracking-widest"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={settling}
                  onClick={handleConfirmSettlement}
                  className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg disabled:opacity-50"
                >
                  {settling ? 'Confirmando...' : 'Confirmar Reembolso'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR ELIMINACIÓN */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-[32px] shadow-2xl border border-slate-100 p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="w-11 h-11 bg-red-50 rounded-2xl flex items-center justify-center">
                <Trash2 size={20} />
              </div>
              <div>
                <h3 className="text-base font-black uppercase text-slate-900">
                  Eliminar {deleteTarget.kind === 'expense' ? 'Gasto' : 'Abono'}
                </h3>
                <p className="text-xs font-bold text-red-600">{formatCLP(deleteTarget.amount)}</p>
              </div>
            </div>
            <p className="text-xs font-semibold text-slate-600 break-words">
              ¿Seguro que deseas eliminar <span className="font-black text-slate-900">{deleteTarget.label}</span>? Esta acción actualizará el saldo del sábado automáticamente.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl font-black text-xs uppercase"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black text-xs uppercase disabled:opacity-50"
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
