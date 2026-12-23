import type {
  AppState,
  FiscalProfile,
  InvoiceDirection,
  InvoiceRecord,
} from '../types/domain';

export function createDefaultFiscalProfile(): FiscalProfile {
  return {
    cuitEmpresa: '',
    razonSocial: 'ViruPack',
    taxCondition: 'responsable_inscripto',
    defaultVatRate: 21,
    monotributoAnnualLimit: 68000000,
    iibbRatePct: 3.5,
    chequeTaxCreditPct: 33,
    puntoVentaAfip: '00001',
    ingresosBrutosNro: '',
    hasMiPymeCert: false,
    customLinks: [
      {
        id: 'lnk-arca',
        label: 'ARCA / AFIP (Clave Fiscal)',
        url: 'https://auth.afip.gob.ar/contribuyente_/login.xhtml',
      },
      {
        id: 'lnk-portal-iva',
        label: 'Portal IVA (Libro IVA Digital)',
        url: 'https://portaliva.afip.gob.ar/',
      },
      {
        id: 'lnk-atm-misiones',
        label: 'ATM Misiones (Rentas / IIBB)',
        url: 'https://www.atm.misiones.gob.ar/',
      },
    ],
  };
}

const STORAGE_KEY = 'virutacontrol_clean_v1';
const SYNC_REV_KEY = 'virutacontrol_sync_rev_v1';
const SYNC_CLEARED_KEY = 'virutacontrol_sync_cleared_v1';

export interface SharedStateEnvelope {
  revision: number;
  updatedAt: number;
  clearedAt: number;
  state: AppState | null;
}

export function createInitialState(): AppState {
  return {
    config: {
      companyName: 'ViruPack',
      location: 'Misiones',
      weatherCity: 'Oberá, Misiones',
      packagesPerPallet: 30,
      minPackageWeightKg: 13,
      maxPackageWeightKg: 15,
      bulkDensityKgPerM3: 140,
      lowBagsThreshold: 180,
      lowRawKgThreshold: 1800,
      bagUnitCost: 0,
      ratePerCompletedBag: 0,
      defaultSalePricePerPkg: 0,
      employerPin: '1234',
      operatorNames: [],
      formatWeights: {
        compacto_15kg: 14,
        estandar_20kg: 14,
        jumbo_25kg: 14,
      },
      fiscalProfile: createDefaultFiscalProfile(),
    },
    users: [
      {
        id: 'usr-ger1',
        name: 'Gerente',
        role: 'gerente',
        pin: '1234',
        active: true,
      },
      {
        id: 'usr-sup1',
        name: 'Supervisor',
        role: 'supervisor',
        pin: '5555',
        active: true,
      },
      {
        id: 'usr-op1',
        name: 'Operario 1',
        role: 'operario',
        pin: '1111',
        active: true,
      },
    ],
    weather: {
      city: 'Oberá, Misiones',
      relativeHumidityPct: 70,
      tempC: 25,
      precipitationMm: 0,
      updatedAt: new Date().toISOString(),
      source: 'manual',
    },
    suppliers: [],
    freightCarriers: [],
    receptions: [],
    freightRecords: [],
    checklists: [],
    batches: [],
    samplings: [],
    shiftClosures: [],
    pallets: [],
    dispatches: [],
    paymentReceipts: [],
    bagMovements: [],
    expenses: [],
    directives: [],
    treasuryAccounts: [
      {
        id: 'acc-caja-1',
        name: 'Caja Efectivo',
        type: 'caja',
        initialBalance: 0,
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'acc-banco-1',
        name: 'Banco Principal',
        type: 'banco',
        bankName: 'Banco Principal',
        initialBalance: 0,
        active: true,
        createdAt: new Date().toISOString(),
      },
    ],
    treasuryMovements: [],
    clientPayments: [],
    resalePurchases: [],
    invoices: [],
    afipPeriods: [],
  };
}

export function normalizeAppState(parsed: Partial<AppState> | null | undefined): AppState {
  const initial = createInitialState();
  if (!parsed || typeof parsed !== 'object') return initial;
  const treasuryAccounts =
    Array.isArray(parsed.treasuryAccounts) && parsed.treasuryAccounts.length > 0
      ? parsed.treasuryAccounts
      : initial.treasuryAccounts;
  return {
    ...initial,
    ...parsed,
    config: {
      ...initial.config,
      ...(parsed.config || {}),
      minPackageWeightKg: parsed.config?.minPackageWeightKg ?? 13,
      maxPackageWeightKg: parsed.config?.maxPackageWeightKg ?? 15,
      fiscalProfile: {
        ...createDefaultFiscalProfile(),
        ...(parsed.config?.fiscalProfile || {}),
      },
    },
    freightCarriers: parsed.freightCarriers ?? initial.freightCarriers,
    freightRecords: parsed.freightRecords ?? initial.freightRecords,
    treasuryAccounts,
    treasuryMovements: parsed.treasuryMovements ?? [],
    clientPayments: parsed.clientPayments ?? [],
    resalePurchases: parsed.resalePurchases ?? [],
    invoices: parsed.invoices ?? [],
    afipPeriods: parsed.afipPeriods ?? [],
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return normalizeAppState(parsed);
  } catch {
    return createInitialState();
  }
}

export function getLocalSyncMeta(): { revision: number; clearedAt: number } {
  return {
    revision: Number(localStorage.getItem(SYNC_REV_KEY)) || 0,
    clearedAt: Number(localStorage.getItem(SYNC_CLEARED_KEY)) || 0,
  };
}

