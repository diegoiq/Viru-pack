import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  Camera,
  FileText,
  Layers,
  Mic,
  PackageMinus,
  Pencil,
  Scale,
  Square,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react';
import {
  type AppState,
  type AppUser,
  FREIGHT_OWNER_LABELS,
  type FreightCarrier,
  type FreightOwnerType,
  type FreightRecord,
  type ShavingReception,
  type Supplier,
  WOOD_TYPE_LABELS,
  type WoodType,
} from '../types/domain';
import type {
  ReceptionBalance,
  ReceptionOverview,
} from '../services/calculations';
import { ReceptionRemitoModal } from './PrintableModals';
import { useToast } from './ToastNotification';

export interface SaveReceptionFreightPayload {
  timestamp: string;
  receptionId?: string;
  ownerType: FreightOwnerType;
  carrierId?: string;
  carrierName: string;
  vehiclePlate?: string;
  amount: number;
  remitoNumber?: string;
  notes?: string;
}

interface Props {
  state: AppState;
  currentUser: AppUser;
  overview: ReceptionOverview;
  onAddReception: (r: ShavingReception) => void;
  onSaveReceptionFreight: (payload: SaveReceptionFreightPayload) => void;
  onAddSupplier: (s: Supplier) => void;
  onAddFreightCarrier: (c: FreightCarrier) => void;
  onEditReception: (updated: ShavingReception, reason: string) => void;
  onDeleteReception: (id: string, reason: string) => void;
  onEditFreightRecord: (updated: FreightRecord, reason: string) => void;
  onDeleteFreightRecord: (id: string, reason: string) => void;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildTimestampFromDateInput(dateInput: string): string {
  const today = getLocalTodayIso();
  if (!dateInput || dateInput === today) {
    return new Date().toISOString();
  }
  return new Date(`${dateInput}T12:00:00`).toISOString();
}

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

export const ShavingReceptionPanel: React.FC<Props> = ({
  state,
  currentUser,
  overview,
  onAddReception,
  onSaveReceptionFreight,
  onAddSupplier,
  onAddFreightCarrier,
  onEditReception,
  onDeleteReception,
  onEditFreightRecord,
  onDeleteFreightRecord,
}) => {
  const { notify } = useToast();
  const showFinancials = currentUser.role === 'gerente';
  const [remitoModalReception, setRemitoModalReception] =
    useState<ShavingReception | null>(null);
  const [mediaPreviewReception, setMediaPreviewReception] =
    useState<ShavingReception | null>(null);

  // Estado de edición y borrado auditado (solo Gerente)
  const [editingReception, setEditingReception] =
    useState<ShavingReception | null>(null);
  const [editRecDate, setEditRecDate] = useState('');
  const [editRecSupplierId, setEditRecSupplierId] = useState('');
  const [editRecWood, setEditRecWood] = useState<WoodType>('pino');
  const [editRecLoads, setEditRecLoads] = useState('1');
  const [editRecKg, setEditRecKg] = useState('');
  const [editRecTons, setEditRecTons] = useState('');
  const [editRecPricePerTon, setEditRecPricePerTon] = useState('');
  const [editRecCost, setEditRecCost] = useState('');
  const [editRecRemito, setEditRecRemito] = useState('');
  const [editRecNotes, setEditRecNotes] = useState('');
  const [editRecReason, setEditRecReason] = useState('');

  const [editingFreight, setEditingFreight] = useState<FreightRecord | null>(
    null
  );
  const [editFrDate, setEditFrDate] = useState('');
  const [editFrOwner, setEditFrOwner] = useState<FreightOwnerType>('tercero');
  const [editFrCarrierName, setEditFrCarrierName] = useState('');
  const [editFrPlate, setEditFrPlate] = useState('');
  const [editFrAmount, setEditFrAmount] = useState('');
  const [editFrRemito, setEditFrRemito] = useState('');
  const [editFrReason, setEditFrReason] = useState('');

  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'reception' | 'freight';
    id: string;
    label: string;
  } | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const defaultLoadKg = Math.round(18 * (state.config.bulkDensityKgPerM3 || 140));

  // --- 1° POSICIÓN: RECEPCIÓN POR CARGA ---
  const [cargaDate, setCargaDate] = useState(getLocalTodayIso);
  const [cargaSupplierId, setCargaSupplierId] = useState(
    state.suppliers[0]?.id || '__new__'
  );
  const [cargaNewSupplierName, setCargaNewSupplierName] = useState('');
  const [cargaCount, setCargaCount] = useState('1');
  const [cargaEstimatedKg, setCargaEstimatedKg] = useState(String(defaultLoadKg));
  const [cargaWood, setCargaWood] = useState<WoodType>('pino');
  const [cargaAmount, setCargaAmount] = useState('');
  const [cargaRemito, setCargaRemito] = useState('');
  const [cargaNotes, setCargaNotes] = useState('');
  const [cargaPhoto, setCargaPhoto] = useState<string | undefined>();
  const [cargaAudio, setCargaAudio] = useState<string | undefined>();
  const [recordingCarga, setRecordingCarga] = useState(false);

  // --- 2° POSICIÓN: RECEPCIÓN POR TONELADA ---
  const [tonDate, setTonDate] = useState(getLocalTodayIso);
  const [tonSupplierId, setTonSupplierId] = useState(
    state.suppliers[0]?.id || '__new__'
  );
  const [tonNewSupplierName, setTonNewSupplierName] = useState('');
  const [tonsInput, setTonsInput] = useState('');
  const [pricePerTon, setPricePerTon] = useState('');
  const [tonWood, setTonWood] = useState<WoodType>('pino');
  const [tonRemito, setTonRemito] = useState('');
  const [tonNotes, setTonNotes] = useState('');
  const [tonPhoto, setTonPhoto] = useState<string | undefined>();
  const [tonAudio, setTonAudio] = useState<string | undefined>();
  const [recordingTon, setRecordingTon] = useState(false);

  // --- 3° POSICIÓN: FLETE ---
  const defaultReceptionForFreight = useMemo(() => {
    const withoutFreight = state.receptions.find((r) => !(r.freightCost > 0));
    return withoutFreight?.id || state.receptions[0]?.id || '';
  }, [state.receptions]);

