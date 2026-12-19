import React from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, Download, User, Building, Calendar, DollarSign, CheckCircle2, ShieldCheck } from 'lucide-react';
import { StaffMember, WeeklyPayrollRecord } from '../../types';

interface LiquidacionIndividualModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffMember?: StaffMember;
  record: {
    workerName: string;
    cargo: string;
    semanaInicio: string;
    semanaFin: string;
    fechaPago: string;
    sueldoBasePactado?: number;
    diasTrabajados?: number;
    diasFaltas?: number;
    descuentoFaltas?: number;
    valorDia?: number;
    detalleAsistencia?: {
      diaNombre: string;
      fecha?: string;
      estado: 'COMPLETO' | 'MEDIO_DIA' | 'FALTA' | 'PERMISO_PAGADO';
      valorFraccion: number;
      observacion?: string;
    }[];
    sueldoBase: number;
    comisionesTotal: number;
    comisionesDetalle?: { tipo: string; cantidad: number; subtotal: number }[];
    commissionEntries?: {
      saleId: string;
      saleNumber?: string | number;
      date?: string;
      clientName?: string;
      codigo?: string;
      tipo: string;
      subtotal: number;
    }[];
    extrasTotal: number;
    extrasDetalle?: { tipo: string; descripcion: string; cantidad: number; valorUnitario: number; subtotal: number }[];
    tiktokLivesTotal?: number;
    tiktokLivesCount?: number;
    tiktokLivesDetalle?: { fecha: string; cantidad: number; valorNoche: number; subtotal: number; tema?: string; observacion?: string }[];
    otrosBonosTotal: number;
    totalHaberes: number;
    adelantosTotal: number;
    adelantosDetalle?: { fecha: string; monto: number; motivo?: string }[];
    cuotaPrestamoTotal: number;
    prestamosDetalle?: { loanId: string; montoCuota: number; saldoRestante: number }[];
    otrosDescuentosTotal: number;
    otrosDescuentosDetalle?: { motivo: string; monto: number }[];
    totalDescuentos: number;
    liquidoPagar: number;
    estado: string;
    metodoPago?: string;
    comprobante?: string;
    datosBancarios?: {
      banco?: string;
      tipoCuenta?: string;
      numeroCuenta?: string;
      rut?: string;
    };
  };
}

