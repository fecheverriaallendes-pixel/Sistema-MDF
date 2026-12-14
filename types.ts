
export interface Customer {
  id: string;
  nombre: string;
  telefono: string;
  rut?: string;
  email?: string;
  direccion?: string;
  notas: string[]; // History/interaction notes
  lastContacted: string; // ISO date
}

export enum SaleStatus {
  PENDIENTE = 'Pendiente',
  ENVIADO = 'Enviado'
}

export enum DispatchType {
  AGENCIA = 'Agencia',
  DOMICILIO = 'Domicilio',
  RETIRO = 'Retiro en Bodega'
}

export enum DispatchStatus {
  PREPARACION = 'En Preparación',
  LISTO_PARA_RETIRO = 'Listo para Retiro',
  EN_RUTA = 'En Ruta',
  ENTREGADO = 'Entregado',
  CLIENTE_AUSENTE = 'Cliente ausente',
  DIRECCION_NO_ENCONTRADA = 'Dirección no encontrada',
  CLIENTE_NO_RECIBIO = 'Cliente no recibió',
  AGENCIA_MAL_ASIGNADA = 'Agencia Mal Asignada',
  ERROR_ETIQUETADO = 'Error de Etiquetado'
}

export enum SaleType {
  NORMAL = 'Normal',
  LIVE = 'Live TikTok',
  NOTA_VENTA = 'Nota de Venta'
}

export interface SaleItem {
  codigoFardo: string;
  cantidad: number;
  valorUnitario: number;
  tipoComision?: CommissionType;
  esManual?: boolean;
  esMayorista?: boolean;
  precioStockReferencia?: number;
  esPromoPorPrecio?: boolean;
}

export enum CommissionType {
  FARDO_NORMAL = 'Fardo Normal ($3.000)',
  FARDO_PROMO = 'Fardo Promoción ($1.500)',
  MEDIO_FARDO = 'Medio Fardo ($1.500)',
  LOTE = 'Lote ($1.000)',
  MAYORISTA = 'Mayorista ($1.500)',
  PACA_GRANDE = 'Paca Grande ($8.000)'
}

export const COMMISSION_VALUES: Record<CommissionType, number> = {
  [CommissionType.FARDO_NORMAL]: 3000,
  [CommissionType.FARDO_PROMO]: 1500,
  [CommissionType.MEDIO_FARDO]: 1500,
  [CommissionType.LOTE]: 1000,
  [CommissionType.MAYORISTA]: 1500,
  [CommissionType.PACA_GRANDE]: 8000
};

export enum StaffRole {
  VENDEDOR = 'Vendedor',
  BODEGA = 'Jefe de Bodega',
  OPERARIO_BODEGA = 'Bodeguero / Operario',
  CHOFER = 'Chofer / Conductor',
  PEONETA = 'Peoneta / Cuadrilla Carga',
  DESPACHO = 'Encargado de Despacho',
  ADMIN = 'Administrador',
  TRANSPORTISTA = 'Transportista',
  POST_VENTA = 'Post-Venta',
  OTRO_PERSONAL = 'Otro Personal'
}

export enum PurchaseType {
  NOTA_VENTA = 'Nota de Venta',
  CONTENEDOR = 'Contenedor Cerrado'
}

export interface Abono {
  id: string;
  fecha: string;
  monto: number;
  metodo: string;
  observacion: string;
}

export interface Purchase {
  id: string;
  proveedor: string;
  fecha: string;
  tipo: PurchaseType;
  descripcion: string;
  montoTotal: number;
  saldoPendiente: number;
  abonos: Abono[];
  estado: 'PAGADO' | 'PENDIENTE';
  notas?: string;
}

export interface UsaAbono {
  id: string;
  fecha: string; // Fecha del abono / transferencia
  montoUsd: number; // Monto en Dólares (USD $)
  tipoCambio?: number; // Tipo de cambio CLP/USD (ej: 945)
  montoClp?: number; // Monto equivalente o pagado en CLP ($)
  metodo: string; // Transferencia SWIFT / Wire, Tarjeta USD, Remesa, Efectivo USD, etc.
  referencia?: string; // N° SWIFT, N° operación, comprobante
  observacion: string; // Observaciones / notas
  notaClp?: string; // Nota específica sobre conversión en pesos chilenos
  createdAt?: string;
}

export type UsaContainerStatus = 'PENDIENTE' | 'EN_TRANSITO' | 'EN_ADUANA' | 'RECIBIDO' | 'PAGADO';

