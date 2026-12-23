import React, { useState } from 'react';
import { Award, Calculator, Gauge, TrendingUp } from 'lucide-react';
import type { AppState } from '../types/domain';
import {
  getConfiguredPackageWeightRange,
  type StockSummary,
  type SupplierPerformance,
  type YieldMetrics,
} from '../services/calculations';

interface Props {
  state: AppState;
  stock: StockSummary;
  yields: YieldMetrics;
  suppliersPerf: SupplierPerformance[];
}

export const YieldEstimator: React.FC<Props> = ({
  state,
  stock,
  yields,
  suppliersPerf,
}) => {
  const { minKg, maxKg, avgKg } = getConfiguredPackageWeightRange(state);

  // Simulador interactivo simple: inicia en blanco (0) para no mostrar datos ficticios
  const [simRawKg, setSimRawKg] = useState('');
  const [simPkgWeight, setSimPkgWeight] = useState(String(avgKg));
  const [simLoadCost, setSimLoadCost] = useState('');
  const [simSalePrice, setSimSalePrice] = useState('');

  const grossKg = Math.max(0, parseFloat(simRawKg) || 0);
  const pkgWt = Math.max(1, parseFloat(simPkgWeight) || avgKg);
  const totalRawCost = Math.max(0, parseFloat(simLoadCost) || 0);
  const salePrice = Math.max(0, parseFloat(simSalePrice) || 0);

  const projectedPackages = Math.floor(grossKg / pkgWt);
  const projectedPallets = (
    projectedPackages / (state.config.packagesPerPallet || 30)
  ).toFixed(1);

  const totalBagCost = projectedPackages * state.config.bagUnitCost;
  const totalRevenue = projectedPackages * salePrice;
  const grossMargin = totalRevenue - totalRawCost - totalBagCost;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Estimador de Rendimientos y Proveedores</h2>
          <p>
            Calculá cuánto rinde la viruta actual en galpón, proyectá lotes y compará aserraderos locales.
          </p>
        </div>
      </div>

      {/* Pronóstico con Stock Actual */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            Capacidad con Viruta Actual <Gauge size={16} />
          </div>
          <div className="kpi-value">{yields.estimatedPackagesFromCurrentRaw} paq.</div>
          <div className="kpi-sub">
            Basado en {Math.round(stock.rawStockKg).toLocaleString('es-AR')} kg disponibles (~{avgKg} kg/paq.)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Capacidad con Bolsas Actuales</div>
          <div className="kpi-value">{yields.estimatedPackagesFromCurrentBags} paq.</div>
          <div className="kpi-sub">
            {stock.bagsStock} bolsas disp. (descontando {yields.bagLossPct.toFixed(1)}% rotura)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Producción Posible Hoy <TrendingUp size={16} />
          </div>
          <div className="kpi-value">
            {yields.maxProduciblePackagesNow} paq. ({yields.maxProduciblePalletsNow} pal.)
          </div>
          <div className="kpi-sub">
            Cuello de botella actual: <strong>{yields.bottleneck.toUpperCase()}</strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Costo Promedio Viruta</div>
          <div className="kpi-value">
            ${yields.avgCostPerKgDelivered.toFixed(1)} / kg
          </div>
          <div className="kpi-sub">
            Puesto en planta (${Math.round(yields.avgCostPerTonDelivered).toLocaleString('es-AR')}/tn) ·
            Aserradero puro: ${yields.avgCostPerKgRaw.toFixed(1)}/kg ·{' '}
            {yields.packagesPerTonRaw.toFixed(1)} paq/tn
          </div>
        </div>
      </div>

      {/* Simulador de Lote */}
      <div className="card">
        <h3 className="card-title">
          <Calculator size={19} /> Simulador de Paquetes por Kg de Viruta Cruda ({minKg} a {maxKg} kg)
        </h3>
        <div className="form-grid">
          <div className="field">
            <label>Viruta cruda a simular (kg)</label>
            <input
              type="number"
              min="0"
              value={simRawKg}
              onChange={(e) => setSimRawKg(e.target.value)}
              placeholder="Ej: 3000"
            />
          </div>
          <div className="field">
            <label>Peso por paquete ({minKg} a {maxKg} kg)</label>
            <input
              type="number"
              step="0.1"
              min={minKg}
              max={maxKg}
              value={simPkgWeight}
              onChange={(e) => setSimPkgWeight(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Costo viruta + flete ($)</label>
            <input
              type="number"
              min="0"
              value={simLoadCost}
              onChange={(e) => setSimLoadCost(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="field">
            <label>Precio venta paquete ($)</label>
            <input
              type="number"
              min="0"
              value={simSalePrice}
              onChange={(e) => setSimSalePrice(e.target.value)}
              placeholder="0"
            />
          </div>
        </div>

        <div
          className="kpi-grid"
          style={{ marginTop: 16, marginBottom: 0 }}
        >
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">Paquetes Obtenibles</div>
            <div className="kpi-value">{projectedPackages} u.</div>
            <div className="kpi-sub">
              {projectedPallets} pallets · {(grossKg / 1000).toFixed(2)} tn de viruta
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">Facturación Bruta Est.</div>
            <div className="kpi-value">
              ${totalRevenue.toLocaleString('es-AR')}
            </div>
            <div className="kpi-sub">
              Costo lote: ${totalRawCost.toLocaleString('es-AR')}
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#ecfdf3' }}>
            <div className="kpi-label">Margen Bruto Directo</div>
            <div className="kpi-value" style={{ color: 'var(--success)' }}>
              ${grossMargin.toLocaleString('es-AR')}
            </div>
            <div className="kpi-sub">Sobre {projectedPackages} paquetes cerrados</div>
          </div>
        </div>
      </div>

      {/* Comparativa de Proveedores */}
      <div className="card">
        <h3 className="card-title">
          <Award size={19} /> Rendimiento por Proveedor Local (Misiones)
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Aserradero / Proveedor</th>
                <th>Localidad</th>
                <th>Viajes</th>
                <th>Total Ingresado</th>
                <th>Costo $/kg</th>
                <th>Costo Prom. $/tn</th>
              </tr>
            </thead>
            <tbody>
              {suppliersPerf.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--text-muted)' }}>
                    Sin proveedores registrados aún.
                  </td>
                </tr>
              ) : (
              suppliersPerf.map((s) => (
                <tr key={s.supplierId}>
                  <td>
                    <strong>{s.supplierName}</strong>
                  </td>
                  <td>{s.locality}</td>
                  <td>{s.deliveriesCount}</td>
                  <td>
                    {Math.round(s.totalKg).toLocaleString('es-AR')} kg (
                    {(s.totalKg / 1000).toFixed(2)} tn)
                  </td>
                  <td>${s.avgCostPerKg.toFixed(1)}</td>
                  <td>
                    <strong>
                      ${Math.round(s.avgCostPerKg * 1000).toLocaleString('es-AR')}/tn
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
  );
};
