import type { AppState, HumidityLevel } from '../types/domain';

export interface StockSummary {
  rawReceivedKg: number;
  rawConsumedKg: number;
  rawStockKg: number;
  rawStockM3: number;
  bagsPurchased: number;
  bagsConsumed: number;
  bagsStock: number;
  totalPackagesProduced: number;
  packagesOnActivePallets: number;
  packagesDispatched: number;
  loosePackagesStock: number;
  palletsStowedCount: number;
  palletsBuildingCount: number;
  palletsDispatchedCount: number;
  finishedGoodsKg: number;
}

export interface YieldMetrics {
  totalPressedKg: number;
  totalRawConsumedKg: number;
  physicalYieldPct: number;
  wastePct: number;
  avgPackagesPerHour: number;
  bagLossPct: number;
  downtimePct: number;
  avgCostPerKgRaw: number;
  estimatedPackagesFromCurrentRaw: number;
  estimatedPackagesFromCurrentBags: number;
  maxProduciblePackagesNow: number;
  maxProduciblePalletsNow: number;
  bottleneck: 'bolsas' | 'viruta' | 'equilibrado';
}

export interface SupplierPerformance {
  supplierId: string;
  supplierName: string;
  locality: string;
  deliveriesCount: number;
  totalM3: number;
  totalKg: number;
  totalCost: number;
  avgCostPerKg: number;
  avgCostPerM3: number;
  humidDeliveriesCount: number;
  qualityScore: number;
}

export interface SystemAlert {
  id: string;
  level: 'danger' | 'warning' | 'info';
  title: string;
  detail: string;
}

export function calculateStockSummary(state: AppState): StockSummary {
  const rawReceivedKg = state.receptions.reduce((sum, r) => sum + r.estimatedKg, 0);
  const rawConsumedKg = state.batches.reduce((sum, b) => sum + b.rawKgConsumed, 0);
  const rawStockKg = Math.max(0, rawReceivedKg - rawConsumedKg);
  const density = state.config.bulkDensityKgPerM3 || 140;
  const rawStockM3 = rawStockKg / density;

  const bagsPurchased = state.bagMovements.reduce((sum, m) => sum + m.quantity, 0);
  const bagsConsumed = state.batches.reduce((sum, b) => sum + b.bagsUsed, 0);
  const bagsStock = Math.max(0, bagsPurchased - bagsConsumed);

  const totalPackagesProduced = state.batches.reduce(
    (sum, b) => sum + b.packagesProduced,
    0
  );

  const activePallets = state.pallets.filter((p) => p.status !== 'despachado');
  const palletsStowedCount = state.pallets.filter((p) => p.status === 'estibado').length;
  const palletsBuildingCount = state.pallets.filter((p) => p.status === 'armando').length;
  const palletsDispatchedCount = state.pallets.filter(
    (p) => p.status === 'despachado'
  ).length;

  const packagesOnAllPallets = state.pallets.reduce(
    (sum, p) => sum + p.packagesCount,
    0
  );
  const packagesOnActivePallets = activePallets.reduce(
    (sum, p) => sum + p.packagesCount,
    0
  );
  const packagesDispatched = state.dispatches.reduce(
    (sum, d) => sum + d.totalPackages,
    0
  );
  const looseDispatched = state.dispatches.reduce(
    (sum, d) => sum + d.loosePackagesCount,
    0
  );

  // Paquetes producidos que aún no fueron estibados en ningún pallet ni despachados sueltos
  const loosePackagesStock = Math.max(
    0,
    totalPackagesProduced - packagesOnAllPallets - looseDispatched
  );

  const avgPkgWeight =
    state.batches.length > 0
      ? state.batches.reduce((s, b) => s + b.avgWeightKg, 0) / state.batches.length
      : 20;

  const finishedGoodsKg = (packagesOnActivePallets + loosePackagesStock) * avgPkgWeight;

  return {
    rawReceivedKg,
    rawConsumedKg,
    rawStockKg,
    rawStockM3,
    bagsPurchased,
    bagsConsumed,
    bagsStock,
    totalPackagesProduced,
    packagesOnActivePallets,
    packagesDispatched,
    loosePackagesStock,
    palletsStowedCount,
    palletsBuildingCount,
    palletsDispatchedCount,
    finishedGoodsKg,
  };
}

