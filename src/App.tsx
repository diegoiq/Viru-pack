import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Boxes,
  Calculator,
  Check,
  ChevronDown,
  ClipboardCheck,
  Download,
  Factory,
  FileSpreadsheet,
  HelpCircle,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  RefreshCw,
  Send,
  Truck,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  type AfipPeriodSettings,
  type AppConfig,
  type AppState,
  type AppUser,
  type AuditStatus,
  type BagStockMovement,
  type ClientPayment,
  type DispatchRecord,
  type FiscalProfile,
  type FreightCarrier,
  type FreightRecord,
  type InvoiceRecord,
  type OperatingExpense,
  type PalletRecord,
  type PaymentReceipt,
  type PressBatch,
  type PressChecklist,
  type QualitySampling,
  ROLE_LABELS,
  type ResalePackPurchase,
  type ShavingReception,
  type ShiftClosureVerification,
  type Supplier,
  TREASURY_CATEGORY_LABELS,
  type TreasuryAccount,
  type TreasuryCategory,
  type TreasuryMethod,
  type TreasuryMovement,
} from './types/domain';
import {
  createInitialState,
  fetchSharedState,
  getLocalSyncMeta,
  hasAnyRecords,
  loadAppState,
  pushSharedState,
  saveAppState,
  setLocalSyncMeta,
} from './services/storage';
import {
  fetchCurrentSession,
  fetchPublicAuthInfo,
  loginWithPin,
  logoutSession,
  type PublicAuthInfo,
  recoverManagerPin,
  switchServerProfile,
} from './services/auth';
import {
  calculateFinancialKPIs,
  calculateReceptionOverview,
  calculateStockSummary,
  calculateSupplierPerformance,
  calculateYieldMetrics,
  generateSystemAlerts,
} from './services/calculations';
import { OperatorWorkflow } from './components/OperatorWorkflow';
import { SupervisorPanel } from './components/SupervisorPanel';
import { EmployerDashboard } from './components/EmployerDashboard';
import { YieldEstimator } from './components/YieldEstimator';
import { StockAndPallets } from './components/StockAndPallets';
import { GuideAndSettings } from './components/GuideAndSettings';
import {
  type SaveReceptionFreightPayload,
  ShavingReceptionPanel,
} from './components/ShavingReceptionPanel';
import { DispatchesPanel } from './components/DispatchesPanel';
import { TreasuryPanel } from './components/TreasuryPanel';
import { CreatorAdminPanel } from './components/CreatorAdminPanel';
import { AfipPanel } from './components/AfipPanel';
import { HelpManualPanel } from './components/HelpManualPanel';
import { useToast } from './components/ToastNotification';
import { type AuditActionKind, recordEncryptedAudit } from './services/audit';

type TabKey =
  | 'recepcion'
  | 'despachos'
  | 'operacion'
  | 'supervisor'
  | 'gerencia'
  | 'tesoreria'
  | 'afip'
  | 'rendimientos'
  | 'stock'
  | 'organizacion'
  | 'admin_tecnico'
  | 'ayuda';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const SESSION_USER_KEY = 'virutacontrol_session_clean_v1';

function getDefaultTabForRole(r: AppUser['role']): TabKey {
  if (r === 'operario') return 'operacion';
  if (r === 'supervisor') return 'supervisor';
  if (r === 'admin_tecnico') return 'admin_tecnico';
  return 'gerencia';
}

