import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Boxes,
  Calculator,
  Download,
  Factory,
  HardHat,
  LayoutDashboard,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  AppConfig,
  AppState,
  AuditStatus,
  BagStockMovement,
  DispatchRecord,
  OperatingExpense,
  PalletRecord,
  PressBatch,
  PressChecklist,
  Role,
  ShavingReception,
  Supplier,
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
import { EmployerDashboard } from './components/EmployerDashboard';
import { YieldEstimator } from './components/YieldEstimator';
import { StockAndPallets } from './components/StockAndPallets';
import { GuideAndSettings } from './components/GuideAndSettings';

type TabKey = 'operacion' | 'tablero' | 'rendimientos' | 'stock' | 'organizacion';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [role, setRole] = useState<Role>('operario');
  const [tab, setTab] = useState<TabKey>('operacion');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Modal de PIN para Empleador
  const [showPinModal, setShowPinModal] = useState(false);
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

  const switchRole = (target: Role) => {
    if (target === role) return;
    if (target === 'empleador') {
      setPinInput('');
      setPinError(false);
      setShowPinModal(true);
    } else {
      setRole('operario');
      setTab('operacion');
    }
  };

  const verifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === state.config.employerPin) {
      setRole('empleador');
      setTab('tablero');
      setShowPinModal(false);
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
        r.id === receptionId ? { ...r, pileZone: 'seca_prensa', humidity: 'media' } : r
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
            r.id === id ? { ...r, auditStatus: status, employerNote: note || r.employerNote } : r
          ),
        };
      }
      if (kind === 'batch') {
        return {
          ...s,
          batches: s.batches.map((b) =>
            b.id === id ? { ...b, auditStatus: status, employerNote: note || b.employerNote } : b
          ),
        };
      }
      return {
        ...s,
        dispatches: s.dispatches.map((d) =>
          d.id === id ? { ...d, auditStatus: status, employerNote: note || d.employerNote } : d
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

  const addSupplier = (sup: Supplier) =>
    setState((s) => ({ ...s, suppliers: [...s.suppliers, sup] }));

  const resetDemo = () => {
    const fresh = createInitialState();
    setState(fresh);
  };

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
            {isOnline ? 'En línea (PWA)' : 'Sin conexión (Local)'}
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

          <div className="role-switch" role="group" aria-label="Selector de rol">
            <button
              type="button"
              className={`role-btn ${role === 'operario' ? 'active' : ''}`}
              onClick={() => switchRole('operario')}
            >
              <HardHat size={15} /> Operario
            </button>
            <button
              type="button"
              className={`role-btn ${role === 'empleador' ? 'active' : ''}`}
              onClick={() => switchRole('empleador')}
            >
              <ShieldCheck size={15} /> Empleador
            </button>
          </div>
        </div>
      </header>

      <nav className="nav-tabs">
        {role === 'operario' && (
          <button
            type="button"
            className={`nav-tab ${tab === 'operacion' ? 'active' : ''}`}
            onClick={() => setTab('operacion')}
          >
            <Factory size={16} /> Planta y Galpón (4 Pasos)
          </button>
        )}

        {role === 'empleador' && (
          <button
            type="button"
            className={`nav-tab ${tab === 'tablero' ? 'active' : ''}`}
            onClick={() => setTab('tablero')}
          >
            <LayoutDashboard size={16} /> Tablero y Auditoría
          </button>
        )}

        <button
          type="button"
          className={`nav-tab ${tab === 'stock' ? 'active' : ''}`}
          onClick={() => setTab('stock')}
        >
          <Boxes size={16} /> Stock y Pallets
        </button>

        {role === 'empleador' && (
          <button
            type="button"
            className={`nav-tab ${tab === 'rendimientos' ? 'active' : ''}`}
            onClick={() => setTab('rendimientos')}
          >
            <Calculator size={16} /> Rendimientos y Simulador
          </button>
        )}

        {role === 'empleador' && (
          <button
            type="button"
            className={`nav-tab ${tab === 'organizacion' ? 'active' : ''}`}
            onClick={() => setTab('organizacion')}
          >
            <BookOpen size={16} /> Organización y Ajustes
          </button>
        )}
      </nav>

      <main className="main-content">
        {tab === 'operacion' && (
          <OperatorWorkflow
            state={state}
            stock={stock}
            onAddReception={addReception}
            onPromoteOreoToDry={promoteOreoToDry}
            onAddChecklist={addChecklist}
            onAddBatch={addBatch}
            onAddPallet={addPallet}
            onUpdatePalletCount={updatePalletCount}
            onAddDispatch={addDispatch}
            onAckDirective={ackDirective}
          />
        )}

        {tab === 'tablero' && (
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
            onAddSupplier={addSupplier}
            onResetDemo={resetDemo}
          />
        )}
      </main>

      {showPinModal && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              Acceso Modo Empleador
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Ingresá el PIN de control (por defecto: <strong>1234</strong>).
            </p>
            <form onSubmit={verifyPin}>
              <div className="field">
                <label>PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="****"
                />
              </div>
              {pinError && (
                <div
                  style={{
                    color: 'var(--danger)',
                    fontSize: '0.84rem',
                    marginTop: 6,
                  }}
                >
                  PIN incorrecto. Probá con {state.config.employerPin}.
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
                  onClick={() => setShowPinModal(false)}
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