  const [freightDate, setFreightDate] = useState(getLocalTodayIso);
  const [freightReceptionId, setFreightReceptionId] = useState<string>(
    defaultReceptionForFreight
  );
  const [freightCarrierId, setFreightCarrierId] = useState<string>(
    state.freightCarriers[0]?.id || '__new__'
  );
  const [freightNewCarrierName, setFreightNewCarrierName] = useState('');
  const [freightOwnerType, setFreightOwnerType] = useState<FreightOwnerType>(
    state.freightCarriers[0]?.ownerType || 'tercero'
  );
  const [freightPlate, setFreightPlate] = useState<string>(
    state.freightCarriers[0]?.defaultPlate || ''
  );
  const [freightAmount, setFreightAmount] = useState('');
  const [freightRemito, setFreightRemito] = useState('');
  const [freightNotes, setFreightNotes] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    notify(msg, type);
  };

  const supplierName = (id: string) =>
    state.suppliers.find((s) => s.id === id)?.name || 'Proveedor local';

  const openEditReception = (r: ShavingReception) => {
    const kg = r.weighedKg && r.weighedKg > 0 ? r.weighedKg : r.estimatedKg;
    const tons = kg / 1000;
    const unitPerTon =
      r.pricePerTon ?? (tons > 0 ? Math.round(r.costTotal / tons) : 0);
    setEditingReception(r);
    setEditRecDate(new Date(r.timestamp).toISOString().slice(0, 10));
    setEditRecSupplierId(r.supplierId);
    setEditRecWood(r.woodType);
    setEditRecLoads(String(r.loadsCount || 1));
    setEditRecKg(String(kg));
    setEditRecTons(tons.toFixed(2));
    setEditRecPricePerTon(String(unitPerTon));
    setEditRecCost(String(r.costTotal));
    setEditRecRemito(r.remitoNumber || '');
    setEditRecNotes(r.notes || '');
    setEditRecReason('');
  };

  const handleSaveEditReception = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReception) return;
    if (!editRecReason.trim()) {
      notify('Ingresá el motivo de la modificación para el log cifrado.', 'error');
      return;
    }
    const isTon = editingReception.paymentMode === 'por_tonelada';
    const kg = isTon
      ? Math.max(50, Math.round((parseFloat(editRecTons) || 0) * 1000))
      : Math.max(50, Math.round(Number(editRecKg) || 0));
    const perTon = Math.max(0, Number(editRecPricePerTon) || 0);
    const cost = isTon
      ? Math.round((kg / 1000) * perTon)
      : Math.max(0, Math.round(Number(editRecCost) || 0));
    const density = state.config.bulkDensityKgPerM3 || 140;

    const updated: ShavingReception = {
      ...editingReception,
      timestamp: buildTimestampFromDateInput(editRecDate),
      supplierId: editRecSupplierId || editingReception.supplierId,
      woodType: editRecWood,
      loadsCount: isTon ? undefined : Math.max(1, Number(editRecLoads) || 1),
      estimatedKg: kg,
      weighedKg: isTon ? kg : undefined,
      volumeM3: Number((kg / density).toFixed(1)),
      pricePerTon: isTon ? perTon : undefined,
      costTotal: cost,
      remitoNumber: editRecRemito.trim() || undefined,
      notes: editRecNotes.trim(),
    };
    onEditReception(updated, editRecReason.trim());
    setEditingReception(null);
    notify('Guardado: ingreso actualizado y sellado en log cifrado.', 'success');
  };

  const openEditFreight = (fr: FreightRecord) => {
    setEditingFreight(fr);
    setEditFrDate(new Date(fr.timestamp).toISOString().slice(0, 10));
    setEditFrOwner(fr.ownerType);
    setEditFrCarrierName(fr.carrierName);
    setEditFrPlate(fr.vehiclePlate || '');
    setEditFrAmount(String(fr.amount || 0));
    setEditFrRemito(fr.remitoNumber || '');
    setEditFrReason('');
  };

  const handleSaveEditFreight = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFreight) return;
    if (!editFrReason.trim()) {
      notify('Ingresá el motivo de la modificación para el log cifrado.', 'error');
      return;
    }
    const updated: FreightRecord = {
      ...editingFreight,
      timestamp: buildTimestampFromDateInput(editFrDate),
      ownerType: editFrOwner,
      carrierName: editFrCarrierName.trim() || FREIGHT_OWNER_LABELS[editFrOwner],
      vehiclePlate: editFrPlate.trim() || undefined,
      amount: Math.max(0, Math.round(Number(editFrAmount) || 0)),
      remitoNumber: editFrRemito.trim() || undefined,
    };
    onEditFreightRecord(updated, editFrReason.trim());
    setEditingFreight(null);
    notify('Guardado: flete actualizado y sellado en log cifrado.', 'success');
  };

  const handleConfirmDelete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDelete) return;
    if (!deleteReason.trim()) {
      notify('Ingresá el motivo de la eliminación para el log cifrado.', 'error');
      return;
    }
    if (pendingDelete.kind === 'reception') {
      onDeleteReception(pendingDelete.id, deleteReason.trim());
      notify('Eliminado: ingreso borrado y registrado en log cifrado.', 'success');
    } else {
      onDeleteFreightRecord(pendingDelete.id, deleteReason.trim());
      notify('Eliminado: flete borrado y registrado en log cifrado.', 'success');
    }
    setPendingDelete(null);
    setDeleteReason('');
  };

  const handleCargaCountChange = (val: string) => {
    setCargaCount(val);
    const n = parseFloat(val);
    if (!Number.isNaN(n) && n > 0) {
      setCargaEstimatedKg(String(Math.round(n * defaultLoadKg)));
    }
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'carga' | 'tonelada'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      if (target === 'carga') setCargaPhoto(dataUrl);
      else setTonPhoto(dataUrl);
      showToast('Foto de remito adjuntada.', 'success');
    } catch {
      showToast('Error: no se pudo procesar la foto seleccionada.', 'error');
    }
  };

  const toggleAudio = async (target: 'carga' | 'tonelada') => {
    const isRec = target === 'carga' ? recordingCarga : recordingTon;
    if (isRec) {
      mediaRecorderRef.current?.stop();
      if (target === 'carga') setRecordingCarga(false);
      else setRecordingTon(false);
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
          const url = String(reader.result);
          if (target === 'carga') setCargaAudio(url);
          else setTonAudio(url);
          showToast('Audio del remito guardado.');
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      if (target === 'carga') setRecordingCarga(true);
      else setRecordingTon(true);
    } catch {
      showToast('Error: micrófono no disponible en este dispositivo.', 'error');
    }
  };

  const resolveOrCreateSupplier = (
    selectedId: string,
    typedName: string,
    wood: WoodType
  ): string | null => {
    if (state.suppliers.length > 0 && selectedId && selectedId !== '__new__') {
      return selectedId;
    }
    const clean = typedName.trim();
    if (!clean) {
      showToast('Error: ingresá el nombre del proveedor / aserradero.', 'error');
      return null;
    }
    const existing = state.suppliers.find(
      (s) => s.name.toLowerCase() === clean.toLowerCase()
    );
    if (existing) return existing.id;
    const newSup: Supplier = {
      id: 'sup-' + Date.now(),
      name: clean,
      locality: state.config.location || 'Misiones',
      woodTypes: [wood],
      active: true,
    };
    onAddSupplier(newSup);
    return newSup.id;
  };

  // Guardar 1°: Recepción Por Carga
  const handleSubmitCarga = (e: React.FormEvent) => {
    e.preventDefault();
    const finalSupplierId = resolveOrCreateSupplier(
      cargaSupplierId,
      cargaNewSupplierName,
      cargaWood
    );
    if (!finalSupplierId) return;

    const rawKgVal = Number(cargaEstimatedKg);
    if (!rawKgVal || rawKgVal <= 0) {
      showToast('Error: ingresá una cantidad válida de kg para la carga.', 'error');
      return;
    }
    const loads = Math.max(1, Number(cargaCount) || 1);
    const kg = Math.round(rawKgVal);
    const density = state.config.bulkDensityKgPerM3 || 140;
    const cost = showFinancials ? Math.max(0, Math.round(Number(cargaAmount) || 0)) : 0;
    const newId = 'rec-' + Date.now();

    const rec: ShavingReception = {
      id: newId,
      timestamp: buildTimestampFromDateInput(cargaDate),
      supplierId: finalSupplierId,
      operatorName: currentUser.name,
      woodType: cargaWood,
      loadsCount: loads,
      volumeM3: Number((kg / density).toFixed(1)),
      estimatedKg: kg,
      humidity: 'seca',
      hasBark: false,
      hasExcessDust: false,
      pileZone: 'seca_prensa',
      remitoNumber: cargaRemito.trim() || undefined,
      remitoPhotoDataUrl: cargaPhoto,
      remitoAudioDataUrl: cargaAudio,
      paymentMode: 'por_carga',
      costTotal: cost,
      sawmillPaymentStatus: 'pendiente',
      freightCost: 0,
      notes: cargaNotes.trim(),
      auditStatus: currentUser.role === 'gerente' ? 'aprobado' : 'pendiente',
    };

    onAddReception(rec);
    setCargaSupplierId(finalSupplierId);
    if (tonSupplierId === '__new__') setTonSupplierId(finalSupplierId);
    setCargaNewSupplierName('');
    setFreightReceptionId(newId);
    setFreightDate(cargaDate);
    if (cargaRemito.trim()) setFreightRemito(cargaRemito.trim());
    setCargaAmount('');
    setCargaRemito('');
    setCargaNotes('');
    setCargaPhoto(undefined);
    setCargaAudio(undefined);
    showToast(
      `Guardado: ingreso POR CARGA registrado (+${kg.toLocaleString('es-AR')} kg). Si tiene flete, cargalo en el paso 3.`,
      'success'
    );
  };

  // Guardar 2°: Recepción Por Tonelada
  const handleSubmitTonelada = (e: React.FormEvent) => {
    e.preventDefault();
    const finalSupplierId = resolveOrCreateSupplier(
      tonSupplierId,
      tonNewSupplierName,
      tonWood
    );
    if (!finalSupplierId) return;

    const parsedTons = parseFloat(tonsInput);
    if (!parsedTons || parsedTons <= 0) {
      showToast('Error: ingresá una cantidad válida de toneladas.', 'error');
      return;
    }
    const tons = parsedTons;
    const kg = Math.round(tons * 1000);
    const density = state.config.bulkDensityKgPerM3 || 140;
    const perTon = showFinancials ? Math.max(0, Number(pricePerTon) || 0) : 0;
    const cost = Math.round(tons * perTon);
    const newId = 'rec-' + Date.now();

    const rec: ShavingReception = {
      id: newId,
      timestamp: buildTimestampFromDateInput(tonDate),
      supplierId: finalSupplierId,
      operatorName: currentUser.name,
      woodType: tonWood,
      volumeM3: Number((kg / density).toFixed(1)),
      estimatedKg: kg,
      weighedKg: kg,
      humidity: 'seca',
      hasBark: false,
      hasExcessDust: false,
      pileZone: 'seca_prensa',
      remitoNumber: tonRemito.trim() || undefined,
      remitoPhotoDataUrl: tonPhoto,
      remitoAudioDataUrl: tonAudio,
      paymentMode: 'por_tonelada',
      pricePerTon: perTon > 0 ? perTon : undefined,
      costTotal: cost,
      sawmillPaymentStatus: 'pendiente',
      freightCost: 0,
      notes: tonNotes.trim(),
      auditStatus: currentUser.role === 'gerente' ? 'aprobado' : 'pendiente',
    };

    onAddReception(rec);
    setTonSupplierId(finalSupplierId);
    if (cargaSupplierId === '__new__') setCargaSupplierId(finalSupplierId);
    setTonNewSupplierName('');
    setFreightReceptionId(newId);
    setFreightDate(tonDate);
    if (tonRemito.trim()) setFreightRemito(tonRemito.trim());
    setTonsInput('');
    setPricePerTon('');
    setTonRemito('');
    setTonNotes('');
    setTonPhoto(undefined);
    setTonAudio(undefined);
    showToast(
      `Guardado: ingreso POR TONELADA registrado (+${tons.toFixed(2)} tn / ${kg.toLocaleString('es-AR')} kg). Si tiene flete, cargalo en el paso 3.`,
      'success'
    );
  };

  // Guardar 3°: Flete
  const handleSubmitFreight = (e: React.FormEvent) => {
    e.preventDefault();
    let finalCarrierId: string | undefined;
    let finalCarrierName = FREIGHT_OWNER_LABELS[freightOwnerType];

    if (
      state.freightCarriers.length > 0 &&
      freightCarrierId &&
      freightCarrierId !== '__new__'
    ) {
      const selectedCarrier = state.freightCarriers.find(
        (c) => c.id === freightCarrierId
      );
      finalCarrierId = selectedCarrier?.id;
      finalCarrierName =
        selectedCarrier?.name || FREIGHT_OWNER_LABELS[freightOwnerType];
    } else if (freightNewCarrierName.trim()) {
      const cleanName = freightNewCarrierName.trim();
      const existing = state.freightCarriers.find(
        (c) => c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existing) {
        finalCarrierId = existing.id;
        finalCarrierName = existing.name;
      } else {
        const newCar: FreightCarrier = {
          id: 'car-' + Date.now(),
          name: cleanName,
          ownerType: freightOwnerType,
          defaultPlate: freightPlate.trim() || undefined,
          active: true,
        };
        onAddFreightCarrier(newCar);
        finalCarrierId = newCar.id;
        finalCarrierName = newCar.name;
        setFreightCarrierId(newCar.id);
      }
      setFreightNewCarrierName('');
    }

    if (showFinancials && (freightAmount.trim() === '' || Number(freightAmount) < 0)) {
      showToast('Error: ingresá un importe válido para el flete.', 'error');
      return;
    }
    const amount = showFinancials
      ? Math.max(0, Math.round(Number(freightAmount) || 0))
      : 0;

    onSaveReceptionFreight({
      timestamp: buildTimestampFromDateInput(freightDate),
      receptionId: freightReceptionId || undefined,
      ownerType: freightOwnerType,
      carrierId: finalCarrierId,
      carrierName: finalCarrierName,
      vehiclePlate: freightPlate.trim() || undefined,
      amount,
      remitoNumber: freightRemito.trim() || undefined,
      notes: freightNotes.trim() || undefined,
    });

    setFreightAmount('');
    setFreightNotes('');
    showToast(
      `Guardado: flete registrado correctamente${amount > 0 ? ` ($${amount.toLocaleString('es-AR')})` : ''}.`,
      'success'
    );
  };

  const stockRemainingPct =
    overview.totals.receivedKg > 0
      ? Math.min(
          100,
          (overview.totals.remainingKg / overview.totals.receivedKg) * 100
        )
      : 0;

  const tonPreviewKg = Math.round((parseFloat(tonsInput) || 0) * 1000);
  const tonPreviewTotal = Math.round(
    (parseFloat(tonsInput) || 0) * (Number(pricePerTon) || 0)
  );

  const renderBalanceCell = (b: ReceptionBalance, unit: 'kg' | 'tn') => {
    const badgeClass =
      b.consumptionStatus === 'disponible'
        ? 'aprobado'
        : b.consumptionStatus === 'en_consumo'
        ? 'pendiente'
        : 'observado';
    const statusText =
      b.consumptionStatus === 'disponible'
        ? 'Intacto'
        : b.consumptionStatus === 'en_consumo'
        ? 'Bajando'
        : 'Consumido';

    return (
      <div style={{ minWidth: 145 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <strong>
            {unit === 'tn'
              ? `${b.remainingTons.toFixed(2)} tn`
              : `${Math.round(b.remainingKg).toLocaleString('es-AR')} kg`}
          </strong>
          <span className={`badge ${badgeClass}`}>{statusText}</span>
        </div>
        <div className="progress-track" style={{ margin: '5px 0 3px', height: 7 }}>
          <div
            className="progress-fill"
            style={{
              width: `${Math.max(0, Math.min(100, b.remainingPct))}%`,
              background:
                b.consumptionStatus === 'consumido'
                  ? 'var(--border)'
                  : b.consumptionStatus === 'en_consumo'
                  ? 'var(--accent)'
                  : 'var(--primary-light)',
            }}
          />
        </div>
        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          Usado en paq.: -{Math.round(b.consumedKg).toLocaleString('es-AR')} kg
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Recepción de Viruta (Carga · Tonelada · Flete)</h2>
          <p>
            Registro separado en 3 pasos simples, listados visibles por fecha y descuento automático a medida que se generan paquetes.
          </p>
        </div>
      </div>

      {/* TOTALIZADORES GENERALES Y ACTUALIZACIÓN POR PAQUETES GENERADOS */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            Total Viruta Ingresada <Warehouse size={16} />
          </div>
          <div className="kpi-value">
            {Math.round(overview.totals.receivedKg).toLocaleString('es-AR')} kg
          </div>
          <div className="kpi-sub">
            {overview.totals.receivedTons.toFixed(2)} tn ({overview.byCarga.count} por
            carga · {overview.byTonelada.count} por tn)
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#fffcf5' }}>
          <div className="kpi-label">
            Bajada por Paquetes <PackageMinus size={16} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--accent)' }}>
            -{Math.round(overview.totals.consumedKg).toLocaleString('es-AR')} kg
          </div>
          <div className="kpi-sub">
            Usados al generar{' '}
            <strong>{overview.totals.packagesProduced} paquetes</strong> (-
            {overview.totals.consumedTons.toFixed(2)} tn)
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#ecfdf3' }}>
          <div className="kpi-label">
            Disponible Actual <ArrowDownRight size={16} />
          </div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {Math.round(overview.totals.remainingKg).toLocaleString('es-AR')} kg
          </div>
          <div className="progress-track" style={{ margin: '6px 0' }}>
            <div
              className="progress-fill"
              style={{ width: `${stockRemainingPct}%` }}
            />
          </div>
          <div className="kpi-sub">
            <strong>{overview.totals.remainingTons.toFixed(2)} tn</strong> disponibles
            (alcanza para ~{overview.totals.estimatedPackagesRemaining} paquetes)
          </div>
        </div>

        {showFinancials ? (
          <div className="kpi-card">
            <div className="kpi-label">
              Totalizador Compra + Flete <Truck size={16} />
            </div>
            <div className="kpi-value">
              ${overview.totals.totalDeliveredCost.toLocaleString('es-AR')}
            </div>
            <div className="kpi-sub">
              Cargas: ${overview.byCarga.sawmillCost.toLocaleString('es-AR')} · Tn: $
              {overview.byTonelada.sawmillCost.toLocaleString('es-AR')} · Fletes: $
              {overview.totals.totalFreightCost.toLocaleString('es-AR')}
            </div>
          </div>
        ) : (
          <div className="kpi-card">
            <div className="kpi-label">
              Fletes Registrados <Truck size={16} />
            </div>
            <div className="kpi-value">{overview.freights.count} viajes</div>
            <div className="kpi-sub">
              Por carga: {overview.byCarga.loadsTotal} · Por tonelada:{' '}
              {overview.byTonelada.count}
            </div>
          </div>
        )}
      </div>

      {/* LAS 3 FORMAS SEPARADAS: 1) POR CARGA | 2) POR TONELADA | 3) FLETE */}
      <div className="grid-3">
        {/* 1° POSICIÓN: POR CARGA */}
        <div
          className="card"
          style={{
            marginBottom: 0,
            borderTop: '4px solid var(--primary)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <h3 className="card-title" style={{ marginBottom: 0 }}>
              <span
                className="step-num"
                style={{ background: 'var(--primary)', color: '#fff' }}
              >
                1
              </span>
              Recibir Por Carga
            </h3>
            <span className="badge aprobado">
              {overview.byCarga.loadsTotal} carga(s)
            </span>
          </div>

          <form onSubmit={handleSubmitCarga}>
            <div className="form-stack">
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha de ingreso</label>
                  <input
                    type="date"
                    value={cargaDate}
                    onChange={(e) => setCargaDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>N° Remito (opc.)</label>
                  <input
                    type="text"
                    value={cargaRemito}
                    onChange={(e) => setCargaRemito(e.target.value)}
                    placeholder="Ej: R-00415"
                  />
                </div>
              </div>

              <div className="field">
                <label>Proveedor / Aserradero</label>
                {state.suppliers.length > 0 && cargaSupplierId !== '__new__' ? (
                  <select
                    value={cargaSupplierId}
                    onChange={(e) => setCargaSupplierId(e.target.value)}
                  >
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.locality})
                      </option>
                    ))}
                    <option value="__new__">+ Escribir nuevo proveedor...</option>
                  </select>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      value={cargaNewSupplierName}
                      onChange={(e) => setCargaNewSupplierName(e.target.value)}
                      placeholder="Nombre del proveedor / aserradero..."
                      required
                    />
                    {state.suppliers.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setCargaSupplierId(state.suppliers[0].id)}
                      >
                        Lista
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="subgrid-carga">
                <div className="field">
                  <label>Cargas</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={cargaCount}
                    onChange={(e) => handleCargaCountChange(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Kg aprox. al stock</label>
                  <input
                    type="number"
                    min="50"
                    value={cargaEstimatedKg}
                    onChange={(e) => setCargaEstimatedKg(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label>Tipo de madera</label>
                <select
                  value={cargaWood}
                  onChange={(e) => setCargaWood(e.target.value as WoodType)}
                >
                  {Object.entries(WOOD_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {showFinancials && (
                <div className="field">
                  <label>Importe de la Carga ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={cargaAmount}
                    onChange={(e) => setCargaAmount(e.target.value)}
                    placeholder="Ej: 280000"
                  />
                </div>
              )}

              <div className="field">
                <label>Observación breve (opc.)</label>
                <input
                  type="text"
                  value={cargaNotes}
                  onChange={(e) => setCargaNotes(e.target.value)}
                  placeholder="Ej: Viruta limpia, galpón norte..."
                />
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <label
                  className="btn btn-outline btn-sm"
                  style={{ cursor: 'pointer', flex: 1 }}
                >
                  <Camera size={14} /> {cargaPhoto ? 'Foto OK' : 'Foto Remito'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handlePhotoUpload(e, 'carga')}
                    style={{ display: 'none' }}
                  />
                </label>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    recordingCarga ? 'btn-danger' : 'btn-outline'
                  }`}
                  style={{ flex: 1 }}
                  onClick={() => toggleAudio('carga')}
                >
                  {recordingCarga ? <Square size={14} /> : <Mic size={14} />}
                  {recordingCarga
                    ? 'Detener'
                    : cargaAudio
                    ? 'Audio OK'
                    : 'Audio'}
                </button>
              </div>

              <button type="submit" className="btn btn-primary">
                <Layers size={16} /> Guardar Ingreso por Carga
              </button>
            </div>
          </form>
        </div>

        {/* 2° POSICIÓN: POR TONELADA */}
        <div
          className="card"
          style={{
            marginBottom: 0,
            borderTop: '4px solid var(--primary-light)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <h3 className="card-title" style={{ marginBottom: 0 }}>
              <span
                className="step-num"
                style={{ background: 'var(--primary-light)', color: '#fff' }}
              >
                2
              </span>
              Recibir Por Tonelada
            </h3>
            <span className="badge aprobado">
              {overview.byTonelada.receivedTons.toFixed(2)} tn
            </span>
          </div>

          <form onSubmit={handleSubmitTonelada}>
            <div className="form-stack">
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha de ingreso</label>
                  <input
                    type="date"
                    value={tonDate}
                    onChange={(e) => setTonDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>N° Remito / Ticket</label>
                  <input
                    type="text"
                    value={tonRemito}
                    onChange={(e) => setTonRemito(e.target.value)}
                    placeholder="Ej: R-00890"
                  />
                </div>
              </div>

              <div className="field">
                <label>Proveedor / Aserradero</label>
                {state.suppliers.length > 0 && tonSupplierId !== '__new__' ? (
                  <select
                    value={tonSupplierId}
                    onChange={(e) => setTonSupplierId(e.target.value)}
                  >
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.locality})
                      </option>
                    ))}
                    <option value="__new__">+ Escribir nuevo proveedor...</option>
                  </select>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      value={tonNewSupplierName}
                      onChange={(e) => setTonNewSupplierName(e.target.value)}
                      placeholder="Nombre del proveedor / aserradero..."
                      required
                    />
                    {state.suppliers.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setTonSupplierId(state.suppliers[0].id)}
                      >
                        Lista
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className={showFinancials ? 'subgrid-2' : ''}>
                <div className="field">
                  <label>Toneladas (tn)</label>
                  <input
                    type="number"
                    min="0.05"
                    step="0.01"
                    value={tonsInput}
                    onChange={(e) => setTonsInput(e.target.value)}
                    placeholder="Ej: 2.50"
                    required
                  />
                </div>
                {showFinancials && (
                  <div className="field">
                    <label>Precio x Tonelada ($/tn)</label>
                    <input
                      type="number"
                      min="0"
                      value={pricePerTon}
                      onChange={(e) => setPricePerTon(e.target.value)}
                      placeholder="Ej: 85000"
                    />
                  </div>
                )}
              </div>

              <div
                style={{
                  fontSize: '0.8rem',
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: '#f8faf8',
                  border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                Suma al stock: <strong>{tonPreviewKg.toLocaleString('es-AR')} kg</strong>
                {showFinancials && (
                  <>
                    {' '}
                    · Total viruta:{' '}
                    <strong>${tonPreviewTotal.toLocaleString('es-AR')}</strong>
                  </>
                )}
              </div>

              <div className="field">
                <label>Tipo de madera</label>
                <select
                  value={tonWood}
                  onChange={(e) => setTonWood(e.target.value as WoodType)}
                >
                  {Object.entries(WOOD_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Observación breve (opc.)</label>
                <input
                  type="text"
                  value={tonNotes}
                  onChange={(e) => setTonNotes(e.target.value)}
                  placeholder="Ej: Pesado en báscula ruta 14..."
                />
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <label
                  className="btn btn-outline btn-sm"
                  style={{ cursor: 'pointer', flex: 1 }}
                >
                  <Camera size={14} /> {tonPhoto ? 'Foto OK' : 'Foto Ticket'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handlePhotoUpload(e, 'tonelada')}
                    style={{ display: 'none' }}
                  />
                </label>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    recordingTon ? 'btn-danger' : 'btn-outline'
                  }`}
                  style={{ flex: 1 }}
                  onClick={() => toggleAudio('tonelada')}
                >
                  {recordingTon ? <Square size={14} /> : <Mic size={14} />}
                  {recordingTon ? 'Detener' : tonAudio ? 'Audio OK' : 'Audio'}
                </button>
              </div>

              <button type="submit" className="btn btn-primary">
                <Scale size={16} /> Guardar Ingreso por Tonelada
              </button>
            </div>
          </form>
        </div>

        {/* 3° POSICIÓN: FLETE */}
        <div
          className="card"
          style={{
            marginBottom: 0,
            borderTop: '4px solid var(--accent)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
            }}
          >
            <h3 className="card-title" style={{ marginBottom: 0 }}>
              <span
                className="step-num"
                style={{ background: 'var(--accent)', color: '#fff' }}
              >
                3
              </span>
              Flete de Recepción
            </h3>
            <span className="badge pendiente">
              {overview.freights.count} flete(s)
            </span>
          </div>

          <form onSubmit={handleSubmitFreight}>
            <div className="form-stack">
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha del flete</label>
                  <input
                    type="date"
                    value={freightDate}
                    onChange={(e) => setFreightDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Patente (opc.)</label>
                  <input
                    type="text"
                    value={freightPlate}
                    onChange={(e) => setFreightPlate(e.target.value)}
                    placeholder="Ej: AD 412 KM"
                  />
                </div>
              </div>

              <div className="field">
                <label>Ingreso asociado (Carga o Tonelada)</label>
                <select
                  value={freightReceptionId}
                  onChange={(e) => {
                    const recId = e.target.value;
                    setFreightReceptionId(recId);
                    const found = state.receptions.find((r) => r.id === recId);
                    if (found?.remitoNumber) {
                      setFreightRemito(found.remitoNumber);
                    }
                  }}
                >
                  <option value="">Flete independiente (sin asociar)</option>
                  {overview.balances.map((b) => {
                    const r = b.reception;
                    const dStr = new Date(r.timestamp).toLocaleDateString(
                      'es-AR'
                    );
                    const modeStr =
                      r.paymentMode === 'por_tonelada'
                        ? `${b.initialTons.toFixed(2)} tn`
                        : 'Carga';
                    const fTag =
                      r.freightCost > 0
                        ? showFinancials
                          ? `Flete $${r.freightCost.toLocaleString('es-AR')}`
                          : 'Con flete'
                        : 'Sin flete';
                    return (
                      <option key={r.id} value={r.id}>
                        {dStr} · {supplierName(r.supplierId)} ({modeStr} — {fTag})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="field">
                <label>Fletero / Transporte</label>
                {state.freightCarriers.length > 0 &&
                freightCarrierId !== '__new__' ? (
                  <select
                    value={freightCarrierId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFreightCarrierId(val);
                      const c = state.freightCarriers.find((x) => x.id === val);
                      if (c) {
                        setFreightOwnerType(c.ownerType);
                        setFreightPlate(c.defaultPlate || '');
                      }
                    }}
                  >
                    {state.freightCarriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="__new__">+ Escribir nuevo fletero...</option>
                  </select>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      value={freightNewCarrierName}
                      onChange={(e) => setFreightNewCarrierName(e.target.value)}
                      placeholder="Nombre del fletero / transporte..."
                    />
                    {state.freightCarriers.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() =>
                          setFreightCarrierId(state.freightCarriers[0].id)
                        }
                      >
                        Lista
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="field">
                <label>Modalidad del transporte</label>
                <select
                  value={freightOwnerType}
                  onChange={(e) =>
                    setFreightOwnerType(e.target.value as FreightOwnerType)
                  }
                >
                  {Object.entries(FREIGHT_OWNER_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {showFinancials && (
                <div className="field">
                  <label>Importe del Flete ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={freightAmount}
                    onChange={(e) => setFreightAmount(e.target.value)}
                    placeholder="Ej: 45000"
                    required
                  />
                </div>
              )}

              <div className="subgrid-2">
                <div className="field">
                  <label>Remito (opc.)</label>
                  <input
                    type="text"
                    value={freightRemito}
                    onChange={(e) => setFreightRemito(e.target.value)}
                    placeholder="R-00415"
                  />
                </div>
                <div className="field">
                  <label>Nota flete (opc.)</label>
                  <input
                    type="text"
                    value={freightNotes}
                    onChange={(e) => setFreightNotes(e.target.value)}
                    placeholder="Chofer / detalle"
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-accent">
                <Truck size={16} /> Guardar Flete
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* LISTADO 1: INGRESOS POR CARGA */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 10,
          }}
        >
          <h3 className="card-title" style={{ marginBottom: 0 }}>
            <Layers size={18} /> 1. Listado de Ingresos Por Carga (
            {overview.byCarga.count})
          </h3>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Ingresado:{' '}
            <strong>
              {Math.round(overview.byCarga.receivedKg).toLocaleString('es-AR')} kg
            </strong>{' '}
            · Consumido:{' '}
            <strong>
              -{Math.round(overview.byCarga.consumedKg).toLocaleString('es-AR')}{' '}
              kg
            </strong>{' '}
            · Disponible hoy:{' '}
            <strong style={{ color: 'var(--success)' }}>
              {Math.round(overview.byCarga.remainingKg).toLocaleString('es-AR')}{' '}
              kg
            </strong>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor / Remito</th>
                <th>Detalle Carga</th>
                <th>Kg Ingresados</th>
                <th>Saldo Actual (Baja c/ paquetes)</th>
                {showFinancials && <th>Valor Carga</th>}
                {showFinancials && <th>Flete Asoc.</th>}
                {showFinancials && <th>Total Viaje</th>}
                <th>Comp.</th>
              </tr>
            </thead>
            <tbody>
              {overview.byCarga.entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={showFinancials ? 9 : 6}
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Aún no hay ingresos registrados bajo modalidad Por Carga.
                  </td>
                </tr>
              ) : (
                overview.byCarga.entries.map((b) => {
                  const r = b.reception;
                  const totalRow = r.costTotal + (r.freightCost || 0);
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>
                          {new Date(r.timestamp).toLocaleDateString('es-AR')}
                        </strong>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {new Date(r.timestamp).toLocaleTimeString('es-AR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>
                      <td>
                        <strong>{supplierName(r.supplierId)}</strong>
                        <div
                          style={{
                            fontSize: '0.76rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {r.remitoNumber ? `Remito ${r.remitoNumber}` : 'Sin N° remito'}
                        </div>
                      </td>
                      <td>
                        {r.loadsCount || 1} carga(s) ·{' '}
                        {WOOD_TYPE_LABELS[r.woodType]}
                      </td>
                      <td>
                        <strong>
                          {Math.round(b.initialKg).toLocaleString('es-AR')} kg
                        </strong>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          ({b.initialTons.toFixed(2)} tn)
                        </div>
                      </td>
                      <td>{renderBalanceCell(b, 'kg')}</td>
                      {showFinancials && (
                        <td>${r.costTotal.toLocaleString('es-AR')}</td>
                      )}
                      {showFinancials && (
                        <td>
                          {r.freightCost > 0 ? (
                            <span>${r.freightCost.toLocaleString('es-AR')}</span>
                          ) : (
                            <span
                              style={{
                                fontSize: '0.78rem',
                                color: 'var(--warning)',
                              }}
                            >
                              Pend. cargar
                            </span>
                          )}
                        </td>
                      )}
                      {showFinancials && (
                        <td>
                          <strong>${totalRow.toLocaleString('es-AR')}</strong>
                        </td>
                      )}
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setRemitoModalReception(r)}
                            title="Ver comprobante"
                          >
                            <FileText size={14} />
                          </button>
                          {(r.remitoPhotoDataUrl || r.remitoAudioDataUrl) && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => setMediaPreviewReception(r)}
                              title="Ver foto/audio"
                            >
                              <Camera size={14} />
                            </button>
                          )}
                          {showFinancials && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                onClick={() => openEditReception(r)}
                                title="Editar ingreso"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                style={{ color: 'var(--danger)' }}
                                onClick={() => {
                                  setPendingDelete({
                                    kind: 'reception',
                                    id: r.id,
                                    label: `Ingreso Por Carga (${supplierName(r.supplierId)} · ${Math.round(b.initialKg)} kg)`,
                                  });
                                  setDeleteReason('');
                                }}
                                title="Eliminar ingreso"
                              >
                                <Trash2 size={14} />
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
            {overview.byCarga.entries.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f8faf8', fontWeight: 700 }}>
                  <td colSpan={3}>
                    TOTALES POR CARGA ({overview.byCarga.loadsTotal} cargas)
                  </td>
                  <td>
                    {Math.round(overview.byCarga.receivedKg).toLocaleString(
                      'es-AR'
                    )}{' '}
                    kg
                  </td>
                  <td style={{ color: 'var(--success)' }}>
                    {Math.round(overview.byCarga.remainingKg).toLocaleString(
                      'es-AR'
                    )}{' '}
                    kg disp.
                  </td>
                  {showFinancials && (
                    <td>
                      ${overview.byCarga.sawmillCost.toLocaleString('es-AR')}
                    </td>
                  )}
                  {showFinancials && (
                    <td>
                      $
                      {overview.byCarga.linkedFreightCost.toLocaleString(
                        'es-AR'
                      )}
                    </td>
                  )}
                  {showFinancials && (
                    <td>
                      $
                      {(
                        overview.byCarga.sawmillCost +
                        overview.byCarga.linkedFreightCost
                      ).toLocaleString('es-AR')}
                    </td>
                  )}
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* LISTADO 2: INGRESOS POR TONELADA */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 10,
          }}
        >
          <h3 className="card-title" style={{ marginBottom: 0 }}>
            <Scale size={18} /> 2. Listado de Ingresos Por Tonelada (
            {overview.byTonelada.count})
          </h3>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Ingresado:{' '}
            <strong>{overview.byTonelada.receivedTons.toFixed(2)} tn</strong> (
            {Math.round(overview.byTonelada.receivedKg).toLocaleString('es-AR')}{' '}
            kg) · Consumido:{' '}
            <strong>
              -{(overview.byTonelada.consumedKg / 1000).toFixed(2)} tn
            </strong>{' '}
            · Disponible hoy:{' '}
            <strong style={{ color: 'var(--success)' }}>
              {overview.byTonelada.remainingTons.toFixed(2)} tn (
              {Math.round(overview.byTonelada.remainingKg).toLocaleString(
                'es-AR'
              )}{' '}
              kg)
            </strong>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor / Remito</th>
                <th>Madera</th>
                <th>Toneladas Ingresadas</th>
                <th>Saldo Actual (Baja c/ paquetes)</th>
                {showFinancials && <th>$/tn</th>}
                {showFinancials && <th>Valor Viruta</th>}
                {showFinancials && <th>Flete Asoc.</th>}
                {showFinancials && <th>Total Viaje</th>}
                <th>Comp.</th>
              </tr>
            </thead>
            <tbody>
              {overview.byTonelada.entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={showFinancials ? 10 : 6}
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Aún no hay ingresos registrados bajo modalidad Por Tonelada.
                  </td>
                </tr>
              ) : (
                overview.byTonelada.entries.map((b) => {
                  const r = b.reception;
                  const unitPrice =
                    r.pricePerTon ??
                    (b.initialTons > 0
                      ? Math.round(r.costTotal / b.initialTons)
                      : 0);
                  const totalRow = r.costTotal + (r.freightCost || 0);
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>
                          {new Date(r.timestamp).toLocaleDateString('es-AR')}
                        </strong>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {new Date(r.timestamp).toLocaleTimeString('es-AR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>
                      <td>
                        <strong>{supplierName(r.supplierId)}</strong>
                        <div
                          style={{
                            fontSize: '0.76rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {r.remitoNumber
                            ? `Remito ${r.remitoNumber}`
                            : 'Sin N° remito'}
                        </div>
                      </td>
                      <td>{WOOD_TYPE_LABELS[r.woodType]}</td>
                      <td>
                        <strong>{b.initialTons.toFixed(2)} tn</strong>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          ({Math.round(b.initialKg).toLocaleString('es-AR')} kg)
                        </div>
                      </td>
                      <td>{renderBalanceCell(b, 'tn')}</td>
                      {showFinancials && (
                        <td>${unitPrice.toLocaleString('es-AR')}/tn</td>
                      )}
                      {showFinancials && (
                        <td>${r.costTotal.toLocaleString('es-AR')}</td>
                      )}
                      {showFinancials && (
                        <td>
                          {r.freightCost > 0 ? (
                            <span>${r.freightCost.toLocaleString('es-AR')}</span>
                          ) : (
                            <span
                              style={{
                                fontSize: '0.78rem',
                                color: 'var(--warning)',
                              }}
                            >
                              Pend. cargar
                            </span>
                          )}
                        </td>
                      )}
                      {showFinancials && (
                        <td>
                          <strong>${totalRow.toLocaleString('es-AR')}</strong>
                        </td>
                      )}
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setRemitoModalReception(r)}
                            title="Ver comprobante"
                          >
                            <FileText size={14} />
                          </button>
                          {(r.remitoPhotoDataUrl || r.remitoAudioDataUrl) && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => setMediaPreviewReception(r)}
                              title="Ver foto/audio"
                            >
                              <Camera size={14} />
                            </button>
                          )}
                          {showFinancials && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                onClick={() => openEditReception(r)}
                                title="Editar ingreso"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                style={{ color: 'var(--danger)' }}
                                onClick={() => {
                                  setPendingDelete({
                                    kind: 'reception',
                                    id: r.id,
                                    label: `Ingreso Por Tonelada (${supplierName(r.supplierId)} · ${b.initialTons.toFixed(2)} tn)`,
                                  });
                                  setDeleteReason('');
                                }}
                                title="Eliminar ingreso"
                              >
                                <Trash2 size={14} />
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
            {overview.byTonelada.entries.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f8faf8', fontWeight: 700 }}>
                  <td colSpan={3}>
                    TOTALES POR TONELADA ({overview.byTonelada.count} ingresos)
                  </td>
                  <td>{overview.byTonelada.receivedTons.toFixed(2)} tn</td>
                  <td style={{ color: 'var(--success)' }}>
                    {overview.byTonelada.remainingTons.toFixed(2)} tn disp.
                  </td>
                  {showFinancials && <td />}
                  {showFinancials && (
                    <td>
                      $
                      {overview.byTonelada.sawmillCost.toLocaleString('es-AR')}
                    </td>
                  )}
                  {showFinancials && (
                    <td>
                      $
                      {overview.byTonelada.linkedFreightCost.toLocaleString(
                        'es-AR'
                      )}
                    </td>
                  )}
                  {showFinancials && (
                    <td>
                      $
                      {(
                        overview.byTonelada.sawmillCost +
                        overview.byTonelada.linkedFreightCost
                      ).toLocaleString('es-AR')}
                    </td>
                  )}
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* LISTADO 3: FLETES DE RECEPCIÓN (TERCERA POSICIÓN) */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 10,
          }}
        >
          <h3 className="card-title" style={{ marginBottom: 0 }}>
            <Truck size={18} /> 3. Listado de Fletes de Recepción (
            {overview.freights.count})
          </h3>
          {showFinancials && (
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Total Fletes:{' '}
              <strong>
                ${overview.freights.totalAmount.toLocaleString('es-AR')}
              </strong>{' '}
              · Pendiente de pago:{' '}
              <strong style={{ color: 'var(--warning)' }}>
                ${overview.freights.pendingAmount.toLocaleString('es-AR')}
              </strong>
            </div>
          )}
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Fletero / Origen</th>
                <th>Ingreso Vinculado</th>
                <th>Patente / Remito</th>
                {showFinancials && <th>Importe Flete</th>}
                <th>Estado</th>
                {showFinancials && <th>Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {overview.freights.records.length === 0 ? (
                <tr>
                  <td
                    colSpan={showFinancials ? 7 : 5}
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Aún no hay fletes de recepción registrados.
                  </td>
                </tr>
              ) : (
                overview.freights.records.map((fr) => {
                  const linkedRec = fr.receptionId
                    ? state.receptions.find((r) => r.id === fr.receptionId)
                    : undefined;
                  return (
                    <tr key={fr.id}>
                      <td>
                        <strong>
                          {new Date(fr.timestamp).toLocaleDateString('es-AR')}
                        </strong>
                      </td>
                      <td>
                        <strong>{fr.carrierName}</strong>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {FREIGHT_OWNER_LABELS[fr.ownerType]}
                        </div>
                      </td>
                      <td>
                        {linkedRec ? (
                          <div>
                            <strong>{supplierName(linkedRec.supplierId)}</strong>
                            <div
                              style={{
                                fontSize: '0.75rem',
                                color: 'var(--text-muted)',
                              }}
                            >
                              {linkedRec.paymentMode === 'por_tonelada'
                                ? `Por tonelada (${((linkedRec.weighedKg || linkedRec.estimatedKg) / 1000).toFixed(2)} tn)`
                                : `Por carga (${linkedRec.estimatedKg} kg)`}
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>
                            Flete independiente
                          </span>
                        )}
                      </td>
                      <td>
                        {fr.vehiclePlate || '-'}
                        {fr.remitoNumber && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            Remito: {fr.remitoNumber}
                          </div>
                        )}
                      </td>
                      {showFinancials && (
                        <td>
                          <strong>
                            ${(fr.amount || 0).toLocaleString('es-AR')}
                          </strong>
                        </td>
                      )}
                      <td>
                        <span
                          className={`badge ${
                            fr.paymentStatus === 'pagado'
                              ? 'aprobado'
                              : 'pendiente'
                          }`}
                        >
                          {fr.paymentStatus === 'pagado' ? 'Pagado' : 'Pendiente'}
                        </span>
                      </td>
                      {showFinancials && (
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => openEditFreight(fr)}
                              title="Editar flete"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              style={{ color: 'var(--danger)' }}
                              onClick={() => {
                                setPendingDelete({
                                  kind: 'freight',
                                  id: fr.id,
                                  label: `Flete ${fr.carrierName} ($${(fr.amount || 0).toLocaleString('es-AR')})`,
                                });
                                setDeleteReason('');
                              }}
                              title="Eliminar flete"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
            {overview.freights.records.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f8faf8', fontWeight: 700 }}>
                  <td colSpan={4}>
                    TOTALES FLETES ({overview.freights.count} viajes)
                  </td>
                  {showFinancials && (
                    <td>
                      ${overview.freights.totalAmount.toLocaleString('es-AR')}
                    </td>
                  )}
                  <td>{overview.freights.pendingCount} pend.</td>
                  {showFinancials && <td />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {remitoModalReception && (
        <ReceptionRemitoModal
          config={state.config}
          reception={remitoModalReception}
          supplierName={supplierName(remitoModalReception.supplierId)}
          showPrices={showFinancials}
          onClose={() => setRemitoModalReception(null)}
        />
      )}

      {mediaPreviewReception && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 500 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <strong>
                Adjunto Remito — {supplierName(mediaPreviewReception.supplierId)}
              </strong>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setMediaPreviewReception(null)}
              >
                Cerrar
              </button>
            </div>
            {mediaPreviewReception.remitoPhotoDataUrl && (
              <img
                src={mediaPreviewReception.remitoPhotoDataUrl}
                alt="Foto remito"
                style={{ width: '100%', borderRadius: 8, marginBottom: 10 }}
              />
            )}
            {mediaPreviewReception.remitoAudioDataUrl && (
              <audio
                controls
                src={mediaPreviewReception.remitoAudioDataUrl}
                style={{ width: '100%' }}
              />
            )}
          </div>
        </div>
      )}

      {editingReception && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 500 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              Editar Ingreso (
              {editingReception.paymentMode === 'por_tonelada'
                ? 'Por Tonelada'
                : 'Por Carga'}
              )
            </h3>
            <form onSubmit={handleSaveEditReception} className="form-stack">
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    value={editRecDate}
                    onChange={(e) => setEditRecDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>N° Remito</label>
                  <input
                    type="text"
                    value={editRecRemito}
                    onChange={(e) => setEditRecRemito(e.target.value)}
                  />
                </div>
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Proveedor</label>
                  <select
                    value={editRecSupplierId}
                    onChange={(e) => setEditRecSupplierId(e.target.value)}
                  >
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Madera</label>
                  <select
                    value={editRecWood}
                    onChange={(e) => setEditRecWood(e.target.value as WoodType)}
                  >
                    {Object.entries(WOOD_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {editingReception.paymentMode === 'por_tonelada' ? (
                <div className="subgrid-2">
                  <div className="field">
                    <label>Toneladas (tn)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.05"
                      value={editRecTons}
                      onChange={(e) => setEditRecTons(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Precio $/tn</label>
                    <input
                      type="number"
                      min="0"
                      value={editRecPricePerTon}
                      onChange={(e) => setEditRecPricePerTon(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div className="subgrid-2">
                  <div className="field">
                    <label>Cargas / Kg aprox.</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="number"
                        min="1"
                        style={{ width: 64 }}
                        value={editRecLoads}
                        onChange={(e) => setEditRecLoads(e.target.value)}
                      />
                      <input
                        type="number"
                        min="50"
                        value={editRecKg}
                        onChange={(e) => setEditRecKg(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Importe Carga ($)</label>
                    <input
                      type="number"
                      min="0"
                      value={editRecCost}
                      onChange={(e) => setEditRecCost(e.target.value)}
                    />
                  </div>
                </div>
              )}
              <div className="field">
                <label>Notas</label>
                <input
                  type="text"
                  value={editRecNotes}
                  onChange={(e) => setEditRecNotes(e.target.value)}
                />
              </div>
              <div className="field">
                <label style={{ color: 'var(--primary)' }}>
                  Motivo de la edición (queda en log cifrado)*
                </label>
                <input
                  type="text"
                  value={editRecReason}
                  onChange={(e) => setEditRecReason(e.target.value)}
                  placeholder="Ej: Error de tipeo en kg o remito..."
                  required
                />
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  justifyContent: 'flex-end',
                  marginTop: 6,
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setEditingReception(null)}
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

      {editingFreight && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 460 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              Editar Flete de Recepción
            </h3>
            <form onSubmit={handleSaveEditFreight} className="form-stack">
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    value={editFrDate}
                    onChange={(e) => setEditFrDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Patente</label>
                  <input
                    type="text"
                    value={editFrPlate}
                    onChange={(e) => setEditFrPlate(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>Fletero / Transporte</label>
                <input
                  type="text"
                  value={editFrCarrierName}
                  onChange={(e) => setEditFrCarrierName(e.target.value)}
                  required
                />
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Modalidad</label>
                  <select
                    value={editFrOwner}
                    onChange={(e) =>
                      setEditFrOwner(e.target.value as FreightOwnerType)
                    }
                  >
                    {Object.entries(FREIGHT_OWNER_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Importe ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={editFrAmount}
                    onChange={(e) => setEditFrAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label>N° Remito</label>
                <input
                  type="text"
                  value={editFrRemito}
                  onChange={(e) => setEditFrRemito(e.target.value)}
                />
              </div>
              <div className="field">
                <label style={{ color: 'var(--primary)' }}>
                  Motivo de la edición (queda en log cifrado)*
                </label>
                <input
                  type="text"
                  value={editFrReason}
                  onChange={(e) => setEditFrReason(e.target.value)}
                  placeholder="Ej: Ajuste de tarifa de flete..."
                  required
                />
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  justifyContent: 'flex-end',
                  marginTop: 6,
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setEditingFreight(null)}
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

      {pendingDelete && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 440 }}>
            <h3 style={{ marginTop: 0, color: 'var(--danger)' }}>
              Confirmar Eliminación
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Vas a eliminar: <strong>{pendingDelete.label}</strong>. Esta
              acción quedará sellada en el registro de auditoría cifrado.
            </p>
            <form onSubmit={handleConfirmDelete} className="form-stack">
              <div className="field">
                <label>Motivo de eliminación (obligatorio)*</label>
                <input
                  type="text"
                  autoFocus
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Ej: Registro duplicado o cargado por error..."
                  required
                />
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  justifyContent: 'flex-end',
                  marginTop: 6,
                }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setPendingDelete(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-danger btn-sm">
                  <Trash2 size={14} /> Eliminar y Registrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
