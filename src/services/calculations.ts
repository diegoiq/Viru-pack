import {
  type AfipChecklistItem,
  type AfipPeriodSettings,
  type AppState,
  BANK_TAX_CATEGORIES,
  type ClientPayment,
  type DispatchRecord,
  type FiscalProfile,
  type FreightOwnerType,
  type FreightRecord,
  type HumidityLevel,
  type InvoiceRecord,
  type ReceptionPaymentMode,
  type ShavingReception,
  type TreasuryAccount,
  type TreasuryCategory,
} from '../types/domain';
import { getHumidityAdjustment } from './weather';
import { createDefaultFiscalProfile } from './storage';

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
  resalePackagesPurchased: number;
  resalePackagesDispatched: number;
  resalePackagesStock: number;
  resaleAvgUnitCost: number;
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
  avgCostPerKgDelivered: number;
  avgCostPerTonDelivered: number;
  packagesPerTonRaw: number;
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
  totalResalePurchaseCost: number;
  resaleEstimatedCogs: number;
  totalBankTaxesAndFees: number;
  totalCosts: number;
  totalSalesRevenue: number;
  netOperatingMargin: number;
  realCostPerPackage: number;
  avgSalePricePerPackage: number;
  totalTreasuryCashBalance: number;
  totalTreasuryBankBalance: number;
  totalAccountsReceivable: number;
  incomingFreightSharePct: number;
  totalLogisticsSharePct: number;
  freightByOwner: Record<FreightOwnerType, { count: number; amount: number }>;
  rawByMode: Record<
    ReceptionPaymentMode,
    {
      count: number;
      totalKg: number;
      sawmillCost: number;
      freightCost: number;
      deliveredCostPerTon: number;
    }
  >;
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

export interface ReceptionBalance {
  reception: ShavingReception;
  initialKg: number;
  initialTons: number;
  consumedKg: number;
  remainingKg: number;
  remainingTons: number;
  remainingPct: number;
  estimatedPackagesLeft: number;
  consumptionStatus: 'disponible' | 'en_consumo' | 'consumido';
}

export interface ReceptionOverview {
  balances: ReceptionBalance[];
  byCarga: {
    entries: ReceptionBalance[];
    count: number;
    loadsTotal: number;
    receivedKg: number;
    consumedKg: number;
    remainingKg: number;
    sawmillCost: number;
    linkedFreightCost: number;
  };
  byTonelada: {
    entries: ReceptionBalance[];
    count: number;
    receivedKg: number;
    receivedTons: number;
    consumedKg: number;
    remainingKg: number;
    remainingTons: number;
    sawmillCost: number;
    linkedFreightCost: number;
  };
  freights: {
    records: FreightRecord[];
    count: number;
    pendingCount: number;
    totalAmount: number;
    pendingAmount: number;
  };
  totals: {
    receivedKg: number;
    receivedTons: number;
    consumedKg: number;
    consumedTons: number;
    remainingKg: number;
    remainingTons: number;
    packagesProduced: number;
    avgRawKgPerPackage: number;
    estimatedPackagesRemaining: number;
    totalSawmillCost: number;
    totalFreightCost: number;
    totalDeliveredCost: number;
  };
}

export function getConfiguredPackageWeightRange(state: AppState): {
  minKg: number;
  maxKg: number;
  avgKg: number;
} {
  const minKg = state.config.minPackageWeightKg || 13;
  const maxKg = Math.max(minKg, state.config.maxPackageWeightKg || 15);
  const avgKg = Number(((minKg + maxKg) / 2).toFixed(2));
  return { minKg, maxKg, avgKg };
}

export function getReceptionKg(r: ShavingReception): number {
  return r.weighedKg && r.weighedKg > 0 ? r.weighedKg : r.estimatedKg;
}

function getStandaloneIncomingFreightTotal(state: AppState): number {
  const receptionIds = new Set(state.receptions.map((r) => r.id));
  return (state.freightRecords || [])
    .filter(
      (fr) =>
        fr.direction === 'ingreso' &&
        (!fr.receptionId || !receptionIds.has(fr.receptionId))
    )
    .reduce((sum, fr) => sum + (fr.amount || 0), 0);
}

export function calculateStockSummary(state: AppState): StockSummary {
  const rawReceivedKg = state.receptions.reduce(
    (sum, r) => sum + getReceptionKg(r),
    0
  );
  const rawConsumedKg = state.batches.reduce((sum, b) => sum + b.rawKgConsumed, 0);
  const rawStockKg = Math.max(0, rawReceivedKg - rawConsumedKg);
  const density = state.config.bulkDensityKgPerM3 || 140;
  const rawStockM3 = rawStockKg / density;

  // Stock único de viruta en galpón (sin separación seca/oreo)
  const pileSecaKg = rawStockKg;
  const pileOreoKg = 0;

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

  const { avgKg: configuredAvgPkgKg } = getConfiguredPackageWeightRange(state);
  const avgPkgWeight =
    state.batches.length > 0
      ? state.batches.reduce((s, b) => s + b.avgWeightKg, 0) / state.batches.length
      : configuredAvgPkgKg;

  const finishedGoodsKg = (packagesOnActivePallets + loosePackagesStock) * avgPkgWeight;

  const resalePurchases = state.resalePurchases || [];
  const resalePackagesPurchased = resalePurchases.reduce(
    (sum, r) => sum + (r.quantityPacks || 0),
    0
  );
  const resalePackagesDispatched = state.dispatches.reduce(
    (sum, d) => sum + (d.resalePackagesCount || 0),
    0
  );
  const resalePackagesStock = Math.max(
    0,
    resalePackagesPurchased - resalePackagesDispatched
  );
  const resaleTotalPurchasedCost = resalePurchases.reduce(
    (sum, r) => sum + (r.totalCost || 0) + (r.freightCost || 0),
    0
  );
  const resaleAvgUnitCost =
    resalePackagesPurchased > 0
      ? resaleTotalPurchasedCost / resalePackagesPurchased
      : 0;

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
    resalePackagesPurchased,
    resalePackagesDispatched,
    resalePackagesStock,
    resaleAvgUnitCost,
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
    totalRawConsumedKg > 0 ? (totalPressedKg / totalRawConsumedKg) * 100 : 0;
  const wastePct = totalRawConsumedKg > 0 ? Math.max(0, 100 - physicalYieldPct) : 0;

  const weatherAdj = getHumidityAdjustment(state.weather.relativeHumidityPct);
  const baseYieldForProjection = physicalYieldPct > 0 ? physicalYieldPct : 94;
  const weatherAdjustedYieldPct = Math.max(
    65,
    baseYieldForProjection * weatherAdj.factor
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
  const totalIncomingFreight =
    state.receptions.reduce((sum, r) => sum + (r.freightCost || 0), 0) +
    getStandaloneIncomingFreightTotal(state);
  const avgCostPerKgRaw =
    stock.rawReceivedKg > 0 ? totalRawCost / stock.rawReceivedKg : 0;
  const avgCostPerKgDelivered =
    stock.rawReceivedKg > 0
      ? (totalRawCost + totalIncomingFreight) / stock.rawReceivedKg
      : 0;
  const avgCostPerTonDelivered = avgCostPerKgDelivered * 1000;
  const packagesPerTonRaw =
    totalRawConsumedKg > 0 ? totalPackages / (totalRawConsumedKg / 1000) : 0;

  const { avgKg: configuredAvgPkgKg } = getConfiguredPackageWeightRange(state);
  const rawKgPerPackage =
    totalPackages > 0 && totalRawConsumedKg > 0
      ? totalRawConsumedKg / totalPackages
      : configuredAvgPkgKg;

  const estimatedPackagesFromCurrentRaw = Math.floor(stock.rawStockKg / rawKgPerPackage);
  const estimatedPackagesFromDryPile = estimatedPackagesFromCurrentRaw;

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
    avgCostPerKgDelivered,
    avgCostPerTonDelivered,
    packagesPerTonRaw,
    estimatedPackagesFromCurrentRaw,
    estimatedPackagesFromDryPile,
    estimatedPackagesFromCurrentBags,
    maxProduciblePackagesNow,
    maxProduciblePalletsNow,
    bottleneck,
  };
}

