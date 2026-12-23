import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CreditCard,
  DollarSign,
  Eye,
  FileText,
  Landmark,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Share2,
  ShieldAlert,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  type AppState,
  type AppUser,
  BANK_TAX_CATEGORIES,
  type DispatchRecord,
  type InvoiceDirection,
  type InvoiceKind,
  type InvoiceRecord,
  TREASURY_CATEGORY_LABELS,
  TREASURY_METHOD_LABELS,
  type TreasuryAccount,
  type TreasuryAccountType,
  type TreasuryCategory,
  type TreasuryMethod,
  type TreasuryMovement,
} from '../types/domain';
import {
  calculateReceivablesSummary,
  calculateTreasurySummary,
  getClientStatement,
  getDispatchPaymentSummary,
} from '../services/calculations';
import {
  parseAfipQrUrl,
  processUploadedInvoiceFile,
} from '../services/afipQr';
import { useToast } from './ToastNotification';

interface Props {
  state: AppState;
  currentUser: AppUser;
  onAddTreasuryAccount: (acc: TreasuryAccount) => void;
  onToggleTreasuryAccount: (accountId: string, active: boolean) => void;
  onAddTreasuryMovement: (mov: {
    accountId: string;
    direction: 'ingreso' | 'egreso';
    method: TreasuryMethod;
    category: TreasuryCategory;
    amount: number;
    date: string;
    referenceNumber?: string;
    detail: string;
    notes?: string;
  }) => void;
  onAddTransferBetweenAccounts: (payload: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    method: TreasuryMethod;
    date: string;
    referenceNumber?: string;
    detail: string;
  }) => void;
  onReverseTreasuryMovement: (movementId: string, reason: string) => void;
  onRegisterClientPayment: (payload: {
    dispatchId: string;
    amount: number;
    method: TreasuryMethod;
    accountId: string;
    date: string;
    referenceNumber?: string;
    notes?: string;
  }) => void;
  onRegisterClientAdvance: (payload: {
    clientName: string;
    amount: number;
    method: TreasuryMethod;
    accountId: string;
    date: string;
    referenceNumber?: string;
    notes?: string;
  }) => void;
  onAddInvoice: (inv: InvoiceRecord) => void;
  onEditInvoice: (updated: InvoiceRecord, reason: string) => void;
  onCancelInvoice: (invoiceId: string, reason: string) => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TreasuryPanel: React.FC<Props> = ({
  state,
  currentUser,
  onAddTreasuryAccount,
  onToggleTreasuryAccount,
  onAddTreasuryMovement,
  onAddTransferBetweenAccounts,
  onReverseTreasuryMovement,
  onRegisterClientPayment,
  onRegisterClientAdvance,
  onAddInvoice,
  onEditInvoice,
  onCancelInvoice,
}) => {
  const { notify } = useToast();
  const treasury = useMemo(() => calculateTreasurySummary(state), [state]);
  const receivables = useMemo(() => calculateReceivablesSummary(state), [state]);

  const activeAccounts = state.treasuryAccounts.filter((a) => a.active);
  const bankAccounts = activeAccounts.filter((a) => a.type === 'banco');

  // Form tabs: movimiento | impuesto | pase | factura
  const [formMode, setFormMode] = useState<
    'movimiento' | 'impuesto' | 'pase' | 'factura'
  >('movimiento');

  // Sección visible de Agregar Caja / Banco
  const [showAddAccountBox, setShowAddAccountBox] = useState(false);

  // Facturas digitales (subida + lectura automática QR AFIP)
  const [invDate, setInvDate] = useState(getTodayIso);
  const [invDirection, setInvDirection] = useState<InvoiceDirection>('venta');
  const [invKind, setInvKind] = useState<InvoiceKind>('Factura A');
  const [invFiscalCat, setInvFiscalCat] = useState<'fiscal_afip' | 'interno'>(
    'fiscal_afip'
  );
  const [invNumber, setInvNumber] = useState('');
  const [invCuit, setInvCuit] = useState('');
  const [invCounterparty, setInvCounterparty] = useState('');
  const [invNet, setInvNet] = useState('');
  const [invVat, setInvVat] = useState('');
  const [invExempt, setInvExempt] = useState('');
  const [invPerceptions, setInvPerceptions] = useState('');
  const [invImputationPeriod, setInvImputationPeriod] = useState(() =>
    getTodayIso().slice(0, 7)
  );
  const [invTotal, setInvTotal] = useState('');
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(
    null
  );
  const [editInvReason, setEditInvReason] = useState('');
  const [invCae, setInvCae] = useState('');
  const [invLinkedDispatchId, setInvLinkedDispatchId] = useState('');
  const [invNotes, setInvNotes] = useState('');
  const [invQrInput, setInvQrInput] = useState('');
  const [invFileDataUrl, setInvFileDataUrl] = useState<string | undefined>(
    undefined
  );
  const [invFileName, setInvFileName] = useState<string | undefined>(undefined);
  const [invFileMime, setInvFileMime] = useState<string | undefined>(undefined);
  const [invAutoQr, setInvAutoQr] = useState(false);
  const [invExtractStatus, setInvExtractStatus] = useState<string | null>(null);
  const [invFilterDir, setInvFilterDir] = useState<'all' | 'venta' | 'compra'>(
    'all'
  );
  const [invFilterFiscal, setInvFilterFiscal] = useState<
    'all' | 'fiscal_afip' | 'interno'
  >('all');
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(
    null
  );
  const [cancelingInvoice, setCancelingInvoice] =
    useState<InvoiceRecord | null>(null);
  const [cancelInvReason, setCancelInvReason] = useState('');

  // Form Movimiento General
  const [movDate, setMovDate] = useState(getTodayIso);
  const [movAccountId, setMovAccountId] = useState(
    () => bankAccounts[0]?.id || activeAccounts[0]?.id || ''
  );
  const [movDirection, setMovDirection] = useState<'ingreso' | 'egreso'>(
    'ingreso'
  );
  const [movMethod, setMovMethod] = useState<TreasuryMethod>('transferencia');
  const [movCategory, setMovCategory] = useState<TreasuryCategory>(
    'transferencia_recibida'
  );
  const [movAmount, setMovAmount] = useState('');
  const [movRef, setMovRef] = useState('');
  const [movDetail, setMovDetail] = useState('');

  // Form Impuesto / Gasto Bancario
  const [taxDate, setTaxDate] = useState(getTodayIso);
  const [taxBankId, setTaxBankId] = useState(
    () => bankAccounts[0]?.id || activeAccounts[0]?.id || ''
  );
  const [taxCategory, setTaxCategory] = useState<TreasuryCategory>('iibb');
  const [taxAmount, setTaxAmount] = useState('');
  const [taxRef, setTaxRef] = useState('');
  const [taxDetail, setTaxDetail] = useState('');

  // Form Pase Caja <-> Banco
  const [trDate, setTrDate] = useState(getTodayIso);
  const [trFromId, setTrFromId] = useState(
    () => activeAccounts.find((a) => a.type === 'caja')?.id || activeAccounts[0]?.id || ''
  );
  const [trToId, setTrToId] = useState(
    () => bankAccounts[0]?.id || activeAccounts[1]?.id || ''
  );
  const [trAmount, setTrAmount] = useState('');
  const [trMethod, setTrMethod] = useState<TreasuryMethod>('deposito');
  const [trRef, setTrRef] = useState('');
  const [trDetail, setTrDetail] = useState('Depósito en banco desde caja');

  // Nueva cuenta bancaria / caja
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<TreasuryAccountType>('caja');
  const [newAccBank, setNewAccBank] = useState('');
  const [newAccLabel, setNewAccLabel] = useState('');
  const [newAccInitial, setNewAccInitial] = useState('0');

  // Anulación con contraasiento
  const [reversingMov, setReversingMov] = useState<TreasuryMovement | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  // Ficha de Cuenta Corriente de Cliente + Anticipo
  const [statementClientName, setStatementClientName] = useState<string | null>(
    null
  );
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advClientName, setAdvClientName] = useState('');
  const [advDate, setAdvDate] = useState(getTodayIso);
  const [advAmount, setAdvAmount] = useState('');
  const [advMethod, setAdvMethod] = useState<TreasuryMethod>('transferencia');
  const [advAccountId, setAdvAccountId] = useState(
    () => bankAccounts[0]?.id || activeAccounts[0]?.id || ''
  );
  const [advRef, setAdvRef] = useState('');
  const [advNotes, setAdvNotes] = useState('');

  const clientStatement = useMemo(
    () =>
      statementClientName
        ? getClientStatement(state, statementClientName)
        : null,
    [state, statementClientName]
  );

  // Cobro a cliente desde Tesorería
  const [collectingDispatch, setCollectingDispatch] =
    useState<DispatchRecord | null>(null);
  const [colDate, setColDate] = useState(getTodayIso);
  const [colAmount, setColAmount] = useState('');
  const [colMethod, setColMethod] = useState<TreasuryMethod>('transferencia');
  const [colAccountId, setColAccountId] = useState(
    () => bankAccounts[0]?.id || activeAccounts[0]?.id || ''
  );
  const [colRef, setColRef] = useState('');
  const [colNotes, setColNotes] = useState('');

  // Filtros del libro de movimientos
  const [filterAccount, setFilterAccount] = useState('all');
  const [filterType, setFilterType] = useState<
    'all' | 'ingreso' | 'egreso' | 'impuestos'
  >('all');
  const [filterText, setFilterText] = useState('');

  const accountNameById = (id: string) =>
    state.treasuryAccounts.find((a) => a.id === id)?.name || 'Cuenta';

  const handleSubmitMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(movAmount) || 0;
    if (!movAccountId) {
      notify('Seleccioná una cuenta de Caja o Banco.', 'error');
      return;
    }
    if (amt <= 0) {
      notify('El importe debe ser mayor a $0.', 'error');
      return;
    }
    if (!movDetail.trim()) {
      notify('Ingresá el detalle del movimiento.', 'error');
      return;
    }
    onAddTreasuryMovement({
      accountId: movAccountId,
      direction: movDirection,
      method: movMethod,
      category: movCategory,
      amount: amt,
      date: movDate,
      referenceNumber: movRef.trim() || undefined,
      detail: movDetail.trim(),
    });
    setMovAmount('');
    setMovRef('');
    setMovDetail('');
    notify(
      `Guardado: ${movDirection === 'ingreso' ? 'ingreso' : 'egreso'} de $${amt.toLocaleString('es-AR')} registrado.`,
      'success'
    );
  };

  const handleSubmitTax = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(taxAmount) || 0;
    if (!taxBankId) {
      notify('Seleccioná el Banco o cuenta.', 'error');
      return;
    }
    if (amt <= 0) {
      notify('El importe debe ser mayor a $0.', 'error');
      return;
    }
    onAddTreasuryMovement({
      accountId: taxBankId,
      direction: 'egreso',
      method: 'debito_automatico',
      category: taxCategory,
      amount: amt,
      date: taxDate,
      referenceNumber: taxRef.trim() || undefined,
      detail:
        taxDetail.trim() || TREASURY_CATEGORY_LABELS[taxCategory],
    });
    setTaxAmount('');
    setTaxRef('');
    setTaxDetail('');
    notify(
      `Guardado: ${TREASURY_CATEGORY_LABELS[taxCategory]} ($${amt.toLocaleString('es-AR')}) descontado del banco.`,
      'success'
    );
  };

  const handleSubmitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(trAmount) || 0;
    if (!trFromId || !trToId || trFromId === trToId) {
      notify('Elegí dos cuentas distintas (Origen y Destino).', 'error');
      return;
    }
    if (amt <= 0) {
      notify('El importe del pase debe ser mayor a $0.', 'error');
      return;
    }
    onAddTransferBetweenAccounts({
      fromAccountId: trFromId,
      toAccountId: trToId,
      amount: amt,
      method: trMethod,
      date: trDate,
      referenceNumber: trRef.trim() || undefined,
      detail:
        trDetail.trim() ||
        `Pase ${accountNameById(trFromId)} → ${accountNameById(trToId)}`,
    });
    setTrAmount('');
    setTrRef('');
    notify(
      `Guardado: pase de $${amt.toLocaleString('es-AR')} registrado entre cuentas.`,
      'success'
    );
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) {
      notify('Ingresá el nombre de la cuenta o caja.', 'error');
      return;
    }
    const initial = Number(newAccInitial);
    if (!Number.isFinite(initial)) {
      notify('El saldo inicial debe ser un número válido.', 'error');
      return;
    }
    onAddTreasuryAccount({
      id: 'acc-' + Date.now(),
      name: newAccName.trim(),
      type: newAccType,
      bankName: newAccType === 'banco' ? newAccBank.trim() || newAccName.trim() : undefined,
      accountLabel: newAccLabel.trim() || undefined,
      initialBalance: initial,
      active: true,
      createdAt: new Date().toISOString(),
    });
    setNewAccName('');
    setNewAccBank('');
    setNewAccLabel('');
    setNewAccInitial('0');
    setShowAddAccountBox(false);
    notify('Guardado: nueva cuenta agregada a Tesorería.', 'success');
  };

  const applyExtractedAfip = (ext: ReturnType<typeof parseAfipQrUrl>) => {
    if (!ext) return;
    if (ext.date) setInvDate(ext.date);
    if (ext.invoiceKind) setInvKind(ext.invoiceKind);
    if (ext.invoiceNumber) setInvNumber(ext.invoiceNumber);
    if (ext.emitterCuit) setInvCuit(ext.emitterCuit);
    if (ext.totalAmount !== undefined) setInvTotal(String(ext.totalAmount));
    if (ext.cae) setInvCae(ext.cae);
    setInvAutoQr(ext.source === 'qr_afip');
    setInvExtractStatus(ext.message);
  };

  const handleInvoiceFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await processUploadedInvoiceFile(file);
    if (!res.ok) {
      notify(res.error, 'error');
      return;
    }
    setInvFileDataUrl(res.fileDataUrl);
    setInvFileName(res.fileName);
    setInvFileMime(res.fileMimeType);
    applyExtractedAfip(res.extracted);
    if (res.extracted.source === 'qr_afip') {
      notify('QR AFIP/ARCA detectado: datos cargados automáticamente.', 'success');
    } else {
      notify('Archivo adjuntado a la factura.', 'info');
    }
  };

  const handleQrUrlPaste = (val: string) => {
    setInvQrInput(val);
    const parsed = parseAfipQrUrl(val);
    if (parsed) {
      applyExtractedAfip(parsed);
      notify('QR AFIP/ARCA decodificado automáticamente.', 'success');
    }
  };

  const handleSubmitInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(invTotal) || 0;
    if (total <= 0) {
      notify('Ingresá un importe total mayor a $0.', 'error');
      return;
    }
    if (!invCounterparty.trim() || !invNumber.trim()) {
      notify('Completá el número de factura y cliente/proveedor.', 'error');
      return;
    }
    const ts =
      invDate === getTodayIso()
        ? new Date().toISOString()
        : new Date(`${invDate}T12:00:00`).toISOString();

    const record: InvoiceRecord = {
      id: 'inv-' + Date.now(),
      timestamp: ts,
      date: invDate,
      direction: invDirection,
      invoiceKind: invKind,
      invoiceNumber: invNumber.trim(),
      cuit: invCuit.trim() || undefined,
      counterpartyName: invCounterparty.trim(),
      netAmount: Number(invNet) > 0 ? Number(invNet) : undefined,
      vatAmount: Number(invVat) > 0 ? Number(invVat) : undefined,
      exemptAmount: Number(invExempt) > 0 ? Number(invExempt) : undefined,
      perceptionsAmount:
        Number(invPerceptions) > 0 ? Number(invPerceptions) : undefined,
      imputationPeriod: invImputationPeriod || invDate.slice(0, 7),
      totalAmount: total,
      cae: invCae.trim() || undefined,
      fiscalCategory: invFiscalCat,
      linkedDispatchId: invLinkedDispatchId || undefined,
      fileDataUrl: invFileDataUrl,
      fileName: invFileName,
      fileMimeType: invFileMime,
      autoExtractedFromQr: invAutoQr,
      status: 'vigente',
      createdBy: currentUser.name,
      notes: invNotes.trim() || undefined,
    };
    onAddInvoice(record);
    setInvNumber('');
    setInvCuit('');
    setInvCounterparty('');
    setInvNet('');
    setInvVat('');
    setInvExempt('');
    setInvPerceptions('');
    setInvTotal('');
    setInvCae('');
    setInvLinkedDispatchId('');
    setInvNotes('');
    setInvQrInput('');
    setInvFileDataUrl(undefined);
    setInvFileName(undefined);
    setInvFileMime(undefined);
    setInvAutoQr(false);
    setInvExtractStatus(null);
    notify(
      `Guardado: ${record.invoiceKind} ${record.invoiceNumber} registrada.`,
      'success'
    );
  };

  const filteredInvoices = useMemo(() => {
    return (state.invoices || []).filter((inv) => {
      if (invFilterDir !== 'all' && inv.direction !== invFilterDir) return false;
      if (invFilterFiscal !== 'all' && inv.fiscalCategory !== invFilterFiscal) {
        return false;
      }
      return true;
    });
  }, [state.invoices, invFilterDir, invFilterFiscal]);

  const pendingDispatches = useMemo(() => {
    return state.dispatches
      .map((d) => ({
        dispatch: d,
        pay: getDispatchPaymentSummary(d, state.clientPayments || []),
      }))
      .filter((row) => (row.dispatch.totalAmount || 0) > 0 && row.pay.pendingAmount > 0);
  }, [state.dispatches, state.clientPayments]);

  const filteredMovements = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return (state.treasuryMovements || []).filter((m) => {
      if (filterAccount !== 'all' && m.accountId !== filterAccount) return false;
      if (filterType === 'ingreso' && m.direction !== 'ingreso') return false;
      if (filterType === 'egreso' && m.direction !== 'egreso') return false;
      if (
        filterType === 'impuestos' &&
        !BANK_TAX_CATEGORIES.includes(m.category)
      ) {
        return false;
      }
      if (q) {
        const hay = `${m.detail} ${m.referenceNumber || ''} ${TREASURY_CATEGORY_LABELS[m.category] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.treasuryMovements, filterAccount, filterType, filterText]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Tesorería: Bancos, Caja, Impuestos y Cobros</h2>
          <p>
            Movimientos de depósitos y transferencias, impuestos bancarios (IIBB, Imp. al Cheque), caja y cuenta corriente de clientes.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setShowAddAccountBox((v) => !v)}
        >
          <Plus size={15} /> Agregar Caja / Banco
        </button>
      </div>

      {/* KPIs principales de Tesorería */}
      <div className="kpi-grid">
        <div className="kpi-card" style={{ background: '#ecfdf3' }}>
          <div className="kpi-label">
            Total Líquido (Caja + Bancos) <DollarSign size={16} />
          </div>
          <div className="kpi-value">
            ${treasury.totalLiquid.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Caja: ${treasury.totalCash.toLocaleString('es-AR')} · Bancos: $
            {treasury.totalBanks.toLocaleString('es-AR')}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Caja Efectivo <Wallet size={16} />
          </div>
          <div className="kpi-value">
            ${treasury.totalCash.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            {treasury.accounts.filter((a) => a.account.type === 'caja').length}{' '}
            caja(s) activa(s)
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#eff8ff' }}>
          <div className="kpi-label">
            Saldo en Bancos <Landmark size={16} />
          </div>
          <div className="kpi-value">
            ${treasury.totalBanks.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            {treasury.accounts.filter((a) => a.account.type === 'banco').length}{' '}
            cuenta(s) bancaria(s)
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#fff9ed' }}>
          <div className="kpi-label">
            Por Cobrar Clientes <CreditCard size={16} />
          </div>
          <div className="kpi-value">
            ${receivables.totalPending.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Cobrado: ${receivables.totalCollected.toLocaleString('es-AR')}
            {receivables.totalAdvancesInFavor > 0
              ? ` · Anticipos a favor: $${receivables.totalAdvancesInFavor.toLocaleString('es-AR')}`
              : ` de $${receivables.totalBilled.toLocaleString('es-AR')}`}
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#fef3f2' }}>
          <div className="kpi-label">
            Impuestos y Gastos Bancarios <Receipt size={16} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--danger)' }}>
            ${treasury.bankTaxesTotal.toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            IIBB ${(treasury.bankTaxesByCategory.iibb || 0).toLocaleString('es-AR')} ·
            Cheque $
            {(treasury.bankTaxesByCategory.impuesto_cheque || 0).toLocaleString('es-AR')}
          </div>
        </div>
      </div>

      {/* Saldos individuales por Cuenta + Sección Administrar / Agregar Cajas y Bancos */}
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
            <Building2 size={18} /> Cajas y Cuentas Bancarias
          </h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                setNewAccType('caja');
                setNewAccName('Caja Fiscal / AFIP');
                setNewAccLabel('Blanco / AFIP');
                setShowAddAccountBox(true);
              }}
            >
              + Caja Fiscal / AFIP
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                setNewAccType('caja');
                setNewAccName('Caja 2 (Secundaria)');
                setNewAccLabel('Interna / Caja 2');
                setShowAddAccountBox(true);
              }}
            >
              + Caja 2
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                setNewAccType('banco');
                setNewAccName('');
                setNewAccLabel('');
                setShowAddAccountBox(true);
              }}
            >
              + Nuevo Banco
            </button>
          </div>
        </div>

        {showAddAccountBox && (
          <form
            onSubmit={handleCreateAccount}
            style={{
              padding: 12,
              borderRadius: 10,
              background: '#f8faf8',
              border: '1px solid var(--border)',
              marginBottom: 14,
            }}
            className="form-stack"
          >
            <strong style={{ color: 'var(--primary)', fontSize: '0.92rem' }}>
              Crear Nueva Caja o Cuenta Bancaria
            </strong>
            <div className="form-grid">
              <div className="field">
                <label>Tipo</label>
                <select
                  value={newAccType}
                  onChange={(e) =>
                    setNewAccType(e.target.value as TreasuryAccountType)
                  }
                >
                  <option value="caja">Caja Efectivo</option>
                  <option value="banco">Cuenta Bancaria</option>
                </select>
              </div>
              <div className="field">
                <label>Nombre visible</label>
                <input
                  type="text"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  placeholder={
                    newAccType === 'caja'
                      ? 'Ej: Caja AFIP / Caja 2'
                      : 'Ej: Banco Macro CC'
                  }
                  required
                />
              </div>
              <div className="field">
                <label>
                  {newAccType === 'banco'
                    ? 'Entidad / Banco'
                    : 'Etiqueta / Clasificación'}
                </label>
                <input
                  type="text"
                  value={newAccType === 'banco' ? newAccBank : newAccLabel}
                  onChange={(e) =>
                    newAccType === 'banco'
                      ? setNewAccBank(e.target.value)
                      : setNewAccLabel(e.target.value)
                  }
                  placeholder={
                    newAccType === 'banco'
                      ? 'Ej: Banco Macro / Nación'
                      : 'Ej: AFIP / Secundaria'
                  }
                />
              </div>
              <div className="field">
                <label>Saldo inicial (ARS $)</label>
                <input
                  type="number"
                  step="0.01"
                  value={newAccInitial}
                  onChange={(e) => setNewAccInitial(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowAddAccountBox(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Guardar Caja / Banco
              </button>
            </div>
          </form>
        )}

        <div className="pallet-grid">
          {treasury.accounts.map(({ account, inflows, outflows, balance }) => (
            <div
              key={account.id}
              className="pallet-card"
              style={{ opacity: account.active ? 1 : 0.6 }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <strong>{account.name}</strong>
                <span
                  className={`badge ${
                    account.type === 'banco' ? 'info' : 'aprobado'
                  }`}
                >
                  {account.type === 'banco' ? 'Banco' : 'Caja'}
                </span>
              </div>
              {account.accountLabel && (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  {account.accountLabel}
                </div>
              )}
              <div
                style={{
                  fontSize: '1.35rem',
                  fontWeight: 800,
                  marginTop: 8,
                  color: balance >= 0 ? 'var(--primary)' : 'var(--danger)',
                }}
              >
                ${balance.toLocaleString('es-AR')}
              </div>
              <div
                style={{
                  fontSize: '0.76rem',
                  color: 'var(--text-muted)',
                  marginTop: 6,
                }}
              >
                Ingresos: +${inflows.toLocaleString('es-AR')} · Egresos: -$
                {outflows.toLocaleString('es-AR')}
              </div>
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    onToggleTreasuryAccount(account.id, !account.active);
                    notify(
                      `${account.name} ${account.active ? 'pausada' : 'activada'}.`,
                      'info'
                    );
                  }}
                >
                  {account.active ? 'Pausar cuenta' : 'Activar cuenta'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Carga de Movimientos / Impuestos Bancarios / Pases */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
            borderBottom: '1px solid var(--border)',
            paddingBottom: 10,
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${
              formMode === 'movimiento' ? 'btn-primary' : 'btn-outline'
            }`}
            onClick={() => setFormMode('movimiento')}
          >
            <Landmark size={15} /> Depósito / Transferencia / Caja
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              formMode === 'impuesto' ? 'btn-primary' : 'btn-outline'
            }`}
            onClick={() => setFormMode('impuesto')}
          >
            <Receipt size={15} /> IIBB / Imp. al Cheque / Gastos Bancarios
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              formMode === 'pase' ? 'btn-primary' : 'btn-outline'
            }`}
            onClick={() => setFormMode('pase')}
          >
            <ArrowLeftRight size={15} /> Pase entre Caja y Banco
          </button>
          <button
            type="button"
            className={`btn btn-sm ${
              formMode === 'factura' ? 'btn-primary' : 'btn-outline'
            }`}
            onClick={() => setFormMode('factura')}
          >
            <FileText size={15} /> Subir Factura Digital (QR AFIP)
          </button>
        </div>

        {formMode === 'movimiento' && (
          <form onSubmit={handleSubmitMovement} className="form-stack">
            <div className="form-grid">
              <div className="field">
                <label>Fecha</label>
                <input
                  type="date"
                  value={movDate}
                  onChange={(e) => setMovDate(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Cuenta (Banco / Caja)</label>
                <select
                  value={movAccountId}
                  onChange={(e) => setMovAccountId(e.target.value)}
                  required
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Tipo</label>
                <select
                  value={movDirection}
                  onChange={(e) => {
                    const dir = e.target.value as 'ingreso' | 'egreso';
                    setMovDirection(dir);
                    setMovCategory(
                      dir === 'ingreso'
                        ? 'transferencia_recibida'
                        : 'gasto_operativo'
                    );
                  }}
                >
                  <option value="ingreso">Ingreso (+)</option>
                  <option value="egreso">Egreso (-)</option>
                </select>
              </div>
              <div className="field">
                <label>Medio</label>
                <select
                  value={movMethod}
                  onChange={(e) =>
                    setMovMethod(e.target.value as TreasuryMethod)
                  }
                >
                  {(
                    Object.keys(TREASURY_METHOD_LABELS) as TreasuryMethod[]
                  ).map((k) => (
                    <option key={k} value={k}>
                      {TREASURY_METHOD_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label>Concepto / Categoría</label>
                <select
                  value={movCategory}
                  onChange={(e) =>
                    setMovCategory(e.target.value as TreasuryCategory)
                  }
                >
                  {movDirection === 'ingreso' ? (
                    <>
                      <option value="deposito_efectivo">
                        Depósito en Cuenta
                      </option>
                      <option value="transferencia_recibida">
                        Transferencia Recibida
                      </option>
                      <option value="aporte_capital">
                        Aporte / Ingreso de Capital
                      </option>
                      <option value="otros_ingresos">Otros Ingresos</option>
                    </>
                  ) : (
                    <>
                      <option value="gasto_operativo">Gasto Operativo</option>
                      <option value="retiro_caja">Retiro / Extracción</option>
                      <option value="pago_aserradero">Pago a Aserradero</option>
                      <option value="pago_flete">Pago a Fletero</option>
                      <option value="pago_operario">Pago a Operario</option>
                      <option value="compra_bolsas">Compra de Bolsas</option>
                    </>
                  )}
                </select>
              </div>
              <div className="field">
                <label>Importe (ARS $)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={movAmount}
                  onChange={(e) => setMovAmount(e.target.value)}
                  placeholder="0"
                  required
                />
              </div>
              <div className="field">
                <label>N° Comprobante / Operación (opc.)</label>
                <input
                  type="text"
                  value={movRef}
                  onChange={(e) => setMovRef(e.target.value)}
                  placeholder="Ej: TRF-00412"
                />
              </div>
              <div className="field">
                <label>Detalle</label>
                <input
                  type="text"
                  value={movDetail}
                  onChange={(e) => setMovDetail(e.target.value)}
                  placeholder="Descripción del depósito, transferencia o caja..."
                  required
                />
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary">
                Registrar Movimiento
              </button>
            </div>
          </form>
        )}

        {formMode === 'impuesto' && (
          <form onSubmit={handleSubmitTax} className="form-stack">
            <div className="form-grid">
              <div className="field">
                <label>Fecha del débito</label>
                <input
                  type="date"
                  value={taxDate}
                  onChange={(e) => setTaxDate(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Cuenta Bancaria</label>
                <select
                  value={taxBankId}
                  onChange={(e) => setTaxBankId(e.target.value)}
                  required
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Impuesto / Gasto Bancario</label>
                <select
                  value={taxCategory}
                  onChange={(e) =>
                    setTaxCategory(e.target.value as TreasuryCategory)
                  }
                >
                  {BANK_TAX_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {TREASURY_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Importe debitado (ARS $)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={taxAmount}
                  onChange={(e) => setTaxAmount(e.target.value)}
                  placeholder="0"
                  required
                />
              </div>
            </div>
            <div className="subgrid-2">
              <div className="field">
                <label>N° Referencia / Extracto (opc.)</label>
                <input
                  type="text"
                  value={taxRef}
                  onChange={(e) => setTaxRef(e.target.value)}
                  placeholder="Ej: SIRCREB / Débito Ley 25.413..."
                />
              </div>
              <div className="field">
                <label>Detalle / Período (opc.)</label>
                <input
                  type="text"
                  value={taxDetail}
                  onChange={(e) => setTaxDetail(e.target.value)}
                  placeholder="Ej: IIBB Misiones Diciembre / Imp. Débito y Crédito"
                />
              </div>
            </div>
            <div>
              <button type="submit" className="btn btn-primary">
                Cargar Gasto / Impuesto Bancario
              </button>
            </div>
          </form>
        )}

        {formMode === 'pase' && (
          <form onSubmit={handleSubmitTransfer} className="form-stack">
            <div className="form-grid">
              <div className="field">
                <label>Fecha</label>
                <input
                  type="date"
                  value={trDate}
                  onChange={(e) => setTrDate(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Sale de (Origen)</label>
                <select
                  value={trFromId}
                  onChange={(e) => setTrFromId(e.target.value)}
                  required
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Entra en (Destino)</label>
                <select
                  value={trToId}
                  onChange={(e) => setTrToId(e.target.value)}
                  required
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Importe (ARS $)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={trAmount}
                  onChange={(e) => setTrAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Medio</label>
                <select
                  value={trMethod}
                  onChange={(e) =>
                    setTrMethod(e.target.value as TreasuryMethod)
                  }
                >
                  <option value="deposito">Depósito en efectivo/cheque</option>
                  <option value="transferencia">Transferencia propia</option>
                  <option value="efectivo">Retiro a caja efectivo</option>
                </select>
              </div>
              <div className="field">
                <label>N° Boleta / Op. (opc.)</label>
                <input
                  type="text"
                  value={trRef}
                  onChange={(e) => setTrRef(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Detalle</label>
                <input
                  type="text"
                  value={trDetail}
                  onChange={(e) => setTrDetail(e.target.value)}
                  required
                />
              </div>
            </div>
            <div>
              <button type="submit" className="btn btn-primary">
                Registrar Pase entre Cuentas
              </button>
            </div>
          </form>
        )}

        {formMode === 'factura' && (
          <form onSubmit={handleSubmitInvoice} className="form-stack">
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: '#eff8ff',
                border: '1px solid #b2ddff',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: '0.84rem' }}>
                  <strong>Subida Digital + Lectura Automática QR AFIP/ARCA</strong>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.79rem' }}>
                    Subí el PDF o foto de la factura (máx. 1.5 MB) o pegá el enlace del QR AFIP para autocompletar fecha, tipo, número, CUIT, CAE e importe.
                  </div>
                </div>
                <label className="btn btn-sm btn-primary" style={{ cursor: 'pointer' }}>
                  <Upload size={14} />{' '}
                  {invFileName ? `Archivo: ${invFileName}` : 'Subir PDF o Foto'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => void handleInvoiceFileChange(e)}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
              <div className="field" style={{ marginTop: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <QrCode size={14} /> Pegar enlace QR AFIP/ARCA (opcional)
                </label>
                <input
                  type="text"
                  value={invQrInput}
                  onChange={(e) => handleQrUrlPaste(e.target.value)}
                  placeholder="https://www.afip.gob.ar/fe/qr/?p=..."
                />
              </div>
              {invExtractStatus && (
                <div
                  style={{
                    marginTop: 6,
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: invAutoQr ? 'var(--success)' : 'var(--primary)',
                  }}
                >
                  {invExtractStatus}
                </div>
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label>Operación</label>
                <select
                  value={invDirection}
                  onChange={(e) =>
                    setInvDirection(e.target.value as InvoiceDirection)
                  }
                >
                  <option value="venta">Factura de Venta (Emitida)</option>
                  <option value="compra">Factura de Compra (Recibida)</option>
                </select>
              </div>
              <div className="field">
                <label>Tipo de Comprobante</label>
                <select
                  value={invKind}
                  onChange={(e) => setInvKind(e.target.value as InvoiceKind)}
                >
                  <option value="Factura A">Factura A</option>
                  <option value="Factura B">Factura B</option>
                  <option value="Factura C">Factura C</option>
                  <option value="Factura M">Factura M</option>
                  <option value="Nota de Crédito">Nota de Crédito</option>
                  <option value="Nota de Débito">Nota de Débito</option>
                  <option value="Remito / Comprobante Interno">
                    Comprobante Interno
                  </option>
                </select>
              </div>
              <div className="field">
                <label>Clasificación Fiscal</label>
                <select
                  value={invFiscalCat}
                  onChange={(e) =>
                    setInvFiscalCat(
                      e.target.value as 'fiscal_afip' | 'interno'
                    )
                  }
                >
                  <option value="fiscal_afip">Fiscal / AFIP (Blanco)</option>
                  <option value="interno">Interno / Caja 2</option>
                </select>
              </div>
              <div className="field">
                <label>Fecha emisión</label>
                <input
                  type="date"
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label>N° Comprobante (PtoVta-Nro)</label>
                <input
                  type="text"
                  value={invNumber}
                  onChange={(e) => setInvNumber(e.target.value)}
                  placeholder="Ej: 00004-00000150"
                  required
                />
              </div>
              <div className="field">
                <label>Cliente / Proveedor</label>
                <input
                  type="text"
                  value={invCounterparty}
                  onChange={(e) => setInvCounterparty(e.target.value)}
                  placeholder="Razón social o nombre..."
                  required
                />
              </div>
              <div className="field">
                <label>CUIT (opc.)</label>
                <input
                  type="text"
                  value={invCuit}
                  onChange={(e) => setInvCuit(e.target.value)}
                  placeholder="30-12345678-9"
                />
              </div>
              <div className="field">
                <label>CAE (opc.)</label>
                <input
                  type="text"
                  value={invCae}
                  onChange={(e) => setInvCae(e.target.value)}
                  placeholder="14 dígitos"
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label>Neto Gravado (ARS $, opc.)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invNet}
                  onChange={(e) => setInvNet(e.target.value)}
                />
              </div>
              <div className="field">
                <label>IVA (ARS $, opc.)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invVat}
                  onChange={(e) => setInvVat(e.target.value)}
                />
              </div>
              <div className="field">
                <label>No Gravado / Exento ($)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invExempt}
                  onChange={(e) => setInvExempt(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Percepciones IVA/IIBB ($)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invPerceptions}
                  onChange={(e) => setInvPerceptions(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label>Período Imputación (YYYY-MM)</label>
                <input
                  type="month"
                  value={invImputationPeriod}
                  onChange={(e) => setInvImputationPeriod(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Importe Total (ARS $)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={invTotal}
                  onChange={(e) => setInvTotal(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Vincular con Envío (opc.)</label>
                <select
                  value={invLinkedDispatchId}
                  onChange={(e) => setInvLinkedDispatchId(e.target.value)}
                >
                  <option value="">Sin vincular</option>
                  {state.dispatches.slice(0, 30).map((d) => (
                    <option key={d.id} value={d.id}>
                      {new Date(d.timestamp).toLocaleDateString('es-AR')} ·{' '}
                      {d.clientName} (${d.totalAmount.toLocaleString('es-AR')})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <label>Cálculo rápido IVA</label>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    const tot = Number(invTotal) || 0;
                    const rate = state.config.fiscalProfile?.defaultVatRate ?? 21;
                    if (tot <= 0 || rate <= 0) return;
                    const ex = Number(invExempt) || 0;
                    const perc = Number(invPerceptions) || 0;
                    const base = Math.max(0, tot - ex - perc);
                    const net = base / (1 + rate / 100);
                    const vat = base - net;
                    setInvNet(net.toFixed(2));
                    setInvVat(vat.toFixed(2));
                  }}
                >
                  Discriminar IVA ({state.config.fiscalProfile?.defaultVatRate ?? 21}%)
                </button>
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary">
                <FileText size={16} /> Guardar Factura Digital
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Cobros Pendientes de Clientes + Cuenta Corriente */}
      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <h3 className="card-title">
            <CreditCard size={18} /> Envíos Pendientes de Cobro (
            {pendingDispatches.length})
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha / Cliente</th>
                  <th>Total</th>
                  <th>Saldo Pend.</th>
                  <th>Cobrar</th>
                </tr>
              </thead>
              <tbody>
                {pendingDispatches.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                      No hay ventas pendientes de cobro.
                    </td>
                  </tr>
                ) : (
                  pendingDispatches.map(({ dispatch: d, pay }) => (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.clientName}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {new Date(d.timestamp).toLocaleDateString('es-AR')}
                          {d.remitoNumber ? ` · Remito ${d.remitoNumber}` : ''}
                        </div>
                      </td>
                      <td>${d.totalAmount.toLocaleString('es-AR')}</td>
                      <td>
                        <strong style={{ color: 'var(--warning)' }}>
                          ${pay.pendingAmount.toLocaleString('es-AR')}
                        </strong>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          onClick={() => {
                            setCollectingDispatch(d);
                            setColAmount(String(pay.pendingAmount));
                            setColMethod('transferencia');
                            setColAccountId(
                              bankAccounts[0]?.id || activeAccounts[0]?.id || ''
                            );
                            setColDate(getTodayIso());
                            setColRef('');
                            setColNotes('');
                          }}
                        >
                          Cobrar
                        </button>
                      </td>
                    </tr>
                  ))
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
              <Wallet size={18} /> Resumen Cuenta Corriente por Cliente
            </h3>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                setAdvClientName('');
                setAdvAmount('');
                setAdvRef('');
                setAdvNotes('');
                setAdvAccountId(
                  bankAccounts[0]?.id || activeAccounts[0]?.id || ''
                );
                setShowAdvanceModal(true);
              }}
            >
              <Plus size={14} /> Anticipo / Pago a Cuenta
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Facturado</th>
                  <th>Cobrado</th>
                  <th>Saldo</th>
                  <th>Ficha</th>
                </tr>
              </thead>
              <tbody>
                {receivables.byClient.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                      Sin ventas ni anticipos registrados aún.
                    </td>
                  </tr>
                ) : (
                  receivables.byClient.map((row) => (
                    <tr key={row.clientName}>
                      <td>
                        <strong>{row.clientName}</strong> ({row.dispatchesCount} v. / {row.paymentsCount} p.)
                      </td>
                      <td>${row.billed.toLocaleString('es-AR')}</td>
                      <td style={{ color: 'var(--success)' }}>
                        ${row.collected.toLocaleString('es-AR')}
                      </td>
                      <td>
                        {row.pending > 0 ? (
                          <strong style={{ color: 'var(--warning)' }}>
                            Debe ${row.pending.toLocaleString('es-AR')}
                          </strong>
                        ) : row.pending < 0 ? (
                          <strong style={{ color: 'var(--info)' }}>
                            A favor ${Math.abs(row.pending).toLocaleString('es-AR')}
                          </strong>
                        ) : (
                          <span className="badge aprobado">Al día</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => setStatementClientName(row.clientName)}
                        >
                          <Eye size={13} /> Ver Ficha
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Libro Mayor de Caja y Bancos (Inmutable) */}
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
            <Landmark size={18} /> Libro de Movimientos de Caja y Bancos (
            {filteredMovements.length})
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={filterAccount}
              onChange={(e) => setFilterAccount(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.84rem',
              }}
            >
              <option value="all">Todas las cuentas</option>
              {state.treasuryAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
            <select
              value={filterType}
              onChange={(e) =>
                setFilterType(
                  e.target.value as 'all' | 'ingreso' | 'egreso' | 'impuestos'
                )
              }
              style={{
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.84rem',
              }}
            >
              <option value="all">Todos los tipos</option>
              <option value="ingreso">Solo Ingresos</option>
              <option value="egreso">Solo Egresos</option>
              <option value="impuestos">Solo Impuestos Bancarios</option>
            </select>
            <input
              type="text"
              placeholder="Buscar detalle / comp..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              style={{
                padding: '5px 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.84rem',
              }}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cuenta</th>
                <th>Categoría / Medio</th>
                <th>Detalle / Comprobante</th>
                <th>Importe</th>
                <th>Estado / Contraasiento</th>
              </tr>
            </thead>
            <tbody>
              {filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--text-muted)' }}>
                    No hay movimientos registrados con los filtros actuales.
                  </td>
                </tr>
              ) : (
                filteredMovements.map((m) => {
                  const isCanceled = m.status === 'anulado';
                  const isReversal = Boolean(m.reversedMovementId);
                  return (
                    <tr
                      key={m.id}
                      style={{ opacity: isCanceled ? 0.62 : 1 }}
                    >
                      <td>
                        <strong>
                          {new Date(m.timestamp).toLocaleDateString('es-AR')}
                        </strong>
                      </td>
                      <td>{accountNameById(m.accountId)}</td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                          {TREASURY_CATEGORY_LABELS[m.category] || m.category}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {TREASURY_METHOD_LABELS[m.method] || m.method}
                        </div>
                      </td>
                      <td>
                        <div
                          style={{
                            textDecoration: isCanceled ? 'line-through' : 'none',
                          }}
                        >
                          {m.detail}
                        </div>
                        {m.referenceNumber && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            Comp.: {m.referenceNumber}
                          </div>
                        )}
                      </td>
                      <td>
                        <strong
                          style={{
                            color:
                              m.direction === 'ingreso'
                                ? 'var(--success)'
                                : 'var(--danger)',
                            textDecoration: isCanceled ? 'line-through' : 'none',
                          }}
                        >
                          {m.direction === 'ingreso' ? '+' : '-'}$
                          {m.amount.toLocaleString('es-AR')}
                        </strong>
                      </td>
                      <td>
                        {isCanceled ? (
                          <span className="badge observado">Anulado</span>
                        ) : isReversal ? (
                          <span className="badge info">Contraasiento</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => {
                              setReversingMov(m);
                              setReverseReason('');
                            }}
                          >
                            <RotateCcw size={13} /> Anular
                          </button>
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

      {/* Modal Agregar Cuenta Bancaria / Caja */}
      {/* Archivo Digital de Facturas */}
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
            <FileText size={18} /> Facturas Digitales Registradas (
            {filteredInvoices.length})
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={invFilterDir}
              onChange={(e) =>
                setInvFilterDir(e.target.value as 'all' | 'venta' | 'compra')
              }
              style={{
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.84rem',
              }}
            >
              <option value="all">Ventas y Compras</option>
              <option value="venta">Solo Ventas</option>
              <option value="compra">Solo Compras</option>
            </select>
            <select
              value={invFilterFiscal}
              onChange={(e) =>
                setInvFilterFiscal(
                  e.target.value as 'all' | 'fiscal_afip' | 'interno'
                )
              }
              style={{
                padding: '5px 8px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                fontSize: '0.84rem',
              }}
            >
              <option value="all">Todas (AFIP + Internas)</option>
              <option value="fiscal_afip">Solo Fiscal / AFIP</option>
              <option value="interno">Solo Interno / Caja 2</option>
            </select>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Comprobante</th>
                <th>Cliente / Proveedor</th>
                <th>Clasificación</th>
                <th>Total</th>
                <th>Archivo / Estado</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--text-muted)' }}>
                    No hay facturas cargadas todavía. Usá la pestaña &quot;Subir Factura Digital (QR AFIP)&quot; arriba.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isVoid = inv.status === 'anulada';
                  return (
                    <tr key={inv.id} style={{ opacity: isVoid ? 0.6 : 1 }}>
                      <td>{new Date(inv.timestamp).toLocaleDateString('es-AR')}</td>
                      <td>
                        <strong>
                          {inv.invoiceKind} {inv.invoiceNumber}
                        </strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {inv.direction === 'venta' ? 'Venta' : 'Compra'}
                          {inv.cae ? ` · CAE ${inv.cae}` : ''}
                        </div>
                      </td>
                      <td>
                        <strong>{inv.counterpartyName}</strong>
                        {inv.cuit && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            CUIT: {inv.cuit}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            inv.fiscalCategory === 'fiscal_afip'
                              ? 'info'
                              : 'pendiente'
                          }`}
                        >
                          {inv.fiscalCategory === 'fiscal_afip'
                            ? 'Fiscal / AFIP'
                            : 'Interno / Caja 2'}
                        </span>
                      </td>
                      <td>
                        <strong
                          style={{
                            textDecoration: isVoid ? 'line-through' : 'none',
                          }}
                        >
                          ${inv.totalAmount.toLocaleString('es-AR')}
                        </strong>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {inv.fileDataUrl && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => setPreviewInvoice(inv)}
                            >
                              <Eye size={13} /> Ver archivo
                            </button>
                          )}
                          {isVoid ? (
                            <span className="badge observado">Anulada</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                onClick={() => {
                                  setEditingInvoice({ ...inv });
                                  setEditInvReason('');
                                }}
                                title="Editar factura"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                onClick={() => {
                                  setCancelingInvoice(inv);
                                  setCancelInvReason('');
                                }}
                              >
                                Anular
                              </button>
                            </>
                          )}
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

      {/* Modal Previsualización de Factura PDF / Foto */}
      {previewInvoice && previewInvoice.fileDataUrl && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 760 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <strong>
                {previewInvoice.invoiceKind} {previewInvoice.invoiceNumber} —{' '}
                {previewInvoice.counterpartyName}
              </strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <a
                  href={previewInvoice.fileDataUrl}
                  download={
                    previewInvoice.fileName ||
                    `${previewInvoice.invoiceNumber}.bin`
                  }
                  className="btn btn-sm btn-outline"
                >
                  Descargar
                </a>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setPreviewInvoice(null)}
                >
                  Cerrar
                </button>
              </div>
            </div>
            {previewInvoice.fileMimeType === 'application/pdf' ? (
              <iframe
                src={previewInvoice.fileDataUrl}
                title="Vista previa PDF factura"
                style={{ width: '100%', height: 500, border: '1px solid var(--border)', borderRadius: 8 }}
              />
            ) : (
              <img
                src={previewInvoice.fileDataUrl}
                alt="Factura adjunta"
                style={{ width: '100%', maxHeight: 540, objectFit: 'contain', borderRadius: 8 }}
              />
            )}
          </div>
        </div>
      )}

      {/* Modal Editar Factura (Auditado) */}
      {editingInvoice && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 560 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              <Pencil size={18} /> Editar Factura ({editingInvoice.invoiceNumber})
            </h3>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!editInvReason.trim()) {
                  notify('Ingresá el motivo de edición para auditoría cifrada.', 'error');
                  return;
                }
                if ((editingInvoice.totalAmount || 0) <= 0) {
                  notify('El importe total debe ser mayor a $0.', 'error');
                  return;
                }
                onEditInvoice(editingInvoice, editInvReason.trim());
                setEditingInvoice(null);
                notify('Factura actualizada y sellada en auditoría cifrada.', 'success');
              }}
            >
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    value={editingInvoice.date}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        date: e.target.value,
                      })
                    }
                    required
                  />
                </div>
                <div className="field">
                  <label>Período Imputación</label>
                  <input
                    type="month"
                    value={
                      editingInvoice.imputationPeriod ||
                      editingInvoice.date.slice(0, 7)
                    }
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        imputationPeriod: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Clasificación Fiscal</label>
                  <select
                    value={editingInvoice.fiscalCategory}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        fiscalCategory: e.target.value as
                          | 'fiscal_afip'
                          | 'interno',
                      })
                    }
                  >
                    <option value="fiscal_afip">Fiscal / AFIP</option>
                    <option value="interno">Interno / Caja 2</option>
                  </select>
                </div>
                <div className="field">
                  <label>N° Comprobante</label>
                  <input
                    type="text"
                    value={editingInvoice.invoiceNumber}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        invoiceNumber: e.target.value,
                      })
                    }
                    required
                  />
                </div>
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Cliente / Proveedor</label>
                  <input
                    type="text"
                    value={editingInvoice.counterpartyName}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        counterpartyName: e.target.value,
                      })
                    }
                    required
                  />
                </div>
                <div className="field">
                  <label>CUIT</label>
                  <input
                    type="text"
                    value={editingInvoice.cuit || ''}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        cuit: e.target.value || undefined,
                      })
                    }
                  />
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label>Neto ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingInvoice.netAmount ?? ''}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        netAmount: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>IVA ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingInvoice.vatAmount ?? ''}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        vatAmount: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Exento ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingInvoice.exemptAmount ?? ''}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        exemptAmount: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Total ($)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={editingInvoice.totalAmount}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        totalAmount: Number(e.target.value) || 0,
                      })
                    }
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label style={{ color: 'var(--primary)' }}>
                  Motivo de edición (queda en log cifrado)*
                </label>
                <input
                  type="text"
                  value={editInvReason}
                  onChange={(e) => setEditInvReason(e.target.value)}
                  placeholder="Ej: Discriminación de neto/IVA o corrección período..."
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setEditingInvoice(null)}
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

      {/* Modal Anular Factura */}
      {cancelingInvoice && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 420 }}>
            <h3 style={{ marginTop: 0, color: 'var(--danger)' }}>
              Anular Factura ({cancelingInvoice.invoiceNumber})
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              La factura quedará marcada como anulada en el archivo y se sellará en la auditoría cifrada.
            </p>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!cancelInvReason.trim()) {
                  notify('Ingresá el motivo de anulación.', 'error');
                  return;
                }
                onCancelInvoice(cancelingInvoice.id, cancelInvReason.trim());
                setCancelingInvoice(null);
                notify('Factura anulada y sellada en auditoría cifrada.', 'success');
              }}
            >
              <div className="field">
                <label>Motivo de anulación*</label>
                <input
                  type="text"
                  autoFocus
                  value={cancelInvReason}
                  onChange={(e) => setCancelInvReason(e.target.value)}
                  placeholder="Ej: Nota de crédito / Error de carga..."
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setCancelingInvoice(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-danger btn-sm">
                  Confirmar Anulación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cobro a Cliente */}
      {collectingDispatch && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 460 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              <CreditCard size={18} /> Registrar Cobro de Cliente
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Cliente: <strong>{collectingDispatch.clientName}</strong> · Venta total:{' '}
              <strong>
                ${(collectingDispatch.totalAmount || 0).toLocaleString('es-AR')}
              </strong>
            </p>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(colAmount) || 0;
                if (amt <= 0) {
                  notify('El importe debe ser mayor a $0.', 'error');
                  return;
                }
                if (!colAccountId) {
                  notify('Seleccioná una cuenta de Caja o Banco.', 'error');
                  return;
                }
                onRegisterClientPayment({
                  dispatchId: collectingDispatch.id,
                  amount: amt,
                  method: colMethod,
                  accountId: colAccountId,
                  date: colDate,
                  referenceNumber: colRef.trim() || undefined,
                  notes: colNotes.trim() || undefined,
                });
                setCollectingDispatch(null);
                notify(
                  `Guardado: cobro de $${amt.toLocaleString('es-AR')} acreditado.`,
                  'success'
                );
              }}
            >
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha del cobro</label>
                  <input
                    type="date"
                    value={colDate}
                    onChange={(e) => setColDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Importe cobrado (ARS $)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={colAmount}
                    onChange={(e) => setColAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Medio de cobro</label>
                  <select
                    value={colMethod}
                    onChange={(e) =>
                      setColMethod(e.target.value as TreasuryMethod)
                    }
                  >
                    {(
                      Object.keys(TREASURY_METHOD_LABELS) as TreasuryMethod[]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {TREASURY_METHOD_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Acreditar en (Banco / Caja)</label>
                  <select
                    value={colAccountId}
                    onChange={(e) => setColAccountId(e.target.value)}
                    required
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>N° Comprobante / Transferencia (opc.)</label>
                <input
                  type="text"
                  value={colRef}
                  onChange={(e) => setColRef(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Observación (opc.)</label>
                <input
                  type="text"
                  value={colNotes}
                  onChange={(e) => setColNotes(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setCollectingDispatch(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Confirmar Cobro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ficha / Extracto de Cuenta Corriente por Cliente */}
      {statementClientName && clientStatement && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 740 }}>
            <div
              className="no-print"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 10,
              }}
            >
              <strong style={{ color: 'var(--primary)', fontSize: '1.05rem' }}>
                Estado de Cuenta Corriente — {statementClientName}
              </strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    const bal = clientStatement.balance;
                    const balLine =
                      bal > 0
                        ? `*Saldo pendiente a abonar: $${bal.toLocaleString('es-AR')}*`
                        : bal < 0
                        ? `*Saldo a favor (Anticipo): $${Math.abs(bal).toLocaleString('es-AR')}*`
                        : '*Cuenta al día ($0)*';
                    const lines = [
                      `*ESTADO DE CUENTA CORRIENTE*`,
                      `Empresa: ${state.config.companyName}`,
                      `Cliente: *${statementClientName}*`,
                      `Facturado: $${clientStatement.billed.toLocaleString('es-AR')}`,
                      `Pagado / Anticipos: $${clientStatement.collected.toLocaleString('es-AR')}`,
                      balLine,
                      '',
                      'Últimos movimientos:',
                      ...clientStatement.entries.slice(-10).map((e) => {
                        const d = new Date(e.timestamp).toLocaleDateString('es-AR');
                        const amt =
                          e.debit > 0
                            ? `+$${e.debit.toLocaleString('es-AR')}`
                            : `-$${e.credit.toLocaleString('es-AR')}`;
                        return `• ${d} | ${e.description} | ${amt} (Saldo: $${e.runningBalance.toLocaleString('es-AR')})`;
                      }),
                    ].join('\n');
                    window.open(
                      `https://wa.me/?text=${encodeURIComponent(lines)}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                >
                  <Share2 size={14} /> Enviar WhatsApp
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => window.print()}
                >
                  <Printer size={14} /> Imprimir
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setStatementClientName(null)}
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: 14,
                flexWrap: 'wrap',
                padding: 10,
                borderRadius: 8,
                background: '#f8faf8',
                border: '1px solid var(--border)',
                marginBottom: 12,
                fontSize: '0.88rem',
              }}
            >
              <div>
                Facturado: <strong>${clientStatement.billed.toLocaleString('es-AR')}</strong>
              </div>
              <div>
                Cobrado / Anticipos:{' '}
                <strong style={{ color: 'var(--success)' }}>
                  ${clientStatement.collected.toLocaleString('es-AR')}
                </strong>
              </div>
              <div>
                {clientStatement.balance > 0 ? (
                  <>
                    Saldo Pendiente:{' '}
                    <strong style={{ color: 'var(--warning)' }}>
                      ${clientStatement.balance.toLocaleString('es-AR')}
                    </strong>
                  </>
                ) : clientStatement.balance < 0 ? (
                  <>
                    Saldo a Favor (Anticipo):{' '}
                    <strong style={{ color: 'var(--info)' }}>
                      ${Math.abs(clientStatement.balance).toLocaleString('es-AR')}
                    </strong>
                  </>
                ) : (
                  <strong style={{ color: 'var(--success)' }}>Al día ($0)</strong>
                )}
              </div>
            </div>

            <div className="table-wrap" style={{ maxHeight: 400, overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Detalle / Referencia</th>
                    <th>Cargo (+)</th>
                    <th>Abono (-)</th>
                    <th>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {clientStatement.entries.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                        Sin movimientos registrados para este cliente.
                      </td>
                    </tr>
                  ) : (
                    clientStatement.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td>{new Date(entry.timestamp).toLocaleDateString('es-AR')}</td>
                        <td>
                          <strong>{entry.description}</strong>
                          {entry.reference && (
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {entry.reference}
                            </div>
                          )}
                        </td>
                        <td>
                          {entry.debit > 0
                            ? `$${entry.debit.toLocaleString('es-AR')}`
                            : '-'}
                        </td>
                        <td style={{ color: 'var(--success)' }}>
                          {entry.credit > 0
                            ? `$${entry.credit.toLocaleString('es-AR')}`
                            : '-'}
                        </td>
                        <td>
                          <strong>
                            {entry.runningBalance < 0
                              ? `-$${Math.abs(entry.runningBalance).toLocaleString('es-AR')} (a favor)`
                              : `$${entry.runningBalance.toLocaleString('es-AR')}`}
                          </strong>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Registrar Anticipo / Pago a Cuenta */}
      {showAdvanceModal && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 460 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              <Wallet size={18} /> Registrar Anticipo / Pago a Cuenta
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Acredita un pago adelantado o seña de un cliente en Caja/Banco y suma a su saldo a favor en Cuenta Corriente.
            </p>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(advAmount) || 0;
                if (!advClientName.trim() || amt <= 0 || !advAccountId) {
                  notify(
                    'Completá cliente, importe (> $0) y cuenta destino.',
                    'error'
                  );
                  return;
                }
                onRegisterClientAdvance({
                  clientName: advClientName.trim(),
                  amount: amt,
                  method: advMethod,
                  accountId: advAccountId,
                  date: advDate,
                  referenceNumber: advRef.trim() || undefined,
                  notes: advNotes.trim() || undefined,
                });
                setShowAdvanceModal(false);
                notify(
                  `Guardado: anticipo de ${advClientName.trim()} ($${amt.toLocaleString('es-AR')}) registrado.`,
                  'success'
                );
              }}
            >
              <div className="field">
                <label>Cliente</label>
                <input
                  type="text"
                  list="known-clients-list"
                  value={advClientName}
                  onChange={(e) => setAdvClientName(e.target.value)}
                  placeholder="Nombre del cliente..."
                  required
                />
                <datalist id="known-clients-list">
                  {receivables.byClient.map((c) => (
                    <option key={c.clientName} value={c.clientName} />
                  ))}
                </datalist>
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    value={advDate}
                    onChange={(e) => setAdvDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Importe (ARS $)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={advAmount}
                    onChange={(e) => setAdvAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Medio de pago</label>
                  <select
                    value={advMethod}
                    onChange={(e) =>
                      setAdvMethod(e.target.value as TreasuryMethod)
                    }
                  >
                    {(
                      Object.keys(TREASURY_METHOD_LABELS) as TreasuryMethod[]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {TREASURY_METHOD_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Acreditar en (Banco / Caja)</label>
                  <select
                    value={advAccountId}
                    onChange={(e) => setAdvAccountId(e.target.value)}
                    required
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>N° Comprobante / Ref. (opc.)</label>
                <input
                  type="text"
                  value={advRef}
                  onChange={(e) => setAdvRef(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Observación (opc.)</label>
                <input
                  type="text"
                  value={advNotes}
                  onChange={(e) => setAdvNotes(e.target.value)}
                  placeholder="Ej: Seña por pedido próxima semana..."
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowAdvanceModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Registrar Anticipo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Anulación con Contraasiento */}
      {reversingMov && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 440 }}>
            <h3 style={{ marginTop: 0, color: 'var(--danger)' }}>
              <ShieldAlert size={18} /> Anular Movimiento (Contraasiento)
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Por seguridad contable los movimientos no se eliminan. Se generará un contraasiento inverso por{' '}
              <strong>${reversingMov.amount.toLocaleString('es-AR')}</strong> en{' '}
              <strong>{accountNameById(reversingMov.accountId)}</strong> y quedará sellado en la auditoría cifrada.
            </p>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!reverseReason.trim()) {
                  notify('Ingresá el motivo de anulación obligatorio.', 'error');
                  return;
                }
                onReverseTreasuryMovement(reversingMov.id, reverseReason.trim());
                setReversingMov(null);
                notify(
                  'Anulado: contraasiento registrado y sellado en auditoría cifrada.',
                  'success'
                );
              }}
            >
              <div className="field">
                <label>Motivo de anulación (obligatorio)*</label>
                <input
                  type="text"
                  autoFocus
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  placeholder="Ej: Error de importe o transferencia rechazada..."
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setReversingMov(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-danger btn-sm">
                  <RotateCcw size={14} /> Confirmar Contraasiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