export interface UsaPurchase {
  id: string;
  proveedor: string; // Nombre del proveedor o exportador en USA
  numeroContenedor?: string; // Ej: MSKU-9182312, CONT-2025-01
  facturaInvoice?: string; // Factura Comercial / Bill of Lading (B/L)
  fecha: string; // Fecha de compra / embarque
  fechaLlegadaEstimada?: string; // Fecha estimada de llegada a Chile (ETA)
  descripcion: string; // Descripción del contenido (ej: Contenedor 40ft Polerones y Chaquetas)
  montoTotalUsd: number; // Monto total acordado en USD ($)
  tipoCambioRef?: number; // Tipo de cambio de referencia (ej: 945 CLP)
  montoTotalClpRef?: number; // Valor de referencia en Pesos Chilenos
  saldoPendienteUsd: number; // Saldo pendiente en USD ($)
  abonos: UsaAbono[];
  estado: UsaContainerStatus;
  puertoOrigen?: string; // Ej: Houston, Miami, Los Angeles
  puertoDestino?: string; // Ej: San Antonio, Valparaíso, Iquique
  notasClp?: string; // Notas detalladas en Pesos Chilenos y Dólares
  observaciones?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  nombre: string;
  rol: StaffRole | string;
  pin?: string; // Legado (se limpia automáticamente al migrar o actualizar la clave)
  pinHash?: string; // Hash SHA-256 con salt de la clave/PIN
  pinSalt?: string; // Salt aleatorio único por usuario
  pinUpdatedAt?: string; // ISO timestamp del último cambio de clave
  pinUpdatedBy?: string; // Siempre ADMINISTRADOR MAESTRO
  activo: boolean;
  tieneAccesoSistema?: boolean; // true: Usuario con login y PIN; false: Personal de nómina (bodegueros, choferes, peonetas, etc.)
  soloNomina?: boolean;
  rut?: string;
  telefono?: string;
  email?: string;
  fechaIngreso?: string;
  
  // Sueldo base semanal pactado
  sueldoBaseSemanal?: number; // Ej: $120.000 o $150.000 semanal
  
  // Tarifas por defecto para este trabajador
  tarifaDescargaCamion?: number; // Ej: $25.000 o $30.000 por camión/contenedor
  tarifaCargaCamion?: number; // Ej: $15.000 por carga de camión
  tarifaReenfardado?: number; // Ej: $4.000 por fardo
  tarifaFlete?: number; // Para transportistas
  
  // Datos bancarios para transferencias
  banco?: string;
  tipoCuenta?: 'Cuenta RUT' | 'Cuenta Corriente' | 'Cuenta Vista' | 'Cuenta de Ahorro' | string;
  numeroCuenta?: string;
  rutCuenta?: string;
  
  notas?: string;
  
  // Distinción de socios comerciales / partners externos (ej: Lautaro Jofré / Fardolandia)
  esPartner?: boolean;
  nombreEmpresa?: string;
}

export interface SalaryAdvance {
  id: string;
  workerId: string;
  workerName: string;
  fecha: string; // YYYY-MM-DD o ISO
  monto: number;
  metodo: 'Transferencia' | 'Efectivo' | 'Cheque' | string;
  motivo?: string;
  comprobante?: string;
  descontado: boolean; // Si ya fue descontado en la liquidación del sábado
  semanaPago?: string; // Fecha del sábado de pago o identificador de semana
  payrollId?: string;
  createdAt?: string;
}

export interface SalaryDeduction {
  id: string;
  workerId: string;
  workerName: string;
  fecha: string; // YYYY-MM-DD
  monto: number;
  motivo: string; // Ej: "Ropa/Mercadería fiada", "Daño o merma de mercadería", "Faltante en caja", "Multa o infracción", "Ajuste manual", "Otro"
  observacion?: string;
  comprobante?: string;
  semanaPago?: string; // Fecha del sábado
  descontado?: boolean;
  registradoPor?: string;
  createdAt?: string;
}

export interface LoanPayment {
  id: string;
  fecha: string;
  monto: number;
  numeroCuota: number;
  semanaPago?: string;
  payrollId?: string;
  nota?: string;
}

export interface EmployeeLoan {
  id: string;
  workerId: string;
  workerName: string;
  fechaOtorgamiento: string; // YYYY-MM-DD
  montoTotal: number;
  numeroCuotas: number; // Ej: 4 cuotas
  montoCuotaSemanal: number; // Ej: $50.000
  saldoPendiente: number;
  cuotasPagadas: number;
  estado: 'ACTIVO' | 'PAGADO' | 'CANCELADO';
  motivo?: string;
  historialPagos: LoanPayment[];
  createdAt?: string;
  updatedAt?: string;
}

