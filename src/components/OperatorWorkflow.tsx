import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudRain,
  Factory,
  Layers,
  MessageSquareWarning,
  Mic,
  PackageCheck,
  Square,
  Sun,
  Truck,
} from 'lucide-react';
import {
  type AppState,
  type AppUser,
  type DispatchRecord,
  HUMIDITY_LABELS,
  type HumidityLevel,
  MARKET_LABELS,
  PACKAGE_FORMAT_META,
  type PackageFormat,
  type PalletRecord,
  type PressBatch,
  type ShavingReception,
  type ShiftType,
  type TargetMarket,
  WOOD_TYPE_LABELS,
  type WoodType,
} from '../types/domain';
import type { StockSummary } from '../services/calculations';
import { getHumidityAdjustment } from '../services/weather';

interface Props {
  state: AppState;
  currentUser: AppUser;
  stock: StockSummary;
  onAddReception: (r: ShavingReception) => void;
  onPromoteOreoToDry: (receptionId: string) => void;
  onAddBatch: (b: PressBatch) => void;
  onAddPallet: (p: PalletRecord) => void;
  onUpdatePalletCount: (palletId: string, delta: number, closePallet?: boolean) => void;
  onAddDispatch: (d: DispatchRecord) => void;
  onAckDirective: (directiveId: string, operatorName: string) => void;
}

