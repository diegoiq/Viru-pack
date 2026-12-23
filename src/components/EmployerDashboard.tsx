import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Package,
  Pencil,
  Scale,
  Send,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import {
  type AppState,
  type AuditStatus,
  EXPENSE_CATEGORY_LABELS,
  FREIGHT_OWNER_LABELS,
  type OperatingExpense,
  type PaymentReceipt,
  type PressBatch,
  type ReceptionPaymentMode,
  type ShavingReception,
  WOOD_TYPE_LABELS,
} from '../types/domain';
import {
  PaymentReceiptModal,
  ReceptionRemitoModal,
  type SettlementData,
  SettlementReceiptModal,
} from './PrintableModals';
import { AuditLogModal } from './AuditLogModal';
import {
  calculateResalePayablesBySupplier,
  computeReceptionSawmillCost,
  type FinancialKPIs,
  type ReceptionOverview,
  type StockSummary,
  type SystemAlert,
  type YieldMetrics,
} from '../services/calculations';
import { exportBatchesAsCsv, exportStateAsJson } from '../services/storage';
import { useToast } from './ToastNotification';

interface Props {
  state: AppState;
  stock: StockSummary;
  receptionOverview: ReceptionOverview;
  yields: YieldMetrics;
  financials: FinancialKPIs;
  alerts: SystemAlert[];
  onAuditRecord: (
    kind: 'reception' | 'batch' | 'dispatch',
    id: string,
    status: AuditStatus,
    note?: string
  ) => void;
  onUpdateReceptionFinance: (
    id: string,
    costTotal: number,
    freightCost: number,
    paymentMode?: ReceptionPaymentMode,
    pricePerTon?: number
  ) => void;
  onAddExpense: (exp: OperatingExpense, payFromAccountId?: string) => void;
  onAddDirective: (message: string, priority: 'normal' | 'urgente') => void;
  onMarkBatchesPaid: (
    batchIds: string[],
    operatorName: string,
    payFromAccountId?: string
  ) => PaymentReceipt | null;
  onMarkReceptionsPaid: (
    receptionIds: string[],
    payFromAccountId?: string
  ) => void;
  onMarkFreightPaid: (freightIds: string[], payFromAccountId?: string) => void;
  onPayResaleSupplier: (
    purchaseIds: string[],
    supplierName: string,
    payFromAccountId?: string
  ) => void;
  onUpdateBagRate: (rate: number) => void;
  onEditBatch: (updated: PressBatch, reason: string) => void;
  onDeleteBatch: (id: string, reason: string) => void;
}