export type ExtraWorkType = 
  | 'DESCARGA_CAMION' 
  | 'CARGA_CAMION' 
  | 'REENFARDADO' 
  | 'DESPACHO_EXTRA' 
  | 'BONO_META' 
  | 'BONO_PUNTUALIDAD' 
  | 'HORAS_EXTRAS' 
  | 'OTRO';

export interface WorkExtra {
  id: string;
  workerId: string;
  workerName: string;
  fecha: string; // YYYY-MM-DD
  tipo: ExtraWorkType | string;
  descripcion: string;
  cantidad: number; // Ej: 2 descargas
  valorUnitario: number; // Ej: $25.000
  total: number; // cantidad * valorUnitario
  semanaPago?: string; // Fecha del sábado
  liquidado?: boolean;
  createdAt?: string;
}

export interface TikTokLiveRecord {
  id: string;
  workerId: string;
  workerName: string;
  fecha: string; // YYYY-MM-DD
  cantidadNoches: number; // Por defecto 1
  valorNoche: number; // Por defecto 15000 CLP
  total: number; // cantidadNoches * valorNoche
  tema?: string; // ej: "Live Fardos Nocturno", "Live Remate TikTok"
  observacion?: string;
  semanaPago?: string; // Fecha del sábado
  liquidado?: boolean;
  createdAt?: string;
}

export interface DayAttendance {
  diaNombre: string; // 'Lunes' | 'Martes' | 'Miércoles' | 'Jueves' | 'Viernes' | 'Sábado'
  fecha?: string; // YYYY-MM-DD
  estado: 'COMPLETO' | 'MEDIO_DIA' | 'FALTA' | 'PERMISO_PAGADO';
  valorFraccion: number; // 1.0 = Completo / Permiso pagado, 0.5 = Medio Día, 0.0 = Falta
  observacion?: string;
}

export interface WeeklyAttendance {
  id: string; // `${workerId}_${semanaFin}`
  workerId: string;
  workerName: string;
  semanaInicio: string;
  semanaFin: string;
  fechaPago: string; // Sábado
  diasTrabajados: number; // Ej: 6, 5.5, 5, 4.5, 4
  diasFaltas: number; // 6 - diasTrabajados
  diasPactados: number; // 6 por defecto
  sueldoBasePactado: number; // Ej: 120.000 para 6 días
  valorDia: number; // sueldoBasePactado / 6
  descuentoFaltas: number; // diasFaltas * valorDia
  sueldoBaseAPagar: number; // diasTrabajados * valorDia
  diasDetalle?: DayAttendance[];
  notas?: string;
  updatedAt?: string;
}

export interface WeeklyPayrollRecord {
  id: string;
  semanaInicio: string; // Lunes YYYY-MM-DD
  semanaFin: string; // Sábado o Domingo YYYY-MM-DD
  fechaPago: string; // Sábado YYYY-MM-DD
  workerId: string;
  workerName: string;
  cargo: string;
  
  // Asistencia y Días Trabajados (Semana de 6 días)
  sueldoBasePactado?: number; // Sueldo base semanal completo acordado (ej: $120.000)
  diasTrabajados?: number; // Días trabajados (ej: 6, 5.5, 5)
  diasFaltas?: number; // Faltas (ej: 0.5, 1)
  descuentoFaltas?: number; // Monto descontado por faltas (ej: $10.000)
  valorDia?: number; // Valor diario (sueldoBasePactado / 6)
  detalleAsistencia?: DayAttendance[];

  // Haberes
  sueldoBase: number; // Sueldo base final a pagar (descontadas las faltas)
  comisionesTotal: number;
  comisionesDetalle?: {
    tipo: string;
    cantidad: number;
    subtotal: number;
  }[];
  commissionEntries?: {
    id: string;
    fecha: string;
    vendedor: string;
    tipo: string;
    qty: number;
    subtotal: number;
    codigo: string;
    saleNumber?: number;
    source?: string;
    esManual?: boolean;
  }[];
  extrasTotal: number;
  extrasDetalle?: {
    id?: string;
    tipo: string;
    descripcion: string;
    cantidad: number;
    valorUnitario: number;
    subtotal: number;
  }[];
  tiktokLivesTotal?: number;
  tiktokLivesCount?: number;
  tiktokLivesDetalle?: {
    id?: string;
    fecha: string;
    cantidad: number;
    valorNoche: number;
    subtotal: number;
    tema?: string;
    observacion?: string;
  }[];
  otrosBonosTotal: number;
  totalHaberes: number;
  
