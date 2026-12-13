import React, { useState } from 'react';
import { Award, Calculator, Gauge, TrendingUp } from 'lucide-react';
import type { AppState } from '../types/domain';
import type {
  StockSummary,
  SupplierPerformance,
  YieldMetrics,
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
  // Simulador interactivo
  const [simM3, setSimM3] = useState('20');
  const [simDensity, setSimDensity] = useState(
    String(state.config.bulkDensityKgPerM3)
  );
  const [simWastePct, setSimWastePct] = useState(
    yields.wastePct > 0 ? yields.wastePct.toFixed(1) : '6'
  );
  const [simPkgWeight, setSimPkgWeight] = useState('20');
  const [simPkgPerHour, setSimPkgPerHour] = useState(
    yields.avgPackagesPerHour > 0 ? yields.avgPackagesPerHour.toFixed(0) : '20'
  );
  const [simRawCostPerM3, setSimRawCostPerM3] = useState('12500');
  const [simSalePrice, setSimSalePrice] = useState(
    String(state.config.defaultSalePricePerPkg)
  );

  const m3 = parseFloat(simM3) || 0;
  const dens = parseFloat(simDensity) || 140;
  const waste = Math.min(40, Math.max(0, parseFloat(simWastePct) || 0));
  const pkgWt = Math.max(5, parseFloat(simPkgWeight) || 20);
  const speed = Math.max(1, parseFloat(simPkgPerHour) || 20);
  const rawCostM3 = parseFloat(simRawCostPerM3) || 0;
  const salePrice = parseFloat(simSalePrice) || 0;

  const grossKg = m3 * dens;
  const netKg = grossKg * (1 - waste / 100);
  const projectedPackages = Math.floor(netKg / pkgWt);
  const projectedPallets = (
    projectedPackages / (state.config.packagesPerPallet || 30)
  ).toFixed(1);
  const projectedHours = (projectedPackages / speed).toFixed(1);

  const totalRawCost = m3 * rawCostM3;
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
            Basado en {Math.round(stock.rawStockKg)} kg en galpón y{' '}
            {yields.physicalYieldPct.toFixed(1)}% de rendimiento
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
          <div className="kpi-value">${yields.avgCostPerKgRaw.toFixed(1)} / kg</div>
          <div className="kpi-sub">
            Tiempo improductivo prensa: {yields.downtimePct.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Simulador de Lote */}
      <div className="card">
        <h3 className="card-title">
          <Calculator size={19} /> Simulador de Rendimiento por Camionada / Lote
        </h3>
        <div className="form-grid">
          <div className="field">
            <label>Volumen de viruta (m³)</label>
            <input
              type="number"
              value={simM3}
              onChange={(e) => setSimM3(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Densidad suelta (kg/m³)</label>
            <input
              type="number"
              value={simDensity}
              onChange={(e) => setSimDensity(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Merma est. humedad/polvillo (%)</label>
            <input
              type="number"
              step="0.5"
              value={simWastePct}
              onChange={(e) => setSimWastePct(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Peso por paquete (kg)</label>
            <input
              type="number"
              value={simPkgWeight}
              onChange={(e) => setSimPkgWeight(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Ritmo prensa (paq/hora)</label>
            <input
              type="number"
              value={simPkgPerHour}
              onChange={(e) => setSimPkgPerHour(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Costo viruta ($ / m³)</label>
            <input
              type="number"
              value={simRawCostPerM3}
              onChange={(e) => setSimRawCostPerM3(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Precio venta paquete ($)</label>
            <input
              type="number"
              value={simSalePrice}
              onChange={(e) => setSimSalePrice(e.target.value)}
            />
          </div>
        </div>

        <div
          className="kpi-grid"
          style={{ marginTop: 16, marginBottom: 0 }}
        >
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">Paquetes Estimados</div>
            <div className="kpi-value">{projectedPackages} u.</div>
            <div className="kpi-sub">
              {projectedPallets} pallets · {Math.round(netKg)} kg netos
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">Horas de Prensa</div>
            <div className="kpi-value">{projectedHours} hs</div>
            <div className="kpi-sub">
              {(Number(projectedHours) / 8).toFixed(1)} turnos de 8 hs
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#f8faf8' }}>
            <div className="kpi-label">Facturación Bruta Est.</div>
            <div className="kpi-value">
              ${totalRevenue.toLocaleString('es-AR')}
            </div>
            <div className="kpi-sub">
              Viruta ${totalRawCost.toLocaleString('es-AR')} + Bolsas $
              {totalBagCost.toLocaleString('es-AR')}
            </div>
          </div>
          <div className="kpi-card" style={{ background: '#ecfdf3' }}>
            <div className="kpi-label">Margen Bruto Directo</div>
            <div className="kpi-value" style={{ color: 'var(--success)' }}>
              ${grossMargin.toLocaleString('es-AR')}
            </div>
            <div className="kpi-sub">Antes de mano de obra, luz y flete</div>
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
                <th>Total m³ / kg</th>
                <th>Costo $/kg</th>
                <th>Entregas Húmedas</th>
                <th>Puntaje Calidad</th>
              </tr>
            </thead>
            <tbody>
              {suppliersPerf.map((s) => (
                <tr key={s.supplierId}>
                  <td>
                    <strong>{s.supplierName}</strong>
                  </td>
                  <td>{s.locality}</td>
                  <td>{s.deliveriesCount}</td>
                  <td>
                    {s.totalM3} m³ ({Math.round(s.totalKg)} kg)
                  </td>
                  <td>${s.avgCostPerKg.toFixed(1)}</td>
                  <td>{s.humidDeliveriesCount}</td>
                  <td>
                    <span
                      className={`badge ${
                        s.qualityScore >= 85
                          ? 'aprobado'
                          : s.qualityScore >= 65
                          ? 'pendiente'
                          : 'observado'
                      }`}
                    >
                      {s.qualityScore}/100
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