export function App() {
  const { notify } = useToast();
  const [state, setState] = useState<AppState>(() => loadAppState());
  const stateRef = useRef<AppState>(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const initialMeta = useMemo(() => getLocalSyncMeta(), []);
  const revisionRef = useRef<number>(initialMeta.revision);
  const clearedAtRef = useRef<number>(initialMeta.clearedAt);
  const isPushingRef = useRef<boolean>(false);
  const hasBootSyncedRef = useRef<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  const urlTargetUserId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('user');
  }, []);

  const [sessionUser, setSessionUser] = useState<AppUser | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [publicAuthInfo, setPublicAuthInfo] = useState<PublicAuthInfo | null>(null);

  // Estados de login y recuperación de PIN
  const [showRecoverForm, setShowRecoverForm] = useState<boolean>(false);
  const [recoverCode, setRecoverCode] = useState('');
  const [recoverNewPin, setRecoverNewPin] = useState('');
  const [recoverConfirmPin, setRecoverConfirmPin] = useState('');
  const [recoverError, setRecoverError] = useState<string | null>(null);
  const [recoverBusy, setRecoverBusy] = useState<boolean>(false);

  const authenticatedUserId = sessionUser?.id || null;

  const currentUser =
    sessionUser ||
    state.users.find((u) => u.id === authenticatedUserId) ||
    state.users[0];
  const role = currentUser.role;
  const sessionRoleRef = useRef<AppUser['role']>(role);
  useEffect(() => {
    sessionRoleRef.current = role;
  }, [role]);

  const [tab, setTab] = useState<TabKey>(() => {
    const saved = sessionStorage.getItem(SESSION_USER_KEY);
    const found = state.users.find((u) => u.id === saved);
    return found ? getDefaultTabForRole(found.role) : 'operacion';
  });
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Modal de perfil / cambio de perfil (solo Gerente ve todos los perfiles)
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [navMenuOpen, setNavMenuOpen] = useState<boolean>(false);
  const navMenuRef = useRef<HTMLDivElement | null>(null);
  const [selectedSwitchUserId, setSelectedSwitchUserId] = useState<string>(
    currentUser.id
  );
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    if (!navMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        navMenuRef.current &&
        !navMenuRef.current.contains(e.target as Node)
      ) {
        setNavMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [navMenuOpen]);

  const syncWithServer = useCallback(
    async (manual = false) => {
      if (isPushingRef.current) return;
      if (manual) setIsSyncing(true);
      try {
        const remote = await fetchSharedState();
        if (!remote) {
          if (manual) {
            notify('Sin conexión con el servidor central; operando en modo local.', 'error');
          }
          return;
        }

        const nowTime = new Date().toLocaleTimeString('es-AR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        // Primer enlace con el servidor: si este celular/PC tenía datos locales previos aún no subidos, fusionarlos
        // (Admin Técnico es estrictamente de solo lectura: nunca empuja estado)
        if (!hasBootSyncedRef.current) {
          hasBootSyncedRef.current = true;
          const localCurrent = stateRef.current;
          const localHadUnsyncedRecords =
            revisionRef.current === 0 &&
            hasAnyRecords(localCurrent) &&
            remote.clearedAt <= clearedAtRef.current;

          if (
            sessionRoleRef.current !== 'admin_tecnico' &&
            (remote.state === null || localHadUnsyncedRecords)
          ) {
            isPushingRef.current = true;
            try {
              const pushed = await pushSharedState(localCurrent, {
                baseRevision: 0,
                forceReplace: false,
              });
              if (pushed && pushed.state) {
                revisionRef.current = pushed.revision;
                clearedAtRef.current = pushed.clearedAt;
                setLocalSyncMeta(pushed.revision, pushed.clearedAt);
                saveAppState(pushed.state);
                setState(pushed.state);
                setLastSyncedAt(nowTime);
              }
            } finally {
              isPushingRef.current = false;
            }
            return;
          }
        }

        if (remote.state && remote.revision !== revisionRef.current) {
          revisionRef.current = remote.revision;
          clearedAtRef.current = remote.clearedAt;
          setLocalSyncMeta(remote.revision, remote.clearedAt);
          saveAppState(remote.state);
          setState(remote.state);
          if (manual) {
            notify('Datos actualizados desde el servidor.', 'success');
          }
        } else if (manual) {
          notify('Todo está actualizado al último cambio.', 'info');
        }
        setLastSyncedAt(nowTime);
      } finally {
        if (manual) setIsSyncing(false);
      }
    },
    [notify]
  );

  // Verificar sesión firmada en servidor al cargar y escuchar expiración de sesión
  useEffect(() => {
    let mounted = true;
    void fetchPublicAuthInfo(urlTargetUserId).then((info) => {
      if (mounted && info) setPublicAuthInfo(info);
    });
    void fetchCurrentSession().then((usr) => {
      if (!mounted) return;
      if (usr && (!urlTargetUserId || usr.id === urlTargetUserId)) {
        setSessionUser(usr);
        sessionStorage.setItem(SESSION_USER_KEY, usr.id);
        setTab(getDefaultTabForRole(usr.role));
      } else {
        setSessionUser(null);
      }
      setAuthChecked(true);
    });

    const onExpired = () => {
      sessionStorage.removeItem(SESSION_USER_KEY);
      setSessionUser(null);
      setShowProfileModal(false);
      notify('Sesión expirada o revocada. Ingresá tu PIN nuevamente.', 'error');
    };
    window.addEventListener('virupak-session-expired', onExpired);
    return () => {
      mounted = false;
      window.removeEventListener('virupak-session-expired', onExpired);
    };
  }, [notify, urlTargetUserId]);

  // Polling automático cada 10 segundos solo cuando hay sesión autenticada
  useEffect(() => {
    if (!authenticatedUserId) return;
    const bootTimer = window.setTimeout(() => {
      void syncWithServer(false);
    }, 50);
    const intervalId = window.setInterval(() => {
      void syncWithServer(false);
    }, 10000);

    const onFocus = () => {
      void syncWithServer(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncWithServer(false);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'virutacontrol_clean_v1') {
        setState(loadAppState());
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
    };
  }, [authenticatedUserId, syncWithServer]);

  // Aplica un cambio local y lo envía de inmediato al servidor compartido
  const mutateState = useCallback(
    (
      updater: (prev: AppState) => AppState,
      options?: { forceReplace?: boolean; markCleared?: boolean }
    ) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setState(next);
      const ok = saveAppState(next);
      if (!ok) {
        notify(
          'Error al guardar en el navegador (memoria llena o restringida).',
          'error'
        );
      }

      isPushingRef.current = true;
      void pushSharedState(next, {
        baseRevision: revisionRef.current,
        forceReplace: options?.forceReplace,
        markCleared: options?.markCleared,
      })
        .then((pushed) => {
          if (pushed) {
            revisionRef.current = pushed.revision;
            clearedAtRef.current = pushed.clearedAt;
            setLocalSyncMeta(pushed.revision, pushed.clearedAt);
            if (pushed.state) {
              stateRef.current = pushed.state;
              saveAppState(pushed.state);
              setState(pushed.state);
            }
            setLastSyncedAt(
              new Date().toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
          }
        })
        .finally(() => {
          isPushingRef.current = false;
        });
    },
    [notify]
  );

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
  const receptionOverview = useMemo(
    () => calculateReceptionOverview(state),
    [state]
  );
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

  const openProfileModal = () => {
    setSelectedSwitchUserId(currentUser.id);
    setPinInput('');
    setPinError(null);
    setShowProfileModal(true);
  };

  const completeLogin = (targetUser: AppUser) => {
    sessionStorage.setItem(SESSION_USER_KEY, targetUser.id);
    sessionRoleRef.current = targetUser.role;
    setSessionUser(targetUser);
    setTab(getDefaultTabForRole(targetUser.role));
    setPinInput('');
    setPinError(null);
    setShowProfileModal(false);
    hasBootSyncedRef.current = false;
  };

  // Login inicial: validado por el servidor con hash scrypt + cookie HttpOnly firmada
  const handleInitialPinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (!cleanPin) {
      setPinError('Ingresá tu PIN personal.');
      notify('Ingresá tu PIN personal.', 'error');
      return;
    }

    const res = await loginWithPin(cleanPin, urlTargetUserId);
    if (res.ok && res.user) {
      completeLogin(res.user);
      notify(
        `Acceso confirmado: ${res.user.name} (${ROLE_LABELS[res.user.role]}).`,
        'success'
      );
    } else {
      const msg = res.error || 'PIN incorrecto. Verificá tu clave personal.';
      setPinError(msg);
      notify(msg, 'error');
    }
  };

  const handleRecoverPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverError(null);
    const code = recoverCode.trim().toUpperCase();
    const p1 = recoverNewPin.trim();
    const p2 = recoverConfirmPin.trim();
    if (!code) {
      setRecoverError('Ingresá uno de tus códigos de recuperación.');
      return;
    }
    if (p1.length < 4 || p1.length > 12) {
      setRecoverError('El nuevo PIN debe tener entre 4 y 12 caracteres.');
      return;
    }
    if (p1 !== p2) {
      setRecoverError('Los PINs ingresados no coinciden.');
      return;
    }
    setRecoverBusy(true);
    const res = await recoverManagerPin(code, p1);
    setRecoverBusy(false);
    if (!res.ok) {
      setRecoverError(res.error || 'No se pudo recuperar el acceso.');
      return;
    }
    setRecoverCode('');
    setRecoverNewPin('');
    setRecoverConfirmPin('');
    setShowRecoverForm(false);
    notify(
      `PIN de Gerente restablecido. Te quedan ${res.remainingCodes ?? 0} código(s) de respaldo.`,
      'success'
    );
  };

  // Cambio de perfil exclusivo desde la vista Gerente (emite cookie del perfil elegido en servidor)
  const handleManagerProfileSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role !== 'gerente') return;
    const res = await switchServerProfile(selectedSwitchUserId);
    if (!res.ok || !res.user) {
      notify(res.error || 'No se pudo cambiar de perfil.', 'error');
      return;
    }
    completeLogin(res.user);
    notify(
      `Perfil activo: ${res.user.name} (${ROLE_LABELS[res.user.role]}).`,
      'info'
    );
  };

  const handleLogout = async () => {
    await logoutSession();
    sessionStorage.removeItem(SESSION_USER_KEY);
    setSessionUser(null);
    setShowProfileModal(false);
    setPinInput('');
    setPinError(null);
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    notify('Sesión cerrada correctamente.', 'info');
  };

  // Mutaciones de estado sincronizadas entre dispositivos
  const addReception = (r: ShavingReception) => {
    mutateState((s) => {
      const shouldCreateFreight =
        r.freightCost > 0 || Boolean(r.freightCarrierName) || Boolean(r.freightOwnerType);
      const newFreight: FreightRecord[] = shouldCreateFreight
        ? [
            {
              id: 'fr-' + Date.now(),
              timestamp: r.timestamp,
              direction: 'ingreso',
              ownerType: r.freightOwnerType || 'tercero',
              carrierId: r.freightCarrierId,
              carrierName: r.freightCarrierName || 'Flete sin asignar',
              driverName: r.freightDriverName,
              vehiclePlate: r.freightPlate,
              receptionId: r.id,
              pricingMode: 'por_viaje',
              amount: r.freightCost || 0,
              remitoNumber: r.remitoNumber,
              paymentStatus:
                r.freightOwnerType === 'propio' ? 'pagado' : 'pendiente',
            },
          ]
        : [];
      return {
        ...s,
        receptions: [r, ...s.receptions],
        freightRecords: [...newFreight, ...s.freightRecords],
      };
    });
  };

  const saveReceptionFreight = (payload: SaveReceptionFreightPayload) => {
    mutateState((s) => {
      const paymentStatus: 'pendiente' | 'pagado' =
        payload.ownerType === 'propio' ? 'pagado' : 'pendiente';

      if (payload.receptionId) {
        const existingIdx = s.freightRecords.findIndex(
          (fr) => fr.receptionId === payload.receptionId
        );
        const nextFreightRecords: FreightRecord[] =
          existingIdx >= 0
            ? s.freightRecords.map((fr, idx) =>
                idx === existingIdx
                  ? {
                      ...fr,
                      timestamp: payload.timestamp,
                      ownerType: payload.ownerType,
                      carrierId: payload.carrierId,
                      carrierName: payload.carrierName,
                      vehiclePlate: payload.vehiclePlate,
                      amount: payload.amount,
                      remitoNumber: payload.remitoNumber ?? fr.remitoNumber,
                      notes: payload.notes ?? fr.notes,
                    }
                  : fr
              )
            : [
                {
                  id: 'fr-' + Date.now(),
                  timestamp: payload.timestamp,
                  direction: 'ingreso',
                  ownerType: payload.ownerType,
                  carrierId: payload.carrierId,
                  carrierName: payload.carrierName,
                  vehiclePlate: payload.vehiclePlate,
                  receptionId: payload.receptionId,
                  pricingMode: 'por_viaje',
                  amount: payload.amount,
                  remitoNumber: payload.remitoNumber,
                  paymentStatus,
                  notes: payload.notes,
                },
                ...s.freightRecords,
              ];

        const nextReceptions = s.receptions.map((r) =>
          r.id === payload.receptionId
            ? {
                ...r,
                freightOwnerType: payload.ownerType,
                freightCarrierId: payload.carrierId,
                freightCarrierName: payload.carrierName,
                freightPlate: payload.vehiclePlate ?? r.freightPlate,
                freightCost: payload.amount,
                freightPaymentStatus: r.freightPaymentStatus ?? paymentStatus,
              }
            : r
        );

        return {
          ...s,
          receptions: nextReceptions,
          freightRecords: nextFreightRecords,
        };
      }

      const standaloneFreight: FreightRecord = {
        id: 'fr-' + Date.now(),
        timestamp: payload.timestamp,
        direction: 'ingreso',
        ownerType: payload.ownerType,
        carrierId: payload.carrierId,
        carrierName: payload.carrierName,
        vehiclePlate: payload.vehiclePlate,
        pricingMode: 'por_viaje',
        amount: payload.amount,
        remitoNumber: payload.remitoNumber,
        paymentStatus,
        notes: payload.notes,
      };

      return {
        ...s,
        freightRecords: [standaloneFreight, ...s.freightRecords],
      };
    });
  };

  const updateReceptionFinance = (
    id: string,
    costTotal: number,
    freightCost: number,
    paymentMode?: ShavingReception['paymentMode'],
    pricePerTon?: number
  ) =>
    mutateState((s) => {
      const targetRec = s.receptions.find((r) => r.id === id);
      const hasLinkedFreight = s.freightRecords.some(
        (fr) => fr.receptionId === id
      );
      const nextFreightRecords: FreightRecord[] = hasLinkedFreight
        ? s.freightRecords.map((fr) =>
            fr.receptionId === id ? { ...fr, amount: freightCost } : fr
          )
        : freightCost > 0 && targetRec
        ? [
            {
              id: 'fr-' + Date.now(),
              timestamp: targetRec.timestamp,
              direction: 'ingreso',
              ownerType: targetRec.freightOwnerType || 'tercero',
              carrierId: targetRec.freightCarrierId,
              carrierName:
                targetRec.freightCarrierName || 'Flete de recepción',
              vehiclePlate: targetRec.freightPlate,
              receptionId: targetRec.id,
              pricingMode: 'por_viaje',
              amount: freightCost,
              remitoNumber: targetRec.remitoNumber,
              paymentStatus: targetRec.freightPaymentStatus || 'pendiente',
            },
            ...s.freightRecords,
          ]
        : s.freightRecords;

      return {
        ...s,
        receptions: s.receptions.map((r) =>
          r.id === id
            ? {
                ...r,
                costTotal,
                freightCost,
                ...(paymentMode !== undefined ? { paymentMode } : {}),
                ...(pricePerTon !== undefined ? { pricePerTon } : {}),
              }
            : r
        ),
        freightRecords: nextFreightRecords,
      };
    });

  const updateDispatchFinance = (
    id: string,
    totalAmount: number,
    freightCost: number
  ) =>
    mutateState((s) => ({
      ...s,
      dispatches: s.dispatches.map((d) =>
        d.id === id ? { ...d, totalAmount, freightCost } : d
      ),
    }));

  const buildTimestampForDate = (dateStr: string) => {
    const today = new Date().toISOString().slice(0, 10);
    if (!dateStr || dateStr === today) return new Date().toISOString();
    return new Date(`${dateStr}T12:00:00`).toISOString();
  };

  const addTreasuryAccount = (acc: TreasuryAccount) => {
    if (role !== 'gerente') return;
    mutateState((s) => ({
      ...s,
      treasuryAccounts: [...s.treasuryAccounts, acc],
    }));
  };

  const toggleTreasuryAccount = (accountId: string, active: boolean) => {
    if (role !== 'gerente') return;
    mutateState((s) => ({
      ...s,
      treasuryAccounts: s.treasuryAccounts.map((a) =>
        a.id === accountId ? { ...a, active } : a
      ),
    }));
  };

  const addInvoice = (inv: InvoiceRecord) => {
    if (role !== 'gerente' || inv.totalAmount <= 0) return;
    mutateState((s) => ({
      ...s,
      invoices: [inv, ...(s.invoices || [])],
    }));
    logAudit(
      'REGISTRAR_FACTURA',
      'Factura Digital',
      inv.id,
      `${inv.direction.toUpperCase()} · ${inv.invoiceKind} ${inv.invoiceNumber} · ${inv.counterpartyName} · $${inv.totalAmount.toLocaleString('es-AR')}`,
      inv.autoExtractedFromQr
        ? 'Subida digital con lectura automática QR AFIP/ARCA'
        : 'Carga de factura digital',
      null,
      { ...inv, fileDataUrl: inv.fileDataUrl ? `[ARCHIVO ${inv.fileName || ''}]` : undefined }
    );
  };

  const cancelInvoice = (invoiceId: string, reason: string) => {
    if (role !== 'gerente') return;
    const prev = (stateRef.current.invoices || []).find(
      (i) => i.id === invoiceId
    );
    if (!prev || prev.status === 'anulada') return;
    mutateState((s) => ({
      ...s,
      invoices: (s.invoices || []).map((i) =>
        i.id === invoiceId ? { ...i, status: 'anulada' as const } : i
      ),
    }));
    logAudit(
      'ANULAR_FACTURA',
      'Factura Digital',
      invoiceId,
      `Anulación ${prev.invoiceKind} ${prev.invoiceNumber} ($${prev.totalAmount.toLocaleString('es-AR')})`,
      reason,
      { id: prev.id, status: prev.status },
      { id: prev.id, status: 'anulada' }
    );
  };

  const editInvoice = (updated: InvoiceRecord, reason: string) => {
    if (role !== 'gerente' || updated.totalAmount <= 0) return;
    const prev = (stateRef.current.invoices || []).find(
      (i) => i.id === updated.id
    );
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        invoices: (s.invoices || []).map((i) =>
          i.id === updated.id ? updated : i
        ),
      }),
      { forceReplace: true }
    );
    logAudit(
      'EDITAR_FACTURA',
      'Factura Digital',
      updated.id,
      `Edición ${updated.invoiceKind} ${updated.invoiceNumber} ($${updated.totalAmount.toLocaleString('es-AR')})`,
      reason,
      { ...prev, fileDataUrl: prev.fileDataUrl ? '[ARCHIVO]' : undefined },
      { ...updated, fileDataUrl: updated.fileDataUrl ? '[ARCHIVO]' : undefined }
    );
  };

  const updateFiscalProfile = (fiscalProfile: FiscalProfile) => {
    if (role !== 'gerente') return;
    mutateState((s) => ({
      ...s,
      config: { ...s.config, fiscalProfile },
    }));
    logAudit(
      'ACTUALIZAR_GESTION_AFIP',
      'Perfil Fiscal ARCA',
      'fiscal-profile',
      `${fiscalProfile.taxCondition} · IVA ${fiscalProfile.defaultVatRate}% · IIBB ${fiscalProfile.iibbRatePct}% · Cheque ${fiscalProfile.chequeTaxCreditPct}%`,
      'Actualización de parámetros fiscales editables',
      null,
      fiscalProfile
    );
  };

  const saveAfipPeriodSettings = (settings: AfipPeriodSettings) => {
    if (role !== 'gerente') return;
    mutateState(
      (s) => {
        const exists = (s.afipPeriods || []).some(
          (p) => p.period === settings.period
        );
        const nextPeriods = exists
          ? (s.afipPeriods || []).map((p) =>
              p.period === settings.period ? settings : p
            )
          : [settings, ...(s.afipPeriods || [])];
        return { ...s, afipPeriods: nextPeriods };
      },
      { forceReplace: true }
    );
  };

  const addTreasuryMovement = (payload: {
    accountId: string;
    direction: 'ingreso' | 'egreso';
    method: TreasuryMethod;
    category: TreasuryCategory;
    amount: number;
    date: string;
    referenceNumber?: string;
    detail: string;
    notes?: string;
  }) => {
    if (role !== 'gerente' || payload.amount <= 0) return;
    const mov: TreasuryMovement = {
      id: 'mov-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      timestamp: buildTimestampForDate(payload.date),
      date: payload.date,
      accountId: payload.accountId,
      direction: payload.direction,
      method: payload.method,
      category: payload.category,
      amount: payload.amount,
      referenceNumber: payload.referenceNumber,
      detail: payload.detail,
      status: 'confirmado',
      createdBy: currentUser.name,
      notes: payload.notes,
    };
    mutateState((s) => ({
      ...s,
      treasuryMovements: [mov, ...(s.treasuryMovements || [])],
    }));
    logAudit(
      'CREAR_MOVIMIENTO_TESORERIA',
      'Tesorería',
      mov.id,
      `${mov.direction.toUpperCase()} · ${TREASURY_CATEGORY_LABELS[mov.category]} · $${mov.amount.toLocaleString('es-AR')} (${mov.detail})`,
      'Registro en módulo Tesorería',
      null,
      mov
    );
  };

  const addTransferBetweenAccounts = (payload: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    method: TreasuryMethod;
    date: string;
    referenceNumber?: string;
    detail: string;
  }) => {
    if (
      role !== 'gerente' ||
      payload.amount <= 0 ||
      payload.fromAccountId === payload.toAccountId
    ) {
      return;
    }
    const ts = buildTimestampForDate(payload.date);
    const groupId = 'trf-' + Date.now();
    const outMov: TreasuryMovement = {
      id: 'mov-out-' + Date.now(),
      timestamp: ts,
      date: payload.date,
      accountId: payload.fromAccountId,
      direction: 'egreso',
      method: payload.method,
      category: 'pase_entre_cuentas',
      amount: payload.amount,
      referenceNumber: payload.referenceNumber,
      detail: `${payload.detail} (Salida)`,
      transferGroupId: groupId,
      status: 'confirmado',
      createdBy: currentUser.name,
    };
    const inMov: TreasuryMovement = {
      id: 'mov-in-' + (Date.now() + 1),
      timestamp: ts,
      date: payload.date,
      accountId: payload.toAccountId,
      direction: 'ingreso',
      method: payload.method,
      category: 'pase_entre_cuentas',
      amount: payload.amount,
      referenceNumber: payload.referenceNumber,
      detail: `${payload.detail} (Entrada)`,
      transferGroupId: groupId,
      status: 'confirmado',
      createdBy: currentUser.name,
    };
    mutateState((s) => ({
      ...s,
      treasuryMovements: [inMov, outMov, ...(s.treasuryMovements || [])],
    }));
    logAudit(
      'CREAR_MOVIMIENTO_TESORERIA',
      'Pase entre Cuentas',
      groupId,
      `${payload.detail} · $${payload.amount.toLocaleString('es-AR')}`,
      'Pase atómico entre Caja y Banco',
      null,
      { outMov, inMov }
    );
  };

  const reverseTreasuryMovement = (movementId: string, reason: string) => {
    if (role !== 'gerente') return;
    const orig = stateRef.current.treasuryMovements.find(
      (m) => m.id === movementId
    );
    if (!orig || orig.status === 'anulado') return;

    const now = new Date().toISOString();
    const today = now.slice(0, 10);

    // Si es parte de un pase entre cuentas, revertir ambos lados atómicamente
    const targets = orig.transferGroupId
      ? stateRef.current.treasuryMovements.filter(
          (m) =>
            m.transferGroupId === orig.transferGroupId &&
            m.status === 'confirmado'
        )
      : [orig];

    const reversals: TreasuryMovement[] = targets.map((t, idx) => ({
      id: 'rev-' + (Date.now() + idx),
      timestamp: now,
      date: today,
      accountId: t.accountId,
      direction: t.direction === 'ingreso' ? 'egreso' : 'ingreso',
      method: t.method,
      category: t.category,
      amount: t.amount,
      referenceNumber: t.referenceNumber,
      detail: `CONTRAASIENTO: ${t.detail}`,
      linkedEntityType: t.linkedEntityType,
      linkedEntityId: t.linkedEntityId,
      transferGroupId: t.transferGroupId,
      status: 'confirmado',
      reversedMovementId: t.id,
      createdBy: currentUser.name,
      notes: reason,
    }));

    const reversalByOrigId = new Map<string, string>();
    targets.forEach((t, idx) => reversalByOrigId.set(t.id, reversals[idx].id));
    const targetIds = new Set(targets.map((t) => t.id));

    mutateState((s) => ({
      ...s,
      treasuryMovements: [
        ...reversals,
        ...(s.treasuryMovements || []).map((m) =>
          targetIds.has(m.id)
            ? {
                ...m,
                status: 'anulado' as const,
                reversedByMovementId: reversalByOrigId.get(m.id),
              }
            : m
        ),
      ],
      clientPayments: (s.clientPayments || []).map((cp) =>
        targetIds.has(cp.treasuryMovementId)
          ? { ...cp, status: 'anulado' as const }
          : cp
      ),
    }));

    logAudit(
      'ANULAR_MOVIMIENTO_TESORERIA',
      'Tesorería (Contraasiento)',
      orig.id,
      `Anulación de ${orig.detail} ($${orig.amount.toLocaleString('es-AR')})`,
      reason,
      targets,
      reversals
    );
  };

  const registerClientPayment = (payload: {
    dispatchId: string;
    amount: number;
    method: TreasuryMethod;
    accountId: string;
    date: string;
    referenceNumber?: string;
    notes?: string;
  }) => {
    if (role !== 'gerente' || payload.amount <= 0) return;
    const dispatch = stateRef.current.dispatches.find(
      (d) => d.id === payload.dispatchId
    );
    if (!dispatch) return;

    const ts = buildTimestampForDate(payload.date);
    const movId = 'mov-cob-' + Date.now();
    const payId = 'cpay-' + Date.now();

    const mov: TreasuryMovement = {
      id: movId,
      timestamp: ts,
      date: payload.date,
      accountId: payload.accountId,
      direction: 'ingreso',
      method: payload.method,
      category: 'cobro_cliente',
      amount: payload.amount,
      referenceNumber: payload.referenceNumber,
      detail: `Cobro cliente ${dispatch.clientName}${dispatch.remitoNumber ? ` (Remito ${dispatch.remitoNumber})` : ''}`,
      linkedEntityType: 'dispatch',
      linkedEntityId: dispatch.id,
      status: 'confirmado',
      createdBy: currentUser.name,
      notes: payload.notes,
    };

    const payment: ClientPayment = {
      id: payId,
      dispatchId: dispatch.id,
      clientName: dispatch.clientName,
      timestamp: ts,
      date: payload.date,
      amount: payload.amount,
      method: payload.method,
      accountId: payload.accountId,
      treasuryMovementId: movId,
      referenceNumber: payload.referenceNumber,
      status: 'confirmado',
      createdBy: currentUser.name,
      notes: payload.notes,
    };

    mutateState((s) => ({
      ...s,
      treasuryMovements: [mov, ...(s.treasuryMovements || [])],
      clientPayments: [payment, ...(s.clientPayments || [])],
    }));

    logAudit(
      'REGISTRAR_COBRO_CLIENTE',
      'Cobro de Cliente',
      payId,
      `${dispatch.clientName} · $${payload.amount.toLocaleString('es-AR')}`,
      'Cobro acreditado en Caja/Banco',
      null,
      { payment, mov }
    );
  };

  const registerClientAdvance = (payload: {
    clientName: string;
    amount: number;
    method: TreasuryMethod;
    accountId: string;
    date: string;
    referenceNumber?: string;
    notes?: string;
  }) => {
    if (role !== 'gerente' || payload.amount <= 0 || !payload.clientName.trim()) {
      return;
    }
    const cleanClient = payload.clientName.trim();
    const ts = buildTimestampForDate(payload.date);
    const movId = 'mov-adv-' + Date.now();
    const payId = 'cpay-adv-' + Date.now();

    const mov: TreasuryMovement = {
      id: movId,
      timestamp: ts,
      date: payload.date,
      accountId: payload.accountId,
      direction: 'ingreso',
      method: payload.method,
      category: 'cobro_cliente',
      amount: payload.amount,
      referenceNumber: payload.referenceNumber,
      detail: `Anticipo / Pago a cuenta cliente ${cleanClient}`,
      status: 'confirmado',
      createdBy: currentUser.name,
      notes: payload.notes,
    };

    const payment: ClientPayment = {
      id: payId,
      isAdvance: true,
      clientName: cleanClient,
      timestamp: ts,
      date: payload.date,
      amount: payload.amount,
      method: payload.method,
      accountId: payload.accountId,
      treasuryMovementId: movId,
      referenceNumber: payload.referenceNumber,
      status: 'confirmado',
      createdBy: currentUser.name,
      notes: payload.notes,
    };

    mutateState((s) => ({
      ...s,
      treasuryMovements: [mov, ...(s.treasuryMovements || [])],
      clientPayments: [payment, ...(s.clientPayments || [])],
    }));

    logAudit(
      'REGISTRAR_COBRO_CLIENTE',
      'Anticipo de Cliente',
      payId,
      `${cleanClient} · $${payload.amount.toLocaleString('es-AR')}`,
      'Anticipo / pago a cuenta en Caja/Banco',
      null,
      { payment, mov }
    );
  };

  const payResaleSupplier = (
    purchaseIds: string[],
    supplierName: string,
    payFromAccountId?: string
  ) => {
    if (role !== 'gerente' || purchaseIds.length === 0) return;
    const targets = (stateRef.current.resalePurchases || []).filter(
      (rp) => purchaseIds.includes(rp.id) && rp.paymentStatus !== 'pagado'
    );
    if (targets.length === 0) return;
    const totalOut = targets.reduce(
      (s, rp) => s + (rp.totalCost || 0) + (rp.freightCost || 0),
      0
    );
    const now = new Date().toISOString();
    const mov: TreasuryMovement[] =
      payFromAccountId && totalOut > 0
        ? [
            {
              id: 'mov-rsup-' + Date.now(),
              timestamp: now,
              date: now.slice(0, 10),
              accountId: payFromAccountId,
              direction: 'egreso',
              method: 'transferencia',
              category: 'compra_reventa',
              amount: totalOut,
              detail: `Liquidación packs reventa ${supplierName} (${targets.length} compra/s)`,
              linkedEntityType: 'resale_purchase',
              linkedEntityId: targets[0].id,
              status: 'confirmado',
              createdBy: currentUser.name,
            },
          ]
        : [];
    const idSet = new Set(targets.map((t) => t.id));
    mutateState((s) => ({
      ...s,
      resalePurchases: (s.resalePurchases || []).map((rp) =>
        idSet.has(rp.id)
          ? {
              ...rp,
              paymentStatus: 'pagado',
              paidAt: now,
              ...(payFromAccountId ? { treasuryAccountId: payFromAccountId } : {}),
            }
          : rp
      ),
      treasuryMovements: [...mov, ...(s.treasuryMovements || [])],
    }));
  };

  const addResalePurchase = (
    purchase: ResalePackPurchase,
    payFromAccountId?: string
  ) => {
    if (role !== 'gerente') return;
    const totalOut = (purchase.totalCost || 0) + (purchase.freightCost || 0);
    const mov: TreasuryMovement[] =
      payFromAccountId && totalOut > 0
        ? [
            {
              id: 'mov-res-' + Date.now(),
              timestamp: purchase.timestamp,
              date: purchase.date,
              accountId: payFromAccountId,
              direction: 'egreso',
              method: 'transferencia',
              category: 'compra_reventa',
              amount: totalOut,
              referenceNumber: purchase.remitoNumber,
              detail: `Compra packs reventa · ${purchase.supplierName} (${purchase.quantityPacks} u.)`,
              linkedEntityType: 'resale_purchase',
              linkedEntityId: purchase.id,
              status: 'confirmado',
              createdBy: currentUser.name,
            },
          ]
        : [];

    mutateState((s) => ({
      ...s,
      resalePurchases: [purchase, ...(s.resalePurchases || [])],
      treasuryMovements: [...mov, ...(s.treasuryMovements || [])],
    }));

    logAudit(
      'COMPRA_PACKS_REVENTA',
      'Packs Terminados (Reventa)',
      purchase.id,
      `${purchase.supplierName} · ${purchase.quantityPacks} packs ($${totalOut.toLocaleString('es-AR')})`,
      'Ingreso de mercadería terminada para reventa',
      null,
      purchase
    );
  };

  const payResalePurchase = (purchaseId: string, accountId: string) => {
    if (role !== 'gerente') return;
    const rp = (stateRef.current.resalePurchases || []).find(
      (p) => p.id === purchaseId
    );
    if (!rp || rp.paymentStatus === 'pagado') return;
    const totalOut = (rp.totalCost || 0) + (rp.freightCost || 0);
    const now = new Date().toISOString();
    const mov: TreasuryMovement[] =
      totalOut > 0
        ? [
            {
              id: 'mov-rpay-' + Date.now(),
              timestamp: now,
              date: now.slice(0, 10),
              accountId,
              direction: 'egreso',
              method: 'transferencia',
              category: 'compra_reventa',
              amount: totalOut,
              referenceNumber: rp.remitoNumber,
              detail: `Pago compra reventa · ${rp.supplierName} (${rp.quantityPacks} packs)`,
              linkedEntityType: 'resale_purchase',
              linkedEntityId: rp.id,
              status: 'confirmado',
              createdBy: currentUser.name,
            },
          ]
        : [];
    mutateState((s) => ({
      ...s,
      resalePurchases: (s.resalePurchases || []).map((item) =>
        item.id === purchaseId
          ? {
              ...item,
              paymentStatus: 'pagado',
              paidAt: now,
              treasuryAccountId: accountId,
            }
          : item
      ),
      treasuryMovements: [...mov, ...(s.treasuryMovements || [])],
    }));
  };

  const addExpense = (exp: OperatingExpense, payFromAccountId?: string) => {
    const mov: TreasuryMovement[] =
      payFromAccountId && exp.amount > 0
        ? [
            {
              id: 'mov-exp-' + Date.now(),
              timestamp: exp.timestamp,
              date: exp.timestamp.slice(0, 10),
              accountId: payFromAccountId,
              direction: 'egreso',
              method: 'efectivo',
              category: 'gasto_operativo',
              amount: exp.amount,
              detail: `Gasto: ${exp.detail}`,
              linkedEntityType: 'expense',
              linkedEntityId: exp.id,
              status: 'confirmado',
              createdBy: currentUser.name,
            },
          ]
        : [];
    mutateState((s) => ({
      ...s,
      expenses: [exp, ...s.expenses],
      treasuryMovements: [...mov, ...(s.treasuryMovements || [])],
    }));
  };

  const addChecklist = (c: PressChecklist) =>
    mutateState((s) => ({ ...s, checklists: [c, ...s.checklists] }));

  const addBatch = (b: PressBatch) =>
    mutateState((s) => ({ ...s, batches: [b, ...s.batches] }));

  const markReceptionsPaid = (
    receptionIds: string[],
    payFromAccountId?: string
  ) => {
    const now = new Date().toISOString();
    const recsToPay = stateRef.current.receptions.filter((r) =>
      receptionIds.includes(r.id)
    );
    const totalAmt = recsToPay.reduce((s, r) => s + (r.costTotal || 0), 0);
    const supName =
      stateRef.current.suppliers.find(
        (sup) => sup.id === recsToPay[0]?.supplierId
      )?.name || 'Aserradero';
    const mov: TreasuryMovement[] =
      payFromAccountId && totalAmt > 0
        ? [
            {
              id: 'mov-saw-' + Date.now(),
              timestamp: now,
              date: now.slice(0, 10),
              accountId: payFromAccountId,
              direction: 'egreso',
              method: 'transferencia',
              category: 'pago_aserradero',
              amount: totalAmt,
              detail: `Pago aserradero ${supName} (${recsToPay.length} viaje/s)`,
              linkedEntityType: 'reception',
              linkedEntityId: recsToPay[0]?.id,
              status: 'confirmado',
              createdBy: currentUser.name,
            },
          ]
        : [];

    mutateState((s) => ({
      ...s,
      receptions: s.receptions.map((r) =>
        receptionIds.includes(r.id)
          ? { ...r, sawmillPaymentStatus: 'pagado', sawmillPaidAt: now }
          : r
      ),
      treasuryMovements: [...mov, ...(s.treasuryMovements || [])],
    }));
  };

  const markFreightPaid = (
    freightIds: string[],
    payFromAccountId?: string
  ) => {
    const now = new Date().toISOString();
    const frsToPay = stateRef.current.freightRecords.filter((fr) =>
      freightIds.includes(fr.id)
    );
    const totalAmt = frsToPay.reduce((s, fr) => s + (fr.amount || 0), 0);
    const carName = frsToPay[0]?.carrierName || 'Fletero';
    const mov: TreasuryMovement[] =
      payFromAccountId && totalAmt > 0
        ? [
            {
              id: 'mov-fr-' + Date.now(),
              timestamp: now,
              date: now.slice(0, 10),
              accountId: payFromAccountId,
              direction: 'egreso',
              method: 'transferencia',
              category: 'pago_flete',
              amount: totalAmt,
              detail: `Liquidación flete ${carName} (${frsToPay.length} viaje/s)`,
              linkedEntityType: 'freight',
              linkedEntityId: frsToPay[0]?.id,
              status: 'confirmado',
              createdBy: currentUser.name,
            },
          ]
        : [];

    mutateState((s) => {
      const paidReceptionIds = new Set(
        s.freightRecords
          .filter((fr) => freightIds.includes(fr.id) && fr.receptionId)
          .map((fr) => fr.receptionId as string)
      );
      return {
        ...s,
        freightRecords: s.freightRecords.map((fr) =>
          freightIds.includes(fr.id)
            ? { ...fr, paymentStatus: 'pagado', paidAt: now }
            : fr
        ),
        receptions: s.receptions.map((r) =>
          paidReceptionIds.has(r.id)
            ? { ...r, freightPaymentStatus: 'pagado', freightPaidAt: now }
            : r
        ),
        treasuryMovements: [...mov, ...(s.treasuryMovements || [])],
      };
    });
  };

  const markBatchesPaid = (
    batchIds: string[],
    operatorName: string,
    payFromAccountId?: string
  ): PaymentReceipt | null => {
    const rate = state.config.ratePerCompletedBag ?? 250;
    const now = new Date().toISOString();
    const targetBatches = state.batches.filter((b) => batchIds.includes(b.id));
    const packagesCount = targetBatches.reduce(
      (s, b) => s + b.packagesProduced,
      0
    );
    if (packagesCount <= 0) return null;

    const receipt: PaymentReceipt = {
      id: 'pay-' + Date.now(),
      receiptNumber: `REC-2026-${String((state.paymentReceipts?.length ?? 0) + 1).padStart(3, '0')}`,
      timestamp: now,
      operatorName,
      packagesCount,
      ratePerBag: rate,
      totalAmount: packagesCount * rate,
      batchIds,
      paidBy: currentUser.name,
    };

    const mov: TreasuryMovement[] =
      payFromAccountId && receipt.totalAmount > 0
        ? [
            {
              id: 'mov-op-' + Date.now(),
              timestamp: now,
              date: now.slice(0, 10),
              accountId: payFromAccountId,
              direction: 'egreso',
              method: 'efectivo',
              category: 'pago_operario',
              amount: receipt.totalAmount,
              referenceNumber: receipt.receiptNumber,
              detail: `Pago operario ${operatorName} (${packagesCount} paq.)`,
              linkedEntityType: 'payment_receipt',
              linkedEntityId: receipt.id,
              status: 'confirmado',
              createdBy: currentUser.name,
            },
          ]
        : [];

    mutateState((s) => ({
      ...s,
      batches: s.batches.map((b) =>
        batchIds.includes(b.id)
          ? {
              ...b,
              paymentStatus: 'pagado',
              paidAt: now,
              paidAmount: b.packagesProduced * rate,
            }
          : b
      ),
      paymentReceipts: [receipt, ...(s.paymentReceipts || [])],
      treasuryMovements: [...mov, ...(s.treasuryMovements || [])],
    }));

    return receipt;
  };

  const updateBagRate = (rate: number) =>
    mutateState((s) => ({
      ...s,
      config: { ...s.config, ratePerCompletedBag: rate },
    }));

  const addSampling = (smp: QualitySampling) =>
    mutateState((s) => ({ ...s, samplings: [smp, ...s.samplings] }));

  const addShiftClosure = (cls: ShiftClosureVerification) =>
    mutateState((s) => ({ ...s, shiftClosures: [cls, ...s.shiftClosures] }));

  const verifyDispatch = (dispatchId: string, supervisorName: string) =>
    mutateState((s) => ({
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
    mutateState((s) => ({ ...s, pallets: [p, ...s.pallets] }));

  const updatePalletCount = (
    palletId: string,
    delta: number,
    closePallet?: boolean
  ) => {
    mutateState((s) => ({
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
    mutateState((s) => ({
      ...s,
      dispatches: [d, ...s.dispatches],
      pallets: s.pallets.map((p) =>
        d.palletIds.includes(p.id) ? { ...p, status: 'despachado' } : p
      ),
    }));
  };

  const ackDirective = (directiveId: string, operatorName: string) => {
    mutateState((s) => ({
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
    mutateState((s) => {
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
    mutateState((s) => ({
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
    mutateState((s) => ({ ...s, bagMovements: [m, ...s.bagMovements] }));

  const updateConfig = (cfg: AppConfig) =>
    mutateState((s) => ({ ...s, config: cfg }));

  const addUser = (u: AppUser) =>
    mutateState((s) => ({ ...s, users: [...s.users, u] }));

  const removeUser = (id: string) =>
    mutateState(
      (s) => ({
        ...s,
        users: s.users.filter((u) => u.id !== id),
      }),
      { forceReplace: true }
    );

  const toggleUserActive = (id: string, active: boolean) =>
    mutateState(
      (s) => ({
        ...s,
        users: s.users.map((u) => (u.id === id ? { ...u, active } : u)),
      }),
      { forceReplace: true }
    );

  const addSupplier = (sup: Supplier) =>
    mutateState((s) => ({ ...s, suppliers: [...s.suppliers, sup] }));

  const removeSupplier = (id: string) =>
    mutateState(
      (s) => ({
        ...s,
        suppliers: s.suppliers.filter((sup) => sup.id !== id),
      }),
      { forceReplace: true }
    );

  const addFreightCarrier = (c: FreightCarrier) =>
    mutateState((s) => ({
      ...s,
      freightCarriers: [...s.freightCarriers, c],
    }));

  const removeFreightCarrier = (id: string) =>
    mutateState(
      (s) => ({
        ...s,
        freightCarriers: s.freightCarriers.filter((c) => c.id !== id),
      }),
      { forceReplace: true }
    );

  const resetDemo = () => {
    const prevSnapshot = stateRef.current;
    const fresh = createInitialState();
    mutateState(() => fresh, { forceReplace: true, markCleared: true });
    void recordEncryptedAudit({
      action: 'VACIAR_SISTEMA',
      entityType: 'Sistema completo',
      entityId: 'all',
      summary: `Vaciado general (${prevSnapshot.receptions.length} ingresos, ${prevSnapshot.batches.length} lotes, ${prevSnapshot.dispatches.length} envíos)`,
      reason: 'Reinicio de registros desde Usuarios y Ajustes',
      actorName: currentUser.name,
      actorRole: currentUser.role,
      beforeSnapshot: {
        receptions: prevSnapshot.receptions.length,
        batches: prevSnapshot.batches.length,
        dispatches: prevSnapshot.dispatches.length,
        pallets: prevSnapshot.pallets.length,
      },
      afterSnapshot: null,
    });
  };

  // --- ACCIONES DE EDICIÓN Y BORRADO CON LOG INVIOLABLE CIFRADO (SOLO GERENTE) ---
  const logAudit = (
    action: AuditActionKind,
    entityType: string,
    entityId: string,
    summary: string,
    reason: string,
    beforeSnapshot: unknown,
    afterSnapshot: unknown
  ) => {
    void recordEncryptedAudit({
      action,
      entityType,
      entityId,
      summary,
      reason,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      beforeSnapshot,
      afterSnapshot,
    }).then((res) => {
      if (res.ok) {
        notify(
          `Acción registrada en log inviolable cifrado (#${res.seq}).`,
          'info'
        );
      } else {
        notify(
          'Cambio guardado, pero no se pudo sellar en el log cifrado del servidor.',
          'error'
        );
      }
    });
  };

  const editReception = (updated: ShavingReception, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.receptions.find((r) => r.id === updated.id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        receptions: s.receptions.map((r) =>
          r.id === updated.id ? updated : r
        ),
      }),
      { forceReplace: true }
    );
    logAudit(
      'EDITAR',
      'Ingreso de Viruta',
      updated.id,
      `${updated.paymentMode === 'por_tonelada' ? 'Por tonelada' : 'Por carga'} · ${updated.estimatedKg} kg ($${updated.costTotal.toLocaleString('es-AR')})`,
      reason,
      prev,
      updated
    );
  };

  const deleteReception = (id: string, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.receptions.find((r) => r.id === id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        receptions: s.receptions.filter((r) => r.id !== id),
        freightRecords: s.freightRecords.filter((fr) => fr.receptionId !== id),
      }),
      { forceReplace: true }
    );
    logAudit(
      'ELIMINAR',
      'Ingreso de Viruta',
      id,
      `${prev.paymentMode === 'por_tonelada' ? 'Por tonelada' : 'Por carga'} · ${prev.estimatedKg} kg ($${prev.costTotal.toLocaleString('es-AR')})`,
      reason,
      prev,
      null
    );
  };

  const editFreightRecord = (updated: FreightRecord, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.freightRecords.find((f) => f.id === updated.id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        freightRecords: s.freightRecords.map((fr) =>
          fr.id === updated.id ? updated : fr
        ),
        receptions: updated.receptionId
          ? s.receptions.map((r) =>
              r.id === updated.receptionId
                ? {
                    ...r,
                    freightCost: updated.amount,
                    freightOwnerType: updated.ownerType,
                    freightCarrierId: updated.carrierId,
                    freightCarrierName: updated.carrierName,
                    freightPlate: updated.vehiclePlate,
                  }
                : r
            )
          : s.receptions,
      }),
      { forceReplace: true }
    );
    logAudit(
      'EDITAR',
      'Flete de Recepción',
      updated.id,
      `${updated.carrierName} · $${updated.amount.toLocaleString('es-AR')}`,
      reason,
      prev,
      updated
    );
  };

  const deleteFreightRecord = (id: string, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.freightRecords.find((f) => f.id === id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        freightRecords: s.freightRecords.filter((fr) => fr.id !== id),
        receptions: prev.receptionId
          ? s.receptions.map((r) =>
              r.id === prev.receptionId
                ? {
                    ...r,
                    freightCost: 0,
                    freightCarrierId: undefined,
                    freightCarrierName: undefined,
                    freightPlate: undefined,
                  }
                : r
            )
          : s.receptions,
      }),
      { forceReplace: true }
    );
    logAudit(
      'ELIMINAR',
      'Flete de Recepción',
      id,
      `${prev.carrierName} · $${prev.amount.toLocaleString('es-AR')}`,
      reason,
      prev,
      null
    );
  };

  const editDispatch = (updated: DispatchRecord, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.dispatches.find((d) => d.id === updated.id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        dispatches: s.dispatches.map((d) =>
          d.id === updated.id ? updated : d
        ),
      }),
      { forceReplace: true }
    );
    logAudit(
      'EDITAR',
      'Envío / Despacho',
      updated.id,
      `${updated.clientName} · ${updated.totalPackages} paq. ($${updated.totalAmount.toLocaleString('es-AR')})`,
      reason,
      prev,
      updated
    );
  };

  const deleteDispatch = (id: string, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.dispatches.find((d) => d.id === id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        dispatches: s.dispatches.filter((d) => d.id !== id),
        pallets: s.pallets.map((p) =>
          prev.palletIds.includes(p.id) ? { ...p, status: 'estibado' } : p
        ),
      }),
      { forceReplace: true }
    );
    logAudit(
      'ELIMINAR',
      'Envío / Despacho',
      id,
      `${prev.clientName} · ${prev.totalPackages} paq.`,
      reason,
      prev,
      null
    );
  };

  const editBatch = (updated: PressBatch, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.batches.find((b) => b.id === updated.id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        batches: s.batches.map((b) => (b.id === updated.id ? updated : b)),
      }),
      { forceReplace: true }
    );
    logAudit(
      'EDITAR',
      'Lote de Paquetes',
      updated.id,
      `${updated.operatorName} · ${updated.packagesProduced} paq. (-${updated.rawKgConsumed} kg)`,
      reason,
      prev,
      updated
    );
  };

  const deleteBatch = (id: string, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.batches.find((b) => b.id === id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        batches: s.batches.filter((b) => b.id !== id),
      }),
      { forceReplace: true }
    );
    logAudit(
      'ELIMINAR',
      'Lote de Paquetes',
      id,
      `${prev.operatorName} · ${prev.packagesProduced} paq. (-${prev.rawKgConsumed} kg)`,
      reason,
      prev,
      null
    );
  };

  const deletePallet = (id: string, reason: string) => {
    if (role !== 'gerente') return;
    const prev = stateRef.current.pallets.find((p) => p.id === id);
    if (!prev) return;
    mutateState(
      (s) => ({
        ...s,
        pallets: s.pallets.filter((p) => p.id !== id),
      }),
      { forceReplace: true }
    );
    logAudit(
      'ELIMINAR',
      'Pallet',
      id,
      `${prev.palletCode} (${prev.packagesCount} paq.)`,
      reason,
      prev,
      null
    );
  };

  const availableTabs = useMemo(() => {
    const items: {
      key: TabKey;
      label: string;
      subtitle: string;
      icon: React.ReactNode;
    }[] = [];

    if (role === 'admin_tecnico') {
      items.push({
        key: 'admin_tecnico',
        label: 'Admin Técnico (Creador)',
        subtitle: 'Salud del sistema y cantidades físicas (sin dinero)',
        icon: <Activity size={17} />,
      });
      items.push({
        key: 'ayuda',
        label: 'Manual y Ayuda',
        subtitle: 'Guía de uso y preguntas frecuentes',
        icon: <HelpCircle size={17} />,
      });
      return items;
    }

    if (role === 'gerente') {
      items.push({
        key: 'gerencia',
        label: 'Gerencia (KPIs y Costos)',
        subtitle: 'Tablero financiero, gastos y pagos',
        icon: <LayoutDashboard size={17} />,
      });
      items.push({
        key: 'tesoreria',
        label: 'Tesorería (Bancos y Caja)',
        subtitle: 'Depósitos, transferencias, IIBB, Imp. Cheque y cobros',
        icon: <Landmark size={17} />,
      });
      items.push({
        key: 'afip',
        label: 'Gestiones AFIP / ARCA',
        subtitle: 'Optimizador fiscal, Libros IVA, simulador y ATM Misiones',
        icon: <FileSpreadsheet size={17} />,
      });
    }
    if (role === 'supervisor' || role === 'gerente') {
      items.push({
        key: 'recepcion',
        label: 'Recepción Viruta',
        subtitle: 'Ingresos por carga, tonelada y flete',
        icon: <Truck size={17} />,
      });
      items.push({
        key: 'despachos',
        label: 'Envíos / Despachos',
        subtitle: 'Salidas de cargas de paquetes y remitos',
        icon: <Send size={17} />,
      });
      items.push({
        key: 'stock',
        label: 'Stock y Pallets',
        subtitle: 'Bolsas, viruta disponible y armado de pallets',
        icon: <Boxes size={17} />,
      });
    }
    if (role === 'supervisor' || role === 'gerente') {
      items.push({
        key: 'supervisor',
        label: 'Supervisor',
        subtitle: 'Prensa, muestreo 13–15 kg y cierre de turno',
        icon: <ClipboardCheck size={17} />,
      });
    }
    if (role === 'operario' || role === 'gerente') {
      items.push({
        key: 'operacion',
        label: 'Operario (Planta)',
        subtitle: 'Confirmar paquetes hechos y estado de máquina',
        icon: <Factory size={17} />,
      });
    }
    if (role === 'gerente') {
      items.push({
        key: 'rendimientos',
        label: 'Rendimientos',
        subtitle: 'Capacidad actual, simulador y proveedores',
        icon: <Calculator size={17} />,
      });
      items.push({
        key: 'organizacion',
        label: 'Usuarios y Ajustes',
        subtitle: 'Accesos por PIN, parámetros y catálogos',
        icon: <BookOpen size={17} />,
      });
    }
    items.push({
      key: 'ayuda',
      label: 'Manual y Ayuda',
      subtitle: 'Guía de uso paso a paso y preguntas frecuentes',
      icon: <HelpCircle size={17} />,
    });
    return items;
  }, [role]);

  const activeTabMeta =
    availableTabs.find((t) => t.key === tab) || availableTabs[0];

  const linkedLoginUser =
    publicAuthInfo?.linkedUser ||
    (urlTargetUserId
      ? state.users.find((u) => u.id === urlTargetUserId) || null
      : null);

  const brandCompanyName =
    publicAuthInfo?.companyName || state.config.companyName;
  const brandLocation = publicAuthInfo?.location || state.config.location;

  // Si aún no inició sesión, mostrar pantalla limpia de ingreso individual (sin listar perfiles ajenos)
  if (!authenticatedUserId) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <div className="brand">
            <div className="brand-badge">
              <Factory size={21} />
            </div>
            <div>
              <h1>{brandCompanyName}</h1>
              <small>{brandLocation} · Colchón Sanitario</small>
            </div>
          </div>
          <div className="topbar-actions">
            <span className={`status-pill ${isOnline ? '' : 'offline'}`}>
              {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
              {isOnline ? 'En línea (PWA)' : 'Sin conexión'}
            </span>
          </div>
        </header>

        <main
          className="main-content"
          style={{
            display: 'grid',
            placeItems: 'center',
            minHeight: 'calc(100vh - 80px)',
          }}
        >
          <div className="card" style={{ maxWidth: 420, width: '100%' }}>
            {!authChecked ? (
              <div style={{ textAlign: 'center', padding: '18px 0', color: 'var(--text-muted)' }}>
                Verificando sesión segura...
              </div>
            ) : !showRecoverForm ? (
              <>
                <h3 className="card-title" style={{ marginBottom: 6 }}>
                  <Lock size={19} /> Acceso Individual a la App
                </h3>
                {linkedLoginUser ? (
                  <p
                    style={{
                      fontSize: '0.88rem',
                      color: 'var(--text-muted)',
                      marginTop: 0,
                    }}
                  >
                    Perfil: <strong>{linkedLoginUser.name}</strong> (
                    {ROLE_LABELS[linkedLoginUser.role]}). Ingresá tu PIN personal.
                  </p>
                ) : (
                  <p
                    style={{
                      fontSize: '0.88rem',
                      color: 'var(--text-muted)',
                      marginTop: 0,
                    }}
                  >
                    Ingresá tu PIN personal para acceder directamente a tu perfil.
                  </p>
                )}

                <form
                  onSubmit={(e) => void handleInitialPinLogin(e)}
                  className="form-stack"
                >
                  <div className="field">
                    <label>PIN personal</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      autoFocus
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value);
                        setPinError(null);
                      }}
                      placeholder="****"
                      required
                    />
                  </div>

                  {pinError && (
                    <div style={{ color: 'var(--danger)', fontSize: '0.84rem' }}>
                      {pinError}
                    </div>
                  )}

                  <button type="submit" className="btn btn-primary">
                    Ingresar a mi Perfil
                  </button>
                </form>

                {(!linkedLoginUser || linkedLoginUser.role === 'gerente') && (
                  <div style={{ marginTop: 14, textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => {
                        setShowRecoverForm(true);
                        setRecoverError(null);
                      }}
                    >
                      <KeyRound size={14} /> ¿Olvidaste tu PIN de Gerencia?
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <h3 className="card-title" style={{ marginBottom: 6 }}>
                  <KeyRound size={19} /> Recuperar PIN de Gerencia
                </h3>
                <p
                  style={{
                    fontSize: '0.84rem',
                    color: 'var(--text-muted)',
                    marginTop: 0,
                  }}
                >
                  Ingresá uno de tus 6 códigos de respaldo de un solo uso y definí un nuevo PIN. Si no tenés los códigos, ejecutá{' '}
                  <code>npm run reset-manager-pin</code> en la PC servidor.
                </p>
                <form
                  onSubmit={(e) => void handleRecoverPinSubmit(e)}
                  className="form-stack"
                >
                  <div className="field">
                    <label>Código de recuperación</label>
                    <input
                      type="text"
                      autoFocus
                      value={recoverCode}
                      onChange={(e) => {
                        setRecoverCode(e.target.value);
                        setRecoverError(null);
                      }}
                      placeholder="VP-XXXX-XXXX"
                      required
                    />
                  </div>
                  <div className="subgrid-2">
                    <div className="field">
                      <label>Nuevo PIN</label>
                      <input
                        type="password"
                        minLength={4}
                        maxLength={12}
                        value={recoverNewPin}
                        onChange={(e) => setRecoverNewPin(e.target.value)}
                        placeholder="4-12 car."
                        required
                      />
                    </div>
                    <div className="field">
                      <label>Confirmar PIN</label>
                      <input
                        type="password"
                        minLength={4}
                        maxLength={12}
                        value={recoverConfirmPin}
                        onChange={(e) => setRecoverConfirmPin(e.target.value)}
                        placeholder="Repetir PIN"
                        required
                      />
                    </div>
                  </div>
                  {recoverError && (
                    <div style={{ color: 'var(--danger)', fontSize: '0.84rem' }}>
                      {recoverError}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setShowRecoverForm(false)}
                    >
                      Volver al ingreso
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={recoverBusy}
                    >
                      Restablecer PIN
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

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
          {availableTabs.length > 1 && activeTabMeta && (
            <div className="nav-dropdown" ref={navMenuRef}>
              <button
                type="button"
                className="nav-dropdown-trigger"
                onClick={() => setNavMenuOpen((o) => !o)}
                aria-expanded={navMenuOpen}
              >
                <span className="nav-dropdown-trigger-label">
                  {activeTabMeta.icon}
                  <span>{activeTabMeta.label}</span>
                </span>
                <ChevronDown
                  size={16}
                  style={{
                    transform: navMenuOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.15s',
                    flexShrink: 0,
                  }}
                />
              </button>

              {navMenuOpen && (
                <div className="nav-dropdown-menu" role="menu">
                  <div className="nav-dropdown-header">Cambiar de sección</div>
                  {availableTabs.map((item) => {
                    const isActive = item.key === tab;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="menuitem"
                        className={`nav-dropdown-item ${
                          isActive ? 'active' : ''
                        }`}
                        onClick={() => {
                          setTab(item.key);
                          setNavMenuOpen(false);
                        }}
                      >
                        <span className="nav-dropdown-item-icon">
                          {item.icon}
                        </span>
                        <span className="nav-dropdown-item-text">
                          <strong>{item.label}</strong>
                          <small>{item.subtitle}</small>
                        </span>
                        {isActive && (
                          <Check
                            size={16}
                            style={{ color: 'var(--primary)', flexShrink: 0 }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className={`status-pill ${isOnline ? '' : 'offline'}`}
            style={{ border: 'none', cursor: 'pointer' }}
            onClick={() => void syncWithServer(true)}
            title={
              lastSyncedAt
                ? `Sincronización automática cada 10s (Última: ${lastSyncedAt}) — Tocar para sincronizar ahora`
                : 'Sincronización automática cada 10s — Tocar para sincronizar ahora'
            }
          >
            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            {isOnline ? 'Sync 10s' : 'Sin conexión'}
            <RefreshCw
              size={13}
              style={{
                animation: isSyncing ? 'spin 0.8s linear infinite' : 'none',
              }}
            />
          </button>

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
            style={{
              background:
                tab === 'ayuda' ? '#fff' : 'rgba(255, 255, 255, 0.16)',
              color: tab === 'ayuda' ? 'var(--primary)' : '#fff',
              border: '1px solid rgba(255, 255, 255, 0.35)',
            }}
            onClick={() => {
              setTab('ayuda');
              setNavMenuOpen(false);
            }}
            title="Abrir Manual de Uso y Ayuda"
          >
            <HelpCircle size={15} /> Ayuda
          </button>

          <button
            type="button"
            className="btn btn-sm"
            style={{ background: '#fff', color: 'var(--primary)' }}
            onClick={openProfileModal}
          >
            <UserCheck size={15} />
            {currentUser.name} ({ROLE_LABELS[role]})
          </button>
        </div>
      </header>

      <main className="main-content">
        {tab === 'admin_tecnico' && role === 'admin_tecnico' && (
          <CreatorAdminPanel
            state={state}
            stock={stock}
            receptionOverview={receptionOverview}
            yields={yields}
            alerts={alerts}
            isOnline={isOnline}
            lastSyncedAt={lastSyncedAt}
          />
        )}

        {tab === 'recepcion' && (role === 'supervisor' || role === 'gerente') && (
          <ShavingReceptionPanel
            state={state}
            currentUser={currentUser}
            overview={receptionOverview}
            onAddReception={addReception}
            onSaveReceptionFreight={saveReceptionFreight}
            onAddSupplier={addSupplier}
            onAddFreightCarrier={addFreightCarrier}
            onEditReception={editReception}
            onDeleteReception={deleteReception}
            onEditFreightRecord={editFreightRecord}
            onDeleteFreightRecord={deleteFreightRecord}
          />
        )}

        {tab === 'despachos' && (role === 'supervisor' || role === 'gerente') && (
          <DispatchesPanel
            state={state}
            currentUser={currentUser}
            stock={stock}
            onAddDispatch={addDispatch}
            onVerifyDispatch={verifyDispatch}
            onUpdateDispatchFinance={updateDispatchFinance}
            onAuditRecord={auditRecord}
            onEditDispatch={editDispatch}
            onDeleteDispatch={deleteDispatch}
            onRegisterClientPayment={registerClientPayment}
          />
        )}

        {tab === 'tesoreria' && role === 'gerente' && (
          <TreasuryPanel
            state={state}
            currentUser={currentUser}
            onAddTreasuryAccount={addTreasuryAccount}
            onToggleTreasuryAccount={toggleTreasuryAccount}
            onAddTreasuryMovement={addTreasuryMovement}
            onAddTransferBetweenAccounts={addTransferBetweenAccounts}
            onReverseTreasuryMovement={reverseTreasuryMovement}
            onRegisterClientPayment={registerClientPayment}
            onRegisterClientAdvance={registerClientAdvance}
            onAddInvoice={addInvoice}
            onEditInvoice={editInvoice}
            onCancelInvoice={cancelInvoice}
          />
        )}

        {tab === 'afip' && role === 'gerente' && (
          <AfipPanel
            state={state}
            currentUser={currentUser}
            stock={stock}
            financials={financials}
            onUpdateFiscalProfile={updateFiscalProfile}
            onSaveAfipPeriodSettings={saveAfipPeriodSettings}
            onAddInvoice={addInvoice}
          />
        )}

        {tab === 'operacion' && (
          <OperatorWorkflow
            state={state}
            currentUser={currentUser}
            onAddBatch={addBatch}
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
          />
        )}

        {tab === 'gerencia' && (
          <EmployerDashboard
            state={state}
            stock={stock}
            receptionOverview={receptionOverview}
            yields={yields}
            financials={financials}
            alerts={alerts}
            onAuditRecord={auditRecord}
            onUpdateReceptionFinance={updateReceptionFinance}
            onAddExpense={addExpense}
            onAddDirective={addDirective}
            onMarkBatchesPaid={markBatchesPaid}
            onMarkReceptionsPaid={markReceptionsPaid}
            onMarkFreightPaid={markFreightPaid}
            onPayResaleSupplier={payResaleSupplier}
            onUpdateBagRate={updateBagRate}
            onEditBatch={editBatch}
            onDeleteBatch={deleteBatch}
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

        {tab === 'stock' && (role === 'supervisor' || role === 'gerente') && (
          <StockAndPallets
            state={state}
            currentUser={currentUser}
            stock={stock}
            receptionOverview={receptionOverview}
            role={role}
            onAddBagMovement={addBagMovement}
            onAddPallet={addPallet}
            onUpdatePalletCount={updatePalletCount}
            onDeletePallet={deletePallet}
            onAddResalePurchase={addResalePurchase}
            onPayResalePurchase={payResalePurchase}
          />
        )}

        {tab === 'organizacion' && role === 'gerente' && (
          <GuideAndSettings
            state={state}
            currentUserId={currentUser.id}
            onUpdateConfig={updateConfig}
            onAddUser={addUser}
            onRemoveUser={removeUser}
            onToggleUserActive={toggleUserActive}
            onAddSupplier={addSupplier}
            onRemoveSupplier={removeSupplier}
            onAddFreightCarrier={addFreightCarrier}
            onRemoveFreightCarrier={removeFreightCarrier}
            onResetDemo={resetDemo}
          />
        )}

        {tab === 'ayuda' && (
          <HelpManualPanel role={role} config={state.config} />
        )}
      </main>

      {showProfileModal && (
        <div className="modal-backdrop">
          <div className="modal-box">
            {role === 'gerente' ? (
              <>
                <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
                  Perfiles del Sistema (Vista Gerente)
                </h3>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                  Como Gerente podés visualizar todos los perfiles o cerrar sesión.
                </p>
                <form onSubmit={handleManagerProfileSwitch} className="form-stack">
                  <div className="field">
                    <label>Seleccionar perfil</label>
                    <select
                      value={selectedSwitchUserId}
                      onChange={(e) => setSelectedSwitchUserId(e.target.value)}
                    >
                      {state.users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} — {ROLE_LABELS[u.role]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      justifyContent: 'space-between',
                      marginTop: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={handleLogout}
                    >
                      <LogOut size={15} /> Cerrar sesión
                    </button>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setShowProfileModal(false)}
                      >
                        Cancelar
                      </button>
                      <button type="submit" className="btn btn-primary btn-sm">
                        Ver Perfil
                      </button>
                    </div>
                  </div>
                </form>
              </>
            ) : (
              <>
                <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
                  Mi Perfil Activo
                </h3>
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: '#f8faf8',
                    border: '1px solid var(--border)',
                    marginBottom: 14,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                    {currentUser.name}
                  </div>
                  <div
                    style={{
                      fontSize: '0.84rem',
                      color: 'var(--text-muted)',
                      marginTop: 2,
                    }}
                  >
                    Rol asignado: <strong>{ROLE_LABELS[role]}</strong>
                  </div>
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={handleLogout}
                  >
                    <LogOut size={15} /> Cerrar sesión
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowProfileModal(false)}
                  >
                    Cerrar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