  // Descuentos
  adelantosTotal: number;
  adelantosDetalle?: {
    id?: string;
    fecha: string;
    monto: number;
    motivo?: string;
  }[];
  cuotaPrestamoTotal: number;
  prestamosDetalle?: {
    loanId: string;
    montoCuota: number;
    saldoRestante: number;
  }[];
  otrosDescuentosTotal: number;
  otrosDescuentosDetalle?: {
    motivo: string;
    monto: number;
  }[];
  totalDescuentos: number;
  
  // Líquido
  liquidoPagar: number;
  
  // Estado y Pago
  estado: 'PENDIENTE' | 'PAGADO' | 'TRANSFERIDO';
  metodoPago?: 'Transferencia' | 'Efectivo' | 'Cheque' | string;
  comprobanteTransferencia?: string;
  pagadoAt?: string;
  pagadoBy?: string;
  notas?: string;
  
  datosBancarios?: {
    banco?: string;
    tipoCuenta?: string;
    numeroCuenta?: string;
    rut?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface StockItem {
  id: string;
  codigo: string;
  tipo: string;
  proveedor: string; 
  precioCosto: number;
  precioSugerido: number;
  stockActual: number; 
  disponible: boolean;
  unidad: 'FARDO' | 'PIEZA' | 'MEDIO FARDO' | 'LOTE' | 'PACA GRANDE' | string;
  categoria?: 'FARDO' | 'LOTE' | 'PACA GRANDE' | string;
  peso?: number; // Para lotes (10 o 20 kgs)
  promocion?: boolean;
  observaciones?: string;

  // Características y ficha técnica detallada del fardo
  descripcion?: string; // Explicación completa del producto y qué trae realmente
  temporada?: 'Invierno' | 'Verano' | 'Media Temporada' | 'Todo el Año' | string;
  tallas?: string; // Ej: "0 a 2 años", "2 a 8 años", "4 a 14 años", "S a XL", "Estándar Adulto", etc.
  pesoKg?: number | string; // Ej: 45, 40, 25, 20
  generoSegmento?: 'INFANTIL' | 'MIXTO' | 'MUJER' | 'HOMBRE' | 'OTROS' | string; // Género / Segmento
  estilo?: string; // Compatibilidad histórica con género/segmento
  calidad?: 'premium/ crema' | 'primera' | 'primera / segunda' | 'segunda' | 'Std' | string;
  piezasAprox?: string; // Ej: "120 a 140 prendas"
  detallesPrendas?: string; // Ej: "Polerones canguro con capucha, polos algodón..."
  consejoVenta?: string; // Tips y advertencias para que las vendedoras vendan bien y no haya reclamos en post-venta
}

export interface Sale {
  id: string;
  numeroVenta: number;
  tipoVenta: SaleType;
  fecha: string;
  hora: string;
  vendedor: string;
  cliente: string;
  telefono: string;
  rut?: string;
  codigoFardo?: string; 
  variante?: string;
  valorUnitario?: number;
  cantidad?: number;
  items?: SaleItem[];
  total: number;
  direccion?: string;
  estadoPago: string;
  enviado: boolean;
  conductorFecha?: string;
  comprobante?: string;
  tipoComision: CommissionType;
  juntaCompra?: string;
  status: SaleStatus;
  observaciones: string;
  fechaDespacho?: string;
  datosCompletos: boolean;
  
  // Nuevos campos para gestión logística
  tipoDespacho?: DispatchType;
  estadoDespacho?: DispatchStatus;
  itemsDespachados?: number; // Cantidad verificada/escaneada
  agencia?: string; // Starken, Chilexpress, BlueExpress, etc.
  transportista?: string; // Nombre del transportista para despacho a domicilio
  timestamp?: string; // ISO date
  impresa?: boolean;
  etiquetador?: string;
  esManual?: boolean;
  esMayorista?: boolean;
  precioStockReferencia?: number;
  esPromoPorPrecio?: boolean;
  
  // Historial y auditoría de impresiones
  totalImpresiones?: number;
  ultimaImpresionAt?: string;
  ultimoEtiquetador?: string;
  
  // Notificación de salida de bodega
  notificacionSalidaPendiente?: boolean;
  notificacionSalidaFecha?: string;
  notificacionSalidaMensaje?: string;
  notificacionSalidaEnviada?: boolean;

  // Socio comercial o Partner Externo (ej: Fardolandia / Lautaro Jofré)
  esPartner?: boolean;
  nombreEmpresa?: string;
}

export interface LabelPrintProduct {
  codigo: string;
  descripcion?: string;
  cantidad: number;
}

export interface LabelPrintLog {
  id: string;
  saleId: string;
  numeroVenta: number;
  cliente: string;
  vendedor?: string;
  fechaHora: string; // ISO date string
  fechaFormateada: string; // e.g. "12/10/2026 13:45"
  impresoPor: string;
  cantidadEtiquetas: number;
  modoImpresion: 'INDIVIDUAL' | 'GROUPED' | 'CUSTOM' | string;
  bultosTotales: number;
  productosEntregados: LabelPrintProduct[];
  productosResumen: string;
  entregaMultiplesProductos: boolean; // true si ampara/entrega más de 1 producto físico
  esReimpresion: boolean;
  numeroImpresion: number; // 1 = 1ra impresión, 2 = 2da...
  motivoReimpresion?: string;
  observaciones?: string;
  agenciaODestino?: string;
}

export interface DeletedSaleRecord {
  id: string;
  numeroVenta: number;
  cliente: string;
  vendedor: string;
  fechaVenta: string;
  total: number;
  codigoFardo?: string;
  items?: SaleItem[];
  deletedAt: string;
  deletedBy: string;
  motivo: string;
}

export interface CommissionAdjustment {
  id: string;
  fecha: string;
  vendedor: string;
  monto: number; // Negative for deductions, positive for bonuses
  motivo: string;
}

export interface SaleReturn {
  id: string;
  codigoDevolucion: string; // Ej: DEV-0001
  fecha: string; // Formato texto/fecha: "20 Agosto", "20/08/2026", etc.
  fechaIso?: string; // YYYY-MM-DD
  cliente: string; // Ej: "Romina Fuenzalida"
  clienteRut?: string;
  clienteTelefono?: string;
  vendedor: string; // Ej: "Anais Luna"
  vendedorId?: string;
  agencia: string; // Ej: "Cliente", "Starken", "Chilexpress", "Blue Express", "Retiro en Bodega"
  producto: string; // Ej: "blusas"
  codigoFardo?: string; // Ej: "MDF-105"
  kilos?: string | number; // Ej: "46,6"
  cantidad?: number;
  motivo: string; // Ej: "Calidad ofrecida no corresponde a la del producto", "Mal etiquetado de origen (Sin descuento a vendedor)"
  motivoDetalle?: string;
  costo: number; // Ej: 0
  observaciones?: string;
  
  // Gestión de Comisión
  aplicaDescuentoComision: boolean;
  montoDescuentoComision: number; // Ej: 3000
  ajusteId?: string; // ID en collection 'adjustments'

  // Gestión de Stock
  reingresaStock: boolean;
  estadoProducto?: 'BUENO' | 'MERMA' | 'REENFARDAR' | 'EN_REVISION';

  // Auditoría y Vinculación
  saleId?: string;
  numeroVenta?: number | string;
  registradoPor: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Coupon {
  id: string;
  code: string;
  value: number;
  validUntil: string;
  used: boolean;
  createdAt: string;
  customerName?: string;
  saleId?: string;
  authorizedBy?: string;
  authorizedAt?: string;
}

export interface Cheque {
  id: string;
  fecha: string;
  numeroCheque: string;
  monto: number;
  nombre: string;
  tipo: 'Abierto' | 'Cruzado';
  pagado: boolean;
}

export interface ProductionRecord {
  id: string;
  fecha: string; // ISO date
  cantidad: number;
  totalPagar: number;
}

export interface StockHistoryEvent {
  id: string;
  productId: string;
  tipo: 'INGRESO' | 'AJUSTE' | 'VENTA' | 'ANULACION' | 'CARGA_MASIVA' | 'VALE_ENTRADA';
  cantidad: number;
  balanceAntes?: number;
  balanceDespues?: number;
  fecha: string; // ISO timestamp
  vendedor: string;
  observaciones: string;
}

export interface ValeEntradaItem {
  id: string;
  codigo: string;
  tipo: string;
  categoria?: 'FARDO' | 'LOTE' | 'PACA GRANDE' | string;
  unidad?: 'FARDO' | 'PIEZA' | 'MEDIO FARDO' | 'LOTE' | 'PACA GRANDE' | string;
  proveedor?: string;
  cantidad: number;
  precioCosto?: number;
  precioSugerido?: number;
  peso?: number;
  observaciones?: string;
}

export interface ValeEntrada {
  id: string;
  folio: string; // Ej: VE-0001 o VE-2026-001
  fecha: string; // YYYY-MM-DD
  hora?: string; // HH:mm
  responsable: string; // OBLIGATORIO: Nombre del responsable en ingresar la mercadería
  numeroContenedor?: string; // OPCIONAL: Número de contenedor o cargamento
  proveedor?: string; // Proveedor principal o de origen
  descripcion?: string; // Descripción del cargamento / contenedor
  items: ValeEntradaItem[];
  totalArticulos: number; // Cantidad de ítems distintos
  totalUnidades: number; // Suma total de unidades/fardos
  totalCostoEstimado?: number; // Suma de costo
  totalVentaEstimada?: number; // Suma de venta sugerida
  observaciones?: string;
  usuarioRegistro?: string; // Usuario logueado que registró el vale
  createdAt: string; // ISO string
  updatedAt?: string;
}

export enum IncidentStatus {
  NUEVO = 'Nuevo',
  EN_REVISION = 'En revisión',
  ESPERANDO_CLIENTE = 'Esperando respuesta del cliente',
  ESPERANDO_APROBACION = 'Esperando aprobación',
  RESUELTO = 'Resuelto',
  CERRADO = 'Cerrado',
  ESCALADO = 'Escalado'
}

export enum IncidentPriority {
  BAJA = 'Baja',
  MEDIA = 'Media',
  ALTA = 'Alta',
  CRITICA = 'Crítica'
}

export interface IncidentHistoryEvent {
  timestamp: string; // ISO timestamp
  user: string;
  description: string;
}

export interface IncidentComment {
  id: string;
  timestamp: string; // ISO timestamp
  user: string;
  text: string;
}

export interface IncidentAttachment {
  name: string;
  url: string;
  type: string;
}

export interface Incident {
  id: string;
  codigoCaso: string; // PV-000001, PV-000002...
  numeroVenta?: string; // e.g. "V-12051"
  saleId?: string; // Firestore sale document ID
  cliente: string;
  telefono: string;
  canal: 'WhatsApp' | 'Instagram' | 'Llamada' | 'Otro' | string;
  motivo: string;
  prioridad: IncidentPriority;
  estado: IncidentStatus;
  responsable: string; // Carla, Andrea, etc.
  observaciones?: string;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  
  // Associated Coupon (for compensations)
  couponId?: string;
  couponCode?: string;
  couponValue?: number;
  
  // List of history / timeline events
  history: IncidentHistoryEvent[];
  
  // Internal comments (executive notes)
  comments: IncidentComment[];
  
  // Attachments
  attachments: IncidentAttachment[];
}

export type OperationalExpenseCategory = 'CHOFER_CAMION' | 'GASTOS_VARIOS';

export interface OperationalExpense {
  id: string;
  categoria: OperationalExpenseCategory;
  subcategoria?: string; // Ej: Combustible, Peaje / TAG, Colación, Taller / Mantención, Insumos Bodega, Otros
  responsable: string; // Nombre del chofer o cuenta ("Gastos Varios", "Caja Chica", etc.)
  camion?: string; // Identificador o patente del camión (opcional)
  detalle: string; // Descripción detallada del gasto
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  monto: number; // Monto en CLP
  semanaPago: string; // YYYY-MM-DD correspondiente al sábado de reembolso
  reembolsado: boolean;
  reembolsadoAt?: string; // ISO timestamp
  reembolsadoPor?: string;
  metodoReembolso?: 'Transferencia' | 'Efectivo' | 'Cheque' | string;
  observaciones?: string;
  registradoPor: string;
  createdAt: string; // ISO timestamp
  updatedAt?: string;
}

export interface OperationalExpenseAbono {
  id: string;
  categoria: OperationalExpenseCategory;
  responsable: string; // Nombre del chofer o cuenta a la que se entrega el abono
  camion?: string;
  detalle: string; // Motivo o nota del abono de mitad de semana
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  monto: number; // Monto abonado en CLP
  metodo: 'Transferencia' | 'Efectivo' | 'Cheque' | string;
  semanaPago: string; // YYYY-MM-DD correspondiente al sábado de cierre
  aplicadoEnCierre?: boolean;
  aplicadoAt?: string;
  registradoPor: string;
  createdAt: string; // ISO timestamp
  updatedAt?: string;
}