export interface TreasuryAccountBalance {
  account: TreasuryAccount;
  inflows: number;
  outflows: number;
  balance: number;
}

export interface TreasurySummary {
  accounts: TreasuryAccountBalance[];
  totalCash: number;
  totalBanks: number;
  totalLiquid: number;
  bankTaxesTotal: number;
  bankTaxesByCategory: Record<string, number>;
}

export function calculateTreasurySummary(state: AppState): TreasurySummary {
  const accountsList = state.treasuryAccounts || [];
  const movements = (state.treasuryMovements || []).filter(
    (m) => m.status === 'confirmado'
  );

  const accounts: TreasuryAccountBalance[] = accountsList.map((acc) => {
    const accMovs = movements.filter((m) => m.accountId === acc.id);
    const inflows = accMovs
      .filter((m) => m.direction === 'ingreso')
      .reduce((s, m) => s + (m.amount || 0), 0);
    const outflows = accMovs
      .filter((m) => m.direction === 'egreso')
      .reduce((s, m) => s + (m.amount || 0), 0);
    return {
      account: acc,
      inflows,
      outflows,
      balance: (acc.initialBalance || 0) + inflows - outflows,
    };
  });

  const totalCash = accounts
    .filter((a) => a.account.type === 'caja')
    .reduce((s, a) => s + a.balance, 0);
  const totalBanks = accounts
    .filter((a) => a.account.type === 'banco')
    .reduce((s, a) => s + a.balance, 0);

  const bankTaxesByCategory: Record<string, number> = {};
  for (const cat of BANK_TAX_CATEGORIES) {
    bankTaxesByCategory[cat] = 0;
  }
  let bankTaxesTotal = 0;
  for (const m of movements) {
    if (
      m.direction === 'egreso' &&
      BANK_TAX_CATEGORIES.includes(m.category as TreasuryCategory)
    ) {
      bankTaxesTotal += m.amount || 0;
      bankTaxesByCategory[m.category] =
        (bankTaxesByCategory[m.category] || 0) + (m.amount || 0);
    }
  }

  return {
    accounts,
    totalCash,
    totalBanks,
    totalLiquid: totalCash + totalBanks,
    bankTaxesTotal,
    bankTaxesByCategory,
  };
}

export interface DispatchPaymentSummary {
  paidAmount: number;
  pendingAmount: number;
  status: 'pendiente' | 'parcial' | 'cobrado';
  payments: ClientPayment[];
}

export function getDispatchPaymentSummary(
  dispatch: DispatchRecord,
  clientPayments: ClientPayment[]
): DispatchPaymentSummary {
  const validPayments = (clientPayments || []).filter(
    (p) => p.dispatchId === dispatch.id && p.status === 'confirmado'
  );
  const paidAmount = validPayments.reduce((s, p) => s + (p.amount || 0), 0);
  const total = Math.max(0, dispatch.totalAmount || 0);
  const pendingAmount = Math.max(0, total - paidAmount);

  let status: DispatchPaymentSummary['status'] = 'pendiente';
  if (total > 0 && pendingAmount <= 0) {
    status = 'cobrado';
  } else if (paidAmount > 0) {
    status = 'parcial';
  }

  return { paidAmount, pendingAmount, status, payments: validPayments };
}

export interface ClientReceivableRow {
  clientName: string;
  dispatchesCount: number;
  paymentsCount: number;
  billed: number;
  collected: number;
  pending: number; // > 0 debe el cliente, < 0 saldo a favor (anticipo)
}

export function calculateReceivablesSummary(state: AppState): {
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  totalAdvancesInFavor: number;
  byClient: ClientReceivableRow[];
} {
  const byClientMap = new Map<string, ClientReceivableRow>();
  let totalBilled = 0;
  let totalCollected = 0;

  const getOrInit = (rawName: string): ClientReceivableRow => {
    const clean = rawName.trim() || 'Cliente';
    const key = clean.toLowerCase();
    const existing = byClientMap.get(key);
    if (existing) return existing;
    const created: ClientReceivableRow = {
      clientName: clean,
      dispatchesCount: 0,
      paymentsCount: 0,
      billed: 0,
      collected: 0,
      pending: 0,
    };
    byClientMap.set(key, created);
    return created;
  };

  for (const d of state.dispatches) {
    const billed = Math.max(0, d.totalAmount || 0);
    totalBilled += billed;
    const row = getOrInit(d.clientName);
    row.dispatchesCount += 1;
    row.billed += billed;
  }

  for (const p of state.clientPayments || []) {
    if (p.status !== 'confirmado') continue;
    const amt = Math.max(0, p.amount || 0);
    totalCollected += amt;
    const row = getOrInit(p.clientName);
    row.paymentsCount += 1;
    row.collected += amt;
  }

  let totalPending = 0;
  let totalAdvancesInFavor = 0;
  const byClient = Array.from(byClientMap.values()).map((row) => {
    const pending = row.billed - row.collected;
    if (pending > 0) totalPending += pending;
    else if (pending < 0) totalAdvancesInFavor += Math.abs(pending);
    return { ...row, pending };
  });

  byClient.sort((a, b) => b.pending - a.pending);

  return {
    totalBilled,
    totalCollected,
    totalPending,
    totalAdvancesInFavor,
    byClient,
  };
}

export interface ClientStatementEntry {
  id: string;
  timestamp: string;
  date: string;
  kind: 'venta' | 'pago' | 'anticipo';
  description: string;
  reference?: string;
  debit: number; // Cargo (+)
  credit: number; // Abono (-)
  runningBalance: number;
}

