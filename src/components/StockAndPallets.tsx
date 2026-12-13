import React, { useState } from 'react';
import { Boxes, PackagePlus, Truck } from 'lucide-react';
import {
  type AppState,
  type BagStockMovement,
  MARKET_LABELS,
  PACKAGE_FORMAT_META,
  type Role,
} from '../types/domain';
import type { StockSummary } from '../services/calculations';

interface Props {
  state: AppState;
  stock: StockSummary;
  role: Role;
  onAddBagMovement: (m: BagStockMovement) => void;
}

export const StockAndPallets: React.FC<Props> = ({
  state,
  stock,
  role,
  onAddBagMovement,
}) => {
  const [bagQty, setBagQty] = useState('500');
  const [bagCost, setBagCost] = useState('160000');
  const [bagDetail, setBagDetail] = useState('Compra bolsas termocontraíbles');

  const handleAddBags = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(bagQty, 10) || 0;
    if (qty === 0) return;
    onAddBagMovement({
      id: 'bag-' + Date.now(),
      timestamp: new Date().toISOString(),
      type: qty > 0 ? 'compra' : 'ajuste',
      quantity: qty,
      detail: bagDetail.trim() || 'Movimiento de bolsas',
      costTotal: Number(bagCost) || 0,
      userName: 'Empleador',
    });
    setBagQty('500');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Control de Stock, Insumos y Pallets</h2>
          <p>
            Balance entre ingresos de viruta suelta, bolsas de termosellado y producto estibado.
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
          <div className="kpi-label">Producto Terminado</div>
          <div className="kpi-value">{Math.round(stock.finishedGoodsKg)} kg</div>
          <div className="kpi-sub">
            {stock.packagesOnActivePallets} en pallets + {stock.loosePackagesStock} sueltos
          </div>
        </div>
      </div>

      <div className="grid-2">
        {role === 'empleador' && (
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
            <Truck size={19} /> Últimos Despachos Realizados
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Paquetes</th>
                  <th>Pallets</th>
                  {role === 'empleador' && <th>Importe</th>}
                </tr>
              </thead>
              <tbody>
                {state.dispatches.map((d) => (
                  <tr key={d.id}>
                    <td>{new Date(d.timestamp).toLocaleDateString('es-AR')}</td>
                    <td>{d.clientName}</td>
                    <td>{d.totalPackages} u.</td>
                    <td>
                      {d.palletCodes.length > 0 ? d.palletCodes.join(', ') : 'Sueltos'}
                    </td>
                    {role === 'empleador' && (
                      <td>${d.totalAmount.toLocaleString('es-AR')}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">
          <Boxes size={19} /> Inventario Completo de Pallets
        </h3>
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
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 3 }}>
                  {PACKAGE_FORMAT_META[p.packageFormat].label} ·{' '}
                  {MARKET_LABELS[p.targetMarket]}
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <div style={{ fontSize: '0.84rem' }}>
                  <strong>
                    {p.packagesCount}/{p.maxCapacity}
                  </strong>{' '}
                  paquetes · {p.zone}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  Operario: {p.operatorName}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
