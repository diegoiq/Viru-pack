import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Package,
  Send,
  ShieldCheck,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import {
  type AppState,
  type AuditStatus,
  HUMIDITY_LABELS,
  MARKET_LABELS,
  WOOD_TYPE_LABELS,
} from '../types/domain';
import type {
  StockSummary,
  SystemAlert,
  YieldMetrics,
} from '../services/calculations';
import { exportBatchesAsCsv, exportStateAsJson } from '../services/storage';

interface Props {
  state: AppState;
  stock: StockSummary;
  yields: YieldMetrics;
  alerts: SystemAlert[];
  onAuditRecord: (
    kind: 'reception' | 'batch' | 'dispatch',
    id: string,
    status: AuditStatus,
    note?: string
  ) => void;
  onAddDirective: (message: string, priority: 'normal' | 'urgente') => void;
}

export const EmployerDashboard: React.FC<Props> = ({
  state,
  stock,
  yields,
  alerts,
  onAuditRecord,
  onAddDirective,
}) => {
  const [directiveMsg, setDirectiveMsg] = useState('');
  const [directivePriority, setDirectivePriority] = useState<'normal' | 'urgente'>(
    'normal'
  );
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const handleSendDirective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveMsg.trim()) return;
    onAddDirective(directiveMsg.trim(), directivePriority);
    setDirectiveMsg('');
  };

  const supplierName = (id: string) =>
    state.suppliers.find((s) => s.id === id)?.name || 'Proveedor local';

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Tablero de Control — Empleador</h2>
          <p>
            Visión integral de galpón, prensa hidráulica, estiba y trazabilidad con tus operarios.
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

      {/* KPIs principales */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            Viruta en Galpón <Warehouse size={16} />
          </div>
          <div className="kpi-value">{Math.round(stock.rawStockKg)} kg</div>
          <div className="kpi-sub">
            ~{stock.rawStockM3.toFixed(1)} m³ sueltos · Rinde ~
            {yields.estimatedPackagesFromCurrentRaw} paq.
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Bolsas Termocontraíbles <Package size={16} />
          </div>
          <div className="kpi-value">{stock.bagsStock} u.</div>
          <div className="kpi-sub">
            Rotura histórica: {yields.bagLossPct.toFixed(1)}% · Cuello:{' '}
            <strong>{yields.bottleneck}</strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Pallets Listos / Stock <ShieldCheck size={16} />
          </div>
          <div className="kpi-value">
            {stock.palletsStowedCount} pallets
          </div>
          <div className="kpi-sub">
            +{stock.palletsBuildingCount} armando · {stock.packagesOnActivePallets + stock.loosePackagesStock} paq. totales
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Rendimiento Físico <TrendingUp size={16} />
          </div>
          <div className="kpi-value">{yields.physicalYieldPct.toFixed(1)}%</div>
          <div className="kpi-sub">
            Merma {yields.wastePct.toFixed(1)}% · {yields.avgPackagesPerHour.toFixed(1)} paq/hora
          </div>
        </div>
      </div>

      {/* Comunicación Empleador -> Operario */}
      <div className="card">
        <h3 className="card-title">
          <Send size={18} /> Enviar Indicación / Consigna al Turno
        </h3>
        <form
          onSubmit={handleSendDirective}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}
        >
          <div className="field" style={{ flex: '1 1 280px' }}>
            <label>Mensaje para los operarios del galpón</label>
            <input
              type="text"
              value={directiveMsg}
              onChange={(e) => setDirectiveMsg(e.target.value)}
              placeholder="Ej: Hoy priorizar paquetes de 20 kg para Haras; revisar teflón de selladora..."
            />
          </div>
          <div className="field" style={{ width: 140 }}>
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
        </form>
        {state.directives.length > 0 && (
          <div style={{ marginTop: 12, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Última consigna: &quot;{state.directives[0].message}&quot; —{' '}
            {state.directives[0].acknowledgedBy ? (
              <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                Confirmada por {state.directives[0].acknowledgedBy}
              </span>
            ) : (
              <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
                Pendiente de lectura en galpón
              </span>
            )}
          </div>
        )}
      </div>

      {/* Auditoría de Lotes de Prensado */}
      <div className="card">
        <h3 className="card-title">
          <ClipboardList size={18} /> Control de Lotes de Prensado (Empleado ↔ Empleador)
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
                <th>Acción Empleador</th>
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
                      {b.downtimeMinutes > 0 && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--warning)' }}>
                          Parada: {b.downtimeMinutes} min ({b.downtimeReason || 'sin detalle'})
                        </div>
                      )}
                      {b.employerNote && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--info)' }}>
                          Nota: {b.employerNote}
                        </div>
                      )}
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
                            width: 110,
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
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() =>
                            onAuditRecord('batch', b.id, 'observado', noteDrafts[b.id])
                          }
                        >
                          Observar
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

      {/* Auditoría de Ingresos al Galpón */}
      <div className="card">
        <h3 className="card-title">Ingresos de Viruta al Galpón</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Operario</th>
                <th>Volumen / Peso</th>
                <th>Humedad</th>
                <th>Estado</th>
                <th>Revisión</th>
              </tr>
            </thead>
            <tbody>
              {state.receptions.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.timestamp).toLocaleDateString('es-AR')}</td>
                  <td>{supplierName(r.supplierId)}</td>
                  <td>{r.operatorName}</td>
                  <td>
                    {r.volumeM3} m³ · <strong>{r.estimatedKg} kg</strong>
                  </td>
                  <td>
                    <span className={`badge ${r.humidity}`}>
                      {HUMIDITY_LABELS[r.humidity]}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${r.auditStatus}`}>{r.auditStatus}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => onAuditRecord('reception', r.id, 'aprobado')}
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => onAuditRecord('reception', r.id, 'observado')}
                      >
                        Observar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
