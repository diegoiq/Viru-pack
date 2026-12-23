import React, { useState } from 'react';
import {
  Boxes,
  Layers,
  PackageCheck,
  PackagePlus,
  ShoppingBag,
  Trash2,
  Warehouse,
} from 'lucide-react';
import {
  type AppState,
  type AppUser,
  type BagStockMovement,
  type PalletRecord,
  type ResalePackPurchase,
  type Role,
  WOOD_TYPE_LABELS,
  type WoodType,
} from '../types/domain';
import {
  getConfiguredPackageWeightRange,
  type ReceptionOverview,
  type StockSummary,
} from '../services/calculations';
import { useToast } from './ToastNotification';

interface Props {
  state: AppState;
  currentUser: AppUser;
  stock: StockSummary;
  receptionOverview: ReceptionOverview;
  role: Role;
  onAddBagMovement: (m: BagStockMovement) => void;
  onAddPallet: (p: PalletRecord) => void;
  onUpdatePalletCount: (
    palletId: string,
    delta: number,
    closePallet?: boolean
  ) => void;
  onDeletePallet: (id: string, reason: string) => void;
  onAddResalePurchase: (
    purchase: ResalePackPurchase,
    payFromAccountId?: string
  ) => void;
  onPayResalePurchase: (purchaseId: string, accountId: string) => void;
}

