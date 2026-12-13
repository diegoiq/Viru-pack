export type Role = 'operario' | 'supervisor' | 'gerente';

export interface AppUser {
  id: string;
  name: string;
  role: Role;
  pin: string;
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
  hasBark: boolean;
  hasExcessDust: boolean;
  pileZone: PileZone;
  remitoNumber?: string;
  remitoPhotoDataUrl?: string;
  remitoAudioDataUrl?: string;
  costTotal: number;
  freightCost: number;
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
  notes: string;
  auditStatus: AuditStatus;
  employerNote?: string;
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
  orderedPackages: number;
  totalPackages: number;
  totalKg: number;
  totalAmount: number;
  freightCost: number;
  remitoNumber?: string;
  operatorName: string;
  dispatchVerified: boolean;
  verifiedBySupervisor?: string;
  verifiedAt?: string;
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

export interface AppConfig {
  companyName: string;
  location: string;
  weatherCity: string;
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
  users: AppUser[];
  weather: WeatherSnapshot;
  suppliers: Supplier[];
  receptions: ShavingReception[];
  checklists: PressChecklist[];
  batches: PressBatch[];
  samplings: QualitySampling[];
  shiftClosures: ShiftClosureVerification[];
  pallets: PalletRecord[];
  dispatches: DispatchRecord[];
  bagMovements: BagStockMovement[];
  expenses: OperatingExpense[];
  directives: EmployerDirective[];
}

export const ROLE_LABELS: Record<Role, string> = {
  operario: 'Operario',
  supervisor: 'Supervisor',
  gerente: 'Gerente',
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

export const PILE_ZONE_LABELS: Record<PileZone, string> = {
  seca_prensa: 'Pila Seca (Lista para Prensa)',
  oreo: 'Pila Oreo (En secado)',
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