export function calculateYieldMetrics(
  state: AppState,
  stock: StockSummary
): YieldMetrics {
  const totalPressedKg = state.batches.reduce(
    (sum, b) => sum + b.packagesProduced * b.avgWeightKg,
    0
  );
  const totalRawConsumedKg = state.batches.reduce(
    (sum, b) => sum + b.rawKgConsumed,
    0
  );
  const physicalYieldPct =
    totalRawConsumedKg > 0 ? (totalPressedKg / totalRawConsumedKg) * 100 : 94;
  const wastePct = Math.max(0, 100 - physicalYieldPct);

  const totalHours = state.batches.reduce((sum, b) => sum + b.machineHours, 0);
  const totalPackages = state.batches.reduce((sum, b) => sum + b.packagesProduced, 0);
  const avgPackagesPerHour = totalHours > 0 ? totalPackages / totalHours : 0;

  const totalBagsUsed = state.batches.reduce((sum, b) => sum + b.bagsUsed, 0);
  const totalBagsBroken = state.batches.reduce((sum, b) => sum + b.bagsBroken, 0);
  const bagLossPct = totalBagsUsed > 0 ? (totalBagsBroken / totalBagsUsed) * 100 : 0;

  const totalDowntimeHours =
    state.batches.reduce((sum, b) => sum + b.downtimeMinutes, 0) / 60;
  const downtimePct =
    totalHours > 0 ? (totalDowntimeHours / totalHours) * 100 : 0;

  const totalRawCost = state.receptions.reduce((sum, r) => sum + r.costTotal, 0);
  const avgCostPerKgRaw =
    stock.rawReceivedKg > 0 ? totalRawCost / stock.rawReceivedKg : 0;

  // Estimación de capacidad con stock actual (usando paquete estándar de 20 kg y rendimiento real)
  const effectiveYieldRatio = Math.max(0.7, Math.min(1, physicalYieldPct / 100));
  const rawKgPerPackage = 20 / effectiveYieldRatio;
  const estimatedPackagesFromCurrentRaw = Math.floor(stock.rawStockKg / rawKgPerPackage);

  const bagEfficiency = 1 - Math.min(0.25, bagLossPct / 100);
  const estimatedPackagesFromCurrentBags = Math.floor(stock.bagsStock * bagEfficiency);

  const maxProduciblePackagesNow = Math.min(
    estimatedPackagesFromCurrentRaw,
    estimatedPackagesFromCurrentBags
  );
  const maxProduciblePalletsNow = Math.floor(
    maxProduciblePackagesNow / (state.config.packagesPerPallet || 30)
  );

  let bottleneck: 'bolsas' | 'viruta' | 'equilibrado' = 'equilibrado';
  if (estimatedPackagesFromCurrentBags < estimatedPackagesFromCurrentRaw * 0.9) {
    bottleneck = 'bolsas';
  } else if (estimatedPackagesFromCurrentRaw < estimatedPackagesFromCurrentBags * 0.9) {
    bottleneck = 'viruta';
  }

  return {
    totalPressedKg,
    totalRawConsumedKg,
    physicalYieldPct,
    wastePct,
    avgPackagesPerHour,
    bagLossPct,
    downtimePct,
    avgCostPerKgRaw,
    estimatedPackagesFromCurrentRaw,
    estimatedPackagesFromCurrentBags,
    maxProduciblePackagesNow,
    maxProduciblePalletsNow,
    bottleneck,
  };
}

export function calculateSupplierPerformance(
  state: AppState
): SupplierPerformance[] {
  return state.suppliers.map((sup) => {
    const recs = state.receptions.filter((r) => r.supplierId === sup.id);
    const totalM3 = recs.reduce((s, r) => s + r.volumeM3, 0);
    const totalKg = recs.reduce((s, r) => s + r.estimatedKg, 0);
    const totalCost = recs.reduce((s, r) => s + r.costTotal, 0);
    const humidDeliveriesCount = recs.filter((r) => r.humidity === 'humeda').length;

    const humidityScores: Record<HumidityLevel, number> = {
      seca: 100,
      media: 78,
      humeda: 45,
    };
    const qualityScore =
      recs.length > 0
        ? Math.round(
            recs.reduce((s, r) => s + humidityScores[r.humidity], 0) / recs.length
          )
        : 0;

    return {
      supplierId: sup.id,
      supplierName: sup.name,
      locality: sup.locality,
      deliveriesCount: recs.length,
      totalM3,
      totalKg,
      totalCost,
      avgCostPerKg: totalKg > 0 ? totalCost / totalKg : 0,
      avgCostPerM3: totalM3 > 0 ? totalCost / totalM3 : 0,
      humidDeliveriesCount,
      qualityScore,
    };
  });
}

export function generateSystemAlerts(
  state: AppState,
  stock: StockSummary,
  yields: YieldMetrics
): SystemAlert[] {
  const alerts: SystemAlert[] = [];

  if (stock.bagsStock <= state.config.lowBagsThreshold) {
    alerts.push({
      id: 'low-bags',
      level: 'danger',
      title: `Stock crítico de bolsas (${stock.bagsStock} u.)`,
      detail: `Está por debajo del mínimo configurado (${state.config.lowBagsThreshold} u.). Reponer antes de quedar con la prensa parada.`,
    });
  }

  if (stock.rawStockKg <= state.config.lowRawKgThreshold) {
    alerts.push({
      id: 'low-raw',
      level: 'warning',
      title: `Viruta en galpón baja (${Math.round(stock.rawStockKg)} kg)`,
      detail: `Equivale a ~${stock.rawStockM3.toFixed(1)} m³. Conviene coordinar descarga con aserraderos locales.`,
    });
  }

  const pendingAudits =
    state.receptions.filter((r) => r.auditStatus === 'pendiente').length +
    state.batches.filter((b) => b.auditStatus === 'pendiente').length +
    state.dispatches.filter((d) => d.auditStatus === 'pendiente').length;

  if (pendingAudits > 0) {
    alerts.push({
      id: 'pending-audits',
      level: 'info',
      title: `${pendingAudits} registro(s) pendientes de revisión del empleador`,
      detail: 'Revisá y aprobá los ingresos o lotes de prensado para cerrar el control del turno.',
    });
  }

  const recentHumid = state.receptions.slice(0, 3).some((r) => r.humidity === 'humeda');
  if (recentHumid) {
    alerts.push({
      id: 'humid-raw',
      level: 'warning',
      title: 'Ingreso reciente con humedad alta (>20%)',
      detail:
        'Airear/orear en galpón antes de prensar para evitar hongos en colchón sanitario de caballos o aves.',
    });
  }

  if (yields.bagLossPct > 5) {
    alerts.push({
      id: 'bag-loss',
      level: 'warning',
      title: `Rotura de bolsas elevada (${yields.bagLossPct.toFixed(1)}%)`,
      detail:
        'Revisar temperatura de termosellado y bordes de la cámara rectangular hidráulica.',
    });
  }

  return alerts;
}