export const StockAndPallets: React.FC<Props> = ({
  state,
  currentUser,
  stock,
  receptionOverview,
  role,
  onAddBagMovement,
  onAddPallet,
  onUpdatePalletCount,
  onDeletePallet,
  onAddResalePurchase,
  onPayResalePurchase,
}) => {
  const { notify } = useToast();
  const { minKg, maxKg } = getConfiguredPackageWeightRange(state);
  const [bagQty, setBagQty] = useState('500');
  const [bagCost, setBagCost] = useState('0');
  const [bagDetail, setBagDetail] = useState('Compra bolsas termocontraíbles');
  const [initialPkgs, setInitialPkgs] = useState('15');
  const [deletingPallet, setDeletingPallet] = useState<PalletRecord | null>(
    null
  );
  const [deletePalletReason, setDeletePalletReason] = useState('');

  // Compra de packs terminados (Reventa)
  const [resaleDate, setResaleDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [resaleSupplier, setResaleSupplier] = useState('');
  const [resaleDesc, setResaleDesc] = useState('Pack viruta terminado (reventa)');
  const [resaleWood, setResaleWood] = useState<WoodType>('pino');
  const [resaleWeight, setResaleWeight] = useState('14');
  const [resaleQty, setResaleQty] = useState('');
  const [resaleTotalCost, setResaleTotalCost] = useState('');
  const [resaleFreight, setResaleFreight] = useState('0');
  const [resaleRemito, setResaleRemito] = useState('');
  const [resalePayAccountId, setResalePayAccountId] = useState('');
  const [payingResale, setPayingResale] = useState<ResalePackPurchase | null>(
    null
  );
  const [payingResaleAccountId, setPayingResaleAccountId] = useState(
    () => state.treasuryAccounts[0]?.id || ''
  );

  const handleAddBags = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(bagQty, 10) || 0;
    if (qty === 0) {
      notify('Error: ingresá una cantidad de bolsas distinta de cero.', 'error');
      return;
    }
    onAddBagMovement({
      id: 'bag-' + Date.now(),
      timestamp: new Date().toISOString(),
      type: qty > 0 ? 'compra' : 'ajuste',
      quantity: qty,
      detail: bagDetail.trim() || 'Movimiento de bolsas',
      costTotal: Math.max(0, Number(bagCost) || 0),
      userName: 'Gerente',
    });
    setBagQty('500');
    notify(
      `Guardado: stock de bolsas actualizado (${qty > 0 ? '+' : ''}${qty} u.).`,
      'success'
    );
  };

  const handleCreatePallet = (e: React.FormEvent) => {
    e.preventDefault();
    const rawInitial = Number(initialPkgs);
    if (Number.isNaN(rawInitial) || rawInitial < 0) {
      notify('Error: ingresá una cantidad válida de paquetes.', 'error');
      return;
    }
    const nextNum = state.pallets.length + 1;
    const code = `PAL-2026-${String(nextNum).padStart(3, '0')}`;
    const count = Math.min(
      state.config.packagesPerPallet,
      Math.max(0, Math.round(rawInitial))
    );
    const pallet: PalletRecord = {
      id: 'pal-' + Date.now(),
      palletCode: code,
      createdAt: new Date().toISOString(),
      operatorName: currentUser.name,
      packageFormat: 'compacto_15kg',
      targetMarket: 'mixto',
      packagesCount: count,
      maxCapacity: state.config.packagesPerPallet,
      zone: 'Galpón',
      status: count >= state.config.packagesPerPallet ? 'estibado' : 'armando',
      notes: '',
    };
    onAddPallet(pallet);
    notify(
      `Guardado: pallet ${code} creado con ${count} paquetes.`,
      'success'
    );
  };

  const handleAddResale = (e: React.FormEvent) => {
    e.preventDefault();
    if (role !== 'gerente') return;
    const qty = Math.max(0, Math.round(Number(resaleQty) || 0));
    const total = Math.max(0, Number(resaleTotalCost) || 0);
    const freight = Math.max(0, Number(resaleFreight) || 0);
    const weight = Math.max(1, Number(resaleWeight) || 14);
    if (!resaleSupplier.trim()) {
      notify('Error: indicá el proveedor de los packs terminados.', 'error');
      return;
    }
    if (qty <= 0) {
      notify('Error: ingresá una cantidad válida de packs (> 0).', 'error');
      return;
    }
    const unitCost = qty > 0 ? Math.round((total / qty) * 100) / 100 : 0;
    const isPaidNow = Boolean(resalePayAccountId);
    const todayIso = new Date().toISOString().slice(0, 10);
    const ts =
      resaleDate === todayIso
        ? new Date().toISOString()
        : new Date(`${resaleDate}T12:00:00`).toISOString();

    const purchase: ResalePackPurchase = {
      id: 'res-' + Date.now(),
      timestamp: ts,
      date: resaleDate,
      supplierName: resaleSupplier.trim(),
      woodType: resaleWood,
      packDescription: resaleDesc.trim() || 'Pack viruta terminado (reventa)',
      avgWeightKg: weight,
      quantityPacks: qty,
      unitCost,
      totalCost: total,
      freightCost: freight,
      remitoNumber: resaleRemito.trim() || undefined,
      paymentStatus: isPaidNow ? 'pagado' : 'pendiente',
      paidAt: isPaidNow ? new Date().toISOString() : undefined,
      treasuryAccountId: isPaidNow ? resalePayAccountId : undefined,
      auditStatus: 'aprobado',
      createdBy: currentUser.name,
    };

    onAddResalePurchase(purchase, resalePayAccountId || undefined);
    setResaleSupplier('');
    setResaleQty('');
    setResaleTotalCost('');
    setResaleFreight('0');
    setResaleRemito('');
    setResalePayAccountId('');
    notify(
      `Guardado: ingreso de ${qty} packs de reventa (${purchase.supplierName}).`,
      'success'
    );
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Control de Stock, Insumos y Pallets</h2>
          <p>
            Balance entre ingresos de viruta suelta, bolsas de termosellado, producto estibado y packs de reventa.
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Viruta Recibida Total</div>
          <div className="kpi-value">{Math.round(stock.rawReceivedKg)} kg</div>
          <div className="kpi-sub">
            Consumido en prensa: {Math.round(stock.rawConsumedKg)} kg
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Stock Actual Galpón</div>
          <div className="kpi-value">{Math.round(stock.rawStockKg)} kg</div>
          <div className="kpi-sub">~{stock.rawStockM3.toFixed(1)} m³ disponibles</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Stock de Bolsas</div>
          <div className="kpi-value">{stock.bagsStock} u.</div>
          <div className="kpi-sub">
            Compradas: {stock.bagsPurchased} · Usadas: {stock.bagsConsumed}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Producto Terminado (Propio)</div>
          <div className="kpi-value">{Math.round(stock.finishedGoodsKg)} kg</div>
          <div className="kpi-sub">
            {stock.packagesOnActivePallets} en pallets + {stock.loosePackagesStock}{' '}
            sueltos
          </div>
        </div>
        <div className="kpi-card" style={{ background: '#fff9ed' }}>
          <div className="kpi-label">
            Packs Reventa en Stock <ShoppingBag size={15} />
          </div>
          <div className="kpi-value">{stock.resalePackagesStock} paq.</div>
          <div className="kpi-sub">
            Comprados: {stock.resalePackagesPurchased} · Vendidos:{' '}
            {stock.resalePackagesDispatched}
            {role === 'gerente' && stock.resaleAvgUnitCost > 0
              ? ` · Prom: $${Math.round(stock.resaleAvgUnitCost).toLocaleString('es-AR')}/u.`
              : ''}
          </div>
        </div>
      </div>

      <div className="grid-2">
        {role === 'gerente' && (
          <div className="card">
            <h3 className="card-title">
              <PackagePlus size={19} /> Ingresar Compra / Ajuste de Bolsas
            </h3>
            <form onSubmit={handleAddBags}>
              <div className="form-grid">
                <div className="field">
                  <label>Cantidad de bolsas (+ compra / - ajuste)</label>
                  <input
                    type="number"
                    value={bagQty}
                    onChange={(e) => setBagQty(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label>Costo total (ARS $)</label>
                  <input
                    type="number"
                    min="0"
                    value={bagCost}
                    onChange={(e) => setBagCost(e.target.value)}
                  />
                </div>
              </div>
              <div className="field" style={{ marginTop: 10 }}>
                <label>Detalle / Proveedor de bolsas</label>
                <input
                  type="text"
                  value={bagDetail}
                  onChange={(e) => setBagDetail(e.target.value)}
                />
              </div>
              <div style={{ marginTop: 12 }}>
                <button type="submit" className="btn btn-primary">
                  Actualizar Stock de Bolsas
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="card">
          <h3 className="card-title">
            <Layers size={19} /> Abrir Nuevo Pallet para Estiba
          </h3>
          <p
            style={{
              fontSize: '0.88rem',
              color: 'var(--text-muted)',
              marginTop: 0,
            }}
          >
            Paquetes cerrados sin estibar:{' '}
            <strong>{stock.loosePackagesStock} u.</strong>
          </p>
          <form onSubmit={handleCreatePallet} className="form-stack">
            <div className="field">
              <label>
                Paquetes iniciales a cargar (máx. {state.config.packagesPerPallet})
              </label>
              <input
                type="number"
                min="0"
                max={state.config.packagesPerPallet}
                value={initialPkgs}
                onChange={(e) => setInitialPkgs(e.target.value)}
              />
            </div>
            <div>
              <button type="submit" className="btn btn-primary">
                Crear Pallet de Estiba
              </button>
            </div>
          </form>
        </div>
      </div>

      {role === 'gerente' && (
        <div className="card">
          <h3 className="card-title">
            <ShoppingBag size={19} /> Compra de Packs Terminados para Reventa
          </h3>
          <p
            style={{
              fontSize: '0.84rem',
              color: 'var(--text-muted)',
              marginTop: 0,
            }}
          >
            Mercadería comprada ya empaquetada para revender. Suma directo al stock de reventa sin afectar el consumo de viruta suelta, bolsas ni los rendimientos de prensa.
          </p>
          <form onSubmit={handleAddResale} className="form-stack">
            <div className="form-grid">
              <div className="field">
                <label>Fecha de compra</label>
                <input
                  type="date"
                  value={resaleDate}
                  onChange={(e) => setResaleDate(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Proveedor</label>
                <input
                  type="text"
                  value={resaleSupplier}
                  onChange={(e) => setResaleSupplier(e.target.value)}
                  placeholder="Nombre del proveedor..."
                  required
                />
              </div>
              <div className="field">
                <label>Descripción del pack</label>
                <input
                  type="text"
                  value={resaleDesc}
                  onChange={(e) => setResaleDesc(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Madera</label>
                <select
                  value={resaleWood}
                  onChange={(e) => setResaleWood(e.target.value as WoodType)}
                >
                  {Object.entries(WOOD_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label>Cantidad de packs</label>
                <input
                  type="number"
                  min="1"
                  value={resaleQty}
                  onChange={(e) => setResaleQty(e.target.value)}
                  placeholder="Ej: 200"
                  required
                />
              </div>
              <div className="field">
                <label>Peso aprox. c/u (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={resaleWeight}
                  onChange={(e) => setResaleWeight(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Costo total compra (ARS $)</label>
                <input
                  type="number"
                  min="0"
                  value={resaleTotalCost}
                  onChange={(e) => setResaleTotalCost(e.target.value)}
                  placeholder="0"
                  required
                />
              </div>
              <div className="field">
                <label>Flete de ingreso (ARS $, opc.)</label>
                <input
                  type="number"
                  min="0"
                  value={resaleFreight}
                  onChange={(e) => setResaleFreight(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label>N° Remito / Factura (opc.)</label>
                <input
                  type="text"
                  value={resaleRemito}
                  onChange={(e) => setResaleRemito(e.target.value)}
                  placeholder="Ej: FC-A 0001-124"
                />
              </div>
              <div className="field">
                <label>Pago al proveedor (Caja / Banco)</label>
                <select
                  value={resalePayAccountId}
                  onChange={(e) => setResalePayAccountId(e.target.value)}
                >
                  <option value="">Dejar pendiente de pago (Cta. Cte.)</option>
                  {state.treasuryAccounts
                    .filter((a) => a.active)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        Pagar ahora desde: {acc.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {(Number(resaleQty) || 0) > 0 && (Number(resaleTotalCost) || 0) > 0 && (
              <div
                style={{
                  fontSize: '0.84rem',
                  color: 'var(--primary)',
                  fontWeight: 600,
                }}
              >
                Costo unitario por pack: $
                {Math.round(
                  ((Number(resaleTotalCost) || 0) + (Number(resaleFreight) || 0)) /
                    Math.max(1, Number(resaleQty) || 1)
                ).toLocaleString('es-AR')}
                /pack (incl. flete)
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary">
                <ShoppingBag size={16} /> Registrar Compra de Packs (Reventa)
              </button>
            </div>
          </form>

          {(state.resalePurchases?.length ?? 0) > 0 && (
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Proveedor / Remito</th>
                    <th>Detalle</th>
                    <th>Cantidad</th>
                    <th>Costo + Flete</th>
                    <th>Pago</th>
                  </tr>
                </thead>
                <tbody>
                  {state.resalePurchases.map((rp) => (
                    <tr key={rp.id}>
                      <td>{new Date(rp.timestamp).toLocaleDateString('es-AR')}</td>
                      <td>
                        <strong>{rp.supplierName}</strong>
                        {rp.remitoNumber && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {rp.remitoNumber}
                          </div>
                        )}
                      </td>
                      <td>
                        {rp.packDescription} ({WOOD_TYPE_LABELS[rp.woodType]} ·{' '}
                        {rp.avgWeightKg} kg)
                      </td>
                      <td>
                        <strong>{rp.quantityPacks} paq.</strong>
                      </td>
                      <td>
                        ${rp.totalCost.toLocaleString('es-AR')}
                        {rp.freightCost > 0 &&
                          ` + $${rp.freightCost.toLocaleString('es-AR')} fl.`}
                        <div
                          style={{
                            fontSize: '0.74rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          ${Math.round(rp.unitCost).toLocaleString('es-AR')}/pack
                        </div>
                      </td>
                      <td>
                        {rp.paymentStatus === 'pagado' ? (
                          <span className="badge aprobado">Pagado</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => {
                              setPayingResale(rp);
                              setPayingResaleAccountId(
                                state.treasuryAccounts.find((a) => a.active)?.id ||
                                  ''
                              );
                            }}
                          >
                            Pagar
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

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
            <Warehouse size={19} /> Ingresos de Viruta y Descuento por Paquetes
          </h3>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Ingresado:{' '}
            <strong>
              {Math.round(receptionOverview.totals.receivedKg).toLocaleString(
                'es-AR'
              )}{' '}
              kg
            </strong>{' '}
            · Usado en {receptionOverview.totals.packagesProduced} paq.:{' '}
            <strong style={{ color: 'var(--accent)' }}>
              -
              {Math.round(receptionOverview.totals.consumedKg).toLocaleString(
                'es-AR'
              )}{' '}
              kg
            </strong>{' '}
            · Saldo:{' '}
            <strong style={{ color: 'var(--success)' }}>
              {Math.round(receptionOverview.totals.remainingKg).toLocaleString(
                'es-AR'
              )}{' '}
              kg
            </strong>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Modalidad</th>
                <th>Madera</th>
                <th>Ingresado</th>
                <th>Consumido en Paq.</th>
                <th>Saldo Disponible</th>
                {role === 'gerente' && <th>Viruta + Flete</th>}
              </tr>
            </thead>
            <tbody>
              {receptionOverview.balances.length === 0 ? (
                <tr>
                  <td
                    colSpan={role === 'gerente' ? 8 : 7}
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Aún no hay ingresos de viruta registrados.
                  </td>
                </tr>
              ) : (
                receptionOverview.balances.map((b) => {
                  const r = b.reception;
                  const supName =
                    state.suppliers.find((s) => s.id === r.supplierId)?.name ||
                    'Proveedor local';
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>
                          {new Date(r.timestamp).toLocaleDateString('es-AR')}
                        </strong>
                      </td>
                      <td>{supName}</td>
                      <td>
                        {r.paymentMode === 'por_tonelada'
                          ? 'Por tonelada'
                          : 'Por carga'}
                      </td>
                      <td>{WOOD_TYPE_LABELS[r.woodType]}</td>
                      <td>
                        {Math.round(b.initialKg).toLocaleString('es-AR')} kg (
                        {b.initialTons.toFixed(2)} tn)
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>
                        -{Math.round(b.consumedKg).toLocaleString('es-AR')} kg
                      </td>
                      <td>
                        <strong>
                          {Math.round(b.remainingKg).toLocaleString('es-AR')} kg
                        </strong>
                      </td>
                      {role === 'gerente' && (
                        <td>
                          ${r.costTotal.toLocaleString('es-AR')} + $
                          {(r.freightCost || 0).toLocaleString('es-AR')}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">
          <Boxes size={19} /> Inventario Completo de Pallets
        </h3>
        {state.pallets.length === 0 ? (
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: 0 }}>
            Aún no hay pallets registrados en inventario.
          </p>
        ) : (
          <div className="pallet-grid">
            {state.pallets.map((p) => {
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
                  <div
                    style={{
                      fontSize: '0.82rem',
                      color: 'var(--text-muted)',
                      marginTop: 3,
                    }}
                  >
                    Paquetes {minKg}–{maxKg} kg
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <div style={{ fontSize: '0.84rem' }}>
                    <strong>
                      {p.packagesCount}/{p.maxCapacity}
                    </strong>{' '}
                    paquetes
                  </div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-muted)',
                      marginTop: 4,
                    }}
                  >
                    Registró: {p.operatorName}
                  </div>
                  {p.status === 'armando' && (
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        marginTop: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => {
                          if (p.packagesCount >= p.maxCapacity) {
                            notify('Este pallet ya está completo.', 'error');
                            return;
                          }
                          onUpdatePalletCount(p.id, 1);
                          notify(
                            `Guardado: +1 paquete en ${p.palletCode}.`,
                            'success'
                          );
                        }}
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => {
                          if (p.packagesCount >= p.maxCapacity) {
                            notify('Este pallet ya está completo.', 'error');
                            return;
                          }
                          onUpdatePalletCount(p.id, 5);
                          notify(
                            `Guardado: paquetes sumados en ${p.palletCode}.`,
                            'success'
                          );
                        }}
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => {
                          onUpdatePalletCount(p.id, 0, true);
                          notify(
                            `Guardado: estiba cerrada en ${p.palletCode}.`,
                            'success'
                          );
                        }}
                      >
                        Cerrar Estiba
                      </button>
                    </div>
                  )}
                  {role === 'gerente' && (
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => {
                          setDeletingPallet(p);
                          setDeletePalletReason('');
                        }}
                      >
                        <Trash2 size={13} /> Eliminar Pallet
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {payingResale && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 420 }}>
            <h3 style={{ marginTop: 0, color: 'var(--primary)' }}>
              <PackageCheck size={18} /> Pagar Compra de Reventa
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Proveedor: <strong>{payingResale.supplierName}</strong> ·{' '}
              {payingResale.quantityPacks} packs · Total:{' '}
              <strong>
                $
                {(
                  payingResale.totalCost + (payingResale.freightCost || 0)
                ).toLocaleString('es-AR')}
              </strong>
            </p>
            <div className="field" style={{ marginBottom: 14 }}>
              <label>Descontar desde cuenta (Caja / Banco)</label>
              <select
                value={payingResaleAccountId}
                onChange={(e) => setPayingResaleAccountId(e.target.value)}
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
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setPayingResale(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (!payingResaleAccountId) {
                    notify('Seleccioná una cuenta de Caja o Banco.', 'error');
                    return;
                  }
                  onPayResalePurchase(payingResale.id, payingResaleAccountId);
                  setPayingResale(null);
                  notify(
                    'Guardado: pago de packs de reventa registrado en Tesorería.',
                    'success'
                  );
                }}
              >
                Confirmar Pago
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingPallet && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 440 }}>
            <h3 style={{ marginTop: 0, color: 'var(--danger)' }}>
              Eliminar Pallet ({deletingPallet.palletCode})
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Los paquetes volverán a figurar como sueltos sin estibar y esta
              acción quedará en el log cifrado.
            </p>
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!deletePalletReason.trim()) {
                  notify(
                    'Ingresá el motivo de eliminación para el log cifrado.',
                    'error'
                  );
                  return;
                }
                onDeletePallet(deletingPallet.id, deletePalletReason.trim());
                setDeletingPallet(null);
                notify(
                  'Eliminado: pallet borrado y sellado en log cifrado.',
                  'success'
                );
              }}
            >
              <div className="field">
                <label>Motivo de eliminación (obligatorio)*</label>
                <input
                  type="text"
                  autoFocus
                  value={deletePalletReason}
                  onChange={(e) => setDeletePalletReason(e.target.value)}
                  placeholder="Ej: Pallet creado por equivocación..."
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setDeletingPallet(null)}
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
