import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import { Sale, StockItem, SaleStatus, SaleType, StaffMember, StaffRole, Purchase, PurchaseType, Abono, DispatchType, DispatchStatus, CommissionAdjustment, Customer, Coupon, Cheque, ProductionRecord, CommissionType, COMMISSION_VALUES, StockHistoryEvent, Incident, IncidentStatus, IncidentPriority, IncidentHistoryEvent, IncidentComment, IncidentAttachment, UsaPurchase, UsaAbono, UsaContainerStatus, SalaryAdvance, SalaryDeduction, EmployeeLoan, LoanPayment, WorkExtra, ExtraWorkType, WeeklyPayrollRecord, SaleReturn, WeeklyAttendance, DayAttendance, TikTokLiveRecord, ValeEntrada, ValeEntradaItem, LabelPrintLog, LabelPrintProduct, DeletedSaleRecord, OperationalExpense, OperationalExpenseAbono } from '../types';
import { normalizeDateToISO } from '../utils/salesBackup';
import { DEFAULT_CARRIERS, suggestCarrierForSale } from '../utils/carrierUtils';
import { resolveCommissionForSaleEntry } from '../utils/commissionUtils';
import { FirestoreOperationType, handleOperationalFirestoreError, getSaturdayForDate } from '../utils/operationalExpensesUtils';
import { db, storage, auth } from '../firebase';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { DEVICES, registerDevice } from '../utils/deviceRegistry';
import { collection, doc, setDoc, deleteDoc, onSnapshot, writeBatch, getDocs, getDoc, addDoc, query, where, orderBy, increment, runTransaction } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  AuthSessionUser,
  MasterSecurityConfig,
  MASTER_ADMIN_ID,
  MASTER_ADMIN_NAME,
  LEGACY_DEFAULT_MASTER_PIN,
  isMasterAdminUser,
  isReservedMasterName,
  createPinHashRecord,
  verifyPinAgainstHash,
  verifyStaffMemberPin,
  isLegacyPlaintextPin,
  validatePinFormat
} from '../utils/authSecurity';

const cleanUndefined = (obj: any): any => {
  if (obj === undefined) return null;
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(cleanUndefined);
  const newObj: any = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== undefined) {
      newObj[key] = cleanUndefined(val);
    }
  }
  return newObj;
};