export function getClientStatement(
  state: AppState,
  clientName: string
): {
  entries: ClientStatementEntry[];
  billed: number;
  collected: number;
  balance: number;
} {
  const targetKey = clientName.trim().toLowerCase();
  const rawItems: Array<{
    id: string;
    timestamp: string;
    date: string;
    kind: ClientStatementEntry['kind'];
    description: string;
    reference?: string;
    debit: number;
    credit: number;
  }> = [];

  for (const d of state.dispatches) {
    if (d.clientName.trim().toLowerCase() !== targetKey) continue;
    if ((d.totalAmount || 0) <= 0) continue;
    rawItems.push({
      id: d.id,
      timestamp: d.timestamp,
      date: d.timestamp.slice(0, 10),
      kind: 'venta',
      description: `Envío ${d.totalPackages} paq. (~${d.totalKg} kg)`,
      reference: d.remitoNumber ? `Remito ${d.remitoNumber}` : undefined,
      debit: d.totalAmount || 0,
      credit: 0,
    });
  }

  for (const p of state.clientPayments || []) {
    if (p.status !== 'confirmado') continue;
    if (p.clientName.trim().toLowerCase() !== targetKey) continue;
    const isAdv = Boolean(p.isAdvance || !p.dispatchId);
    const accName =
      state.treasuryAccounts.find((a) => a.id === p.accountId)?.name || 'Cuenta';
    rawItems.push({
      id: p.id,
      timestamp: p.timestamp,
      date: p.date,
      kind: isAdv ? 'anticipo' : 'pago',
      description: isAdv
        ? `Anticipo / Pago a cuenta (${accName})`
        : `Cobro aplicado (${accName})`,
      reference: p.referenceNumber,
      debit: 0,
      credit: p.amount || 0,
    });
  }

  rawItems.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  let running = 0;
  let billed = 0;
  let collected = 0;
  const entries: ClientStatementEntry[] = rawItems.map((it) => {
    billed += it.debit;
    collected += it.credit;
    running += it.debit - it.credit;
    return { ...it, runningBalance: running };
  });

  return { entries, billed, collected, balance: running };
}

export interface ResaleSupplierPayableRow {
  supplierName: string;
  totalPurchasesCount: number;
  pendingCount: number;
  pendingIds: string[];
  totalAmountPending: number;
  totalAmountPurchased: number;
}

export function calculateResalePayablesBySupplier(
  state: AppState
): ResaleSupplierPayableRow[] {
  const map = new Map<string, ResaleSupplierPayableRow>();
  for (const rp of state.resalePurchases || []) {
    const clean = rp.supplierName.trim() || 'Proveedor';
    const key = clean.toLowerCase();
    const row = map.get(key) || {
      supplierName: clean,
      totalPurchasesCount: 0,
      pendingCount: 0,
      pendingIds: [],
      totalAmountPending: 0,
      totalAmountPurchased: 0,
    };
    const total = (rp.totalCost || 0) + (rp.freightCost || 0);
    row.totalPurchasesCount += 1;
    row.totalAmountPurchased += total;
    if (rp.paymentStatus !== 'pagado' && total > 0) {
      row.pendingCount += 1;
      row.pendingIds.push(rp.id);
      row.totalAmountPending += total;
    }
    map.set(key, row);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.totalAmountPending - a.totalAmountPending
  );
}

export function calculateFinancialKPIs(
  state: AppState,
  stock: StockSummary
): FinancialKPIs {
  const totalRawPurchaseCost = state.receptions.reduce(
    (s, r) => s + r.costTotal,
    0
  );
  const totalIncomingFreight =
    state.receptions.reduce((s, r) => s + (r.freightCost || 0), 0) +
    getStandaloneIncomingFreightTotal(state);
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
  const totalResalePurchaseCost = (state.resalePurchases || []).reduce(
    (s, r) => s + (r.totalCost || 0) + (r.freightCost || 0),
    0
  );
  const resaleEstimatedCogs = state.dispatches.reduce(
    (s, d) =>
      s +
      (d.resalePackagesCount || 0) *
        (d.resaleUnitCostSnapshot ?? stock.resaleAvgUnitCost),
    0
  );

  const treasurySummary = calculateTreasurySummary(state);
  const receivablesSummary = calculateReceivablesSummary(state);
  const totalBankTaxesAndFees = treasurySummary.bankTaxesTotal;

  const totalCosts =
    totalRawPurchaseCost +
    totalIncomingFreight +
    totalOutgoingFreight +
    totalBagsCost +
    totalOperatingExpenses +
    totalResalePurchaseCost +
    totalBankTaxesAndFees;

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
      : 0;

  const totalDeliveredRaw = totalRawPurchaseCost + totalIncomingFreight;
  const incomingFreightSharePct =
    totalDeliveredRaw > 0 ? (totalIncomingFreight / totalDeliveredRaw) * 100 : 0;
  const totalLogisticsSharePct =
    totalCosts > 0
      ? ((totalIncomingFreight + totalOutgoingFreight) / totalCosts) * 100
      : 0;

  const freightByOwner: FinancialKPIs['freightByOwner'] = {
    tercero: { count: 0, amount: 0 },
    proveedor: { count: 0, amount: 0 },
    propio: { count: 0, amount: 0 },
  };
  for (const fr of state.freightRecords || []) {
    const bucket = freightByOwner[fr.ownerType] || freightByOwner.tercero;
    bucket.count += 1;
    bucket.amount += fr.amount || 0;
  }

  const rawByMode: FinancialKPIs['rawByMode'] = {
    por_carga: {
      count: 0,
      totalKg: 0,
      sawmillCost: 0,
      freightCost: 0,
      deliveredCostPerTon: 0,
    },
    por_tonelada: {
      count: 0,
      totalKg: 0,
      sawmillCost: 0,
      freightCost: 0,
      deliveredCostPerTon: 0,
    },
  };
  for (const r of state.receptions) {
    const mode: ReceptionPaymentMode = r.paymentMode || 'por_carga';
    const kg = r.weighedKg && r.weighedKg > 0 ? r.weighedKg : r.estimatedKg;
    rawByMode[mode].count += 1;
    rawByMode[mode].totalKg += kg;
    rawByMode[mode].sawmillCost += r.costTotal;
    rawByMode[mode].freightCost += r.freightCost || 0;
  }
  (['por_carga', 'por_tonelada'] as ReceptionPaymentMode[]).forEach((m) => {
    const row = rawByMode[m];
    row.deliveredCostPerTon =
      row.totalKg > 0
        ? ((row.sawmillCost + row.freightCost) / row.totalKg) * 1000
        : 0;
  });

  return {
    totalRawPurchaseCost,
    totalIncomingFreight,
    totalOutgoingFreight,
    totalBagsCost,
    totalOperatingExpenses,
    totalResalePurchaseCost,
    resaleEstimatedCogs,
    totalBankTaxesAndFees,
    totalCosts,
    totalSalesRevenue,
    netOperatingMargin,
    realCostPerPackage,
    avgSalePricePerPackage,
    totalTreasuryCashBalance: treasurySummary.totalCash,
    totalTreasuryBankBalance: treasurySummary.totalBanks,
    totalAccountsReceivable: receivablesSummary.totalPending,
    incomingFreightSharePct,
    totalLogisticsSharePct,
    freightByOwner,
    rawByMode,
  };
}

