import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Factory,
  MessageSquareWarning,
  PackageCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import {
  type AppState,
  type AppUser,
  type PressBatch,
  type ShiftType,
} from '../types/domain';
import { getConfiguredPackageWeightRange } from '../services/calculations';
import { useToast } from './ToastNotification';

interface Props {
  state: AppState;
  currentUser: AppUser;
  onAddBatch: (b: PressBatch) => void;
  onAckDirective: (directiveId: string, operatorName: string) => void;
}

export const OperatorWorkflow: React.FC<Props> = ({
  state,
  currentUser,
  onAddBatch,
  onAckDirective,
}) => {
  const { notify } = useToast();
  const operatorName = currentUser.name;
  const isManagerView = currentUser.role === 'gerente';
  const { minKg, maxKg, avgKg } = getConfiguredPackageWeightRange(state);

  const [shift, setShift] = useState<ShiftType>('mañana');
  const [packagesProduced, setPackagesProduced] = useState('');
  const [bagsBroken, setBagsBroken] = useState('0');
  const [hasMachineIssue, setHasMachineIssue] = useState(false);
  const [machineIssueDetail, setMachineIssueDetail] = useState('');

  const submitBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = Math.max(0, Math.round(Number(packagesProduced) || 0));
    const broken = Math.max(0, Math.round(Number(bagsBroken) || 0));

    if (prod <= 0 && !hasMachineIssue) {
      notify('Error: ingresá la cantidad de paquetes realizados.', 'error');
      return;
    }
    if (hasMachineIssue && !machineIssueDetail.trim()) {
      notify('Error: describí brevemente qué le pasó a la máquina.', 'error');
      return;
    }

    const deductedRawKg = Math.round(prod * avgKg);

    const batch: PressBatch = {
      id: 'bat-' + Date.now(),
      timestamp: new Date().toISOString(),
      shift,
      operatorName,
      woodType: 'pino',
      packageFormat: 'compacto_15kg',
      targetMarket: 'mixto',
      packagesProduced: prod,
      avgWeightKg: avgKg,
      bagsUsed: prod + broken,
      bagsBroken: broken,
      rawKgConsumed: deductedRawKg,
      machineHours: 0,
      downtimeMinutes: 0,
      downtimeReason: hasMachineIssue ? machineIssueDetail.trim() : '',
      machineIssue: hasMachineIssue,
      machineIssueDetail: hasMachineIssue
        ? machineIssueDetail.trim()
        : undefined,
      notes: hasMachineIssue
        ? `Novedad máquina: ${machineIssueDetail.trim()}`
        : '',
      auditStatus: 'pendiente',
      paymentStatus: 'pendiente',
    };

    onAddBatch(batch);
    setPackagesProduced('');
    setBagsBroken('0');
    setHasMachineIssue(false);
    setMachineIssueDetail('');
    notify(
      hasMachineIssue
        ? `Guardado: ${prod} paquete(s) confirmados y reporte de máquina enviado.`
        : `Guardado: ${prod} paquetes confirmados correctamente.`,
      'success'
    );
  };

  const pendingDirectives = state.directives.filter((d) => !d.acknowledgedAt);

  const visibleBatches = isManagerView
    ? state.batches
    : state.batches.filter((b) => b.operatorName === operatorName);

  const todayIso = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  })();

  const todayPackages = visibleBatches
    .filter((b) => {
      const d = new Date(b.timestamp);
      const localStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(d.getDate()).padStart(2, '0')}`;
      return localStr === todayIso;
    })
    .reduce((s, b) => s + b.packagesProduced, 0);

  const unpaidPackages = visibleBatches
    .filter((b) => (b.paymentStatus || 'pendiente') === 'pendiente')
    .reduce((s, b) => s + b.packagesProduced, 0);

  const paidPackages = visibleBatches
    .filter((b) => b.paymentStatus === 'pagado')
    .reduce((s, b) => s + b.packagesProduced, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Operario: {operatorName}</h2>
          <p>
            Confirmación de paquetes cerrados ({minKg} a {maxKg} kg), bolsas
            rotas, estado de máquina y resumen de paquetes pagos e impagos.
          </p>
        </div>
      </div>

      {pendingDirectives.length > 0 && (
        <div className="alerts-stack">
          {pendingDirectives.map((dir) => (
            <div
              key={dir.id}
              className={`alert ${
                dir.priority === 'urgente' ? 'warning' : 'info'
              }`}
              style={{
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'flex-start',
                }}
              >
                <MessageSquareWarning
                  size={20}
                  style={{ flexShrink: 0, marginTop: 2 }}
                />
                <div>
                  <strong>
                    Indicación ({dir.priority.toUpperCase()}):
                  </strong>{' '}
                  {dir.message}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  onAckDirective(dir.id, operatorName);
                  notify(
                    'Confirmado: indicación marcada como leída.',
                    'success'
                  );
                }}
              >
                <CheckCircle2 size={15} /> Entendido
              </button>
            </div>
          ))}
        </div>
      )}

      {/* RESUMEN DE PAQUETES PAGOS E IMPAGOS DEL OPERARIO */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            {isManagerView ? 'Paquetes Planta Hoy' : 'Mis Paquetes Hoy'}{' '}
            <Factory size={16} />
          </div>
          <div className="kpi-value">{todayPackages} paq.</div>
          <div className="kpi-sub">
            Cerrados en rango ({minKg} a {maxKg} kg)
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#fffaeb' }}>
          <div className="kpi-label">
            Paquetes Impagos <Wallet size={16} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--warning)' }}>
            {unpaidPackages} paq.
          </div>
          <div className="kpi-sub">Pendientes de liquidación</div>
        </div>

        <div className="kpi-card" style={{ background: '#ecfdf3' }}>
          <div className="kpi-label">
            Paquetes Pagos <PackageCheck size={16} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {paidPackages} paq.
          </div>
          <div className="kpi-sub">Ya abonados</div>
        </div>
      </div>

      {/* FORMULARIO ÚNICO DE TAREA DEL OPERARIO */}
      <div className="card">
        <h3 className="card-title">
          <Factory size={20} /> Confirmar Paquetes Realizados
        </h3>
        <form onSubmit={submitBatch} className="form-stack">
          <div className="form-grid">
            <div className="field">
              <label>Turno</label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as ShiftType)}
              >
                <option value="mañana">Turno Mañana</option>
                <option value="tarde">Turno Tarde</option>
              </select>
            </div>

            <div className="field">
              <label>
                Cantidad de paquetes hechos ({minKg} a {maxKg} kg)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={packagesProduced}
                onChange={(e) => setPackagesProduced(e.target.value)}
                placeholder="Ej: 45"
                required={!hasMachineIssue}
              />
            </div>

            <div className="field">
              <label>¿Se rompieron bolsas? (cantidad)</label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={bagsBroken}
                onChange={(e) => setBagsBroken(e.target.value)}
              />
            </div>
          </div>

          {/* ESTADO / NOVEDAD DE LA MÁQUINA */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 10,
              background: hasMachineIssue ? '#fffafa' : '#f8faf8',
              border: `1px solid ${
                hasMachineIssue ? '#fecdca' : 'var(--border)'
              }`,
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '0.92rem',
              }}
            >
              <input
                type="checkbox"
                checked={hasMachineIssue}
                onChange={(e) => setHasMachineIssue(e.target.checked)}
                style={{
                  width: 18,
                  height: 18,
                  accentColor: 'var(--danger)',
                }}
              />
              <Wrench size={17} />
              ¿A la máquina le pasó algo? (marcar si hubo falla o problema)
            </label>

            {hasMachineIssue && (
              <div className="field" style={{ marginTop: 10 }}>
                <label style={{ color: 'var(--danger)' }}>
                  <AlertTriangle
                    size={14}
                    style={{ verticalAlign: 'middle', marginRight: 4 }}
                  />
                  Contanos qué le pasó a la máquina
                </label>
                <input
                  type="text"
                  value={machineIssueDetail}
                  onChange={(e) => setMachineIssueDetail(e.target.value)}
                  placeholder="Ej: Falla en resistencia selladora, pérdida de aceite, ruido en pistón..."
                  required
                />
              </div>
            )}
          </div>

          <div>
            <button type="submit" className="btn btn-primary btn-block-mobile">
              <CheckCircle2 size={17} /> Confirmar Paquetes Realizados
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
