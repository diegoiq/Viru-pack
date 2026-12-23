import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  Database,
  Factory,
  Lock,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Warehouse,
} from 'lucide-react';
import {
  type AppState,
  HUMIDITY_LABELS,
  type SystemHealthReport,
  WOOD_TYPE_LABELS,
} from '../types/domain';
import {
  type ReceptionOverview,
  type StockSummary,
  type SystemAlert,
  type YieldMetrics,
} from '../services/calculations';
import { fetchSystemHealth } from '../services/auth';

interface Props {
  state: AppState;
  stock: StockSummary;
  receptionOverview: ReceptionOverview;
  yields: YieldMetrics;
  alerts: SystemAlert[];
  isOnline: boolean;
  lastSyncedAt: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CreatorAdminPanel: React.FC<Props> = ({
  state,
  stock,
  receptionOverview,
  yields,
  alerts,
  isOnline,
  lastSyncedAt,
}) => {
  const [health, setHealth] = useState<SystemHealthReport | null>(null);
  const [loadingHealth, setLoadingHealth] = useState<boolean>(true);

  const loadHealth = useCallback(async () => {
    setLoadingHealth(true);
    const data = await fetchSystemHealth();
    setHealth(data);
    setLoadingHealth(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadHealth();
    }, 10);
    return () => window.clearTimeout(t);
  }, [loadHealth]);

  const supplierName = (id: string) =>
    state.suppliers.find((s) => s.id === id)?.name || 'Proveedor local';

  const totalMachineHours = state.batches.reduce(
    (s, b) => s + (b.machineHours || 0),
    0
  );
  const totalDowntimeMin = state.batches.reduce(
    (s, b) => s + (b.downtimeMinutes || 0),
    0
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Panel Admin Técnico (Creador) — Solo Lectura</h2>
          <p>
            Monitoreo de funcionamiento, sincronización y cantidades físicas de materia prima y producción. Sin acceso a dinero, precios ni bancos.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="badge aprobado" style={{ padding: '6px 10px' }}>
            <Lock size={13} /> Privacidad Financiera Activa (Cero $)
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void loadHealth()}
            disabled={loadingHealth}
          >
            <RefreshCw size={14} /> Refrescar Salud
          </button>
        </div>
      </div>

      {/* SALUD DEL SISTEMA */}
      <div className="kpi-grid">
        <div className="kpi-card" style={{ background: '#eff8ff' }}>
          <div className="kpi-label">
            Estado del Servidor y Sync <Activity size={16} />
          </div>
          <div className="kpi-value">
            {isOnline ? 'Operativo' : 'Sin conexión'}
          </div>
          <div className="kpi-sub">
            Revisión: #{health?.revision ?? '-'} · Última sync:{' '}
            {lastSyncedAt || (health?.updatedAt ? new Date(health.updatedAt).toLocaleTimeString('es-AR') : '-')}
          </div>
        </div>

