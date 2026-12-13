import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Boxes,
  Calculator,
  ClipboardCheck,
  Download,
  Factory,
  LayoutDashboard,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  type AppConfig,
  type AppState,
  type AppUser,
  type AuditStatus,
  type BagStockMovement,
  type DispatchRecord,
  type OperatingExpense,
  type PalletRecord,
  type PressBatch,
  type PressChecklist,
  type QualitySampling,
  ROLE_LABELS,
  type ShavingReception,
  type ShiftClosureVerification,
  type Supplier,
} from './types/domain';
import {
  createInitialState,
  loadAppState,
  saveAppState,
} from './services/storage';
import {
  calculateFinancialKPIs,
  calculateStockSummary,
  calculateSupplierPerformance,
  calculateYieldMetrics,
  generateSystemAlerts,
} from './services/calculations';
import { fetchMisionesWeather } from './services/weather';
import { OperatorWorkflow } from './components/OperatorWorkflow';
import { SupervisorPanel } from './components/SupervisorPanel';
import { EmployerDashboard } from './components/EmployerDashboard';
import { YieldEstimator } from './components/YieldEstimator';
import { StockAndPallets } from './components/StockAndPallets';
import { GuideAndSettings } from './components/GuideAndSettings';

type TabKey =
  | 'operacion'
  | 'supervisor'
  | 'gerencia'
  | 'rendimientos'
  | 'stock'
  | 'organizacion';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [currentUserId, setCurrentUserId] = useState<string>(
    () => state.users[0]?.id || 'usr-op1'
  );
  const currentUser =
    state.users.find((u) => u.id === currentUserId) || state.users[0];
  const role = currentUser.role;

  const [tab, setTab] = useState<TabKey>('operacion');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Modal de acceso individual (Usuario + PIN)
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [selectedLoginUserId, setSelectedLoginUserId] = useState(currentUser.id);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const stock = useMemo(() => calculateStockSummary(state), [state]);
  const yields = useMemo(
    () => calculateYieldMetrics(state, stock),
    [state, stock]
  );
  const financials = useMemo(
    () => calculateFinancialKPIs(state, stock),
    [state, stock]
  );
  const suppliersPerf = useMemo(
    () => calculateSupplierPerformance(state),
    [state]
  );
  const alerts = useMemo(
    () => generateSystemAlerts(state, stock, yields),
    [state, stock, yields]
  );

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const openLoginModal = () => {
    setSelectedLoginUserId(currentUser.id);
    setPinInput('');
    setPinError(false);
    setShowLoginModal(true);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetUser = state.users.find((u) => u.id === selectedLoginUserId);
    if (!targetUser) return;
    if (pinInput === targetUser.pin) {
      setCurrentUserId(targetUser.id);
      if (targetUser.role === 'operario') setTab('operacion');
      else if (targetUser.role === 'supervisor') setTab('supervisor');
      else setTab('gerencia');
      setShowLoginModal(false);
    } else {
      setPinError(true);
    }
  };

  // Mutaciones de estado
  const addReception = (r: ShavingReception) =>
    setState((s) => ({ ...s, receptions: [r, ...s.receptions] }));

  const promoteOreoToDry = (receptionId: string) =>
    setState((s) => ({
      ...s,
      receptions: s.receptions.map((r) =>
        r.id === receptionId
          ? { ...r, pileZone: 'seca_prensa', humidity: 'media' }
          : r
      ),
    }));

  const updateReceptionFinance = (
    id: string,
    costTotal: number,
    freightCost: number
  ) =>
    setState((s) => ({
      ...s,
      receptions: s.receptions.map((r) =>
        r.id === id ? { ...r, costTotal, freightCost } : r
      ),
    }));

  const updateDispatchFinance = (
    id: string,
    totalAmount: number,
    freightCost: number
  ) =>
    setState((s) => ({
      ...s,
      dispatches: s.dispatches.map((d) =>
        d.id === id ? { ...d, totalAmount, freightCost } : d
      ),
    }));

  const addExpense = (exp: OperatingExpense) =>
    setState((s) => ({ ...s, expenses: [exp, ...s.expenses] }));

  const refreshWeather = async (city: string) => {
    const snap = await fetchMisionesWeather(city);
    setState((s) => ({
      ...s,
      weather: snap,
      config: { ...s.config, weatherCity: city },
    }));
  };

  const setManualHumidity = (hr: number) =>
    setState((s) => ({
      ...s,
      weather: {
        ...s.weather,
        relativeHumidityPct: Math.min(100, Math.max(15, hr)),
        updatedAt: new Date().toISOString(),
        source: 'manual',
      },
    }));

  const addChecklist = (c: PressChecklist) =>
    setState((s) => ({ ...s, checklists: [c, ...s.checklists] }));

  const addBatch = (b: PressBatch) =>
    setState((s) => ({ ...s, batches: [b, ...s.batches] }));

  const addSampling = (smp: QualitySampling) =>
    setState((s) => ({ ...s, samplings: [smp, ...s.samplings] }));

  const addShiftClosure = (cls: ShiftClosureVerification) =>
    setState((s) => ({ ...s, shiftClosures: [cls, ...s.shiftClosures] }));

  const verifyDispatch = (dispatchId: string, supervisorName: string) =>
    setState((s) => ({
      ...s,
      dispatches: s.dispatches.map((d) =>
        d.id === dispatchId
          ? {
              ...d,
              dispatchVerified: true,
              verifiedBySupervisor: supervisorName,
              verifiedAt: new Date().toISOString(),
            }
          : d
      ),
    }));

  const addPallet = (p: PalletRecord) =>
    setState((s) => ({ ...s, pallets: [p, ...s.pallets] }));

  const updatePalletCount = (
    palletId: string,
    delta: number,
    closePallet?: boolean
  ) => {
    setState((s) => ({
      ...s,
      pallets: s.pallets.map((p) => {
        if (p.id !== palletId) return p;
        const nextCount = Math.min(
          p.maxCapacity,
          Math.max(0, p.packagesCount + delta)
        );
        const shouldClose = closePallet || nextCount >= p.maxCapacity;
        return {
          ...p,
          packagesCount: nextCount,
          status: shouldClose ? 'estibado' : 'armando',
        };
      }),
    }));
  };

  const addDispatch = (d: DispatchRecord) => {
    setState((s) => ({
      ...s,
      dispatches: [d, ...s.dispatches],
      pallets: s.pallets.map((p) =>
        d.palletIds.includes(p.id) ? { ...p, status: 'despachado' } : p
      ),
    }));
  };

  const ackDirective = (directiveId: string, operatorName: string) => {
    setState((s) => ({
      ...s,
      directives: s.directives.map((d) =>
        d.id === directiveId
          ? {
              ...d,
              acknowledgedBy: operatorName,
              acknowledgedAt: new Date().toISOString(),
            }
          : d
      ),
    }));
  };

  const auditRecord = (
    kind: 'reception' | 'batch' | 'dispatch',
    id: string,
    status: AuditStatus,
    note?: string
  ) => {
    setState((s) => {
      if (kind === 'reception') {
        return {
          ...s,
          receptions: s.receptions.map((r) =>
            r.id === id
              ? { ...r, auditStatus: status, employerNote: note || r.employerNote }
              : r
          ),
        };
      }
      if (kind === 'batch') {
        return {
          ...s,
          batches: s.batches.map((b) =>
            b.id === id
              ? { ...b, auditStatus: status, employerNote: note || b.employerNote }
              : b
          ),
        };
      }
      return {
        ...s,
        dispatches: s.dispatches.map((d) =>
          d.id === id
            ? { ...d, auditStatus: status, employerNote: note || d.employerNote }
            : d
        ),
      };
    });
  };

  const addDirective = (message: string, priority: 'normal' | 'urgente') => {
    setState((s) => ({
      ...s,
      directives: [
        {
          id: 'dir-' + Date.now(),
          timestamp: new Date().toISOString(),
          message,
          priority,
        },
        ...s.directives,
      ],
    }));
  };

  const addBagMovement = (m: BagStockMovement) =>
    setState((s) => ({ ...s, bagMovements: [m, ...s.bagMovements] }));

  const updateConfig = (cfg: AppConfig) =>
    setState((s) => ({ ...s, config: cfg }));

  const addUser = (u: AppUser) =>
    setState((s) => ({ ...s, users: [...s.users, u] }));

  const addSupplier = (sup: Supplier) =>
    setState((s) => ({ ...s, suppliers: [...s.suppliers, sup] }));

  const resetDemo = () => {
    const fresh = createInitialState();
    setState(fresh);
  };

  const selectedLoginUser = state.users.find((u) => u.id === selectedLoginUserId);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">
            <Factory size={21} />
          </div>
          <div>
            <h1>{state.config.companyName}</h1>
            <small>{state.config.location} · Colchón Sanitario</small>
          </div>
        </div>

        <div className="topbar-actions">
          <span className={`status-pill ${isOnline ? '' : 'offline'}`}>
            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            {isOnline ? 'En línea (PWA)' : 'Sin conexión'}
          </span>

          {installPrompt && (
            <button
              type="button"
              className="install-btn"
              onClick={handleInstallClick}
            >
              <Download size={14} /> Instalar App
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm"
            style={{ background: '#fff', color: 'var(--primary)' }}
            onClick={openLoginModal}
          >
            <UserCheck size={15} />
            {currentUser.name} ({ROLE_LABELS[role]})
          </button>
        </div>
      </header>

      <nav className="nav-tabs">
        {(role === 'operario' || role === 'gerente') && (
          <button
            type="button"
            className={`nav-tab ${tab === 'operacion' ? 'active' : ''}`}
            onClick={() => setTab('operacion')}
          >
            <Factory size={16} /> Operario (Planta)
          </button>
        )}

        {(role === 'supervisor' || role === 'gerente') && (
          <button
            type="button"
            className={`nav-tab ${tab === 'supervisor' ? 'active' : ''}`}
            onClick={() => setTab('supervisor')}
          >
            <ClipboardCheck size={16} /> Supervisor
          </button>
        )}

        {role === 'gerente' && (
          <button
            type="button"
            className={`nav-tab ${tab === 'gerencia' ? 'active' : ''}`}
            onClick={() => setTab('gerencia')}
          >
            <LayoutDashboard size={16} /> Gerencia (KPIs y Costos)
          </button>
        )}

        <button
          type="button"
          className={`nav-tab ${tab === 'stock' ? 'active' : ''}`}
          onClick={() => setTab('stock')}
        >
          <Boxes size={16} /> Stock y Pallets
        </button>

        {role === 'gerente' && (
          <button
            type="button"
            className={`nav-tab ${tab === 'rendimientos' ? 'active' : ''}`}
            onClick={() => setTab('rendimientos')}
          >
            <Calculator size={16} /> Rendimientos
          </button>
        )}

        {role === 'gerente' && (
          <button
            type="button"
            className={`nav-tab ${tab === 'organizacion' ? 'active' : ''}`}
            onClick={() => setTab('organizacion')}
          >
            <BookOpen size={16} /> Usuarios y Ajustes
          </button>
        )}
      </nav>

      <main className="main-content">
        {tab === 'operacion' && (
          <OperatorWorkflow
            state={state}
            currentUser={currentUser}
            stock={stock}
            onAddReception={addReception}
            onPromoteOreoToDry={promoteOreoToDry}
            onAddBatch={addBatch}
            onAddPallet={addPallet}
            onUpdatePalletCount={updatePalletCount}
            onAddDispatch={addDispatch}
            onAckDirective={ackDirective}
          />
        )}

        {tab === 'supervisor' && (
          <SupervisorPanel
            state={state}
            currentUser={currentUser}
            onAddChecklist={addChecklist}
            onAddSampling={addSampling}
            onAddShiftClosure={addShiftClosure}
            onVerifyDispatch={verifyDispatch}
          />
        )}

        {tab === 'gerencia' && (
          <EmployerDashboard
            state={state}
            stock={stock}
            yields={yields}
            financials={financials}
            alerts={alerts}
            onAuditRecord={auditRecord}
            onUpdateReceptionFinance={updateReceptionFinance}
            onUpdateDispatchFinance={updateDispatchFinance}
            onAddExpense={addExpense}
            onAddDirective={addDirective}
            onRefreshWeather={refreshWeather}
            onManualHumidity={setManualHumidity}
          />
        )}

        {tab === 'rendimientos' && (
          <YieldEstimator
            state={state}
            stock={stock}
            yields={yields}
            suppliersPerf={suppliersPerf}
          />
        )}

        {tab === 'stock' && (
          <StockAndPallets
            state={state}
            stock={stock}
            role={role}
            onAddBagMovement={addBagMovement}
          />
        )}

        {tab === 'organizacion' && (
          <GuideAndSettings
            state={state}
            onUpdateConfig={updateConfig}
            onAddUser={addUser}
            onAddSupplier={addSupplier}
            onResetDemo={resetDemo}
          />
        )}
      </main>

      {showLoginModal && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              Acceso Individual a la App
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Elegí tu usuario e ingresá tu PIN personal.
            </p>
            <form onSubmit={handleLoginSubmit}>
              <div className="field" style={{ marginBottom: 10 }}>
                <label>Usuario</label>
                <select
                  value={selectedLoginUserId}
                  onChange={(e) => {
                    setSelectedLoginUserId(e.target.value);
                    setPinError(false);
                  }}
                >
                  {state.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — {ROLE_LABELS[u.role]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>PIN personal</label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="****"
                />
              </div>
              {selectedLoginUser && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  PIN de prueba para {selectedLoginUser.name}:{' '}
                  <strong>{selectedLoginUser.pin}</strong>
                </div>
              )}
              {pinError && (
                <div
                  style={{
                    color: 'var(--danger)',
                    fontSize: '0.84rem',
                    marginTop: 6,
                  }}
                >
                  PIN incorrecto.
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  justifyContent: 'flex-end',
                  marginTop: 14,
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowLoginModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Ingresar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