export default function LiquidacionIndividualModal({
  isOpen,
  onClose,
  staffMember,
  record
}: LiquidacionIndividualModalProps) {
  if (!isOpen) return null;

  const handlePrint = () => {
    const prevTitle = document.title;
    const safeWorker = (record.workerName || 'Trabajador').trim().replace(/\s+/g, '_');
    const safeDate = (record.fechaPago || '').trim().replace(/\s+/g, '_');
    document.title = `Liquidacion_Semanal_${safeWorker}${safeDate ? `_${safeDate}` : ''}`;

    const restoreTitle = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
    setTimeout(restoreTitle, 2000);
  };

  const rut = staffMember?.rut || record.datosBancarios?.rut || 'Sin RUT registrado';
  const banco = staffMember?.banco || record.datosBancarios?.banco || 'No especificado';
  const tipoCuenta = staffMember?.tipoCuenta || record.datosBancarios?.tipoCuenta || 'Cuenta RUT';
  const numeroCuenta = staffMember?.numeroCuenta || record.datosBancarios?.numeroCuenta || 'No especificado';

  const rawDetailCount =
    (record.comisionesDetalle?.length || 0) +
    (record.extrasDetalle?.length || 0) +
    (record.tiktokLivesDetalle?.length || 0) +
    (record.adelantosDetalle?.length || 0) +
    (record.prestamosDetalle?.length || 0) +
    (record.otrosDescuentosDetalle?.length || 0);

  const MAX_PRINT_COMMISSIONS = rawDetailCount > 10 ? 20 : 32;
  const printCommissionEntries = (record.commissionEntries || []).slice(0, MAX_PRINT_COMMISSIONS);
  const remainingCommissionCount = Math.max(0, (record.commissionEntries?.length || 0) - MAX_PRINT_COMMISSIONS);
  const printCommissionCols = printCommissionEntries.length > 16 ? 4 : 3;

  const detailLineCount =
    rawDetailCount +
    (printCommissionEntries.length > 0 ? Math.ceil(printCommissionEntries.length / printCommissionCols) + 2 : 0);

  const isCompactPrint = detailLineCount > 9;
  const isUltraCompactPrint = detailLineCount > 18;
  const tiktokNightsCount =
    record.tiktokLivesCount ||
    record.tiktokLivesDetalle?.reduce((acc, l) => acc + l.cantidad, 0) ||
    1;

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto no-print">
      <div className="bg-white rounded-[32px] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header (No Print) */}
        <div className="p-6 bg-slate-900 text-white flex items-center justify-between no-print border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black">
              MDF
            </div>
            <div>
              <h3 className="text-lg font-black uppercase tracking-tight">Comprobante de Liquidación Semanal</h3>
              <p className="text-xs text-slate-400 font-medium">Trabajador: <span className="text-white font-bold">{record.workerName}</span> ({record.cargo})</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/20 active:scale-95"
            >
              <Printer size={16} /> Imprimir Comprobante
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Body / Printable Document */}
        <div className="flex-1 overflow-y-auto p-6 md:p-10 bg-slate-50 printable-area">
          <div className="bg-white p-8 md:p-12 rounded-[24px] border border-slate-200 shadow-sm print:border-none print:shadow-none print:p-0">
            
            {/* Header Documento */}
            <div className="border-b-2 border-slate-900 pb-6 mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-1 bg-slate-900 text-white text-[11px] font-black tracking-widest rounded-md uppercase">MDF CHILE</span>
                  <span className="text-xs font-bold text-slate-500 tracking-wider">IMPORTADORA & DISTRIBUIDORA</span>
                </div>
                <h1 className="text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tight">Liquidación de Sueldo Semanal</h1>
                <p className="text-xs text-slate-500 font-medium mt-1">Pago correspondiente al día Sábado {record.fechaPago}</p>
              </div>

              <div className="text-right sm:border-l-2 sm:border-slate-100 sm:pl-6">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Semana de Trabajo</p>
                <p className="text-sm font-black text-slate-900">{record.semanaInicio} al {record.semanaFin}</p>
                <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mt-1 flex items-center justify-end gap-1">
                  <CheckCircle2 size={12} /> Pago Semanal: Sábado
                </p>
              </div>
            </div>

            {/* Ficha Empleado y Datos Bancarios */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 bg-slate-50 p-6 rounded-2xl border border-slate-200">
              <div className="space-y-1.5">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Datos del Trabajador</p>
                <p className="text-lg font-black text-slate-900 uppercase">{record.workerName}</p>
                <div className="text-xs text-slate-600 space-y-0.5">
                  <p><span className="font-bold text-slate-500">RUT:</span> {rut}</p>
                  <p><span className="font-bold text-slate-500">Cargo / Función:</span> {record.cargo}</p>
                  {staffMember?.telefono && <p><span className="font-bold text-slate-500">Teléfono:</span> {staffMember.telefono}</p>}
                </div>
              </div>

              <div className="space-y-1.5 md:border-l md:border-slate-200 md:pl-6">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Modalidad de Pago & Cuenta</p>
                <div className="text-xs text-slate-700 space-y-1">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Building size={14} className="text-slate-400" />
                    {banco}
                  </p>
                  <p><span className="font-bold text-slate-500">Tipo de Cuenta:</span> {tipoCuenta}</p>
                  <p><span className="font-bold text-slate-500">N° de Cuenta:</span> <span className="font-mono font-bold text-slate-900">{numeroCuenta}</span></p>
                  <p><span className="font-bold text-slate-500">Estado Pago:</span> <span className="font-black text-emerald-700 uppercase">{record.estado}</span> {record.comprobante && `(Comp: ${record.comprobante})`}</p>
                </div>
              </div>
            </div>

            {/* Tablas Haberes y Descuentos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
              
              {/* HABERES */}
              <div className="border border-emerald-200 rounded-2xl p-5 bg-emerald-50/30">
                <div className="flex items-center justify-between border-b border-emerald-200 pb-3 mb-4">
                  <h4 className="text-xs font-black text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    1. Haberes e Ingresos Semanales
                  </h4>
                  <span className="text-[10px] font-black text-emerald-700 uppercase">Monto</span>
                </div>

                <div className="space-y-3 text-xs">
                  {/* Sueldo Base y Asistencia */}
                  <div className="py-2 border-b border-slate-100">
                    <div className="flex justify-between items-center font-medium text-slate-700">
                      <div>
                        <span className="font-bold text-slate-800">Sueldo Base Semanal</span>
                        {record.diasTrabajados !== undefined && (
                          <span className="ml-2 px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded text-[10px] font-black">
                            {record.diasTrabajados} / 6 días
                          </span>
                        )}
                      </div>
                      <span className="font-black text-slate-900">${record.sueldoBase.toLocaleString('es-CL')}</span>
                    </div>

                    {/* Desglose si hubo faltas o cálculo diario */}
                    {record.sueldoBasePactado && record.sueldoBasePactado > 0 && (
                      <div className="mt-1.5 pl-3 space-y-0.5 text-[10px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                        <div className="flex justify-between">
                          <span>• Sueldo pactado (6 días completos):</span>
                          <span className="font-semibold text-slate-700">${record.sueldoBasePactado.toLocaleString('es-CL')}</span>
                        </div>
                        {record.valorDia ? (
                          <div className="flex justify-between">
                            <span>• Valor día pactado (1/6):</span>
                            <span>${record.valorDia.toLocaleString('es-CL')}</span>
                          </div>
                        ) : null}
                        {(record.descuentoFaltas || 0) > 0 && (
                          <div className="flex justify-between text-rose-600 font-bold">
                            <span>• Descuento por {record.diasFaltas || 0} día(s) no trabajado(s):</span>
                            <span>-${(record.descuentoFaltas || 0).toLocaleString('es-CL')}</span>
                          </div>
                        )}
                        {record.detalleAsistencia && record.detalleAsistencia.length > 0 && (
                          <div className="mt-1 pt-1 border-t border-slate-200 flex flex-wrap gap-1">
                            {record.detalleAsistencia.map((d, i) => (
                              <span
                                key={i}
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                  d.estado === 'COMPLETO' || d.estado === 'PERMISO_PAGADO'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : d.estado === 'MEDIO_DIA'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {d.diaNombre.slice(0, 2)}: {d.valorFraccion === 1 ? '1.0' : d.valorFraccion === 0.5 ? '0.5' : 'Falta'}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Comisiones */}
                  {record.comisionesTotal > 0 && (
                    <div className="py-2 border-b border-slate-100">
                      <div className="flex justify-between items-center font-medium text-slate-700 mb-1">
                        <span className="font-bold text-slate-800">Comisiones por Ventas</span>
                        <span className="font-black text-slate-900">${record.comisionesTotal.toLocaleString('es-CL')}</span>
                      </div>
                      {record.comisionesDetalle && record.comisionesDetalle.map((c, i) => (
                        <div key={i} className="flex justify-between items-center text-[10px] text-slate-600 pl-3">
                          <span>• {c.tipo} (x{c.cantidad})</span>
                          <span className="font-semibold text-slate-900">${c.subtotal.toLocaleString('es-CL')}</span>
                        </div>
                      ))}

                      {/* Detalle Ticket / Fardo */}
                      {record.commissionEntries && record.commissionEntries.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-slate-100 pl-2">
                          <p className="text-[9px] font-black uppercase tracking-wider text-slate-400 mb-1">
                            Detalle Ítems / Ventas Registradas ({record.commissionEntries.length}):
                          </p>
                          <div className="max-h-36 overflow-y-auto space-y-1 pr-1 text-[10px] print:max-h-none">
                            {record.commissionEntries.map((entry, idx) => (
                              <div key={idx} className="flex justify-between items-center text-slate-600 bg-slate-50 px-2 py-0.5 rounded">
                                <span className="truncate max-w-[200px]">
                                  <strong className="font-mono text-slate-800">{entry.codigo || 'S/C'}</strong> {entry.saleNumber ? `#${entry.saleNumber}` : ''} ({entry.tipo})
                                </span>
                                <span className="font-mono font-bold text-slate-900">
                                  +${entry.subtotal.toLocaleString('es-CL')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Extras / Cargas / Descargas */}
                  {record.extrasTotal > 0 && (
                    <div className="py-1.5 border-b border-slate-100">
                      <div className="flex justify-between items-center font-medium text-slate-700 mb-1">
                        <span>Descargas, Cargas y Trabajos Extras</span>
                        <span className="font-black text-slate-900">${record.extrasTotal.toLocaleString('es-CL')}</span>
                      </div>
                      {record.extrasDetalle && record.extrasDetalle.map((e, i) => (
                        <div key={i} className="flex justify-between items-center text-[10px] text-slate-500 pl-3">
                          <span>• {e.descripcion || e.tipo} (x{e.cantidad} @ ${e.valorUnitario?.toLocaleString('es-CL')})</span>
                          <span>${e.subtotal.toLocaleString('es-CL')}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Lives de TikTok Nocturnos */}
                  {record.tiktokLivesTotal && record.tiktokLivesTotal > 0 ? (
                    <div className="py-2 border-b border-slate-100 bg-rose-50/60 p-3 rounded-xl border border-rose-200/80">
                      <div className="flex justify-between items-center font-medium text-slate-800 mb-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                          <span className="font-black text-rose-950">Lives de TikTok Nocturnos</span>
                          <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded-md text-[10px] font-black">
                            {record.tiktokLivesCount || record.tiktokLivesDetalle?.reduce((acc, l) => acc + l.cantidad, 0) || 1} noche(s)
                          </span>
                        </div>
                        <span className="font-black text-rose-700 font-mono text-sm">
                          +${record.tiktokLivesTotal.toLocaleString('es-CL')}
                        </span>
                      </div>

                      {record.tiktokLivesDetalle && record.tiktokLivesDetalle.length > 0 && (
                        <div className="mt-1.5 space-y-1 pl-1">
                          {record.tiktokLivesDetalle.map((l, i) => (
                            <div key={i} className="flex justify-between items-center text-[10px] text-slate-600 bg-white/90 px-2.5 py-1 rounded-lg border border-rose-100 shadow-xs">
                              <span className="truncate max-w-[260px]">
                                • <strong className="text-slate-800">{l.fecha}</strong>: {l.tema || 'Live TikTok'} ({l.cantidad} noche a ${l.valorNoche?.toLocaleString('es-CL')})
                                {l.observacion && <span className="text-slate-400 italic ml-1">({l.observacion})</span>}
                              </span>
                              <span className="font-mono font-bold text-rose-800 shrink-0 ml-2">
                                +${l.subtotal.toLocaleString('es-CL')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}

                  {/* Otros Bonos */}
                  {record.otrosBonosTotal > 0 && (
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
                      <span className="font-medium text-slate-700">Bonos Adicionales / Metas</span>
                      <span className="font-black text-slate-900">${record.otrosBonosTotal.toLocaleString('es-CL')}</span>
                    </div>
                  )}

                  {/* Total Haberes */}
                  <div className="pt-3 flex justify-between items-center font-black text-sm text-emerald-950 border-t border-emerald-200">
                    <span className="uppercase">Total Haberes Brutos</span>
                    <span className="text-base text-emerald-700">${record.totalHaberes.toLocaleString('es-CL')}</span>
                  </div>
                </div>
              </div>

              {/* DESCUENTOS */}
              <div className="border border-red-200 rounded-2xl p-5 bg-red-50/30">
                <div className="flex items-center justify-between border-b border-red-200 pb-3 mb-4">
                  <h4 className="text-xs font-black text-red-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    2. Descuentos y Retenciones
                  </h4>
                  <span className="text-[10px] font-black text-red-700 uppercase">Monto</span>
                </div>

                <div className="space-y-3 text-xs">
                  {/* Adelantos de la semana */}
                  {record.adelantosTotal > 0 ? (
                    <div className="py-1.5 border-b border-slate-100">
                      <div className="flex justify-between items-center font-medium text-slate-700 mb-1">
                        <span>Adelantos Solicitados en la Semana</span>
                        <span className="font-black text-red-600">-${record.adelantosTotal.toLocaleString('es-CL')}</span>
                      </div>
                      {record.adelantosDetalle && record.adelantosDetalle.map((a, i) => (
                        <div key={i} className="flex justify-between items-center text-[10px] text-slate-500 pl-3">
                          <span>• {a.fecha}: {a.motivo || 'Anticipo'}</span>
                          <span className="text-red-500">-${a.monto.toLocaleString('es-CL')}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100 text-slate-400">
                      <span>Adelantos de la Semana</span>
                      <span>$0</span>
                    </div>
                  )}

                  {/* Cuotas de Préstamo */}
                  {record.cuotaPrestamoTotal > 0 ? (
                    <div className="py-1.5 border-b border-slate-100">
                      <div className="flex justify-between items-center font-medium text-slate-700 mb-1">
                        <span>Amortización Préstamo de Personal</span>
                        <span className="font-black text-red-600">-${record.cuotaPrestamoTotal.toLocaleString('es-CL')}</span>
                      </div>
                      {record.prestamosDetalle && record.prestamosDetalle.map((p, i) => (
                        <div key={i} className="flex justify-between items-center text-[10px] text-slate-500 pl-3">
                          <span>• Cuota de Préstamo (Saldo restante: ${p.saldoRestante.toLocaleString('es-CL')})</span>
                          <span className="text-red-500">-${p.montoCuota.toLocaleString('es-CL')}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100 text-slate-400">
                      <span>Cuota de Préstamos</span>
                      <span>$0</span>
                    </div>
                  )}

                  {/* Otros Descuentos */}
                  {record.otrosDescuentosTotal > 0 ? (
                    <div className="py-1.5 border-b border-slate-100">
                      <div className="flex justify-between items-center font-medium text-slate-700 mb-1">
                        <span>Descuentos Manuales / Ajustes</span>
                        <span className="font-black text-red-600">-${record.otrosDescuentosTotal.toLocaleString('es-CL')}</span>
                      </div>
                      {record.otrosDescuentosDetalle && record.otrosDescuentosDetalle.map((o: any, i: number) => (
                        <div key={i} className="flex justify-between items-center text-[10px] text-slate-500 pl-3">
                          <span>• {o.fecha ? `${o.fecha}: ` : ''}{o.motivo}</span>
                          <span className="text-red-500 font-bold">-${o.monto.toLocaleString('es-CL')}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex justify-between items-center py-1.5 border-b border-slate-100 text-slate-400">
                      <span>Descuentos Manuales</span>
                      <span>$0</span>
                    </div>
                  )}

                  {/* Total Descuentos */}
                  <div className="pt-3 flex justify-between items-center font-black text-sm text-red-950 border-t border-red-200">
                    <span className="uppercase">Total Descuentos</span>
                    <span className="text-base text-red-600">-${record.totalDescuentos.toLocaleString('es-CL')}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* TOTAL LÍQUIDO A PAGAR */}
            <div className="bg-slate-900 text-white rounded-2xl p-6 mb-10 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-1">Alcance Líquido a Pagar este Sábado</p>
                <h2 className="text-3xl md:text-4xl font-black tracking-tight">${record.liquidoPagar.toLocaleString('es-CL')} <span className="text-sm font-normal text-slate-400">CLP</span></h2>
                <p className="text-[11px] text-slate-400 font-medium">Son: {record.liquidoPagar.toLocaleString('es-CL')} pesos chilenos</p>
              </div>

              <div className="text-right bg-slate-800/80 px-5 py-3 rounded-xl border border-slate-700">
                <p className="text-[9px] font-black text-slate-400 uppercase">Medio de Pago</p>
                <p className="text-sm font-black text-white">{record.metodoPago || 'Transferencia Bancaria'}</p>
                <p className="text-[10px] text-emerald-400 font-bold uppercase mt-0.5">Sábado {record.fechaPago}</p>
              </div>
            </div>

            {/* Declaración de conformidad y Firmas */}
            <div className="border-t-2 border-slate-200 pt-8 mt-12">
              <p className="text-[10px] text-slate-500 italic text-justify leading-relaxed mb-12">
                "Certifico que he recibido a mi entera y total satisfacción de parte de MDF la suma líquida indicada precedentemente, correspondiente a mi remuneración semanal y trabajos extraordinarios pactados, no teniendo cargo ni reclamo alguno que formular al respecto."
              </p>

              <div className="grid grid-cols-2 gap-12 text-center">
                <div>
                  <div className="w-48 mx-auto border-t-2 border-slate-900 pt-2">
                    <p className="text-xs font-black text-slate-900 uppercase">{record.workerName}</p>
                    <p className="text-[10px] text-slate-500 font-bold">RUT: {rut}</p>
                    <p className="text-[9px] text-slate-400 uppercase tracking-widest mt-1">Firma Trabajador</p>
                  </div>
                </div>

                <div>
                  <div className="w-48 mx-auto border-t-2 border-slate-900 pt-2">
                    <p className="text-xs font-black text-slate-900 uppercase">CUADERNO MDF</p>
                    <p className="text-[10px] text-slate-500 font-bold">Administración / Pagos</p>
                    <p className="text-[9px] text-slate-400 uppercase tracking-widest mt-1">Firma / Timbre Empleador</p>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>

    {typeof document !== 'undefined' && createPortal(
      <div className="liquidacion-print-portal">
        <style>{`
          .liquidacion-print-portal {
            display: none;
          }

          @media print {
            @page {
              size: letter portrait;
              margin: 9mm 11mm;
            }

            html, body {
              margin: 0 !important;
              padding: 0 !important;
              width: 100% !important;
              height: auto !important;
              min-height: 0 !important;
              max-height: none !important;
              overflow: visible !important;
              background: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }

            #root,
            body > *:not(.liquidacion-print-portal) {
              display: none !important;
            }

            .liquidacion-print-portal {
              display: block !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              color: #0f172a !important;
              font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif !important;
              font-size: 9pt !important;
              line-height: 1.32 !important;
            }

            .liq-doc {
              width: 100%;
              box-sizing: border-box;
              color: #0f172a;
              background: #ffffff;
            }

            .liq-doc * {
              box-sizing: border-box;
            }

            .liq-num {
              font-variant-numeric: tabular-nums;
              font-feature-settings: "tnum" 1;
              white-space: nowrap;
            }

            /* Header */
            .liq-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 12px;
              padding-bottom: 8px;
              margin-bottom: 10px;
              border-bottom: 2px solid #0f172a;
            }

            .liq-brand-row {
              display: flex;
              align-items: center;
              gap: 7px;
              margin-bottom: 3px;
            }

            .liq-brand-tag {
              display: inline-block;
              padding: 2px 7px;
              border: 1.5px solid #0f172a;
              font-size: 8pt;
              font-weight: 800;
              letter-spacing: 0.08em;
              text-transform: uppercase;
              color: #0f172a;
            }

            .liq-brand-sub {
              font-size: 7.5pt;
              font-weight: 700;
              letter-spacing: 0.06em;
              text-transform: uppercase;
              color: #475569;
            }

            .liq-title {
              margin: 0;
              font-size: 15.5pt;
              font-weight: 900;
              letter-spacing: -0.01em;
              text-transform: uppercase;
              color: #0f172a;
              line-height: 1.15;
            }

            .liq-subtitle {
              margin: 2px 0 0 0;
              font-size: 8.5pt;
              color: #475569;
              font-weight: 500;
            }

            .liq-meta-box {
              border: 1px solid #cbd5e1;
              background: #f8fafc;
              padding: 6px 10px;
              border-radius: 4px;
              min-width: 190px;
              text-align: right;
            }

            .liq-meta-label {
              font-size: 6.8pt;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.07em;
              color: #64748b;
              margin: 0;
            }

            .liq-meta-value {
              font-size: 9pt;
              font-weight: 800;
              color: #0f172a;
              margin: 1px 0 3px 0;
            }

            .liq-meta-status {
              font-size: 7.5pt;
              font-weight: 800;
              text-transform: uppercase;
              color: #047857;
              margin: 0;
            }

            /* Worker & Bank Info */
            .liq-info-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              border: 1px solid #cbd5e1;
              border-radius: 4px;
              margin-bottom: 10px;
              background: #f8fafc;
            }

            .liq-info-col {
              padding: 7px 11px;
            }

            .liq-info-col + .liq-info-col {
              border-left: 1px solid #cbd5e1;
            }

            .liq-section-kicker {
              font-size: 6.8pt;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.08em;
              color: #64748b;
              margin: 0 0 3px 0;
            }

            .liq-worker-name {
              font-size: 11pt;
              font-weight: 900;
              text-transform: uppercase;
              color: #0f172a;
              margin: 0 0 3px 0;
              line-height: 1.15;
            }

            .liq-info-table {
              width: 100%;
              border-collapse: collapse;
              font-size: 8.2pt;
            }

            .liq-info-table td {
              padding: 1px 0;
              vertical-align: top;
            }

            .liq-info-key {
              color: #475569;
              font-weight: 700;
              width: 96px;
              white-space: nowrap;
            }

            .liq-info-val {
              color: #0f172a;
              font-weight: 600;
            }

            .liq-mono {
              font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
              font-weight: 700;
            }

            /* Main 2-column Earnings / Deductions */
            .liq-columns {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 10px;
              margin-bottom: 10px;
              align-items: stretch;
            }

            .liq-panel {
              border: 1px solid #94a3b8;
              border-radius: 4px;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              overflow: hidden;
            }

            .liq-panel-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 5px 9px;
              border-bottom: 1px solid #94a3b8;
              font-size: 7.8pt;
              font-weight: 900;
              text-transform: uppercase;
              letter-spacing: 0.05em;
            }

            .liq-panel-header--haberes {
              background: #ecfdf5;
              color: #064e3b;
            }

            .liq-panel-header--descuentos {
              background: #fef2f2;
              color: #7f1d1d;
            }

            .liq-panel-body {
              padding: 6px 9px;
              flex: 1;
            }

            .liq-item {
              padding: 4px 0;
              border-bottom: 1px solid #e2e8f0;
            }

            .liq-item:last-child {
              border-bottom: none;
            }

            .liq-item-row {
              display: flex;
              justify-content: space-between;
              align-items: baseline;
              gap: 8px;
              font-size: 8.5pt;
            }

            .liq-item-title {
              font-weight: 700;
              color: #0f172a;
            }

            .liq-item-muted {
              font-weight: 500;
              color: #64748b;
            }

            .liq-item-amount {
              font-weight: 800;
              color: #0f172a;
            }

            .liq-item-amount--neg {
              font-weight: 800;
              color: #b91c1c;
            }

            .liq-badge {
              display: inline-block;
              margin-left: 5px;
              padding: 0.5px 5px;
              border: 1px solid #cbd5e1;
              border-radius: 3px;
              background: #f1f5f9;
              font-size: 7pt;
              font-weight: 800;
              color: #1e293b;
            }

            .liq-sublist {
              margin-top: 3px;
              padding-left: 8px;
              border-left: 1.5px solid #e2e8f0;
            }

            .liq-subrow {
              display: flex;
              justify-content: space-between;
              align-items: baseline;
              gap: 6px;
              font-size: 7.4pt;
              color: #475569;
              padding: 1px 0;
            }

            .liq-subrow--danger {
              color: #b91c1c;
              font-weight: 700;
            }

            .liq-att-strip {
              display: flex;
              flex-wrap: wrap;
              gap: 3px;
              margin-top: 3px;
            }

            .liq-att-chip {
              font-size: 6.8pt;
              font-weight: 700;
              padding: 1px 4px;
              border-radius: 2px;
              border: 1px solid #cbd5e1;
              background: #ffffff;
              color: #0f172a;
            }

            .liq-att-chip--miss {
              border-color: #fca5a5;
              background: #fef2f2;
              color: #991b1b;
            }

            .liq-att-chip--half {
              border-color: #fcd34d;
              background: #fffbeb;
              color: #92400e;
            }

            .liq-panel-footer {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 6px 9px;
              border-top: 1.5px solid #0f172a;
              font-size: 8.8pt;
              font-weight: 900;
              text-transform: uppercase;
            }

            .liq-panel-footer--haberes {
              background: #f0fdf4;
              color: #064e3b;
            }

            .liq-panel-footer--descuentos {
              background: #fef2f2;
              color: #991b1b;
            }

            /* Optional Compact Commission Items Table */
            .liq-comm-box {
              border: 1px solid #cbd5e1;
              border-radius: 4px;
              margin-bottom: 10px;
              overflow: hidden;
            }

            .liq-comm-header {
              background: #f8fafc;
              border-bottom: 1px solid #cbd5e1;
              padding: 4px 9px;
              font-size: 7.2pt;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.06em;
              color: #334155;
              display: flex;
              justify-content: space-between;
            }

            .liq-comm-grid {
              display: grid;
              gap: 3px 8px;
              padding: 5px 9px;
            }

            .liq-comm-cell {
              display: flex;
              justify-content: space-between;
              align-items: baseline;
              gap: 4px;
              font-size: 7pt;
              color: #334155;
              border-bottom: 1px dotted #e2e8f0;
              padding-bottom: 1.5px;
              overflow: hidden;
            }

            .liq-comm-cell-label {
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }

            .liq-comm-note {
              padding: 3px 9px 5px 9px;
              font-size: 7pt;
              font-style: italic;
              color: #64748b;
              border-top: 1px solid #f1f5f9;
            }

            /* Net Payable Summary Bar */
            .liq-net-box {
              display: flex;
              justify-content: space-between;
              align-items: center;
              gap: 14px;
              border: 2px solid #0f172a;
              border-left: 6px solid #0f172a;
              border-radius: 4px;
              padding: 9px 13px;
              margin-bottom: 11px;
              background: #f8fafc;
            }

            .liq-net-kicker {
              font-size: 7.4pt;
              font-weight: 900;
              text-transform: uppercase;
              letter-spacing: 0.08em;
              color: #0f172a;
              margin: 0 0 2px 0;
            }

            .liq-net-formula {
              font-size: 7.8pt;
              color: #475569;
              margin: 0;
            }

            .liq-net-words {
              font-size: 7.8pt;
              color: #334155;
              font-weight: 600;
              margin: 2px 0 0 0;
            }

            .liq-net-right {
              text-align: right;
              flex-shrink: 0;
            }

            .liq-net-amount {
              font-size: 19pt;
              font-weight: 900;
              color: #0f172a;
              letter-spacing: -0.02em;
              line-height: 1.05;
              margin: 0;
            }

            .liq-net-currency {
              font-size: 9pt;
              font-weight: 700;
              color: #475569;
              margin-left: 3px;
            }

            .liq-net-method {
              font-size: 7.5pt;
              font-weight: 700;
              color: #334155;
              margin: 2px 0 0 0;
            }

            /* Conformity & Signatures */
            .liq-sign-section {
              border-top: 1px solid #cbd5e1;
              padding-top: 8px;
              page-break-inside: avoid;
              break-inside: avoid;
            }

            .liq-declaration {
              font-size: 7.6pt;
              color: #334155;
              font-style: italic;
              text-align: justify;
              line-height: 1.38;
              margin: 0 0 28px 0;
            }

            .liq-signatures {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 44px;
              text-align: center;
              padding: 0 18px;
            }

            .liq-sign-line {
              border-top: 1.5px solid #0f172a;
              padding-top: 4px;
            }

            .liq-sign-name {
              font-size: 8.5pt;
              font-weight: 900;
              text-transform: uppercase;
              color: #0f172a;
              margin: 0;
            }

            .liq-sign-sub {
              font-size: 7.5pt;
              font-weight: 600;
              color: #475569;
              margin: 1px 0 0 0;
            }

            .liq-sign-role {
              font-size: 6.8pt;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.08em;
              color: #64748b;
              margin: 2px 0 0 0;
            }

            .liq-footer-note {
              margin-top: 10px;
              padding-top: 5px;
              border-top: 1px dotted #cbd5e1;
              display: flex;
              justify-content: space-between;
              font-size: 6.8pt;
              color: #64748b;
            }

            /* Automatic Compact Density Mode for high item counts */
            .liq-doc--compact .liq-header {
              padding-bottom: 6px;
              margin-bottom: 7px;
            }
            .liq-doc--compact .liq-title {
              font-size: 14pt;
            }
            .liq-doc--compact .liq-info-grid,
            .liq-doc--compact .liq-columns,
            .liq-doc--compact .liq-comm-box,
            .liq-doc--compact .liq-net-box {
              margin-bottom: 7px;
            }
            .liq-doc--compact .liq-info-col {
              padding: 5px 9px;
            }
            .liq-doc--compact .liq-panel-body {
              padding: 4px 8px;
            }
            .liq-doc--compact .liq-item {
              padding: 2.5px 0;
            }
            .liq-doc--compact .liq-item-row {
              font-size: 8pt;
            }
            .liq-doc--compact .liq-subrow {
              font-size: 7pt;
            }
            .liq-doc--compact .liq-net-box {
              padding: 7px 11px;
            }
            .liq-doc--compact .liq-net-amount {
              font-size: 16.5pt;
            }
            .liq-doc--compact .liq-declaration {
              margin-bottom: 20px;
              font-size: 7.2pt;
            }
            .liq-doc--compact .liq-footer-note {
              margin-top: 7px;
            }

            /* Ultra-compact mode for unusually dense weeks */
            .liq-doc--ultra {
              font-size: 8pt !important;
              line-height: 1.22 !important;
            }
            .liq-doc--ultra .liq-title {
              font-size: 13pt;
            }
            .liq-doc--ultra .liq-info-grid,
            .liq-doc--ultra .liq-columns,
            .liq-doc--ultra .liq-comm-box,
            .liq-doc--ultra .liq-net-box {
              margin-bottom: 5px;
            }
            .liq-doc--ultra .liq-item {
              padding: 1.8px 0;
            }
            .liq-doc--ultra .liq-item-row {
              font-size: 7.5pt;
            }
            .liq-doc--ultra .liq-subrow {
              font-size: 6.6pt;
            }
            .liq-doc--ultra .liq-declaration {
              margin-bottom: 14px;
              font-size: 6.8pt;
            }
          }
        `}</style>

        <div className={`liq-doc ${isCompactPrint ? 'liq-doc--compact' : ''} ${isUltraCompactPrint ? 'liq-doc--ultra' : ''}`}>
          {/* Encabezado Formal */}
          <div className="liq-header">
            <div>
              <div className="liq-brand-row">
                <span className="liq-brand-tag">MDF CHILE</span>
                <span className="liq-brand-sub">Importadora &amp; Distribuidora</span>
              </div>
              <h1 className="liq-title">Liquidación de Sueldo Semanal</h1>
              <p className="liq-subtitle">
                Comprobante Oficial de Remuneración · Pago correspondiente al día Sábado {record.fechaPago}
              </p>
            </div>

            <div className="liq-meta-box">
              <p className="liq-meta-label">Período de Trabajo</p>
              <p className="liq-meta-value">{record.semanaInicio} al {record.semanaFin}</p>
              <p className="liq-meta-status">
                Estado: {record.estado}{record.comprobante ? ` · Comp: ${record.comprobante}` : ''}
              </p>
            </div>
          </div>

          {/* Ficha Trabajador & Modalidad de Pago */}
          <div className="liq-info-grid">
            <div className="liq-info-col">
              <p className="liq-section-kicker">Datos del Trabajador</p>
              <p className="liq-worker-name">{record.workerName}</p>
              <table className="liq-info-table">
                <tbody>
                  <tr>
                    <td className="liq-info-key">RUT:</td>
                    <td className="liq-info-val liq-mono">{rut}</td>
                  </tr>
                  <tr>
                    <td className="liq-info-key">Cargo / Función:</td>
                    <td className="liq-info-val">{record.cargo}</td>
                  </tr>
                  {staffMember?.telefono && (
                    <tr>
                      <td className="liq-info-key">Teléfono:</td>
                      <td className="liq-info-val">{staffMember.telefono}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="liq-info-col">
              <p className="liq-section-kicker">Modalidad de Pago y Cuenta Bancaria</p>
              <table className="liq-info-table">
                <tbody>
                  <tr>
                    <td className="liq-info-key">Banco:</td>
                    <td className="liq-info-val">{banco}</td>
                  </tr>
                  <tr>
                    <td className="liq-info-key">Tipo de Cuenta:</td>
                    <td className="liq-info-val">{tipoCuenta}</td>
                  </tr>
                  <tr>
                    <td className="liq-info-key">N° de Cuenta:</td>
                    <td className="liq-info-val liq-mono">{numeroCuenta}</td>
                  </tr>
                  <tr>
                    <td className="liq-info-key">Medio de Pago:</td>
                    <td className="liq-info-val">{record.metodoPago || 'Transferencia Bancaria'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Cuerpo Principal: Haberes y Descuentos Lado a Lado */}
          <div className="liq-columns">
            {/* 1. HABERES */}
            <div className="liq-panel">
              <div>
                <div className="liq-panel-header liq-panel-header--haberes">
                  <span>1. Haberes e Ingresos Semanales</span>
                  <span>Monto</span>
                </div>

                <div className="liq-panel-body">
                  {/* Sueldo Base */}
                  <div className="liq-item">
                    <div className="liq-item-row">
                      <span className="liq-item-title">
                        Sueldo Base Semanal
                        {record.diasTrabajados !== undefined && (
                          <span className="liq-badge">{record.diasTrabajados} / 6 días</span>
                        )}
                      </span>
                      <span className="liq-item-amount liq-num">
                        ${record.sueldoBase.toLocaleString('es-CL')}
                      </span>
                    </div>

                    {record.sueldoBasePactado && record.sueldoBasePactado > 0 ? (
                      <div className="liq-sublist">
                        <div className="liq-subrow">
                          <span>
                            Pactado (6 días): ${record.sueldoBasePactado.toLocaleString('es-CL')}
                            {record.valorDia ? ` · Valor día: $${record.valorDia.toLocaleString('es-CL')}` : ''}
                          </span>
                        </div>
                        {(record.descuentoFaltas || 0) > 0 && (
                          <div className="liq-subrow liq-subrow--danger">
                            <span>Descuento {record.diasFaltas || 0} día(s) no trabajado(s)</span>
                            <span className="liq-num">-${(record.descuentoFaltas || 0).toLocaleString('es-CL')}</span>
                          </div>
                        )}
                        {record.detalleAsistencia && record.detalleAsistencia.length > 0 && (
                          <div className="liq-att-strip">
                            {record.detalleAsistencia.map((d, i) => (
                              <span
                                key={i}
                                className={`liq-att-chip ${
                                  d.estado === 'MEDIO_DIA'
                                    ? 'liq-att-chip--half'
                                    : d.estado === 'FALTA'
                                    ? 'liq-att-chip--miss'
                                    : ''
                                }`}
                              >
                                {d.diaNombre.slice(0, 2)}: {d.valorFraccion === 1 ? '1.0' : d.valorFraccion === 0.5 ? '0.5' : 'Falta'}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {/* Comisiones */}
                  {record.comisionesTotal > 0 && (
                    <div className="liq-item">
                      <div className="liq-item-row">
                        <span className="liq-item-title">Comisiones por Ventas</span>
                        <span className="liq-item-amount liq-num">
                          ${record.comisionesTotal.toLocaleString('es-CL')}
                        </span>
                      </div>
                      {record.comisionesDetalle && record.comisionesDetalle.length > 0 && (
                        <div className="liq-sublist">
                          {record.comisionesDetalle.map((c, i) => (
                            <div key={i} className="liq-subrow">
                              <span>• {c.tipo} (x{c.cantidad})</span>
                              <span className="liq-num">${c.subtotal.toLocaleString('es-CL')}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Extras */}
                  {record.extrasTotal > 0 && (
                    <div className="liq-item">
                      <div className="liq-item-row">
                        <span className="liq-item-title">Descargas, Cargas y Extras</span>
                        <span className="liq-item-amount liq-num">
                          ${record.extrasTotal.toLocaleString('es-CL')}
                        </span>
                      </div>
                      {record.extrasDetalle && record.extrasDetalle.length > 0 && (
                        <div className="liq-sublist">
                          {record.extrasDetalle.map((e, i) => (
                            <div key={i} className="liq-subrow">
                              <span>• {e.descripcion || e.tipo} (x{e.cantidad} @ ${e.valorUnitario?.toLocaleString('es-CL')})</span>
                              <span className="liq-num">${e.subtotal.toLocaleString('es-CL')}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TikTok Lives */}
                  {record.tiktokLivesTotal && record.tiktokLivesTotal > 0 ? (
                    <div className="liq-item">
                      <div className="liq-item-row">
                        <span className="liq-item-title">
                          Lives de TikTok Nocturnos
                          <span className="liq-badge">{tiktokNightsCount} noche(s)</span>
                        </span>
                        <span className="liq-item-amount liq-num">
                          ${record.tiktokLivesTotal.toLocaleString('es-CL')}
                        </span>
                      </div>
                      {record.tiktokLivesDetalle && record.tiktokLivesDetalle.length > 0 && (
                        <div className="liq-sublist">
                          {record.tiktokLivesDetalle.map((l, i) => (
                            <div key={i} className="liq-subrow">
                              <span>
                                • {l.fecha}: {l.tema || 'Live TikTok'} ({l.cantidad}n @ ${l.valorNoche?.toLocaleString('es-CL')})
                                {l.observacion ? ` · ${l.observacion}` : ''}
                              </span>
                              <span className="liq-num">${l.subtotal.toLocaleString('es-CL')}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}

                  {/* Otros Bonos */}
                  {record.otrosBonosTotal > 0 && (
                    <div className="liq-item">
                      <div className="liq-item-row">
                        <span className="liq-item-title">Bonos Adicionales / Metas</span>
                        <span className="liq-item-amount liq-num">
                          ${record.otrosBonosTotal.toLocaleString('es-CL')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="liq-panel-footer liq-panel-footer--haberes">
                <span>Total Haberes Brutos</span>
                <span className="liq-num">${record.totalHaberes.toLocaleString('es-CL')}</span>
              </div>
            </div>

            {/* 2. DESCUENTOS */}
            <div className="liq-panel">
              <div>
                <div className="liq-panel-header liq-panel-header--descuentos">
                  <span>2. Descuentos y Retenciones</span>
                  <span>Monto</span>
                </div>

                <div className="liq-panel-body">
                  {/* Adelantos */}
                  <div className="liq-item">
                    <div className="liq-item-row">
                      <span className={record.adelantosTotal > 0 ? 'liq-item-title' : 'liq-item-muted'}>
                        Adelantos de la Semana
                      </span>
                      <span className={record.adelantosTotal > 0 ? 'liq-item-amount--neg liq-num' : 'liq-item-muted liq-num'}>
                        {record.adelantosTotal > 0 ? `-$${record.adelantosTotal.toLocaleString('es-CL')}` : '$0'}
                      </span>
                    </div>
                    {record.adelantosTotal > 0 && record.adelantosDetalle && record.adelantosDetalle.length > 0 && (
                      <div className="liq-sublist">
                        {record.adelantosDetalle.map((a, i) => (
                          <div key={i} className="liq-subrow">
                            <span>• {a.fecha}: {a.motivo || 'Anticipo'}</span>
                            <span className="liq-num">-${a.monto.toLocaleString('es-CL')}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Préstamos */}
                  <div className="liq-item">
                    <div className="liq-item-row">
                      <span className={record.cuotaPrestamoTotal > 0 ? 'liq-item-title' : 'liq-item-muted'}>
                        Cuota Préstamo de Personal
                      </span>
                      <span className={record.cuotaPrestamoTotal > 0 ? 'liq-item-amount--neg liq-num' : 'liq-item-muted liq-num'}>
                        {record.cuotaPrestamoTotal > 0 ? `-$${record.cuotaPrestamoTotal.toLocaleString('es-CL')}` : '$0'}
                      </span>
                    </div>
                    {record.cuotaPrestamoTotal > 0 && record.prestamosDetalle && record.prestamosDetalle.length > 0 && (
                      <div className="liq-sublist">
                        {record.prestamosDetalle.map((p, i) => (
                          <div key={i} className="liq-subrow">
                            <span>• Cuota préstamo (Saldo rest.: ${p.saldoRestante.toLocaleString('es-CL')})</span>
                            <span className="liq-num">-${p.montoCuota.toLocaleString('es-CL')}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Otros Descuentos */}
                  <div className="liq-item">
                    <div className="liq-item-row">
                      <span className={record.otrosDescuentosTotal > 0 ? 'liq-item-title' : 'liq-item-muted'}>
                        Descuentos Manuales / Ajustes
                      </span>
                      <span className={record.otrosDescuentosTotal > 0 ? 'liq-item-amount--neg liq-num' : 'liq-item-muted liq-num'}>
                        {record.otrosDescuentosTotal > 0 ? `-$${record.otrosDescuentosTotal.toLocaleString('es-CL')}` : '$0'}
                      </span>
                    </div>
                    {record.otrosDescuentosTotal > 0 && record.otrosDescuentosDetalle && record.otrosDescuentosDetalle.length > 0 && (
                      <div className="liq-sublist">
                        {record.otrosDescuentosDetalle.map((o: any, i: number) => (
                          <div key={i} className="liq-subrow">
                            <span>• {o.fecha ? `${o.fecha}: ` : ''}{o.motivo}</span>
                            <span className="liq-num">-${o.monto.toLocaleString('es-CL')}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="liq-panel-footer liq-panel-footer--descuentos">
                <span>Total Descuentos</span>
                <span className="liq-num">-${record.totalDescuentos.toLocaleString('es-CL')}</span>
              </div>
            </div>
          </div>

          {/* Detalle Compacto de Ventas Comisionadas (si aplica) */}
          {printCommissionEntries.length > 0 && (
            <div className="liq-comm-box">
              <div className="liq-comm-header">
                <span>Detalle de Ítems / Ventas Comisionadas ({record.commissionEntries?.length || 0})</span>
                <span className="liq-num">Total Comisiones: ${record.comisionesTotal.toLocaleString('es-CL')}</span>
              </div>
              <div
                className="liq-comm-grid"
                style={{ gridTemplateColumns: `repeat(${printCommissionCols}, minmax(0, 1fr))` }}
              >
                {printCommissionEntries.map((entry, idx) => (
                  <div key={idx} className="liq-comm-cell">
                    <span className="liq-comm-cell-label">
                      <strong className="liq-mono">{entry.codigo || 'S/C'}</strong>
                      {entry.saleNumber ? ` #${entry.saleNumber}` : ''} ({entry.tipo})
                    </span>
                    <span className="liq-mono liq-num">+${entry.subtotal.toLocaleString('es-CL')}</span>
                  </div>
                ))}
              </div>
              {remainingCommissionCount > 0 && (
                <div className="liq-comm-note">
                  + {remainingCommissionCount} venta(s) adicional(es) contabilizadas en el total de comisiones (detalle completo disponible en sistema).
                </div>
              )}
            </div>
          )}

          {/* Alcance Líquido a Pagar */}
          <div className="liq-net-box">
            <div>
              <p className="liq-net-kicker">Alcance Líquido a Pagar</p>
              <p className="liq-net-formula liq-num">
                Total Haberes (${record.totalHaberes.toLocaleString('es-CL')}) − Total Descuentos (${record.totalDescuentos.toLocaleString('es-CL')})
              </p>
              <p className="liq-net-words">
                Son: {record.liquidoPagar.toLocaleString('es-CL')} pesos chilenos
              </p>
            </div>

            <div className="liq-net-right">
              <p className="liq-net-amount liq-num">
                ${record.liquidoPagar.toLocaleString('es-CL')}
                <span className="liq-net-currency">CLP</span>
              </p>
              <p className="liq-net-method">
                {record.metodoPago || 'Transferencia Bancaria'} · Sábado {record.fechaPago}
              </p>
            </div>
          </div>

          {/* Declaración de Conformidad y Firmas */}
          <div className="liq-sign-section">
            <p className="liq-declaration">
              "Certifico que he recibido a mi entera y total satisfacción de parte de MDF la suma líquida indicada precedentemente, correspondiente a mi remuneración semanal y trabajos extraordinarios pactados, no teniendo cargo ni reclamo alguno que formular al respecto."
            </p>

            <div className="liq-signatures">
              <div>
                <div className="liq-sign-line">
                  <p className="liq-sign-name">{record.workerName}</p>
                  <p className="liq-sign-sub liq-mono">RUT: {rut}</p>
                  <p className="liq-sign-role">Firma Trabajador</p>
                </div>
              </div>

              <div>
                <div className="liq-sign-line">
                  <p className="liq-sign-name">CUADERNO MDF</p>
                  <p className="liq-sign-sub">Administración / Pagos</p>
                  <p className="liq-sign-role">Firma / Timbre Empleador</p>
                </div>
              </div>
            </div>

            <div className="liq-footer-note">
              <span>MDF Chile · Comprobante de Liquidación Semanal</span>
              <span>Período: {record.semanaInicio} al {record.semanaFin} · Pago: {record.fechaPago}</span>
            </div>
          </div>
        </div>
      </div>,
      document.body
    )}
    </>
  );
}
