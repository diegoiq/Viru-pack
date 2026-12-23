import React, { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Landmark,
  Lightbulb,
  Plus,
  Printer,
  QrCode,
  Settings,
  Sliders,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  type AfipAdjustment,
  type AfipAdjustmentKind,
  type AfipChecklistItem,
  type AfipPeriodSettings,
  type AppState,
  type AppUser,
  type CustomPortalLink,
  type DispatchRecord,
  type FiscalProfile,
  type InvoiceDirection,
  type InvoiceKind,
  type InvoiceRecord,
  type TaxCondition,
} from '../types/domain';
import {
  calculateMonthlyTaxSummary,
  generateTaxOptimizationSuggestions,
  type FinancialKPIs,
  type StockSummary,
} from '../services/calculations';
import {
  createDefaultFiscalProfile,
  exportIvaBookCsv,
} from '../services/storage';
import {
  parseAfipQrUrl,
  processUploadedInvoiceFile,
} from '../services/afipQr';
import { useToast } from './ToastNotification';

interface Props {
  state: AppState;
  currentUser: AppUser;
  stock: StockSummary;
  financials: FinancialKPIs;
  onUpdateFiscalProfile: (profile: FiscalProfile) => void;
  onSaveAfipPeriodSettings: (settings: AfipPeriodSettings) => void;
  onAddInvoice: (inv: InvoiceRecord) => void;
}

function getCurrentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

const TAX_COND_LABELS: Record<TaxCondition, string> = {
  responsable_inscripto: 'Responsable Inscripto (IVA)',
  monotributo: 'Monotributo',
  exento: 'IVA Exento',
  personalizado: 'Personalizado',
};

const ADJ_KIND_LABELS: Record<AfipAdjustmentKind, string> = {
  iva_credito: 'IVA Crédito / Saldo a Favor (+)',
  iva_debito: 'IVA Débito / Ajuste Cargo (-)',
  iibb_favor: 'IIBB Retención / Saldo a Favor (+)',
  iibb_cargo: 'IIBB Ajuste Cargo (-)',
};

