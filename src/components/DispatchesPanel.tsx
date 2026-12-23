import React, { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  DollarSign,
  FileText,
  Package,
  Pencil,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  type AppState,
  type AppUser,
  type AuditStatus,
  type DispatchRecord,
  TREASURY_METHOD_LABELS,
  type TreasuryMethod,
} from '../types/domain';
import {
  getConfiguredPackageWeightRange,
  getDispatchPaymentSummary,
  type StockSummary,
} from '../services/calculations';
import { RemitoModal } from './PrintableModals';
import { useToast } from './ToastNotification';

interface Props {
  state: AppState;
  currentUser: AppUser;
  stock: StockSummary;
  onAddDispatch: (d: DispatchRecord) => void;
  onVerifyDispatch: (dispatchId: string, supervisorName: string) => void;
  onUpdateDispatchFinance: (
    id: string,
    totalAmount: number,
    freightCost: number
  ) => void;
  onAuditRecord: (
    kind: 'reception' | 'batch' | 'dispatch',
    id: string,
    status: AuditStatus,
    note?: string
  ) => void;
  onEditDispatch: (updated: DispatchRecord, reason: string) => void;
  onDeleteDispatch: (id: string, reason: string) => void;
  onRegisterClientPayment: (payload: {
    dispatchId: string;
    amount: number;
    method: TreasuryMethod;
    accountId: string;
    date: string;
    referenceNumber?: string;
    notes?: string;
  }) => void;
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

export const DispatchesPanel: React.FC<Props> = ({
  state,
  currentUser,
  stock,
  onAddDispatch,
  onVerifyDispatch,
  onUpdateDispatchFinance,
  onAuditRecord,
  onEditDispatch,
  onDeleteDispatch,
  onRegisterClientPayment,
}) => {
  const { notify } = useToast();
  const isManager = currentUser.role === 'gerente';
  const { avgKg } = getConfiguredPackageWeightRange(state);

  const [editingDispatch, setEditingDispatch] = useState<DispatchRecord | null>(
    null
  );
  const [editDisDate, setEditDisDate] = useState('');
  const [editDisClient, setEditDisClient] = useState('');
  const [editDisPackages, setEditDisPackages] = useState('');
  const [editDisRemito, setEditDisRemito] = useState('');
  const [editDisAmount, setEditDisAmount] = useState('');
  const [editDisFreight, setEditDisFreight] = useState('');
  const [editDisReason, setEditDisReason] = useState('');

  const [deletingDispatch, setDeletingDispatch] =
    useState<DispatchRecord | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const [dispatchDate, setDispatchDate] = useState(getLocalTodayIso);
  const [clientName, setClientName] = useState('');
  const [clientType, setClientType] =
    useState<DispatchRecord['clientType']>('haras');
  const [selectedPalletIds, setSelectedPalletIds] = useState<string[]>([]);
  const [looseDispatched, setLooseDispatched] = useState('0');
  const [resaleDispatched, setResaleDispatched] = useState('0');
  const [orderedPackages, setOrderedPackages] = useState('');
  const [remitoOut, setRemitoOut] = useState('');
  const [transportCompany, setTransportCompany] = useState('');
  const [driverName, setDriverName] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [saleAmountInput, setSaleAmountInput] = useState('');
  const [freightOutInput, setFreightOutInput] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');

  const [remitoModalDispatch, setRemitoModalDispatch] =
    useState<DispatchRecord | null>(null);

  // Modal de cobro al cliente (solo Gerente)
  const [collectingDispatch, setCollectingDispatch] =
    useState<DispatchRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<TreasuryMethod>('transferencia');
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(getLocalTodayIso);
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const stowedPallets = state.pallets.filter((p) => p.status === 'estibado');
  const chosenPallets = stowedPallets.filter((p) =>
    selectedPalletIds.includes(p.id)
  );
  const selectedPalletPackages = chosenPallets.reduce(
    (s, p) => s + p.packagesCount,
    0
  );
  const looseNum = Math.max(0, Math.round(Number(looseDispatched) || 0));
  const resaleNum = Math.max(0, Math.round(Number(resaleDispatched) || 0));
  const previewTotalPackages = selectedPalletPackages + looseNum + resaleNum;
  const availableFinishedPackages =
    stock.packagesOnActivePallets +
    stock.loosePackagesStock +
    stock.resalePackagesStock;

  const totalSalesAmount = state.dispatches.reduce(
    (s, d) => s + (d.totalAmount || 0),
    0
  );
  const totalCollectedAmount = state.dispatches.reduce(
    (s, d) =>
      s + getDispatchPaymentSummary(d, state.clientPayments || []).paidAmount,
    0
  );
  const totalPendingCollectAmount = Math.max(
    0,
    totalSalesAmount - totalCollectedAmount
  );
  const totalOutgoingFreight = state.dispatches.reduce(
    (s, d) => s + (d.freightCost || 0),
    0
  );
  const unverifiedCount = state.dispatches.filter(
    (d) => !d.dispatchVerified
  ).length;

  const handleSubmitDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      notify('Error: ingresá el nombre del cliente / destino.', 'error');
      return;
    }
    if (previewTotalPackages <= 0) {
      notify(
        'Error: seleccioná al menos 1 pallet estibado, paquetes sueltos o packs de reventa.',
        'error'
      );
      return;
    }
    if (resaleNum > stock.resalePackagesStock) {
      notify(
        `Error: solo tenés ${stock.resalePackagesStock} packs de reventa en stock.`,
        'error'
      );
      return;
    }