        <div
          className="kpi-card"
          style={{
            background:
              health && !health.auditIntegrity.valid ? '#fef3f2' : '#ecfdf3',
          }}
        >
          <div className="kpi-label">
            Cadena Cifrada Auditoría <ShieldCheck size={16} />
          </div>
          <div
            className="kpi-value"
            style={{
              color:
                health && !health.auditIntegrity.valid
                  ? 'var(--danger)'
                  : 'var(--success)',
            }}
          >
            {health
              ? health.auditIntegrity.valid
                ? 'Intacta'
                : `Alerta #${health.auditIntegrity.tamperedAtSeq}`
              : loadingHealth
              ? 'Verificando...'
              : 'Sin datos'}
          </div>
          <div className="kpi-sub">
            {health
              ? `${health.auditIntegrity.totalEntries} eventos sellados · Hash ${health.auditIntegrity.headHash.slice(0, 12)}...`
              : 'Verificación HMAC-SHA256'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Base de Datos y Disco <Database size={16} />
          </div>
          <div className="kpi-value">
            {health ? formatBytes(health.storage.stateFileBytes) : '-'}
          </div>
          <div className="kpi-sub">
            Log auditoría:{' '}
            {health ? formatBytes(health.storage.auditLogBytes) : '-'} · Secretos:{' '}
            {health?.storage.authSecretsConfigured ? 'Cifrados' : 'Pendiente'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Perfiles y Recuperación <Lock size={16} />
          </div>
          <div className="kpi-value">
            {health
              ? Object.values(health.usersByRole).reduce(
                  (s, r) => s + r.active,
                  0
                )
              : state.users.filter((u) => u.active).length}{' '}
            activos
          </div>
          <div className="kpi-sub">
            Códigos respaldo Gerente:{' '}
            {health
              ? `${health.recoveryCodes.remaining}/${health.recoveryCodes.total}`
              : '-'}
          </div>
        </div>
      </div>

      {/* ALERTAS OPERATIVAS Y DE MÁQUINA */}
      {alerts.length > 0 && (
        <div className="card">
          <h3 className="card-title">
            <AlertTriangle size={18} /> Alertas Técnicas y Operativas
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {alerts.map((al) => (
              <div key={al.id} className={`alert ${al.level}`}>
                <div>
                  <strong>{al.title}</strong>
                  <div style={{ fontSize: '0.84rem' }}>{al.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CANTIDADES FÍSICAS DE MATERIA PRIMA Y PRODUCCIÓN (SIN DINERO) */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            Stock Viruta en Galpón <Warehouse size={16} />
          </div>
          <div className="kpi-value">
            {Math.round(stock.rawStockKg).toLocaleString('es-AR')} kg
          </div>
          <div className="kpi-sub">
            {(stock.rawStockKg / 1000).toFixed(2)} tn · ~
            {stock.rawStockM3.toFixed(1)} m³ de viruta disponible
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Viruta Recibida vs. Usada <Package size={16} />
          </div>
          <div className="kpi-value">
            {Math.round(stock.rawReceivedKg).toLocaleString('es-AR')} kg
          </div>
          <div className="kpi-sub">
            Consumido en prensa:{' '}
            {Math.round(stock.rawConsumedKg).toLocaleString('es-AR')} kg en{' '}
            {state.receptions.length} ingreso(s)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Stock de Bolsas <Boxes size={16} />
          </div>
          <div className="kpi-value">{stock.bagsStock} u.</div>
          <div className="kpi-sub">
            Compradas: {stock.bagsPurchased} u. · Usadas: {stock.bagsConsumed}{' '}
            u. · Rotura: {yields.bagLossPct.toFixed(1)}%
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Producción Prensa <Factory size={16} />
          </div>
          <div className="kpi-value">{stock.totalPackagesProduced} paq.</div>
          <div className="kpi-sub">
            Rendimiento: {yields.physicalYieldPct.toFixed(1)}% ·{' '}
            {totalMachineHours.toFixed(1)} hs máq. ({totalDowntimeMin} min
            parada)
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#fff9ed' }}>
          <div className="kpi-label">
            Stock Producto + Reventa <ShoppingBag size={16} />
          </div>
          <div className="kpi-value">
            {stock.packagesOnActivePallets +
              stock.loosePackagesStock +
              stock.resalePackagesStock}{' '}
            paq.
          </div>
          <div className="kpi-sub">
            Propios: {stock.packagesOnActivePallets} pal. +{' '}
            {stock.loosePackagesStock} sueltos · Reventa:{' '}
            {stock.resalePackagesStock} u.
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#eff8ff' }}>
          <div className="kpi-label">
            Salidas Físicas <Send size={16} />
          </div>
          <div className="kpi-value">{stock.packagesDispatched} paq.</div>
          <div className="kpi-sub">
            ~{Math.round(stock.dispatchedKg).toLocaleString('es-AR')} kg en{' '}
            {state.dispatches.length} despacho(s) ·{' '}
            {stock.palletsDispatchedCount} pallet(s)
          </div>
        </div>
      </div>

      {/* TABLA FÍSICA DE INGRESOS DE VIRUTA (CERO IMPORTES) */}
      <div className="card">
        <h3 className="card-title">
          <Warehouse size={18} /> Ingresos Físicos de Materia Prima (
          {receptionOverview.balances.length})
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Madera / Humedad</th>
                <th>Ingresado</th>
                <th>Consumido</th>
                <th>Saldo Físico</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {receptionOverview.balances.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--text-muted)' }}>
                    Sin ingresos registrados aún.
                  </td>
                </tr>
              ) : (
                receptionOverview.balances.slice(0, 25).map((b) => {
                  const r = b.reception;
                  return (
                    <tr key={r.id}>
                      <td>
                        {new Date(r.timestamp).toLocaleDateString('es-AR')}
                      </td>
                      <td>{supplierName(r.supplierId)}</td>
                      <td>
                        {WOOD_TYPE_LABELS[r.woodType]} ·{' '}
                        {HUMIDITY_LABELS[r.humidity]}
                      </td>
                      <td>
                        <strong>
                          {Math.round(b.initialKg).toLocaleString('es-AR')} kg
                        </strong>{' '}
                        ({b.initialTons.toFixed(2)} tn)
                      </td>
                      <td>-{Math.round(b.consumedKg).toLocaleString('es-AR')} kg</td>
                      <td>
                        <strong>
                          {Math.round(b.remainingKg).toLocaleString('es-AR')} kg
                        </strong>
                      </td>
                      <td>
                        <span className={`badge ${r.auditStatus}`}>
                          {b.consumptionStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* LOTES DE PRENSA Y DESPACHOS FÍSICOS (CERO DINERO) */}
      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">
            <Factory size={18} /> Últimos Lotes de Prensado ({state.batches.length})
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha / Turno</th>
                  <th>Operario</th>
                  <th>Paquetes</th>
                  <th>Viruta Usada</th>
                  <th>Máquina</th>
                </tr>
              </thead>
              <tbody>
                {state.batches.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                      Sin lotes registrados aún.
                    </td>
                  </tr>
                ) : (
                  state.batches.slice(0, 15).map((b) => (
                    <tr key={b.id}>
                      <td>
                        {new Date(b.timestamp).toLocaleDateString('es-AR')} (
                        {b.shift})
                      </td>
                      <td>{b.operatorName}</td>
                      <td>
                        <strong>{b.packagesProduced} paq.</strong> ×{' '}
                        {b.avgWeightKg} kg
                      </td>
                      <td>
                        -{Math.round(b.rawKgConsumed).toLocaleString('es-AR')} kg
                      </td>
                      <td>
                        {b.machineIssue ? (
                          <span className="badge observado">Con novedad</span>
                        ) : (
                          <span className="badge aprobado">OK</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">
            <Send size={18} /> Últimos Despachos Físicos ({state.dispatches.length})
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Destino</th>
                  <th>Cantidades</th>
                  <th>Kg Aprox.</th>
                  <th>Control</th>
                </tr>
              </thead>
              <tbody>
                {state.dispatches.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                      Sin despachos registrados aún.
                    </td>
                  </tr>
                ) : (
                  state.dispatches.slice(0, 15).map((d) => (
                    <tr key={d.id}>
                      <td>
                        {new Date(d.timestamp).toLocaleDateString('es-AR')}
                      </td>
                      <td>{d.clientName}</td>
                      <td>
                        <strong>{d.totalPackages} paq.</strong>
                        {(d.resalePackagesCount || 0) > 0 && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            Incluye {d.resalePackagesCount} reventa
                          </div>
                        )}
                      </td>
                      <td>~{d.totalKg.toLocaleString('es-AR')} kg</td>
                      <td>
                        <span
                          className={`badge ${
                            d.dispatchVerified ? 'aprobado' : 'pendiente'
                          }`}
                        >
                          {d.dispatchVerified ? 'Verificado' : 'Pendiente'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