export function calculateSupplierPerformance(
  state: AppState
): SupplierPerformance[] {
  return state.suppliers.map((sup) => {
    const recs = state.receptions.filter((r) => r.supplierId === sup.id);
    const totalM3 = recs.reduce((s, r) => s + r.volumeM3, 0);
    const totalKg = recs.reduce((s, r) => s + getReceptionKg(r), 0);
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
  const hasAnyOperations =
    state.receptions.length > 0 ||
    state.bagMovements.length > 0 ||
    state.batches.length > 0;

  if (hasAnyOperations && stock.bagsStock <= state.config.lowBagsThreshold) {
    alerts.push({
      id: 'low-bags',
      level: 'danger',
      title: `Stock crítico de bolsas (${stock.bagsStock} u.)`,
      detail: `Está por debajo del mínimo configurado (${state.config.lowBagsThreshold} u.). Reponer antes de quedar con la prensa parada.`,
    });
  }

  if (hasAnyOperations && stock.rawStockKg <= state.config.lowRawKgThreshold) {
    alerts.push({
      id: 'low-raw',
      level: 'warning',
      title: `Stock de viruta en galpón bajo (${Math.round(stock.rawStockKg)} kg)`,
      detail: 'Conviene coordinar un nuevo ingreso de viruta para mantener el ritmo de prensado.',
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

  const recentMachineIssues = state.batches.filter(
    (b) => b.machineIssue && b.auditStatus === 'pendiente'
  );
  if (recentMachineIssues.length > 0) {
    const latest = recentMachineIssues[0];
    alerts.push({
      id: 'operator-machine-issue',
      level: 'danger',
      title: `Novedad en máquina reportada por ${latest.operatorName}`,
      detail:
        latest.machineIssueDetail ||
        latest.notes ||
        'El operario indicó un inconveniente en la prensa durante la carga de paquetes.',
    });
  }

  return alerts;
}

/**
 * Calcula el costo a pagar al aserradero según la modalidad de recepción:
 * - por_carga: monto fijo por la carga completa
 * - por_tonelada: (estimatedKg / 1000) * pricePerTon
 */
export function computeReceptionSawmillCost(
  estimatedKg: number,
  paymentMode: ReceptionPaymentMode,
  pricePerTon: number,
  flatLoadCost: number
): number {
  if (paymentMode === 'por_tonelada') {
    const tons = Math.max(0, estimatedKg) / 1000;
    return Math.round(tons * Math.max(0, pricePerTon));
  }
  return Math.max(0, Math.round(flatLoadCost));
}

/**
 * Calcula el descuento FIFO por cada ingreso a medida que se van generando paquetes,
 * separando los listados y totalizadores en: 1) Por Carga, 2) Por Tonelada, 3) Fletes.
 */
export function calculateReceptionOverview(state: AppState): ReceptionOverview {
  const totalPackagesProduced = state.batches.reduce(
    (sum, b) => sum + b.packagesProduced,
    0
  );
  const totalRawConsumed = state.batches.reduce(
    (sum, b) => sum + b.rawKgConsumed,
    0
  );
  const { avgKg: configuredAvgPkgKg } = getConfiguredPackageWeightRange(state);
  const avgRawKgPerPackage =
    totalPackagesProduced > 0 && totalRawConsumed > 0
      ? totalRawConsumed / totalPackagesProduced
      : configuredAvgPkgKg;

  // Orden FIFO cronológico: se descuentan primero los ingresos más antiguos
  const chronologicalAsc = [...state.receptions].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  let remainingToDeduct = totalRawConsumed;
  const consumedById = new Map<string, number>();

  for (const r of chronologicalAsc) {
    const initKg = getReceptionKg(r);
    const used = Math.min(initKg, Math.max(0, remainingToDeduct));
    consumedById.set(r.id, used);
    remainingToDeduct -= used;
  }

  // Mantener orden de visualización más reciente primero
  const sortedDesc = [...state.receptions].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const balances: ReceptionBalance[] = sortedDesc.map((r) => {
    const initialKg = getReceptionKg(r);
    const consumedKg = consumedById.get(r.id) || 0;
    const remainingKg = Math.max(0, initialKg - consumedKg);
    const remainingPct = initialKg > 0 ? (remainingKg / initialKg) * 100 : 0;
    let consumptionStatus: ReceptionBalance['consumptionStatus'] = 'disponible';
    if (initialKg > 0 && remainingKg <= 0) {
      consumptionStatus = 'consumido';
    } else if (consumedKg > 0) {
      consumptionStatus = 'en_consumo';
    }
    return {
      reception: r,
      initialKg,
      initialTons: initialKg / 1000,
      consumedKg,
      remainingKg,
      remainingTons: remainingKg / 1000,
      remainingPct,
      estimatedPackagesLeft: Math.floor(remainingKg / avgRawKgPerPackage),
      consumptionStatus,
    };
  });

  const cargaEntries = balances.filter(
    (b) => (b.reception.paymentMode || 'por_carga') === 'por_carga'
  );
  const tonEntries = balances.filter(
    (b) => b.reception.paymentMode === 'por_tonelada'
  );

  // Fletes de ingreso: incluye FreightRecord de ingreso + fallback si un ingreso tenía freightCost sin FreightRecord
  const existingIncomingFreights = (state.freightRecords || []).filter(
    (fr) => fr.direction === 'ingreso'
  );
  const coveredReceptionIds = new Set(
    existingIncomingFreights
      .map((fr) => fr.receptionId)
      .filter((id): id is string => Boolean(id))
  );
  const fallbackFreights: FreightRecord[] = sortedDesc
    .filter((r) => (r.freightCost || 0) > 0 && !coveredReceptionIds.has(r.id))
    .map((r) => ({
      id: 'fr-sync-' + r.id,
      timestamp: r.timestamp,
      direction: 'ingreso',
      ownerType: r.freightOwnerType || 'tercero',
      carrierId: r.freightCarrierId,
      carrierName: r.freightCarrierName || 'Flete de recepción',
      driverName: r.freightDriverName,
      vehiclePlate: r.freightPlate,
      receptionId: r.id,
      pricingMode: 'por_viaje',
      amount: r.freightCost || 0,
      remitoNumber: r.remitoNumber,
      paymentStatus: r.freightPaymentStatus || 'pendiente',
      paidAt: r.freightPaidAt,
    }));

  const allIncomingFreights = [...existingIncomingFreights, ...fallbackFreights].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const byCarga = {
    entries: cargaEntries,
    count: cargaEntries.length,
    loadsTotal: cargaEntries.reduce(
      (s, b) => s + (b.reception.loadsCount || 1),
      0
    ),
    receivedKg: cargaEntries.reduce((s, b) => s + b.initialKg, 0),
    consumedKg: cargaEntries.reduce((s, b) => s + b.consumedKg, 0),
    remainingKg: cargaEntries.reduce((s, b) => s + b.remainingKg, 0),
    sawmillCost: cargaEntries.reduce((s, b) => s + b.reception.costTotal, 0),
    linkedFreightCost: cargaEntries.reduce(
      (s, b) => s + (b.reception.freightCost || 0),
      0
    ),
  };

  const tonReceivedKg = tonEntries.reduce((s, b) => s + b.initialKg, 0);
  const tonRemainingKg = tonEntries.reduce((s, b) => s + b.remainingKg, 0);
  const byTonelada = {
    entries: tonEntries,
    count: tonEntries.length,
    receivedKg: tonReceivedKg,
    receivedTons: tonReceivedKg / 1000,
    consumedKg: tonEntries.reduce((s, b) => s + b.consumedKg, 0),
    remainingKg: tonRemainingKg,
    remainingTons: tonRemainingKg / 1000,
    sawmillCost: tonEntries.reduce((s, b) => s + b.reception.costTotal, 0),
    linkedFreightCost: tonEntries.reduce(
      (s, b) => s + (b.reception.freightCost || 0),
      0
    ),
  };

  const pendingFreights = allIncomingFreights.filter(
    (fr) => fr.paymentStatus !== 'pagado' && fr.amount > 0
  );
  const freights = {
    records: allIncomingFreights,
    count: allIncomingFreights.length,
    pendingCount: pendingFreights.length,
    totalAmount: allIncomingFreights.reduce((s, fr) => s + (fr.amount || 0), 0),
    pendingAmount: pendingFreights.reduce((s, fr) => s + (fr.amount || 0), 0),
  };

  const receivedKg = balances.reduce((s, b) => s + b.initialKg, 0);
  const remainingKg = Math.max(0, receivedKg - totalRawConsumed);
  const totalSawmillCost = byCarga.sawmillCost + byTonelada.sawmillCost;
  const totalFreightCost = freights.totalAmount;

  return {
    balances,
    byCarga,
    byTonelada,
    freights,
    totals: {
      receivedKg,
      receivedTons: receivedKg / 1000,
      consumedKg: totalRawConsumed,
      consumedTons: totalRawConsumed / 1000,
      remainingKg,
      remainingTons: remainingKg / 1000,
      packagesProduced: totalPackagesProduced,
      avgRawKgPerPackage,
      estimatedPackagesRemaining: Math.floor(remainingKg / avgRawKgPerPackage),
      totalSawmillCost,
      totalFreightCost,
      totalDeliveredCost: totalSawmillCost + totalFreightCost,
    },
  };
}

export function getDefaultAfipChecklist(): AfipChecklistItem[] {
  return [
    {
      id: 'chk-facturas-ventas',
      title: 'Emitir y cargar facturas fiscales de envíos del mes',
      dueDayHint: 'Día 1–30',
      completed: false,
    },
    {
      id: 'chk-facturas-compras',
      title: 'Subir facturas de compra (viruta, reventa, bolsas, fletes, luz) con QR/CAE',
      dueDayHint: 'Día 1–30',
      completed: false,
    },
    {
      id: 'chk-retenciones-banco',
      title: 'Conciliar débitos de IIBB, SIRCREB e Impuesto al Cheque del banco',
      dueDayHint: 'Día 5–10',
      completed: false,
    },
    {
      id: 'chk-f931',
      title: 'Controlar cargas sociales F.931 / SICOSS (si hay personal en relación de dependencia)',
      dueDayHint: 'Día 7–11',
      completed: false,
    },
    {
      id: 'chk-libros-estudio',
      title: 'Exportar Libro IVA Ventas y Compras CSV y enviar resumen al Estudio Contable',
      dueDayHint: 'Día 10–15',
      completed: false,
    },
    {
      id: 'chk-presentacion-arca',
      title: 'Confirmar presentación de DDJJ en Portal IVA (ARCA) y ATM Misiones',
      dueDayHint: 'Día 18–22',
      completed: false,
    },
  ];
}

export function getPreviousPeriod(period: string): string {
  const [yStr, mStr] = period.split('-');
  let y = Number(yStr) || new Date().getFullYear();
  let m = Number(mStr) || 1;
  m -= 1;
  if (m <= 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function resolveInvoiceFiscalBreakdown(
  inv: InvoiceRecord,
  profile: FiscalProfile
): { net: number; vat: number; exempt: number; perceptions: number; total: number; estimated: boolean } {
  const sign = inv.invoiceKind === 'Nota de Crédito' ? -1 : 1;
  const total = (inv.totalAmount || 0) * sign;
  const exempt = (inv.exemptAmount || 0) * sign;
  const perceptions = (inv.perceptionsAmount || 0) * sign;

  if (inv.netAmount !== undefined && inv.vatAmount !== undefined) {
    return {
      net: inv.netAmount * sign,
      vat: inv.vatAmount * sign,
      exempt,
      perceptions,
      total,
      estimated: false,
    };
  }

  const baseForVat = Math.max(0, (inv.totalAmount || 0) - (inv.exemptAmount || 0) - (inv.perceptionsAmount || 0));
  const shouldDiscriminateVat =
    profile.taxCondition === 'responsable_inscripto' &&
    inv.invoiceKind !== 'Factura C' &&
    inv.invoiceKind !== 'Remito / Comprobante Interno' &&
    profile.defaultVatRate > 0;

  if (shouldDiscriminateVat) {
    const netAbs = baseForVat / (1 + profile.defaultVatRate / 100);
    const vatAbs = baseForVat - netAbs;
    return {
      net: Number((netAbs * sign).toFixed(2)),
      vat: Number((vatAbs * sign).toFixed(2)),
      exempt,
      perceptions,
      total,
      estimated: true,
    };
  }

  return {
    net: Number((baseForVat * sign).toFixed(2)),
    vat: 0,
    exempt,
    perceptions,
    total,
    estimated: true,
  };
}

export interface MonthlyTaxSummary {
  period: string;
  profile: FiscalProfile;
  periodSettings: AfipPeriodSettings;
  salesInvoices: InvoiceRecord[];
  purchaseInvoices: InvoiceRecord[];
  salesNet: number;
  salesVat: number;
  salesExempt: number;
  salesTotal: number;
  purchasesNet: number;
  purchasesVat: number;
  purchasesExempt: number;
  purchasesPerceptions: number;
  purchasesTotal: number;
  manualIvaDebit: number;
  manualIvaCredit: number;
  manualIibbCargo: number;
  manualIibbFavor: number;
  ivaDebitTotal: number;
  ivaCreditTotal: number;
  ivaNetPosition: number;
  bankIibbDebits: number;
  bankRetentions: number;
  bankChequeTax: number;
  chequeTaxComputableCredit: number;
  iibbGrossEstimated: number;
  iibbPaymentsAndCredits: number;
  iibbNetEstimated: number;
  rolling12MonthsFiscalSales: number;
  monotributoUsagePct: number;
  pendingDispatchesAll: DispatchRecord[];
  pendingDispatchesInPeriod: DispatchRecord[];
  periodOperatingOutflowsTotal: number;
  unbilledOperatingGap: number;
  potentialRecoverableVat: number;
  prevPeriodCarryOverIva: number;
  prevPeriodCarryOverIibb: number;
}

function computeRawIvaAndIibbForPeriod(
  state: AppState,
  period: string,
  profile: FiscalProfile
): { ivaNet: number; iibbNet: number } {
  const invoices = (state.invoices || []).filter(
    (inv) =>
      inv.status === 'vigente' &&
      inv.fiscalCategory === 'fiscal_afip' &&
      (inv.imputationPeriod || inv.date.slice(0, 7)) === period
  );
  let salesNet = 0;
  let salesVat = 0;
  let purchasesVat = 0;
  let purchasesPerceptions = 0;
  for (const inv of invoices) {
    const split = resolveInvoiceFiscalBreakdown(inv, profile);
    if (inv.direction === 'venta') {
      salesNet += split.net;
      salesVat += split.vat;
    } else {
      purchasesVat += split.vat;
      purchasesPerceptions += split.perceptions;
    }
  }
  const settings = (state.afipPeriods || []).find((p) => p.period === period);
  const manualIvaDebit = (settings?.adjustments || [])
    .filter((a) => a.kind === 'iva_debito')
    .reduce((s, a) => s + a.amount, 0);
  const manualIvaCredit = (settings?.adjustments || [])
    .filter((a) => a.kind === 'iva_credito')
    .reduce((s, a) => s + a.amount, 0);
  const manualIibbCargo = (settings?.adjustments || [])
    .filter((a) => a.kind === 'iibb_cargo')
    .reduce((s, a) => s + a.amount, 0);
  const manualIibbFavor = (settings?.adjustments || [])
    .filter((a) => a.kind === 'iibb_favor')
    .reduce((s, a) => s + a.amount, 0);

  const movs = (state.treasuryMovements || []).filter(
    (m) => m.status === 'confirmado' && m.date.slice(0, 7) === period
  );
  const bankIibb = movs
    .filter((m) => m.direction === 'egreso' && m.category === 'iibb')
    .reduce((s, m) => s + m.amount, 0);
  const bankRet = movs
    .filter(
      (m) => m.direction === 'egreso' && m.category === 'retencion_percepcion'
    )
    .reduce((s, m) => s + m.amount, 0);

  const ivaCredit =
    purchasesVat +
    purchasesPerceptions +
    (settings?.prevIvaTechnicalCredit || 0) +
    (settings?.prevIvaFreeBalance || 0) +
    manualIvaCredit;
  const ivaNet = salesVat + manualIvaDebit - ivaCredit;
  const iibbNet =
    Math.max(0, salesNet) * (profile.iibbRatePct / 100) +
    manualIibbCargo -
    (bankIibb + bankRet + (settings?.prevIibbBalance || 0) + manualIibbFavor);
  return { ivaNet, iibbNet };
}

export function calculateMonthlyTaxSummary(
  state: AppState,
  period: string
): MonthlyTaxSummary {
  const profile: FiscalProfile = {
    ...createDefaultFiscalProfile(),
    ...(state.config.fiscalProfile || {}),
  };

  const existingSettings = (state.afipPeriods || []).find(
    (p) => p.period === period
  );
  const periodSettings: AfipPeriodSettings = existingSettings || {
    id: `afip-${period}`,
    period,
    prevIvaTechnicalCredit: 0,
    prevIvaFreeBalance: 0,
    prevIibbBalance: 0,
    adjustments: [],
    checklist: getDefaultAfipChecklist(),
    updatedAt: '',
  };

  const periodInvoices = (state.invoices || []).filter(
    (inv) =>
      inv.status === 'vigente' &&
      inv.fiscalCategory === 'fiscal_afip' &&
      (inv.imputationPeriod || inv.date.slice(0, 7)) === period
  );
  const salesInvoices = periodInvoices.filter((i) => i.direction === 'venta');
  const purchaseInvoices = periodInvoices.filter((i) => i.direction === 'compra');

  let salesNet = 0;
  let salesVat = 0;
  let salesExempt = 0;
  let salesTotal = 0;
  for (const inv of salesInvoices) {
    const b = resolveInvoiceFiscalBreakdown(inv, profile);
    salesNet += b.net;
    salesVat += b.vat;
    salesExempt += b.exempt;
    salesTotal += b.total;
  }

  let purchasesNet = 0;
  let purchasesVat = 0;
  let purchasesExempt = 0;
  let purchasesPerceptions = 0;
  let purchasesTotal = 0;
  for (const inv of purchaseInvoices) {
    const b = resolveInvoiceFiscalBreakdown(inv, profile);
    purchasesNet += b.net;
    purchasesVat += b.vat;
    purchasesExempt += b.exempt;
    purchasesPerceptions += b.perceptions;
    purchasesTotal += b.total;
  }

  const manualIvaDebit = periodSettings.adjustments
    .filter((a) => a.kind === 'iva_debito')
    .reduce((s, a) => s + a.amount, 0);
  const manualIvaCredit = periodSettings.adjustments
    .filter((a) => a.kind === 'iva_credito')
    .reduce((s, a) => s + a.amount, 0);
  const manualIibbCargo = periodSettings.adjustments
    .filter((a) => a.kind === 'iibb_cargo')
    .reduce((s, a) => s + a.amount, 0);
  const manualIibbFavor = periodSettings.adjustments
    .filter((a) => a.kind === 'iibb_favor')
    .reduce((s, a) => s + a.amount, 0);

  const periodMovs = (state.treasuryMovements || []).filter(
    (m) => m.status === 'confirmado' && m.date.slice(0, 7) === period
  );
  const bankIibbDebits = periodMovs
    .filter((m) => m.direction === 'egreso' && m.category === 'iibb')
    .reduce((s, m) => s + m.amount, 0);
  const bankRetentions = periodMovs
    .filter(
      (m) => m.direction === 'egreso' && m.category === 'retencion_percepcion'
    )
    .reduce((s, m) => s + m.amount, 0);
  const bankChequeTax = periodMovs
    .filter((m) => m.direction === 'egreso' && m.category === 'impuesto_cheque')
    .reduce((s, m) => s + m.amount, 0);

  const chequeTaxComputableCredit =
    bankChequeTax * (Math.max(0, Math.min(100, profile.chequeTaxCreditPct)) / 100);

  const ivaDebitTotal = salesVat + manualIvaDebit;
  const ivaCreditTotal =
    purchasesVat +
    purchasesPerceptions +
    periodSettings.prevIvaTechnicalCredit +
    periodSettings.prevIvaFreeBalance +
    manualIvaCredit;
  const ivaNetPosition = ivaDebitTotal - ivaCreditTotal;

  const iibbGrossEstimated =
    Math.max(0, salesNet) * (Math.max(0, profile.iibbRatePct) / 100) +
    manualIibbCargo;
  const iibbPaymentsAndCredits =
    bankIibbDebits +
    bankRetentions +
    periodSettings.prevIibbBalance +
    manualIibbFavor;
  const iibbNetEstimated = iibbGrossEstimated - iibbPaymentsAndCredits;

  // Facturación fiscal móvil últimos 12 meses hasta `period`
  const [pYear, pMonth] = period.split('-').map((n) => Number(n) || 0);
  const endMonthIdx = pYear * 12 + pMonth;
  const startMonthIdx = endMonthIdx - 11;
  const rolling12MonthsFiscalSales = (state.invoices || [])
    .filter((inv) => {
      if (
        inv.status !== 'vigente' ||
        inv.fiscalCategory !== 'fiscal_afip' ||
        inv.direction !== 'venta'
      ) {
        return false;
      }
      const per = inv.imputationPeriod || inv.date.slice(0, 7);
      const [iy, im] = per.split('-').map((n) => Number(n) || 0);
      const idx = iy * 12 + im;
      return idx >= startMonthIdx && idx <= endMonthIdx;
    })
    .reduce(
      (s, inv) =>
        s + (inv.invoiceKind === 'Nota de Crédito' ? -1 : 1) * (inv.totalAmount || 0),
      0
    );
  const monotributoUsagePct =
    profile.monotributoAnnualLimit > 0
      ? (rolling12MonthsFiscalSales / profile.monotributoAnnualLimit) * 100
      : 0;

  const invoicedDispatchIds = new Set(
    (state.invoices || [])
      .filter((i) => i.status === 'vigente' && i.linkedDispatchId)
      .map((i) => i.linkedDispatchId as string)
  );
  const pendingDispatchesAll = state.dispatches.filter(
    (d) => (d.totalAmount || 0) > 0 && !invoicedDispatchIds.has(d.id)
  );
  const pendingDispatchesInPeriod = pendingDispatchesAll.filter(
    (d) => d.timestamp.slice(0, 7) === period
  );

  // Compras y gastos del período para detectar crédito fiscal no recuperado
  const periodReceptionsCost = state.receptions
    .filter((r) => r.timestamp.slice(0, 7) === period)
    .reduce((s, r) => s + (r.costTotal || 0) + (r.freightCost || 0), 0);
  const periodResaleCost = (state.resalePurchases || [])
    .filter((r) => r.date.slice(0, 7) === period)
    .reduce((s, r) => s + (r.totalCost || 0) + (r.freightCost || 0), 0);
  const periodBagsCost = state.bagMovements
    .filter((m) => m.timestamp.slice(0, 7) === period)
    .reduce((s, m) => s + (m.costTotal || 0), 0);
  const periodExpensesCost = state.expenses
    .filter((e) => e.timestamp.slice(0, 7) === period)
    .reduce((s, e) => s + (e.amount || 0), 0);

  const periodOperatingOutflowsTotal =
    periodReceptionsCost + periodResaleCost + periodBagsCost + periodExpensesCost;
  const unbilledOperatingGap = Math.max(
    0,
    periodOperatingOutflowsTotal - purchasesTotal
  );
  const vatRate = profile.defaultVatRate > 0 ? profile.defaultVatRate : 21;
  const potentialRecoverableVat =
    profile.taxCondition === 'responsable_inscripto'
      ? Math.round(unbilledOperatingGap * (vatRate / (100 + vatRate)))
      : 0;

  const prevPer = getPreviousPeriod(period);
  const prevRaw = computeRawIvaAndIibbForPeriod(state, prevPer, profile);
  const prevPeriodCarryOverIva =
    prevRaw.ivaNet < 0 ? Math.round(Math.abs(prevRaw.ivaNet)) : 0;
  const prevPeriodCarryOverIibb =
    prevRaw.iibbNet < 0 ? Math.round(Math.abs(prevRaw.iibbNet)) : 0;

  return {
    period,
    profile,
    periodSettings,
    salesInvoices,
    purchaseInvoices,
    salesNet,
    salesVat,
    salesExempt,
    salesTotal,
    purchasesNet,
    purchasesVat,
    purchasesExempt,
    purchasesPerceptions,
    purchasesTotal,
    manualIvaDebit,
    manualIvaCredit,
    manualIibbCargo,
    manualIibbFavor,
    ivaDebitTotal,
    ivaCreditTotal,
    ivaNetPosition,
    bankIibbDebits,
    bankRetentions,
    bankChequeTax,
    chequeTaxComputableCredit,
    iibbGrossEstimated,
    iibbPaymentsAndCredits,
    iibbNetEstimated,
    rolling12MonthsFiscalSales,
    monotributoUsagePct,
    pendingDispatchesAll,
    pendingDispatchesInPeriod,
    periodOperatingOutflowsTotal,
    unbilledOperatingGap,
    potentialRecoverableVat,
    prevPeriodCarryOverIva,
    prevPeriodCarryOverIibb,
  };
}

export interface TaxOptimizationSuggestion {
  id: string;
  priority: 'alta' | 'media' | 'info';
  title: string;
  description: string;
  estimatedBenefitAmount: number;
  actionLabel?: string;
  actionKind?:
    | 'apply_mipyme_cheque'
    | 'apply_prev_carryover'
    | 'upload_purchase_invoice'
    | 'open_simulator'
    | 'switch_to_ri_sim';
}

export function generateTaxOptimizationSuggestions(
  state: AppState,
  summary: MonthlyTaxSummary
): TaxOptimizationSuggestion[] {
  const list: TaxOptimizationSuggestion[] = [];
  const { profile, periodSettings } = summary;

  // 1. Crédito Fiscal IVA potencial en compras/gastos sin Factura A cargada
  if (
    profile.taxCondition === 'responsable_inscripto' &&
    summary.potentialRecoverableVat > 500
  ) {
    list.push({
      id: 'opt-unbilled-vat',
      priority: 'alta',
      title: `Recuperá hasta $${summary.potentialRecoverableVat.toLocaleString('es-AR')} de Crédito Fiscal IVA`,
      description: `Tenés $${Math.round(summary.unbilledOperatingGap).toLocaleString('es-AR')} en compras/gastos del mes (viruta, packs de reventa, bolsas, fletes o luz) sin Factura A cargada en el sistema. Pedir y cargar esos comprobantes legales reduce directamente el IVA a pagar.`,
      estimatedBenefitAmount: summary.potentialRecoverableVat,
      actionLabel: 'Cargar factura de compra',
      actionKind: 'upload_purchase_invoice',
    });
  }

  // 2. Beneficio MiPyME Impuesto al Cheque (Ley 25.413)
  if (summary.bankChequeTax > 0 && profile.chequeTaxCreditPct < 100) {
    const potentialFull = Math.round(
      summary.bankChequeTax - summary.chequeTaxComputableCredit
    );
    if (potentialFull > 0) {
      list.push({
        id: 'opt-mipyme-cheque',
        priority: 'alta',
        title: `Computá hasta $${potentialFull.toLocaleString('es-AR')} extra por Impuesto al Cheque (MiPyME)`,
        description: `Pagaste $${Math.round(summary.bankChequeTax).toLocaleString('es-AR')} de Impuesto al Cheque este mes y solo computás el ${profile.chequeTaxCreditPct}%. Con Certificado MiPyME vigente (Tramo 1) podés computar hasta el 100% como pago a cuenta legal.`,
        estimatedBenefitAmount: potentialFull,
        actionLabel: 'Activar MiPyME 100%',
        actionKind: 'apply_mipyme_cheque',
      });
    }
  }

  // 3. Arrastre de saldos a favor del período anterior
  const needsIvaCarry =
    summary.prevPeriodCarryOverIva > 0 &&
    periodSettings.prevIvaTechnicalCredit === 0;
  const needsIibbCarry =
    summary.prevPeriodCarryOverIibb > 0 &&
    periodSettings.prevIibbBalance === 0;
  if (needsIvaCarry || needsIibbCarry) {
    const totalCarry =
      (needsIvaCarry ? summary.prevPeriodCarryOverIva : 0) +
      (needsIibbCarry ? summary.prevPeriodCarryOverIibb : 0);
    list.push({
      id: 'opt-prev-carry',
      priority: 'alta',
      title: `Arrastrar $${totalCarry.toLocaleString('es-AR')} de saldo a favor del mes anterior`,
      description: `El mes anterior cerró con saldo a favor (${needsIvaCarry ? `IVA $${summary.prevPeriodCarryOverIva.toLocaleString('es-AR')}` : ''}${needsIvaCarry && needsIibbCarry ? ' · ' : ''}${needsIibbCarry ? `IIBB $${summary.prevPeriodCarryOverIibb.toLocaleString('es-AR')}` : ''}). Aplicarlo evita pagar de más en Caja.`,
      estimatedBenefitAmount: totalCarry,
      actionLabel: 'Aplicar saldo a favor',
      actionKind: 'apply_prev_carryover',
    });
  }

  // 4. Alerta SIRCREB / Saldo a favor acumulado en IIBB Misiones
  if (summary.iibbNetEstimated < -5000) {
    const immobilized = Math.round(Math.abs(summary.iibbNetEstimated));
    list.push({
      id: 'opt-sircreb',
      priority: 'media',
      title: `Capital inmovilizado en ATM Misiones ($${immobilized.toLocaleString('es-AR')} a favor)`,
      description: `Las retenciones bancarias/SIRCREB superan el IIBB estimado del mes. Si esta situación se repite, solicitá con tu contador Certificado de No Retención o reducción de alícuota en ATM Misiones para no perder liquidez.`,
      estimatedBenefitAmount: immobilized,
    });
  }

  // 5. Alerta de escala Monotributo o conveniencia de cambio a Responsable Inscripto
  if (profile.taxCondition === 'monotributo') {
    if (summary.monotributoUsagePct >= 80) {
      list.push({
        id: 'opt-mono-limit',
        priority: 'alta',
        title: `Atención escala Monotributo (${summary.monotributoUsagePct.toFixed(1)}% del tope anual)`,
        description: `Llevás $${Math.round(summary.rolling12MonthsFiscalSales).toLocaleString('es-AR')} facturados en 12 meses sobre un tope configurado de $${profile.monotributoAnnualLimit.toLocaleString('es-AR')}. Planificá recategorización o pase ordenado a RI para evitar exclusión de oficio.`,
        estimatedBenefitAmount: 0,
        actionLabel: 'Abrir Simulador',
        actionKind: 'open_simulator',
      });
    }
    if (summary.periodOperatingOutflowsTotal > 0 && summary.salesTotal > 0) {
      const estVatInPurchases = Math.round(
        summary.periodOperatingOutflowsTotal * (21 / 121)
      );
      if (estVatInPurchases > 0) {
        list.push({
          id: 'opt-mono-vs-ri',
          priority: 'info',
          title: `Evaluar Monotributo vs. RI por Crédito Fiscal ($${estVatInPurchases.toLocaleString('es-AR')}/mes)`,
          description: `Como Monotributista no podés descontar el IVA de tus compras ($${estVatInPurchases.toLocaleString('es-AR')} estimados este mes en insumos/fletes/reventa). Si vendés a Haras o empresas RI, consultá con tu contador si te conviene pasar a Responsable Inscripto.`,
          estimatedBenefitAmount: estVatInPurchases,
          actionLabel: 'Simular escenario',
          actionKind: 'open_simulator',
        });
      }
    }
  }

  // 6. Protección de liquidez frente a vencimientos
  const totalTaxCashOut =
    Math.max(0, summary.ivaNetPosition) + Math.max(0, summary.iibbNetEstimated);
  const treasury = calculateTreasurySummary(state);
  const receivables = calculateReceivablesSummary(state);
  if (totalTaxCashOut > 0 && totalTaxCashOut > treasury.totalLiquid) {
    const gap = Math.round(totalTaxCashOut - treasury.totalLiquid);
    list.push({
      id: 'opt-liquidity',
      priority: 'media',
      title: `Priorizar cobranzas ($${gap.toLocaleString('es-AR')} faltantes para cubrir impuestos)`,
      description: `Los impuestos estimados a vencer suman $${Math.round(totalTaxCashOut).toLocaleString('es-AR')} frente a $${Math.round(treasury.totalLiquid).toLocaleString('es-AR')} líquidos en Caja/Bancos. Tenés $${Math.round(receivables.totalPending).toLocaleString('es-AR')} por cobrar de clientes: cobrar a tiempo evita intereses resarcitorios de ARCA/ATM.`,
      estimatedBenefitAmount: gap,
    });
  }

  return list;
}