    const computedSale =
      isManager && saleAmountInput.trim() !== ''
        ? Math.max(0, Math.round(Number(saleAmountInput) || 0))
        : previewTotalPackages * (state.config.defaultSalePricePerPkg || 0);
    const computedFreight =
      isManager && freightOutInput.trim() !== ''
        ? Math.max(0, Math.round(Number(freightOutInput) || 0))
        : 0;

    const autoVerified =
      currentUser.role === 'supervisor' || currentUser.role === 'gerente';

    const record: DispatchRecord = {
      id: 'dis-' + Date.now(),
      timestamp: buildTimestampFromDateInput(dispatchDate),
      clientName: clientName.trim(),
      clientType,
      palletIds: chosenPallets.map((p) => p.id),
      palletCodes: chosenPallets.map((p) => p.palletCode),
      loosePackagesCount: looseNum,
      resalePackagesCount: resaleNum > 0 ? resaleNum : undefined,
      resaleUnitCostSnapshot:
        resaleNum > 0 ? Math.round(stock.resaleAvgUnitCost) : undefined,
      orderedPackages:
        Number(orderedPackages) > 0
          ? Math.round(Number(orderedPackages))
          : previewTotalPackages,
      totalPackages: previewTotalPackages,
      totalKg: Math.round(previewTotalPackages * avgKg),
      totalAmount: computedSale,
      freightCost: computedFreight,
      remitoNumber: remitoOut.trim() || undefined,
      transportCompany: transportCompany.trim() || undefined,
      driverName: driverName.trim() || undefined,
      vehiclePlate: vehiclePlate.trim() || undefined,
      operatorName: currentUser.name,
      dispatchVerified: autoVerified,
      verifiedBySupervisor: autoVerified ? currentUser.name : undefined,
      verifiedAt: autoVerified ? new Date().toISOString() : undefined,
      notes: dispatchNotes.trim(),
      auditStatus: isManager ? 'aprobado' : 'pendiente',
    };

