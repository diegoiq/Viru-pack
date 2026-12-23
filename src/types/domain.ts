export type Role = 'operario' | 'supervisor' | 'gerente' | 'admin_tecnico';

export interface SystemHealthReport {
  checkedAt: string;
  revision: number;
  updatedAt: number;
  storage: {
    stateFileBytes: number;
    auditLogBytes: number;
    authSecretsConfigured: boolean;
  };
  auditIntegrity: {
    valid: boolean;
    totalEntries: number;
    headHash: string;
    algorithm: string;
    tamperedAtSeq?: number;
  };
  usersByRole: Record<Role, { total: number; active: number }>;
  recoveryCodes: {
    total: number;
    remaining: number;
  };
}

export interface AppUser {
  id: string;
  name: string;
  role: Role;
  pin?: string;
  active: boolean;
}

export type WoodType = 'pino' | 'eucalipto' | 'mixta';

export type HumidityLevel = 'seca' | 'media' | 'humeda';

export type PileZone = 'seca_prensa' | 'oreo';

export type PackageFormat = 'compacto_15kg' | 'estandar_20kg' | 'jumbo_25kg';

export type TargetMarket = 'equinos' | 'aves' | 'mixto';

export type AuditStatus = 'pendiente' | 'aprobado' | 'observado';

export type ShiftType = 'mañana' | 'tarde';

export type PalletStatus = 'armando' | 'estibado' | 'despachado';

export type ReceptionPaymentMode = 'por_carga' | 'por_tonelada';

export type FreightOwnerType = 'tercero' | 'proveedor' | 'propio';

export type FreightDirection = 'ingreso' | 'salida' | 'interno';

export type FreightPricingMode = 'por_viaje' | 'por_tonelada';

export interface FreightCarrier {
  id: string;
  name: string;
  ownerType: FreightOwnerType;
  phone?: string;
  defaultPlate?: string;
  active: boolean;
}

export interface FreightRecord {
  id: string;
  timestamp: string;
  direction: FreightDirection;
  ownerType: FreightOwnerType;
  carrierId?: string;
  carrierName: string;
  driverName?: string;
  vehiclePlate?: string;
  receptionId?: string;
  dispatchId?: string;
  pricingMode: FreightPricingMode;
  pricePerTon?: number;
  amount: number;
  remitoNumber?: string;
  paymentStatus: 'pendiente' | 'pagado';
  paidAt?: string;
  notes?: string;
}

export interface Supplier {
  id: string;
  name: string;
  locality: string;
  woodTypes: WoodType[];
  active: boolean;
}

export interface ShavingReception {
  id: string;
  timestamp: string;
  supplierId: string;
  operatorName: string;
  woodType: WoodType;
  loadsCount?: number;
  volumeM3: number;
  estimatedKg: number;
  weighedKg?: number;
  humidity: HumidityLevel;
  hasBark: boolean;
  hasExcessDust: boolean;
  pileZone: PileZone;
  remitoNumber?: string;
  remitoPhotoDataUrl?: string;
  remitoAudioDataUrl?: string;
  paymentMode?: ReceptionPaymentMode;
  pricePerTon?: number;
  costTotal: number;
  sawmillPaymentStatus?: 'pendiente' | 'pagado';
  sawmillPaidAt?: string;
  freightOwnerType?: FreightOwnerType;
  freightCarrierId?: string;
  freightCarrierName?: string;
  freightDriverName?: string;
  freightPlate?: string;
  freightCost: number;
  freightPaymentStatus?: 'pendiente' | 'pagado';
  freightPaidAt?: string;
  notes: string;
  auditStatus: AuditStatus;
  employerNote?: string;
}

export interface PressChecklist {
  id: string;
  timestamp: string;
  shift: ShiftType;
  supervisorName: string;
  oilLevelStatus: 'ok' | 'bajo' | 'critico';
  hydraulicOilOk: boolean;
  sealerTempOk: boolean;
  safetyGuardOk: boolean;
  bagsReady: boolean;
  lastMaintenanceDate: string;
  maintenanceDetail: string;
  machineOk: boolean;
  notes: string;
}

export interface PressBatch {
  id: string;
  timestamp: string;
  shift: ShiftType;
  operatorName: string;
  woodType: WoodType;
  packageFormat: PackageFormat;
  targetMarket: TargetMarket;
  packagesProduced: number;
  avgWeightKg: number;
  bagsUsed: number;
  bagsBroken: number;
  rawKgConsumed: number;
  machineHours: number;
  downtimeMinutes: number;
  downtimeReason: string;
  machineIssue?: boolean;
  machineIssueDetail?: string;
  notes: string;
  auditStatus: AuditStatus;
  employerNote?: string;
  paymentStatus: 'pendiente' | 'pagado';
  paidAt?: string;
  paidAmount?: number;
}