export const EmployerDashboard: React.FC<Props> = ({
  state,
  stock,
  receptionOverview,
  yields,
  financials,
  alerts,
  onAuditRecord,
  onUpdateReceptionFinance,
  onAddExpense,
  onAddDirective,
  onMarkBatchesPaid,
  onMarkReceptionsPaid,
  onMarkFreightPaid,
  onPayResaleSupplier,
  onUpdateBagRate,
  onEditBatch,
  onDeleteBatch,
}) => {
  const { notify } = useToast();
  const [directiveMsg, setDirectiveMsg] = useState('');
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState<PressBatch | null>(null);
  const [editBatchCount, setEditBatchCount] = useState('');
  const [editBatchWeight, setEditBatchWeight] = useState('');
  const [editBatchBroken, setEditBatchBroken] = useState('');
  const [editBatchReason, setEditBatchReason] = useState('');
  const [deletingBatch, setDeletingBatch] = useState<PressBatch | null>(null);
  const [deleteBatchReason, setDeleteBatchReason] = useState('');
  const [directivePriority, setDirectivePriority] = useState<'normal' | 'urgente'>(
    'normal'
  );
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Gastos operativos y cuenta de pago opcional en Tesorería
  const [expCat, setExpCat] = useState<OperatingExpense['category']>('energia');
  const [expDetail, setExpDetail] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expAccountId, setExpAccountId] = useState('');
  const [sawmillPayAccountId, setSawmillPayAccountId] = useState('');
  const [freightPayAccountId, setFreightPayAccountId] = useState('');
  const [resalePayAccountId, setResalePayAccountId] = useState('');
  const [operatorPayAccountId, setOperatorPayAccountId] = useState('');
  const resalePayables = calculateResalePayablesBySupplier(state);

  const [receiptModal, setReceiptModal] = useState<PaymentReceipt | null>(null);
  const [receptionModal, setReceptionModal] = useState<ShavingReception | null>(
    null
  );
  const [auditMediaReception, setAuditMediaReception] =
    useState<ShavingReception | null>(null);
  const [settlementModal, setSettlementModal] = useState<SettlementData | null>(
    null
  );

  const handleSendDirective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveMsg.trim()) {
      notify('Error: escribí una indicación antes de publicar.', 'error');
      return;
    }
    onAddDirective(directiveMsg.trim(), directivePriority);
    setDirectiveMsg('');
    notify('Guardado: consigna publicada para el turno en galpón.', 'success');
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount) || 0;
    if (amt <= 0 || !expDetail.trim()) {
      notify('Error: ingresá el detalle y un importe mayor a $0.', 'error');
      return;
    }
    onAddExpense(
      {
        id: 'exp-' + Date.now(),
        timestamp: new Date().toISOString(),
        category: expCat,
        detail: expDetail.trim(),
        amount: amt,
      },
      expAccountId || undefined
    );
    setExpDetail('');
    setExpAmount('');
    notify(`Guardado: gasto operativo registrado ($${amt.toLocaleString('es-AR')}).`, 'success');
  };

  const supplierName = (id: string) =>
    state.suppliers.find((s) => s.id === id)?.name || 'Proveedor local';

  const bagRate = state.config.ratePerCompletedBag ?? 250;
  const operatorNamesList = Array.from(
    new Set([
      ...state.users.filter((u) => u.role === 'operario').map((u) => u.name),
      ...state.batches.map((b) => b.operatorName),
    ])
  );
  const operatorPaySummary = operatorNamesList.map((opName) => {
    const opBatches = state.batches.filter((b) => b.operatorName === opName);
    const pendingBatches = opBatches.filter(
      (b) => (b.paymentStatus || 'pendiente') === 'pendiente'
    );
    const pendingBags = pendingBatches.reduce(
      (s, b) => s + b.packagesProduced,
      0
    );
    const paidBags = opBatches
      .filter((b) => b.paymentStatus === 'pagado')
      .reduce((s, b) => s + b.packagesProduced, 0);
    return {
      opName,
      pendingBatchIds: pendingBatches.map((b) => b.id),
      pendingBags,
      amountToPay: pendingBags * bagRate,
      paidBags,
    };
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Versión Dueño — Tablero Integral, Costos y KPIs</h2>
          <p>
            Control de stock en galpón, balance recibido vs. despachado, costos y rentabilidad.
          </p>
        </div>
      </div>

      {/* Alertas */}
      {alerts.length > 0 && (
        <div className="alerts-stack">
          {alerts.map((a) => (
            <div key={a.id} className={`alert ${a.level}`}>
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>{a.title}:</strong> {a.detail}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Balance de Masa: Recibido vs Galpón vs Despachado */}
      <div className="card">
        <h3 className="card-title">
          <Scale size={19} /> Balance de Masa: Recibido vs. Disponible en Galpón vs. Despachado
        </h3>
        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">1. Total Recibido</div>
            <div className="kpi-value">{Math.round(stock.rawReceivedKg)} kg</div>
            <div className="kpi-sub">
              {state.receptions.length} ingresos de aserraderos
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#ecfdf3' }}>
            <div className="kpi-label">2. Viruta en Galpón Hoy</div>
            <div className="kpi-value">{Math.round(stock.rawStockKg)} kg</div>
            <div className="kpi-sub">
              <strong>{(stock.rawStockKg / 1000).toFixed(2)} tn</strong> disponibles (~
              {receptionOverview.totals.estimatedPackagesRemaining} paq.)
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">3. Prensado en Pallets</div>
            <div className="kpi-value">{Math.round(stock.finishedGoodsKg)} kg</div>
            <div className="kpi-sub">
              {stock.palletsStowedCount} pallets listos + {stock.palletsBuildingCount} armando
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#eff8ff' }}>
            <div className="kpi-label">4. Total Despachado</div>
            <div className="kpi-value">{Math.round(stock.dispatchedKg)} kg</div>
            <div className="kpi-sub">
              {stock.packagesDispatched} paquetes vendidos
            </div>
          </div>
        </div>
      </div>

      {/* KPIs Financieros del Dueño */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            Facturación Ventas <DollarSign size={16} />
          </div>
          <div className="kpi-value">
            ${financials.totalSalesRevenue.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Prom: ${Math.round(financials.avgSalePricePerPackage).toLocaleString('es-AR')}/paq.
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Compras + Fletes <Warehouse size={16} />
          </div>
          <div className="kpi-value">
            $
            {(
              financials.totalRawPurchaseCost +
              financials.totalIncomingFreight +
              financials.totalOutgoingFreight
            ).toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Viruta ${financials.totalRawPurchaseCost.toLocaleString('es-AR')} · Fletes $
            {(
              financials.totalIncomingFreight + financials.totalOutgoingFreight
            ).toLocaleString('es-AR')}{' '}
            ({financials.incomingFreightSharePct.toFixed(1)}% flete ing.)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Costo Real / Paquete <Package size={16} />
          </div>
          <div className="kpi-value">
            ${Math.round(financials.realCostPerPackage).toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Incluye viruta, flete ingreso, bolsas y gastos op.
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Resultado Operativo <TrendingUp size={16} />
          </div>
          <div
            className="kpi-value"
            style={{
              color:
                financials.netOperatingMargin >= 0
                  ? 'var(--success)'
                  : 'var(--danger)',
            }}
          >
            ${financials.netOperatingMargin.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Rendimiento físico prensa: {yields.physicalYieldPct.toFixed(1)}% · Imp.
            bancarios: ${financials.totalBankTaxesAndFees.toLocaleString('es-AR')}
          </div>
        </div>
      </div>

      {/* Resumen rápido Tesorería + Packs Reventa */}
      <div className="kpi-grid" style={{ marginTop: -4 }}>
        <div className="kpi-card" style={{ background: '#ecfdf3' }}>
          <div className="kpi-label">Caja + Bancos Hoy</div>
          <div className="kpi-value">
            $
            {(
              financials.totalTreasuryCashBalance +
              financials.totalTreasuryBankBalance
            ).toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Caja: ${financials.totalTreasuryCashBalance.toLocaleString('es-AR')} ·
            Bancos: ${financials.totalTreasuryBankBalance.toLocaleString('es-AR')}
          </div>
        </div>
        <div className="kpi-card" style={{ background: '#fff9ed' }}>
          <div className="kpi-label">Por Cobrar (Clientes)</div>
          <div className="kpi-value">
            ${financials.totalAccountsReceivable.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Saldo pendiente de ventas en cuenta corriente
          </div>
        </div>
        <div className="kpi-card" style={{ background: '#eff8ff' }}>
          <div className="kpi-label">Packs Terminados (Reventa)</div>
          <div className="kpi-value">{stock.resalePackagesStock} paq.</div>
          <div className="kpi-sub">
            Compras: ${financials.totalResalePurchaseCost.toLocaleString('es-AR')} ·
            Vendidos: {stock.resalePackagesDispatched} paq.
          </div>
        </div>
      </div>

      {/* Comparativa por Modalidad y Fletes por Origen */}
      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Scale size={18} /> Costo Puesto en Planta por Modalidad
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Modalidad</th>
                  <th>Viajes / Tn</th>
                  <th>Aserradero + Flete</th>
                  <th>$/tn en Planta</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['por_carga', '1) Por carga'],
                    ['por_tonelada', '2) Por tonelada'],
                  ] as const
                ).map(([key, label]) => {
                  const row = financials.rawByMode[key];
                  return (
                    <tr key={key}>
                      <td>
                        <strong>{label}</strong>
                      </td>
                      <td>
                        {row.count} v. · {(row.totalKg / 1000).toFixed(2)} tn
                      </td>
                      <td>
                        ${row.sawmillCost.toLocaleString('es-AR')} + $
                        {row.freightCost.toLocaleString('es-AR')}
                      </td>
                      <td>
                        <strong>
                          ${Math.round(row.deliveredCostPerTon).toLocaleString('es-AR')}/tn
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <Warehouse size={18} /> Logística de Fletes por Origen
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Origen del Flete</th>
                  <th>Viajes</th>
                  <th>Importe Total</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['tercero', 'Fletero tercero (ajeno)'],
                    ['proveedor', 'Flete del aserradero / carp.'],
                    ['propio', 'Flete propio (Virupak)'],
                  ] as const
                ).map(([key, label]) => {
                  const row = financials.freightByOwner[key];
                  return (
                    <tr key={key}>
                      <td>{label}</td>
                      <td>{row.count}</td>
                      <td>
                        <strong>${row.amount.toLocaleString('es-AR')}</strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 8 }}>
            Incidencia logística total sobre costos:{' '}
            <strong>{financials.totalLogisticsSharePct.toFixed(1)}%</strong> · Puesto en
            planta promedio:{' '}
            <strong>
              ${Math.round(yields.avgCostPerTonDelivered).toLocaleString('es-AR')}/tn
            </strong>
          </div>
        </div>
      </div>

      {/* Carga de Gastos Operativos y Consigna al Turno */}
      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">
            <DollarSign size={18} /> Cargar Gastos Operativos (Luz, Jornales, Film)
          </h3>
          <form onSubmit={handleAddExpense}>
            <div className="form-grid">
              <div className="field">
                <label>Categoría</label>
                <select
                  value={expCat}
                  onChange={(e) =>
                    setExpCat(e.target.value as OperatingExpense['category'])
                  }
                >
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Importe (ARS $)</label>
                <input
                  type="number"
                  min="1"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="subgrid-2" style={{ marginTop: 10 }}>
              <div className="field">
                <label>Detalle</label>
                <input
                  type="text"
                  value={expDetail}
                  onChange={(e) => setExpDetail(e.target.value)}
                  placeholder="Ej: Rollo film stretch, factura EMSA, jornal..."
                  required
                />
              </div>
              <div className="field">
                <label>Descontar de Caja / Banco (opc.)</label>
                <select
                  value={expAccountId}
                  onChange={(e) => setExpAccountId(e.target.value)}
                >
                  <option value="">No descontar de Tesorería</option>
                  {state.treasuryAccounts
                    .filter((a) => a.active)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <button type="submit" className="btn btn-primary">
                Registrar Gasto
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <h3 className="card-title">
            <Send size={18} /> Enviar Consigna al Turno en Galpón
          </h3>
          <form onSubmit={handleSendDirective}>
            <div className="field">
              <label>Indicación para operarios</label>
              <input
                type="text"
                value={directiveMsg}
                onChange={(e) => setDirectiveMsg(e.target.value)}
                placeholder="Ej: Priorizar paquetes de 20 kg para pedido de Haras..."
              />
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                alignItems: 'flex-end',
                marginTop: 10,
              }}
            >
              <div className="field" style={{ flex: '1 1 140px', maxWidth: 220 }}>
                <label>Prioridad</label>
                <select
                  value={directivePriority}
                  onChange={(e) =>
                    setDirectivePriority(e.target.value as 'normal' | 'urgente')
                  }
                >
                  <option value="normal">Normal</option>
                  <option value="urgente">Urgente</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary">
                Publicar Consigna
              </button>
            </div>
          </form>
          {state.directives.length > 0 && (
            <div style={{ marginTop: 12, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Última: &quot;{state.directives[0].message}&quot; —{' '}
              {state.directives[0].acknowledgedBy ? (
                <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                  Confirmada por {state.directives[0].acknowledgedBy}
                </span>
              ) : (
                <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
                  Pendiente de lectura
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Ingresos al Galpón con Valores de Compra, Flete y Saldo que baja con paquetes */}
      <div className="card">
        <h3 className="card-title">
          <ShieldCheck size={18} /> Auditoría Contable de Ingresos de Viruta
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Ingresado</th>
                <th>Saldo Actual</th>
                <th>Modalidad</th>
                <th>Aserradero ($)</th>
                <th>Flete ($)</th>
                <th>Total ($)</th>
                <th>Revisión</th>
              </tr>
            </thead>
            <tbody>
              {receptionOverview.balances.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ color: 'var(--text-muted)' }}>
                    Aún no hay ingresos de viruta registrados.
                  </td>
                </tr>
              ) : (
              receptionOverview.balances.map((bal) => {
                const r = bal.reception;
                const mode: ReceptionPaymentMode = r.paymentMode || 'por_carga';
                const tons = bal.initialTons;
                const pricePerTon =
                  r.pricePerTon ??
                  (tons > 0 && mode === 'por_tonelada'
                    ? Math.round(r.costTotal / tons)
                    : 0);
                const totalViaje = r.costTotal + (r.freightCost || 0);
                return (
                <tr key={r.id}>
                  <td>{new Date(r.timestamp).toLocaleDateString('es-AR')}</td>
                  <td>
                    {supplierName(r.supplierId)}
                    {r.remitoNumber && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        Remito: {r.remitoNumber}
                      </div>
                    )}
                  </td>
                  <td>
                    <strong>{Math.round(bal.initialKg).toLocaleString('es-AR')} kg</strong> ({tons.toFixed(2)} tn)
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {WOOD_TYPE_LABELS[r.woodType]}
                    </div>
                  </td>
                  <td>
                    <strong>{Math.round(bal.remainingKg).toLocaleString('es-AR')} kg</strong>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      Usado: -{Math.round(bal.consumedKg).toLocaleString('es-AR')} kg
                    </div>
                  </td>
                  <td>
                    <select
                      value={mode}
                      onChange={(e) => {
                        const nextMode = e.target.value as ReceptionPaymentMode;
                        const nextPerTon =
                          nextMode === 'por_tonelada'
                            ? pricePerTon || (tons > 0 ? Math.round(r.costTotal / tons) : 0)
                            : r.pricePerTon;
                        const nextCost = computeReceptionSawmillCost(
                          r.estimatedKg,
                          nextMode,
                          nextPerTon || 0,
                          r.costTotal
                        );
                        onUpdateReceptionFinance(
                          r.id,
                          nextCost,
                          r.freightCost || 0,
                          nextMode,
                          nextPerTon
                        );
                        notify('Guardado: modalidad de ingreso actualizada.', 'success');
                      }}
                      style={{
                        padding: '5px 7px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                        fontSize: '0.82rem',
                      }}
                    >
                      <option value="por_carga">Por carga</option>
                      <option value="por_tonelada">Por tonelada</option>
                    </select>
                  </td>
                  <td>
                    {mode === 'por_tonelada' ? (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <input
                            type="number"
                            value={pricePerTon}
                            onChange={(e) => {
                              const perTon = Number(e.target.value) || 0;
                              const nextCost = computeReceptionSawmillCost(
                                r.estimatedKg,
                                'por_tonelada',
                                perTon,
                                r.costTotal
                              );
                              onUpdateReceptionFinance(
                                r.id,
                                nextCost,
                                r.freightCost || 0,
                                'por_tonelada',
                                perTon
                              );
                            }}
                            style={{
                              width: 88,
                              padding: '5px 7px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                            }}
                            onBlur={() =>
                              notify('Guardado: precio por tonelada actualizado.', 'success')
                            }
                          />
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            $/tn
                          </span>
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 3 }}>
                          = ${r.costTotal.toLocaleString('es-AR')}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="number"
                        value={r.costTotal}
                        onChange={(e) =>
                          onUpdateReceptionFinance(
                            r.id,
                            Number(e.target.value) || 0,
                            r.freightCost || 0,
                            'por_carga',
                            r.pricePerTon
                          )
                        }
                        style={{
                          width: 105,
                          padding: '5px 7px',
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                        }}
                        onBlur={() =>
                          notify('Guardado: importe de carga actualizado.', 'success')
                        }
                      />
                    )}
                  </td>
                  <td>
                    <input
                      type="number"
                      value={r.freightCost || 0}
                      onChange={(e) =>
                        onUpdateReceptionFinance(
                          r.id,
                          r.costTotal,
                          Number(e.target.value) || 0,
                          mode,
                          r.pricePerTon
                        )
                      }
                      style={{
                        width: 95,
                        padding: '5px 7px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                      onBlur={() =>
                        notify('Guardado: importe de flete actualizado.', 'success')
                      }
                    />
                  </td>
                  <td>
                    <strong>${totalViaje.toLocaleString('es-AR')}</strong>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className={`badge ${r.auditStatus}`}>{r.auditStatus}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => {
                          onAuditRecord('reception', r.id, 'aprobado');
                          notify('Guardado: ingreso de viruta aprobado.', 'success');
                        }}
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => setReceptionModal(r)}
                      >
                        <FileText size={13} />
                      </button>
                      {(r.remitoPhotoDataUrl || r.remitoAudioDataUrl) && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => setAuditMediaReception(r)}
                        >
                          Remito
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      Aserr.: {r.sawmillPaymentStatus === 'pagado' ? 'Pagado' : 'Pendiente'} · Flete:{' '}
                      {r.freightCarrierName || (r.freightOwnerType ? FREIGHT_OWNER_LABELS[r.freightOwnerType] : 'Sin asignar')} (
                      {r.freightPaymentStatus === 'pagado' ? 'Pagado' : 'Pendiente'})
                    </div>
                  </td>
                </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cuentas a Pagar Separadas: Aserraderos vs. Fleteros */}
      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <h3 className="card-title" style={{ marginBottom: 0 }}>
              <DollarSign size={18} /> Cuentas a Pagar — Aserraderos / Carpinterías
            </h3>
            <select
              value={sawmillPayAccountId}
              onChange={(e) => setSawmillPayAccountId(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.8rem',
              }}
              title="Cuenta de pago en Tesorería"
            >
              <option value="">Sin descontar de Tesorería</option>
              {state.treasuryAccounts
                .filter((a) => a.active)
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    Pagar desde: {acc.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Proveedor</th>
                  <th>Viajes Pend.</th>
                  <th>Saldo ($)</th>
                  <th>Liquidar</th>
                </tr>
              </thead>
              <tbody>
                {state.suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                      Sin proveedores registrados aún.
                    </td>
                  </tr>
                ) : (
                state.suppliers.map((sup) => {
                  const pendingRecs = state.receptions.filter(
                    (r) =>
                      r.supplierId === sup.id &&
                      r.sawmillPaymentStatus !== 'pagado' &&
                      r.costTotal > 0
                  );
                  const total = pendingRecs.reduce((s, r) => s + r.costTotal, 0);
                  return (
                    <tr key={sup.id}>
                      <td>{sup.name}</td>
                      <td>{pendingRecs.length}</td>
                      <td>
                        <strong>${total.toLocaleString('es-AR')}</strong>
                      </td>
                      <td>
                        {pendingRecs.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => {
                              onMarkReceptionsPaid(
                                pendingRecs.map((r) => r.id),
                                sawmillPayAccountId || undefined
                              );
                              notify(
                                `Guardado: liquidación a ${sup.name} registrada ($${total.toLocaleString('es-AR')}).`,
                                'success'
                              );
                              setSettlementModal({
                                settlementNumber:
                                  'LIQ-A-' + String(Date.now()).slice(-4),
                                timestamp: new Date().toISOString(),
                                kind: 'aserradero',
                                payeeName: sup.name,
                                items: pendingRecs.map((r) => ({
                                  date: new Date(r.timestamp).toLocaleDateString(
                                    'es-AR'
                                  ),
                                  description: `Remito ${r.remitoNumber || r.id.slice(-4)} (${r.paymentMode === 'por_tonelada' ? `${((r.weighedKg || r.estimatedKg) / 1000).toFixed(2)} tn` : 'Por carga'})`,
                                  amount: r.costTotal,
                                })),
                                totalAmount: total,
                              });
                            }}
                          >
                            Liquidar
                          </button>
                        ) : (
                          <span className="badge aprobado">Al día</span>
                        )}
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <h3 className="card-title" style={{ marginBottom: 0 }}>
              <DollarSign size={18} /> Cuentas a Pagar — Fleteros (Camino Separado)
            </h3>
            <select
              value={freightPayAccountId}
              onChange={(e) => setFreightPayAccountId(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.8rem',
              }}
              title="Cuenta de pago en Tesorería"
            >
              <option value="">Sin descontar de Tesorería</option>
              {state.treasuryAccounts
                .filter((a) => a.active)
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    Pagar desde: {acc.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fletero / Origen</th>
                  <th>Viajes Pend.</th>
                  <th>Saldo ($)</th>
                  <th>Liquidar</th>
                </tr>
              </thead>
              <tbody>
                {state.freightCarriers.filter((c) => c.ownerType !== 'propio')
                  .length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                      Sin fleteros registrados aún.
                    </td>
                  </tr>
                ) : (
                state.freightCarriers
                  .filter((c) => c.ownerType !== 'propio')
                  .map((car) => {
                    const pendingFr = (state.freightRecords || []).filter(
                      (fr) =>
                        (fr.carrierId === car.id ||
                          fr.carrierName === car.name) &&
                        fr.paymentStatus !== 'pagado' &&
                        fr.amount > 0
                    );
                    const total = pendingFr.reduce((s, fr) => s + fr.amount, 0);
                    return (
                      <tr key={car.id}>
                        <td>
                          {car.name}
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {FREIGHT_OWNER_LABELS[car.ownerType]}
                          </div>
                        </td>
                        <td>{pendingFr.length}</td>
                        <td>
                          <strong>${total.toLocaleString('es-AR')}</strong>
                        </td>
                        <td>
                          {pendingFr.length > 0 ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                onMarkFreightPaid(
                                  pendingFr.map((fr) => fr.id),
                                  freightPayAccountId || undefined
                                );
                                notify(
                                  `Guardado: liquidación a ${car.name} registrada ($${total.toLocaleString('es-AR')}).`,
                                  'success'
                                );
                                setSettlementModal({
                                  settlementNumber:
                                    'LIQ-F-' + String(Date.now()).slice(-4),
                                  timestamp: new Date().toISOString(),
                                  kind: 'fletero',
                                  payeeName: car.name,
                                  items: pendingFr.map((fr) => ({
                                    date: new Date(
                                      fr.timestamp
                                    ).toLocaleDateString('es-AR'),
                                    description: `Flete ${fr.direction} · Remito ${fr.remitoNumber || fr.id.slice(-4)}`,
                                    amount: fr.amount,
                                  })),
                                  totalAmount: total,
                                });
                              }}
                            >
                              Liquidar
                            </button>
                          ) : (
                            <span className="badge aprobado">Al día</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Cuentas a Pagar Agrupadas — Proveedores de Packs (Reventa) */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <h3 className="card-title" style={{ marginBottom: 0 }}>
            <DollarSign size={18} /> Cuentas a Pagar — Proveedores de Packs (Reventa)
          </h3>
          <select
            value={resalePayAccountId}
            onChange={(e) => setResalePayAccountId(e.target.value)}
            style={{
              padding: '5px 8px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              fontSize: '0.8rem',
            }}
          >
            <option value="">Sin descontar de Tesorería</option>
            {state.treasuryAccounts
              .filter((a) => a.active)
              .map((acc) => (
                <option key={acc.id} value={acc.id}>
                  Pagar desde: {acc.name}
                </option>
              ))}
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Proveedor Reventa</th>
                <th>Compras Pend.</th>
                <th>Total Comprado</th>
                <th>Saldo Pendiente ($)</th>
                <th>Liquidar</th>
              </tr>
            </thead>
            <tbody>
              {resalePayables.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                    Sin compras de packs de reventa registradas aún.
                  </td>
                </tr>
              ) : (
                resalePayables.map((row) => (
                  <tr key={row.supplierName}>
                    <td>
                      <strong>{row.supplierName}</strong> ({row.totalPurchasesCount} comp.)
                    </td>
                    <td>{row.pendingCount}</td>
                    <td>${row.totalAmountPurchased.toLocaleString('es-AR')}</td>
                    <td>
                      <strong>${row.totalAmountPending.toLocaleString('es-AR')}</strong>
                    </td>
                    <td>
                      {row.pendingCount > 0 ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            onPayResaleSupplier(
                              row.pendingIds,
                              row.supplierName,
                              resalePayAccountId || undefined
                            );
                            notify(
                              `Guardado: liquidación a ${row.supplierName} registrada ($${row.totalAmountPending.toLocaleString('es-AR')}).`,
                              'success'
                            );
                            setSettlementModal({
                              settlementNumber:
                                'LIQ-R-' + String(Date.now()).slice(-4),
                              timestamp: new Date().toISOString(),
                              kind: 'reventa',
                              payeeName: row.supplierName,
                              items: (state.resalePurchases || [])
                                .filter((rp) => row.pendingIds.includes(rp.id))
                                .map((rp) => ({
                                  date: new Date(rp.timestamp).toLocaleDateString(
                                    'es-AR'
                                  ),
                                  description: `${rp.quantityPacks} packs (${rp.packDescription})${rp.remitoNumber ? ` · Remito ${rp.remitoNumber}` : ''}`,
                                  amount:
                                    (rp.totalCost || 0) + (rp.freightCost || 0),
                                })),
                              totalAmount: row.totalAmountPending,
                            });
                          }}
                        >
                          Liquidar
                        </button>
                      ) : (
                        <span className="badge aprobado">Al día</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pago a Operarios por Bolsa Completa */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <h3 className="card-title" style={{ marginBottom: 0 }}>
            <DollarSign size={18} /> Pago a Operarios (Por Bolsa Completa)
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={operatorPayAccountId}
              onChange={(e) => setOperatorPayAccountId(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.82rem',
              }}
              title="Cuenta de pago en Tesorería"
            >
              <option value="">Sin descontar de Tesorería</option>
              {state.treasuryAccounts
                .filter((a) => a.active)
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    Pagar desde: {acc.name}
                  </option>
                ))}
            </select>
            <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Valor por bolsa ($):
            </label>
            <input
              type="number"
              min="0"
              value={bagRate}
              onChange={(e) => onUpdateBagRate(Number(e.target.value) || 0)}
              style={{
                width: 95,
                padding: '6px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
              }}
              onBlur={() =>
                notify('Guardado: valor por bolsa actualizado.', 'success')
              }
            />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Operario</th>
                <th>Bolsas Pendientes</th>
                <th>Importe a Pagar</th>
                <th>Ya Pagadas</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {operatorPaySummary.map((row) => (
                <tr key={row.opName}>
                  <td>
                    <strong>{row.opName}</strong>
                  </td>
                  <td>{row.pendingBags} paq.</td>
                  <td>
                    <strong>${row.amountToPay.toLocaleString('es-AR')}</strong>
                  </td>
                  <td>{row.paidBags} paq.</td>
                  <td>
                    {row.pendingBags > 0 ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => {
                          const rec = onMarkBatchesPaid(
                            row.pendingBatchIds,
                            row.opName,
                            operatorPayAccountId || undefined
                          );
                          if (rec) {
                            setReceiptModal(rec);
                            notify(
                              `Guardado: pago a ${row.opName} registrado ($${rec.totalAmount.toLocaleString('es-AR')}).`,
                              'success'
                            );
                          } else {
                            notify('Error: no se pudo generar el pago.', 'error');
                          }
                        }}
                      >
                        <CheckCircle2 size={14} /> Pagar y Generar Recibo
                      </button>
                    ) : (
                      <span className="badge aprobado">Al día</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {(state.paymentReceipts?.length ?? 0) > 0 && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <strong style={{ fontSize: '0.88rem', color: 'var(--primary)' }}>
              Últimos Comprobantes de Pago Emitidos
            </strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              {state.paymentReceipts.slice(0, 6).map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => setReceiptModal(rec)}
                >
                  <FileText size={14} /> {rec.receiptNumber} · {rec.operatorName} ($
                  {rec.totalAmount.toLocaleString('es-AR')})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Auditoría de Lotes de Prensado */}
      <div className="card">
        <h3 className="card-title">
          <ClipboardList size={18} /> Control de Lotes de Prensado
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha / Turno</th>
                <th>Operario</th>
                <th>Paquetes Cerrados</th>
                <th>Viruta Descontada</th>
                <th>Pago</th>
                <th>Estado</th>
                <th>Acción Dueño</th>
              </tr>
            </thead>
            <tbody>
              {state.batches.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--text-muted)' }}>
                    Aún no hay lotes de prensado registrados.
                  </td>
                </tr>
              ) : (
              state.batches.map((b) => {
                const isPaid = b.paymentStatus === 'pagado';
                return (
                  <tr key={b.id}>
                    <td>
                      {new Date(b.timestamp).toLocaleDateString('es-AR')}{' '}
                      <small style={{ color: 'var(--text-muted)' }}>({b.shift})</small>
                    </td>
                    <td>{b.operatorName}</td>
                    <td>
                      <strong>{b.packagesProduced} paq.</strong> × {b.avgWeightKg} kg
                      {b.machineIssue && (
                        <div style={{ fontSize: '0.76rem', color: 'var(--danger)', fontWeight: 600 }}>
                          Máquina: {b.machineIssueDetail || b.notes}
                        </div>
                      )}
                    </td>
                    <td style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      -{Math.round(b.rawKgConsumed).toLocaleString('es-AR')} kg
                      {b.bagsBroken > 0 && (
                        <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                          {' '}· {b.bagsBroken} bol. rotas
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${isPaid ? 'aprobado' : 'pendiente'}`}>
                        {isPaid ? 'Pagado' : 'Pendiente'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${b.auditStatus}`}>{b.auditStatus}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          placeholder="Nota..."
                          value={noteDrafts[b.id] ?? ''}
                          onChange={(e) =>
                            setNoteDrafts({ ...noteDrafts, [b.id]: e.target.value })
                          }
                          style={{
                            width: 105,
                            padding: '4px 7px',
                            borderRadius: 6,
                            border: '1px solid var(--border)',
                            fontSize: '0.8rem',
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          onClick={() => {
                            onAuditRecord('batch', b.id, 'aprobado', noteDrafts[b.id]);
                            notify('Guardado: lote de prensado aprobado.', 'success');
                          }}
                        >
                          <CheckCircle2 size={14} /> Aprobar
                        </button>
                        {!isPaid && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => {
                              const rec = onMarkBatchesPaid(
                                [b.id],
                                b.operatorName,
                                operatorPayAccountId || undefined
                              );
                              if (rec) {
                                setReceiptModal(rec);
                                notify(
                                  `Guardado: lote liquidado a ${b.operatorName}.`,
                                  'success'
                                );
                              } else {
                                notify('Error: no se pudo registrar el pago del lote.', 'error');
                              }
                            }}
                          >
                            Pagar
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => {
                            setEditingBatch(b);
                            setEditBatchCount(String(b.packagesProduced));
                            setEditBatchWeight(String(b.avgWeightKg));
                            setEditBatchBroken(String(b.bagsBroken));
                            setEditBatchReason('');
                          }}
                          title="Editar lote"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => {
                            setDeletingBatch(b);
                            setDeleteBatchReason('');
                          }}
                          title="Eliminar lote"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Exportación y Respaldo al final de la página */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          background: '#f8faf8',
        }}
      >
        <div>
          <strong style={{ color: 'var(--primary)', fontSize: '0.95rem' }}>
            Exportación y Respaldo de Datos
          </strong>
          <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
            Descargá la planilla de producción en CSV o guardá una copia completa del sistema en JSON.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowAuditModal(true)}
          >
            <Lock size={16} /> Log Inviolable Cifrado
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              try {
                exportBatchesAsCsv(state);
                notify('Archivo CSV de producción descargado.', 'success');
              } catch {
                notify('Error al generar el archivo CSV.', 'error');
              }
            }}
          >
            <FileSpreadsheet size={16} /> Exportar Producción CSV
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              try {
                exportStateAsJson(state);
                notify('Respaldo JSON descargado correctamente.', 'success');
              } catch {
                notify('Error al generar el respaldo JSON.', 'error');
              }
            }}
          >
            <Download size={16} /> Respaldo JSON
          </button>
        </div>
      </div>

      {showAuditModal && (
        <AuditLogModal onClose={() => setShowAuditModal(false)} />
      )}

      {editingBatch && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 440 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              Editar Lote de Paquetes ({editingBatch.operatorName})
            </h3>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!editBatchReason.trim()) {
                  notify('Ingresá el motivo para el log cifrado.', 'error');
                  return;
                }
                const pkgs = Math.max(0, Math.round(Number(editBatchCount) || 0));
                const wt = Math.max(1, parseFloat(editBatchWeight) || 14);
                const brk = Math.max(0, Math.round(Number(editBatchBroken) || 0));
                onEditBatch(
                  {
                    ...editingBatch,
                    packagesProduced: pkgs,
                    avgWeightKg: wt,
                    bagsUsed: pkgs + brk,
                    bagsBroken: brk,
                    rawKgConsumed: Math.round(pkgs * wt),
                  },
                  editBatchReason.trim()
                );
                setEditingBatch(null);
                notify('Guardado: lote actualizado y sellado en log cifrado.', 'success');
              }}
            >
              <div className="subgrid-2">
                <div className="field">
                  <label>Paquetes cerrados</label>
                  <input
                    type="number"
                    min="0"
                    value={editBatchCount}
                    onChange={(e) => setEditBatchCount(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Peso unit. (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={editBatchWeight}
                    onChange={(e) => setEditBatchWeight(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label>Bolsas rotas</label>
                <input
                  type="number"
                  min="0"
                  value={editBatchBroken}
                  onChange={(e) => setEditBatchBroken(e.target.value)}
                />
              </div>
              <div className="field">
                <label style={{ color: 'var(--primary)' }}>
                  Motivo de la edición (queda en log cifrado)*
                </label>
                <input
                  type="text"
                  value={editBatchReason}
                  onChange={(e) => setEditBatchReason(e.target.value)}
                  placeholder="Ej: Corrección de conteo de turno..."
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setEditingBatch(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingBatch && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 440 }}>
            <h3 style={{ marginTop: 0, color: 'var(--danger)' }}>
              Eliminar Lote de Paquetes
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Vas a eliminar el lote de <strong>{deletingBatch.operatorName}</strong> (
              {deletingBatch.packagesProduced} paq.). Esta acción restaurará la viruta
              descontada y quedará en el log cifrado.
            </p>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!deleteBatchReason.trim()) {
                  notify('Ingresá el motivo de eliminación para el log cifrado.', 'error');
                  return;
                }
                onDeleteBatch(deletingBatch.id, deleteBatchReason.trim());
                setDeletingBatch(null);
                notify('Eliminado: lote borrado y sellado en log cifrado.', 'success');
              }}
            >
              <div className="field">
                <label>Motivo de eliminación (obligatorio)*</label>
                <input
                  type="text"
                  autoFocus
                  value={deleteBatchReason}
                  onChange={(e) => setDeleteBatchReason(e.target.value)}
                  placeholder="Ej: Cargado duplicado..."
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setDeletingBatch(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-danger btn-sm">
                  <Trash2 size={14} /> Eliminar y Registrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiptModal && (
        <PaymentReceiptModal
          config={state.config}
          receipt={receiptModal}
          onClose={() => setReceiptModal(null)}
        />
      )}

      {receptionModal && (
        <ReceptionRemitoModal
          config={state.config}
          reception={receptionModal}
          supplierName={supplierName(receptionModal.supplierId)}
          showPrices={true}
          onClose={() => setReceptionModal(null)}
        />
      )}

      {settlementModal && (
        <SettlementReceiptModal
          config={state.config}
          settlement={settlementModal}
          onClose={() => setSettlementModal(null)}
        />
      )}

      {auditMediaReception && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 500 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <strong>
                Adjuntos Remito — {supplierName(auditMediaReception.supplierId)}
              </strong>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setAuditMediaReception(null)}
              >
                Cerrar
              </button>
            </div>
            {auditMediaReception.remitoPhotoDataUrl && (
              <img
                src={auditMediaReception.remitoPhotoDataUrl}
                alt="Foto remito"
                style={{ width: '100%', borderRadius: 8, marginBottom: 10 }}
              />
            )}
            {auditMediaReception.remitoAudioDataUrl && (
              <audio
                controls
                src={auditMediaReception.remitoAudioDataUrl}
                style={{ width: '100%' }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
