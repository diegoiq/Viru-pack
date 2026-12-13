import React, { useState } from 'react';
import { BookOpen, Plus, RotateCcw, Settings } from 'lucide-react';
import type { AppConfig, AppState, AppUser, Role, Supplier } from '../types/domain';

interface Props {
  state: AppState;
  onUpdateConfig: (cfg: AppConfig) => void;
  onAddUser: (u: AppUser) => void;
  onAddSupplier: (s: Supplier) => void;
  onResetDemo: () => void;
}

export const GuideAndSettings: React.FC<Props> = ({
  state,
  onUpdateConfig,
  onAddUser,
  onAddSupplier,
  onResetDemo,
}) => {
  const [cfg, setCfg] = useState<AppConfig>(state.config);
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<Role>('operario');
  const [newUserPin, setNewUserPin] = useState('');
  const [supName, setSupName] = useState('');
  const [supLocality, setSupLocality] = useState('Oberá, Misiones');
  const [savedMsg, setSavedMsg] = useState(false);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateConfig(cfg);
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 3000);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserPin.trim()) return;
    onAddUser({
      id: 'usr-' + Date.now(),
      name: newUserName.trim(),
      role: newUserRole,
      pin: newUserPin.trim(),
      active: true,
    });
    setNewUserName('');
    setNewUserPin('');
  };

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    onAddSupplier({
      id: 'sup-' + Date.now(),
      name: supName.trim(),
      locality: supLocality.trim(),
      woodTypes: ['pino', 'mixta'],
      active: true,
    });
    setSupName('');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Organización del Sistema y Configuración</h2>
          <p>
            Protocolo operativo recomendado para tu planta en Misiones y parámetros de cálculo.
          </p>
        </div>
      </div>

      {/* Guía operativa */}
      <div className="card">
        <h3 className="card-title">
          <BookOpen size={19} /> Cómo Organizar el Control entre Empleados y Empleador
        </h3>
        <div className="grid-2" style={{ fontSize: '0.9rem' }}>
          <div>
            <h4 style={{ margin: '0 0 6px', color: 'var(--primary)' }}>
              1. Regla de Galpón y Humedad (Clave en Misiones)
            </h4>
            <p style={{ marginTop: 0, color: 'var(--text-muted)' }}>
              Dividí el galpón en 3 zonas físicas: <strong>Sector Seco</strong> (listo para
              prensar), <strong>Sector Oreo</strong> (para viruta húmeda de lluvia/aserradero) y{' '}
              <strong>Zona de Pallets</strong>. Todo camión que entra se registra en el Paso 1
              marcando proveedor y humedad; así sabés qué aserradero rinde mejor y evitás embolsar
              viruta húmeda que genera hongos en boxes de caballos o granjas avícolas.
            </p>

            <h4 style={{ margin: '12px 0 6px', color: 'var(--primary)' }}>
              2. Rutina en Prensa Hidráulica y Termosellado
            </h4>
            <p style={{ marginTop: 0, color: 'var(--text-muted)' }}>
              Antes de arrancar el turno, el operario completa el <strong>Checklist</strong>{' '}
              (aceite hidráulico, temperatura de selladora, teflón y bolsas). Al finalizar cada
              lote, anota paquetes cerrados, peso promedio de muestra (pesar 1 de cada 15 paquetes)
              y bolsas rotas. Eso te da el <strong>rendimiento real</strong> y detecta fallas de
              termosellado a tiempo.
            </p>
          </div>

          <div>
            <h4 style={{ margin: '0 0 6px', color: 'var(--primary)' }}>
              3. Estiba Estandarizada en Pallets
            </h4>
            <p style={{ marginTop: 0, color: 'var(--text-muted)' }}>
              Estandarizá cada pallet (ej. 30 paquetes de 20 kg = 600 kg). En el Paso 3 el operario
              abre un pallet con código único (<code>PAL-2026-XXX</code>), define si va a{' '}
              <strong>Equinos</strong> o <strong>Avícola</strong>, y lo cierra al completar la
              estiba. Al despachar (Paso 4), se descuenta el pallet completo del stock.
            </p>

            <h4 style={{ margin: '12px 0 6px', color: 'var(--primary)' }}>
              4. Cierre de Turno y Auditoría Empleador ↔ Operario
            </h4>
            <p style={{ marginTop: 0, color: 'var(--text-muted)' }}>
              Todo lo que carga el operario queda en estado <strong>Pendiente</strong>. Al final del
              día, vos entrás en modo <strong>Empleador</strong>, revisás los lotes, dejás notas o
              consignas para el día siguiente y aprobás el cierre. La app funciona{' '}
              <strong>sin internet (PWA)</strong> y podés exportar a CSV para tu contador.
            </p>
          </div>
        </div>
      </div>

      {/* Configuración */}
      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">
            <Settings size={19} /> Parámetros de Planta y Rendimiento
          </h3>
          {savedMsg && (
            <div className="alert success" style={{ marginBottom: 10 }}>
              Configuración guardada correctamente.
            </div>
          )}
          <form onSubmit={handleSaveConfig}>
            <div className="form-grid">
              <div className="field">
                <label>Nombre de la PyME</label>
                <input
                  type="text"
                  value={cfg.companyName}
                  onChange={(e) => setCfg({ ...cfg, companyName: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Localidad</label>
                <input
                  type="text"
                  value={cfg.location}
                  onChange={(e) => setCfg({ ...cfg, location: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Paquetes por pallet</label>
                <input
                  type="number"
                  value={cfg.packagesPerPallet}
                  onChange={(e) =>
                    setCfg({ ...cfg, packagesPerPallet: Number(e.target.value) || 30 })
                  }
                />
              </div>
              <div className="field">
                <label>Densidad viruta suelta (kg/m³)</label>
                <input
                  type="number"
                  value={cfg.bulkDensityKgPerM3}
                  onChange={(e) =>
                    setCfg({ ...cfg, bulkDensityKgPerM3: Number(e.target.value) || 140 })
                  }
                />
              </div>
              <div className="field">
                <label>Alerta stock bajo bolsas (u.)</label>
                <input
                  type="number"
                  value={cfg.lowBagsThreshold}
                  onChange={(e) =>
                    setCfg({ ...cfg, lowBagsThreshold: Number(e.target.value) || 150 })
                  }
                />
              </div>
              <div className="field">
                <label>PIN Modo Empleador</label>
                <input
                  type="text"
                  maxLength={6}
                  value={cfg.employerPin}
                  onChange={(e) => setCfg({ ...cfg, employerPin: e.target.value })}
                />
              </div>
            </div>
            <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary">
                Guardar Parámetros
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={onResetDemo}
              >
                <RotateCcw size={15} /> Restaurar Datos Demo
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <h3 className="card-title">Accesos Individuales (Usuarios y PIN) y Proveedores</h3>
          <form onSubmit={handleCreateUser} style={{ marginBottom: 16 }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Crear nuevo acceso ({state.users.length} activos)
            </label>
            <div className="form-grid" style={{ marginTop: 6 }}>
              <input
                type="text"
                placeholder="Nombre completo..."
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                required
              />
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as Role)}
              >
                <option value="operario">Operario</option>
                <option value="supervisor">Supervisor</option>
                <option value="gerente">Gerente</option>
              </select>
              <input
                type="text"
                maxLength={6}
                placeholder="PIN (ej. 4444)"
                value={newUserPin}
                onChange={(e) => setNewUserPin(e.target.value)}
                required
              />
            </div>
            <button
              type="submit"
              className="btn btn-outline btn-sm"
              style={{ marginTop: 8 }}
            >
              <Plus size={15} /> Crear Usuario
            </button>
            <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {state.users.map((u) => (
                <span key={u.id} className="badge aprobado">
                  {u.name} ({u.role} · PIN {u.pin})
                </span>
              ))}
            </div>
          </form>

          <form onSubmit={handleCreateSupplier}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Agregar Aserradero / Proveedor de Viruta
            </label>
            <div className="form-grid" style={{ marginTop: 6 }}>
              <input
                type="text"
                placeholder="Nombre aserradero..."
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              />
              <input
                type="text"
                placeholder="Localidad (ej. Eldorado, Misiones)"
                value={supLocality}
                onChange={(e) => setSupLocality(e.target.value)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              />
            </div>
            <button
              type="submit"
              className="btn btn-outline btn-sm"
              style={{ marginTop: 8 }}
            >
              <Plus size={15} /> Sumar Proveedor
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