export interface QualitySampling {
  id: string;
  timestamp: string;
  supervisorName: string;
  shift: ShiftType;
  sampleSize: number;
  avgSampleWeightKg: number;
  sealIntegrityOk: boolean;
  compactionOk: boolean;
  cleanMaterialOk: boolean;
  result: 'aprobado' | 'revisar' | 'rechazado';
  notes: string;
}

export interface ShiftClosureVerification {
  id: string;
  timestamp: string;
  supervisorName: string;
  shift: ShiftType;
  operatorDeclaredCount: number;
  supervisorCountedPackages: number;
  difference: number;
  notes: string;
}

export interface PalletRecord {
  id: string;
  palletCode: string;
  createdAt: string;
  operatorName: string;
  packageFormat: PackageFormat;
  targetMarket: TargetMarket;
  packagesCount: number;
  maxCapacity: number;
  zone: string;
  status: PalletStatus;
  notes: string;
}

export interface DispatchRecord {
  id: string;
  timestamp: string;
  clientName: string;
  clientType: 'haras' | 'granja_avicola' | 'forrajeria' | 'particular';
  palletIds: string[];
  palletCodes: string[];
  loosePackagesCount: number;
  resalePackagesCount?: number;
  resaleUnitCostSnapshot?: number;
  orderedPackages: number;
  totalPackages: number;
  totalKg: number;
  totalAmount: number;
  freightCost: number;
  remitoNumber?: string;
  transportCompany?: string;
  driverName?: string;
  vehiclePlate?: string;
  operatorName: string;
  dispatchVerified: boolean;
  verifiedBySupervisor?: string;
  verifiedAt?: string;
  notes: string;
  auditStatus: AuditStatus;
  employerNote?: string;
}

export type TreasuryAccountType = 'caja' | 'banco';

export interface TreasuryAccount {
  id: string;
  name: string;
  type: TreasuryAccountType;
  bankName?: string;
  accountLabel?: string;
  initialBalance: number;
  active: boolean;
  createdAt: string;
}

export type TreasuryMethod =
  | 'efectivo'
  | 'transferencia'
  | 'deposito'
  | 'cheque'
  | 'debito_automatico';

export type TreasuryCategory =
  | 'cobro_cliente'
  | 'deposito_efectivo'
  | 'transferencia_recibida'
  | 'aporte_capital'
  | 'otros_ingresos'
  | 'pago_aserradero'
  | 'pago_flete'
  | 'pago_operario'
  | 'compra_reventa'
  | 'compra_bolsas'
  | 'gasto_operativo'
  | 'retiro_caja'
  | 'iibb'
  | 'impuesto_cheque'
  | 'comision_bancaria'
  | 'retencion_percepcion'
  | 'mantenimiento_cuenta'
  | 'pase_entre_cuentas';

export interface TreasuryMovement {
  id: string;
  timestamp: string;
  date: string;
  accountId: string;
  direction: 'ingreso' | 'egreso';
  method: TreasuryMethod;
  category: TreasuryCategory;
  amount: number;
  referenceNumber?: string;
  detail: string;
  linkedEntityType?:
    | 'dispatch'
    | 'reception'
    | 'freight'
    | 'resale_purchase'
    | 'expense'
    | 'payment_receipt';
  linkedEntityId?: string;
  transferGroupId?: string;
  status: 'confirmado' | 'anulado';
  reversedMovementId?: string;
  reversedByMovementId?: string;
  createdBy: string;
  notes?: string;
}

export interface ClientPayment {
  id: string;
  dispatchId?: string;
  isAdvance?: boolean;
  clientName: string;
  timestamp: string;
  date: string;
  amount: number;
  method: TreasuryMethod;
  accountId: string;
  treasuryMovementId: string;
  referenceNumber?: string;
  status: 'confirmado' | 'anulado';
  createdBy: string;
  notes?: string;
}

export interface ResalePackPurchase {
  id: string;
  timestamp: string;
  date: string;
  supplierName: string;
  supplierId?: string;
  woodType: WoodType;
  packDescription: string;
  avgWeightKg: number;
  quantityPacks: number;
  unitCost: number;
  totalCost: number;
  freightCost: number;
  remitoNumber?: string;
  paymentStatus: 'pendiente' | 'pagado';
  paidAt?: string;
  treasuryAccountId?: string;
  notes?: string;
  auditStatus: AuditStatus;
  createdBy: string;
}

export interface PaymentReceipt {
  id: string;
  receiptNumber: string;
  timestamp: string;
  operatorName: string;
  packagesCount: number;
  ratePerBag: number;
  totalAmount: number;
  batchIds: string[];
  paidBy: string;
}