const INITIAL_MASTER_STOCK: Omit<StockItem, 'id' | 'disponible'>[] = [
  { codigo: 'MDF-001', tipo: 'Abrigo Corto Mujer CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-002', tipo: 'Abrigo Lana Hombre Corto IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 90000, stockActual: 6, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-003', tipo: 'Abrigo Lana Mujer Corto IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 90000, stockActual: 1, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-004', tipo: 'Abrigo largo CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 130000, stockActual: 0, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-005', tipo: 'Abrigo Moderno BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-006', tipo: 'Abrigo mujer JK', proveedor: 'JK', precioCosto: 0, precioSugerido: 90000, stockActual: 3, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-007', tipo: 'Accesorios Navidad IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 3, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-008', tipo: 'Artes Marciales CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 80000, stockActual: 1, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-009', tipo: 'Baby Platinium IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-010', tipo: 'Banana Republic IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO', categoria: 'FARDO' },
  { codigo: 'MDF-011', tipo: 'Blazer Invierno CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-012', tipo: 'Blazer Juvenil IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-013', tipo: 'Blazer verano', proveedor: 'General', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-014', tipo: 'Blusa Fancy BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-015', tipo: 'Blusa Fanella BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 100000, stockActual: 10, unidad: 'FARDO' },
  { codigo: 'MDF-016', tipo: 'Blusa Invierno IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-017', tipo: 'Blusa m/l FE', proveedor: 'FE', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-018', tipo: 'Blusa Media Estación FE', proveedor: 'FE', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-019', tipo: 'Blusa Media Temporada MDF', proveedor: 'MDF', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-020', tipo: 'Blusa poly BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-021', tipo: 'Blusa Poly IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-022', tipo: 'Blusa verano canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-023', tipo: 'Blusa Verano Plus Size CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-024', tipo: 'Blusas BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-025', tipo: 'Buzo A CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-026', tipo: 'Buzo algodon  TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-027', tipo: 'BUZO ALGODON CANADA 2.0', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-028', tipo: 'BUZO ALGODON CANADA 2.0 1RA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-029', tipo: 'Buzo Algodon Im', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-030', tipo: 'Buzo algodon O/S Tom y jerry', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-031', tipo: 'Buzo Canada SPL', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-032', tipo: 'Buzo JK', proveedor: 'JK', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-033', tipo: 'Buzo Juvenil BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-034', tipo: 'Buzo Marca 25 KG ALGODON TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 240000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-035', tipo: 'Buzo Marca nylon 25 kg TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-036', tipo: 'Buzo Niño', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-037', tipo: 'Buzo Nylon TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-038', tipo: 'Buzo Old Navy', proveedor: 'OLD NAVY', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-039', tipo: 'Buzo Poly', proveedor: 'General', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-040', tipo: 'Buzo polyester BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-041', tipo: 'Buzo y chaqueta de nylon prem beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-042', tipo: 'Buzo y Chaqueta Entrenamiento', proveedor: 'General', precioCosto: 0, precioSugerido: 220000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-043', tipo: 'Buzo y Chaqueta Poliester Premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-044', tipo: 'Calcetin  ZT', proveedor: 'ZT', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-045', tipo: 'Calcetin Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-046', tipo: 'Calcetin Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-047', tipo: 'Calvin Klein y algo de Guess invierno  25KG', proveedor: 'General', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: '25 KILOS' },
  { codigo: 'MDF-048', tipo: 'Calza 3/4 CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 250000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-049', tipo: 'Calza Corta Deportiva CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 330000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-050', tipo: 'Calza deportiva', proveedor: 'RT', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-051', tipo: 'Calza Deportiva BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-052', tipo: 'Calza deportiva CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-053', tipo: 'Calza Deportiva IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-054', tipo: 'Calza Deportiva Marca 25 kg TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-055', tipo: 'Calza Invierno CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-056', tipo: 'Calza Moderna Leggins', proveedor: 'General', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-057', tipo: 'Calzon', proveedor: 'General', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-058', tipo: 'Camisa De Hombre M/C CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-059', tipo: 'Camisa De Hombre TIGRE.', proveedor: 'TIGRE', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-060', tipo: 'Camisa Franella BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 160000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-061', tipo: 'Camisa Mezclilla CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-062', tipo: 'Camisa ML Hombre Premiun BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-063', tipo: 'Camisas Hombre M/L y M/C', proveedor: 'General', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-064', tipo: 'Capri BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-065', tipo: 'Capri CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 70000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-066', tipo: 'Chamarra BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 250000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-067', tipo: 'Chamarra Niño BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-068', tipo: 'Chaqueta Atletica (Poleron Deportivo) BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 250000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-069', tipo: 'Chaqueta De Cuero 1RA IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-070', tipo: 'Chaqueta De Cuero 2DA IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-071', tipo: 'Chaqueta De Entrenamiento CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-072', tipo: 'Chaqueta Fashion CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-073', tipo: 'Chaqueta Gamuza 20 kg IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-074', tipo: 'Chaqueta Invierno CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-075', tipo: 'Chaqueta Jeans  B CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-076', tipo: 'Chaqueta Jeans 1 Y 2 TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 80000, stockActual: 93, unidad: 'FARDO' },
  { codigo: 'MDF-077', tipo: 'Chaqueta Jeans BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 210000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-078', tipo: 'Chaqueta Liviana CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-079', tipo: 'CHAQUETA LIVIANA CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-080', tipo: 'Chaqueta Moderna BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-081', tipo: 'Chaqueta moderna IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-082', tipo: 'Chaqueta Mujer Marca 25 kg TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-083', tipo: 'Chaqueta Polar BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 5, unidad: 'FARDO' },
  { codigo: 'MDF-084', tipo: 'Chic Pant ( jogger mujer) CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-085', tipo: 'CK/ GUESS 25 KILOS', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-086', tipo: 'Clinico CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-087', tipo: 'Clinico im', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-088', tipo: 'Cobertor CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-089', tipo: 'Cojin CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-090', tipo: 'Colcha Lana CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 130000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-091', tipo: 'Columbia  25 KG Media Temporada Verano', proveedor: 'General', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-092', tipo: 'Columbia 50 PRENDAS', proveedor: 'General', precioCosto: 0, precioSugerido: 320000, stockActual: 0, unidad: '20 KILOS' },
  { codigo: 'MDF-093', tipo: 'Columbia Jacket 25 KG TOMY JERRY', proveedor: 'General', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-094', tipo: 'Conjunto Zara 25 unidades RETORNO', proveedor: 'ZARA', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-095', tipo: 'Corderito Polar  TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-096', tipo: 'Cortaviento', proveedor: 'RT', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-097', tipo: 'Cortaviento  A CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-098', tipo: 'CORTAVIENTO 1RA  CNADA 2.0', proveedor: 'RT', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-099', tipo: 'CORTAVIENTO 2DA CANADA 2.0', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-100', tipo: 'Cortaviento B', proveedor: 'RT', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-101', tipo: 'Cortaviento Marca  25 KLS', proveedor: 'RT', precioCosto: 0, precioSugerido: 400000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-102', tipo: 'Cortaviento TOM Y JERRY  40 KG', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-103', tipo: 'Cortaviento Vintage  POMS 25 KILOS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-104', tipo: 'Cortavientos beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-105', tipo: 'COTELE DE HOMBRE CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-106', tipo: 'Cotsco Hombre', proveedor: 'General', precioCosto: 0, precioSugerido: 6000, stockActual: 0, unidad: 'PIEZA' },
  { codigo: 'MDF-107', tipo: 'Crip Crop Top CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 9, unidad: 'FARDO' },
  { codigo: 'MDF-108', tipo: 'Crop Top  Invierno IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-109', tipo: 'Cubre colchon #1 IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 13, unidad: 'FARDO' },
  { codigo: 'MDF-110', tipo: 'Deportivo 1RA IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-111', tipo: 'Deportivo A', proveedor: 'RT', precioCosto: 0, precioSugerido: 330000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-112', tipo: 'Deportivo Adulto BETA 1RA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-113', tipo: 'Deportivo B', proveedor: 'RT', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-114', tipo: 'Deportivo Crema F', proveedor: 'RT', precioCosto: 0, precioSugerido: 400000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-115', tipo: 'Deportivo Economico Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-116', tipo: 'Deportivo Invierno Nylon  TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 180000, stockActual: 23, unidad: 'FARDO' },
  { codigo: 'MDF-117', tipo: 'Deportivo Niño BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-118', tipo: 'Deportivo O/S', proveedor: 'RT', precioCosto: 0, precioSugerido: 100000, stockActual: 5, unidad: 'FARDO' },
  { codigo: 'MDF-119', tipo: 'Deportivo Plus Size Crema IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 200000, stockActual: 25, unidad: 'FARDO' },
  { codigo: 'MDF-120', tipo: 'Deportivo Plus SIze Track Suite IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-121', tipo: 'Deportivo Premium Im', proveedor: 'IM', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-122', tipo: 'Deportivo Verano', proveedor: 'RT', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-123', tipo: 'Disfraz 2da', proveedor: 'General', precioCosto: 0, precioSugerido: 80000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-124', tipo: 'Disfraz adulto im', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-125', tipo: 'Disfraz Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-126', tipo: 'Disfraz niño im', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-127', tipo: 'Disfraz niño im p1', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 5, unidad: 'FARDO' },
  { codigo: 'MDF-128', tipo: 'Enterito Bebe Pijama Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 0, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-129', tipo: 'Enterito canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-130', tipo: 'enterito fe', proveedor: 'FE', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-131', tipo: 'Enterito mameluco niño JK', proveedor: 'JK', precioCosto: 0, precioSugerido: 140000, stockActual: 10, unidad: 'FARDO' },
  { codigo: 'MDF-132', tipo: 'Falda de Cuero IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 160000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-133', tipo: 'Falda Invierno CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-134', tipo: 'Falda Verano CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-135', tipo: 'Fashion Brand Exotico IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-136', tipo: 'Fashion Brand IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 210000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-137', tipo: 'FF Exotico IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 12, unidad: 'FARDO' },
  { codigo: 'MDF-138', tipo: 'Frazada BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-139', tipo: 'Frazada CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-140', tipo: 'GAP 25 KLS', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-141', tipo: 'Gorro Y Bufanda CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 80000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-142', tipo: 'Halloween', proveedor: 'General', precioCosto: 0, precioSugerido: 100000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-143', tipo: 'Halloween disfraz nuevo', proveedor: 'General', precioCosto: 0, precioSugerido: 2800, stockActual: 0, unidad: 'PIEZA' },
  { codigo: 'MDF-144', tipo: 'Jardinera Mezclilla beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-145', tipo: 'Jardinera short IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 80000, stockActual: 10, unidad: 'FARDO' },
  { codigo: 'MDF-146', tipo: 'Jean levis mujer', proveedor: 'General', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-147', tipo: 'Jeans Fashion 50 PIEZAS', proveedor: 'General', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-148', tipo: 'Jeans Hombre BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-149', tipo: 'Jeans hombre canada b', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-150', tipo: 'Jeans Loco TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 360000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-151', tipo: 'Jeans Mujer  CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-152', tipo: 'Jeans Mujer BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 160000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-153', tipo: 'Jeans Mujer O/S CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-154', tipo: 'Jordan y And One  25 KG', proveedor: 'General', precioCosto: 0, precioSugerido: 240000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-155', tipo: 'Jumper Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-156', tipo: 'Jumper Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-157', tipo: 'Ladies Fashion Sweater CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-158', tipo: 'lenceria beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 400000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-159', tipo: 'Lenceria CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-160', tipo: 'Leñadora CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-161', tipo: 'Lino BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-162', tipo: 'Mamemluco bebé TIGRE', proveedor: 'TIGRE', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-163', tipo: 'Mantel BETA.', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-164', tipo: 'Marca #2 CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 280000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-165', tipo: 'Marca Invierno Talla Grande TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-166', tipo: 'Mix Chaqueta MDF', proveedor: 'MDF', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-167', tipo: 'Mix Mujer Verano Premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 280000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-168', tipo: 'Mixta Hombre invierno Premiun BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 330000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-169', tipo: 'Mixta mujer invierno premiun beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 250000, stockActual: 5, unidad: 'FARDO' },
  { codigo: 'MDF-170', tipo: 'Mixta Mujer Invierno Talla Grande TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-171', tipo: 'Mixta mujer verano premiun poms', proveedor: 'POMS', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-172', tipo: 'Mixta Verano IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 250000, stockActual: 16, unidad: 'FARDO' },
  { codigo: 'MDF-173', tipo: 'Mixto Invierno 1RA BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 120000, stockActual: 17, unidad: 'FARDO' },
  { codigo: 'MDF-174', tipo: 'Musculosa Mujer CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-175', tipo: 'New Brand #1 IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-176', tipo: 'New brand exotico', proveedor: 'General', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-177', tipo: 'New Brand STD IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-178', tipo: 'Niño Frio Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-179', tipo: 'niño inv 0/14 1y2 beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 110000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-180', tipo: 'Niño INV 1RA CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-181', tipo: 'Niño invierno B CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 150000, stockActual: 15, unidad: 'FARDO' },
  { codigo: 'MDF-182', tipo: 'Niño Invierno Premiun BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 280000, stockActual: 9, unidad: 'FARDO' },
  { codigo: 'MDF-183', tipo: 'Niño verano B CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-184', tipo: 'Niño Verano IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 160000, stockActual: 36, unidad: 'FARDO' },
  { codigo: 'MDF-185', tipo: 'niño verano p1', proveedor: 'General', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-186', tipo: 'Niño Verano Premiu BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 350000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-187', tipo: 'North Face  Columbia A STD IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 380000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-188', tipo: 'North Face Jacket 25 KG', proveedor: 'RT', precioCosto: 0, precioSugerido: 320000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-189', tipo: 'Old Navi Niño', proveedor: 'General', precioCosto: 0, precioSugerido: 2800, stockActual: 0, unidad: 'PIEZA' },
  { codigo: 'MDF-190', tipo: 'Original Short POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-191', tipo: 'Oversize  Premium Verano POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-192', tipo: 'Oversize Mixta Invierno Premium IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 130000, stockActual: 5, unidad: 'FARDO' },
  { codigo: 'MDF-193', tipo: 'Oversize Mixta Verano  Premium IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 17, unidad: 'FARDO' },
  { codigo: 'MDF-194', tipo: 'Palazo BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-195', tipo: 'Pantalon Cargo 1 Y 2 CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-196', tipo: 'Pantalon Cotele BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 130000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-197', tipo: 'Pantalon Cotele Mujer CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-198', tipo: 'Pantalon de trabajo', proveedor: 'General', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-199', tipo: 'Pantalon de Vestir Hombre CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-200', tipo: 'Pantalon Deportivo BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-201', tipo: 'Pantalon Deportivo Marca POMS 25 KILOS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-202', tipo: 'Pantalon deportivo TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-203', tipo: 'Pantalon Eco - Cuero IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-204', tipo: 'Pantalon Palazo IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 240000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-205', tipo: 'Pantalon Rayon Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 300000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-206', tipo: 'Pantalón Rayon CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 280000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-207', tipo: 'Pantalon Rayon IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 240000, stockActual: 6, unidad: 'FARDO' },
  { codigo: 'MDF-208', tipo: 'Pantalon Secado Rapido IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-209', tipo: 'Pantalon Skinny CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 150000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-210', tipo: 'Pantalon Vestir CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-211', tipo: 'Parka A', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-212', tipo: 'Parka Adulto Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-213', tipo: 'Parka Adulto MDF', proveedor: 'MDF', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-214', tipo: 'Parka Adulto Primera IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-215', tipo: 'Parka B', proveedor: 'General', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-216', tipo: 'Parka coreana corta', proveedor: 'RT', precioCosto: 0, precioSugerido: 150000, stockActual: 23, unidad: '20 KILOS' },
  { codigo: 'MDF-217', tipo: 'Parka coreana corta y larga', proveedor: 'RT', precioCosto: 0, precioSugerido: 230000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-218', tipo: 'Parka COREANA larga', proveedor: 'General', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-219', tipo: 'Parka DE NIÑO 2DA', proveedor: 'General', precioCosto: 0, precioSugerido: 50000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-220', tipo: 'Parka Italiana 40 kg', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-221', tipo: 'Parka Larga IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-222', tipo: 'Parka Niño 1ra IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 70000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-223', tipo: 'Parka Niño BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-224', tipo: 'Parka Niño COREANA', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-225', tipo: 'Parka STD IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-226', tipo: 'ParkaSin Manga CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 240000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-227', tipo: 'Peto deportivo beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-228', tipo: 'Peto Deportivo CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 350000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-229', tipo: 'Pijama Invierno CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-230', tipo: 'Pijama Invierno Premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-231', tipo: 'Pijama Polar', proveedor: 'General', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-232', tipo: 'Pijama Polar CANADA 2.0', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-233', tipo: 'Pijama Polar IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 50000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-234', tipo: 'Pijama Polar zt', proveedor: 'ZT', precioCosto: 0, precioSugerido: 90000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-235', tipo: 'Pink  POMS 25 KG', proveedor: 'POMS', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: '20 KILOS' },
  { codigo: 'MDF-236', tipo: 'Pink  TOM Y JERRY 25 KG', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-237', tipo: 'Plus size  Hombre Invierno P1 IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 200000, stockActual: 14, unidad: 'FARDO' },
  { codigo: 'MDF-238', tipo: 'Plus Size  Mujer Invierno Crema IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 220000, stockActual: 9, unidad: 'FARDO' },
  { codigo: 'MDF-239', tipo: 'Plus Size Blusa beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-240', tipo: 'Plus Size Blusa IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 160000, stockActual: 10, unidad: 'FARDO' },
  { codigo: 'MDF-241', tipo: 'Plus Size Hombre Verano Crema IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 200000, stockActual: 17, unidad: 'FARDO' },
  { codigo: 'MDF-242', tipo: 'Plus Size Invierno Premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-243', tipo: 'Plus Size Mixto POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-244', tipo: 'Plus Size Mujer Verano P1 IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 220000, stockActual: 19, unidad: 'FARDO' },
  { codigo: 'MDF-245', tipo: 'Plus Size Polera Mujer Manga Corta Verano Premium', proveedor: 'RT', precioCosto: 0, precioSugerido: 100000, stockActual: 82, unidad: 'FARDO' },
  { codigo: 'MDF-246', tipo: 'Plus Size Polera Musculosa Mujer  IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-247', tipo: 'Plus Size Sumer Brand (Marca Verano ) IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 250000, stockActual: 37, unidad: 'FARDO' },
  { codigo: 'MDF-248', tipo: 'Plus Size Traje De Baño TARGET', proveedor: 'TARGET', precioCosto: 0, precioSugerido: 250000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-249', tipo: 'Plus size Vestido BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-250', tipo: 'Plus Size Vestido Media Estacion IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 13, unidad: 'FARDO' },
  { codigo: 'MDF-251', tipo: 'Plus Size Vestido Verano CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-252', tipo: 'Plus Size Vestido Verano IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-253', tipo: 'Plus Size Winter Brand IM (Marca invierno)', proveedor: 'IM', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-254', tipo: 'polar canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 130000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-255', tipo: 'Polar Corderito IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-256', tipo: 'polar dubai', proveedor: 'General', precioCosto: 0, precioSugerido: 100000, stockActual: 8, unidad: 'FARDO' },
  { codigo: 'MDF-257', tipo: 'Polar IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 130000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-258', tipo: 'Polar Marca 25 Kg', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-259', tipo: 'Polar Moderno Premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 260000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-260', tipo: 'Polar POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-261', tipo: 'Polar S.A', proveedor: 'S.A', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-262', tipo: 'Polar TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 80000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-263', tipo: 'Polar Top IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 60000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-264', tipo: 'POLERA ATLETICA BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 220000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-265', tipo: 'Polera Atletica primeras y segunda capa BETA', proveedor: 'IM', precioCosto: 0, precioSugerido: 250000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-266', tipo: 'Polera Cuello De Tortuga CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-267', tipo: 'Polera Deportiva B CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-268', tipo: 'Polera Deportiva Manga Corta IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-269', tipo: 'Polera Deportiva Premium', proveedor: 'RT', precioCosto: 0, precioSugerido: 330000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-270', tipo: 'Polera Hombre M/C BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 210000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-271', tipo: 'Polera Hombre M/C Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 210000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-272', tipo: 'Polera Hombre M/C IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 200000, stockActual: 13, unidad: 'FARDO' },
  { codigo: 'MDF-273', tipo: 'Polera Hombre M/C POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-274', tipo: 'Polera Hombre m/l', proveedor: 'General', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-275', tipo: 'Polera Hombre M/L CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-276', tipo: 'Polera Hombre m/l IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-277', tipo: 'Polera Hombre M/L TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 130000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-278', tipo: 'Polera Hombre Plus Size CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-279', tipo: 'Polera M/C Hombre Plus Size  FE', proveedor: 'FE', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-280', tipo: 'Polera M/C Mujer Plus Size POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-281', tipo: 'Polera m/l mujer JK', proveedor: 'JK', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-282', tipo: 'Polera Manga Corta Mujer IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 30, unidad: 'FARDO' },
  { codigo: 'MDF-283', tipo: 'Polera Manga Corta Mujer IM P1', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 16, unidad: 'FARDO' },
  { codigo: 'MDF-284', tipo: 'Polera Marca m/c 25 KG TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 240000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-285', tipo: 'Polera Mujer  M/L Premium', proveedor: 'General', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-286', tipo: 'Polera Mujer M/C Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-287', tipo: 'Polera Mujer M/L / S.A', proveedor: 'S.A', precioCosto: 0, precioSugerido: 70000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-288', tipo: 'Polera Mujer M/L BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 100000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-289', tipo: 'Polera Mujer m/l ZT', proveedor: 'ZT', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-290', tipo: 'Polera Mujer Manga Corta B', proveedor: 'RT', precioCosto: 0, precioSugerido: 90000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-291', tipo: 'Polera Mujer Manga corta FE', proveedor: 'FE', precioCosto: 0, precioSugerido: 100000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-292', tipo: 'Polera Niño M/L TIGRE', proveedor: 'TIGRE', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-293', tipo: 'Polera Plus Size Hombre m/c IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 110000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-294', tipo: 'Poleron  Con Gorro Premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-295', tipo: 'Poleron C/G  IM 1Y2', proveedor: 'IM', precioCosto: 0, precioSugerido: 60000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-296', tipo: 'Poleron C/G Delgado Fashion IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-297', tipo: 'Poleron C/G Niño TOP', proveedor: 'General', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-298', tipo: 'Poleron C/G Primera BETA', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 25, unidad: 'FARDO' },
  { codigo: 'MDF-299', tipo: 'Poleron Con Cierre IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 90000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-300', tipo: 'Poleron con gorro 1ra im', proveedor: 'IM', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-301', tipo: 'Poleron Con Gorro 2DA', proveedor: 'General', precioCosto: 0, precioSugerido: 50000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-302', tipo: 'Poleron Con Gorro CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 13, unidad: 'FARDO' },
  { codigo: 'MDF-303', tipo: 'Poleron con gorro marca 2da 25 kg', proveedor: 'General', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-304', tipo: 'Poleron Con Gorro Niño BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-305', tipo: 'Poleron Con Gorro Plus Size  CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-306', tipo: 'Poleron con gorro S.A o/s', proveedor: 'S.A', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-307', tipo: 'Poleron Con Gorro TIGRE 2da', proveedor: 'TIGRE', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-308', tipo: 'Poleron Con Gorro Top CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-309', tipo: 'Poleron Con y Sin Gorro Poms', proveedor: 'POMS', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-310', tipo: 'Poleron crop top', proveedor: 'General', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-311', tipo: 'POLERON MARCA ALGODON 25 KG TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-312', tipo: 'Poleron Marca Deportivo TOM Y JERRY 25 KG', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-313', tipo: 'Poleron S/G BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 100000, stockActual: 21, unidad: 'FARDO' },
  { codigo: 'MDF-314', tipo: 'Poleron S/G CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 90000, stockActual: 12, unidad: 'FARDO' },
  { codigo: 'MDF-315', tipo: 'Poleron S/G Canada 2,0', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 70000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-316', tipo: 'Poleron S/G TIGRE', proveedor: 'TIGRE', precioCosto: 0, precioSugerido: 55000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-317', tipo: 'Poleron S/G TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 80000, stockActual: 17, unidad: 'FARDO' },
  { codigo: 'MDF-318', tipo: 'Poleron Sin Gorro Marca  25 KG TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 240000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-320', tipo: 'Ravanas BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 10, unidad: 'FARDO' },
  { codigo: 'MDF-321', tipo: 'Retorno Traje de Baño Target', proveedor: 'TARGET', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-322', tipo: 'Ropa Clinica TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-323', tipo: 'Ropa de Casa "B" CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 110000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-324', tipo: 'Ropa de Casa A CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 150000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-325', tipo: 'Ropa de casa BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-326', tipo: 'Ropa De Casa Navidad CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-327', tipo: 'Ropa De Casa TIGRE', proveedor: 'TIGRE', precioCosto: 0, precioSugerido: 90000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-328', tipo: 'Ropa De Perro BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-329', tipo: 'Ropa De Trabajo', proveedor: 'General', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-330', tipo: 'Ropa ejercio premium beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-331', tipo: 'Ropa Mascota FE 20KG', proveedor: 'FE', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-332', tipo: 'Ropa Mascota IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-333', tipo: 'Ropa Sky Niño', proveedor: 'General', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-334', tipo: 'Sabana beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-335', tipo: 'Sabana Blanca CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 150000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-336', tipo: 'Sabana Franella CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-337', tipo: 'Sabanas bajeras', proveedor: 'General', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-338', tipo: 'Sabanas Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-339', tipo: 'Sabanas Franella BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-340', tipo: 'Saco Mantel', proveedor: 'General', precioCosto: 0, precioSugerido: 70000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-341', tipo: 'Shein Brand IM de', proveedor: 'IM', precioCosto: 0, precioSugerido: 150000, stockActual: 8, unidad: 'FARDO' },
  { codigo: 'MDF-342', tipo: 'Short 2da', proveedor: 'RT', precioCosto: 0, precioSugerido: 60000, stockActual: 14, unidad: 'FARDO' },
  { codigo: 'MDF-343', tipo: 'Short Boxer IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 170000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-344', tipo: 'Short Cargo CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-345', tipo: 'Short Cargo O/S 1', proveedor: 'RT', precioCosto: 0, precioSugerido: 140000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-346', tipo: 'Short Deportivo  Niño BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 250000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-347', tipo: 'Short deportivo Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-348', tipo: 'Short Deportivo Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 350000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-349', tipo: 'Short Hombre Plus Size IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-350', tipo: 'Short Juvenil Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 190000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-351', tipo: 'Short Mezclilla Beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-352', tipo: 'Short Mixto IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-353', tipo: 'Short Original canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-354', tipo: 'Short Sexy BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-355', tipo: 'Short Sexy Tigre', proveedor: 'TIGRE', precioCosto: 0, precioSugerido: 130000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-356', tipo: 'Shorts sexi canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-357', tipo: 'Skinny  Jeans CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-358', tipo: 'Sky Adulto IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 160000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-359', tipo: 'Sky Nieve Niño IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-360', tipo: 'Sky Niño JK', proveedor: 'JK', precioCosto: 0, precioSugerido: 140000, stockActual: 9, unidad: 'FARDO' },
  { codigo: 'MDF-361', tipo: 'Summer Brand 2DA IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 300000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-362', tipo: 'Summer Brand STD (Marca Verano) IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-363', tipo: 'Super niño invierno P1 IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-364', tipo: 'Surf  20 KG IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 90000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-365', tipo: 'Surtido Crema niño y adulto 1ra RT', proveedor: 'RT', precioCosto: 0, precioSugerido: 120000, stockActual: 17, unidad: 'FARDO' },
  { codigo: 'MDF-366', tipo: 'Surtido Crema Premium RT', proveedor: 'RT', precioCosto: 0, precioSugerido: 150000, stockActual: 100, unidad: '20 KILOS, 25 KILOS, PIEZA, FARDO' },
  { codigo: 'MDF-367', tipo: 'Surtido Juvenil Invierno P1 IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 180000, stockActual: 18, unidad: 'FARDO' },
  { codigo: 'MDF-368', tipo: 'Surtido Plush CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 100000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-369', tipo: 'Sweater  CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 60000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-370', tipo: 'Sweater Cardigan IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 50000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-371', tipo: 'Sweater Fashion Mujer POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-372', tipo: 'Sweater Hombre CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 150000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-373', tipo: 'Sweater Hombre POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 120000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-374', tipo: 'Sweater juvenil  BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 100000, stockActual: 12, unidad: 'FARDO' },
  { codigo: 'MDF-375', tipo: 'Sweater Largo BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 90000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-376', tipo: 'Sweater Mujer Moderno Premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-377', tipo: 'Sweater Niño CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-378', tipo: 'Sweater Pesado EMOJI', proveedor: 'General', precioCosto: 0, precioSugerido: 50000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-379', tipo: 'Sweater Pesado IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 50000, stockActual: 14, unidad: 'FARDO' },
  { codigo: 'MDF-380', tipo: 'Sweater Vestido 1RA IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 3, unidad: 'FARDO' },
  { codigo: 'MDF-381', tipo: 'Sweter hombre Premiun BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 2, unidad: 'FARDO' },
  { codigo: 'MDF-382', tipo: 'Talla Grande Invierno 1ra BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 140000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-383', tipo: 'Toallas Nuevas  POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 220000, stockActual: 4, unidad: 'FARDO' },
  { codigo: 'MDF-384', tipo: 'Traje De Baño', proveedor: 'General', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-385', tipo: 'Traje De Baño Hombre Canada', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 320000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-386', tipo: 'Traje De Baño Mujer  IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 100000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-387', tipo: 'Traje de Baño p1', proveedor: 'General', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-388', tipo: 'Traje De Baño POMS', proveedor: 'POMS', precioCosto: 0, precioSugerido: 80000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-389', tipo: 'Vestido De Novia CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 250000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-390', tipo: 'Vestido Fiesta TOM Y JERRY', proveedor: 'TOM Y JERRY', precioCosto: 0, precioSugerido: 320000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-391', tipo: 'Vestido Invierno CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 200000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-392', tipo: 'Vestido invierno premium BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 8, unidad: 'FARDO' },
  { codigo: 'MDF-393', tipo: 'Vestido Media Estacion IM', proveedor: 'IM', precioCosto: 0, precioSugerido: 140000, stockActual: 41, unidad: 'FARDO' },
  { codigo: 'MDF-394', tipo: 'vestido mini beta', proveedor: 'BETA', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-395', tipo: 'Vestido Niña', proveedor: 'General', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-396', tipo: 'Vestido Poliester', proveedor: 'General', precioCosto: 0, precioSugerido: 220000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-397', tipo: 'Vestido Polo', proveedor: 'General', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-398', tipo: 'Vestido Polo FE', proveedor: 'FE', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-399', tipo: 'Vestido Verano BETA', proveedor: 'BETA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-400', tipo: 'Vestido Verano CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 220000, stockActual: 1, unidad: 'FARDO' },
  { codigo: 'MDF-401', tipo: 'VESTIDOS POLO FE 2DA', proveedor: 'FE', precioCosto: 0, precioSugerido: 120000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-402', tipo: 'Winter Mix JK', proveedor: 'JK', precioCosto: 0, precioSugerido: 180000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-403', tipo: 'Winter Premium Platinium CANADA', proveedor: 'CANADA', precioCosto: 0, precioSugerido: 280000, stockActual: 0, unidad: 'FARDO' },
  { codigo: 'MDF-404', tipo: 'Zara  Invierno 25 KG', proveedor: 'ZARA', precioCosto: 0, precioSugerido: 220000, stockActual: 0, unidad: '25 KILOS' }
];

interface StoreContextType {
  currentUser: AuthSessionUser | null;
  isMasterAdmin: boolean;
  masterSecurity: MasterSecurityConfig | null;
  settings: { soundEnabled: boolean; cloudUrl: string; lastSync: string | null; dbConnected: boolean; lastError: string | null };
  updateSettings: (newSettings: any) => void;
  playSound: (type: 'click' | 'success' | 'transition') => void;
  login: (nombre: string, rol: StaffRole, meta?: { id?: string; isMaster?: boolean; pinVersion?: string }) => void;
  logout: () => void;
  verifyMasterPin: (pin: string) => Promise<boolean>;
  updateMasterPin: (currentPin: string, newPin: string) => Promise<{ success: boolean; message: string }>;
  verifyStaffPin: (member: StaffMember, pin: string) => Promise<boolean>;
  migrateLegacyStaffPins: () => Promise<number>;
  sales: Sale[];
  stock: StockItem[];
  staff: StaffMember[];
  purchases: Purchase[];
  carriers: string[];
  adjustments: CommissionAdjustment[];
  incidents: Incident[];
  addIncident: (incidentData: Omit<Incident, 'id' | 'codigoCaso' | 'createdAt' | 'updatedAt' | 'history' | 'comments' | 'attachments'>) => Promise<Incident>;
  updateIncident: (id: string, updatedFields: Partial<Incident>) => Promise<void>;
  addIncidentHistoryEvent: (id: string, description: string) => Promise<void>;
  addIncidentComment: (id: string, commentText: string) => Promise<void>;
  addIncidentAttachment: (id: string, attachment: { name: string; url: string; type: string }) => Promise<void>;
  deleteIncident: (id: string) => Promise<void>;
  addSale: (saleData: Partial<Sale>) => Promise<Sale>;
  reassignDuplicateSaleNumber: (saleId: string) => Promise<number>;
  updateSale: (id: string, updatedData: Partial<Sale>) => void;
  markAsSent: (saleId: string, notificationData?: { message?: string; pendiente?: boolean }) => void;
  revertDispatchToPending: (saleId: string) => Promise<boolean>;
  setSaleDispatchStatus: (saleId: string, targetStatus: SaleStatus, targetDispatchStatus?: DispatchStatus) => Promise<boolean>;
  markDepartureNotificationAsSent: (saleId: string) => Promise<void>;
  triggerDispatchWebhook: (sale: Sale, message: string) => Promise<boolean>;
  testDispatchWebhook: (testPhone: string, testMessage?: string) => Promise<{ success: boolean; message: string }>;
  updateDispatchStatus: (saleId: string, status: DispatchStatus) => void;
  updateDispatchItems: (saleId: string, quantity: number) => void;
  assignCarrier: (saleId: string, carrier: string) => void;
  assignAgency: (saleId: string, agency: string) => void;
  autoAssignPendingCarriers: () => Promise<number>;
  refreshSales: () => Promise<Sale[]>;
  addCarrier: (name: string) => void;
  removeCarrier: (name: string) => void;
  coupons: Coupon[];
  addCoupon: (coupon: Omit<Coupon, 'id' | 'createdAt'>) => void;
  redeemCoupon: (id: string, authorizedBy?: string) => void;
  redeemCouponByCode: (code: string, authorizedBy?: string) => void;
  deleteCoupon: (id: string) => void;
  cheques: Cheque[];
  addCheque: (cheque: Omit<Cheque, 'id' | 'pagado'>) => void;
  markChequeAsPaid: (id: string) => void;
  deleteCheque: (id: string) => void;
  clearAllSales: () => void;
  clearAllStock: () => Promise<void>;
  deleteSale: (id: string) => Promise<void>;
  deleteAllSales: () => Promise<void>;
  addStockItem: (item: Omit<StockItem, 'id' | 'disponible'>) => void;
  updateStockItem: (id: string, updatedData: Partial<StockItem>) => void;
  togglePromocion: (id: string) => void;
  removeStockItem: (id: string) => void;
  bulkAddStock: (items: Omit<StockItem, 'id' | 'disponible'>[]) => void;
  fixDuplicateStock: () => Promise<void>;
  fixDuplicateStockByName: () => Promise<void>;
  purgeUnusedStock: () => Promise<void>;
  resetToMasterStock: () => void;
  addStaff: (member: Omit<StaffMember, 'id' | 'activo'> & { activo?: boolean }) => Promise<void>;
  updateStaff: (id: string, updatedMember: Partial<StaffMember>) => Promise<void>;
  removeStaff: (id: string) => Promise<void>;
  addPurchase: (p: Omit<Purchase, 'id' | 'saldoPendiente' | 'abonos' | 'estado'> & { estado?: 'PAGADO' | 'PENDIENTE'; notas?: string }) => void;
  updatePurchase: (id: string, updatedData: Partial<Purchase>) => Promise<void>;
  removePurchase: (id: string) => void;
  addAbono: (purchaseId: string, monto: number, metodo: string, observacion: string, fecha?: string) => void;
  updateAbono: (purchaseId: string, abonoId: string, updatedData: Partial<Abono>) => Promise<void>;
  removeAbono: (purchaseId: string, abonoId: string) => void;
  usaPurchases: UsaPurchase[];
  addUsaPurchase: (p: Omit<UsaPurchase, 'id' | 'saldoPendienteUsd' | 'abonos'>) => Promise<void>;
  updateUsaPurchase: (id: string, updatedData: Partial<UsaPurchase>) => Promise<void>;
  removeUsaPurchase: (id: string) => Promise<void>;
  addUsaAbono: (purchaseId: string, abono: Omit<UsaAbono, 'id'>) => Promise<void>;
  updateUsaAbono: (purchaseId: string, abonoId: string, updatedData: Partial<UsaAbono>) => Promise<void>;
  removeUsaAbono: (purchaseId: string, abonoId: string) => Promise<void>;
  getStats: () => any;
  productionRecords: ProductionRecord[];
  addProductionRecord: (cantidad: number) => void;
  commissionValues: Record<string, number>;
  pagoReenfardado: number;
  updateAppValues: (newComisiones: Record<string, number>, newPagoReenfardado: number) => Promise<void>;
  syncWithCloud: (silent?: boolean) => Promise<boolean>;
  pushToCloud: (curSales: Sale[], curStock: StockItem[], curStaff: StaffMember[], curPurchases: Purchase[]) => Promise<void>;
  isSyncing: boolean;
  lastSync: string | null;
  stockHistory: StockHistoryEvent[];
  addStockHistoryEvent: (event: Omit<StockHistoryEvent, 'id' | 'fecha'>) => Promise<void>;
  archiveSalesBeforeDate: (cutoffDate: string, onProgress?: (current: number, total: number) => void) => Promise<{ archivedCount: number; remainingCount: number }>;
  fetchArchivedSales: () => Promise<Sale[]>;
  restoreArchivedSales: (salesToRestore: Sale[], onProgress?: (current: number, total: number) => void) => Promise<{ restoredCount: number }>;
  deleteArchivedSales: (saleIds: string[]) => Promise<void>;

  // Nómina, Sueldos, Adelantos, Préstamos y Pagos Extras
  salaryAdvances: SalaryAdvance[];
  addSalaryAdvance: (advance: Omit<SalaryAdvance, 'id' | 'createdAt'>) => Promise<SalaryAdvance>;
  updateSalaryAdvance: (id: string, updated: Partial<SalaryAdvance>) => Promise<void>;
  deleteSalaryAdvance: (id: string) => Promise<void>;

  salaryDeductions: SalaryDeduction[];
  addSalaryDeduction: (deduction: Omit<SalaryDeduction, 'id' | 'createdAt'>) => Promise<SalaryDeduction>;
  updateSalaryDeduction: (id: string, updated: Partial<SalaryDeduction>) => Promise<void>;
  deleteSalaryDeduction: (id: string) => Promise<void>;

  employeeLoans: EmployeeLoan[];
  addEmployeeLoan: (loan: Omit<EmployeeLoan, 'id' | 'saldoPendiente' | 'cuotasPagadas' | 'historialPagos' | 'createdAt' | 'updatedAt'>) => Promise<EmployeeLoan>;
  updateEmployeeLoan: (id: string, updated: Partial<EmployeeLoan>) => Promise<void>;
  deleteEmployeeLoan: (id: string) => Promise<void>;
  addLoanPayment: (loanId: string, payment: Omit<LoanPayment, 'id'>) => Promise<void>;

  workExtras: WorkExtra[];
  addWorkExtra: (extra: Omit<WorkExtra, 'id' | 'total' | 'createdAt'>) => Promise<WorkExtra>;
  bulkAddWorkExtras: (extras: Omit<WorkExtra, 'id' | 'total' | 'createdAt'>[]) => Promise<void>;
  updateWorkExtra: (id: string, updated: Partial<WorkExtra>) => Promise<void>;
  deleteWorkExtra: (id: string) => Promise<void>;

  payrollRecords: WeeklyPayrollRecord[];
  savePayrollRecord: (record: Omit<WeeklyPayrollRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<WeeklyPayrollRecord>;
  updatePayrollRecord: (id: string, updated: Partial<WeeklyPayrollRecord>) => Promise<void>;
  deletePayrollRecord: (id: string) => Promise<void>;

  // Asistencia Semanal y Días Trabajados (Base 6 días)
  weeklyAttendance: WeeklyAttendance[];
  saveWeeklyAttendance: (attendance: Omit<WeeklyAttendance, 'id' | 'updatedAt'>) => Promise<WeeklyAttendance>;
  deleteWeeklyAttendance: (id: string) => Promise<void>;

  // Noches de Lives TikTok ($15.000 / noche)
  tiktokLives: TikTokLiveRecord[];
  addTikTokLive: (live: Omit<TikTokLiveRecord, 'id' | 'total' | 'createdAt'>) => Promise<TikTokLiveRecord>;
  bulkAddTikTokLives: (lives: Omit<TikTokLiveRecord, 'id' | 'total' | 'createdAt'>[]) => Promise<void>;
  updateTikTokLive: (id: string, updated: Partial<TikTokLiveRecord>) => Promise<void>;
  deleteTikTokLive: (id: string) => Promise<void>;

  // Devoluciones de Venta
  saleReturns: SaleReturn[];
  addSaleReturn: (data: Omit<SaleReturn, 'id' | 'codigoDevolucion' | 'createdAt'>) => Promise<SaleReturn>;
  updateSaleReturn: (id: string, updated: Partial<SaleReturn>) => Promise<void>;
  deleteSaleReturn: (id: string) => Promise<void>;

  // Vales de Entrada de Mercadería y Contenedores
  valesEntrada: ValeEntrada[];
  addValeEntrada: (vale: Omit<ValeEntrada, 'id' | 'folio' | 'createdAt'>) => Promise<ValeEntrada>;
  deleteValeEntrada: (id: string, revertStock?: boolean) => Promise<void>;

  // Historial de Impresiones de Etiquetas
  labelPrintLogs: LabelPrintLog[];
  addLabelPrintLog: (log: Omit<LabelPrintLog, 'id' | 'fechaHora' | 'fechaFormateada' | 'esReimpresion' | 'numeroImpresion'> & { motivoReimpresion?: string }) => Promise<LabelPrintLog>;
  getSalePrintLogs: (saleId: string) => LabelPrintLog[];

  // Auditoría y Registro de Ventas Eliminadas (Números Bloqueados Permanentemente)
  deletedSales: DeletedSaleRecord[];
  highestSaleNumber: number;

  // Gastos Operacionales (Choferes / Camiones y Gastos Varios, Reembolso Sábados + Abonos mitad de semana) - SOLO ADMIN
  operationalExpenses: OperationalExpense[];
  operationalExpenseAbonos: OperationalExpenseAbono[];
  addOperationalExpense: (expense: Omit<OperationalExpense, 'id' | 'createdAt' | 'updatedAt' | 'registradoPor' | 'reembolsado' | 'semanaPago'> & { semanaPago?: string; reembolsado?: boolean }) => Promise<OperationalExpense>;
  updateOperationalExpense: (id: string, updated: Partial<OperationalExpense>) => Promise<void>;
  deleteOperationalExpense: (id: string) => Promise<void>;
  addOperationalExpenseAbono: (abono: Omit<OperationalExpenseAbono, 'id' | 'createdAt' | 'updatedAt' | 'registradoPor' | 'semanaPago'> & { semanaPago?: string }) => Promise<OperationalExpenseAbono>;
  updateOperationalExpenseAbono: (id: string, updated: Partial<OperationalExpenseAbono>) => Promise<void>;
  deleteOperationalExpenseAbono: (id: string) => Promise<void>;
  reimburseOperationalExpensesBatch: (expenseIds: string[], abonoIds: string[], metodoReembolso: string, observaciones?: string) => Promise<void>;
  revertOperationalExpenseReimbursement: (expenseIds: string[], abonoIds?: string[]) => Promise<void>;
}

// Safe storage wrapper to prevent Safari private mode exception crashes
const safeLocalStorage = {
  getItem: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn("Storage is blocked or unavailable:", e);
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn("Storage is blocked or unavailable:", e);
    }
  },
  removeItem: (key: string): void => {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.warn("Storage is blocked or unavailable:", e);
    }
  }
};

const safeSessionStorage = {
  getItem: (key: string): string | null => {
    try {
      return sessionStorage.getItem(key);
    } catch (e) {
      console.warn("Storage is blocked or unavailable:", e);
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      sessionStorage.setItem(key, value);
    } catch (e) {
      console.warn("Storage is blocked or unavailable:", e);
    }
  },
  removeItem: (key: string): void => {
    try {
      sessionStorage.removeItem(key);
    } catch (e) {
      console.warn("Storage is blocked or unavailable:", e);
    }
  }
};

const DEFAULT_COMMISSION_VALUES: Record<string, number> = {
  'Fardo Normal ($3.000)': 3000,
  'Fardo Promoción ($1.500)': 1500,
  'Medio Fardo ($1.500)': 1500,
  'Lote ($1.000)': 1000,
  'Mayorista ($1.500)': 1500,
  'Paca Grande ($8.000)': 8000
};
const DEFAULT_PAGO_REENFARDADO = 4000;

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider = ({ children }: React.PropsWithChildren<{}>) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [commissionValues, setCommissionValues] = useState<Record<string, number>>(() => {
    const saved = safeLocalStorage.getItem('mdf_commission_values');
    if (saved) {
      try {
        return { ...DEFAULT_COMMISSION_VALUES, ...JSON.parse(saved) };
      } catch (e) {
        return DEFAULT_COMMISSION_VALUES;
      }
    }
    return DEFAULT_COMMISSION_VALUES;
  });
  const [pagoReenfardado, setPagoReenfardado] = useState<number>(() => {
    const saved = safeLocalStorage.getItem('mdf_pago_reenfardado');
    return saved ? Number(saved) : DEFAULT_PAGO_REENFARDADO;
  });
  const [settings, setSettings] = useState(() => {
    const saved = safeLocalStorage.getItem('mdf_settings');
    const parsed = saved ? JSON.parse(saved) : {};
    return {
      soundEnabled: true,
      cloudUrl: '',
      lastSync: null,
      dbConnected: false,
      lastError: null,
      autoOpenWhatsAppOnDispatch: true,
      ...parsed
    };
  });

  const [sales, setSales] = useState<Sale[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_sales');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [stock, setStock] = useState<StockItem[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_stock');
    if (saved) return JSON.parse(saved);
    return [];
  });

  const [staff, setStaff] = useState<StaffMember[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_staff');
    return saved ? JSON.parse(saved) : [];
  });
  const [purchases, setPurchases] = useState<Purchase[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_purchases');
    return saved ? JSON.parse(saved) : [];
  });
  const [usaPurchases, setUsaPurchases] = useState<UsaPurchase[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_usa_purchases');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [carriers, setCarriers] = useState<string[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_carriers');
    const parsed = saved ? JSON.parse(saved) : [];
    // Ensure all default carriers are present
    const combined = Array.from(new Set([...DEFAULT_CARRIERS, ...parsed]));
    return combined.length > 0 ? combined : DEFAULT_CARRIERS;
  });
  
  const [adjustments, setAdjustments] = useState<CommissionAdjustment[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_adjustments');
    return saved ? JSON.parse(saved) : [];
  });
  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_coupons');
    return saved ? JSON.parse(saved) : [];
  });
  const [incidents, setIncidents] = useState<Incident[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_incidents');
    return saved ? JSON.parse(saved) : [];
  });
  const [cheques, setCheques] = useState<Cheque[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [productionRecords, setProductionRecords] = useState<ProductionRecord[]>([]);
  const [stockHistory, setStockHistory] = useState<StockHistoryEvent[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_stock_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [salaryAdvances, setSalaryAdvances] = useState<SalaryAdvance[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_salary_advances');
    return saved ? JSON.parse(saved) : [];
  });
  const [salaryDeductions, setSalaryDeductions] = useState<SalaryDeduction[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_salary_deductions');
    return saved ? JSON.parse(saved) : [];
  });
  const [employeeLoans, setEmployeeLoans] = useState<EmployeeLoan[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_employee_loans');
    return saved ? JSON.parse(saved) : [];
  });
  const [workExtras, setWorkExtras] = useState<WorkExtra[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_work_extras');
    return saved ? JSON.parse(saved) : [];
  });
  const [payrollRecords, setPayrollRecords] = useState<WeeklyPayrollRecord[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_payroll_records');
    return saved ? JSON.parse(saved) : [];
  });
  const [weeklyAttendance, setWeeklyAttendance] = useState<WeeklyAttendance[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_weekly_attendance');
    return saved ? JSON.parse(saved) : [];
  });
  const [tiktokLives, setTiktokLives] = useState<TikTokLiveRecord[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_tiktok_lives');
    return saved ? JSON.parse(saved) : [];
  });
  const [saleReturns, setSaleReturns] = useState<SaleReturn[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_sale_returns');
    return saved ? JSON.parse(saved) : [];
  });
  const [valesEntrada, setValesEntrada] = useState<ValeEntrada[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_vales_entrada');
    return saved ? JSON.parse(saved) : [];
  });

  // Historial de Impresiones de Etiquetas Térmicas
  const [labelPrintLogs, setLabelPrintLogs] = useState<LabelPrintLog[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_label_prints');
    return saved ? JSON.parse(saved) : [];
  });

  // Registro de Ventas Eliminadas / Números Bloqueados Definitivamente
  const [deletedSales, setDeletedSales] = useState<DeletedSaleRecord[]>(() => {
    const saved = safeLocalStorage.getItem('mdf_deleted_sales');
    return saved ? JSON.parse(saved) : [];
  });

  // Contador persistente del número de venta más alto asignado
  const [highestSaleNumber, setHighestSaleNumber] = useState<number>(() => {
    const saved = safeLocalStorage.getItem('mdf_highest_sale_number');
    return saved ? Number(saved) : 2000;
  });

  // Gastos Operacionales y Abonos de Mitad de Semana (Solo Admin)
  const [operationalExpenses, setOperationalExpenses] = useState<OperationalExpense[]>([]);
  const [operationalExpenseAbonos, setOperationalExpenseAbonos] = useState<OperationalExpenseAbono[]>([]);

  const isSyncingRef = useRef(false);

  const calculatePurchaseState = (purchase: Purchase) => {
    const totalAbonado = (purchase.abonos || []).reduce((acc, a) => acc + (Number(a.monto) || 0), 0);
    const saldoPendiente = Math.max(0, (Number(purchase.montoTotal) || 0) - totalAbonado);
    return {
      ...purchase,
      saldoPendiente,
      estado: saldoPendiente <= 0 ? 'PAGADO' : 'PENDIENTE' as 'PAGADO' | 'PENDIENTE'
    };
  };

  const calculateUsaPurchaseState = (purchase: UsaPurchase): UsaPurchase => {
    const totalAbonadoUsd = (purchase.abonos || []).reduce((acc, a) => acc + (Number(a.montoUsd) || 0), 0);
    const saldoPendienteUsd = Math.max(0, (Number(purchase.montoTotalUsd) || 0) - totalAbonadoUsd);
    let estado = purchase.estado || 'PENDIENTE';
    if (saldoPendienteUsd <= 0.001) {
      if (estado === 'PENDIENTE') estado = 'PAGADO';
    } else {
      if (estado === 'PAGADO') estado = 'PENDIENTE';
    }
    const tipoCambio = purchase.tipoCambioRef || 0;
    const montoTotalClpRef = purchase.montoTotalClpRef || (tipoCambio > 0 ? Math.round(purchase.montoTotalUsd * tipoCambio) : undefined);

    return {
      ...purchase,
      saldoPendienteUsd: Number(saldoPendienteUsd.toFixed(2)),
      montoTotalClpRef,
      estado
    };
  };

  const updateSettings = (newSettings: any) => {
    const updated = { ...settings, ...newSettings };
    setSettings(updated);
    safeLocalStorage.setItem('mdf_settings', JSON.stringify(updated));
  };

  const playSound = useCallback((type: 'click' | 'success' | 'transition') => {
    if (!settings.soundEnabled) return;
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      const now = ctx.currentTime;
      if (type === 'click') {
        osc.frequency.setValueAtTime(800, now); osc.frequency.exponentialRampToValueAtTime(100, now + 0.1);
        gain.gain.setValueAtTime(0.1, now); osc.start(now); osc.stop(now + 0.1);
      } else if (type === 'success') {
        osc.frequency.setValueAtTime(523.25, now); osc.frequency.setValueAtTime(659.25, now + 0.1);
        gain.gain.setValueAtTime(0.1, now); osc.start(now); osc.stop(now + 0.3);
      } else if (type === 'transition') {
        osc.frequency.setValueAtTime(400, now); osc.frequency.exponentialRampToValueAtTime(600, now + 0.15);
        gain.gain.setValueAtTime(0.05, now); osc.start(now); osc.stop(now + 0.15);
      }
    } catch (e) {}
  }, [settings.soundEnabled]);

  const pushToCloud = async (curSales: Sale[], curStock: StockItem[], curStaff: StaffMember[], curPurchases: Purchase[], curCarriers?: string[], curAdjustments?: CommissionAdjustment[]) => {
    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      
      curSales.forEach(s => batch.set(doc(db, 'sales', s.id), s));
      curStock.forEach(s => batch.set(doc(db, 'stock', s.id), s));
      if (isMasterAdminUser(currentUser)) {
        curStaff.forEach(s => batch.set(doc(db, 'staff', s.id), s));
      }
      curPurchases.forEach(p => batch.set(doc(db, 'purchases', p.id), p));
      (curAdjustments || adjustments).forEach(a => batch.set(doc(db, 'adjustments', a.id), a));
      
      batch.set(doc(db, 'config', 'carriers'), { list: curCarriers || carriers });
      
      await batch.commit();
      
      const now = new Date();
      const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      updateSettings({ dbConnected: true, lastError: null, lastSync: timeString });
    } catch (error: any) {
      updateSettings({ dbConnected: false, lastError: error.message });
      throw error;
    } finally {
      setIsSyncing(false);
    }
  };

  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(() => {
    const saved = safeSessionStorage.getItem('mdf_session');
    if (!saved) return null;
    try {
      const parsed = JSON.parse(saved) as AuthSessionUser;
      return parsed;
    } catch {
      return null;
    }
  });

  const [masterSecurity, setMasterSecurity] = useState<MasterSecurityConfig | null>(null);
  const isMasterAdmin = isMasterAdminUser(currentUser);
  // La copia local puede mostrarse antes que la respuesta del servidor. Una sesión solo se revoca
  // con datos confirmados por el servidor, nunca con la copia guardada en el equipo.
  const [staffConfirmed, setStaffConfirmed] = useState(false);
  const [masterConfirmed, setMasterConfirmed] = useState(false);

  const detectPublicCatalogRoute = () => {
    if (typeof window === 'undefined') return false;
    const hash = window.location.hash || '';
    const path = window.location.pathname || '';
    return hash.includes('catalogo-publico') || path.includes('catalogo-publico');
  };

  const [isPublicCatalogRoute, setIsPublicCatalogRoute] = useState<boolean>(detectPublicCatalogRoute);

  useEffect(() => {
    const handleRouteChange = () => {
      setIsPublicCatalogRoute(detectPublicCatalogRoute());
    };
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('popstate', handleRouteChange);
    return () => {
      window.removeEventListener('hashchange', handleRouteChange);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, []);

  const refreshSales = useCallback(async (): Promise<Sale[]> => {
    if (!currentUser) return [];
    setIsSyncing(true);
    try {
      // Optimización Blaze: en lugar de releer todo el historial (+11.000 ventas),
      // solo refresca ventas pendientes + últimos 7 días y las fusiona con el estado en vivo.
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const cutoffISO = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;

      const [pendingSnap, recentSnap] = await Promise.all([
        getDocs(query(collection(db, 'sales'), where('status', '==', SaleStatus.PENDIENTE))),
        getDocs(query(collection(db, 'sales'), where('fecha', '>=', cutoffISO)))
      ]);

      const updatedMap = new Map<string, Sale>();
      pendingSnap.docs.forEach(d => {
        const s = { ...d.data(), id: d.id } as Sale;
        updatedMap.set(s.id, s);
      });
      recentSnap.docs.forEach(d => {
        const s = { ...d.data(), id: d.id } as Sale;
        updatedMap.set(s.id, s);
      });

      let mergedResult: Sale[] = [];
      setSales(prev => {
        const nextMap = new Map<string, Sale>();
        prev.forEach(s => nextMap.set(s.id, s));
        updatedMap.forEach((s, id) => nextMap.set(id, s));
        mergedResult = Array.from(nextMap.values());
        return mergedResult;
      });

      const now = new Date();
      const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      updateSettings({ dbConnected: true, lastSync: timeString, lastError: null });
      return mergedResult;
    } catch (err: any) {
      console.error("Error al refrescar ventas desde Firestore:", err);
      updateSettings({ lastError: err.message });
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [currentUser]);

  const syncWithCloud = async (silent = false) => {
    return true;
  };

  useEffect(() => {
    let isCancelled = false;
    const unsubs: Array<() => void> = [];

    const initFirebase = async () => {
      try {
        // El catálogo público no necesita identificar al visitante.
        if (!auth.currentUser && (currentUser || !isPublicCatalogRoute)) {
          await signInAnonymously(auth);
        }
      } catch (error: any) {
        console.warn("Advertencia al iniciar sesión anónima en Firebase (se continuará sin auth):", error.code, error.message);
      }

      if (isCancelled) return;

      // CASO 1: Visitante público del Catálogo Black Friday / Público (sin sesión iniciada)
      // Solo consulta stock disponible (> 0) con caché local de 3 minutos.
      // CERO lecturas de ventas, clientes, sueldos, proveedores ni colecciones internas.
      if (!currentUser && isPublicCatalogRoute) {
        try {
          const CACHE_KEY = 'mdf_public_stock_cache_v1';
          const CACHE_TTL_MS = 3 * 60 * 1000;
          const cachedRaw = safeLocalStorage.getItem(CACHE_KEY);
          if (cachedRaw) {
            try {
              const parsed = JSON.parse(cachedRaw);
              if (parsed?.ts && Array.isArray(parsed?.items) && Date.now() - parsed.ts < CACHE_TTL_MS) {
                setStock(parsed.items);
                return;
              }
            } catch {}
          }
          const stockSnap = await getDocs(query(collection(db, 'stock'), where('stockActual', '>', 0)));
          if (isCancelled) return;
          const availableItems = stockSnap.docs.map(d => d.data() as StockItem);
          setStock(availableItems);
          safeLocalStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), items: availableItems }));
        } catch (error: any) {
          console.error("Error cargando stock para catálogo público:", error.code, error.message);
        }
        return;
      }

      // CASO 2: Pantalla de inicio de sesión (aún sin usuario autenticado)
      // Solo lee la colección liviana `staff` (~20 registros) y `config/master_security` para permitir el login.
      if (!currentUser) {
        try {
          unsubs.push(
            onSnapshot(collection(db, 'staff'), { includeMetadataChanges: true }, (snap) => {
              setStaffConfirmed(!snap.metadata.fromCache);
              setStaff(snap.docs.map(d => ({ ...d.data(), id: d.id } as StaffMember)));
            })
          );
          unsubs.push(
            onSnapshot(doc(db, 'config', 'master_security'), { includeMetadataChanges: true }, (docSnap) => {
              setMasterConfirmed(!docSnap.metadata.fromCache);
              if (docSnap.exists()) {
                setMasterSecurity(docSnap.data() as MasterSecurityConfig);
              } else {
                setMasterSecurity(null);
              }
            })
          );
        } catch (error: any) {
          console.error("Error cargando usuarios de acceso:", error.code, error.message);
        }
        return;
      }

      // CASO 3: Personal autenticado — suscripciones selectivas según rol
      const isAdmin = currentUser.rol === StaffRole.ADMIN;
      const isVendedor = currentUser.rol === StaffRole.VENDEDOR;
      const isBodegaOrDespacho = currentUser.rol === StaffRole.BODEGA || currentUser.rol === StaffRole.DESPACHO;
      const isPostVenta = currentUser.rol === StaffRole.POST_VENTA;
      const isCamilaVivar = (currentUser.nombre || '').toUpperCase() === 'CAMILA VIVAR';

      try {
        // Colecciones operativas base (requeridas por todo el personal)
        unsubs.push(
          onSnapshot(collection(db, 'sales'), (snap) => {
            const salesData = snap.docs.map(d => d.data() as Sale);
            setSales(salesData);
            const now = new Date();
            const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            updateSettings({ dbConnected: true, lastSync: timeString, lastError: null });
          }, (error) => {
            console.error("Error en listener de sales:", error);
            updateSettings({ dbConnected: false, lastError: error.message });
          })
        );
        unsubs.push(
          onSnapshot(collection(db, 'stock'), (snap) => {
            setStock(snap.docs.map(d => d.data() as StockItem));
          })
        );
        unsubs.push(
          onSnapshot(collection(db, 'staff'), { includeMetadataChanges: true }, (snap) => {
              setStaffConfirmed(!snap.metadata.fromCache);
            setStaff(snap.docs.map(d => ({ ...d.data(), id: d.id } as StaffMember)));
          })
        );
        unsubs.push(
          onSnapshot(doc(db, 'config', 'master_security'), { includeMetadataChanges: true }, (docSnap) => {
              setMasterConfirmed(!docSnap.metadata.fromCache);
            if (docSnap.exists()) {
              setMasterSecurity(docSnap.data() as MasterSecurityConfig);
            } else {
              setMasterSecurity(null);
            }
          })
        );
        unsubs.push(
          onSnapshot(doc(db, 'config', 'carriers'), (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data();
              if (data.list) setCarriers(data.list);
            }
          })
        );
        unsubs.push(
          onSnapshot(doc(db, 'config', 'app_values'), (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data();
              if (data.comisiones) setCommissionValues({ ...DEFAULT_COMMISSION_VALUES, ...data.comisiones });
              if (typeof data.pagoReenfardado === 'number') setPagoReenfardado(data.pagoReenfardado);
            }
          })
        );
        unsubs.push(
          onSnapshot(doc(db, 'config', 'sales_counter'), (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data();
              if (typeof data.lastSaleNumber === 'number') {
                setHighestSaleNumber(prev => Math.max(prev, data.lastSaleNumber));
                safeLocalStorage.setItem('mdf_highest_sale_number', String(data.lastSaleNumber));
              }
            }
          })
        );

        // Ventas, CRM y comisiones (Admin + Vendedoras)
        if (isAdmin || isVendedor) {
          unsubs.push(
            onSnapshot(collection(db, 'customers'), (snapshot) => {
              setCustomers(snapshot.docs.map(d => d.data() as Customer));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'adjustments'), (snap) => {
              setAdjustments(snap.docs.map(d => d.data() as CommissionAdjustment));
            })
          );
        }

        // Etiquetado y ventas eliminadas (Admin + Vendedoras + Bodega/Despacho)
        if (isAdmin || isVendedor || isBodegaOrDespacho) {
          unsubs.push(
            onSnapshot(collection(db, 'label_prints'), (snap) => {
              const logs = snap.docs.map(d => ({ ...d.data(), id: d.id } as LabelPrintLog));
              logs.sort((a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime());
              setLabelPrintLogs(logs);
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'deleted_sales'), (snap) => {
              const recs = snap.docs.map(d => ({ ...d.data(), id: d.id } as DeletedSaleRecord));
              recs.sort((a, b) => (b.numeroVenta || 0) - (a.numeroVenta || 0));
              setDeletedSales(recs);
            })
          );
        }

        // Movimientos de bodega (Admin + Bodega/Despacho)
        if (isAdmin || isBodegaOrDespacho) {
          unsubs.push(
            onSnapshot(collection(db, 'stock_history'), (snap) => {
              setStockHistory(snap.docs.map(d => d.data() as StockHistoryEvent));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'vales_entrada'), (snap) => {
              setValesEntrada(snap.docs.map(d => ({ ...d.data(), id: d.id } as ValeEntrada)));
            })
          );
        }

        // Post-Venta y cupones (Admin + Post-Venta)
        if (isAdmin || isPostVenta) {
          unsubs.push(
            onSnapshot(collection(db, 'incidents'), (snap) => {
              setIncidents(snap.docs.map(d => ({ ...d.data(), id: d.id } as Incident)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'coupons'), (snap) => {
              setCoupons(snap.docs.map(d => d.data() as Coupon));
            })
          );
        }

        // Producción (Admin + Camila Vivar)
        if (isAdmin || isCamilaVivar) {
          unsubs.push(
            onSnapshot(collection(db, 'produccion'), (snap) => {
              setProductionRecords(snap.docs.map(d => ({ ...d.data(), id: d.id } as ProductionRecord)));
            })
          );
        }

        // Colecciones exclusivas de Administración (Proveedores, Cheques, Sueldos, Devoluciones)
        if (isAdmin) {
          unsubs.push(
            onSnapshot(collection(db, 'purchases'), (snap) => {
              setPurchases(snap.docs.map(d => d.data() as Purchase));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'usa_purchases'), (snap) => {
              setUsaPurchases(snap.docs.map(d => ({ ...d.data(), id: d.id } as UsaPurchase)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'cheques'), (snap) => {
              setCheques(snap.docs.map(d => ({ ...d.data(), id: d.id } as Cheque)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'salary_advances'), (snap) => {
              setSalaryAdvances(snap.docs.map(d => ({ ...d.data(), id: d.id } as SalaryAdvance)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'salary_deductions'), (snap) => {
              const list = snap.docs.map(d => ({ ...d.data(), id: d.id } as SalaryDeduction));
              setSalaryDeductions(list);
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'employee_loans'), (snap) => {
              setEmployeeLoans(snap.docs.map(d => ({ ...d.data(), id: d.id } as EmployeeLoan)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'work_extras'), (snap) => {
              setWorkExtras(snap.docs.map(d => ({ ...d.data(), id: d.id } as WorkExtra)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'payroll_records'), (snap) => {
              setPayrollRecords(snap.docs.map(d => ({ ...d.data(), id: d.id } as WeeklyPayrollRecord)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'weekly_attendance'), (snap) => {
              setWeeklyAttendance(snap.docs.map(d => ({ ...d.data(), id: d.id } as WeeklyAttendance)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'tiktok_lives'), (snap) => {
              setTiktokLives(snap.docs.map(d => ({ ...d.data(), id: d.id } as TikTokLiveRecord)));
            })
          );
          unsubs.push(
            onSnapshot(collection(db, 'devoluciones'), (snap) => {
              setSaleReturns(snap.docs.map(d => ({ ...d.data(), id: d.id } as SaleReturn)));
            })
          );
          unsubs.push(
            onSnapshot(
              collection(db, 'operational_expenses'),
              (snap) => {
                const list = snap.docs.map(d => ({ ...d.data(), id: d.id } as OperationalExpense));
                list.sort((a, b) => {
                  const dtA = `${a.fecha || ''}T${a.hora || '00:00'}`;
                  const dtB = `${b.fecha || ''}T${b.hora || '00:00'}`;
                  return dtB.localeCompare(dtA);
                });
                setOperationalExpenses(list);
              },
              (err) => {
                console.error('Error escuchando operational_expenses:', err);
              }
            )
          );
          unsubs.push(
            onSnapshot(
              collection(db, 'operational_expense_abonos'),
              (snap) => {
                const list = snap.docs.map(d => ({ ...d.data(), id: d.id } as OperationalExpenseAbono));
                list.sort((a, b) => {
                  const dtA = `${a.fecha || ''}T${a.hora || '00:00'}`;
                  const dtB = `${b.fecha || ''}T${b.hora || '00:00'}`;
                  return dtB.localeCompare(dtA);
                });
                setOperationalExpenseAbonos(list);
              },
              (err) => {
                console.error('Error escuchando operational_expense_abonos:', err);
              }
            )
          );
        }
      } catch (error: any) {
        console.error("Error al suscribirse a colecciones de Firebase:", error.code, error.message);
      }
    };

    initFirebase();

    return () => {
      isCancelled = true;
      unsubs.forEach(u => {
        try { u(); } catch {}
      });
    };
  }, [currentUser?.rol, currentUser?.nombre, isPublicCatalogRoute]);

  useEffect(() => {
    safeLocalStorage.setItem('mdf_settings', JSON.stringify(settings));
    safeLocalStorage.setItem('mdf_carriers', JSON.stringify(carriers));
  }, [settings, carriers]);

  useEffect(() => {
    safeLocalStorage.setItem('mdf_commission_values', JSON.stringify(commissionValues));
    safeLocalStorage.setItem('mdf_pago_reenfardado', String(pagoReenfardado));
  }, [commissionValues, pagoReenfardado]);

  const login = (
    nombre: string,
    rol: StaffRole,
    meta?: { id?: string; isMaster?: boolean; pinVersion?: string }
  ) => {
    const isMasterFlag = meta?.isMaster === true && meta?.id === MASTER_ADMIN_ID;
    const user: AuthSessionUser = {
      id: meta?.id,
      nombre: isMasterFlag ? MASTER_ADMIN_NAME : nombre,
      rol: isMasterFlag ? StaffRole.ADMIN : rol,
      isMaster: isMasterFlag,
      pinVersion: meta?.pinVersion
    };
    setCurrentUser(user);
    safeSessionStorage.setItem('mdf_session', JSON.stringify(user));
    playSound('success');
    syncWithCloud();
  };

  const logout = () => {
    setCurrentUser(null);
    safeSessionStorage.removeItem('mdf_session');
    playSound('click');
  };

  const verifyMasterPin = useCallback(async (pin: string): Promise<boolean> => {
    const cleaned = (pin || '').trim();
    if (!cleaned) return false;

    let sec = masterSecurity;
    if (!sec) {
      try {
        const snap = await getDoc(doc(db, 'config', 'master_security'));
        if (snap.exists()) {
          sec = snap.data() as MasterSecurityConfig;
          setMasterSecurity(sec);
        }
      } catch (err) {
        console.warn('No se pudo consultar config/master_security:', err);
      }
    }

    if (sec?.pinHash && sec?.pinSalt) {
      return verifyPinAgainstHash(cleaned, sec.pinHash, sec.pinSalt);
    }

    return cleaned === LEGACY_DEFAULT_MASTER_PIN;
  }, [masterSecurity]);

  const updateMasterPin = useCallback(async (currentPin: string, newPin: string): Promise<{ success: boolean; message: string }> => {
    if (!isMasterAdminUser(currentUser)) {
      return {
        success: false,
        message: 'Solo la cuenta ADMINISTRADOR MAESTRO puede cambiar la clave maestra.'
      };
    }

    const formatCheck = validatePinFormat(newPin);
    if (!formatCheck.valid) {
      return { success: false, message: formatCheck.message || 'Formato de clave inválido.' };
    }

    const currentValid = await verifyMasterPin(currentPin);
    if (!currentValid) {
      return { success: false, message: 'La clave maestra actual es incorrecta.' };
    }

    const { pinHash, pinSalt } = await createPinHashRecord(newPin.trim());
    const updatedAt = new Date().toISOString();
    const newConfig: MasterSecurityConfig = {
      pinHash,
      pinSalt,
      updatedAt,
      updatedBy: MASTER_ADMIN_NAME,
      isCustomPin: true
    };

    await setDoc(doc(db, 'config', 'master_security'), newConfig);
    setMasterSecurity(newConfig);

    // Actualizar versión en esta sesión para que este dispositivo continúe activo y las demás sesiones maestras se cierren
    const refreshedSession: AuthSessionUser = {
      id: MASTER_ADMIN_ID,
      nombre: MASTER_ADMIN_NAME,
      rol: StaffRole.ADMIN,
      isMaster: true,
      pinVersion: updatedAt
    };
    setCurrentUser(refreshedSession);
    safeSessionStorage.setItem('mdf_session', JSON.stringify(refreshedSession));

    return {
      success: true,
      message: 'Clave maestra actualizada y cifrada correctamente. Cualquier otra sesión abierta con la clave anterior será cerrada.'
    };
  }, [currentUser, verifyMasterPin]);

  const verifyStaffPin = useCallback(async (member: StaffMember, pin: string): Promise<boolean> => {
    return verifyStaffMemberPin(member, pin);
  }, []);

  // Anota en silencio qué equipos usa el personal. No condiciona el ingreso ni la sesión.
  useEffect(() => {
    if (!currentUser) return;
    return onAuthStateChanged(auth, (identity) => {
      void registerDevice(identity?.uid, currentUser, navigator.userAgent, {
        read: async (uid) => { const s = await getDoc(doc(db, DEVICES, uid)); return s.exists() ? s.data() : null; },
        write: (uid, record) => setDoc(doc(db, DEVICES, uid), record)
      });
    });
  }, [currentUser?.nombre, currentUser?.rol]);

  // Revocación automática de sesiones en vivo si el Administrador Maestro cambia la contraseña,
  // desactiva la cuenta, quita el acceso al sistema o modifica el rol del colaborador.
  useEffect(() => {
    if (!currentUser) return;

    const forceSignOut = () => {
      setCurrentUser(null);
      safeSessionStorage.removeItem('mdf_session');
    };

    if (isMasterAdminUser(currentUser)) {
      if (
        masterConfirmed &&
        masterSecurity?.updatedAt &&
        currentUser.pinVersion !== undefined &&
        currentUser.pinVersion !== masterSecurity.updatedAt
      ) {
        forceSignOut();
      }
      return;
    }

    if (!staffConfirmed || staff.length === 0) return;

    const matched = currentUser.id
      ? staff.find(m => m.id === currentUser.id)
      : staff.find(m => m.nombre === currentUser.nombre);

    if (
      !matched ||
      matched.activo === false ||
      matched.tieneAccesoSistema === false ||
      matched.soloNomina === true ||
      (currentUser.pinVersion !== undefined && (matched.pinUpdatedAt || '') !== currentUser.pinVersion)
    ) {
      forceSignOut();
      return;
    }

    if (matched.rol !== currentUser.rol || matched.nombre !== currentUser.nombre) {
      const syncedUser: AuthSessionUser = {
        ...currentUser,
        id: matched.id,
        nombre: matched.nombre,
        rol: matched.rol as StaffRole,
        isMaster: false
      };
      setCurrentUser(syncedUser);
      safeSessionStorage.setItem('mdf_session', JSON.stringify(syncedUser));
    }
  }, [staff, masterSecurity, currentUser, staffConfirmed, masterConfirmed]);

  const addSale = async (saleData: Partial<Sale>) => {
    const now = new Date();
    const isMayorista = saleData.esMayorista === true;
    const rawItems = saleData.items || [];
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const items = rawItems.map(item => {
      const resolved = resolveCommissionForSaleEntry({
        codigo: item.codigoFardo,
        requested: item.tipoComision,
        esMayorista: isMayorista || item.esMayorista === true,
        valorUnitario: item.valorUnitario,
        cantidad: item.cantidad,
        precioStockReferencia: item.precioStockReferencia,
        fecha: todayIso,
        stock,
        checkStockPromoFlag: true
      });
      return {
        ...item,
        tipoComision: resolved.tipoComision,
        esMayorista: resolved.tipoComision === CommissionType.MAYORISTA,
        precioStockReferencia: resolved.referenceStockPrice,
        esPromoPorPrecio: resolved.isAutoPromoByPrice
      };
    });
    
    // Calculate total
    const total = saleData.tipoVenta === SaleType.NOTA_VENTA 
       ? items.reduce((acc, item) => acc + item.valorUnitario * item.cantidad, 0)
       : (saleData.valorUnitario || 0) * (saleData.cantidad || 1);

    const singleResolved = resolveCommissionForSaleEntry({
      codigo: saleData.codigoFardo,
      requested: saleData.tipoComision,
      variante: saleData.variante,
      esMayorista: isMayorista,
      valorUnitario: saleData.valorUnitario,
      total: saleData.tipoVenta === SaleType.NOTA_VENTA ? undefined : total,
      cantidad: saleData.cantidad || 1,
      precioStockReferencia: saleData.precioStockReferencia,
      fecha: todayIso,
      stock,
      checkStockPromoFlag: true
    });
    const defaultCommission = singleResolved.tipoComision;

    // Piso local de seguridad (nunca inferior a ventas activas, eliminadas o contador conocido)
    const activeMax = sales.length > 0 ? Math.max(...sales.map(s => Number(s.numeroVenta) || 0)) : 0;
    const deletedMax = deletedSales.length > 0 ? Math.max(...deletedSales.map(d => Number(d.numeroVenta) || 0)) : 0;
    const localFloor = Math.max(highestSaleNumber, activeMax, deletedMax, 2000);
    const localOccupiedNumbers = new Set<number>([
      ...sales.map(s => Number(s.numeroVenta) || 0),
      ...deletedSales.map(d => Number(d.numeroVenta) || 0)
    ]);

    // Agrupar descuentos de stock por código para evitar actualizaciones duplicadas dentro de la transacción
    const stockDecrements = new Map<string, number>();
    if (saleData.tipoVenta === SaleType.NOTA_VENTA) {
      for (const item of items) {
        if (!item.esManual && item.codigoFardo) {
          const code = item.codigoFardo.trim();
          if (code && !code.includes('/')) {
            stockDecrements.set(code, (stockDecrements.get(code) || 0) + (Number(item.cantidad) || 0));
          }
        }
      }
    } else if (saleData.codigoFardo && !saleData.esManual) {
      const code = saleData.codigoFardo.trim();
      const qty = Number(saleData.cantidad) || 0;
      if (code && !code.includes('/') && qty > 0) {
        stockDecrements.set(code, (stockDecrements.get(code) || 0) + qty);
      }
    }

    const resolvedCarrier = saleData.transportista || suggestCarrierForSale(saleData.agencia, saleData.tipoDespacho, saleData.direccion) || undefined;
    const newSaleRef = doc(collection(db, 'sales'));

    const baseSaleFields = {
      ...saleData,
      transportista: resolvedCarrier,
      esMayorista: isMayorista,
      items: saleData.tipoVenta === SaleType.NOTA_VENTA ? items : saleData.items,
      total,
      id: newSaleRef.id,
      fecha: todayIso,
      hora: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: SaleStatus.PENDIENTE,
      enviado: false,
      datosCompletos: saleData.tipoVenta === SaleType.NORMAL || saleData.tipoVenta === SaleType.NOTA_VENTA,
      estadoDespacho: DispatchStatus.PREPARACION,
      itemsDespachados: 0,
      tipoDespacho: saleData.tipoDespacho || '',
      timestamp: now.toISOString(),
      tipoComision: defaultCommission,
      precioStockReferencia: saleData.tipoVenta === SaleType.NOTA_VENTA ? undefined : singleResolved.referenceStockPrice,
      esPromoPorPrecio: saleData.tipoVenta === SaleType.NOTA_VENTA ? undefined : singleResolved.isAutoPromoByPrice
    };

    try {
      // Transacción atómica en Firestore: garantiza N° de venta 100% único aunque 2 o más vendedoras
      // registren ventas en el mismo milisegundo (incluso para la misma clienta).
      const assignedSale = await runTransaction(db, async (transaction) => {
        const counterRef = doc(db, 'config', 'sales_counter');
        const counterSnap = await transaction.get(counterRef);
        const serverLast = counterSnap.exists() && typeof counterSnap.data()?.lastSaleNumber === 'number'
          ? Number(counterSnap.data()!.lastSaleNumber)
          : 0;

        // Leer documentos de stock antes de escribir (requisito de transacciones en Firestore)
        const existingStockRefs: Array<{ ref: ReturnType<typeof doc>; qty: number }> = [];
        for (const [code, qty] of stockDecrements.entries()) {
          if (qty <= 0) continue;
          const stockRef = doc(db, 'stock', code);
          const stockSnap = await transaction.get(stockRef);
          if (stockSnap.exists()) {
            existingStockRefs.push({ ref: stockRef, qty });
          }
        }

        // Reservar un número estrictamente incremental y único en el registro `sale_numbers`
        let candidate = Math.max(serverLast, localFloor) + 1;
        while (localOccupiedNumbers.has(candidate)) {
          candidate++;
        }

        let reservationRef = doc(db, 'sale_numbers', String(candidate));
        let reservationSnap = await transaction.get(reservationRef);
        let guard = 0;
        while (reservationSnap.exists() && guard < 25) {
          candidate++;
          while (localOccupiedNumbers.has(candidate)) {
            candidate++;
          }
          reservationRef = doc(db, 'sale_numbers', String(candidate));
          reservationSnap = await transaction.get(reservationRef);
          guard++;
        }

        const finalizedSale: Sale = {
          ...baseSaleFields,
          numeroVenta: candidate
        } as Sale;

        const cleanSale = cleanUndefined(finalizedSale);

        // Escrituras atómicas: reserva única + contador global + venta + descuento de stock
        transaction.set(reservationRef, {
          numeroVenta: candidate,
          saleId: newSaleRef.id,
          cliente: finalizedSale.cliente || '',
          vendedor: finalizedSale.vendedor || '',
          createdAt: now.toISOString()
        });

        transaction.set(counterRef, {
          lastSaleNumber: candidate,
          updatedAt: now.toISOString()
        }, { merge: true });

        transaction.set(newSaleRef, cleanSale);

        for (const { ref: stockRef, qty } of existingStockRefs) {
          transaction.update(stockRef, {
            stockActual: increment(-qty)
          });
        }

        return finalizedSale;
      });

      console.log("Sale registered atomically with unique number:", assignedSale.numeroVenta, assignedSale.id);
      setSales(prev => [assignedSale, ...prev.filter(s => s.id !== assignedSale.id)]);
      setHighestSaleNumber(prev => Math.max(prev, assignedSale.numeroVenta));
      safeLocalStorage.setItem('mdf_highest_sale_number', String(Math.max(highestSaleNumber, assignedSale.numeroVenta)));
      return assignedSale;
    } catch (error: any) {
      console.error("Error adding sale:", error);
      const detail = error?.code === 'resource-exhausted'
        ? 'Se alcanzó temporalmente la cuota de Firebase. Intenta en unos segundos.'
        : (error?.message ? `Detalle: ${error.message}` : 'Verifica tu conexión e intenta nuevamente.');
      alert(`Error al registrar venta. ${detail}`);
      throw error;
    }
  };

  const reassignDuplicateSaleNumber = async (saleId: string): Promise<number> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede reasignar un número de venta duplicado.");
      throw new Error("Permisos insuficientes");
    }

    const targetSale = sales.find(s => s.id === saleId);
    if (!targetSale) {
      throw new Error("Venta no encontrada");
    }

    const activeMax = sales.length > 0 ? Math.max(...sales.map(s => Number(s.numeroVenta) || 0)) : 0;
    const deletedMax = deletedSales.length > 0 ? Math.max(...deletedSales.map(d => Number(d.numeroVenta) || 0)) : 0;
    const localFloor = Math.max(highestSaleNumber, activeMax, deletedMax, 2000);
    const localOccupiedNumbers = new Set<number>([
      ...sales.map(s => Number(s.numeroVenta) || 0),
      ...deletedSales.map(d => Number(d.numeroVenta) || 0)
    ]);

    const nowIso = new Date().toISOString();

    const newNumber = await runTransaction(db, async (transaction) => {
      const counterRef = doc(db, 'config', 'sales_counter');
      const saleRef = doc(db, 'sales', saleId);
      const [counterSnap, saleSnap] = await Promise.all([
        transaction.get(counterRef),
        transaction.get(saleRef)
      ]);

      if (!saleSnap.exists()) {
        throw new Error("La venta ya no existe en Firestore.");
      }

      const serverLast = counterSnap.exists() && typeof counterSnap.data()?.lastSaleNumber === 'number'
        ? Number(counterSnap.data()!.lastSaleNumber)
        : 0;

      let candidate = Math.max(serverLast, localFloor) + 1;
      while (localOccupiedNumbers.has(candidate)) {
        candidate++;
      }

      let reservationRef = doc(db, 'sale_numbers', String(candidate));
      let reservationSnap = await transaction.get(reservationRef);
      let guard = 0;
      while (reservationSnap.exists() && guard < 25) {
        candidate++;
        while (localOccupiedNumbers.has(candidate)) {
          candidate++;
        }
        reservationRef = doc(db, 'sale_numbers', String(candidate));
        reservationSnap = await transaction.get(reservationRef);
        guard++;
      }

      const oldNum = Number(saleSnap.data()?.numeroVenta) || targetSale.numeroVenta;
      const existingObs = String(saleSnap.data()?.observaciones || '');
      const auditTag = `[N° corregido de #${oldNum} a #${candidate} por duplicidad]`;
      const updatedObs = existingObs.includes(auditTag)
        ? existingObs
        : (existingObs ? `${existingObs} • ${auditTag}` : auditTag);

      transaction.set(reservationRef, {
        numeroVenta: candidate,
        saleId,
        cliente: targetSale.cliente || '',
        vendedor: targetSale.vendedor || '',
        reassignedFrom: oldNum,
        createdAt: nowIso
      });

      transaction.set(counterRef, {
        lastSaleNumber: candidate,
        updatedAt: nowIso
      }, { merge: true });

      transaction.update(saleRef, {
        numeroVenta: candidate,
        observaciones: updatedObs
      });

      return candidate;
    });

    // Sincronizar historial de impresiones de etiquetas vinculado a esta venta
    try {
      const matchingLogs = labelPrintLogs.filter(l => l.saleId === saleId);
      if (matchingLogs.length > 0) {
        const logBatch = writeBatch(db);
        matchingLogs.forEach(log => {
          logBatch.update(doc(db, 'label_prints', log.id), { numeroVenta: newNumber });
        });
        await logBatch.commit();
      }
    } catch (logErr) {
      console.error("Error actualizando número en historial de etiquetas:", logErr);
    }

    setSales(prev => prev.map(s => s.id === saleId ? { ...s, numeroVenta: newNumber } : s));
    setHighestSaleNumber(prev => Math.max(prev, newNumber));
    safeLocalStorage.setItem('mdf_highest_sale_number', String(Math.max(highestSaleNumber, newNumber)));
    playSound('success');
    return newNumber;
  };

  const addProductionRecord = async (cantidad: number) => {
    const record: ProductionRecord = {
      id: Math.random().toString(36).substr(2, 9),
      fecha: new Date().toISOString(),
      cantidad,
      totalPagar: cantidad * pagoReenfardado
    };
    await setDoc(doc(db, 'produccion', record.id), record);
    playSound('success');
  };

  const deleteProductionRecord = (id: string) => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede borrar registros de producción.");
      return;
    }
    deleteDoc(doc(db, 'produccion', id));
    playSound('click');
  };

  const updateAppValues = async (newComisiones: Record<string, number>, newPagoReenfardado: number) => {
    try {
      await setDoc(doc(db, 'config', 'app_values'), {
        comisiones: newComisiones,
        pagoReenfardado: newPagoReenfardado
      });
      setCommissionValues(newComisiones);
      setPagoReenfardado(newPagoReenfardado);
      playSound('success');
    } catch (error) {
      console.error("Error al actualizar valores de comisiones/pago:", error);
      alert("Error al actualizar la configuración en Firebase.");
    }
  };

  const updateSale = (id: string, updatedData: Partial<Sale>) => {
    const sale = sales.find(s => s.id === id);
    if (sale) {
      if (sale.datosCompletos && updatedData.total !== undefined && updatedData.total !== sale.total && currentUser?.rol !== StaffRole.ADMIN) {
        alert("Solo el administrador puede editar el precio de una venta completada.");
        return;
      }
      if (
        (sale.status === SaleStatus.ENVIADO || sale.enviado) && 
        (updatedData.status === SaleStatus.PENDIENTE || updatedData.enviado === false) && 
        currentUser?.rol !== StaffRole.ADMIN
      ) {
        alert("Solo la cuenta Administrador tiene la potestad de cambiar un despacho completado a estado Pendiente.");
        return;
      }
      const mergedSale: Sale = { ...sale, ...updatedData };
      const shouldReevaluateCommission =
        updatedData.codigoFardo !== undefined ||
        updatedData.valorUnitario !== undefined ||
        updatedData.total !== undefined ||
        updatedData.cantidad !== undefined ||
        updatedData.variante !== undefined ||
        updatedData.esMayorista !== undefined ||
        updatedData.tipoComision !== undefined ||
        updatedData.items !== undefined;

      let updatedSale: Sale = mergedSale;
      if (shouldReevaluateCommission) {
        if (mergedSale.items && mergedSale.items.length > 0) {
          const recalculatedItems = mergedSale.items.map(item => {
            const resolved = resolveCommissionForSaleEntry({
              codigo: item.codigoFardo,
              requested: item.tipoComision,
              esMayorista: mergedSale.esMayorista === true || item.esMayorista === true,
              valorUnitario: item.valorUnitario,
              cantidad: item.cantidad,
              precioStockReferencia: item.precioStockReferencia,
              fecha: mergedSale.fecha,
              stock,
              checkStockPromoFlag: false
            });
            return {
              ...item,
              tipoComision: resolved.tipoComision,
              precioStockReferencia: resolved.referenceStockPrice,
              esPromoPorPrecio: resolved.isAutoPromoByPrice
            };
          });
          updatedSale = { ...mergedSale, items: recalculatedItems };
        } else {
          const resolved = resolveCommissionForSaleEntry({
            codigo: mergedSale.codigoFardo,
            requested: mergedSale.tipoComision,
            variante: mergedSale.variante,
            esMayorista: mergedSale.esMayorista === true,
            valorUnitario: mergedSale.valorUnitario,
            total: mergedSale.total,
            cantidad: mergedSale.cantidad || 1,
            precioStockReferencia: mergedSale.precioStockReferencia,
            fecha: mergedSale.fecha,
            stock,
            checkStockPromoFlag: false
          });
          updatedSale = {
            ...mergedSale,
            tipoComision: resolved.tipoComision,
            precioStockReferencia: resolved.referenceStockPrice,
            esPromoPorPrecio: resolved.isAutoPromoByPrice
          };
        }
      }

      setSales(prev => prev.map(s => s.id === id ? updatedSale : s));
      setDoc(doc(db, 'sales', id), cleanUndefined(updatedSale)).catch(err => {
        console.error("Error al actualizar venta en Firestore:", err);
        setSales(prev => prev.map(s => s.id === id ? sale : s));
      });
    }
  };

  const markAsSent = (saleId: string, notificationData?: { message?: string; pendiente?: boolean }) => {
    const sale = sales.find(s => s.id === saleId);
    if (sale) {
      const isLocal = sale.tipoDespacho === DispatchType.RETIRO || (sale.juntaCompra && sale.juntaCompra !== 'DESPACHO INMEDIATO');
      const updatedSale: Sale = { 
        ...sale, 
        status: SaleStatus.ENVIADO, 
        enviado: true, 
        fechaDespacho: new Date().toISOString(), 
        estadoDespacho: isLocal ? DispatchStatus.ENTREGADO : DispatchStatus.EN_RUTA,
        notificacionSalidaPendiente: false,
        notificacionSalidaFecha: new Date().toISOString(),
        notificacionSalidaMensaje: notificationData?.message || sale.notificacionSalidaMensaje
      };
      setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
      playSound('success');
      setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale)).catch(err => {
        console.error("Error al marcar como enviado en Firestore:", err);
        setSales(prev => prev.map(s => s.id === saleId ? sale : s));
      });
    }
  };

  const markDepartureNotificationAsSent = async (saleId: string) => {
    const sale = sales.find(s => s.id === saleId);
    if (sale) {
      const updatedSale: Sale = {
        ...sale,
        notificacionSalidaPendiente: false,
        notificacionSalidaEnviada: true
      };
      setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
      try {
        await setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale));
      } catch (err) {
        console.error("Error al marcar notificación como enviada en Firestore:", err);
        setSales(prev => prev.map(s => s.id === saleId ? sale : s));
      }
    }
  };

  const triggerDispatchWebhook = async (sale: Sale, message: string): Promise<boolean> => {
    const url = settings.webhookSalidaDespachoUrl;
    if (!url) return false;
    try {
      const payload = {
        event: 'DISPATCH_DEPARTURE',
        saleId: sale.id,
        numeroVenta: sale.numeroVenta,
        cliente: sale.cliente,
        telefono: sale.telefono,
        tipoDespacho: sale.tipoDespacho,
        agencia: sale.agencia,
        transportista: sale.transportista,
        direccion: sale.direccion,
        vendedor: sale.vendedor,
        mensajeWhatsApp: message,
        fechaSalida: new Date().toISOString()
      };
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (settings.webhookSalidaDespachoToken) {
        headers['Authorization'] = `Bearer ${settings.webhookSalidaDespachoToken}`;
      }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      console.warn("Error enviando webhook de salida:", e);
      return false;
    }
  };

  const testDispatchWebhook = async (testPhone: string, testMessage?: string): Promise<{ success: boolean; message: string }> => {
    const url = settings.webhookSalidaDespachoUrl;
    if (!url) return { success: false, message: 'No hay URL de Webhook configurada en los ajustes.' };
    try {
      const dummySale: Sale = {
        id: 'test-salida',
        numeroVenta: 9999,
        tipoVenta: SaleType.NORMAL,
        fecha: new Date().toLocaleDateString('es-CL'),
        hora: new Date().toLocaleTimeString('es-CL'),
        vendedor: currentUser?.nombre || 'Prueba',
        cliente: 'Cliente de Prueba MDF',
        telefono: testPhone,
        total: 100000,
        estadoPago: 'PAGADO',
        enviado: true,
        tipoComision: CommissionType.FARDO_NORMAL,
        status: SaleStatus.ENVIADO,
        observaciones: 'Prueba de Webhook de Salida',
        datosCompletos: true,
        tipoDespacho: DispatchType.DOMICILIO,
        transportista: 'Transporte Express Prueba',
        direccion: 'Av. Providencia 1234, Santiago'
      };
      const msg = testMessage || `🚚💨 *PRUEBA DE SALIDA DE DESPACHO - CUADERNO MDF*\n\n¡Hola Cliente de Prueba! 👋 Este es un mensaje de prueba para verificar la integración automática de salida de bodega sin intervención del personal.`;

      const payload = {
        event: 'DISPATCH_DEPARTURE_TEST',
        saleId: dummySale.id,
        numeroVenta: dummySale.numeroVenta,
        cliente: dummySale.cliente,
        telefono: dummySale.telefono,
        tipoDespacho: dummySale.tipoDespacho,
        transportista: dummySale.transportista,
        direccion: dummySale.direccion,
        vendedor: dummySale.vendedor,
        mensajeWhatsApp: msg,
        fechaSalida: new Date().toISOString()
      };

      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (settings.webhookSalidaDespachoToken) {
        headers['Authorization'] = `Bearer ${settings.webhookSalidaDespachoToken}`;
      }

      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        return { success: true, message: `Webhook respondió exitosamente (HTTP ${res.status}).` };
      } else {
        return { success: false, message: `El servidor del Webhook respondió con error HTTP ${res.status}: ${res.statusText}` };
      }
    } catch (e: any) {
      return { success: false, message: `Error al conectar con la URL: ${e?.message || 'Error de red o CORS'}` };
    }
  };

  const revertDispatchToPending = async (saleId: string): Promise<boolean> => {
    const canManageDispatch = currentUser?.rol === StaffRole.ADMIN || currentUser?.rol === StaffRole.DESPACHO;
    if (!canManageDispatch) {
      alert("Solo las cuentas de Administrador o Encargado de Despacho tienen la potestad de revertir un despacho a estado Pendiente.");
      return false;
    }
    const sale = sales.find(s => s.id === saleId);
    if (!sale) return false;

    const isRetiro = sale.tipoDespacho === DispatchType.RETIRO || (Boolean(sale.tipoDespacho) && sale.tipoDespacho.toUpperCase().includes('RETIRO'));
    const updatedSale: Sale = { 
      ...sale, 
      status: SaleStatus.PENDIENTE, 
      enviado: false, 
      fechaDespacho: undefined, 
      estadoDespacho: isRetiro ? DispatchStatus.LISTO_PARA_RETIRO : DispatchStatus.PREPARACION,
      itemsDespachados: 0,
      notificacionSalidaPendiente: false,
      notificacionSalidaFecha: undefined,
      notificacionSalidaMensaje: undefined,
      notificacionSalidaEnviada: false
    };

    setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
    playSound('success');
    try {
      await setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale));
      return true;
    } catch (err) {
      console.error("Error al revertir despacho a pendiente en Firestore:", err);
      setSales(prev => prev.map(s => s.id === saleId ? sale : s));
      alert("Error al actualizar despacho en la base de datos.");
      return false;
    }
  };

  const setSaleDispatchStatus = async (saleId: string, targetStatus: SaleStatus, targetDispatchStatus?: DispatchStatus): Promise<boolean> => {
    const sale = sales.find(s => s.id === saleId);
    if (!sale) return false;

    const canManageDispatch = currentUser?.rol === StaffRole.ADMIN || currentUser?.rol === StaffRole.DESPACHO;
    if ((sale.status === SaleStatus.ENVIADO || sale.enviado) && targetStatus === SaleStatus.PENDIENTE && !canManageDispatch) {
      alert("Solo las cuentas de Administrador o Encargado de Despacho tienen la potestad de cambiar el status de un despacho completado a Pendiente.");
      return false;
    }

    if (targetStatus === SaleStatus.PENDIENTE) {
      return revertDispatchToPending(saleId);
    } else {
      const isLocal = sale.tipoDespacho === DispatchType.RETIRO || (sale.juntaCompra && sale.juntaCompra !== 'DESPACHO INMEDIATO');
      const updatedSale: Sale = { 
        ...sale, 
        status: SaleStatus.ENVIADO, 
        enviado: true, 
        fechaDespacho: sale.fechaDespacho || new Date().toISOString(), 
        estadoDespacho: targetDispatchStatus || (isLocal ? DispatchStatus.ENTREGADO : DispatchStatus.EN_RUTA)
      };
      setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
      playSound('success');
      try {
        await setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale));
        return true;
      } catch (err) {
        console.error("Error al actualizar despacho en Firestore:", err);
        setSales(prev => prev.map(s => s.id === saleId ? sale : s));
        return false;
      }
    }
  };

  const updateDispatchStatus = (saleId: string, status: DispatchStatus) => {
    const sale = sales.find(s => s.id === saleId);
    if (sale) {
      const isEntregado = status === DispatchStatus.ENTREGADO;
      const updatedSale: Sale = { 
        ...sale, 
        estadoDespacho: status,
        enviado: isEntregado ? true : sale.enviado,
        status: isEntregado ? SaleStatus.ENVIADO : sale.status
      };
      setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
      playSound('success');
      setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale)).catch(err => {
        console.error("Error al actualizar estado de despacho:", err);
        setSales(prev => prev.map(s => s.id === saleId ? sale : s));
      });
    }
  };

  const updateDispatchItems = (saleId: string, quantity: number) => {
    const sale = sales.find(s => s.id === saleId);
    if (sale) {
      const updatedSale: Sale = { ...sale, itemsDespachados: quantity };
      setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
      setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale)).catch(err => {
        console.error("Error al actualizar items despachados:", err);
        setSales(prev => prev.map(s => s.id === saleId ? sale : s));
      });
    }
  };

  const assignCarrier = (saleId: string, carrier: string) => {
    const sale = sales.find(s => s.id === saleId);
    if (sale) {
      const updatedSale: Sale = { ...sale, transportista: carrier };
      setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
      setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale)).catch(err => {
        console.error("Error al asignar transportista:", err);
        setSales(prev => prev.map(s => s.id === saleId ? sale : s));
      });
    }
  };

  const assignAgency = (saleId: string, agency: string) => {
    const sale = sales.find(s => s.id === saleId);
    if (sale) {
      const autoCarrier = !sale.transportista ? suggestCarrierForSale(agency, sale.tipoDespacho, sale.direccion) : null;
      const updatedSale: Sale = { 
        ...sale, 
        agencia: agency,
        ...(autoCarrier ? { transportista: autoCarrier } : {})
      };
      setSales(prev => prev.map(s => s.id === saleId ? updatedSale : s));
      setDoc(doc(db, 'sales', saleId), cleanUndefined(updatedSale)).catch(err => {
        console.error("Error al asignar agencia:", err);
        setSales(prev => prev.map(s => s.id === saleId ? sale : s));
      });
    }
  };

  const autoAssignPendingCarriers = async (): Promise<number> => {
    const pendingToAssign = sales.filter(s => 
      !s.transportista && 
      (s.status === SaleStatus.PENDIENTE || (s.status as any) === 'Pendiente')
    );

    const updates: { id: string; carrier: string }[] = [];
    for (const s of pendingToAssign) {
      const suggested = suggestCarrierForSale(s.agencia, s.tipoDespacho, s.direccion);
      if (suggested) {
        updates.push({ id: s.id, carrier: suggested });
      }
    }

    if (updates.length === 0) return 0;

    // Optimistically update local sales state
    const updateMap = new Map(updates.map(u => [u.id, u.carrier]));
    setSales(prev => prev.map(s => updateMap.has(s.id) ? { ...s, transportista: updateMap.get(s.id)! } : s));

    // Batch update Firestore in chunks of 400
    const batchSize = 400;
    for (let i = 0; i < updates.length; i += batchSize) {
      const batch = writeBatch(db);
      const chunk = updates.slice(i, i + batchSize);
      for (const item of chunk) {
        batch.update(doc(db, 'sales', item.id), { transportista: item.carrier });
      }
      await batch.commit();
    }

    return updates.length;
  };

  const addCarrier = (name: string) => {
    if (!carriers.includes(name)) {
      const newCarriers = [...carriers, name];
      setDoc(doc(db, 'config', 'carriers'), { list: newCarriers });
    }
  };

  const removeCarrier = (name: string) => {
    const newCarriers = carriers.filter(c => c !== name);
    setDoc(doc(db, 'config', 'carriers'), { list: newCarriers });
  };

  const addAdjustment = (adj: Omit<CommissionAdjustment, 'id'>) => {
    const newAdj = { ...adj, id: Math.random().toString(36).substr(2, 9) };
    setDoc(doc(db, 'adjustments', newAdj.id), newAdj);
  };

  const removeAdjustment = (id: string) => {
    deleteDoc(doc(db, 'adjustments', id));
  };

  const addCoupon = (coupon: Omit<Coupon, 'id' | 'createdAt'>) => {
    const newCoupon: Coupon = {
        ...coupon,
        id: Math.random().toString(36).substr(2, 9),
        createdAt: new Date().toISOString()
    };
    setDoc(doc(db, 'coupons', newCoupon.id), newCoupon);
  };

  const addCheque = async (cheque: Omit<Cheque, 'id' | 'pagado'>) => {
    const newChequeRef = doc(collection(db, 'cheques'));
    await setDoc(newChequeRef, { ...cheque, id: newChequeRef.id, pagado: false });
  };

  const markChequeAsPaid = async (id: string) => {
    const cheque = cheques.find(c => c.id === id);
    if (cheque) {
       await setDoc(doc(db, 'cheques', id), { ...cheque, pagado: true });
    }
  };
  
  const deleteCheque = async (id: string) => {
    await deleteDoc(doc(db, 'cheques', id));
  };
  
  const redeemCoupon = (id: string, authorizedBy?: string) => {
    const coupon = coupons.find(c => c.id === id);
    if (coupon) {
      const isExpired = new Date(coupon.validUntil) < new Date();
      if (isExpired && !authorizedBy) {
        throw new Error("El cupón ha expirado y se requiere la autorización de un administrador.");
      }
      setDoc(doc(db, 'coupons', id), { 
        ...coupon, 
        used: true,
        authorizedBy: authorizedBy || null,
        authorizedAt: authorizedBy ? new Date().toISOString() : null
      });
    } else {
      throw new Error("Cupón no encontrado");
    }
  };

  const redeemCouponByCode = (code: string, authorizedBy?: string) => {
      const coupon = coupons.find(c => c.code === code);
      if (!coupon) throw new Error("Cupón no encontrado");
      if (coupon.used) throw new Error("Cupón ya utilizado");
      const isExpired = new Date(coupon.validUntil) < new Date();
      if (isExpired && !authorizedBy) {
        throw new Error("El cupón ha expirado y se requiere la autorización de un administrador.");
      }
      setDoc(doc(db, 'coupons', coupon.id), { 
        ...coupon, 
        used: true,
        authorizedBy: authorizedBy || null,
        authorizedAt: authorizedBy ? new Date().toISOString() : null
      });
  }

  const deleteCoupon = (id: string) => {
    deleteDoc(doc(db, 'coupons', id));
  };

  const clearAllSales = async () => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede borrar todo el historial.");
      return;
    }
    const salesDocs = await getDocs(collection(db, 'sales'));
    console.log("DEBUG: Limpiando ventas. Número de documentos encontrados en colección 'sales':", salesDocs.size);
    
    let batch = writeBatch(db);
    let count = 0;
    
    for (const docSnap of salesDocs.docs) {
      batch.delete(docSnap.ref);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) await batch.commit();
    playSound('success');
    alert(`Proceso completado. Documentos eliminados: ${salesDocs.size}. Por favor recarga la página.`);
  };

  const clearAllStock = async () => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede borrar todo el inventario.");
      return;
    }
    const stockDocs = await getDocs(collection(db, 'stock'));
    console.log("DEBUG: Limpiando stock. Número de documentos encontrados en colección 'stock':", stockDocs.size);
    
    let batch = writeBatch(db);
    let count = 0;
    
    for (const docSnap of stockDocs.docs) {
      batch.delete(docSnap.ref);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) await batch.commit();
    playSound('success');
    alert(`Proceso completado. Inventario eliminado: ${stockDocs.size}. Por favor recarga la página.`);
  };

  const addStockHistoryEvent = async (event: Omit<StockHistoryEvent, 'id' | 'fecha'>) => {
    try {
      const newRef = doc(collection(db, 'stock_history'));
      const newEvent: StockHistoryEvent = {
        ...event,
        id: newRef.id,
        fecha: new Date().toISOString()
      };
      await setDoc(newRef, newEvent);
    } catch (e) {
      console.error("Error creating stock history log:", e);
    }
  };

  const addStockItem = async (item: Omit<StockItem, 'id' | 'disponible'>) => {
    const code = item.codigo.trim().toUpperCase();
    const name = item.tipo.trim().toUpperCase();
    
    // Check if it already exists locally to alert user
    const existingCode = stock.find(s => s.codigo.trim().toUpperCase() === code);
    if (existingCode) {
      if (!confirm(`El código ${code} ya existe (${existingCode.tipo}). ¿Deseas SOBREESCRIBIR su información con los nuevos datos?`)) {
        return;
      }
    }

    const newId = code; // ID is the code
    await setDoc(doc(db, 'stock', newId), cleanUndefined({ 
      ...item, 
      codigo: code, 
      id: newId, 
      disponible: item.stockActual > 0,
      categoria: item.categoria || 'FARDO'
    }));

    await addStockHistoryEvent({
      productId: code,
      tipo: 'INGRESO',
      cantidad: item.stockActual,
      balanceAntes: existingCode ? existingCode.stockActual : 0,
      balanceDespues: item.stockActual,
      vendedor: currentUser?.nombre || 'SISTEMA',
      observaciones: existingCode ? `Sobreescritura del producto` : `Ingreso inicial de stock`
    });
  };

  const updateStockItem = async (id: string, updatedData: Partial<StockItem>) => {
    const item = stock.find(i => i.id === id);
    if (!item) return;

    let diff = 0;
    if (updatedData.stockActual !== undefined && updatedData.stockActual !== item.stockActual) {
      diff = updatedData.stockActual - item.stockActual;
    }

    // If code is being changed, we must be careful
    if (updatedData.codigo) {
      const newCode = updatedData.codigo.trim().toUpperCase();
      if (newCode !== item.codigo) {
        // Create new doc with new ID (code)
        const newItem = cleanUndefined({ ...item, ...updatedData, codigo: newCode, id: newCode, disponible: (updatedData.stockActual ?? item.stockActual) > 0 });
        await setDoc(doc(db, 'stock', newCode), newItem);
        // Delete old doc
        await deleteDoc(doc(db, 'stock', id));
        
        await addStockHistoryEvent({
          productId: newCode,
          tipo: 'AJUSTE',
          cantidad: diff,
          balanceAntes: item.stockActual,
          balanceDespues: updatedData.stockActual ?? item.stockActual,
          vendedor: currentUser?.nombre || 'SISTEMA',
          observaciones: `Código cambiado de ${item.codigo} a ${newCode}. ${diff !== 0 ? `Stock modificado por ${diff}` : 'Sin cambio de stock'}`
        });
        return;
      }
    }

    await setDoc(doc(db, 'stock', id), cleanUndefined({ ...item, ...updatedData, disponible: (updatedData.stockActual ?? item.stockActual) > 0 }));
    
    if (diff !== 0) {
      await addStockHistoryEvent({
        productId: item.codigo,
        tipo: 'AJUSTE',
        cantidad: diff,
        balanceAntes: item.stockActual,
        balanceDespues: updatedData.stockActual!,
        vendedor: currentUser?.nombre || 'SISTEMA',
        observaciones: `Ajuste manual de stock de ${item.stockActual} a ${updatedData.stockActual}`
      });
    }
  };

  const togglePromocion = (id: string) => {
    const item = stock.find(i => i.id === id);
    if (item) setDoc(doc(db, 'stock', id), { ...item, promocion: !item.promocion });
  };
  
  const calculateCommission = (codigoFardo: string): CommissionType => {
      const normalizedCode = (codigoFardo || '').trim().toUpperCase();
      const item = stock.find(i => (i.codigo || '').trim().toUpperCase() === normalizedCode);
      if (!item) return CommissionType.FARDO_NORMAL;
      
      // Si es PACA GRANDE
      if (item.categoria === 'PACA GRANDE' || item.unidad === 'PACA GRANDE') {
          return CommissionType.PACA_GRANDE;
      }

      // Si es LOTE
      if (item.categoria === 'LOTE' || item.unidad === 'LOTE') {
          return CommissionType.LOTE;
      }

      // Si es MEDIO FARDO
      if (item.unidad === 'MEDIO FARDO') {
          return CommissionType.MEDIO_FARDO;
      }
      
      // Si es FARDO (Normal o Promo)
      if (item.promocion) {
          return CommissionType.FARDO_PROMO;
      }
      
      return CommissionType.FARDO_NORMAL;
  };

  const removeStockItem = (id: string) => {
    deleteDoc(doc(db, 'stock', id));
  };

  const bulkAddStock = async (items: Omit<StockItem, 'id' | 'disponible'>[]) => {
    let batch = writeBatch(db);
    let count = 0;
    
    for (const i of items) {
      const code = i.codigo.trim().toUpperCase();
      const newId = code;
      batch.set(doc(db, 'stock', newId), { ...i, codigo: code, id: newId, disponible: i.stockActual > 0 });
      count++;
      
      await addStockHistoryEvent({
        productId: code,
        tipo: 'CARGA_MASIVA',
        cantidad: i.stockActual,
        balanceAntes: 0,
        balanceDespues: i.stockActual,
        vendedor: currentUser?.nombre || 'SISTEMA',
        observaciones: `Carga masiva CSV`
      });

      if (count === 400) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }

    if (count > 0) await batch.commit();
    alert(`Carga masiva completada. Se procesaron ${items.length} productos.`);
  };

  const fixDuplicateStock = async () => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede realizar esta limpieza.");
      return;
    }
    
    setIsSyncing(true);
    try {
      const stockDocs = await getDocs(collection(db, 'stock'));
      const stockItems = stockDocs.docs.map(d => ({ ...d.data(), firestoreId: d.id } as StockItem & { firestoreId: string }));
      
      const codeMap = new Map<string, (StockItem & { firestoreId: string })[]>();
      stockItems.forEach(item => {
        const code = (item.codigo || '').trim().toUpperCase();
        if (!code) return;
        if (!codeMap.has(code)) codeMap.set(code, []);
        codeMap.get(code)!.push(item);
      });
      
      let batch = writeBatch(db);
      let count = 0;
      let totalFixed = 0;
      
      for (const [code, items] of codeMap.entries()) {
        if (items.length > 1 || items[0].firestoreId !== code) {
          totalFixed++;
          
          // Sumar el stock solo si NO parecen duplicaciones idénticas (mismo nombre, mismo precio, mismo proveedor)
          // Si son idénticos, probablemente sean duplicados de importación, así que tomamos el valor máximo
          let totalStock = 0;
          const first = items[0];
          const allIdentical = items.every(it => 
              it.tipo.trim().toUpperCase() === first.tipo.trim().toUpperCase() &&
              it.precioSugerido === first.precioSugerido &&
              it.proveedor.trim().toUpperCase() === first.proveedor.trim().toUpperCase()
          );

          if (allIdentical) {
              totalStock = Math.max(...items.map(i => i.stockActual || 0));
          } else {
              totalStock = items.reduce((acc, i) => acc + (i.stockActual || 0), 0);
          }
          
          const representativeItem = items[0];
          
          // Borrar todas las versiones (incluyendo las de IDs aleatorios)
          for (const item of items) {
            batch.delete(doc(db, 'stock', item.firestoreId));
            count++;
          }
          
          // Crear la versión única y limpia con ID = Código
          const fixedItem: StockItem = {
            ...representativeItem,
            id: code,
            codigo: code,
            stockActual: totalStock,
            disponible: totalStock > 0,
            categoria: representativeItem.categoria || 'FARDO'
          };
          delete (fixedItem as any).firestoreId;
          
          batch.set(doc(db, 'stock', code), fixedItem);
          count++;
          
          if (count >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            count = 0;
          }
        }
      }
      
      if (count > 0) await batch.commit();
      alert(`✅ LIMPIEZA COMPLETADA: Se unificaron ${totalFixed} productos. El inventario ahora es consistente.`);
      playSound('success');
    } catch (error: any) {
      console.error("Error en fixDuplicateStock:", error);
      alert("Error en limpieza: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const purgeUnusedStock = async () => {
    if (currentUser?.rol !== StaffRole.ADMIN) return;
    if (!confirm("⚠️ ¿PURGAR PRODUCTOS SIN USO? Se eliminarán permanentemente todos los productos con STOCK 0 que NO tengan ventas registradas. Esto limpiará tu catálogo de artículos que no usas.")) return;
    
    setIsSyncing(true);
    try {
      const salesDocs = await getDocs(collection(db, 'sales'));
      const activeCodes = new Set<string>();
      salesDocs.docs.forEach(d => {
        const sale = d.data() as Sale;
        if (sale.codigoFardo) activeCodes.add(sale.codigoFardo.trim().toUpperCase());
        if (sale.items) sale.items.forEach(i => activeCodes.add(i.codigoFardo.trim().toUpperCase()));
      });

      const stockDocs = await getDocs(collection(db, 'stock'));
      let batch = writeBatch(db);
      let count = 0;
      let purgedCount = 0;

      for (const d of stockDocs.docs) {
        const item = d.data() as StockItem;
        const code = (item.codigo || '').trim().toUpperCase();
        
        if (item.stockActual <= 0 && !activeCodes.has(code)) {
          batch.delete(d.ref);
          purgedCount++;
          count++;
          if (count >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            count = 0;
          }
        }
      }

      if (count > 0) await batch.commit();
      alert(`✅ PURGA EXITOSA: Se eliminaron ${purgedCount} productos obsoletos del catálogo.`);
      playSound('success');
    } catch (error: any) {
      alert("Error en purga: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const fixDuplicateStockByName = async () => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede realizar esta limpieza.");
      return;
    }
    
    setIsSyncing(true);
    try {
      const stockDocs = await getDocs(collection(db, 'stock'));
      const stockItems = stockDocs.docs.map(d => d.data() as StockItem);
      
      const nameMap = new Map<string, StockItem[]>();
      stockItems.forEach(item => {
        const name = item.tipo.trim().toUpperCase();
        if (!nameMap.has(name)) {
          nameMap.set(name, []);
        }
        nameMap.get(name)!.push(item);
      });
      
      let batch = writeBatch(db);
      let count = 0;
      let totalMerged = 0;
      let deletedCount = 0;
      
      for (const [name, items] of nameMap.entries()) {
        if (items.length > 1) {
          totalMerged++;
          const sortedItems = [...items].sort((a, b) => a.codigo.localeCompare(b.codigo));
          const [original, ...duplicates] = sortedItems;
          
          // Sumar el stock de los duplicados al original
          const totalStock = items.reduce((acc, i) => acc + (i.stockActual || 0), 0);
          
          // Actualizar el original con el nuevo stock
          batch.update(doc(db, 'stock', original.id), { 
            stockActual: totalStock,
            disponible: totalStock > 0 
          });
          count++;

          for (const duplicate of duplicates) {
            batch.delete(doc(db, 'stock', duplicate.id));
            deletedCount++;
            count++;
            
            if (count >= 400) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
          }
          
          if (count >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            count = 0;
          }
        }
      }
      
      if (count > 0) await batch.commit();
      alert(`✅ UNIFICACIÓN POR NOMBRE EXITOSA: Se corrigieron ${totalMerged} productos con nombres idénticos. Se consolidó el stock en los registros originales.`);
      playSound('success');
    } catch (error: any) {
      console.error("Error en fixDuplicateStockByName:", error);
      alert("Error al limpiar duplicados por nombre: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const resetToMasterStock = async () => {
    try {
      // First, delete all existing stock
      const stockDocs = await getDocs(collection(db, 'stock'));
      let deleteBatch = writeBatch(db);
      let deleteCount = 0;
      
      for (const document of stockDocs.docs) {
        deleteBatch.delete(document.ref);
        deleteCount++;
        if (deleteCount === 400) {
          await deleteBatch.commit();
          deleteBatch = writeBatch(db);
          deleteCount = 0;
        }
      }
      if (deleteCount > 0) await deleteBatch.commit();

      // Then, add the master stock (ONLY items with stock > 0)
      let addBatch = writeBatch(db);
      let addCount = 0;
      
      const filteredMaster = INITIAL_MASTER_STOCK.filter(i => (i.stockActual || 0) > 0);
      
      for (const item of filteredMaster) {
        const newId = item.codigo.trim().toUpperCase();
        addBatch.set(doc(db, 'stock', newId), { 
          ...item, 
          id: newId, 
          disponible: true,
          categoria: (item as any).categoria || 'FARDO'
        });
        addCount++;
        if (addCount === 400) {
          await addBatch.commit();
          addBatch = writeBatch(db);
          addCount = 0;
        }
      }
      if (addCount > 0) await addBatch.commit();
      
    } catch (error) {
      console.error("Error resetting stock:", error);
    }
  };

  const addStaff = async (member: Omit<StaffMember, 'id' | 'activo'> & { activo?: boolean }) => {
    if (!isMasterAdminUser(currentUser)) {
      throw new Error('Acceso denegado: solo la cuenta ADMINISTRADOR MAESTRO puede crear usuarios o perfiles.');
    }

    if (isReservedMasterName(member.nombre)) {
      throw new Error('El nombre seleccionado está reservado exclusivamente para el Administrador Maestro.');
    }

    const newId = Math.random().toString(36).substr(2, 9);
    const hasAccess = member.tieneAccesoSistema !== false && member.soloNomina !== true;
    const rawPin = (member.pin || '').trim();

    let credentialFields: Partial<StaffMember> = {
      pin: '',
      pinHash: '',
      pinSalt: ''
    };

    if (hasAccess) {
      const check = validatePinFormat(rawPin);
      if (!check.valid) {
        throw new Error(check.message || 'Debes asignar una clave de 4 a 8 caracteres.');
      }
      const { pinHash, pinSalt } = await createPinHashRecord(rawPin);
      credentialFields = {
        pin: '',
        pinHash,
        pinSalt,
        pinUpdatedAt: new Date().toISOString(),
        pinUpdatedBy: MASTER_ADMIN_NAME
      };
    }

    const payload: StaffMember = {
      ...member,
      ...credentialFields,
      id: newId,
      nombre: member.nombre.trim().toUpperCase(),
      activo: member.activo !== false,
      tieneAccesoSistema: hasAccess,
      soloNomina: !hasAccess
    };

    await setDoc(doc(db, 'staff', newId), cleanUndefined(payload));
  };

  const updateStaff = async (id: string, updatedMember: Partial<StaffMember>) => {
    try {
      const current = staff.find(m => m.id === id);
      if (!current) return;

      const isMaster = isMasterAdminUser(currentUser);

      // Si NO es Administrador Maestro, bloquear estrictamente cualquier cambio de usuario, perfil, rol, estado o contraseña
      let sanitizedUpdate: Partial<StaffMember> = { ...updatedMember };
      if (!isMaster) {
        const restrictedKeys: Array<keyof StaffMember> = [
          'nombre',
          'rol',
          'pin',
          'pinHash',
          'pinSalt',
          'pinUpdatedAt',
          'pinUpdatedBy',
          'tieneAccesoSistema',
          'soloNomina',
          'activo',
          'esPartner',
          'nombreEmpresa'
        ];
        restrictedKeys.forEach((k) => {
          delete sanitizedUpdate[k];
        });
        if (Object.keys(sanitizedUpdate).length === 0) {
          throw new Error('Acceso denegado: solo la cuenta ADMINISTRADOR MAESTRO puede modificar usuarios, perfiles o contraseñas.');
        }
      } else {
        if (sanitizedUpdate.nombre && isReservedMasterName(sanitizedUpdate.nombre)) {
          throw new Error('El nombre seleccionado está reservado exclusivamente para el Administrador Maestro.');
        }

        const nextHasAccess =
          sanitizedUpdate.tieneAccesoSistema !== undefined
            ? sanitizedUpdate.tieneAccesoSistema
            : sanitizedUpdate.soloNomina !== undefined
              ? !sanitizedUpdate.soloNomina
              : (current.tieneAccesoSistema ?? (Boolean(current.pinHash || current.pin) && current.soloNomina !== true));

        const incomingPin = typeof sanitizedUpdate.pin === 'string' ? sanitizedUpdate.pin.trim() : '';

        if (!nextHasAccess) {
          // Si se revoca acceso al sistema, limpiar credenciales inmediatamente
          sanitizedUpdate.pin = '';
          sanitizedUpdate.pinHash = '';
          sanitizedUpdate.pinSalt = '';
          sanitizedUpdate.tieneAccesoSistema = false;
          sanitizedUpdate.soloNomina = true;
          sanitizedUpdate.pinUpdatedAt = new Date().toISOString();
          sanitizedUpdate.pinUpdatedBy = MASTER_ADMIN_NAME;
        } else if (incomingPin.length > 0) {
          // Nueva clave ingresada por el Administrador Maestro -> cifrar con salt y borrar texto plano
          const check = validatePinFormat(incomingPin);
          if (!check.valid) {
            throw new Error(check.message || 'La clave debe tener entre 4 y 8 caracteres.');
          }
          const { pinHash, pinSalt } = await createPinHashRecord(incomingPin);
          sanitizedUpdate.pin = '';
          sanitizedUpdate.pinHash = pinHash;
          sanitizedUpdate.pinSalt = pinSalt;
          sanitizedUpdate.pinUpdatedAt = new Date().toISOString();
          sanitizedUpdate.pinUpdatedBy = MASTER_ADMIN_NAME;
          sanitizedUpdate.tieneAccesoSistema = true;
          sanitizedUpdate.soloNomina = false;
        } else {
          // No se ingresó clave nueva -> preservar credenciales existentes sin sobrescribirlas
          delete sanitizedUpdate.pin;
          delete sanitizedUpdate.pinHash;
          delete sanitizedUpdate.pinSalt;
          delete sanitizedUpdate.pinUpdatedAt;
          delete sanitizedUpdate.pinUpdatedBy;
        }
      }

      const updated: StaffMember = { ...current, ...sanitizedUpdate };
      await setDoc(doc(db, 'staff', id), cleanUndefined(updated));

      if (isMaster && sanitizedUpdate.nombre && sanitizedUpdate.nombre.trim() !== current.nombre.trim()) {
        const oldName = current.nombre.trim();
        const newName = sanitizedUpdate.nombre.trim();

        // 1. Update sales
        const salesToUpdate = sales.filter(s => s.vendedor === oldName);
        if (salesToUpdate.length > 0) {
          const batch = writeBatch(db);
          salesToUpdate.forEach(s => {
            batch.update(doc(db, 'sales', s.id), { vendedor: newName });
          });
          await batch.commit();
        }

        // 2. Update adjustments
        const adjToUpdate = adjustments.filter(a => a.vendedor === oldName);
        if (adjToUpdate.length > 0) {
          const batch = writeBatch(db);
          adjToUpdate.forEach(a => {
            batch.update(doc(db, 'adjustments', a.id), { vendedor: newName });
          });
          await batch.commit();
        }

        // 3. Update stock_history
        const histToUpdate = (stockHistory || []).filter(h => h.vendedor === oldName);
        if (histToUpdate.length > 0) {
          const batch = writeBatch(db);
          histToUpdate.forEach(h => {
            batch.update(doc(db, 'stock_history', h.id), { vendedor: newName });
          });
          await batch.commit();
        }
      }

      if (currentUser && !isMasterAdminUser(currentUser) && currentUser.nombre === current.nombre) {
        const updatedUserSession: AuthSessionUser = {
          ...currentUser,
          id: updated.id,
          nombre: updated.nombre,
          rol: updated.rol as StaffRole
        };
        setCurrentUser(updatedUserSession);
        safeSessionStorage.setItem('mdf_session', JSON.stringify(updatedUserSession));
      }

    } catch (error) {
      console.error("Error updating staff member:", error);
      throw error;
    }
  };

  const removeStaff = async (id: string) => {
    if (!isMasterAdminUser(currentUser)) {
      throw new Error('Acceso denegado: solo la cuenta ADMINISTRADOR MAESTRO puede eliminar usuarios.');
    }
    await deleteDoc(doc(db, 'staff', id));
  };

  const migrateLegacyStaffPins = useCallback(async (): Promise<number> => {
    if (!isMasterAdminUser(currentUser)) {
      throw new Error('Solo la cuenta ADMINISTRADOR MAESTRO puede migrar y cifrar las contraseñas.');
    }

    const legacyMembers = staff.filter(m => isLegacyPlaintextPin(m));
    if (legacyMembers.length === 0) return 0;

    const batch = writeBatch(db);
    for (const member of legacyMembers) {
      const rawPin = (member.pin || '').trim();
      if (!rawPin) continue;
      const { pinHash, pinSalt } = await createPinHashRecord(rawPin);
      batch.set(
        doc(db, 'staff', member.id),
        cleanUndefined({
          ...member,
          pin: '',
          pinHash,
          pinSalt,
          pinUpdatedBy: MASTER_ADMIN_NAME
        })
      );
    }

    await batch.commit();
    return legacyMembers.length;
  }, [currentUser, staff]);

  const addCustomer = (customer: Omit<Customer, 'id' | 'lastContacted' | 'notas'>) => {
    const newId = Math.random().toString(36).substr(2, 9);
    setDoc(doc(db, 'customers', newId), { 
      ...customer, 
      id: newId, 
      lastContacted: new Date().toISOString(),
      notas: []
    });
  };

  const updateCustomer = (customer: Customer) => {
    setDoc(doc(db, 'customers', customer.id), customer);
  };

  const removeCustomer = (id: string) => {
    deleteDoc(doc(db, 'customers', id));
  };

  const generateIncidentCode = (currentIncidents: Incident[]): string => {
    if (currentIncidents.length === 0) return 'PV-000001';
    const codes = currentIncidents
      .map(i => {
        const match = i.codigoCaso?.match(/PV-(\d+)/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter(Boolean);
    const maxCode = codes.length > 0 ? Math.max(...codes) : 0;
    const nextNum = maxCode + 1;
    return `PV-${String(nextNum).padStart(6, '0')}`;
  };

  const addIncident = async (incidentData: Omit<Incident, 'id' | 'codigoCaso' | 'createdAt' | 'updatedAt' | 'history' | 'comments' | 'attachments'>) => {
    const now = new Date();
    const nextCode = generateIncidentCode(incidents);
    const newIncident: Incident = {
      ...incidentData,
      id: Math.random().toString(36).substr(2, 9),
      codigoCaso: nextCode,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      history: [
        {
          timestamp: now.toISOString(),
          user: currentUser?.nombre || 'SISTEMA',
          description: 'Caso creado en el sistema.'
        }
      ],
      comments: [],
      attachments: []
    };
    try {
      await setDoc(doc(db, 'incidents', newIncident.id), cleanUndefined(newIncident));
      playSound('success');
      return newIncident;
    } catch (error) {
      console.error("Error adding incident:", error);
      throw error;
    }
  };

  const updateIncident = async (id: string, updatedFields: Partial<Incident>) => {
    const now = new Date();
    const current = incidents.find(i => i.id === id);
    if (!current) return;

    const historyEntries = [...(current.history || [])];
    if (updatedFields.estado && updatedFields.estado !== current.estado) {
      historyEntries.push({
        timestamp: now.toISOString(),
        user: currentUser?.nombre || 'SISTEMA',
        description: `Estado cambiado de "${current.estado}" a "${updatedFields.estado}".`
      });
    }
    if (updatedFields.responsable && updatedFields.responsable !== current.responsable) {
      historyEntries.push({
        timestamp: now.toISOString(),
        user: currentUser?.nombre || 'SISTEMA',
        description: `Responsable cambiado de "${current.responsable || 'Sin asignar'}" a "${updatedFields.responsable}".`
      });
    }
    if (updatedFields.couponCode && updatedFields.couponCode !== current.couponCode) {
      historyEntries.push({
        timestamp: now.toISOString(),
        user: currentUser?.nombre || 'SISTEMA',
        description: `Cupón de compensación asociado: "${updatedFields.couponCode}" por valor $${updatedFields.couponValue?.toLocaleString('es-CL')}.`
      });
    }

    const updatedIncident: Incident = {
      ...current,
      ...updatedFields,
      history: historyEntries,
      updatedAt: now.toISOString()
    };

    try {
      await setDoc(doc(db, 'incidents', id), cleanUndefined(updatedIncident));
      playSound('click');
    } catch (error) {
      console.error("Error updating incident:", error);
    }
  };

  const addIncidentHistoryEvent = async (id: string, description: string) => {
    const now = new Date();
    const current = incidents.find(i => i.id === id);
    if (!current) return;

    const updatedIncident: Incident = {
      ...current,
      history: [
        ...(current.history || []),
        {
          timestamp: now.toISOString(),
          user: currentUser?.nombre || 'SISTEMA',
          description
        }
      ],
      updatedAt: now.toISOString()
    };

    try {
      await setDoc(doc(db, 'incidents', id), cleanUndefined(updatedIncident));
    } catch (error) {
      console.error("Error adding incident history:", error);
    }
  };

  const addIncidentComment = async (id: string, commentText: string) => {
    const now = new Date();
    const current = incidents.find(i => i.id === id);
    if (!current) return;

    const newComment = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: now.toISOString(),
      user: currentUser?.nombre || 'SISTEMA',
      text: commentText
    };

    const updatedIncident: Incident = {
      ...current,
      comments: [...(current.comments || []), newComment],
      history: [
        ...(current.history || []),
        {
          timestamp: now.toISOString(),
          user: currentUser?.nombre || 'SISTEMA',
          description: `Comentario interno agregado por ${currentUser?.nombre || 'SISTEMA'}.`
        }
      ],
      updatedAt: now.toISOString()
    };

    try {
      await setDoc(doc(db, 'incidents', id), cleanUndefined(updatedIncident));
      playSound('click');
    } catch (error) {
      console.error("Error adding incident comment:", error);
    }
  };

  const addIncidentAttachment = async (id: string, attachment: { name: string; url: string; type: string }) => {
    const now = new Date();
    const current = incidents.find(i => i.id === id);
    if (!current) return;

    const updatedIncident: Incident = {
      ...current,
      attachments: [...(current.attachments || []), attachment],
      history: [
        ...(current.history || []),
        {
          timestamp: now.toISOString(),
          user: currentUser?.nombre || 'SISTEMA',
          description: `Archivo adjunto agregado: "${attachment.name}".`
        }
      ],
      updatedAt: now.toISOString()
    };

    try {
      await setDoc(doc(db, 'incidents', id), cleanUndefined(updatedIncident));
      playSound('click');
    } catch (error) {
      console.error("Error adding incident attachment:", error);
    }
  };

  const deleteIncident = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'incidents', id));
      playSound('click');
    } catch (error) {
      console.error("Error deleting incident:", error);
    }
  };

  const deleteSale = async (saleId: string, motivoEliminacion?: string) => {
    console.log("DEBUG: Intentando eliminar venta:", saleId, "Usuario actual:", currentUser?.nombre, "Rol:", currentUser?.rol);
    if (!currentUser) {
      alert("No hay usuario autenticado.");
      return;
    }
    if (currentUser?.rol !== StaffRole.ADMIN) {
      console.warn("Intento de borrado realizado por usuario sin permisos:", currentUser?.nombre, currentUser?.rol);
      alert(`No tienes permisos para borrar ventas. Solo el administrador puede hacerlo.`);
      return;
    }
    const saleToDelete = sales.find(s => s.id === saleId);
    if (!saleToDelete) {
      alert("No se encontró la venta a eliminar.");
      return;
    }

    const saleNum = Number(saleToDelete.numeroVenta) || 0;
    setSales(prev => prev.filter(s => s.id !== saleId));

    try {
      const batch = writeBatch(db);
      
      // 1. Eliminar de ventas activas
      batch.delete(doc(db, 'sales', saleId));

      // 2. Registrar en auditoría de ventas eliminadas para BLOQUEAR su número permanentemente
      // Esto asegura que en bodega jamás se confundan ni se reutilice el número
      const deletedRecord: DeletedSaleRecord = {
        id: saleToDelete.id,
        numeroVenta: saleNum,
        cliente: saleToDelete.cliente,
        vendedor: saleToDelete.vendedor,
        fechaVenta: saleToDelete.fecha,
        total: saleToDelete.total,
        codigoFardo: saleToDelete.codigoFardo || '',
        items: saleToDelete.items || [],
        deletedAt: new Date().toISOString(),
        deletedBy: currentUser?.nombre || 'ADMIN',
        motivo: motivoEliminacion || 'Venta eliminada del sistema. Número bloqueado definitivamente para evitar confusiones en bodega.'
      };
      batch.set(doc(db, 'deleted_sales', saleToDelete.id), cleanUndefined(deletedRecord));

      // 3. Bloquear el número eliminado en `sale_numbers` para que jamás pueda reutilizarse
      if (saleNum > 0) {
        batch.set(doc(db, 'sale_numbers', String(saleNum)), {
          numeroVenta: saleNum,
          saleId: saleToDelete.id,
          blocked: true,
          deletedAt: new Date().toISOString()
        }, { merge: true });
      }

      if (saleToDelete) {
        if (saleToDelete.tipoVenta === SaleType.NOTA_VENTA && saleToDelete.items) {
          for (const item of saleToDelete.items) {
            if (!item.esManual) {
              const stockRef = doc(db, 'stock', item.codigoFardo);
              batch.update(stockRef, {
                stockActual: increment(item.cantidad)
              });
              const currentStockItem = stock.find(s => s.codigo === item.codigoFardo);
              await addStockHistoryEvent({
                productId: item.codigoFardo,
                tipo: 'ANULACION',
                cantidad: item.cantidad,
                balanceAntes: currentStockItem ? currentStockItem.stockActual : 0,
                balanceDespues: (currentStockItem ? currentStockItem.stockActual : 0) + item.cantidad,
                vendedor: currentUser?.nombre || 'SISTEMA',
                observaciones: `Anulación de Nota de Venta #${saleToDelete.numeroVenta || ''} (Número bloqueado y retirado)`
              });
            }
          }
        } else if (saleToDelete.codigoFardo && !saleToDelete.esManual) {
          const stockRef = doc(db, 'stock', saleToDelete.codigoFardo);
          batch.update(stockRef, {
            stockActual: increment(saleToDelete.cantidad || 0)
          });
          const currentStockItem = stock.find(s => s.codigo === saleToDelete.codigoFardo);
          await addStockHistoryEvent({
            productId: saleToDelete.codigoFardo,
            tipo: 'ANULACION',
            cantidad: saleToDelete.cantidad || 0,
            balanceAntes: currentStockItem ? currentStockItem.stockActual : 0,
            balanceDespues: (currentStockItem ? currentStockItem.stockActual : 0) + (saleToDelete.cantidad || 0),
            vendedor: currentUser?.nombre || 'SISTEMA',
            observaciones: `Anulación de Venta #${saleToDelete.numeroVenta || ''} (Número bloqueado y retirado)`
          });
        }
      }

      await batch.commit();

      // Mantener el contador global estrictamente creciente sin riesgo de retrocederlo
      const newHighest = await runTransaction(db, async (transaction) => {
        const counterRef = doc(db, 'config', 'sales_counter');
        const counterSnap = await transaction.get(counterRef);
        const serverLast = counterSnap.exists() && typeof counterSnap.data()?.lastSaleNumber === 'number'
          ? Number(counterSnap.data()!.lastSaleNumber)
          : 0;
        const safeMax = Math.max(serverLast, highestSaleNumber, saleNum);
        transaction.set(counterRef, {
          lastSaleNumber: safeMax,
          updatedAt: new Date().toISOString()
        }, { merge: true });
        return safeMax;
      });

      // Actualizar estado local
      setDeletedSales(prev => [deletedRecord, ...prev.filter(d => d.id !== deletedRecord.id)]);
      setHighestSaleNumber(newHighest);
      safeLocalStorage.setItem('mdf_highest_sale_number', String(newHighest));

      playSound('click');
      alert(`Venta #${saleNum} eliminada con éxito.\nEl número #${saleNum} ha sido bloqueado permanentemente para evitar confusiones en bodega.`);
      console.log("Venta eliminada con éxito y número bloqueado:", saleId, saleNum);
    } catch (e: any) {
      console.error("Error al borrar venta:", e);
      alert(`Error al borrar la venta: ${e.message}`);
    }
  };

  const deleteAllSales = async () => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede borrar todo el historial.");
      return;
    }
    const salesDocs = await getDocs(collection(db, 'sales'));
    let batch = writeBatch(db);
    let count = 0;
    
    for (const docSnap of salesDocs.docs) {
      batch.delete(docSnap.ref);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) await batch.commit();
    playSound('success');
  };

  const addPurchase = (p: Omit<Purchase, 'id' | 'saldoPendiente' | 'abonos' | 'estado'> & { estado?: 'PAGADO' | 'PENDIENTE'; notas?: string }) => {
    const newId = Math.random().toString(36).substr(2, 9);
    setDoc(doc(db, 'purchases', newId), cleanUndefined({
      ...p,
      id: newId,
      saldoPendiente: p.montoTotal,
      abonos: [],
      estado: p.estado || 'PENDIENTE',
      notas: p.notas || ''
    }));
    playSound('success');
  };

  const updatePurchase = async (id: string, updatedData: Partial<Purchase>) => {
    const p = purchases.find(item => item.id === id);
    if (p) {
      const merged = { ...p, ...updatedData };
      const calculated = calculatePurchaseState(merged);
      await setDoc(doc(db, 'purchases', id), cleanUndefined(calculated));
      playSound('click');
    }
  };

  const removePurchase = (id: string) => {
    deleteDoc(doc(db, 'purchases', id));
    playSound('click');
  };

  const addAbono = (purchaseId: string, monto: number, metodo: string, observacion: string, fecha?: string) => {
    const p = purchases.find(p => p.id === purchaseId);
    if (p) {
      const newAbono: Abono = {
        id: Math.random().toString(36).substr(2, 9),
        fecha: fecha || new Date().toLocaleDateString(),
        monto: Number(monto) || 0,
        metodo,
        observacion
      };
      const tempPurchase = { ...p, abonos: [...(p.abonos || []), newAbono] };
      setDoc(doc(db, 'purchases', purchaseId), cleanUndefined(calculatePurchaseState(tempPurchase)));
      playSound('success');
    }
  };

  const updateAbono = async (purchaseId: string, abonoId: string, updatedData: Partial<Abono>) => {
    const p = purchases.find(item => item.id === purchaseId);
    if (p) {
      const updatedAbonos = (p.abonos || []).map(a => a.id === abonoId ? { ...a, ...updatedData } : a);
      const tempPurchase = { ...p, abonos: updatedAbonos };
      await setDoc(doc(db, 'purchases', purchaseId), cleanUndefined(calculatePurchaseState(tempPurchase)));
      playSound('click');
    }
  };

  const removeAbono = (purchaseId: string, abonoId: string) => {
    const p = purchases.find(p => p.id === purchaseId);
    if (p) {
      const filteredAbonos = (p.abonos || []).filter(a => a.id !== abonoId);
      const tempPurchase = { ...p, abonos: filteredAbonos };
      setDoc(doc(db, 'purchases', purchaseId), cleanUndefined(calculatePurchaseState(tempPurchase)));
      playSound('click');
    }
  };

  const addUsaPurchase = async (p: Omit<UsaPurchase, 'id' | 'saldoPendienteUsd' | 'abonos'>) => {
    const newId = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const newUsaPurchase: UsaPurchase = calculateUsaPurchaseState({
      ...p,
      id: newId,
      abonos: [],
      saldoPendienteUsd: Number(p.montoTotalUsd) || 0,
      estado: p.estado || 'PENDIENTE',
      createdAt: now,
      updatedAt: now
    });
    await setDoc(doc(db, 'usa_purchases', newId), cleanUndefined(newUsaPurchase));
    playSound('success');
  };

  const updateUsaPurchase = async (id: string, updatedData: Partial<UsaPurchase>) => {
    const current = usaPurchases.find(p => p.id === id);
    if (!current) return;
    const now = new Date().toISOString();
    const merged = { ...current, ...updatedData, updatedAt: now };
    const calculated = calculateUsaPurchaseState(merged);
    await setDoc(doc(db, 'usa_purchases', id), cleanUndefined(calculated));
    playSound('click');
  };

  const removeUsaPurchase = async (id: string) => {
    await deleteDoc(doc(db, 'usa_purchases', id));
    playSound('click');
  };

  const addUsaAbono = async (purchaseId: string, abonoData: Omit<UsaAbono, 'id'>) => {
    const p = usaPurchases.find(item => item.id === purchaseId);
    if (p) {
      const now = new Date().toISOString();
      const newAbono: UsaAbono = {
        ...abonoData,
        id: Math.random().toString(36).substr(2, 9),
        fecha: abonoData.fecha || new Date().toISOString().split('T')[0],
        createdAt: now
      };
      const tempPurchase = {
        ...p,
        abonos: [...(p.abonos || []), newAbono],
        updatedAt: now
      };
      const calculated = calculateUsaPurchaseState(tempPurchase);
      await setDoc(doc(db, 'usa_purchases', purchaseId), cleanUndefined(calculated));
      playSound('success');
    }
  };

  const updateUsaAbono = async (purchaseId: string, abonoId: string, updatedData: Partial<UsaAbono>) => {
    const p = usaPurchases.find(item => item.id === purchaseId);
    if (p) {
      const now = new Date().toISOString();
      const updatedAbonos = (p.abonos || []).map(a => a.id === abonoId ? { ...a, ...updatedData } : a);
      const tempPurchase = {
        ...p,
        abonos: updatedAbonos,
        updatedAt: now
      };
      const calculated = calculateUsaPurchaseState(tempPurchase);
      await setDoc(doc(db, 'usa_purchases', purchaseId), cleanUndefined(calculated));
      playSound('click');
    }
  };

  const removeUsaAbono = async (purchaseId: string, abonoId: string) => {
    const p = usaPurchases.find(item => item.id === purchaseId);
    if (p) {
      const now = new Date().toISOString();
      const filteredAbonos = (p.abonos || []).filter(a => a.id !== abonoId);
      const tempPurchase = {
        ...p,
        abonos: filteredAbonos,
        updatedAt: now
      };
      const calculated = calculateUsaPurchaseState(tempPurchase);
      await setDoc(doc(db, 'usa_purchases', purchaseId), cleanUndefined(calculated));
      playSound('click');
    }
  };

  const getStats = () => {
    const nowLocal = new Date();
    const today = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
    const todaySales = sales.filter(s => {
        let saleDateISO: string;
        if (s.timestamp) {
            const dObj = new Date(s.timestamp);
            saleDateISO = `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, '0')}-${String(dObj.getDate()).padStart(2, '0')}`;
        } else {
            const parts = s.fecha.split('/');
            if (parts.length === 3) {
              const [d, m, y] = parts;
              saleDateISO = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            } else {
              saleDateISO = s.fecha;
            }
        }
        return saleDateISO === today;
    });
    let totalCosto = 0;
    sales.forEach(sale => {
      const product = stock.find(p => p.codigo === sale.codigoFardo);
      if (product) totalCosto += (product.precioCosto * sale.cantidad);
    });
    const totalIngresos = sales.reduce((acc, s) => acc + (s.total || 0), 0);
    const sellerStats: Record<string, number> = {};
    sales.forEach(s => { if (s.vendedor) sellerStats[s.vendedor] = (sellerStats[s.vendedor] || 0) + s.total; });
    const topSellers = Object.entries(sellerStats).sort((a, b) => b[1] - a[1]).slice(0, 3);

    const isJunta = (s: Sale) => Boolean(s.juntaCompra && s.juntaCompra.trim().toUpperCase().includes('JUNTA'));
    const juntaSales = sales.filter(s => s.status === SaleStatus.PENDIENTE && isJunta(s));
    const juntaVentasCount = juntaSales.length;
    const juntaProductosCount = juntaSales.reduce((acc, s) => {
      if (s.items && s.items.length > 0) {
        return acc + s.items.reduce((sum, it) => sum + (Number(it.cantidad) || 0), 0);
      }
      return acc + (Number(s.cantidad) || 1);
    }, 0);
    const juntaMontoTotal = juntaSales.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
    const juntaClientesCount = new Set(juntaSales.map(s => (s.cliente || '').trim().toUpperCase()).filter(Boolean)).size;

    return {
      ventasHoy: todaySales.reduce((acc, s) => acc + (s.total || 0), 0),
      countHoy: todaySales.length,
      totalVendido: totalIngresos,
      utilidadTotal: totalIngresos - totalCosto,
      disponibles: stock.reduce((acc, i) => acc + i.stockActual, 0),
      pendientesDatos: sales.filter(s => !s.datosCompletos).length,
      topSellers,
      stockCritico: stock.filter(i => i.stockActual < 3 && i.stockActual > 0).length,
      valorInventarioVenta: stock.reduce((acc, i) => acc + (i.precioSugerido * i.stockActual), 0),
      deudaTotalProveedores: purchases.reduce((acc, p) => acc + p.saldoPendiente, 0),
      faltaCompletar: sales.filter(s => !s.datosCompletos).length,
      faltaPagar: sales.filter(s => s.estadoPago === 'Pendiente').length,
      faltaDespachar: sales.filter(s => s.datosCompletos && s.status === 'Pendiente').length,
      juntaCompraVentas: juntaVentasCount,
      juntaCompraProductos: juntaProductosCount,
      juntaCompraMonto: juntaMontoTotal,
      juntaCompraClientes: juntaClientesCount
    };
  };

  const getReportData = (type: 'weekly' | 'monthly' | 'custom', startDate?: Date, endDate?: Date) => {
    const now = new Date();
    
    return sales.filter(s => {
      let saleDate: Date;
      if (s.timestamp) {
        saleDate = new Date(s.timestamp);
      } else {
        const parts = s.fecha.split('/');
        // Assuming DD/MM/YYYY based on Chilean context
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10);
        const year = parseInt(parts[2], 10);
        saleDate = new Date(year, month - 1, day);
      }
      
      if (type === 'custom' && startDate && endDate) {
        return saleDate >= startDate && saleDate <= endDate;
      } else if (type === 'weekly') {
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return saleDate >= oneWeekAgo;
      } else {
        return saleDate.getMonth() === now.getMonth() && saleDate.getFullYear() === now.getFullYear();
      }
    });
  };

  const archiveSalesBeforeDate = async (cutoffDate: string, onProgress?: (current: number, total: number) => void): Promise<{ archivedCount: number; remainingCount: number }> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede archivar ventas.");
      throw new Error("No autorizado");
    }

    const normCutoff = normalizeDateToISO(cutoffDate);
    if (!normCutoff) {
      throw new Error("Fecha de corte inválida");
    }

    setIsSyncing(true);
    try {
      const salesDocs = await getDocs(collection(db, 'sales'));
      const salesList = salesDocs.docs.map(d => ({ ...d.data(), id: d.id } as Sale));
      
      const toArchive = salesList.filter(s => {
        const dIso = normalizeDateToISO(s.fecha);
        return dIso && dIso < normCutoff;
      });

      if (toArchive.length === 0) {
        return { archivedCount: 0, remainingCount: salesList.length };
      }

      let batch = writeBatch(db);
      let count = 0;
      let processed = 0;

      for (const sale of toArchive) {
        const archiveRef = doc(db, 'sales_archive', sale.id);
        const saleRef = doc(db, 'sales', sale.id);

        const cleanDoc = cleanUndefined({
          ...sale,
          archivedAt: new Date().toISOString(),
          archivedBy: currentUser?.nombre || 'SISTEMA',
          cutoffDate: normCutoff
        });

        batch.set(archiveRef, cleanDoc);
        batch.delete(saleRef);
        count++;
        processed++;

        if (onProgress) {
          onProgress(processed, toArchive.length);
        }

        if (count >= 350) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }

      if (count > 0) {
        await batch.commit();
      }

      // Log in backup registry
      try {
        const backupLogRef = doc(collection(db, 'backup_logs'));
        await setDoc(backupLogRef, {
          id: backupLogRef.id,
          fecha: new Date().toISOString(),
          tipo: 'ARCHIVO_HISTORICO_VENTAS',
          cutoffDate: normCutoff,
          ventasArchivadas: toArchive.length,
          usuario: currentUser?.nombre || 'SISTEMA'
        });
      } catch (logErr) {
        console.warn("Could not save backup log:", logErr);
      }

      playSound('success');
      return { 
        archivedCount: toArchive.length, 
        remainingCount: salesList.length - toArchive.length 
      };
    } catch (error: any) {
      console.error("Error al archivar ventas:", error);
      throw error;
    } finally {
      setIsSyncing(false);
    }
  };

  const fetchArchivedSales = async (): Promise<Sale[]> => {
    try {
      const snap = await getDocs(collection(db, 'sales_archive'));
      const list = snap.docs.map(d => ({ ...d.data(), id: d.id } as Sale));
      return list;
    } catch (error: any) {
      console.error("Error al consultar archivo de ventas:", error);
      throw error;
    }
  };

  const restoreArchivedSales = async (salesToRestore: Sale[], onProgress?: (current: number, total: number) => void): Promise<{ restoredCount: number }> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede restaurar ventas.");
      throw new Error("No autorizado");
    }

    setIsSyncing(true);
    try {
      let batch = writeBatch(db);
      let count = 0;
      let processed = 0;

      for (const sale of salesToRestore) {
        const saleRef = doc(db, 'sales', sale.id);
        const archiveRef = doc(db, 'sales_archive', sale.id);

        const restoredSale = { ...sale };
        delete (restoredSale as any).archivedAt;
        delete (restoredSale as any).archivedBy;
        delete (restoredSale as any).cutoffDate;

        batch.set(saleRef, cleanUndefined(restoredSale));
        batch.delete(archiveRef);
        count++;
        processed++;

        if (onProgress) {
          onProgress(processed, salesToRestore.length);
        }

        if (count >= 350) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }

      if (count > 0) {
        await batch.commit();
      }

      playSound('success');
      return { restoredCount: salesToRestore.length };
    } catch (error) {
      console.error("Error al restaurar ventas archivadas:", error);
      throw error;
    } finally {
      setIsSyncing(false);
    }
  };

  const deleteArchivedSales = async (saleIds: string[]): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el administrador puede eliminar registros del archivo histórico.");
      return;
    }

    setIsSyncing(true);
    try {
      let batch = writeBatch(db);
      let count = 0;
      for (const id of saleIds) {
        batch.delete(doc(db, 'sales_archive', id));
        count++;
        if (count >= 350) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }
      if (count > 0) {
        await batch.commit();
      }
      playSound('click');
    } catch (e: any) {
      console.error("Error al eliminar del archivo:", e);
      throw e;
    } finally {
      setIsSyncing(false);
    }
  };

  // ----------------------------------------------------
  // NÓMINA, SUELDOS, ADELANTOS, PRÉSTAMOS Y EXTRAS
  // ----------------------------------------------------
  const addSalaryAdvance = async (advance: Omit<SalaryAdvance, 'id' | 'createdAt'>): Promise<SalaryAdvance> => {
    const id = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const newAdvance: SalaryAdvance = {
      ...advance,
      id,
      monto: Number(advance.monto) || 0,
      descontado: advance.descontado ?? false,
      createdAt: now
    };
    await setDoc(doc(db, 'salary_advances', id), cleanUndefined(newAdvance));
    playSound('success');
    return newAdvance;
  };

  const updateSalaryAdvance = async (id: string, updated: Partial<SalaryAdvance>): Promise<void> => {
    const current = salaryAdvances.find(a => a.id === id);
    if (!current) return;
    const merged = { ...current, ...updated };
    await setDoc(doc(db, 'salary_advances', id), cleanUndefined(merged));
    playSound('click');
  };

  const deleteSalaryAdvance = async (id: string): Promise<void> => {
    await deleteDoc(doc(db, 'salary_advances', id));
    playSound('click');
  };

  const addSalaryDeduction = async (deduction: Omit<SalaryDeduction, 'id' | 'createdAt'>): Promise<SalaryDeduction> => {
    const id = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const newDeduction: SalaryDeduction = {
      ...deduction,
      id,
      monto: Number(deduction.monto) || 0,
      descontado: deduction.descontado ?? false,
      createdAt: now
    };
    await setDoc(doc(db, 'salary_deductions', id), cleanUndefined(newDeduction));
    playSound('success');
    return newDeduction;
  };

  const updateSalaryDeduction = async (id: string, updated: Partial<SalaryDeduction>): Promise<void> => {
    const current = salaryDeductions.find(d => d.id === id);
    if (!current) return;
    const merged = { ...current, ...updated };
    if (updated.monto !== undefined) {
      merged.monto = Number(updated.monto) || 0;
    }
    await setDoc(doc(db, 'salary_deductions', id), cleanUndefined(merged));
    playSound('click');
  };

  const deleteSalaryDeduction = async (id: string): Promise<void> => {
    await deleteDoc(doc(db, 'salary_deductions', id));
    playSound('click');
  };

  const addEmployeeLoan = async (loan: Omit<EmployeeLoan, 'id' | 'saldoPendiente' | 'cuotasPagadas' | 'historialPagos' | 'createdAt' | 'updatedAt'>): Promise<EmployeeLoan> => {
    const id = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const montoTotal = Number(loan.montoTotal) || 0;
    const cuotas = Math.max(1, Number(loan.numeroCuotas) || 1);
    const montoCuotaSemanal = loan.montoCuotaSemanal && loan.montoCuotaSemanal > 0 
      ? Number(loan.montoCuotaSemanal) 
      : Math.round(montoTotal / cuotas);

    const newLoan: EmployeeLoan = {
      ...loan,
      id,
      montoTotal,
      numeroCuotas: cuotas,
      montoCuotaSemanal,
      saldoPendiente: montoTotal,
      cuotasPagadas: 0,
      estado: 'ACTIVO',
      historialPagos: [],
      createdAt: now,
      updatedAt: now
    };
    await setDoc(doc(db, 'employee_loans', id), cleanUndefined(newLoan));
    playSound('success');
    return newLoan;
  };

  const updateEmployeeLoan = async (id: string, updated: Partial<EmployeeLoan>): Promise<void> => {
    const current = employeeLoans.find(l => l.id === id);
    if (!current) return;
    const now = new Date().toISOString();
    const merged = { ...current, ...updated, updatedAt: now };
    if (typeof merged.saldoPendiente === 'number' && merged.saldoPendiente <= 0) {
      merged.estado = 'PAGADO';
    }
    await setDoc(doc(db, 'employee_loans', id), cleanUndefined(merged));
    playSound('click');
  };

  const deleteEmployeeLoan = async (id: string): Promise<void> => {
    await deleteDoc(doc(db, 'employee_loans', id));
    playSound('click');
  };

  const addLoanPayment = async (loanId: string, payment: Omit<LoanPayment, 'id'>): Promise<void> => {
    const current = employeeLoans.find(l => l.id === loanId);
    if (!current) return;
    const now = new Date().toISOString();
    const paymentId = Math.random().toString(36).substr(2, 9);
    const newPayment: LoanPayment = {
      ...payment,
      id: paymentId,
      monto: Number(payment.monto) || 0,
      fecha: payment.fecha || now.split('T')[0]
    };
    const newHistorial = [...(current.historialPagos || []), newPayment];
    const totalPagado = newHistorial.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);
    const saldoPendiente = Math.max(0, current.montoTotal - totalPagado);
    const cuotasPagadas = newHistorial.length;
    const estado = saldoPendiente <= 0 ? 'PAGADO' : 'ACTIVO';

    const updatedLoan: EmployeeLoan = {
      ...current,
      saldoPendiente,
      cuotasPagadas,
      estado,
      historialPagos: newHistorial,
      updatedAt: now
    };
    await setDoc(doc(db, 'employee_loans', loanId), cleanUndefined(updatedLoan));
    playSound('success');
  };

  const addWorkExtra = async (extra: Omit<WorkExtra, 'id' | 'total' | 'createdAt'>): Promise<WorkExtra> => {
    const id = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const cantidad = Number(extra.cantidad) || 1;
    const valorUnitario = Number(extra.valorUnitario) || 0;
    const total = cantidad * valorUnitario;

    const newExtra: WorkExtra = {
      ...extra,
      id,
      cantidad,
      valorUnitario,
      total,
      liquidado: extra.liquidado ?? false,
      createdAt: now
    };
    await setDoc(doc(db, 'work_extras', id), cleanUndefined(newExtra));
    playSound('success');
    return newExtra;
  };

  const bulkAddWorkExtras = async (extras: Omit<WorkExtra, 'id' | 'total' | 'createdAt'>[]): Promise<void> => {
    if (!extras || extras.length === 0) return;
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    for (const extra of extras) {
      const id = Math.random().toString(36).substr(2, 9);
      const cantidad = Number(extra.cantidad) || 1;
      const valorUnitario = Number(extra.valorUnitario) || 0;
      const total = cantidad * valorUnitario;
      const newExtra: WorkExtra = {
        ...extra,
        id,
        cantidad,
        valorUnitario,
        total,
        liquidado: extra.liquidado ?? false,
        createdAt: now
      };
      batch.set(doc(db, 'work_extras', id), cleanUndefined(newExtra));
    }
    await batch.commit();
    playSound('success');
  };

  const updateWorkExtra = async (id: string, updated: Partial<WorkExtra>): Promise<void> => {
    const current = workExtras.find(w => w.id === id);
    if (!current) return;
    const merged = { ...current, ...updated };
    if (updated.cantidad !== undefined || updated.valorUnitario !== undefined) {
      merged.total = (Number(merged.cantidad) || 0) * (Number(merged.valorUnitario) || 0);
    }
    await setDoc(doc(db, 'work_extras', id), cleanUndefined(merged));
    playSound('click');
  };

  const deleteWorkExtra = async (id: string): Promise<void> => {
    await deleteDoc(doc(db, 'work_extras', id));
    playSound('click');
  };

  const savePayrollRecord = async (record: Omit<WeeklyPayrollRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<WeeklyPayrollRecord> => {
    const id = `${record.workerId}_${record.fechaPago}`.replace(/[^a-zA-Z0-9_]/g, '_');
    const now = new Date().toISOString();
    const newRecord: WeeklyPayrollRecord = {
      ...record,
      id,
      createdAt: now,
      updatedAt: now
    };
    await setDoc(doc(db, 'payroll_records', id), cleanUndefined(newRecord));
    playSound('success');
    return newRecord;
  };

  const updatePayrollRecord = async (id: string, updated: Partial<WeeklyPayrollRecord>): Promise<void> => {
    const current = payrollRecords.find(p => p.id === id);
    if (!current) return;
    const now = new Date().toISOString();
    const merged = { ...current, ...updated, updatedAt: now };
    await setDoc(doc(db, 'payroll_records', id), cleanUndefined(merged));
    playSound('click');
  };

  const deletePayrollRecord = async (id: string): Promise<void> => {
    await deleteDoc(doc(db, 'payroll_records', id));
    playSound('click');
  };

  const saveWeeklyAttendance = async (attendance: Omit<WeeklyAttendance, 'id' | 'updatedAt'>): Promise<WeeklyAttendance> => {
    const id = `${attendance.workerId}_${attendance.semanaFin}`.replace(/[^a-zA-Z0-9_]/g, '_');
    const now = new Date().toISOString();
    const diasTrabajados = Number(attendance.diasTrabajados) || 0;
    const diasPactados = Number(attendance.diasPactados) || 6;
    const diasFaltas = Math.max(0, diasPactados - diasTrabajados);
    const sueldoBasePactado = Number(attendance.sueldoBasePactado) || 0;
    const valorDia = sueldoBasePactado > 0 ? Math.round(sueldoBasePactado / diasPactados) : 0;
    const descuentoFaltas = Math.round(diasFaltas * valorDia);
    const sueldoBaseAPagar = Math.round(diasTrabajados * valorDia);

    const record: WeeklyAttendance = {
      ...attendance,
      id,
      diasTrabajados,
      diasFaltas,
      diasPactados,
      sueldoBasePactado,
      valorDia,
      descuentoFaltas,
      sueldoBaseAPagar,
      updatedAt: now
    };

    await setDoc(doc(db, 'weekly_attendance', id), cleanUndefined(record));
    playSound('click');
    return record;
  };

  const deleteWeeklyAttendance = async (id: string): Promise<void> => {
    await deleteDoc(doc(db, 'weekly_attendance', id));
    playSound('click');
  };

  const addTikTokLive = async (live: Omit<TikTokLiveRecord, 'id' | 'total' | 'createdAt'>): Promise<TikTokLiveRecord> => {
    const id = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const cantidadNoches = Number(live.cantidadNoches) || 1;
    const valorNoche = live.valorNoche !== undefined ? Number(live.valorNoche) : 15000;
    const total = cantidadNoches * valorNoche;

    const newLive: TikTokLiveRecord = {
      ...live,
      id,
      cantidadNoches,
      valorNoche,
      total,
      liquidado: live.liquidado ?? false,
      createdAt: now
    };
    await setDoc(doc(db, 'tiktok_lives', id), cleanUndefined(newLive));
    playSound('success');
    return newLive;
  };

  const bulkAddTikTokLives = async (lives: Omit<TikTokLiveRecord, 'id' | 'total' | 'createdAt'>[]): Promise<void> => {
    if (!lives || lives.length === 0) return;
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    for (const live of lives) {
      const id = Math.random().toString(36).substr(2, 9);
      const cantidadNoches = Number(live.cantidadNoches) || 1;
      const valorNoche = live.valorNoche !== undefined ? Number(live.valorNoche) : 15000;
      const total = cantidadNoches * valorNoche;
      const newLive: TikTokLiveRecord = {
        ...live,
        id,
        cantidadNoches,
        valorNoche,
        total,
        liquidado: live.liquidado ?? false,
        createdAt: now
      };
      batch.set(doc(db, 'tiktok_lives', id), cleanUndefined(newLive));
    }
    await batch.commit();
    playSound('success');
  };

  const updateTikTokLive = async (id: string, updated: Partial<TikTokLiveRecord>): Promise<void> => {
    const current = tiktokLives.find(l => l.id === id);
    if (!current) return;
    const merged = { ...current, ...updated };
    if (updated.cantidadNoches !== undefined || updated.valorNoche !== undefined) {
      const cant = Number(merged.cantidadNoches) || 1;
      const val = Number(merged.valorNoche) || 15000;
      merged.total = cant * val;
    }
    await setDoc(doc(db, 'tiktok_lives', id), cleanUndefined(merged));
    playSound('click');
  };

  const deleteTikTokLive = async (id: string): Promise<void> => {
    await deleteDoc(doc(db, 'tiktok_lives', id));
    playSound('click');
  };

  const generateReturnCode = (currentReturns: SaleReturn[]): string => {
    if (!currentReturns || currentReturns.length === 0) return 'DEV-0001';
    const codes = currentReturns
      .map(r => {
        const match = r.codigoDevolucion?.match(/DEV-(\d+)/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter(Boolean);
    const maxCode = codes.length > 0 ? Math.max(...codes) : 0;
    const nextNum = maxCode + 1;
    return `DEV-${String(nextNum).padStart(4, '0')}`;
  };

  const addSaleReturn = async (data: Omit<SaleReturn, 'id' | 'codigoDevolucion' | 'createdAt'>): Promise<SaleReturn> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo la cuenta de Administrador puede registrar devoluciones.");
      throw new Error("No autorizado");
    }

    const id = Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    const nextCode = generateReturnCode(saleReturns);
    let linkedAjusteId: string | undefined = undefined;

    // Si aplica descuento de comisión al vendedor, creamos el ajuste negativo
    if (data.aplicaDescuentoComision && (Number(data.montoDescuentoComision) || 0) > 0) {
      const adjId = Math.random().toString(36).substr(2, 9);
      const discountAmount = -Math.abs(Number(data.montoDescuentoComision));
      
      const newAdj: CommissionAdjustment = {
        id: adjId,
        fecha: data.fecha || new Date().toLocaleDateString('es-CL'),
        vendedor: data.vendedor,
        monto: discountAmount,
        motivo: `Devolución ${nextCode}: ${data.producto} (${data.motivo}) - Cliente: ${data.cliente}`
      };
      await setDoc(doc(db, 'adjustments', adjId), newAdj);
      linkedAjusteId = adjId;
    }

    // Si reingresa a stock y se seleccionó un código de fardo existente
    if (data.reingresaStock && data.codigoFardo) {
      const cleanCode = data.codigoFardo.trim().toUpperCase();
      const stockItem = stock.find(s => s.codigo.trim().toUpperCase() === cleanCode);
      if (stockItem) {
        const newStockQty = (stockItem.stockActual || 0) + (Number(data.cantidad) || 1);
        await setDoc(doc(db, 'stock', stockItem.id), {
          ...stockItem,
          stockActual: newStockQty,
          disponible: newStockQty > 0
        });
        await addStockHistoryEvent({
          productId: cleanCode,
          tipo: 'INGRESO',
          cantidad: Number(data.cantidad) || 1,
          balanceAntes: stockItem.stockActual || 0,
          balanceDespues: newStockQty,
          vendedor: currentUser?.nombre || 'ADMINISTRADOR',
          observaciones: `Reingreso por Devolución ${nextCode} - Cliente: ${data.cliente}`
        });
      }
    }

    const newReturn: SaleReturn = {
      ...data,
      id,
      codigoDevolucion: nextCode,
      ajusteId: linkedAjusteId,
      costo: Number(data.costo) || 0,
      montoDescuentoComision: Number(data.montoDescuentoComision) || 0,
      registradoPor: currentUser?.nombre || 'ADMINISTRADOR',
      createdAt: now,
      updatedAt: now
    };

    await setDoc(doc(db, 'devoluciones', id), cleanUndefined(newReturn));
    playSound('success');
    return newReturn;
  };

  const updateSaleReturn = async (id: string, updated: Partial<SaleReturn>): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo la cuenta de Administrador puede editar devoluciones.");
      throw new Error("No autorizado");
    }

    const current = saleReturns.find(r => r.id === id);
    if (!current) return;
    const now = new Date().toISOString();
    const merged: SaleReturn = { ...current, ...updated, updatedAt: now };

    // Sincronizar o crear/eliminar ajuste de comisión si cambió
    if (merged.aplicaDescuentoComision && (Number(merged.montoDescuentoComision) || 0) > 0) {
      const discountAmount = -Math.abs(Number(merged.montoDescuentoComision));
      const adjMotivo = `Devolución ${merged.codigoDevolucion}: ${merged.producto} (${merged.motivo}) - Cliente: ${merged.cliente}`;
      
      if (current.ajusteId) {
        // Actualizar ajuste existente
        await setDoc(doc(db, 'adjustments', current.ajusteId), {
          id: current.ajusteId,
          fecha: merged.fecha || new Date().toLocaleDateString('es-CL'),
          vendedor: merged.vendedor,
          monto: discountAmount,
          motivo: adjMotivo
        });
      } else {
        // Crear nuevo ajuste
        const newAdjId = Math.random().toString(36).substr(2, 9);
        await setDoc(doc(db, 'adjustments', newAdjId), {
          id: newAdjId,
          fecha: merged.fecha || new Date().toLocaleDateString('es-CL'),
          vendedor: merged.vendedor,
          monto: discountAmount,
          motivo: adjMotivo
        });
        merged.ajusteId = newAdjId;
      }
    } else if (current.ajusteId && (!merged.aplicaDescuentoComision || (Number(merged.montoDescuentoComision) || 0) <= 0)) {
      // Eliminar ajuste si ya no aplica
      await deleteDoc(doc(db, 'adjustments', current.ajusteId));
      merged.ajusteId = undefined;
    }

    await setDoc(doc(db, 'devoluciones', id), cleanUndefined(merged));
    playSound('click');
  };

  const deleteSaleReturn = async (id: string): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo la cuenta de Administrador puede eliminar devoluciones.");
      throw new Error("No autorizado");
    }

    const current = saleReturns.find(r => r.id === id);
    if (current?.ajusteId) {
      await deleteDoc(doc(db, 'adjustments', current.ajusteId));
    }
    await deleteDoc(doc(db, 'devoluciones', id));
    playSound('click');
  };

  const addValeEntrada = async (valeData: Omit<ValeEntrada, 'id' | 'folio' | 'createdAt'>): Promise<ValeEntrada> => {
    const id = Math.random().toString(36).substr(2, 9);
    const now = new Date();
    
    // Generar folio consecutivo: VE-0001, VE-0002...
    const existingFolios = valesEntrada.map(v => v.folio).filter(Boolean);
    let nextNum = 1;
    if (existingFolios.length > 0) {
      const numbers = existingFolios.map(f => {
        const parts = f.split('-');
        const lastPart = parts[parts.length - 1];
        return parseInt(lastPart, 10) || 0;
      });
      nextNum = Math.max(...numbers, 0) + 1;
    }
    const folio = `VE-${String(nextNum).padStart(4, '0')}`;

    const items = valeData.items || [];
    const totalArticulos = items.length;
    const totalUnidades = items.reduce((acc, it) => acc + (Number(it.cantidad) || 0), 0);
    const totalCostoEstimado = items.reduce((acc, it) => acc + ((Number(it.precioCosto) || 0) * (Number(it.cantidad) || 0)), 0);
    const totalVentaEstimada = items.reduce((acc, it) => acc + ((Number(it.precioSugerido) || 0) * (Number(it.cantidad) || 0)), 0);

    const newVale: ValeEntrada = {
      ...valeData,
      id,
      folio,
      totalArticulos,
      totalUnidades,
      totalCostoEstimado,
      totalVentaEstimada,
      usuarioRegistro: currentUser?.nombre || 'SISTEMA',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };

    // Actualizar Stock en Firestore y registrar historial
    const batch = writeBatch(db);
    batch.set(doc(db, 'vales_entrada', id), cleanUndefined(newVale));

    for (const item of items) {
      const cleanCode = (item.codigo || '').trim().toUpperCase();
      if (!cleanCode) continue;

      const existingStock = stock.find(s => s.codigo.trim().toUpperCase() === cleanCode);
      const stockRef = doc(db, 'stock', cleanCode);
      const qtyToAdd = Number(item.cantidad) || 0;

      if (existingStock) {
        // Increment stock and optionally update prices/supplier if specified
        const updatePayload: any = {
          stockActual: increment(qtyToAdd),
          disponible: true
        };
        if (item.precioCosto !== undefined && Number(item.precioCosto) > 0) updatePayload.precioCosto = Number(item.precioCosto);
        if (item.precioSugerido !== undefined && Number(item.precioSugerido) > 0) updatePayload.precioSugerido = Number(item.precioSugerido);
        if (item.proveedor && item.proveedor.trim() !== '') updatePayload.proveedor = item.proveedor.trim().toUpperCase();

        batch.update(stockRef, updatePayload);
      } else {
        // Create new stock item if not yet existing
        const newItem: StockItem = {
          id: cleanCode,
          codigo: cleanCode,
          tipo: item.tipo,
          proveedor: (item.proveedor || valeData.proveedor || 'GENERAL').trim().toUpperCase(),
          precioCosto: Number(item.precioCosto) || 0,
          precioSugerido: Number(item.precioSugerido) || 0,
          stockActual: qtyToAdd,
          disponible: qtyToAdd > 0,
          unidad: item.unidad || 'FARDO',
          categoria: (item.categoria as any) || 'FARDO',
          peso: item.peso || 0,
          observaciones: item.observaciones || ''
        };
        batch.set(stockRef, cleanUndefined(newItem));
      }

      await addStockHistoryEvent({
        productId: cleanCode,
        tipo: 'VALE_ENTRADA',
        cantidad: qtyToAdd,
        balanceAntes: existingStock ? (existingStock.stockActual || 0) : 0,
        balanceDespues: (existingStock ? (existingStock.stockActual || 0) : 0) + qtyToAdd,
        vendedor: valeData.responsable,
        observaciones: `Vale de Entrada ${folio} | Resp: ${valeData.responsable}${valeData.numeroContenedor ? ` | Contenedor: ${valeData.numeroContenedor}` : ''}`
      });
    }

    await batch.commit();
    playSound('success');
    return newVale;
  };

  const deleteValeEntrada = async (id: string, revertStock = false): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      alert("Solo el Administrador puede anular o eliminar Vales de Entrada.");
      throw new Error("No autorizado");
    }

    const current = valesEntrada.find(v => v.id === id);
    if (!current) return;

    if (revertStock && current.items && current.items.length > 0) {
      const batch = writeBatch(db);
      for (const item of current.items) {
        const cleanCode = (item.codigo || '').trim().toUpperCase();
        const stockRef = doc(db, 'stock', cleanCode);
        const qtyToRevert = Number(item.cantidad) || 0;
        batch.update(stockRef, {
          stockActual: increment(-qtyToRevert)
        });

        await addStockHistoryEvent({
          productId: cleanCode,
          tipo: 'ANULACION',
          cantidad: -qtyToRevert,
          vendedor: currentUser?.nombre || 'ADMINISTRADOR',
          observaciones: `Anulación/Reversión de Vale de Entrada ${current.folio}`
        });
      }
      batch.delete(doc(db, 'vales_entrada', id));
      await batch.commit();
    } else {
      await deleteDoc(doc(db, 'vales_entrada', id));
    }
    playSound('click');
  };

  const addLabelPrintLog = async (logData: Omit<LabelPrintLog, 'id' | 'fechaHora' | 'fechaFormateada' | 'esReimpresion' | 'numeroImpresion'> & { motivoReimpresion?: string }): Promise<LabelPrintLog> => {
    const now = new Date();
    const id = Math.random().toString(36).substr(2, 9);
    
    // Contar cuántas veces se ha impreso previamente esta venta
    const previousPrints = labelPrintLogs.filter(l => l.saleId === logData.saleId);
    const numeroImpresion = previousPrints.length + 1;
    const esReimpresion = previousPrints.length > 0;

    const fechaFormateada = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

    const newLog: LabelPrintLog = {
      ...logData,
      id,
      fechaHora: now.toISOString(),
      fechaFormateada,
      esReimpresion,
      numeroImpresion,
      motivoReimpresion: logData.motivoReimpresion || (esReimpresion ? 'Reimpresión de etiqueta' : undefined)
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'label_prints', id), cleanUndefined(newLog));

      // Actualizar la venta para que refleje la última impresión y el total de veces impresa
      const saleRef = doc(db, 'sales', logData.saleId);
      batch.update(saleRef, {
        impresa: true,
        etiquetador: logData.impresoPor,
        totalImpresiones: increment(1),
        ultimaImpresionAt: now.toISOString(),
        ultimoEtiquetador: logData.impresoPor
      });

      await batch.commit();

      setLabelPrintLogs(prev => [newLog, ...prev.filter(l => l.id !== id)]);
      setSales(prev => prev.map(s => {
        if (s.id === logData.saleId) {
          return {
            ...s,
            impresa: true,
            etiquetador: logData.impresoPor,
            totalImpresiones: (s.totalImpresiones || 0) + 1,
            ultimaImpresionAt: now.toISOString(),
            ultimoEtiquetador: logData.impresoPor
          };
        }
        return s;
      }));
    } catch (err) {
      console.error("Error al registrar impresión de etiqueta en Firestore:", err);
    }

    return newLog;
  };

  const getSalePrintLogs = useCallback((saleId: string) => {
    return labelPrintLogs.filter(l => l.saleId === saleId);
  }, [labelPrintLogs]);

  // =========================================================================
  // GASTOS OPERACIONALES (CHOFERES / CAMIONES Y GASTOS VARIOS - SOLO ADMIN)
  // =========================================================================
  const addOperationalExpense = async (
    expenseData: Omit<OperationalExpense, 'id' | 'createdAt' | 'updatedAt' | 'registradoPor' | 'reembolsado' | 'semanaPago'> & {
      semanaPago?: string;
      reembolsado?: boolean;
    }
  ): Promise<OperationalExpense> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden registrar gastos operacionales.');
    }

    const id = `opexp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date().toISOString();
    const montoNum = Math.round(Number(expenseData.monto) || 0);
    if (montoNum <= 0) {
      throw new Error('El monto del gasto debe ser mayor a 0.');
    }

    const responsableClean = (expenseData.responsable || '').trim().slice(0, 120);
    const detalleClean = (expenseData.detalle || '').trim().slice(0, 500);
    if (!responsableClean || !detalleClean) {
      throw new Error('Debe completar el responsable y el detalle del gasto.');
    }

    const semanaPago = expenseData.semanaPago || getSaturdayForDate(expenseData.fecha);
    const newExpense: OperationalExpense = {
      id,
      categoria: expenseData.categoria,
      subcategoria: expenseData.subcategoria ? expenseData.subcategoria.trim().slice(0, 80) : undefined,
      responsable: responsableClean,
      camion: expenseData.camion ? expenseData.camion.trim().slice(0, 80) : undefined,
      detalle: detalleClean,
      fecha: expenseData.fecha.slice(0, 20),
      hora: expenseData.hora.slice(0, 10),
      monto: montoNum,
      semanaPago: semanaPago.slice(0, 20),
      reembolsado: Boolean(expenseData.reembolsado),
      observaciones: expenseData.observaciones ? expenseData.observaciones.trim().slice(0, 500) : undefined,
      registradoPor: (currentUser.nombre || 'ADMINISTRADOR').slice(0, 120),
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'operational_expenses', id), cleanUndefined(newExpense));
      playSound('success');
      return newExpense;
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.CREATE, `operational_expenses/${id}`);
    }
  };

  const updateOperationalExpense = async (id: string, updated: Partial<OperationalExpense>): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden editar gastos operacionales.');
    }

    const current = operationalExpenses.find(e => e.id === id);
    if (!current) return;

    const now = new Date().toISOString();
    const nextFecha = updated.fecha !== undefined ? updated.fecha : current.fecha;
    const nextSemanaPago =
      updated.semanaPago !== undefined
        ? updated.semanaPago
        : updated.fecha !== undefined
          ? getSaturdayForDate(updated.fecha)
          : current.semanaPago;

    const merged: OperationalExpense = {
      ...current,
      ...updated,
      responsable: (updated.responsable !== undefined ? updated.responsable : current.responsable).trim().slice(0, 120),
      detalle: (updated.detalle !== undefined ? updated.detalle : current.detalle).trim().slice(0, 500),
      camion: updated.camion !== undefined ? (updated.camion ? updated.camion.trim().slice(0, 80) : undefined) : current.camion,
      subcategoria: updated.subcategoria !== undefined ? (updated.subcategoria ? updated.subcategoria.trim().slice(0, 80) : undefined) : current.subcategoria,
      observaciones: updated.observaciones !== undefined ? (updated.observaciones ? updated.observaciones.trim().slice(0, 500) : undefined) : current.observaciones,
      fecha: nextFecha.slice(0, 20),
      hora: (updated.hora !== undefined ? updated.hora : current.hora).slice(0, 10),
      monto: Math.round(Number(updated.monto !== undefined ? updated.monto : current.monto) || 0),
      semanaPago: nextSemanaPago.slice(0, 20),
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'operational_expenses', id), cleanUndefined(merged));
      playSound('click');
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.UPDATE, `operational_expenses/${id}`);
    }
  };

  const deleteOperationalExpense = async (id: string): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden eliminar gastos operacionales.');
    }
    try {
      await deleteDoc(doc(db, 'operational_expenses', id));
      playSound('click');
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.DELETE, `operational_expenses/${id}`);
    }
  };

  const addOperationalExpenseAbono = async (
    abonoData: Omit<OperationalExpenseAbono, 'id' | 'createdAt' | 'updatedAt' | 'registradoPor' | 'semanaPago'> & {
      semanaPago?: string;
    }
  ): Promise<OperationalExpenseAbono> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden registrar abonos de gastos operacionales.');
    }

    const id = `opabo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date().toISOString();
    const montoNum = Math.round(Number(abonoData.monto) || 0);
    if (montoNum <= 0) {
      throw new Error('El monto del abono debe ser mayor a 0.');
    }

    const responsableClean = (abonoData.responsable || '').trim().slice(0, 120);
    if (!responsableClean) {
      throw new Error('Debe indicar a quién corresponde el abono.');
    }

    const semanaPago = abonoData.semanaPago || getSaturdayForDate(abonoData.fecha);
    const newAbono: OperationalExpenseAbono = {
      id,
      categoria: abonoData.categoria,
      responsable: responsableClean,
      camion: abonoData.camion ? abonoData.camion.trim().slice(0, 80) : undefined,
      detalle: (abonoData.detalle || 'Abono mitad de semana').trim().slice(0, 500),
      fecha: abonoData.fecha.slice(0, 20),
      hora: abonoData.hora.slice(0, 10),
      monto: montoNum,
      metodo: (abonoData.metodo || 'Transferencia').trim().slice(0, 40),
      semanaPago: semanaPago.slice(0, 20),
      aplicadoEnCierre: Boolean(abonoData.aplicadoEnCierre),
      registradoPor: (currentUser.nombre || 'ADMINISTRADOR').slice(0, 120),
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'operational_expense_abonos', id), cleanUndefined(newAbono));
      playSound('success');
      return newAbono;
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.CREATE, `operational_expense_abonos/${id}`);
    }
  };

  const updateOperationalExpenseAbono = async (id: string, updated: Partial<OperationalExpenseAbono>): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden editar abonos.');
    }
    const current = operationalExpenseAbonos.find(a => a.id === id);
    if (!current) return;

    const now = new Date().toISOString();
    const nextFecha = updated.fecha !== undefined ? updated.fecha : current.fecha;
    const nextSemanaPago =
      updated.semanaPago !== undefined
        ? updated.semanaPago
        : updated.fecha !== undefined
          ? getSaturdayForDate(updated.fecha)
          : current.semanaPago;

    const merged: OperationalExpenseAbono = {
      ...current,
      ...updated,
      responsable: (updated.responsable !== undefined ? updated.responsable : current.responsable).trim().slice(0, 120),
      detalle: (updated.detalle !== undefined ? updated.detalle : current.detalle).trim().slice(0, 500),
      camion: updated.camion !== undefined ? (updated.camion ? updated.camion.trim().slice(0, 80) : undefined) : current.camion,
      fecha: nextFecha.slice(0, 20),
      hora: (updated.hora !== undefined ? updated.hora : current.hora).slice(0, 10),
      monto: Math.round(Number(updated.monto !== undefined ? updated.monto : current.monto) || 0),
      metodo: (updated.metodo !== undefined ? updated.metodo : current.metodo).trim().slice(0, 40),
      semanaPago: nextSemanaPago.slice(0, 20),
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'operational_expense_abonos', id), cleanUndefined(merged));
      playSound('click');
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.UPDATE, `operational_expense_abonos/${id}`);
    }
  };

  const deleteOperationalExpenseAbono = async (id: string): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden eliminar abonos.');
    }
    try {
      await deleteDoc(doc(db, 'operational_expense_abonos', id));
      playSound('click');
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.DELETE, `operational_expense_abonos/${id}`);
    }
  };

  const reimburseOperationalExpensesBatch = async (
    expenseIds: string[],
    abonoIds: string[],
    metodoReembolso: string,
    observaciones?: string
  ): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden confirmar reembolsos.');
    }

    const now = new Date().toISOString();
    const adminName = (currentUser.nombre || 'ADMINISTRADOR').slice(0, 120);
    const batch = writeBatch(db);

    for (const expId of expenseIds) {
      const exp = operationalExpenses.find(e => e.id === expId);
      if (!exp) continue;
      const updatedExp: OperationalExpense = {
        ...exp,
        reembolsado: true,
        reembolsadoAt: now,
        reembolsadoPor: adminName,
        metodoReembolso: (metodoReembolso || 'Transferencia').slice(0, 40),
        observaciones: observaciones
          ? `${exp.observaciones ? `${exp.observaciones} | ` : ''}Cierre Sábado: ${observaciones}`.slice(0, 500)
          : exp.observaciones,
        updatedAt: now,
      };
      batch.set(doc(db, 'operational_expenses', expId), cleanUndefined(updatedExp));
    }

    for (const aboId of abonoIds) {
      const abo = operationalExpenseAbonos.find(a => a.id === aboId);
      if (!abo) continue;
      const updatedAbo: OperationalExpenseAbono = {
        ...abo,
        aplicadoEnCierre: true,
        aplicadoAt: now,
        updatedAt: now,
      };
      batch.set(doc(db, 'operational_expense_abonos', aboId), cleanUndefined(updatedAbo));
    }

    try {
      await batch.commit();
      playSound('success');
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.WRITE, 'operational_expenses/batch_reimburse');
    }
  };

  const revertOperationalExpenseReimbursement = async (
    expenseIds: string[],
    abonoIds: string[] = []
  ): Promise<void> => {
    if (currentUser?.rol !== StaffRole.ADMIN) {
      throw new Error('Solo cuentas de Administrador pueden revertir reembolsos.');
    }

    const now = new Date().toISOString();
    const batch = writeBatch(db);

    for (const expId of expenseIds) {
      const exp = operationalExpenses.find(e => e.id === expId);
      if (!exp) continue;
      const updatedExp: OperationalExpense = {
        ...exp,
        reembolsado: false,
        reembolsadoAt: undefined,
        reembolsadoPor: undefined,
        metodoReembolso: undefined,
        updatedAt: now,
      };
      batch.set(doc(db, 'operational_expenses', expId), cleanUndefined(updatedExp));
    }

    for (const aboId of abonoIds) {
      const abo = operationalExpenseAbonos.find(a => a.id === aboId);
      if (!abo) continue;
      const updatedAbo: OperationalExpenseAbono = {
        ...abo,
        aplicadoEnCierre: false,
        aplicadoAt: undefined,
        updatedAt: now,
      };
      batch.set(doc(db, 'operational_expense_abonos', aboId), cleanUndefined(updatedAbo));
    }

    try {
      await batch.commit();
      playSound('click');
    } catch (error) {
      handleOperationalFirestoreError(error, FirestoreOperationType.WRITE, 'operational_expenses/batch_revert');
    }
  };

  return (
    <StoreContext.Provider value={{
      currentUser, isMasterAdmin, masterSecurity, login, logout, verifyMasterPin, updateMasterPin, verifyStaffPin, migrateLegacyStaffPins, settings, updateSettings, playSound,
      sales, stock, staff, customers, purchases, carriers, adjustments, coupons, addSale, reassignDuplicateSaleNumber, updateSale, markAsSent, revertDispatchToPending, setSaleDispatchStatus, markDepartureNotificationAsSent, triggerDispatchWebhook, testDispatchWebhook, updateDispatchStatus, updateDispatchItems, assignCarrier, assignAgency, autoAssignPendingCarriers, refreshSales, addCarrier, removeCarrier, addAdjustment, removeAdjustment, addCoupon, redeemCoupon, redeemCouponByCode, deleteCoupon, cheques, addCheque, markChequeAsPaid, deleteCheque, clearAllSales, clearAllStock,
      incidents, addIncident, updateIncident, addIncidentHistoryEvent, addIncidentComment, addIncidentAttachment, deleteIncident,
      addStockItem, updateStockItem, togglePromocion, removeStockItem, bulkAddStock, fixDuplicateStock, fixDuplicateStockByName, purgeUnusedStock, resetToMasterStock, addStaff, updateStaff, removeStaff, addCustomer, updateCustomer, removeCustomer, deleteSale, deleteAllSales,
      addPurchase, updatePurchase, removePurchase, addAbono, updateAbono, removeAbono,
      usaPurchases, addUsaPurchase, updateUsaPurchase, removeUsaPurchase, addUsaAbono, updateUsaAbono, removeUsaAbono,
      getStats, getReportData, syncWithCloud, pushToCloud, isSyncing, lastSync: settings.lastSync,
      productionRecords, addProductionRecord, deleteProductionRecord,
      commissionValues, pagoReenfardado, updateAppValues,
      stockHistory, addStockHistoryEvent,
      archiveSalesBeforeDate, fetchArchivedSales, restoreArchivedSales, deleteArchivedSales,
      salaryAdvances, addSalaryAdvance, updateSalaryAdvance, deleteSalaryAdvance,
      salaryDeductions, addSalaryDeduction, updateSalaryDeduction, deleteSalaryDeduction,
      employeeLoans, addEmployeeLoan, updateEmployeeLoan, deleteEmployeeLoan, addLoanPayment,
      workExtras, addWorkExtra, bulkAddWorkExtras, updateWorkExtra, deleteWorkExtra,
      payrollRecords, savePayrollRecord, updatePayrollRecord, deletePayrollRecord,
      weeklyAttendance, saveWeeklyAttendance, deleteWeeklyAttendance,
      tiktokLives, addTikTokLive, bulkAddTikTokLives, updateTikTokLive, deleteTikTokLive,
      saleReturns, addSaleReturn, updateSaleReturn, deleteSaleReturn,
      valesEntrada, addValeEntrada, deleteValeEntrada,
      labelPrintLogs, addLabelPrintLog, getSalePrintLogs,
      deletedSales, highestSaleNumber,
      operationalExpenses, operationalExpenseAbonos,
      addOperationalExpense, updateOperationalExpense, deleteOperationalExpense,
      addOperationalExpenseAbono, updateOperationalExpenseAbono, deleteOperationalExpenseAbono,
      reimburseOperationalExpensesBatch, revertOperationalExpenseReimbursement
    }}>
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error();
  return context;
};