export function setLocalSyncMeta(revision: number, clearedAt: number): void {
  try {
    localStorage.setItem(SYNC_REV_KEY, String(revision));
    localStorage.setItem(SYNC_CLEARED_KEY, String(clearedAt));
  } catch {
    // ignore storage meta write error
  }
}

export function hasAnyRecords(s: AppState): boolean {
  return (
    s.receptions.length > 0 ||
    s.freightRecords.length > 0 ||
    s.batches.length > 0 ||
    s.pallets.length > 0 ||
    s.dispatches.length > 0 ||
    s.suppliers.length > 0 ||
    s.freightCarriers.length > 0 ||
    s.bagMovements.length > 0 ||
    s.expenses.length > 0 ||
    s.checklists.length > 0 ||
    s.samplings.length > 0 ||
    s.shiftClosures.length > 0 ||
    s.directives.length > 0 ||
    s.treasuryMovements.length > 0 ||
    s.clientPayments.length > 0 ||
    s.resalePurchases.length > 0 ||
    s.invoices.length > 0 ||
    s.afipPeriods.length > 0
  );
}

export async function fetchSharedState(): Promise<SharedStateEnvelope | null> {
  try {
    const res = await fetch(`/api/state?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
    });
    if (res.status === 401) {
      window.dispatchEvent(new CustomEvent('virupak-session-expired'));
      return null;
    }
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const data = (await res.json()) as {
      revision?: number;
      updatedAt?: number;
      clearedAt?: number;
      state?: Partial<AppState> | null;
    };
    return {
      revision: Number(data.revision) || 0,
      updatedAt: Number(data.updatedAt) || 0,
      clearedAt: Number(data.clearedAt) || 0,
      state: data.state ? normalizeAppState(data.state) : null,
    };
  } catch {
    return null;
  }
}

export async function pushSharedState(
  state: AppState,
  options?: {
    baseRevision?: number;
    forceReplace?: boolean;
    markCleared?: boolean;
  }
): Promise<SharedStateEnvelope | null> {
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({
        baseRevision: options?.baseRevision ?? 0,
        forceReplace: Boolean(options?.forceReplace),
        markCleared: Boolean(options?.markCleared),
        state,
      }),
    });
    if (res.status === 401) {
      window.dispatchEvent(new CustomEvent('virupak-session-expired'));
      return null;
    }
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const data = (await res.json()) as {
      revision?: number;
      updatedAt?: number;
      clearedAt?: number;
      state?: Partial<AppState> | null;
    };
    return {
      revision: Number(data.revision) || 0,
      updatedAt: Number(data.updatedAt) || 0,
      clearedAt: Number(data.clearedAt) || 0,
      state: data.state ? normalizeAppState(data.state) : state,
    };
  } catch {
    return null;
  }
}

export function saveAppState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.error('Error guardando estado local:', err);
    return false;
  }
}

export function exportStateAsJson(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `virutacontrol-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportBatchesAsCsv(state: AppState): void {
  const header = [
    'Fecha',
    'Turno',
    'Operario',
    'Madera',
    'Formato',
    'Mercado',
    'Paquetes',
    'PesoPromKg',
    'KgPrensados',
    'VirutaConsumidaKg',
    'RendimientoPct',
    'BolsasUsadas',
    'BolsasRotas',
    'HorasMaquina',
    'EstadoAuditoria',
  ].join(';');

  const rows = state.batches.map((b) => {
    const pressedKg = b.packagesProduced * b.avgWeightKg;
    const yieldPct =
      b.rawKgConsumed > 0 ? ((pressedKg / b.rawKgConsumed) * 100).toFixed(1) : '0';
    return [
      new Date(b.timestamp).toLocaleString('es-AR'),
      b.shift,
      b.operatorName,
      b.woodType,
      b.packageFormat,
      b.targetMarket,
      b.packagesProduced,
      b.avgWeightKg,
      pressedKg.toFixed(1),
      b.rawKgConsumed,
      yieldPct,
      b.bagsUsed,
      b.bagsBroken,
      b.machineHours,
      b.auditStatus,
    ].join(';');
  });

  const csv = '\uFEFF' + [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `produccion-viruta-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportIvaBookCsv(
  invoices: InvoiceRecord[],
  period: string,
  direction: InvoiceDirection,
  companyName: string
): void {
  const header = [
    'Periodo',
    'Fecha',
    'TipoComprobante',
    'NumeroComprobante',
    'CUIT',
    'Contraparte',
    'NetoGravado',
    'IVA',
    'NoGravadoExento',
    'Percepciones',
    'Total',
    'CAE',
  ].join(';');

  const rows = invoices.map((inv) => {
    const sign = inv.invoiceKind === 'Nota de Crédito' ? -1 : 1;
    const net = (inv.netAmount || 0) * sign;
    const vat = (inv.vatAmount || 0) * sign;
    const ex = (inv.exemptAmount || 0) * sign;
    const perc = (inv.perceptionsAmount || 0) * sign;
    const tot = (inv.totalAmount || 0) * sign;
    return [
      inv.imputationPeriod || period,
      inv.date,
      inv.invoiceKind,
      inv.invoiceNumber,
      inv.cuit || '',
      `"${inv.counterpartyName.replace(/"/g, '""')}"`,
      net.toFixed(2),
      vat.toFixed(2),
      ex.toFixed(2),
      perc.toFixed(2),
      tot.toFixed(2),
      inv.cae || '',
    ].join(';');
  });

  const csv = '\uFEFF' + [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  a.download = `${slug}-libro-iva-${direction}-${period}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