export interface BagStockMovement {
  id: string;
  timestamp: string;
  type: 'compra' | 'ajuste';
  quantity: number;
  detail: string;
  costTotal: number;
  userName: string;
}

export interface OperatingExpense {
  id: string;
  timestamp: string;
  category:
    | 'energia'
    | 'mano_obra'
    | 'flete_interno'
    | 'film_insumos'
    | 'mantenimiento'
    | 'otros';
  detail: string;
  amount: number;
}

export interface EmployerDirective {
  id: string;
  timestamp: string;
  message: string;
  priority: 'normal' | 'urgente';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface WeatherSnapshot {
  city: string;
  relativeHumidityPct: number;
  tempC: number;
  precipitationMm: number;
  updatedAt: string;
  source: 'pronostico' | 'manual';
}

export type TaxCondition =
  | 'responsable_inscripto'
  | 'monotributo'
  | 'exento'
  | 'personalizado';

export interface CustomPortalLink {
  id: string;
  label: string;
  url: string;
}

export interface FiscalProfile {
  cuitEmpresa: string;
  razonSocial: string;
  taxCondition: TaxCondition;
  defaultVatRate: number;
  monotributoAnnualLimit: number;
  iibbRatePct: number;
  chequeTaxCreditPct: number;
  puntoVentaAfip: string;
  ingresosBrutosNro: string;
  hasMiPymeCert: boolean;
  customLinks: CustomPortalLink[];
}

export interface AppConfig {
  companyName: string;
  location: string;
  weatherCity: string;
  packagesPerPallet: number;
  minPackageWeightKg: number;
  maxPackageWeightKg: number;
  bulkDensityKgPerM3: number;
  lowBagsThreshold: number;
  lowRawKgThreshold: number;
  bagUnitCost: number;
  ratePerCompletedBag: number;
  defaultSalePricePerPkg: number;
  employerPin: string;
  operatorNames: string[];
  formatWeights: Record<PackageFormat, number>;
  fiscalProfile?: FiscalProfile;
}

export type InvoiceDirection = 'venta' | 'compra';

export type InvoiceKind =
  | 'Factura A'
  | 'Factura B'
  | 'Factura C'
  | 'Factura M'
  | 'Nota de Crédito'
  | 'Nota de Débito'
  | 'Remito / Comprobante Interno';

export interface InvoiceRecord {
  id: string;
  timestamp: string;
  date: string;
  direction: InvoiceDirection;
  invoiceKind: InvoiceKind;
  invoiceNumber: string;
  cuit?: string;
  counterpartyName: string;
  netAmount?: number;
  vatAmount?: number;
  exemptAmount?: number;
  perceptionsAmount?: number;
  totalAmount: number;
  imputationPeriod?: string;
  cae?: string;
  fiscalCategory: 'fiscal_afip' | 'interno';
  linkedDispatchId?: string;
  linkedResaleId?: string;
  fileDataUrl?: string;
  fileName?: string;
  fileMimeType?: string;
  autoExtractedFromQr?: boolean;
  status: 'vigente' | 'anulada';
  createdBy: string;
  notes?: string;
}

export type AfipAdjustmentKind =
  | 'iva_credito'
  | 'iva_debito'
  | 'iibb_favor'
  | 'iibb_cargo';

export interface AfipAdjustment {
  id: string;
  detail: string;
  kind: AfipAdjustmentKind;
  amount: number;
  sourceTag?: string;
}

export interface AfipChecklistItem {
  id: string;
  title: string;
  dueDayHint?: string;
  completed: boolean;
  notes?: string;
}

export interface AfipPeriodSettings {
  id: string; // e.g. 'afip-2026-12'
  period: string; // YYYY-MM
  prevIvaTechnicalCredit: number;
  prevIvaFreeBalance: number;
  prevIibbBalance: number;
  adjustments: AfipAdjustment[];
  checklist: AfipChecklistItem[];
  updatedAt: string;
}

export interface AppState {
  config: AppConfig;
  users: AppUser[];
  weather: WeatherSnapshot;
  suppliers: Supplier[];
  freightCarriers: FreightCarrier[];
  receptions: ShavingReception[];
  freightRecords: FreightRecord[];
  checklists: PressChecklist[];
  batches: PressBatch[];
  samplings: QualitySampling[];
  shiftClosures: ShiftClosureVerification[];
  pallets: PalletRecord[];
  dispatches: DispatchRecord[];
  paymentReceipts: PaymentReceipt[];
  bagMovements: BagStockMovement[];
  expenses: OperatingExpense[];
  directives: EmployerDirective[];
  treasuryAccounts: TreasuryAccount[];
  treasuryMovements: TreasuryMovement[];
  clientPayments: ClientPayment[];
  resalePurchases: ResalePackPurchase[];
  invoices: InvoiceRecord[];
  afipPeriods: AfipPeriodSettings[];
}

export const ROLE_LABELS: Record<Role, string> = {
  operario: 'Operario',
  supervisor: 'Supervisor',
  gerente: 'Gerente',
  admin_tecnico: 'Admin Técnico (Creador)',
};

export const MISIONES_CITIES: Record<string, { lat: number; lon: number }> = {
  'Oberá, Misiones': { lat: -27.486, lon: -55.12 },
  'Posadas, Misiones': { lat: -27.367, lon: -55.896 },
  'San Vicente, Misiones': { lat: -26.993, lon: -54.482 },
  'Eldorado, Misiones': { lat: -26.408, lon: -54.631 },
  'Puerto Iguazú, Misiones': { lat: -25.599, lon: -54.573 },
};

export const PACKAGE_FORMAT_META: Record<
  PackageFormat,
  { label: string; targetKg: number; description: string }
> = {
  compacto_15kg: {
    label: 'Paquete 13-15 kg',
    targetKg: 14,
    description: 'Paquete prensado dentro del rango de 13 a 15 kg',
  },
  estandar_20kg: {
    label: 'Paquete 13-15 kg',
    targetKg: 14,
    description: 'Paquete prensado dentro del rango de 13 a 15 kg',
  },
  jumbo_25kg: {
    label: 'Paquete 13-15 kg',
    targetKg: 14,
    description: 'Paquete prensado dentro del rango de 13 a 15 kg',
  },
};

export const WOOD_TYPE_LABELS: Record<WoodType, string> = {
  pino: 'Pino',
  eucalipto: 'Eucalipto',
  mixta: 'Mixta (Pino/Euca)',
};

export const HUMIDITY_LABELS: Record<HumidityLevel, string> = {
  seca: 'Seca (<14%)',
  media: 'Media (14-20%)',
  humeda: 'Húmeda (>20%)',
};

export const PILE_ZONE_LABELS: Record<PileZone, string> = {
  seca_prensa: 'Viruta en Galpón',
  oreo: 'Viruta en Galpón',
};

export const RECEPTION_PAYMENT_MODE_LABELS: Record<ReceptionPaymentMode, string> = {
  por_carga: 'Por carga (+ flete)',
  por_tonelada: 'Por tonelada (+ flete)',
};

export const FREIGHT_OWNER_LABELS: Record<FreightOwnerType, string> = {
  tercero: 'Fletero tercero (ajeno)',
  proveedor: 'Flete del aserradero / carpintería',
  propio: 'Flete propio (Virupak)',
};

export const MARKET_LABELS: Record<TargetMarket, string> = {
  equinos: 'Equinos / Boxes',
  aves: 'Avícola / Granja',
  mixto: 'Uso Mixto',
};

export const EXPENSE_CATEGORY_LABELS: Record<OperatingExpense['category'], string> = {
  energia: 'Energía / Electricidad',
  mano_obra: 'Mano de Obra / Jornales',
  flete_interno: 'Fletes / Acarreos',
  film_insumos: 'Film Stretch / Insumos',
  mantenimiento: 'Mantenimiento Prensa',
  otros: 'Otros Gastos',
};

export const TREASURY_METHOD_LABELS: Record<TreasuryMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia Bancaria',
  deposito: 'Depósito Bancario',
  cheque: 'Cheque / E-Cheq',
  debito_automatico: 'Débito Automático / Bancario',
};

