import type { AppState, HumidityLevel } from '../types/domain';
import { getHumidityAdjustment } from './weather';

export interface StockSummary {
  rawReceivedKg: number;
  rawConsumedKg: number;
  rawStockKg: number;
  rawStockM3: number;
  pileSecaKg: number;
  pileOreoKg: number;
  bagsPurchased: number;
  bagsConsumed: number;
  bagsStock: number;
  totalPackagesProduced: number;
  packagesOnActivePallets: number;
  packagesDispatched: number;
  dispatchedKg: number;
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
  weatherAdjustedYieldPct: number;
  avgPackagesPerHour: number;
  bagLossPct: number;
  downtimePct: number;
  avgCostPerKgRaw: number;
  estimatedPackagesFromCurrentRaw: number;
  estimatedPackagesFromDryPile: number;
  estimatedPackagesFromCurrentBags: number;
  maxProduciblePackagesNow: number;
  maxProduciblePalletsNow: number;
  bottleneck: 'bolsas' | 'viruta' | 'equilibrado';
}

export interface FinancialKPIs {
  totalRawPurchaseCost: number;
  totalIncomingFreight: number;
  totalOutgoingFreight: number;
  totalBagsCost: number;
  totalOperatingExpenses: number;
  totalCosts: number;
  totalSalesRevenue: number;
  netOperatingMargin: number;
  realCostPerPackage: number;
  avgSalePricePerPackage: number;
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

  // Separación de pila en galpón: el consumo de prensa sale de la pila seca
  const totalOreoReceived = state.receptions
    .filter((r) => r.pileZone === 'oreo')
    .reduce((sum, r) => sum + r.estimatedKg, 0);
  const totalSecaReceived = state.receptions
    .filter((r) => r.pileZone === 'seca_prensa')
    .reduce((sum, r) => sum + r.estimatedKg, 0);

  const pileSecaKg = Math.max(0, totalSecaReceived - rawConsumedKg);
  const pileOreoKg = Math.min(rawStockKg, totalOreoReceived);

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
  const dispatchedKg = state.dispatches.reduce((sum, d) => sum + d.totalKg, 0);
  const looseDispatched = state.dispatches.reduce(
    (sum, d) => sum + d.loosePackagesCount,
    0
  );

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
    pileSecaKg,
    pileOreoKg,
    bagsPurchased,
    bagsConsumed,
    bagsStock,
    totalPackagesProduced,
    packagesOnActivePallets,
    packagesDispatched,
    dispatchedKg,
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

  const weatherAdj = getHumidityAdjustment(state.weather.relativeHumidityPct);
  const weatherAdjustedYieldPct = Math.max(
    65,
    physicalYieldPct * weatherAdj.factor
  );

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

  const effectiveYieldRatio = Math.max(
    0.65,
    Math.min(1, weatherAdjustedYieldPct / 100)
  );
  const rawKgPerPackage = 20 / effectiveYieldRatio;

  const estimatedPackagesFromCurrentRaw = Math.floor(stock.rawStockKg / rawKgPerPackage);
  const estimatedPackagesFromDryPile = Math.floor(stock.pileSecaKg / rawKgPerPackage);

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
    weatherAdjustedYieldPct,
    avgPackagesPerHour,
    bagLossPct,
    downtimePct,
    avgCostPerKgRaw,
    estimatedPackagesFromCurrentRaw,
    estimatedPackagesFromDryPile,
    estimatedPackagesFromCurrentBags,
    maxProduciblePackagesNow,
    maxProduciblePalletsNow,
    bottleneck,
  };
}

export function calculateFinancialKPIs(
  state: AppState,
  stock: StockSummary
): FinancialKPIs {
  const totalRawPurchaseCost = state.receptions.reduce(
    (s, r) => s + r.costTotal,
    0
  );
  const totalIncomingFreight = state.receptions.reduce(
    (s, r) => s + (r.freightCost || 0),
    0
  );
  const totalOutgoingFreight = state.dispatches.reduce(
    (s, d) => s + (d.freightCost || 0),
    0
  );
  const totalBagsCost = state.bagMovements.reduce(
    (s, m) => s + m.costTotal,
    0
  );
  const totalOperatingExpenses = state.expenses.reduce(
    (s, e) => s + e.amount,
    0
  );

  const totalCosts =
    totalRawPurchaseCost +
    totalIncomingFreight +
    totalOutgoingFreight +
    totalBagsCost +
    totalOperatingExpenses;

  const totalSalesRevenue = state.dispatches.reduce(
    (s, d) => s + d.totalAmount,
    0
  );

  const netOperatingMargin = totalSalesRevenue - totalCosts;

  const realCostPerPackage =
    stock.totalPackagesProduced > 0
      ? (totalRawPurchaseCost +
          totalIncomingFreight +
          totalBagsCost +
          totalOperatingExpenses) /
        stock.totalPackagesProduced
      : 0;

  const avgSalePricePerPackage =
    stock.packagesDispatched > 0
      ? totalSalesRevenue / stock.packagesDispatched
      : state.config.defaultSalePricePerPkg;

  return {
    totalRawPurchaseCost,
    totalIncomingFreight,
    totalOutgoingFreight,
    totalBagsCost,
    totalOperatingExpenses,
    totalCosts,
    totalSalesRevenue,
    netOperatingMargin,
    realCostPerPackage,
    avgSalePricePerPackage,
  };
}

export function calculateSupplierPerformance(
  state: AppState
): SupplierPerformance[] {
  return state.suppliers.map((sup) => {
    const recs = state.receptions.filter((r) => r.supplierId === sup.id);
    const totalM3 = recs.reduce((s, r) => s + r.volumeM3, 0);
    const totalKg = recs.reduce((s, r) => s + r.estimatedKg, 0);
    const totalCost = recs.reduce((s, r) => s + r.costTotal + (r.freightCost || 0), 0);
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

  if (state.weather.relativeHumidityPct >= 78) {
    alerts.push({
      id: 'high-ambient-hr',
      level: 'warning',
      title: `Humedad ambiente alta en ${state.weather.city} (${state.weather.relativeHumidityPct}%)`,
      detail: `El ajuste climático aplica ${getHumidityAdjustment(state.weather.relativeHumidityPct).shrinkagePenaltyPct}% de prevención sobre rendimiento. Priorizar Sector Seco y controlar termosellado.`,
    });
  }

  if (stock.pileOreoKg > 0) {
    alerts.push({
      id: 'oreo-pile',
      level: 'info',
      title: `${Math.round(stock.pileOreoKg)} kg de viruta en Sector Oreo`,
      detail:
        'Airear antes de pasar a Pila Seca para evitar hongos en colchón sanitario.',
    });
  }

  if (stock.bagsStock <= state.config.lowBagsThreshold) {
    alerts.push({
      id: 'low-bags',
      level: 'danger',
      title: `Stock crítico de bolsas (${stock.bagsStock} u.)`,
      detail: `Está por debajo del mínimo configurado (${state.config.lowBagsThreshold} u.). Reponer antes de quedar con la prensa parada.`,
    });
  }

  if (stock.pileSecaKg <= state.config.lowRawKgThreshold) {
    alerts.push({
      id: 'low-raw',
      level: 'warning',
      title: `Pila Seca lista para prensa baja (${Math.round(stock.pileSecaKg)} kg)`,
      detail: `Conviene coordinar descarga seca o liberar lotes del Sector Oreo.`,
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
      title: `${pendingAudits} registro(s) pendientes de revisión del dueño`,
      detail: 'Revisá y aprobá los ingresos, lotes o despachos para cerrar el control del turno.',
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
