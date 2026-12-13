import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  CloudSun,
  DollarSign,
  Download,
  FileSpreadsheet,
  Package,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import {
  type AppState,
  type AuditStatus,
  EXPENSE_CATEGORY_LABELS,
  HUMIDITY_LABELS,
  MARKET_LABELS,
  MISIONES_CITIES,
  type OperatingExpense,
  PILE_ZONE_LABELS,
  WOOD_TYPE_LABELS,
} from '../types/domain';
import type {
  FinancialKPIs,
  StockSummary,
  SystemAlert,
  YieldMetrics,
} from '../services/calculations';
import { exportBatchesAsCsv, exportStateAsJson } from '../services/storage';
import { getHumidityAdjustment } from '../services/weather';

interface Props {
  state: AppState;
  stock: StockSummary;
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
    freightCost: number
  ) => void;
  onUpdateDispatchFinance: (
    id: string,
    totalAmount: number,
    freightCost: number
  ) => void;
  onAddExpense: (exp: OperatingExpense) => void;
  onAddDirective: (message: string, priority: 'normal' | 'urgente') => void;
  onRefreshWeather: (city: string) => Promise<void>;
  onManualHumidity: (hr: number) => void;
}

export const EmployerDashboard: React.FC<Props> = ({
  state,
  stock,
  yields,
  financials,
  alerts,
  onAuditRecord,
  onUpdateReceptionFinance,
  onUpdateDispatchFinance,
  onAddExpense,
  onAddDirective,
  onRefreshWeather,
  onManualHumidity,
}) => {
  const [directiveMsg, setDirectiveMsg] = useState('');
  const [directivePriority, setDirectivePriority] = useState<'normal' | 'urgente'>(
    'normal'
  );
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Gastos operativos
  const [expCat, setExpCat] = useState<OperatingExpense['category']>('energia');
  const [expDetail, setExpDetail] = useState('');
  const [expAmount, setExpAmount] = useState('');

  // Clima
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherErr, setWeatherErr] = useState<string | null>(null);
  const [manualHr, setManualHr] = useState(
    String(state.weather.relativeHumidityPct)
  );

  const weatherAdj = getHumidityAdjustment(state.weather.relativeHumidityPct);

  const handleSendDirective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveMsg.trim()) return;
    onAddDirective(directiveMsg.trim(), directivePriority);
    setDirectiveMsg('');
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount) || 0;
    if (amt <= 0 || !expDetail.trim()) return;
    onAddExpense({
      id: 'exp-' + Date.now(),
      timestamp: new Date().toISOString(),
      category: expCat,
      detail: expDetail.trim(),
      amount: amt,
    });
    setExpDetail('');
    setExpAmount('');
  };

  const handleFetchWeather = async (city: string) => {
    setWeatherLoading(true);
    setWeatherErr(null);
    try {
      await onRefreshWeather(city);
    } catch {
      setWeatherErr('Sin conexión: podés ajustar la Humedad Relativa manualmente.');
    } finally {
      setWeatherLoading(false);
    }
  };

  const supplierName = (id: string) =>
    state.suppliers.find((s) => s.id === id)?.name || 'Proveedor local';

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Versión Dueño — Tablero Integral, Costos y KPIs</h2>
          <p>
            Control de pila en galpón, balance recibido vs. despachado, pronóstico/humedad y rentabilidad.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => exportBatchesAsCsv(state)}
          >
            <FileSpreadsheet size={16} /> Exportar Producción CSV
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => exportStateAsJson(state)}
          >
            <Download size={16} /> Respaldo JSON
          </button>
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

      {/* Clima y Ajuste por Humedad Relativa */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <h3 className="card-title" style={{ marginBottom: 4 }}>
              <CloudSun size={19} /> Pronóstico y Humedad Relativa ({state.weather.city})
            </h3>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Temp: <strong>{state.weather.tempC}°C</strong> · HR:{' '}
              <strong>{state.weather.relativeHumidityPct}%</strong> ({weatherAdj.conditionLabel}) ·{' '}
              Ajuste rendimiento: <strong>-{weatherAdj.shrinkagePenaltyPct}%</strong> · Fuente:{' '}
              {state.weather.source}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={state.weather.city}
              onChange={(e) => handleFetchWeather(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
              }}
            >
              {Object.keys(MISIONES_CITIES).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={weatherLoading}
              onClick={() => handleFetchWeather(state.weather.city)}
            >
              <RefreshCw size={14} /> {weatherLoading ? 'Actualizando...' : 'Actualizar Clima'}
            </button>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <input
                type="number"
                min="20"
                max="100"
                value={manualHr}
                onChange={(e) => setManualHr(e.target.value)}
                style={{
                  width: 66,
                  padding: '6px 8px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onManualHumidity(Number(manualHr) || 70)}
              >
                Fijar HR%
              </button>
            </div>
          </div>
        </div>
        {weatherErr && (
          <div style={{ color: 'var(--warning)', fontSize: '0.82rem', marginTop: 6 }}>
            {weatherErr}
          </div>
        )}
      </div>

      {/* Balance de Masa: Recibido vs Pila Galpón vs Despachado */}
      <div className="card">
        <h3 className="card-title">
          <Scale size={19} /> Balance de Masa: Recibido vs. Pila en Galpón vs. Despachado
        </h3>
        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">1. Total Recibido</div>
            <div className="kpi-value">{Math.round(stock.rawReceivedKg)} kg</div>
            <div className="kpi-sub">
              {state.receptions.length} viajes de aserraderos
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#ecfdf3' }}>
            <div className="kpi-label">2. Pila en Galpón Hoy</div>
            <div className="kpi-value">{Math.round(stock.rawStockKg)} kg</div>
            <div className="kpi-sub">
              Seca: <strong>{Math.round(stock.pileSecaKg)} kg</strong> · Oreo:{' '}
              <strong>{Math.round(stock.pileOreoKg)} kg</strong>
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
            ).toLocaleString('es-AR')}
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
            Rend. ajustado clima: {yields.weatherAdjustedYieldPct.toFixed(1)}%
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
            <div className="field" style={{ marginTop: 10 }}>
              <label>Detalle</label>
              <input
                type="text"
                value={expDetail}
                onChange={(e) => setExpDetail(e.target.value)}
                placeholder="Ej: Rollo film stretch, factura EMSA, jornal..."
                required
              />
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
                placeholder="Ej: Priorizar paquetes de 20 kg; airear lote húmedo..."
              />
            </div>
            <div
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'flex-end',
                marginTop: 10,
              }}
            >
              <div className="field" style={{ width: 150 }}>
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

      {/* Ingresos al Galpón con Valores de Compra y Flete */}
      <div className="card">
        <h3 className="card-title">
          <ShieldCheck size={18} /> Ingresos de Viruta (Compra, Flete y Condición)
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Cantidad / Pila</th>
                <th>Humedad</th>
                <th>Compra Viruta ($)</th>
                <th>Flete Ingreso ($)</th>
                <th>Revisión</th>
              </tr>
            </thead>
            <tbody>
              {state.receptions.map((r) => (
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
                    {r.volumeM3} m³ · <strong>{r.estimatedKg} kg</strong>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {PILE_ZONE_LABELS[r.pileZone]}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${r.humidity}`}>
                      {HUMIDITY_LABELS[r.humidity]}
                    </span>
                  </td>
                  <td>
                    <input
                      type="number"
                      value={r.costTotal}
                      onChange={(e) =>
                        onUpdateReceptionFinance(
                          r.id,
                          Number(e.target.value) || 0,
                          r.freightCost || 0
                        )
                      }
                      style={{
                        width: 105,
                        padding: '5px 7px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      value={r.freightCost || 0}
                      onChange={(e) =>
                        onUpdateReceptionFinance(
                          r.id,
                          r.costTotal,
                          Number(e.target.value) || 0
                        )
                      }
                      style={{
                        width: 95,
                        padding: '5px 7px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                    />
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className={`badge ${r.auditStatus}`}>{r.auditStatus}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => onAuditRecord('reception', r.id, 'aprobado')}
                      >
                        OK
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Despachos con Venta y Flete */}
      <div className="card">
        <h3 className="card-title">Despachos y Ventas (Importe y Flete de Salida)</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Paquetes / Pallets</th>
                <th>Venta ($)</th>
                <th>Flete Salida ($)</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {state.dispatches.map((d) => (
                <tr key={d.id}>
                  <td>{new Date(d.timestamp).toLocaleDateString('es-AR')}</td>
                  <td>
                    {d.clientName}
                    {d.remitoNumber && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        Remito: {d.remitoNumber}
                      </div>
                    )}
                  </td>
                  <td>
                    <strong>{d.totalPackages} paq.</strong> ({d.totalKg} kg)
                  </td>
                  <td>
                    <input
                      type="number"
                      value={d.totalAmount}
                      onChange={(e) =>
                        onUpdateDispatchFinance(
                          d.id,
                          Number(e.target.value) || 0,
                          d.freightCost || 0
                        )
                      }
                      style={{
                        width: 110,
                        padding: '5px 7px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      value={d.freightCost || 0}
                      onChange={(e) =>
                        onUpdateDispatchFinance(
                          d.id,
                          d.totalAmount,
                          Number(e.target.value) || 0
                        )
                      }
                      style={{
                        width: 95,
                        padding: '5px 7px',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                    />
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className={`badge ${d.auditStatus}`}>{d.auditStatus}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => onAuditRecord('dispatch', d.id, 'aprobado')}
                      >
                        Aprobar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
                <th>Detalle</th>
                <th>Rendimiento</th>
                <th>Estado</th>
                <th>Acción Dueño</th>
              </tr>
            </thead>
            <tbody>
              {state.batches.map((b) => {
                const pressed = b.packagesProduced * b.avgWeightKg;
                const yPct =
                  b.rawKgConsumed > 0 ? (pressed / b.rawKgConsumed) * 100 : 0;
                return (
                  <tr key={b.id}>
                    <td>
                      {new Date(b.timestamp).toLocaleDateString('es-AR')}{' '}
                      <small style={{ color: 'var(--text-muted)' }}>({b.shift})</small>
                    </td>
                    <td>{b.operatorName}</td>
                    <td>
                      <strong>{b.packagesProduced} paq.</strong> × {b.avgWeightKg} kg (
                      {WOOD_TYPE_LABELS[b.woodType]} · {MARKET_LABELS[b.targetMarket]})
                    </td>
                    <td>
                      {yPct.toFixed(1)}% · {b.bagsBroken} bol. rotas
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
                          onClick={() =>
                            onAuditRecord('batch', b.id, 'aprobado', noteDrafts[b.id])
                          }
                        >
                          <CheckCircle2 size={14} /> Aprobar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
