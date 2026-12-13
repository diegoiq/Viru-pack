import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  PackageCheck,
  Scale,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  type AppState,
  type AppUser,
  HUMIDITY_LABELS,
  type PressChecklist,
  type QualitySampling,
  type ShiftClosureVerification,
  type ShiftType,
  WOOD_TYPE_LABELS,
} from '../types/domain';

interface Props {
  state: AppState;
  currentUser: AppUser;
  onAddChecklist: (c: PressChecklist) => void;
  onAddSampling: (s: QualitySampling) => void;
  onAddShiftClosure: (c: ShiftClosureVerification) => void;
  onVerifyDispatch: (dispatchId: string, supervisorName: string) => void;
}

type SupTab = 'maquina' | 'muestreo' | 'cierre' | 'despachos' | 'recepciones';

export const SupervisorPanel: React.FC<Props> = ({
  state,
  currentUser,
  onAddChecklist,
  onAddSampling,
  onAddShiftClosure,
  onVerifyDispatch,
}) => {
  const [supTab, setSupTab] = useState<SupTab>('maquina');
  const [toast, setToast] = useState<string | null>(null);

  const lastChk = state.checklists[0];
  const totalMachineHours = state.batches.reduce((s, b) => s + b.machineHours, 0);

  // 1. Máquina / Aceite / Mantenimiento
  const [chkShift, setChkShift] = useState<ShiftType>('mañana');
  const [oilStatus, setOilStatus] = useState<'ok' | 'bajo' | 'critico'>('ok');
  const [sealerOk, setSealerOk] = useState(true);
  const [guardOk, setGuardOk] = useState(true);
  const [bagsReady, setBagsReady] = useState(true);
  const [lastMaintDate, setLastMaintDate] = useState(
    lastChk?.lastMaintenanceDate || new Date().toISOString().slice(0, 10)
  );
  const [maintDetail, setMaintDetail] = useState(
    lastChk?.maintenanceDetail || 'Revisión general hidráulica y teflón'
  );
  const [chkNotes, setChkNotes] = useState('');

  // 2. Muestreo de calidad
  const [smpShift, setSmpShift] = useState<ShiftType>('mañana');
  const [sampleSize, setSampleSize] = useState('5');
  const [avgSampleWt, setAvgSampleWt] = useState('20.0');
  const [sealOk, setSealOk] = useState(true);
  const [compactionOk, setCompactionOk] = useState(true);
  const [cleanMatOk, setCleanMatOk] = useState(true);
  const [smpResult, setSmpResult] = useState<QualitySampling['result']>('aprobado');
  const [smpNotes, setSmpNotes] = useState('');

  // 3. Cierre de jornada
  const [clsShift, setClsShift] = useState<ShiftType>('mañana');
  const todayStr = new Date().toISOString().slice(0, 10);
  const declaredToday = state.batches
    .filter((b) => b.timestamp.slice(0, 10) === todayStr && b.shift === clsShift)
    .reduce((s, b) => s + b.packagesProduced, 0);
  const [countedPackages, setCountedPackages] = useState(String(declaredToday || 54));
  const [clsNotes, setClsNotes] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleSaveChecklist = (e: React.FormEvent) => {
    e.preventDefault();
    const oilOk = oilStatus === 'ok';
    onAddChecklist({
      id: 'chk-' + Date.now(),
      timestamp: new Date().toISOString(),
      shift: chkShift,
      supervisorName: currentUser.name,
      oilLevelStatus: oilStatus,
      hydraulicOilOk: oilOk,
      sealerTempOk: sealerOk,
      safetyGuardOk: guardOk,
      bagsReady,
      lastMaintenanceDate: lastMaintDate,
      maintenanceDetail: maintDetail.trim(),
      machineOk: oilOk && sealerOk && guardOk,
      notes: chkNotes.trim(),
    });
    setChkNotes('');
    notify('Verificación de prensa hidráulica y mantenimiento registrada.');
  };

  const handleSaveSampling = (e: React.FormEvent) => {
    e.preventDefault();
    onAddSampling({
      id: 'smp-' + Date.now(),
      timestamp: new Date().toISOString(),
      supervisorName: currentUser.name,
      shift: smpShift,
      sampleSize: Number(sampleSize) || 5,
      avgSampleWeightKg: Number(avgSampleWt) || 20,
      sealIntegrityOk: sealOk,
      compactionOk,
      cleanMaterialOk: cleanMatOk,
      result: smpResult,
      notes: smpNotes.trim(),
    });
    setSmpNotes('');
    notify(`Muestreo de calidad guardado (${smpResult.toUpperCase()}).`);
  };

  const handleSaveClosure = (e: React.FormEvent) => {
    e.preventDefault();
    const counted = Number(countedPackages) || 0;
    onAddShiftClosure({
      id: 'cls-' + Date.now(),
      timestamp: new Date().toISOString(),
      supervisorName: currentUser.name,
      shift: clsShift,
      operatorDeclaredCount: declaredToday,
      supervisorCountedPackages: counted,
      difference: counted - declaredToday,
      notes: clsNotes.trim(),
    });
    setClsNotes('');
    notify('Constatación de cierre de jornada guardada.');
  };

  const supplierName = (id: string) =>
    state.suppliers.find((s) => s.id === id)?.name || 'Proveedor local';

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Supervisor: {currentUser.name}</h2>
          <p>
            Verificación de prensa hidráulica, muestreo de calidad, constatación de jornada y control de despachos.
          </p>
        </div>
        <div className="status-pill" style={{ background: 'var(--primary)' }}>
          Horas prensa acumuladas: {totalMachineHours.toFixed(1)} hs
        </div>
      </div>

      {toast && (
        <div className="alert success" style={{ marginBottom: 14 }}>
          <CheckCircle2 size={18} />
          <strong>{toast}</strong>
        </div>
      )}

      <div className="step-bar">
        <button
          type="button"
          className={`step-pill ${supTab === 'maquina' ? 'active' : ''}`}
          onClick={() => setSupTab('maquina')}
        >
          <Wrench size={18} />
          <div>
            <strong>Máquina y Aceite</strong>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Últ. mant: {lastChk?.lastMaintenanceDate || 'Sin registro'}
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`step-pill ${supTab === 'muestreo' ? 'active' : ''}`}
          onClick={() => setSupTab('muestreo')}
        >
          <PackageCheck size={18} />
          <div>
            <strong>Muestreo Calidad</strong>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {state.samplings.length} controles
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`step-pill ${supTab === 'cierre' ? 'active' : ''}`}
          onClick={() => setSupTab('cierre')}
        >
          <Scale size={18} />
          <div>
            <strong>Cierre Jornada</strong>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Constatar paquetes
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`step-pill ${supTab === 'despachos' ? 'active' : ''}`}
          onClick={() => setSupTab('despachos')}
        >
          <Truck size={18} />
          <div>
            <strong>Chequear Despachos</strong>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {state.dispatches.filter((d) => !d.dispatchVerified).length} pendientes
            </div>
          </div>
        </button>

        <button
          type="button"
          className={`step-pill ${supTab === 'recepciones' ? 'active' : ''}`}
          onClick={() => setSupTab('recepciones')}
        >
          <ClipboardCheck size={18} />
          <div>
            <strong>Ver Remitos / Fotos</strong>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {state.receptions.length} ingresos
            </div>
          </div>
        </button>
      </div>

      {/* 1. MÁQUINA, ACEITE Y MANTENIMIENTO */}
      {supTab === 'maquina' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">
              <Wrench size={19} /> Verificación de Prensa Hidráulica y Mantenimiento
            </h3>
            <form onSubmit={handleSaveChecklist}>
              <div className="form-grid">
                <div className="field">
                  <label>Turno verificado</label>
                  <select
                    value={chkShift}
                    onChange={(e) => setChkShift(e.target.value as ShiftType)}
                  >
                    <option value="mañana">Turno Mañana</option>
                    <option value="tarde">Turno Tarde</option>
                  </select>
                </div>
                <div className="field">
                  <label>Nivel de aceite hidráulico</label>
                  <select
                    value={oilStatus}
                    onChange={(e) =>
                      setOilStatus(e.target.value as 'ok' | 'bajo' | 'critico')
                    }
                  >
                    <option value="ok">Normal / OK</option>
                    <option value="bajo">Bajo (Completar)</option>
                    <option value="critico">Crítico (Detener máquina)</option>
                  </select>
                </div>
                <div className="field">
                  <label>Fecha último mantenimiento</label>
                  <input
                    type="date"
                    value={lastMaintDate}
                    onChange={(e) => setLastMaintDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Detalle último mantenimiento</label>
                  <input
                    type="text"
                    value={maintDetail}
                    onChange={(e) => setMaintDetail(e.target.value)}
                  />
                </div>
              </div>

              <div className="checklist-grid" style={{ marginTop: 12 }}>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={sealerOk}
                    onChange={(e) => setSealerOk(e.target.checked)}
                  />
                  Termoselladora / Teflón OK
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={guardOk}
                    onChange={(e) => setGuardOk(e.target.checked)}
                  />
                  Cámara y protecciones OK
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={bagsReady}
                    onChange={(e) => setBagsReady(e.target.checked)}
                  />
                  Bolsas disponibles en puesto
                </label>
              </div>

              <div className="field">
                <label>Observaciones de máquina</label>
                <input
                  type="text"
                  value={chkNotes}
                  onChange={(e) => setChkNotes(e.target.value)}
                  placeholder="Ej: Presión 180 bar, sin pérdidas en pistón..."
                />
              </div>
              <div style={{ marginTop: 12 }}>
                <button type="submit" className="btn btn-primary">
                  Registrar Verificación de Máquina
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">Historial de Controles de Prensa</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Supervisor</th>
                    <th>Aceite</th>
                    <th>Últ. Mantenimiento</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {state.checklists.map((c) => (
                    <tr key={c.id}>
                      <td>{new Date(c.timestamp).toLocaleDateString('es-AR')}</td>
                      <td>{c.supervisorName}</td>
                      <td>{c.oilLevelStatus.toUpperCase()}</td>
                      <td>
                        {c.lastMaintenanceDate}
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {c.maintenanceDetail}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${c.machineOk ? 'aprobado' : 'observado'}`}>
                          {c.machineOk ? 'Habilitada' : 'Revisar'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. MUESTREO DE CALIDAD */}
      {supTab === 'muestreo' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">
              <PackageCheck size={19} /> Muestreo de Calidad de Paquetes Armados
            </h3>
            <form onSubmit={handleSaveSampling}>
              <div className="form-grid">
                <div className="field">
                  <label>Turno</label>
                  <select
                    value={smpShift}
                    onChange={(e) => setSmpShift(e.target.value as ShiftType)}
                  >
                    <option value="mañana">Turno Mañana</option>
                    <option value="tarde">Turno Tarde</option>
                  </select>
                </div>
                <div className="field">
                  <label>Cantidad muestreada (paq.)</label>
                  <input
                    type="number"
                    min="1"
                    value={sampleSize}
                    onChange={(e) => setSampleSize(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Peso real promedio muestra (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={avgSampleWt}
                    onChange={(e) => setAvgSampleWt(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Resultado del muestreo</label>
                  <select
                    value={smpResult}
                    onChange={(e) =>
                      setSmpResult(e.target.value as QualitySampling['result'])
                    }
                  >
                    <option value="aprobado">Aprobado (Bien armado)</option>
                    <option value="revisar">Revisar termosellado/peso</option>
                    <option value="rechazado">Rechazado (Re-prensar)</option>
                  </select>
                </div>
              </div>

              <div className="checklist-grid" style={{ marginTop: 12 }}>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={sealOk}
                    onChange={(e) => setSealOk(e.target.checked)}
                  />
                  Termosellado firme sin fugas
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={compactionOk}
                    onChange={(e) => setCompactionOk(e.target.checked)}
                  />
                  Prensado / compactación firme
                </label>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={cleanMatOk}
                    onChange={(e) => setCleanMatOk(e.target.checked)}
                  />
                  Sin exceso de corteza / humedad
                </label>
              </div>

              <div className="field">
                <label>Observaciones del muestreo</label>
                <input
                  type="text"
                  value={smpNotes}
                  onChange={(e) => setSmpNotes(e.target.value)}
                  placeholder="Ej: 1 paquete con costura débil, se ajustó tiempo de sellado..."
                />
              </div>
              <div style={{ marginTop: 12 }}>
                <button type="submit" className="btn btn-primary">
                  Guardar Muestreo de Calidad
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">Últimos Muestreos</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Muestra</th>
                    <th>Peso Prom.</th>
                    <th>Resultado</th>
                    <th>Notas</th>
                  </tr>
                </thead>
                <tbody>
                  {state.samplings.map((s) => (
                    <tr key={s.id}>
                      <td>{new Date(s.timestamp).toLocaleDateString('es-AR')}</td>
                      <td>{s.sampleSize} paq.</td>
                      <td>{s.avgSampleWeightKg} kg</td>
                      <td>
                        <span
                          className={`badge ${
                            s.result === 'aprobado'
                              ? 'aprobado'
                              : s.result === 'revisar'
                              ? 'pendiente'
                              : 'observado'
                          }`}
                        >
                          {s.result}
                        </span>
                      </td>
                      <td>{s.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. CONSTATACIÓN DE CIERRE DE JORNADA */}
      {supTab === 'cierre' && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title">
              <Scale size={19} /> Constatar Paquetes al Final de la Jornada
            </h3>
            <form onSubmit={handleSaveClosure}>
              <div className="form-grid">
                <div className="field">
                  <label>Turno cerrado</label>
                  <select
                    value={clsShift}
                    onChange={(e) => setClsShift(e.target.value as ShiftType)}
                  >
                    <option value="mañana">Turno Mañana</option>
                    <option value="tarde">Turno Tarde</option>
                  </select>
                </div>
                <div className="field">
                  <label>Declarado por operarios hoy</label>
                  <input type="number" value={declaredToday} disabled />
                </div>
                <div className="field">
                  <label>Conteo físico constatado por Supervisor</label>
                  <input
                    type="number"
                    min="0"
                    value={countedPackages}
                    onChange={(e) => setCountedPackages(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="field" style={{ marginTop: 10 }}>
                <label>Observación de cierre / diferencia</label>
                <input
                  type="text"
                  value={clsNotes}
                  onChange={(e) => setClsNotes(e.target.value)}
                  placeholder="Ej: Coincide con estiba en Zona A y Zona C..."
                />
              </div>
              <div style={{ marginTop: 12 }}>
                <button type="submit" className="btn btn-primary">
                  Confirmar Cierre de Jornada
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">Cierres de Jornada Registrados</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha / Turno</th>
                    <th>Declarado</th>
                    <th>Constatado</th>
                    <th>Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {state.shiftClosures.map((c) => (
                    <tr key={c.id}>
                      <td>
                        {new Date(c.timestamp).toLocaleDateString('es-AR')} ({c.shift})
                      </td>
                      <td>{c.operatorDeclaredCount} paq.</td>
                      <td>
                        <strong>{c.supervisorCountedPackages} paq.</strong>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            c.difference === 0 ? 'aprobado' : 'observado'
                          }`}
                        >
                          {c.difference === 0
                            ? 'Exacto (0)'
                            : `${c.difference > 0 ? '+' : ''}${c.difference}`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. CHEQUEO DE DESPACHOS */}
      {supTab === 'despachos' && (
        <div className="card">
          <h3 className="card-title">
            <ShieldCheck size={19} /> Verificar Cantidades Despachadas vs. Indicadas
          </h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cliente / Remito</th>
                  <th>Pedido Indicado</th>
                  <th>Despachado</th>
                  <th>Estado Verificación</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {state.dispatches.map((d) => {
                  const diff = d.totalPackages - (d.orderedPackages || d.totalPackages);
                  return (
                    <tr key={d.id}>
                      <td>{new Date(d.timestamp).toLocaleDateString('es-AR')}</td>
                      <td>
                        <strong>{d.clientName}</strong>
                        {d.remitoNumber && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                            Remito: {d.remitoNumber}
                          </div>
                        )}
                      </td>
                      <td>{d.orderedPackages || d.totalPackages} paq.</td>
                      <td>
                        <strong>{d.totalPackages} paq.</strong>{' '}
                        {diff !== 0 && (
                          <span style={{ color: 'var(--danger)', fontSize: '0.8rem' }}>
                            ({diff > 0 ? '+' : ''}
                            {diff})
                          </span>
                        )}
                      </td>
                      <td>
                        {d.dispatchVerified ? (
                          <span className="badge aprobado">
                            Verificado ({d.verifiedBySupervisor})
                          </span>
                        ) : (
                          <span className="badge pendiente">Pendiente chequeo</span>
                        )}
                      </td>
                      <td>
                        {!d.dispatchVerified && (
                          <button
                            type="button"
                            className="btn btn-sm btn-success"
                            onClick={() => {
                              onVerifyDispatch(d.id, currentUser.name);
                              notify(`Despacho a ${d.clientName} verificado.`);
                            }}
                          >
                            <CheckCircle2 size={14} /> Confirmar Cantidad
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. REVISIÓN DE RECEPCIONES (FOTOS Y AUDIOS DE REMITO) */}
      {supTab === 'recepciones' && (
        <div className="card">
          <h3 className="card-title">Recepciones de Viruta — Fotos, Audios y Condición</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha / Operario</th>
                  <th>Proveedor</th>
                  <th>Condición</th>
                  <th>Foto / Audio Remito</th>
                  <th>Notas</th>
                </tr>
              </thead>
              <tbody>
                {state.receptions.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {new Date(r.timestamp).toLocaleDateString('es-AR')}
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {r.operatorName}
                      </div>
                    </td>
                    <td>
                      {supplierName(r.supplierId)}
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {r.volumeM3} m³ · {r.estimatedKg} kg ({WOOD_TYPE_LABELS[r.woodType]})
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${r.humidity}`}>
                        {HUMIDITY_LABELS[r.humidity]}
                      </span>
                      {r.hasBark && (
                        <div style={{ fontSize: '0.76rem', color: 'var(--warning)' }}>
                          • Posee corteza
                        </div>
                      )}
                      {r.hasExcessDust && (
                        <div style={{ fontSize: '0.76rem', color: 'var(--warning)' }}>
                          • Polvillo excesivo
                        </div>
                      )}
                    </td>
                    <td>
                      {r.remitoPhotoDataUrl && (
                        <img
                          src={r.remitoPhotoDataUrl}
                          alt="Remito"
                          style={{ maxWidth: 110, borderRadius: 6, display: 'block', marginBottom: 4 }}
                        />
                      )}
                      {r.remitoAudioDataUrl && (
                        <audio controls src={r.remitoAudioDataUrl} style={{ maxWidth: 200 }} />
                      )}
                      {!r.remitoPhotoDataUrl && !r.remitoAudioDataUrl && (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                          {r.remitoNumber ? `Remito ${r.remitoNumber}` : 'Sin adjunto'}
                        </span>
                      )}
                    </td>
                    <td>{r.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
