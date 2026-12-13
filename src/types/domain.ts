export type Role = 'operario' | 'empleador';

export type WoodType = 'pino' | 'eucalipto' | 'mixta';

export type HumidityLevel = 'seca' | 'media' | 'humeda';

export type PackageFormat = 'compacto_15kg' | 'estandar_20kg' | 'jumbo_25kg';

export type TargetMarket = 'equinos' | 'aves' | 'mixto';

export type AuditStatus = 'pendiente' | 'aprobado' | 'observado';

export type ShiftType = 'mañana' | 'tarde';

export type PalletStatus = 'armando' | 'estibado' | 'despachado';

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
  volumeM3: number;
  estimatedKg: number;
  humidity: HumidityLevel;
  costTotal: number;
  notes: string;
  auditStatus: AuditStatus;
  employerNote?: string;
}

export interface PressChecklist {
  id: string;
  timestamp: string;
  shift: ShiftType;
  operatorName: string;
  hydraulicOilOk: boolean;
  sealerTempOk: boolean;
  safetyGuardOk: boolean;
  bagsReady: boolean;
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
  notes: string;
  auditStatus: AuditStatus;
  employerNote?: string;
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
  totalPackages: number;
  totalKg: number;
  totalAmount: number;
  operatorName: string;
  notes: string;
  auditStatus: AuditStatus;
  employerNote?: string;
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

export interface EmployerDirective {
  id: string;
  timestamp: string;
  message: string;
  priority: 'normal' | 'urgente';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface AppConfig {
  companyName: string;
  location: string;
  packagesPerPallet: number;
  bulkDensityKgPerM3: number;
  lowBagsThreshold: number;
  lowRawKgThreshold: number;
  bagUnitCost: number;
  defaultSalePricePerPkg: number;
  employerPin: string;
  operatorNames: string[];
}

export interface AppState {
  config: AppConfig;
  suppliers: Supplier[];
  receptions: ShavingReception[];
  checklists: PressChecklist[];
  batches: PressBatch[];
  pallets: PalletRecord[];
  dispatches: DispatchRecord[];
  bagMovements: BagStockMovement[];
  directives: EmployerDirective[];
}

export const PACKAGE_FORMAT_META: Record<
  PackageFormat,
  { label: string; targetKg: number; description: string }
> = {
  compacto_15kg: {
    label: 'Compacto 15 kg',
    targetKg: 15,
    description: 'Fardo chico, ideal forrajerías y transporte liviano',
  },
  estandar_20kg: {
    label: 'Estándar 20 kg',
    targetKg: 20,
    description: 'Paquete rectangular estándar para boxes equinos y granjas',
  },
  jumbo_25kg: {
    label: 'Jumbo 25 kg',
    targetKg: 25,
    description: 'Alta compresión para cama profunda avícola o haras',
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

export const MARKET_LABELS: Record<TargetMarket, string> = {
  equinos: 'Equinos / Boxes',
  aves: 'Avícola / Granja',
  mixto: 'Uso Mixto',
};
