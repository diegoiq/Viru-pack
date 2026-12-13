import type { AppState } from '../types/domain';

const STORAGE_KEY = 'virutacontrol_misiones_v3';

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export function createInitialState(): AppState {
  return {
    config: {
      companyName: 'Viruta Misiones SRL',
      location: 'Oberá / Zona Centro, Misiones',
      weatherCity: 'Oberá, Misiones',
      packagesPerPallet: 30,
      bulkDensityKgPerM3: 140,
      lowBagsThreshold: 180,
      lowRawKgThreshold: 1800,
      bagUnitCost: 320,
      defaultSalePricePerPkg: 3800,
      employerPin: '1234',
      operatorNames: ['Carlos Benítez', 'Marcos Silva', 'Juan Aquino'],
    },
    users: [
      {
        id: 'usr-op1',
        name: 'Carlos Benítez',
        role: 'operario',
        pin: '1111',
        active: true,
      },
      {
        id: 'usr-op2',
        name: 'Marcos Silva',
        role: 'operario',
        pin: '2222',
        active: true,
      },
      {
        id: 'usr-op3',
        name: 'Juan Aquino',
        role: 'operario',
        pin: '3333',
        active: true,
      },
      {
        id: 'usr-sup1',
        name: 'Luis Méndez (Supervisor)',
        role: 'supervisor',
        pin: '5555',
        active: true,
      },
      {
        id: 'usr-ger1',
        name: 'Gerente / Dueño',
        role: 'gerente',
        pin: '1234',
        active: true,
      },
    ],
    weather: {
      city: 'Oberá, Misiones',
      relativeHumidityPct: 74,
      tempC: 26.5,
      precipitationMm: 0,
      updatedAt: hoursAgo(1),
      source: 'pronostico',
    },
    suppliers: [
      {
        id: 'sup-1',
        name: 'Aserradero San Vicente',
        locality: 'San Vicente, Misiones',
        woodTypes: ['pino', 'mixta'],
        active: true,
      },
      {
        id: 'sup-2',
        name: 'Maderas Oberá SRL',
        locality: 'Oberá, Misiones',
        woodTypes: ['pino', 'eucalipto'],
        active: true,
      },
      {
        id: 'sup-3',
        name: 'Aserradero El Soberbio',
        locality: 'El Soberbio, Misiones',
        woodTypes: ['eucalipto', 'mixta'],
        active: true,
      },
    ],
    receptions: [
      {
        id: 'rec-1',
        timestamp: hoursAgo(72),
        supplierId: 'sup-1',
        operatorName: 'Carlos Benítez',
        woodType: 'pino',
        volumeM3: 22,
        estimatedKg: 3080,
        humidity: 'seca',
        hasBark: false,
        hasExcessDust: false,
        pileZone: 'seca_prensa',
        remitoNumber: 'R-00124',
        costTotal: 280000,
        freightCost: 45000,
        notes: 'Viruta de cepilladora, bien seca y limpia. Descarga en sector norte.',
        auditStatus: 'aprobado',
        employerNote: 'Buen rendimiento de este lote.',
      },
      {
        id: 'rec-2',
        timestamp: hoursAgo(30),
        supplierId: 'sup-2',
        operatorName: 'Marcos Silva',
        woodType: 'eucalipto',
        volumeM3: 18,
        estimatedKg: 2650,
        humidity: 'media',
        hasBark: true,
        hasExcessDust: false,
        pileZone: 'seca_prensa',
        remitoNumber: 'R-00881',
        costTotal: 225000,
        freightCost: 30000,
        notes: 'Posee algo de corteza en la parte superior.',
        auditStatus: 'aprobado',
      },
      {
        id: 'rec-3',
        timestamp: hoursAgo(6),
        supplierId: 'sup-3',
        operatorName: 'Carlos Benítez',
        woodType: 'mixta',
        volumeM3: 16,
        estimatedKg: 2320,
        humidity: 'humeda',
        hasBark: false,
        hasExcessDust: true,
        pileZone: 'oreo',
        remitoNumber: 'R-00319',
        costTotal: 185000,
        freightCost: 52000,
        notes: 'Llegó con humedad por lluvia en ruta. Se extendió en Sector Oreo.',
        auditStatus: 'pendiente',
      },
    ],
    checklists: [
      {
        id: 'chk-1',
        timestamp: hoursAgo(26),
        shift: 'mañana',
        supervisorName: 'Luis Méndez (Supervisor)',
        oilLevelStatus: 'ok',
        hydraulicOilOk: true,
        sealerTempOk: true,
        safetyGuardOk: true,
        bagsReady: true,
        lastMaintenanceDate: new Date(Date.now() - 12 * 86400 * 1000)
          .toISOString()
          .slice(0, 10),
        maintenanceDetail: 'Cambio de filtro hidráulico y teflón selladora',
        machineOk: true,
        notes: 'Presión hidráulica estable en 180 bar.',
      },
    ],
    batches: [
      {
        id: 'bat-1',
        timestamp: hoursAgo(24),
        shift: 'mañana',
        operatorName: 'Carlos Benítez',
        woodType: 'pino',
        packageFormat: 'estandar_20kg',
        targetMarket: 'equinos',
        packagesProduced: 92,
        avgWeightKg: 20.2,
        bagsUsed: 95,
        bagsBroken: 3,
        rawKgConsumed: 1960,
        machineHours: 4.5,
        downtimeMinutes: 15,
        downtimeReason: 'Limpieza de tolva',
        notes: 'Sellado firme, paquetes parejos.',
        auditStatus: 'aprobado',
      },
      {
        id: 'bat-2',
        timestamp: hoursAgo(18),
        shift: 'tarde',
        operatorName: 'Marcos Silva',
        woodType: 'eucalipto',
        packageFormat: 'jumbo_25kg',
        targetMarket: 'aves',
        packagesProduced: 64,
        avgWeightKg: 24.8,
        bagsUsed: 68,
        bagsBroken: 4,
        rawKgConsumed: 1710,
        machineHours: 4.0,
        downtimeMinutes: 25,
        downtimeReason: 'Ajuste de temperatura en termoselladora',
        notes: 'Se subió 10°C la resistencia por bolsa más gruesa.',
        auditStatus: 'aprobado',
      },
      {
        id: 'bat-3',
        timestamp: hoursAgo(3),
        shift: 'mañana',
        operatorName: 'Juan Aquino',
        woodType: 'pino',
        packageFormat: 'estandar_20kg',
        targetMarket: 'equinos',
        packagesProduced: 54,
        avgWeightKg: 19.9,
        bagsUsed: 55,
        bagsBroken: 1,
        rawKgConsumed: 1120,
        machineHours: 2.5,
        downtimeMinutes: 0,
        downtimeReason: '',
        notes: 'Turno ágil, sin trabas en cámara rectangular.',
        auditStatus: 'pendiente',
      },
    ],
    samplings: [
      {
        id: 'smp-1',
        timestamp: hoursAgo(23),
        supervisorName: 'Luis Méndez (Supervisor)',
        shift: 'mañana',
        sampleSize: 6,
        avgSampleWeightKg: 20.1,
        sealIntegrityOk: true,
        compactionOk: true,
        cleanMaterialOk: true,
        result: 'aprobado',
        notes: 'Muestreo cada 15 paquetes. Sellado firme y compactación pareja.',
      },
    ],
    shiftClosures: [
      {
        id: 'cls-1',
        timestamp: hoursAgo(22),
        supervisorName: 'Luis Méndez (Supervisor)',
        shift: 'mañana',
        operatorDeclaredCount: 92,
        supervisorCountedPackages: 92,
        difference: 0,
        notes: 'Conteo físico en estiba coincide 100% con lo cargado por Carlos.',
      },
    ],
    pallets: [
      {
        id: 'pal-1',
        palletCode: 'PAL-2026-001',
        createdAt: hoursAgo(24),
        operatorName: 'Carlos Benítez',
        packageFormat: 'estandar_20kg',
        targetMarket: 'equinos',
        packagesCount: 30,
        maxCapacity: 30,
        zone: 'Zona A - Equinos',
        status: 'despachado',
        notes: 'Entregado completo a Haras El Guazú.',
      },
      {
        id: 'pal-2',
        palletCode: 'PAL-2026-002',
        createdAt: hoursAgo(22),
        operatorName: 'Carlos Benítez',
        packageFormat: 'estandar_20kg',
        targetMarket: 'equinos',
        packagesCount: 30,
        maxCapacity: 30,
        zone: 'Zona A - Equinos',
        status: 'estibado',
        notes: 'Pallet envuelto con film stretch.',
      },
      {
        id: 'pal-3',
        palletCode: 'PAL-2026-003',
        createdAt: hoursAgo(18),
        operatorName: 'Marcos Silva',
        packageFormat: 'jumbo_25kg',
        targetMarket: 'aves',
        packagesCount: 30,
        maxCapacity: 30,
        zone: 'Zona B - Avícola',
        status: 'estibado',
        notes: 'Listo para retiro de granja.',
      },
      {
        id: 'pal-4',
        palletCode: 'PAL-2026-004',
        createdAt: hoursAgo(3),
        operatorName: 'Juan Aquino',
        packageFormat: 'estandar_20kg',
        targetMarket: 'equinos',
        packagesCount: 24,
        maxCapacity: 30,
        zone: 'Zona C - Prensa',
        status: 'armando',
        notes: 'Faltan 6 paquetes para completar estiba.',
      },
    ],
    dispatches: [
      {
        id: 'dis-1',
        timestamp: hoursAgo(12),
        clientName: 'Haras El Guazú (Posadas)',
        clientType: 'haras',
        palletIds: ['pal-1'],
        palletCodes: ['PAL-2026-001'],
        loosePackagesCount: 0,
        orderedPackages: 30,
        totalPackages: 30,
        totalKg: 606,
        totalAmount: 114000,
        freightCost: 28000,
        remitoNumber: '00412',
        operatorName: 'Carlos Benítez',
        dispatchVerified: true,
        verifiedBySupervisor: 'Luis Méndez (Supervisor)',
        verifiedAt: hoursAgo(11),
        notes: 'Retiró flete coordinado.',
        auditStatus: 'aprobado',
      },
    ],
    bagMovements: [
      {
        id: 'bag-1',
        timestamp: hoursAgo(96),
        type: 'compra',
        quantity: 600,
        detail: 'Compra inicial bolsas termocontraíbles 120 micrones',
        costTotal: 192000,
        userName: 'Gerente / Dueño',
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        timestamp: hoursAgo(48),
        category: 'energia',
        detail: 'Consumo eléctrico semanal prensa hidráulica y selladora',
        amount: 65000,
      },
      {
        id: 'exp-2',
        timestamp: hoursAgo(24),
        category: 'mano_obra',
        detail: 'Jornales turno producción',
        amount: 140000,
      },
    ],
    directives: [
      {
        id: 'dir-1',
        timestamp: hoursAgo(5),
        message:
          'Priorizar viruta seca de San Vicente para los pedidos de Haras. Dejar el lote húmedo de El Soberbio en Sector Oreo.',
        priority: 'urgente',
      },
    ],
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
    return JSON.parse(raw) as AppState;
  } catch {
    return createInitialState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Error guardando estado local:', err);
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