    onAddDispatch(record);
    setSelectedPalletIds([]);
    setClientName('');
    setLooseDispatched('0');
    setResaleDispatched('0');
    setOrderedPackages('');
    setRemitoOut('');
    setTransportCompany('');
    setDriverName('');
    setVehiclePlate('');
    setSaleAmountInput('');
    setFreightOutInput('');
    setDispatchNotes('');
    notify(
      `Guardado: envío a ${record.clientName} (${record.totalPackages} paquetes) registrado correctamente.`,
      'success'
    );
  };

  const openEditDispatch = (d: DispatchRecord) => {
    setEditingDispatch(d);
    setEditDisDate(new Date(d.timestamp).toISOString().slice(0, 10));
    setEditDisClient(d.clientName);
    setEditDisPackages(String(d.totalPackages));
    setEditDisRemito(d.remitoNumber || '');
    setEditDisAmount(String(d.totalAmount || 0));
    setEditDisFreight(String(d.freightCost || 0));
    setEditDisReason('');
  };

  const handleSaveEditDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDispatch) return;
    if (!editDisReason.trim()) {
      notify('Ingresá el motivo de la edición para el log cifrado.', 'error');
      return;
    }
    const pkgs = Math.max(1, Math.round(Number(editDisPackages) || 0));
    const updated: DispatchRecord = {
      ...editingDispatch,
      timestamp: buildTimestampFromDateInput(editDisDate),
      clientName: editDisClient.trim() || editingDispatch.clientName,
      totalPackages: pkgs,
      totalKg: Math.round(pkgs * avgKg),
      remitoNumber: editDisRemito.trim() || undefined,
      totalAmount: Math.max(0, Math.round(Number(editDisAmount) || 0)),
      freightCost: Math.max(0, Math.round(Number(editDisFreight) || 0)),
    };
    onEditDispatch(updated, editDisReason.trim());
    setEditingDispatch(null);
    notify('Guardado: envío actualizado y sellado en log cifrado.', 'success');
  };

  const handleConfirmDeleteDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingDispatch) return;
    if (!deleteReason.trim()) {
      notify('Ingresá el motivo de la eliminación para el log cifrado.', 'error');
      return;
    }
    onDeleteDispatch(deletingDispatch.id, deleteReason.trim());
    setDeletingDispatch(null);
    setDeleteReason('');
    notify('Eliminado: envío borrado y registrado en log cifrado.', 'success');
  };

  const openCollectModal = (d: DispatchRecord) => {
    const paySummary = getDispatchPaymentSummary(d, state.clientPayments || []);
    setCollectingDispatch(d);
    setPayAmount(String(paySummary.pendingAmount || d.totalAmount || 0));
    setPayMethod('transferencia');
    const defaultBank =
      state.treasuryAccounts.find((a) => a.active && a.type === 'banco')?.id ||
      state.treasuryAccounts.find((a) => a.active)?.id ||
      '';
    setPayAccountId(defaultBank);
    setPayDate(getLocalTodayIso());
    setPayRef('');
    setPayNotes('');
  };

  const handleConfirmClientPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingDispatch || !isManager) return;
    const amt = Number(payAmount) || 0;
    if (amt <= 0) {
      notify('Error: el importe del cobro debe ser mayor a $0.', 'error');
      return;
    }
    if (!payAccountId) {
      notify('Error: seleccioná el Banco o Caja donde ingresa el cobro.', 'error');
      return;
    }
    onRegisterClientPayment({
      dispatchId: collectingDispatch.id,
      amount: amt,
      method: payMethod,
      accountId: payAccountId,
      date: payDate,
      referenceNumber: payRef.trim() || undefined,
      notes: payNotes.trim() || undefined,
    });
    setCollectingDispatch(null);
    notify(
      `Guardado: cobro de $${amt.toLocaleString('es-AR')} acreditado en Tesorería.`,
      'success'
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Envíos y Despachos de Paquetes</h2>
          <p>
            Registro único de salidas de cargas de paquetes, cantidades enviadas por fecha y remitos.
          </p>
        </div>
      </div>

      {/* TOTALIZADORES DE ENVÍOS */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            Paquetes en Stock Hoy <Package size={16} />
          </div>
          <div className="kpi-value">{availableFinishedPackages} paq.</div>
          <div className="kpi-sub">
            {stock.packagesOnActivePallets} en pallets + {stock.loosePackagesStock}{' '}
            sueltos + {stock.resalePackagesStock} reventa
          </div>
        </div>

        <div className="kpi-card" style={{ background: '#eff8ff' }}>
          <div className="kpi-label">
            Total Paquetes Enviados <Send size={16} />
          </div>
          <div className="kpi-value">{stock.packagesDispatched} paq.</div>
          <div className="kpi-sub">
            ~{Math.round(stock.dispatchedKg).toLocaleString('es-AR')} kg en{' '}
            {state.dispatches.length} envío(s)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Pallets Despachados <Truck size={16} />
          </div>
          <div className="kpi-value">{stock.palletsDispatchedCount} pal.</div>
          <div className="kpi-sub">
            {stowedPallets.length} pallet(s) estibados listos hoy
          </div>
        </div>

        {isManager ? (
          <div className="kpi-card" style={{ background: '#ecfdf3' }}>
            <div className="kpi-label">
              Ventas / Cobros Clientes <DollarSign size={16} />
            </div>
            <div className="kpi-value">
              ${totalSalesAmount.toLocaleString('es-AR')}
            </div>
            <div className="kpi-sub">
              Cobrado: ${totalCollectedAmount.toLocaleString('es-AR')} · Por cobrar:{' '}
              <strong>
                ${totalPendingCollectAmount.toLocaleString('es-AR')}
              </strong>
              {' · '}Fletes: ${totalOutgoingFreight.toLocaleString('es-AR')}
            </div>
          </div>
        ) : (
          <div className="kpi-card">
            <div className="kpi-label">
              Control de Salidas <ShieldCheck size={16} />
            </div>
            <div className="kpi-value">{state.dispatches.length} envíos</div>
            <div className="kpi-sub">
              {unverifiedCount === 0
                ? 'Todos verificados'
                : `${unverifiedCount} pendiente(s) de chequeo`}
            </div>
          </div>
        )}
      </div>

      {/* FORMULARIO DE NUEVO ENVÍO */}
      <div className="card">
        <h3 className="card-title">
          <Truck size={19} /> Registrar Nuevo Envío de Carga de Paquetes
        </h3>
        <form onSubmit={handleSubmitDispatch} className="form-stack">
          <div className="form-grid">
            <div className="field">
              <label>Fecha del envío</label>
              <input
                type="date"
                value={dispatchDate}
                onChange={(e) => setDispatchDate(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Cliente / Destino</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nombre del cliente o establecimiento..."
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
                <option value="particular">Particular / Otro</option>
              </select>
            </div>
            <div className="field">
              <label>N° Remito de salida (opc.)</label>
              <input
                type="text"
                value={remitoOut}
                onChange={(e) => setRemitoOut(e.target.value)}
                placeholder="Ej: 00415"
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>
                Paquetes sueltos propios (disp.: {stock.loosePackagesStock})
              </label>
              <input
                type="number"
                min="0"
                value={looseDispatched}
                onChange={(e) => setLooseDispatched(e.target.value)}
              />
            </div>
            <div className="field">
              <label>
                Packs terminados reventa (disp.: {stock.resalePackagesStock})
              </label>
              <input
                type="number"
                min="0"
                max={stock.resalePackagesStock}
                value={resaleDispatched}
                onChange={(e) => setResaleDispatched(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Cantidad solicitada en pedido (opc.)</label>
              <input
                type="number"
                min="0"
                value={orderedPackages}
                onChange={(e) => setOrderedPackages(e.target.value)}
                placeholder={String(previewTotalPackages || 30)}
              />
            </div>
            {isManager && (
              <>
                <div className="field">
                  <label>Importe total de venta ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={saleAmountInput}
                    onChange={(e) => setSaleAmountInput(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="field">
                  <label>Flete de salida ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={freightOutInput}
                    onChange={(e) => setFreightOutInput(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </>
            )}
          </div>

          <div>
            <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Seleccionar Pallets Estibados para enviar ({stowedPallets.length}{' '}
              disponibles):
            </label>
            {stowedPallets.length === 0 ? (
              <div
                style={{
                  fontSize: '0.84rem',
                  color: 'var(--text-muted)',
                  marginTop: 4,
                }}
              >
                No hay pallets cerrados en estado estibado (podés enviar paquetes
                sueltos o cerrar un pallet en Stock y Pallets).
              </div>
            ) : (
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
                        {p.palletCode} ({p.packagesCount} paq.)
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="form-grid">
            <div className="field">
              <label>Transporte / Fletero (opc.)</label>
              <input
                type="text"
                value={transportCompany}
                onChange={(e) => setTransportCompany(e.target.value)}
                placeholder="Empresa o transporte"
              />
            </div>
            <div className="field">
              <label>Chofer (opc.)</label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Nombre del chofer"
              />
            </div>
            <div className="field">
              <label>Patente (opc.)</label>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder="Ej: AD 412 KM"
              />
            </div>
            <div className="field">
              <label>Observación (opc.)</label>
              <input
                type="text"
                value={dispatchNotes}
                onChange={(e) => setDispatchNotes(e.target.value)}
                placeholder="Nota adicional..."
              />
            </div>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: '#eff8ff',
              border: '1px solid #b2ddff',
              fontSize: '0.86rem',
            }}
          >
            Total a despachar en este envío:{' '}
            <strong>{previewTotalPackages} paquetes</strong> (
            {chosenPallets.length} pallet(s) = {selectedPalletPackages} paq. +{' '}
            {looseNum} sueltos propios
            {resaleNum > 0 ? ` + ${resaleNum} reventa` : ''} · ~
            {Math.round(previewTotalPackages * avgKg)} kg)
          </div>

          <div>
            <button type="submit" className="btn btn-primary btn-block-mobile">
              <Send size={16} /> Guardar Envío de Paquetes
            </button>
          </div>
        </form>
      </div>

      {/* LISTADO VISIBLE DE TODOS LOS ENVÍOS CON FECHA Y CANTIDADES */}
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
            <Package size={18} /> Listado de Envíos Realizados (
            {state.dispatches.length})
          </h3>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Total enviado: <strong>{stock.packagesDispatched} paquetes</strong> (~
            {Math.round(stock.dispatchedKg).toLocaleString('es-AR')} kg)
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cliente / Remito</th>
                <th>Cantidad Enviada</th>
                <th>Pallets / Formato Carga</th>
                <th>Transporte</th>
                {isManager && <th>Cobro (Caja/Banco)</th>}
                {isManager && <th>Venta ($)</th>}
                {isManager && <th>Flete Salida ($)</th>}
                <th>Estado / Remito</th>
              </tr>
            </thead>
            <tbody>
              {state.dispatches.length === 0 ? (
                <tr>
                  <td
                    colSpan={isManager ? 9 : 6}
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Aún no hay envíos de paquetes registrados.
                  </td>
                </tr>
              ) : (
                state.dispatches.map((d) => {
                  const diff =
                    d.totalPackages - (d.orderedPackages || d.totalPackages);
                  const paySummary = getDispatchPaymentSummary(
                    d,
                    state.clientPayments || []
                  );
                  return (
                    <tr key={d.id}>
                      <td>
                        <strong>
                          {new Date(d.timestamp).toLocaleDateString('es-AR')}
                        </strong>
                      </td>
                      <td>
                        <strong>{d.clientName}</strong>
                        {d.remitoNumber && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            Remito N° {d.remitoNumber}
                          </div>
                        )}
                      </td>
                      <td>
                        <strong>{d.totalPackages} paq.</strong> (~{d.totalKg} kg)
                        {diff !== 0 && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--warning)',
                            }}
                          >
                            Pedido: {d.orderedPackages} ({diff > 0 ? '+' : ''}
                            {diff})
                          </div>
                        )}
                      </td>
                      <td>
                        {d.palletCodes.length > 0
                          ? d.palletCodes.join(', ')
                          : d.loosePackagesCount > 0
                          ? 'Paquetes sueltos'
                          : 'Packs reventa'}
                        {d.palletCodes.length > 0 &&
                          d.loosePackagesCount > 0 &&
                          ` + ${d.loosePackagesCount} sueltos`}
                        {(d.resalePackagesCount || 0) > 0 && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--accent)',
                              fontWeight: 600,
                            }}
                          >
                            +{d.resalePackagesCount} packs reventa
                          </div>
                        )}
                      </td>
                      <td>
                        {d.transportCompany || d.vehiclePlate || d.driverName ? (
                          <div style={{ fontSize: '0.8rem' }}>
                            {d.transportCompany || 'Transporte'}
                            {d.vehiclePlate ? ` · ${d.vehiclePlate}` : ''}
                            {d.driverName ? ` (${d.driverName})` : ''}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>-</span>
                        )}
                      </td>
                      {isManager && (
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                            <span
                              className={`badge ${
                                paySummary.status === 'cobrado'
                                  ? 'aprobado'
                                  : paySummary.status === 'parcial'
                                  ? 'info'
                                  : 'pendiente'
                              }`}
                            >
                              {paySummary.status === 'cobrado'
                                ? 'Cobrado'
                                : paySummary.status === 'parcial'
                                ? `Parcial $${paySummary.paidAmount.toLocaleString('es-AR')}`
                                : 'Pendiente'}
                            </span>
                            {(d.totalAmount || 0) > 0 && paySummary.pendingAmount > 0 && (
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={() => openCollectModal(d)}
                              >
                                <CreditCard size={13} /> Cobrar ($
                                {paySummary.pendingAmount.toLocaleString('es-AR')})
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                      {isManager && (
                        <td>
                          <input
                            type="number"
                            min="0"
                            value={d.totalAmount}
                            onChange={(e) =>
                              onUpdateDispatchFinance(
                                d.id,
                                Number(e.target.value) || 0,
                                d.freightCost || 0
                              )
                            }
                            onBlur={() =>
                              notify(
                                'Guardado: importe de venta actualizado.',
                                'success'
                              )
                            }
                            style={{
                              width: 105,
                              padding: '5px 7px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                            }}
                          />
                        </td>
                      )}
                      {isManager && (
                        <td>
                          <input
                            type="number"
                            min="0"
                            value={d.freightCost || 0}
                            onChange={(e) =>
                              onUpdateDispatchFinance(
                                d.id,
                                d.totalAmount,
                                Number(e.target.value) || 0
                              )
                            }
                            onBlur={() =>
                              notify(
                                'Guardado: flete de salida actualizado.',
                                'success'
                              )
                            }
                            style={{
                              width: 95,
                              padding: '5px 7px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                            }}
                          />
                        </td>
                      )}
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            gap: 6,
                            alignItems: 'center',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            className={`badge ${
                              isManager
                                ? d.auditStatus
                                : d.dispatchVerified
                                ? 'aprobado'
                                : 'pendiente'
                            }`}
                          >
                            {isManager
                              ? d.auditStatus
                              : d.dispatchVerified
                              ? 'Verificado'
                              : 'Pendiente'}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => setRemitoModalDispatch(d)}
                          >
                            <FileText size={14} /> Remito
                          </button>
                          {!isManager && !d.dispatchVerified && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => {
                                onVerifyDispatch(d.id, currentUser.name);
                                notify(
                                  `Guardado: envío a ${d.clientName} verificado.`,
                                  'success'
                                );
                              }}
                            >
                              <CheckCircle2 size={14} /> Verificar
                            </button>
                          )}
                          {isManager && d.auditStatus !== 'aprobado' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => {
                                onAuditRecord('dispatch', d.id, 'aprobado');
                                notify('Guardado: envío aprobado.', 'success');
                              }}
                            >
                              Aprobar
                            </button>
                          )}
                          {isManager && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                onClick={() => openEditDispatch(d)}
                                title="Editar envío"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline"
                                style={{ color: 'var(--danger)' }}
                                onClick={() => {
                                  setDeletingDispatch(d);
                                  setDeleteReason('');
                                }}
                                title="Eliminar envío"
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
            {state.dispatches.length > 0 && (
              <tfoot>
                <tr style={{ background: '#f8faf8', fontWeight: 700 }}>
                  <td colSpan={2}>
                    TOTALES ({state.dispatches.length} envíos)
                  </td>
                  <td>
                    {stock.packagesDispatched} paq. (~
                    {Math.round(stock.dispatchedKg).toLocaleString('es-AR')} kg)
                  </td>
                  <td colSpan={2}>
                    {stock.palletsDispatchedCount} pallet(s) enviados
                  </td>
                  {isManager && (
                    <td>
                      Cobrado: ${totalCollectedAmount.toLocaleString('es-AR')}
                    </td>
                  )}
                  {isManager && (
                    <td>${totalSalesAmount.toLocaleString('es-AR')}</td>
                  )}
                  {isManager && (
                    <td>${totalOutgoingFreight.toLocaleString('es-AR')}</td>
                  )}
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {collectingDispatch && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 460 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              <CreditCard size={18} /> Registrar Cobro de Cliente
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Cliente: <strong>{collectingDispatch.clientName}</strong> · Total venta:{' '}
              <strong>
                ${(collectingDispatch.totalAmount || 0).toLocaleString('es-AR')}
              </strong>
            </p>
            <form onSubmit={handleConfirmClientPayment} className="form-stack">
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha del cobro</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Importe cobrado (ARS $)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Medio de pago</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as TreasuryMethod)}
                  >
                    {(Object.keys(TREASURY_METHOD_LABELS) as TreasuryMethod[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {TREASURY_METHOD_LABELS[k]}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div className="field">
                  <label>Acreditar en (Banco / Caja)</label>
                  <select
                    value={payAccountId}
                    onChange={(e) => setPayAccountId(e.target.value)}
                    required
                  >
                    {state.treasuryAccounts
                      .filter((a) => a.active)
                      .map((acc) => (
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
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Ej: TRF-99812 / Boleta depósito..."
                />
              </div>
              <div className="field">
                <label>Observación (opc.)</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Ej: Seña 50% o cancelación saldo..."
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

      {remitoModalDispatch && (
        <RemitoModal
          config={state.config}
          dispatch={remitoModalDispatch}
          onClose={() => setRemitoModalDispatch(null)}
        />
      )}

      {editingDispatch && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 460 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              Editar Envío / Despacho
            </h3>
            <form onSubmit={handleSaveEditDispatch} className="form-stack">
              <div className="subgrid-2">
                <div className="field">
                  <label>Fecha</label>
                  <input
                    type="date"
                    value={editDisDate}
                    onChange={(e) => setEditDisDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>N° Remito</label>
                  <input
                    type="text"
                    value={editDisRemito}
                    onChange={(e) => setEditDisRemito(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>Cliente / Destino</label>
                <input
                  type="text"
                  value={editDisClient}
                  onChange={(e) => setEditDisClient(e.target.value)}
                  required
                />
              </div>
              <div className="subgrid-2">
                <div className="field">
                  <label>Total Paquetes</label>
                  <input
                    type="number"
                    min="1"
                    value={editDisPackages}
                    onChange={(e) => setEditDisPackages(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Venta ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={editDisAmount}
                    onChange={(e) => setEditDisAmount(e.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label>Flete de Salida ($)</label>
                <input
                  type="number"
                  min="0"
                  value={editDisFreight}
                  onChange={(e) => setEditDisFreight(e.target.value)}
                />
              </div>
              <div className="field">
                <label style={{ color: 'var(--primary)' }}>
                  Motivo de la edición (queda en log cifrado)*
                </label>
                <input
                  type="text"
                  value={editDisReason}
                  onChange={(e) => setEditDisReason(e.target.value)}
                  placeholder="Ej: Corrección de cantidad o remito..."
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
                  onClick={() => setEditingDispatch(null)}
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

      {deletingDispatch && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 440 }}>
            <h3 style={{ marginTop: 0, color: 'var(--danger)' }}>
              Eliminar Envío / Despacho
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Vas a eliminar el envío a{' '}
              <strong>{deletingDispatch.clientName}</strong> (
              {deletingDispatch.totalPackages} paq.). Los pallets incluidos
              volverán a estado estibado y la acción quedará en el log cifrado.
            </p>
            <form onSubmit={handleConfirmDeleteDispatch} className="form-stack">
              <div className="field">
                <label>Motivo de eliminación (obligatorio)*</label>
                <input
                  type="text"
                  autoFocus
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Ej: Envío cargado por error..."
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
                  onClick={() => setDeletingDispatch(null)}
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