type StepKey = 'recepcion' | 'bolsas_dia' | 'estiba' | 'despacho';

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 720;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const OperatorWorkflow: React.FC<Props> = ({
  state,
  currentUser,
  stock,
  onAddReception,
  onPromoteOreoToDry,
  onAddBatch,
  onAddPallet,
  onUpdatePalletCount,
  onAddDispatch,
  onAckDirective,
}) => {
  const [step, setStep] = useState<StepKey>('recepcion');
  const [feedback, setFeedback] = useState<string | null>(null);
  const operatorName = currentUser.name;

  // Paso 1: Recepción de Viruta + Foto / Audio del Remito
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '');
  const [woodType, setWoodType] = useState<WoodType>('pino');
  const [volumeM3, setVolumeM3] = useState('18');
  const [estimatedKg, setEstimatedKg] = useState(
    String(Math.round(18 * state.config.bulkDensityKgPerM3))
  );
  const [humidity, setHumidity] = useState<HumidityLevel>('seca');
  const [hasBark, setHasBark] = useState(false);
  const [hasExcessDust, setHasExcessDust] = useState(false);
  const [remitoIn, setRemitoIn] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [audioDataUrl, setAudioDataUrl] = useState<string | undefined>();
  const [isRecording, setIsRecording] = useState(false);
  const [recNotes, setRecNotes] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Paso 2: Carga diaria de bolsas / prensa
  const [shift, setShift] = useState<ShiftType>('mañana');
  const [batchWood, setBatchWood] = useState<WoodType>('pino');
  const [pkgFormat, setPkgFormat] = useState<PackageFormat>('estandar_20kg');
  const [targetMarket, setTargetMarket] = useState<TargetMarket>('equinos');
  const [packagesProduced, setPackagesProduced] = useState('45');
  const [avgWeightKg, setAvgWeightKg] = useState('20');
  const [bagsBroken, setBagsBroken] = useState('1');
  const [rawKgConsumed, setRawKgConsumed] = useState('950');
  const [machineHours, setMachineHours] = useState('2.5');
  const [downtimeMin, setDowntimeMin] = useState('0');
  const [downtimeReason, setDowntimeReason] = useState('');
  const [batchNotes, setBatchNotes] = useState('');

  // Paso 3: Estiba en Pallets
  const [newPalletMarket, setNewPalletMarket] = useState<TargetMarket>('equinos');
  const [newPalletFormat, setNewPalletFormat] =
    useState<PackageFormat>('estandar_20kg');
  const [newPalletZone, setNewPalletZone] = useState('Zona A - Equinos');
  const [initialPkgs, setInitialPkgs] = useState('15');

  // Paso 4: Despacho
  const [clientName, setClientName] = useState('');
  const [clientType, setClientType] =
    useState<DispatchRecord['clientType']>('haras');
  const [selectedPalletIds, setSelectedPalletIds] = useState<string[]>([]);
  const [looseDispatched, setLooseDispatched] = useState('0');
  const [orderedPackages, setOrderedPackages] = useState('30');
  const [remitoOut, setRemitoOut] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');

  const weatherAdj = getHumidityAdjustment(state.weather.relativeHumidityPct);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleVolumeChange = (val: string) => {
    setVolumeM3(val);
    const num = parseFloat(val);
    if (!Number.isNaN(num)) {
      setEstimatedKg(String(Math.round(num * state.config.bulkDensityKgPerM3)));
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
      showToast('Foto del remito/carga adjuntada.');
    } catch {
      showToast('No se pudo procesar la imagen.');
    }
  };

  const toggleAudioRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          setAudioDataUrl(String(reader.result));
          showToast('Audio del remito guardado.');
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setIsRecording(true);
    } catch {
      showToast('Micrófono no disponible; podés adjuntar un archivo de audio o escribir nota.');
    }
  };

  const handleAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setAudioDataUrl(String(reader.result));
      showToast('Archivo de audio adjuntado.');
    };
    reader.readAsDataURL(file);
  };

  const handleFormatChange = (fmt: PackageFormat) => {
    setPkgFormat(fmt);
    const target = PACKAGE_FORMAT_META[fmt].targetKg;
    setAvgWeightKg(String(target));
    const pkgs = parseInt(packagesProduced, 10) || 0;
    setRawKgConsumed(String(Math.round(pkgs * target * 1.05)));
  };

  const handlePackagesChange = (val: string) => {
    setPackagesProduced(val);
    const pkgs = parseInt(val, 10) || 0;
    const wt = parseFloat(avgWeightKg) || 20;
    setRawKgConsumed(String(Math.round(pkgs * wt * 1.05)));
  };

  const submitReception = (e: React.FormEvent) => {
    e.preventDefault();
    const pileZone = humidity === 'humeda' ? 'oreo' : 'seca_prensa';
    const rec: ShavingReception = {
      id: 'rec-' + Date.now(),
      timestamp: new Date().toISOString(),
      supplierId,
      operatorName,
      woodType,
      volumeM3: Number(volumeM3) || 0,
      estimatedKg: Number(estimatedKg) || 0,
      humidity,
      hasBark,
      hasExcessDust,
      pileZone,
      remitoNumber: remitoIn.trim() || undefined,
      remitoPhotoDataUrl: photoDataUrl,
      remitoAudioDataUrl: audioDataUrl,
      costTotal: 0,
      freightCost: 0,
      notes: recNotes.trim(),
      auditStatus: 'pendiente',
    };
    onAddReception(rec);
    setRecNotes('');
    setRemitoIn('');
    setHasBark(false);
    setHasExcessDust(false);
    setPhotoDataUrl(undefined);
    setAudioDataUrl(undefined);
    showToast(
      `Ingreso registrado (${pileZone === 'oreo' ? 'Sector Oreo' : 'Pila Seca'}): +${rec.estimatedKg} kg.`
    );
  };

  const submitBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = Number(packagesProduced) || 0;
    const broken = Number(bagsBroken) || 0;
    const batch: PressBatch = {
      id: 'bat-' + Date.now(),
      timestamp: new Date().toISOString(),
      shift,
      operatorName,
      woodType: batchWood,
      packageFormat: pkgFormat,
      targetMarket,
      packagesProduced: prod,
      avgWeightKg: Number(avgWeightKg) || 20,
      bagsUsed: prod + broken,
      bagsBroken: broken,
      rawKgConsumed: Number(rawKgConsumed) || 0,
      machineHours: Number(machineHours) || 0,
      downtimeMinutes: Number(downtimeMin) || 0,
      downtimeReason: downtimeReason.trim(),
      notes: batchNotes.trim(),
      auditStatus: 'pendiente',
    };
    onAddBatch(batch);
    setBatchNotes('');
    setDowntimeReason('');
    showToast(`Bolsas del día registradas: ${prod} paquetes (+${broken} rotas).`);
  };

  const submitNewPallet = (e: React.FormEvent) => {
    e.preventDefault();
    const nextNum = state.pallets.length + 1;
    const code = `PAL-2026-${String(nextNum).padStart(3, '0')}`;
    const count = Math.min(
      state.config.packagesPerPallet,
      Math.max(0, Number(initialPkgs) || 0)
    );
    const pallet: PalletRecord = {
      id: 'pal-' + Date.now(),
      palletCode: code,
      createdAt: new Date().toISOString(),
      operatorName,
      packageFormat: newPalletFormat,
      targetMarket: newPalletMarket,
      packagesCount: count,
      maxCapacity: state.config.packagesPerPallet,
      zone: newPalletZone,
      status: count >= state.config.packagesPerPallet ? 'estibado' : 'armando',
      notes: '',
    };
    onAddPallet(pallet);
    showToast(`Pallet ${code} creado con ${count} paquetes.`);
  };

  const submitDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenPallets = state.pallets.filter((p) =>
      selectedPalletIds.includes(p.id)
    );
    const palletPkgs = chosenPallets.reduce((s, p) => s + p.packagesCount, 0);
    const loose = Number(looseDispatched) || 0;
    const totalPackages = palletPkgs + loose;
    if (totalPackages <= 0 || !clientName.trim()) {
      showToast('Ingresá el cliente y al menos 1 pallet o paquete suelto.');
      return;
    }
    const dispatch: DispatchRecord = {
      id: 'dis-' + Date.now(),
      timestamp: new Date().toISOString(),
      clientName: clientName.trim(),
      clientType,
      palletIds: chosenPallets.map((p) => p.id),
      palletCodes: chosenPallets.map((p) => p.palletCode),
      loosePackagesCount: loose,
      orderedPackages: Number(orderedPackages) || totalPackages,
      totalPackages,
      totalKg: totalPackages * 20,
      totalAmount: totalPackages * state.config.defaultSalePricePerPkg,
      freightCost: 0,
      remitoNumber: remitoOut.trim() || undefined,
      operatorName,
      dispatchVerified: false,
      notes: dispatchNotes.trim(),
      auditStatus: 'pendiente',
    };
    onAddDispatch(dispatch);
    setSelectedPalletIds([]);
    setClientName('');
    setLooseDispatched('0');
    setRemitoOut('');
    setDispatchNotes('');
    showToast(`Despacho cargado (${totalPackages} paq.) para verificación del Supervisor.`);
  };

  const pendingDirectives = state.directives.filter((d) => !d.acknowledgedAt);
  const activePallets = state.pallets.filter((p) => p.status !== 'despachado');
  const stowedPallets = state.pallets.filter((p) => p.status === 'estibado');
  const oreoLots = state.receptions.filter((r) => r.pileZone === 'oreo');

  // Bolsas cargadas hoy por este operario
  const todayStr = new Date().toISOString().slice(0, 10);
  const myTodayBatches = state.batches.filter(
    (b) => b.operatorName === operatorName && b.timestamp.slice(0, 10) === todayStr
  );
  const myTodayBags = myTodayBatches.reduce((s, b) => s + b.packagesProduced, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Operario: {operatorName}</h2>
          <p>
            Recepción de viruta (con foto/audio de remito y observaciones) y carga diaria de bolsas.
          </p>
        </div>
        <div className="status-pill" style={{ background: 'var(--primary)' }}>
          Mis bolsas hoy: {myTodayBags} paq.
        </div>
      </div>

      {/* Clima / Humedad Relativa en planta */}
      <div
        className={`alert ${
          state.weather.relativeHumidityPct >= 78 ? 'warning' : 'info'
        }`}
        style={{ marginBottom: 14, justifyContent: 'space-between', alignItems: 'center' }}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {state.weather.relativeHumidityPct >= 78 ? (
            <CloudRain size={20} />
          ) : (
            <Sun size={20} />
          )}
          <div>
            <strong>
              Clima {state.weather.city}: {state.weather.tempC}°C · HR{' '}
              {state.weather.relativeHumidityPct}% ({weatherAdj.conditionLabel})
            </strong>
            <div style={{ fontSize: '0.84rem' }}>{weatherAdj.recommendation}</div>
          </div>
        </div>
      </div>

      {pendingDirectives.length > 0 && (
        <div className="alerts-stack">
          {pendingDirectives.map((dir) => (
            <div
              key={dir.id}
              className={`alert ${dir.priority === 'urgente' ? 'warning' : 'info'}`}
              style={{ justifyContent: 'space-between', alignItems: 'center' }}
            >
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <MessageSquareWarning size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Indicación Gerencia ({dir.priority.toUpperCase()}):</strong>{' '}
                  {dir.message}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onAckDirective(dir.id, operatorName)}
              >
                <CheckCircle2 size={15} /> Entendido
              </button>
            </div>
          ))}
        </div>
      )}

      {feedback && (
        <div className="alert success" style={{ marginBottom: 14 }}>
          <CheckCircle2 size={18} />
          <strong>{feedback}</strong>
        </div>
      )}

      {/* Pasos del Operario */}
      <div className="step-bar">
        <button
          type="button"
          className={`step-pill ${step === 'recepcion' ? 'active' : ''}`}
          onClick={() => setStep('recepcion')}
        >
          <span className="step-num">1</span>
          <div>
            <strong>
              {currentUser.role === 'operario' ? 'Pila en Galpón' : 'Recepción Viruta'}
            </strong>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {currentUser.role === 'operario'
                ? `Seca: ${Math.round(stock.pileSecaKg)} kg · Oreo: ${Math.round(stock.pileOreoKg)} kg`
                : 'Foto / Audio remito'}
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`step-pill ${step === 'bolsas_dia' ? 'active' : ''}`}
          onClick={() => setStep('bolsas_dia')}
        >
          <span className="step-num">2</span>
          <div>
            <strong>Bolsas del Día</strong>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {stock.bagsStock} bolsas disp.
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`step-pill ${step === 'estiba' ? 'active' : ''}`}
          onClick={() => setStep('estiba')}
        >
          <span className="step-num">3</span>
          <div>
            <strong>Estiba Pallets</strong>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {stock.loosePackagesStock} sin estibar
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`step-pill ${step === 'despacho' ? 'active' : ''}`}
          onClick={() => setStep('despacho')}
        >
          <span className="step-num">4</span>
          <div>
            <strong>Despacho</strong>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {stowedPallets.length} pallets listos
            </div>
          </div>
        </button>
      </div>

      {/* PASO 1: RECEPCIÓN (solo Gerente) Y PILA EN GALPÓN */}
      {step === 'recepcion' && (
        <div className={currentUser.role === 'operario' ? '' : 'grid-2'}>
          {currentUser.role !== 'operario' && (
            <div className="card">
              <h3 className="card-title">
                <Truck size={20} /> Recepción y Descarga de Viruta
              </h3>
              <form onSubmit={submitReception}>
                <div className="form-grid">
                  <div className="field">
                    <label>De dónde viene (Aserradero)</label>
                    <select
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                    >
                      {state.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.locality})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Tipo de madera</label>
                    <select
                      value={woodType}
                      onChange={(e) => setWoodType(e.target.value as WoodType)}
                    >
                      {Object.entries(WOOD_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Volumen (m³)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={volumeM3}
                      onChange={(e) => handleVolumeChange(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Peso estimado (kg)</label>
                    <input
                      type="number"
                      min="50"
                      value={estimatedKg}
                      onChange={(e) => setEstimatedKg(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Humedad observada</label>
                    <select
                      value={humidity}
                      onChange={(e) => setHumidity(e.target.value as HumidityLevel)}
                    >
                      {Object.entries(HUMIDITY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>N° de Remito</label>
                    <input
                      type="text"
                      value={remitoIn}
                      onChange={(e) => setRemitoIn(e.target.value)}
                      placeholder="Ej: R-00412"
                    />
                  </div>
                </div>

                {/* Condiciones rápidas: Corteza / Polvillo */}
                <div className="checklist-grid" style={{ marginTop: 12 }}>
                  <label className="check-item">
                    <input
                      type="checkbox"
                      checked={hasBark}
                      onChange={(e) => setHasBark(e.target.checked)}
                    />
                    Posee corteza
                  </label>
                  <label className="check-item">
                    <input
                      type="checkbox"
                      checked={hasExcessDust}
                      onChange={(e) => setHasExcessDust(e.target.checked)}
                    />
                    Polvillo excesivo / aserrín
                  </label>
                </div>

                {/* Foto y Audio del remito */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginTop: 10,
                    padding: 12,
                    borderRadius: 10,
                    background: '#f8f7f3',
                    border: '1px dashed var(--border)',
                  }}
                >
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    <Camera size={16} /> Tomar / Subir Foto Remito
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoSelect}
                      style={{ display: 'none' }}
                    />
                  </label>

                  <button
                    type="button"
                    className={`btn btn-sm ${isRecording ? 'btn-danger' : 'btn-outline'}`}
                    onClick={toggleAudioRecording}
                  >
                    {isRecording ? <Square size={15} /> : <Mic size={15} />}
                    {isRecording ? 'Detener Audio' : 'Grabar Audio Remito'}
                  </button>

                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    Adjuntar Audio
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioFile}
                      style={{ display: 'none' }}
                    />
                  </label>

                  {photoDataUrl && (
                    <div style={{ width: '100%', marginTop: 6 }}>
                      <img
                        src={photoDataUrl}
                        alt="Foto remito"
                        style={{ maxHeight: 150, borderRadius: 8, border: '1px solid var(--border)' }}
                      />
                    </div>
                  )}

                  {audioDataUrl && (
                    <div style={{ width: '100%', marginTop: 6 }}>
                      <audio controls src={audioDataUrl} style={{ width: '100%' }} />
                    </div>
                  )}
                </div>

                <div className="field" style={{ marginTop: 12 }}>
                  <label>Comentario de descarga</label>
                  <textarea
                    rows={2}
                    value={recNotes}
                    onChange={(e) => setRecNotes(e.target.value)}
                    placeholder="Ej: Descargado en galpón norte; posee corteza en parte superior..."
                  />
                </div>
                <div style={{ marginTop: 14 }}>
                  <button type="submit" className="btn btn-primary">
                    Registrar Recepción de Viruta
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="card">
            <h3 className="card-title">Pila en Galpón (Seca vs. Oreo)</h3>
            <div className="kpi-grid" style={{ marginBottom: 12 }}>
              <div className="kpi-card" style={{ background: '#ecfdf3' }}>
                <div className="kpi-label">Pila Seca (Lista Prensa)</div>
                <div className="kpi-value">{Math.round(stock.pileSecaKg)} kg</div>
              </div>
              <div className="kpi-card" style={{ background: '#fffaeb' }}>
                <div className="kpi-label">Pila Oreo (En secado)</div>
                <div className="kpi-value">{Math.round(stock.pileOreoKg)} kg</div>
              </div>
            </div>
            <h4 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>
              Lotes en Sector Oreo ({oreoLots.length})
            </h4>
            {oreoLots.length === 0 ? (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                No hay viruta húmeda esperando secado.
              </p>
            ) : (
              oreoLots.map((lot) => (
                <div
                  key={lot.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 10px',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    marginBottom: 8,
                  }}
                >
                  <div style={{ fontSize: '0.85rem' }}>
                    <strong>{lot.estimatedKg} kg</strong> ({WOOD_TYPE_LABELS[lot.woodType]})
                    {lot.hasBark && ' · Con corteza'}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    onClick={() => {
                      onPromoteOreoToDry(lot.id);
                      showToast('Lote pasado a Pila Seca.');
                    }}
                  >
                    Pasar a Pila Seca
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PASO 2: CARGA DIARIA DE BOLSAS */}
      {step === 'bolsas_dia' && (
        <div className="card">
          <h3 className="card-title">
            <Factory size={20} /> Cargar Cantidad de Bolsas Prensadas en el Día
          </h3>
          <form onSubmit={submitBatch}>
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
                <label>Formato de paquete</label>
                <select
                  value={pkgFormat}
                  onChange={(e) =>
                    handleFormatChange(e.target.value as PackageFormat)
                  }
                >
                  {Object.entries(PACKAGE_FORMAT_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Destino</label>
                <select
                  value={targetMarket}
                  onChange={(e) =>
                    setTargetMarket(e.target.value as TargetMarket)
                  }
                >
                  {Object.entries(MARKET_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Madera prensada</label>
                <select
                  value={batchWood}
                  onChange={(e) => setBatchWood(e.target.value as WoodType)}
                >
                  {Object.entries(WOOD_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Cantidad de bolsas cargadas / cerradas</label>
                <input
                  type="number"
                  min="1"
                  value={packagesProduced}
                  onChange={(e) => handlePackagesChange(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Peso promedio paquete (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min="5"
                  value={avgWeightKg}
                  onChange={(e) => setAvgWeightKg(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Bolsas rotas / falladas</label>
                <input
                  type="number"
                  min="0"
                  value={bagsBroken}
                  onChange={(e) => setBagsBroken(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Viruta consumida est. (kg)</label>
                <input
                  type="number"
                  min="10"
                  value={rawKgConsumed}
                  onChange={(e) => setRawKgConsumed(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Horas de prensa</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={machineHours}
                  onChange={(e) => setMachineHours(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Parada / demora (min)</label>
                <input
                  type="number"
                  min="0"
                  value={downtimeMin}
                  onChange={(e) => setDowntimeMin(e.target.value)}
                />
              </div>
            </div>
            <div className="field" style={{ marginTop: 10 }}>
              <label>Observaciones / Motivo de parada</label>
              <input
                type="text"
                value={batchNotes}
                onChange={(e) => setBatchNotes(e.target.value)}
                placeholder="Ej: Corte de luz 20 min, termosellado normal..."
              />
            </div>
            <div style={{ marginTop: 14 }}>
              <button type="submit" className="btn btn-primary">
                Guardar Carga de Bolsas
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PASO 3: ESTIBA EN PALLETS */}
      {step === 'estiba' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">
              <Layers size={20} /> Abrir Nuevo Pallet para Estiba
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: 0 }}>
              Paquetes sin estibar: <strong>{stock.loosePackagesStock} u.</strong>
            </p>
            <form onSubmit={submitNewPallet}>
              <div className="form-grid">
                <div className="field">
                  <label>Formato</label>
                  <select
                    value={newPalletFormat}
                    onChange={(e) =>
                      setNewPalletFormat(e.target.value as PackageFormat)
                    }
                  >
                    {Object.entries(PACKAGE_FORMAT_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Destino</label>
                  <select
                    value={newPalletMarket}
                    onChange={(e) =>
                      setNewPalletMarket(e.target.value as TargetMarket)
                    }
                  >
                    {Object.entries(MARKET_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Zona en galpón</label>
                  <select
                    value={newPalletZone}
                    onChange={(e) => setNewPalletZone(e.target.value)}
                  >
                    <option value="Zona A - Equinos">Zona A - Equinos</option>
                    <option value="Zona B - Avícola">Zona B - Avícola</option>
                    <option value="Zona C - Prensa">Zona C - Prensa</option>
                  </select>
                </div>
                <div className="field">
                  <label>Paquetes iniciales</label>
                  <input
                    type="number"
                    min="0"
                    max={state.config.packagesPerPallet}
                    value={initialPkgs}
                    onChange={(e) => setInitialPkgs(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="btn btn-primary">
                  Crear Pallet de Estiba
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">
              <PackageCheck size={20} /> Pallets Activos ({activePallets.length})
            </h3>
            <div className="pallet-grid">
              {activePallets.map((p) => {
                const pct = Math.min(100, (p.packagesCount / p.maxCapacity) * 100);
                return (
                  <div key={p.id} className="pallet-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong>{p.palletCode}</strong>
                      <span className={`badge ${p.status}`}>{p.status}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {MARKET_LABELS[p.targetMarket]} · {p.zone}
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                      {p.packagesCount} / {p.maxCapacity} paquetes
                    </div>
                    {p.status === 'armando' && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => onUpdatePalletCount(p.id, 1)}
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => onUpdatePalletCount(p.id, 5)}
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          onClick={() => onUpdatePalletCount(p.id, 0, true)}
                        >
                          Cerrar Estiba
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PASO 4: DESPACHO */}
      {step === 'despacho' && (
        <div className="card">
          <h3 className="card-title">
            <Truck size={20} /> Registrar Despacho a Cliente
          </h3>
          <form onSubmit={submitDispatch}>
            <div className="form-grid">
              <div className="field">
                <label>Cliente / Establecimiento</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ej: Granja Avícola La Misionera"
                  required
                />
              </div>
              <div className="field">
                <label>Rubro</label>
                <select
                  value={clientType}
                  onChange={(e) =>
                    setClientType(e.target.value as DispatchRecord['clientType'])
                  }
                >
                  <option value="haras">Haras / Caballeriza</option>
                  <option value="granja_avicola">Granja Avícola</option>
                  <option value="forrajeria">Forrajería / Veterinaria</option>
                  <option value="particular">Particular</option>
                </select>
              </div>
              <div className="field">
                <label>Cantidad indicada en pedido (paq.)</label>
                <input
                  type="number"
                  min="1"
                  value={orderedPackages}
                  onChange={(e) => setOrderedPackages(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Paquetes sueltos cargados</label>
                <input
                  type="number"
                  min="0"
                  value={looseDispatched}
                  onChange={(e) => setLooseDispatched(e.target.value)}
                />
              </div>
              <div className="field">
                <label>N° Remito salida</label>
                <input
                  type="text"
                  value={remitoOut}
                  onChange={(e) => setRemitoOut(e.target.value)}
                  placeholder="Ej: 00415"
                />
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                Pallets Estibados cargados ({stowedPallets.length} disponibles):
              </label>
              <div className="checklist-grid" style={{ marginTop: 8 }}>
                {stowedPallets.map((p) => {
                  const checked = selectedPalletIds.includes(p.id);
                  return (
                    <label key={p.id} className="check-item">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedPalletIds([...selectedPalletIds, p.id]);
                          } else {
                            setSelectedPalletIds(
                              selectedPalletIds.filter((id) => id !== p.id)
                            );
                          }
                        }}
                      />
                      <span>
                        {p.palletCode} ({p.packagesCount} paq · {MARKET_LABELS[p.targetMarket]})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <label>Notas / Chofer / Patente</label>
              <input
                type="text"
                value={dispatchNotes}
                onChange={(e) => setDispatchNotes(e.target.value)}
                placeholder="Ej: Retiró camioneta..."
              />
            </div>

            <div style={{ marginTop: 14 }}>
              <button type="submit" className="btn btn-primary">
                Confirmar Despacho
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