export const TREASURY_CATEGORY_LABELS: Record<TreasuryCategory, string> = {
  cobro_cliente: 'Cobro de Cliente',
  deposito_efectivo: 'Depósito en Cuenta',
  transferencia_recibida: 'Transferencia Recibida',
  aporte_capital: 'Aporte / Ingreso de Capital',
  otros_ingresos: 'Otros Ingresos',
  pago_aserradero: 'Pago a Aserradero',
  pago_flete: 'Pago a Fletero',
  pago_operario: 'Pago a Operario',
  compra_reventa: 'Compra Packs Reventa',
  compra_bolsas: 'Compra de Bolsas',
  gasto_operativo: 'Gasto Operativo',
  retiro_caja: 'Retiro / Extracción',
  iibb: 'Impuesto IIBB (Ingresos Brutos)',
  impuesto_cheque: 'Impuesto al Cheque (Ley 25.413)',
  comision_bancaria: 'Comisión Bancaria',
  retencion_percepcion: 'Retención / Percepción Bancaria',
  mantenimiento_cuenta: 'Mantenimiento de Cuenta',
  pase_entre_cuentas: 'Pase entre Caja y Banco',
};

export const BANK_TAX_CATEGORIES: TreasuryCategory[] = [
  'iibb',
  'impuesto_cheque',
  'comision_bancaria',
  'retencion_percepcion',
  'mantenimiento_cuenta',
];