export const AfipPanel: React.FC<Props> = ({
  state,
  currentUser,
  stock,
  financials,
  onUpdateFiscalProfile,
  onSaveAfipPeriodSettings,
  onAddInvoice,
}) => {
  const { notify } = useToast();
  const [period, setPeriod] = useState(getCurrentPeriod);
  const [section, setSection] = useState<
    'optimizador' | 'asistente' | 'libros' | 'simulador' | 'perfil'
  >('optimizador');

  const summary = useMemo(
    () => calculateMonthlyTaxSummary(state, period),
    [state, period]
  );
  const suggestions = useMemo(
    () => generateTaxOptimizationSuggestions(state, summary),
    [state, summary]
  );

  // Estado local editable del Perfil Fiscal
  const [profileDraft, setProfileDraft] = useState<FiscalProfile>(() => ({
    ...createDefaultFiscalProfile(),
    ...(state.config.fiscalProfile || {}),
  }));
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // Estado local de saldos anteriores y ajustes para el período actual
  const [prevIvaTechDraft, setPrevIvaTechDraft] = useState(
    String(summary.periodSettings.prevIvaTechnicalCredit || 0)
  );
  const [prevIvaFreeDraft, setPrevIvaFreeDraft] = useState(
    String(summary.periodSettings.prevIvaFreeBalance || 0)
  );
  const [prevIibbDraft, setPrevIibbDraft] = useState(
    String(summary.periodSettings.prevIibbBalance || 0)
  );
  const [adjDetail, setAdjDetail] = useState('');
  const [adjKind, setAdjKind] = useState<AfipAdjustmentKind>('iva_credito');
  const [adjAmount, setAdjAmount] = useState('');

  // Checklist editable
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');

  // Asistente ARCA + Carga rápida de factura
  const [assistingDispatch, setAssistingDispatch] =
    useState<DispatchRecord | null>(null);
  const [quickInvDir, setQuickInvDir] = useState<InvoiceDirection>('venta');
  const [quickInvKind, setQuickInvKind] = useState<InvoiceKind>('Factura A');
  const [quickInvDate, setQuickInvDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [quickInvNumber, setQuickInvNumber] = useState('');
  const [quickInvCuit, setQuickInvCuit] = useState('');
  const [quickInvParty, setQuickInvParty] = useState('');
  const [quickInvNet, setQuickInvNet] = useState('');
  const [quickInvVat, setQuickInvVat] = useState('');
  const [quickInvTotal, setQuickInvTotal] = useState('');
  const [quickInvCae, setQuickInvCae] = useState('');
  const [quickQrText, setQuickQrText] = useState('');
  const [quickFileDataUrl, setQuickFileDataUrl] = useState<string | undefined>(
    undefined
  );
  const [quickFileName, setQuickFileName] = useState<string | undefined>(
    undefined
  );
  const [quickFileMime, setQuickFileMime] = useState<string | undefined>(
    undefined
  );
  const [quickAutoQr, setQuickAutoQr] = useState(false);

  // Simulador de cierre de mes (no toca datos reales)
  const [simExtraSales, setSimExtraSales] = useState('0');
  const [simExtraPurchases, setSimExtraPurchases] = useState('0');
  const [simVatRate, setSimVatRate] = useState(
    String(summary.profile.defaultVatRate)
  );
  const [simChequePct, setSimChequePct] = useState(
    String(summary.profile.chequeTaxCreditPct)
  );

  const handlePeriodChange = (nextPeriod: string) => {
    setPeriod(nextPeriod);
    const nextSum = calculateMonthlyTaxSummary(state, nextPeriod);
    setPrevIvaTechDraft(String(nextSum.periodSettings.prevIvaTechnicalCredit || 0));
    setPrevIvaFreeDraft(String(nextSum.periodSettings.prevIvaFreeBalance || 0));
    setPrevIibbDraft(String(nextSum.periodSettings.prevIibbBalance || 0));
  };

  const persistPeriodSettings = (
    updater: (cur: AfipPeriodSettings) => AfipPeriodSettings
  ) => {
    const next = updater({
      ...summary.periodSettings,
      id: `afip-${period}`,
      period,
      updatedAt: new Date().toISOString(),
    });
    onSaveAfipPeriodSettings(next);
  };

  const handleSavePrevBalances = (e: React.FormEvent) => {
    e.preventDefault();
    persistPeriodSettings((cur) => ({
      ...cur,
      prevIvaTechnicalCredit: Math.max(0, Number(prevIvaTechDraft) || 0),
      prevIvaFreeBalance: Math.max(0, Number(prevIvaFreeDraft) || 0),
      prevIibbBalance: Math.max(0, Number(prevIibbDraft) || 0),
    }));
    notify('Guardado: saldos anteriores del período actualizados.', 'success');
  };

  const handleAddAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(adjAmount) || 0;
    if (!adjDetail.trim() || amt <= 0) {
      notify('Ingresá detalle y un importe mayor a $0.', 'error');
      return;
    }
    const newAdj: AfipAdjustment = {
      id: 'adj-' + Date.now(),
      detail: adjDetail.trim(),
      kind: adjKind,
      amount: amt,
    };
    persistPeriodSettings((cur) => ({
      ...cur,
      adjustments: [newAdj, ...cur.adjustments],
    }));
    setAdjDetail('');
    setAdjAmount('');
    notify('Guardado: ajuste fiscal aplicado al período.', 'success');
  };

  const handleRemoveAdjustment = (adjId: string) => {
    persistPeriodSettings((cur) => ({
      ...cur,
      adjustments: cur.adjustments.filter((a) => a.id !== adjId),
    }));
    notify('Ajuste quitado del período.', 'info');
  };

  const handleApplySuggestion = (
    kind: NonNullable<(typeof suggestions)[number]['actionKind']>
  ) => {
    if (kind === 'apply_mipyme_cheque') {
      const updated = {
        ...profileDraft,
        hasMiPymeCert: true,
        chequeTaxCreditPct: 100,
      };
      setProfileDraft(updated);
      onUpdateFiscalProfile(updated);
      notify(
        'Aplicado: cómputo MiPyME 100% de Impuesto al Cheque activado.',
        'success'
      );
    } else if (kind === 'apply_prev_carryover') {
      const nextIva = summary.prevPeriodCarryOverIva;
      const nextIibb = summary.prevPeriodCarryOverIibb;
      setPrevIvaTechDraft(String(nextIva));
      setPrevIibbDraft(String(nextIibb));
      persistPeriodSettings((cur) => ({
        ...cur,
        prevIvaTechnicalCredit: nextIva || cur.prevIvaTechnicalCredit,
        prevIibbBalance: nextIibb || cur.prevIibbBalance,
      }));
      notify('Aplicado: saldos a favor arrastrados del mes anterior.', 'success');
    } else if (kind === 'upload_purchase_invoice') {
      setAssistingDispatch(null);
      setQuickInvDir('compra');
      setQuickInvKind('Factura A');
      setQuickInvParty('');
      setQuickInvTotal('');
      setQuickInvNet('');
      setQuickInvVat('');
      setSection('asistente');
    } else if (kind === 'open_simulator' || kind === 'switch_to_ri_sim') {
      setSection('simulador');
    }
  };

  const openDispatchInAssistant = (d: DispatchRecord) => {
    setAssistingDispatch(d);
    setQuickInvDir('venta');
    setQuickInvKind(
      summary.profile.taxCondition === 'monotributo' ? 'Factura C' : 'Factura A'
    );
    setQuickInvDate(new Date(d.timestamp).toISOString().slice(0, 10));
    setQuickInvParty(d.clientName);
    setQuickInvNumber(
      summary.profile.puntoVentaAfip
        ? `${summary.profile.puntoVentaAfip.padStart(5, '0')}-`
        : ''
    );
    const total = d.totalAmount || 0;
    setQuickInvTotal(String(total));
    if (
      summary.profile.taxCondition === 'responsable_inscripto' &&
      summary.profile.defaultVatRate > 0
    ) {
      const net = total / (1 + summary.profile.defaultVatRate / 100);
      const vat = total - net;
      setQuickInvNet(net.toFixed(2));
      setQuickInvVat(vat.toFixed(2));
    } else {
      setQuickInvNet(String(total));
      setQuickInvVat('0');
    }
    setQuickInvCae('');
    setQuickQrText('');
    setQuickFileDataUrl(undefined);
    setQuickFileName(undefined);
    setQuickFileMime(undefined);
    setQuickAutoQr(false);
    setSection('asistente');
  };

  const copyDispatchTextForArca = async () => {
    if (!assistingDispatch) return;
    const tot = Number(quickInvTotal) || assistingDispatch.totalAmount || 0;
    const net = Number(quickInvNet) || tot;
    const vat = Number(quickInvVat) || 0;
    const text = [
      `Cliente: ${assistingDispatch.clientName}`,
      `Concepto: Viruta prensada para cama sanitaria — ${assistingDispatch.totalPackages} paquetes (~${assistingDispatch.totalKg} kg)${assistingDispatch.remitoNumber ? ` · Remito N° ${assistingDispatch.remitoNumber}` : ''}`,
      `Neto Gravado: $${net.toFixed(2)}`,
      `IVA (${summary.profile.defaultVatRate}%): $${vat.toFixed(2)}`,
      `Importe Total: $${tot.toFixed(2)}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('Datos copiados al portapapeles para pegar en ARCA.', 'success');
    } catch {
      notify('No se pudo copiar automáticamente; seleccioná el texto manualmente.', 'info');
    }
  };

  const handleQuickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await processUploadedInvoiceFile(file);
    if (!res.ok) {
      notify(res.error, 'error');
      return;
    }
    setQuickFileDataUrl(res.fileDataUrl);
    setQuickFileName(res.fileName);
    setQuickFileMime(res.fileMimeType);
    if (res.extracted.source === 'qr_afip') {
      if (res.extracted.date) setQuickInvDate(res.extracted.date);
      if (res.extracted.invoiceKind) setQuickInvKind(res.extracted.invoiceKind);
      if (res.extracted.invoiceNumber)
        setQuickInvNumber(res.extracted.invoiceNumber);
      if (res.extracted.emitterCuit) setQuickInvCuit(res.extracted.emitterCuit);
      if (res.extracted.totalAmount !== undefined)
        setQuickInvTotal(String(res.extracted.totalAmount));
      if (res.extracted.cae) setQuickInvCae(res.extracted.cae);
      setQuickAutoQr(true);
      notify('QR AFIP leído automáticamente del archivo.', 'success');
    } else {
      notify('Archivo adjuntado correctamente.', 'info');
    }
  };

  const handleQuickQrPaste = (val: string) => {
    setQuickQrText(val);
    const ext = parseAfipQrUrl(val);
    if (!ext) return;
    if (ext.date) setQuickInvDate(ext.date);
    if (ext.invoiceKind) setQuickInvKind(ext.invoiceKind);
    if (ext.invoiceNumber) setQuickInvNumber(ext.invoiceNumber);
    if (ext.emitterCuit) setQuickInvCuit(ext.emitterCuit);
    if (ext.totalAmount !== undefined) setQuickInvTotal(String(ext.totalAmount));
    if (ext.cae) setQuickInvCae(ext.cae);
    setQuickAutoQr(true);
    notify('QR AFIP decodificado automáticamente.', 'success');
  };

  const handleSaveQuickInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(quickInvTotal) || 0;
    if (total <= 0 || !quickInvNumber.trim() || !quickInvParty.trim()) {
      notify('Completá número de comprobante, contraparte y total (> $0).', 'error');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const ts =
      quickInvDate === today
        ? new Date().toISOString()
        : new Date(`${quickInvDate}T12:00:00`).toISOString();

    const inv: InvoiceRecord = {
      id: 'inv-' + Date.now(),
      timestamp: ts,
      date: quickInvDate,
      direction: quickInvDir,
      invoiceKind: quickInvKind,
      invoiceNumber: quickInvNumber.trim(),
      cuit: quickInvCuit.trim() || undefined,
      counterpartyName: quickInvParty.trim(),
      netAmount: Number(quickInvNet) > 0 ? Number(quickInvNet) : undefined,
      vatAmount: Number(quickInvVat) >= 0 && quickInvVat !== '' ? Number(quickInvVat) : undefined,
      totalAmount: total,
      imputationPeriod: period,
      cae: quickInvCae.trim() || undefined,
      fiscalCategory: 'fiscal_afip',
      linkedDispatchId: assistingDispatch?.id || undefined,
      fileDataUrl: quickFileDataUrl,
      fileName: quickFileName,
      fileMimeType: quickFileMime,
      autoExtractedFromQr: quickAutoQr,
      status: 'vigente',
      createdBy: currentUser.name,
    };
    onAddInvoice(inv);
    setAssistingDispatch(null);
    setQuickInvNumber('');
    setQuickInvCuit('');
    setQuickInvParty('');
    setQuickInvNet('');
    setQuickInvVat('');
    setQuickInvTotal('');
    setQuickInvCae('');
    setQuickQrText('');
    setQuickFileDataUrl(undefined);
    setQuickFileName(undefined);
    setQuickFileMime(undefined);
    setQuickAutoQr(false);
    notify(
      `Guardado: ${inv.invoiceKind} ${inv.invoiceNumber} registrada en Libro IVA.`,
      'success'
    );
  };

  // Cálculos en vivo del Simulador
  const simCalculations = useMemo(() => {
    const extraSales = Math.max(0, Number(simExtraSales) || 0);
    const extraPurch = Math.max(0, Number(simExtraPurchases) || 0);
    const vatRate = Math.max(0, Number(simVatRate) || 0);
    const chequePct = Math.max(0, Math.min(100, Number(simChequePct) || 0));

    const extraSalesNet =
      summary.profile.taxCondition === 'responsable_inscripto' && vatRate > 0
        ? extraSales / (1 + vatRate / 100)
        : extraSales;
    const extraSalesVat =
      summary.profile.taxCondition === 'responsable_inscripto'
        ? extraSales - extraSalesNet
        : 0;

    const extraPurchNet = vatRate > 0 ? extraPurch / (1 + vatRate / 100) : extraPurch;
    const extraPurchVat =
      summary.profile.taxCondition === 'responsable_inscripto'
        ? extraPurch - extraPurchNet
        : 0;

    const simIvaPosition =
      summary.ivaNetPosition + extraSalesVat - extraPurchVat;
    const simIibbPosition =
      summary.iibbNetEstimated +
      extraSalesNet * (summary.profile.iibbRatePct / 100);
    const simChequeCredit = summary.bankChequeTax * (chequePct / 100);
    const simRolling12m = summary.rolling12MonthsFiscalSales + extraSales;
    const simMonoPct =
      summary.profile.monotributoAnnualLimit > 0
        ? (simRolling12m / summary.profile.monotributoAnnualLimit) * 100
        : 0;

    return {
      simIvaPosition,
      simIibbPosition,
      simChequeCredit,
      simRolling12m,
      simMonoPct,
    };
  }, [simExtraSales, simExtraPurchases, simVatRate, simChequePct, summary]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Gestiones AFIP / ARCA y ATM Misiones (100% Editable)</h2>
          <p>
            Administración fiscal parametrizable, libros IVA, optimización legal de recursos, simulador mensual y asistente para Comprobantes en Línea.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>Período:</label>
          <input
            type="month"
            value={period}
            onChange={(e) => handlePeriodChange(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: '#fff',
            }}
          />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => window.print()}
          >
            <Printer size={14} /> Imprimir Resumen Contable
          </button>
        </div>
      </div>

      {/* KPIs Fiscales del Período */}
      <div className="kpi-grid">
        <div
          className="kpi-card"
          style={{
            background: summary.ivaNetPosition <= 0 ? '#ecfdf3' : '#fff9ed',
          }}
        >
          <div className="kpi-label">
            Posición IVA Estimada ({period}) <Calculator size={16} />
          </div>
          <div
            className="kpi-value"
            style={{
              color:
                summary.ivaNetPosition <= 0
                  ? 'var(--success)'
                  : 'var(--warning)',
            }}
          >
            ${Math.abs(Math.round(summary.ivaNetPosition)).toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            {summary.ivaNetPosition <= 0 ? 'Saldo a favor' : 'Estimado a pagar'} ·
            Déb: ${Math.round(summary.ivaDebitTotal).toLocaleString('es-AR')} vs
            Créd: ${Math.round(summary.ivaCreditTotal).toLocaleString('es-AR')}
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#eff8ff' }}>
          <div className="kpi-label">
            IIBB Misiones ({summary.profile.iibbRatePct}%) <Landmark size={16} />
          </div>
          <div className="kpi-value">
            ${Math.abs(Math.round(summary.iibbNetEstimated)).toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            {summary.iibbNetEstimated <= 0 ? 'Saldo a favor' : 'Saldo est.'} ·
            Ret/Banco: $
            {Math.round(
              summary.bankIibbDebits + summary.bankRetentions
            ).toLocaleString('es-AR')}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Imp. Cheque Computable ({summary.profile.chequeTaxCreditPct}%){' '}
            <TrendingUp size={16} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            ${Math.round(summary.chequeTaxComputableCredit).toLocaleString('es-AR')}
          </div>
          <div className="kpi-sub">
            Sobre ${Math.round(summary.bankChequeTax).toLocaleString('es-AR')} debitados en bancos
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            {summary.profile.taxCondition === 'monotributo'
              ? 'Escala Monotributo (12m)'
              : 'Envíos sin Factura AFIP'}{' '}
            <FileText size={16} />
          </div>
          <div className="kpi-value">
            {summary.profile.taxCondition === 'monotributo'
              ? `${summary.monotributoUsagePct.toFixed(1)}%`
              : `${summary.pendingDispatchesAll.length} env.`}
          </div>
          <div className="kpi-sub">
            {summary.profile.taxCondition === 'monotributo'
              ? `$${Math.round(summary.rolling12MonthsFiscalSales).toLocaleString('es-AR')} / $${summary.profile.monotributoAnnualLimit.toLocaleString('es-AR')}`
              : `${summary.pendingDispatchesInPeriod.length} pendiente(s) en ${period}`}
          </div>
        </div>
      </div>

      {/* Sub-navegación del módulo AFIP */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          padding: 12,
        }}
      >
        {(
          [
            ['optimizador', 'Optimizador Legal', <Lightbulb size={15} key="o" />],
            [
              'asistente',
              `Comprobantes ARCA (${summary.pendingDispatchesAll.length})`,
              <FileText size={15} key="a" />,
            ],
            ['libros', 'Libros IVA y Ajustes', <FileSpreadsheet size={15} key="l" />],
            ['simulador', 'Simulador Cierre Mes', <Sliders size={15} key="s" />],
            ['perfil', 'Configuración y Checklist', <Settings size={15} key="p" />],
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            className={`btn btn-sm ${
              section === key ? 'btn-primary' : 'btn-outline'
            }`}
            onClick={() => setSection(key)}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      {/* 1. OPTIMIZADOR LEGAL DE RECURSOS */}
      {section === 'optimizador' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">
              <Lightbulb size={19} /> Propuestas de Optimización Legal de Recursos
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
              Análisis automático sobre tus compras, gastos, retenciones bancarias y facturación real para reducir costos impositivos dentro de la ley.
            </p>
            {suggestions.length === 0 ? (
              <div className="alert success">
                <CheckCircle2 size={18} />
                <div>
                  <strong>Sin alertas de ahorro pendientes para {period}</strong>
                  <div style={{ fontSize: '0.83rem' }}>
                    Tus comprobantes, saldos a favor y parámetros MiPyME están al día.
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {suggestions.map((sug) => (
                  <div
                    key={sug.id}
                    className={`alert ${
                      sug.priority === 'alta'
                        ? 'warning'
                        : sug.priority === 'media'
                        ? 'info'
                        : 'success'
                    }`}
                    style={{
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong>{sug.title}</strong>
                      {sug.estimatedBenefitAmount > 0 && (
                        <span className="badge aprobado">
                          Impacto est.: $
                          {sug.estimatedBenefitAmount.toLocaleString('es-AR')}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.84rem' }}>{sug.description}</div>
                    {sug.actionKind && sug.actionLabel && (
                      <div>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleApplySuggestion(sug.actionKind!)}
                        >
                          {sug.actionLabel}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="card-title">
              <TrendingUp size={19} /> Mix Comercial y Carga Fiscal Real
            </h3>
            <div className="table-wrap">
              <table>
                <tbody>
                  <tr>
                    <td>Facturación fiscal del período ({period})</td>
                    <td>
                      <strong>
                        ${Math.round(summary.salesTotal).toLocaleString('es-AR')}
                      </strong>
                    </td>
                  </tr>
                  <tr>
                    <td>Compras fiscales cargadas (Crédito IVA)</td>
                    <td>
                      ${Math.round(summary.purchasesTotal).toLocaleString('es-AR')}
                    </td>
                  </tr>
                  <tr>
                    <td>Gastos/compras del mes sin factura fiscal</td>
                    <td style={{ color: 'var(--warning)', fontWeight: 700 }}>
                      ${Math.round(summary.unbilledOperatingGap).toLocaleString('es-AR')}
                    </td>
                  </tr>
                  <tr>
                    <td>Resultado Operativo Neto (Global)</td>
                    <td
                      style={{
                        color:
                          financials.netOperatingMargin >= 0
                            ? 'var(--success)'
                            : 'var(--danger)',
                        fontWeight: 700,
                      }}
                    >
                      ${Math.round(financials.netOperatingMargin).toLocaleString('es-AR')}
                    </td>
                  </tr>
                  <tr>
                    <td>Stock Packs Reventa vs. Propios</td>
                    <td>
                      <strong>{stock.resalePackagesStock}</strong> reventa ·{' '}
                      <strong>
                        {stock.packagesOnActivePallets + stock.loosePackagesStock}
                      </strong>{' '}
                      propios
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {summary.profile.customLinks.map((lnk) => (
                <a
                  key={lnk.id}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm btn-outline"
                >
                  <ExternalLink size={13} /> {lnk.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. ASISTENTE COMPROBANTES EN LÍNEA (ARCA) */}
      {section === 'asistente' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">
              <FileText size={19} /> Envíos Pendientes de Factura ARCA (
              {summary.pendingDispatchesAll.length})
            </h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha / Cliente</th>
                    <th>Cant.</th>
                    <th>Importe</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.pendingDispatchesAll.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                        Todos los envíos con importe ya tienen factura vinculada.
                      </td>
                    </tr>
                  ) : (
                    summary.pendingDispatchesAll.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <strong>{d.clientName}</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {new Date(d.timestamp).toLocaleDateString('es-AR')}
                            {d.remitoNumber ? ` · Remito ${d.remitoNumber}` : ''}
                          </div>
                        </td>
                        <td>{d.totalPackages} paq.</td>
                        <td>
                          <strong>
                            ${(d.totalAmount || 0).toLocaleString('es-AR')}
                          </strong>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => openDispatchInAssistant(d)}
                          >
                            Preparar ARCA
                          </button>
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
              <Upload size={19} />{' '}
              {assistingDispatch
                ? `Emitir / Vincular Factura (${assistingDispatch.clientName})`
                : 'Cargar Factura Fiscal (Venta o Compra) con QR AFIP'}
            </h3>

            {assistingDispatch && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: '#ecfdf3',
                  border: '1px solid #abefc6',
                  marginBottom: 12,
                  fontSize: '0.83rem',
                }}
              >
                <div>
                  <strong>Envío seleccionado:</strong>{' '}
                  {assistingDispatch.clientName} ·{' '}
                  {assistingDispatch.totalPackages} paq. (~
                  {assistingDispatch.totalKg} kg)
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => void copyDispatchTextForArca()}
                  >
                    <ClipboardCopy size={13} /> Copiar datos para ARCA
                  </button>
                  <a
                    href="https://auth.afip.gob.ar/contribuyente_/login.xhtml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm btn-outline"
                  >
                    <ExternalLink size={13} /> Abrir ARCA / Comprobantes
                  </a>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveQuickInvoice} className="form-stack">
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: '#eff8ff',
                  border: '1px solid #b2ddff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                    Subir PDF / Foto (lee QR AFIP)
                  </span>
                  <label className="btn btn-sm btn-primary" style={{ cursor: 'pointer' }}>
                    <Upload size={13} /> {quickFileName || 'Seleccionar archivo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(e) => void handleQuickFile(e)}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
                <div className="field" style={{ marginTop: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <QrCode size={13} /> Pegar enlace QR AFIP/ARCA (opc.)
                  </label>
                  <input
                    type="text"
                    value={quickQrText}
                    onChange={(e) => handleQuickQrPaste(e.target.value)}
                    placeholder="https://www.afip.gob.ar/fe/qr/?p=..."
                  />
                </div>
              </div>

              <div className="subgrid-2">
                <div className="field">
                  <label>Operación</label>
                  <select
                    value={quickInvDir}
                    onChange={(e) =>
                      setQuickInvDir(e.target.value as InvoiceDirection)
                    }
                  >
                    <option value="venta">Venta (Débito IVA)</option>
                    <option value="compra">Compra (Crédito IVA)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Tipo Comprobante</label>
                  <select
                    value={quickInvKind}
                    onChange={(e) =>
                      setQuickInvKind(e.target.value as InvoiceKind)
                    }
                  >
                    <option value="Factura A">Factura A</option>
                    <option value="Factura B">Factura B</option>
                    <option value="Factura C">Factura C</option>
                    <option value="Factura M">Factura M</option>
                    <option value="Nota de Crédito">Nota de Crédito</option>
                    <option value="Nota de Débito">Nota de Débito</option>
                  </select>
                </div>
              </div>

              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    value={quickInvDate}
                    onChange={(e) => setQuickInvDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>N° Comprobante</label>
                  <input
                    type="text"
                    value={quickInvNumber}
                    onChange={(e) => setQuickInvNumber(e.target.value)}
                    placeholder="00004-00000150"
                    required
                  />
                </div>
              </div>

              <div className="subgrid-2">
                <div className="field">
                  <label>Cliente / Proveedor</label>
                  <input
                    type="text"
                    value={quickInvParty}
                    onChange={(e) => setQuickInvParty(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>CUIT / CAE (opc.)</label>
                  <input
                    type="text"
                    value={quickInvCuit}
                    onChange={(e) => setQuickInvCuit(e.target.value)}
                    placeholder="CUIT 30-..."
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
                    value={quickInvNet}
                    onChange={(e) => setQuickInvNet(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>IVA ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={quickInvVat}
                    onChange={(e) => setQuickInvVat(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Total ($)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={quickInvTotal}
                    onChange={(e) => setQuickInvTotal(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="submit" className="btn btn-primary">
                  Guardar Factura Fiscal
                </button>
                {assistingDispatch && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setAssistingDispatch(null)}
                  >
                    Limpiar selección
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. LIBROS IVA DIGITALES, SALDOS ANTERIORES Y AJUSTES EDITABLES */}
      {section === 'libros' && (
        <div>
          <div className="grid-2">
            <div className="card">
              <h3 className="card-title">
                <Settings size={18} /> Saldos Anteriores Editables ({period})
              </h3>
              <form onSubmit={handleSavePrevBalances} className="form-stack">
                <div className="form-grid">
                  <div className="field">
                    <label>Saldo Técnico IVA Ant. ($)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={prevIvaTechDraft}
                      onChange={(e) => setPrevIvaTechDraft(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Saldo Libre Disp. IVA Ant. ($)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={prevIvaFreeDraft}
                      onChange={(e) => setPrevIvaFreeDraft(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Saldo a Favor IIBB Ant. ($)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={prevIibbDraft}
                      onChange={(e) => setPrevIibbDraft(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Guardar Saldos Anteriores
                  </button>
                </div>
              </form>
            </div>

            <div className="card">
              <h3 className="card-title">
                <Plus size={18} /> Ajustes / Deducciones / Percepciones Manuales
              </h3>
              <form onSubmit={handleAddAdjustment} className="form-stack">
                <div className="form-grid">
                  <div className="field">
                    <label>Concepto</label>
                    <input
                      type="text"
                      value={adjDetail}
                      onChange={(e) => setAdjDetail(e.target.value)}
                      placeholder="Ej: Percepción IIBB / Crédito contador..."
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Tipo de impacto</label>
                    <select
                      value={adjKind}
                      onChange={(e) =>
                        setAdjKind(e.target.value as AfipAdjustmentKind)
                      }
                    >
                      {(Object.keys(ADJ_KIND_LABELS) as AfipAdjustmentKind[]).map(
                        (k) => (
                          <option key={k} value={k}>
                            {ADJ_KIND_LABELS[k]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div className="field">
                    <label>Importe ($)</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn btn-outline btn-sm">
                    <Plus size={14} /> Agregar Ajuste al Período
                  </button>
                </div>
              </form>
              {summary.periodSettings.adjustments.length > 0 && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {summary.periodSettings.adjustments.map((adj) => (
                    <div
                      key={adj.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 10px',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        fontSize: '0.84rem',
                      }}
                    >
                      <span>
                        <strong>{adj.detail}</strong> · {ADJ_KIND_LABELS[adj.kind]}:{' '}
                        <strong>${adj.amount.toLocaleString('es-AR')}</strong>
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => handleRemoveAdjustment(adj.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <h3 className="card-title" style={{ marginBottom: 0 }}>
                  Libro IVA Ventas ({summary.salesInvoices.length})
                </h3>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    exportIvaBookCsv(
                      summary.salesInvoices,
                      period,
                      'venta',
                      state.config.companyName
                    );
                    notify('Libro IVA Ventas CSV descargado.', 'success');
                  }}
                >
                  <FileSpreadsheet size={14} /> Exportar Ventas CSV
                </button>
              </div>
              <div style={{ fontSize: '0.84rem', marginBottom: 8 }}>
                Neto: <strong>${summary.salesNet.toLocaleString('es-AR')}</strong> · IVA Débito:{' '}
                <strong>${summary.salesVat.toLocaleString('es-AR')}</strong> · Total:{' '}
                <strong>${summary.salesTotal.toLocaleString('es-AR')}</strong>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Comprobante</th>
                      <th>Cliente</th>
                      <th>Total ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.salesInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                          Sin facturas de venta fiscales en {period}.
                        </td>
                      </tr>
                    ) : (
                      summary.salesInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td>{inv.date}</td>
                          <td>
                            {inv.invoiceKind} {inv.invoiceNumber}
                          </td>
                          <td>{inv.counterpartyName}</td>
                          <td>${inv.totalAmount.toLocaleString('es-AR')}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <h3 className="card-title" style={{ marginBottom: 0 }}>
                  Libro IVA Compras ({summary.purchaseInvoices.length})
                </h3>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    exportIvaBookCsv(
                      summary.purchaseInvoices,
                      period,
                      'compra',
                      state.config.companyName
                    );
                    notify('Libro IVA Compras CSV descargado.', 'success');
                  }}
                >
                  <FileSpreadsheet size={14} /> Exportar Compras CSV
                </button>
              </div>
              <div style={{ fontSize: '0.84rem', marginBottom: 8 }}>
                Neto: <strong>${summary.purchasesNet.toLocaleString('es-AR')}</strong> · IVA Crédito:{' '}
                <strong>${summary.purchasesVat.toLocaleString('es-AR')}</strong> · Total:{' '}
                <strong>${summary.purchasesTotal.toLocaleString('es-AR')}</strong>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Comprobante</th>
                      <th>Proveedor</th>
                      <th>Total ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.purchaseInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ color: 'var(--text-muted)' }}>
                          Sin facturas de compra fiscales en {period}.
                        </td>
                      </tr>
                    ) : (
                      summary.purchaseInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td>{inv.date}</td>
                          <td>
                            {inv.invoiceKind} {inv.invoiceNumber}
                          </td>
                          <td>{inv.counterpartyName}</td>
                          <td>${inv.totalAmount.toLocaleString('es-AR')}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. SIMULADOR DE CIERRE DE MES */}
      {section === 'simulador' && (
        <div className="card">
          <h3 className="card-title">
            <Sliders size={19} /> Simulador Fiscal Interactivo — Escenario de Cierre ({period})
          </h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
            Probá escenarios antes de facturar o cerrar el mes sin alterar tus datos reales.
          </p>
          <div className="form-grid">
            <div className="field">
              <label>+ Facturación fiscal adicional ($)</label>
              <input
                type="number"
                min="0"
                value={simExtraSales}
                onChange={(e) => setSimExtraSales(e.target.value)}
              />
            </div>
            <div className="field">
              <label>+ Compras con Factura A adicionales ($)</label>
              <input
                type="number"
                min="0"
                value={simExtraPurchases}
                onChange={(e) => setSimExtraPurchases(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Alícuota IVA prueba (%)</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={simVatRate}
                onChange={(e) => setSimVatRate(e.target.value)}
              />
            </div>
            <div className="field">
              <label>% Imp. Cheque computable prueba</label>
              <input
                type="number"
                min="0"
                max="100"
                value={simChequePct}
                onChange={(e) => setSimChequePct(e.target.value)}
              />
            </div>
          </div>

          <div className="kpi-grid" style={{ marginTop: 14 }}>
            <div className="kpi-card" style={{ background: '#eff8ff' }}>
              <div className="kpi-label">IVA Proyectado</div>
              <div className="kpi-value">
                ${Math.abs(Math.round(simCalculations.simIvaPosition)).toLocaleString('es-AR')}
              </div>
              <div className="kpi-sub">
                {simCalculations.simIvaPosition <= 0
                  ? 'Quedaría saldo a favor'
                  : 'Quedaría a pagar'}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">IIBB Proyectado</div>
              <div className="kpi-value">
                ${Math.abs(Math.round(simCalculations.simIibbPosition)).toLocaleString('es-AR')}
              </div>
              <div className="kpi-sub">
                {simCalculations.simIibbPosition <= 0
                  ? 'Saldo a favor'
                  : 'Saldo estimado'}
              </div>
            </div>
            <div className="kpi-card" style={{ background: '#ecfdf3' }}>
              <div className="kpi-label">Crédito Imp. Cheque</div>
              <div className="kpi-value" style={{ color: 'var(--success)' }}>
                ${Math.round(simCalculations.simChequeCredit).toLocaleString('es-AR')}
              </div>
              <div className="kpi-sub">Pago a cuenta proyectado</div>
            </div>
            <div className="kpi-card" style={{ background: '#fff9ed' }}>
              <div className="kpi-label">Uso Tope Anual (12m)</div>
              <div className="kpi-value">
                {simCalculations.simMonoPct.toFixed(1)}%
              </div>
              <div className="kpi-sub">
                ${Math.round(simCalculations.simRolling12m).toLocaleString('es-AR')} acum.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. PERFIL FISCAL EDITABLE + CHECKLIST PERSONALIZABLE */}
      {section === 'perfil' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">
              <Settings size={19} /> Reglas y Parámetros Fiscales (100% Editables)
            </h3>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateFiscalProfile(profileDraft);
                notify('Guardado: perfil y reglas fiscales actualizadas.', 'success');
              }}
            >
              <div className="subgrid-2">
                <div className="field">
                  <label>CUIT Empresa</label>
                  <input
                    type="text"
                    value={profileDraft.cuitEmpresa}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        cuitEmpresa: e.target.value,
                      })
                    }
                    placeholder="30-12345678-9"
                  />
                </div>
                <div className="field">
                  <label>Razón Social Fiscal</label>
                  <input
                    type="text"
                    value={profileDraft.razonSocial}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        razonSocial: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className="subgrid-2">
                <div className="field">
                  <label>Condición frente a ARCA</label>
                  <select
                    value={profileDraft.taxCondition}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        taxCondition: e.target.value as TaxCondition,
                      })
                    }
                  >
                    {(Object.keys(TAX_COND_LABELS) as TaxCondition[]).map((k) => (
                      <option key={k} value={k}>
                        {TAX_COND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Punto de Venta ARCA</label>
                  <input
                    type="text"
                    value={profileDraft.puntoVentaAfip}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        puntoVentaAfip: e.target.value,
                      })
                    }
                    placeholder="00004"
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label>Alícuota IVA (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={profileDraft.defaultVatRate}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        defaultVatRate: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Alícuota IIBB Misiones (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={profileDraft.iibbRatePct}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        iibbRatePct: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>% Imp. Cheque Computable</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={profileDraft.chequeTaxCreditPct}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        chequeTaxCreditPct: Math.min(
                          100,
                          Math.max(0, Number(e.target.value) || 0)
                        ),
                      })
                    }
                  />
                </div>
              </div>

              <div className="subgrid-2">
                <div className="field">
                  <label>N° Inscripción IIBB / ATM</label>
                  <input
                    type="text"
                    value={profileDraft.ingresosBrutosNro}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        ingresosBrutosNro: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="field">
                  <label>Tope Anual Monotributo ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={profileDraft.monotributoAnnualLimit}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        monotributoAnnualLimit: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
              </div>

              <label className="check-item" style={{ maxWidth: 320 }}>
                <input
                  type="checkbox"
                  checked={profileDraft.hasMiPymeCert}
                  onChange={(e) =>
                    setProfileDraft({
                      ...profileDraft,
                      hasMiPymeCert: e.target.checked,
                    })
                  }
                />
                <span>Tengo Certificado MiPyME vigente</span>
              </label>

              <div>
                <button type="submit" className="btn btn-primary">
                  Guardar Reglas Fiscales
                </button>
              </div>
            </form>

            {/* Links editables */}
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <strong style={{ fontSize: '0.88rem' }}>
                Portales y Enlaces Personalizados
              </strong>
              <div className="form-grid" style={{ marginTop: 8 }}>
                <input
                  type="text"
                  placeholder="Nombre (ej. Estudio Contable)"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                />
                <input
                  type="url"
                  placeholder="https://..."
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    if (!newLinkLabel.trim() || !newLinkUrl.trim()) return;
                    const item: CustomPortalLink = {
                      id: 'lnk-' + Date.now(),
                      label: newLinkLabel.trim(),
                      url: newLinkUrl.trim(),
                    };
                    const next = {
                      ...profileDraft,
                      customLinks: [...profileDraft.customLinks, item],
                    };
                    setProfileDraft(next);
                    onUpdateFiscalProfile(next);
                    setNewLinkLabel('');
                    setNewLinkUrl('');
                    notify('Enlace guardado.', 'success');
                  }}
                >
                  <Plus size={14} /> Agregar Enlace
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {profileDraft.customLinks.map((lnk) => (
                  <span key={lnk.id} className="badge info" style={{ gap: 6 }}>
                    {lnk.label}
                    <button
                      type="button"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        padding: 0,
                        fontWeight: 800,
                      }}
                      onClick={() => {
                        const next = {
                          ...profileDraft,
                          customLinks: profileDraft.customLinks.filter(
                            (l) => l.id !== lnk.id
                          ),
                        };
                        setProfileDraft(next);
                        onUpdateFiscalProfile(next);
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">
              <CheckCircle2 size={19} /> Checklist Mensual Editable ({period})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {summary.periodSettings.checklist.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: item.completed ? '#ecfdf3' : '#fff',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      flex: 1,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        persistPeriodSettings((cur) => ({
                          ...cur,
                          checklist: cur.checklist.map((c) =>
                            c.id === item.id ? { ...c, completed: checked } : c
                          ),
                        }));
                      }}
                    />
                    <div>
                      <div
                        style={{
                          fontSize: '0.86rem',
                          textDecoration: item.completed
                            ? 'line-through'
                            : 'none',
                        }}
                      >
                        {item.title}
                      </div>
                      {item.dueDayHint && (
                        <small style={{ color: 'var(--text-muted)' }}>
                          Vto. ref.: {item.dueDayHint}
                        </small>
                      )}
                    </div>
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() =>
                      persistPeriodSettings((cur) => ({
                        ...cur,
                        checklist: cur.checklist.filter((c) => c.id !== item.id),
                      }))
                    }
                    title="Quitar tarea"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            <form
              className="form-grid"
              style={{ marginTop: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTaskTitle.trim()) return;
                const task: AfipChecklistItem = {
                  id: 'chk-' + Date.now(),
                  title: newTaskTitle.trim(),
                  dueDayHint: newTaskDue.trim() || undefined,
                  completed: false,
                };
                persistPeriodSettings((cur) => ({
                  ...cur,
                  checklist: [...cur.checklist, task],
                }));
                setNewTaskTitle('');
                setNewTaskDue('');
                notify('Tarea agregada al checklist.', 'success');
              }}
            >
              <input
                type="text"
                placeholder="Nueva obligación / tarea AFIP..."
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                required
              />
              <input
                type="text"
                placeholder="Vto. ej. Día 15 (opc.)"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
              />
              <button type="submit" className="btn btn-sm btn-primary">
                <Plus size={14} /> Agregar
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
