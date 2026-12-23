import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Printer, RotateCcw, Settings, Share2, ShieldCheck, Trash2 } from 'lucide-react';
import { useToast } from './ToastNotification';
import {
  changeServerUserPin,
  createServerUser,
  deleteServerUser,
  fetchRecoveryCodesStatus,
  generateRecoveryCodes,
  toggleServerUserActive,
} from '../services/auth';
import {
  type AppConfig,
  type AppState,
  type AppUser,
  FREIGHT_OWNER_LABELS,
  type FreightCarrier,
  type FreightOwnerType,
  type Role,
  type Supplier,
} from '../types/domain';

interface Props {
  state: AppState;
  currentUserId: string;
  onUpdateConfig: (cfg: AppConfig) => void;
  onAddUser: (u: AppUser) => void;
  onRemoveUser: (id: string) => void;
  onToggleUserActive: (id: string, active: boolean) => void;
  onAddSupplier: (s: Supplier) => void;
  onRemoveSupplier: (id: string) => void;
  onAddFreightCarrier: (c: FreightCarrier) => void;
  onRemoveFreightCarrier: (id: string) => void;
  onResetDemo: () => void;
}

export const GuideAndSettings: React.FC<Props> = ({
  state,
  currentUserId,
  onUpdateConfig,
  onAddUser,
  onRemoveUser,
  onToggleUserActive,
  onAddSupplier,
  onRemoveSupplier,
  onAddFreightCarrier,
  onRemoveFreightCarrier,
  onResetDemo,
}) => {
  const { notify } = useToast();
  const [cfg, setCfg] = useState<AppConfig>(state.config);
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<Role>('operario');
  const [newUserPin, setNewUserPin] = useState('');
  const [supName, setSupName] = useState('');
  const [supLocality, setSupLocality] = useState(state.config.location || 'Misiones');
  const [carName, setCarName] = useState('');
  const [carOwnerType, setCarOwnerType] = useState<FreightOwnerType>('tercero');
  const [carPlate, setCarPlate] = useState('');
  const [userPinError, setUserPinError] = useState<string | null>(null);
  const [tempSessionPins, setTempSessionPins] = useState<Record<string, string>>({});

  // Seguridad y recuperación de PIN de Gerencia
  const [recoveryStatus, setRecoveryStatus] = useState<{
    total: number;
    remaining: number;
  } | null>(null);
  const [generatedCodes, setGeneratedCodes] = useState<string[] | null>(null);
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [pinTargetUserId, setPinTargetUserId] = useState(currentUserId);
  const [pinNewValue, setPinNewValue] = useState('');

  useEffect(() => {
    void fetchRecoveryCodesStatus().then((st) => {
      if (st) setRecoveryStatus(st);
    });
  }, []);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg.companyName.trim()) {
      notify('Error: el nombre de la empresa no puede quedar vacío.', 'error');
      return;
    }
    const minW = Number(cfg.minPackageWeightKg) || 0;
    const maxW = Number(cfg.maxPackageWeightKg) || 0;
    if (minW <= 0 || maxW <= 0 || minW > maxW) {
      notify(
        'Error: el peso mínimo debe ser mayor a 0 y no puede superar al peso máximo.',
        'error'
      );
      return;
    }
    if ((Number(cfg.packagesPerPallet) || 0) < 1) {
      notify('Error: indicá al menos 1 paquete por pallet.', 'error');
      return;
    }
    onUpdateConfig(cfg);
    notify('Guardado: parámetros de planta actualizados correctamente.', 'success');
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newUserName.trim();
    const cleanPin = newUserPin.trim();
    if (!cleanName || cleanPin.length < 4) {
      notify('Error: completá nombre y un PIN de al menos 4 caracteres.', 'error');
      return;
    }
    const res = await createServerUser(cleanName, newUserRole, cleanPin);
    if (!res.ok || !res.user) {
      const err = res.error || 'Error al crear el usuario.';
      setUserPinError(err);
      notify(err, 'error');
      return;
    }
    setUserPinError(null);
    setTempSessionPins((prev) => ({ ...prev, [res.user!.id]: cleanPin }));
    onAddUser(res.user);
    setNewUserName('');
    setNewUserPin('');
    notify(`Guardado: usuario ${cleanName} creado con PIN cifrado.`, 'success');
  };

  const handleGenerateCodes = async () => {
    setGeneratingCodes(true);
    const res = await generateRecoveryCodes();
    setGeneratingCodes(false);
    if (!res.ok || !res.codes) {
      notify(res.error || 'No se pudieron generar los códigos de respaldo.', 'error');
      return;
    }
    setGeneratedCodes(res.codes);
    setRecoveryStatus({ total: res.codes.length, remaining: res.codes.length });
    notify('Códigos de recuperación generados. Guardalos o imprimilos ahora.', 'success');
  };

  const handleChangeUserPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinNewValue.trim();
    if (clean.length < 4 || clean.length > 12) {
      notify('Error: el PIN debe tener entre 4 y 12 caracteres.', 'error');
      return;
    }
    const res = await changeServerUserPin(pinTargetUserId, clean);
    if (!res.ok) {
      notify(res.error || 'No se pudo actualizar el PIN.', 'error');
      return;
    }
    setTempSessionPins((prev) => ({ ...prev, [pinTargetUserId]: clean }));
    setPinNewValue('');
    notify('Guardado: PIN actualizado con hash scrypt en el servidor.', 'success');
  };

  const handleCreateSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) {
      notify('Error: escribí el nombre del proveedor / aserradero.', 'error');
      return;
    }
    const createdName = supName.trim();
    onAddSupplier({
      id: 'sup-' + Date.now(),
      name: createdName,
      locality: supLocality.trim() || 'Misiones',
      woodTypes: ['pino', 'mixta'],
      active: true,
    });
    setSupName('');
    notify(`Guardado: proveedor ${createdName} agregado.`, 'success');
  };

  const handleCreateCarrier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!carName.trim()) {
      notify('Error: escribí el nombre del fletero / transporte.', 'error');
      return;
    }
    const createdName = carName.trim();
    onAddFreightCarrier({
      id: 'car-' + Date.now(),
      name: createdName,
      ownerType: carOwnerType,
      defaultPlate: carPlate.trim() || undefined,
      active: true,
    });
    setCarName('');
    setCarPlate('');
    notify(`Guardado: fletero ${createdName} agregado.`, 'success');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Usuarios, Proveedores y Parámetros</h2>
          <p>
            Configuración del rango de peso por paquete (13 a 15 kg), accesos individuales y catálogos.
          </p>
        </div>
      </div>

      {/* Configuración */}
      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">
            <Settings size={19} /> Parámetros de Paquete y Planta
          </h3>
          <form onSubmit={handleSaveConfig} className="form-stack">
            <div className="subgrid-2">
              <div className="field">
                <label>Nombre de la Empresa</label>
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
            </div>

            <div className="subgrid-2">
              <div className="field">
                <label>Peso mínimo paquete (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={cfg.minPackageWeightKg ?? 13}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      minPackageWeightKg: Number(e.target.value) || 13,
                    })
                  }
                />
              </div>
              <div className="field">
                <label>Peso máximo paquete (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={cfg.maxPackageWeightKg ?? 15}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      maxPackageWeightKg: Number(e.target.value) || 15,
                    })
                  }
                />
              </div>
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: '#ecfdf3',
                border: '1px solid #abefc6',
                fontSize: '0.84rem',
                color: 'var(--text)',
              }}
            >
              Intervalo válido de paquete cerrado:{' '}
              <strong>
                {cfg.minPackageWeightKg ?? 13} a {cfg.maxPackageWeightKg ?? 15} kg
              </strong>{' '}
              · Promedio que descuenta de la pila de viruta cruda:{' '}
              <strong>
                {(
                  ((cfg.minPackageWeightKg ?? 13) +
                    (cfg.maxPackageWeightKg ?? 15)) /
                  2
                ).toFixed(1)}{' '}
                kg / paquete
              </strong>
            </div>

            <div className="field">
              <label>Paquetes por pallet</label>
              <input
                type="number"
                min="1"
                value={cfg.packagesPerPallet}
                onChange={(e) =>
                  setCfg({ ...cfg, packagesPerPallet: Number(e.target.value) || 30 })
                }
              />
            </div>

            <div style={{ marginTop: 6, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary">
                Guardar Parámetros
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  if (
                    window.confirm(
                      '¿Vaciar todos los registros cargados y dejar el sistema en blanco?'
                    )
                  ) {
                    onResetDemo();
                    notify('Guardado: todos los registros fueron vaciados.', 'success');
                  }
                }}
              >
                <RotateCcw size={15} /> Vaciar Registros (Dejar en Blanco)
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <h3 className="card-title">Accesos Individuales (Usuarios y PIN) y Proveedores</h3>
          <form onSubmit={(e) => void handleCreateUser(e)} style={{ marginBottom: 16 }}>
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
                <option value="admin_tecnico">
                  Admin Técnico (Creador — Sin Dinero)
                </option>
              </select>
              <input
                type="password"
                maxLength={12}
                placeholder="PIN único (4-12 car.)"
                value={newUserPin}
                onChange={(e) => {
                  setNewUserPin(e.target.value);
                  setUserPinError(null);
                }}
                required
              />
            </div>
            {userPinError && (
              <div style={{ color: 'var(--danger)', fontSize: '0.82rem', marginTop: 6 }}>
                {userPinError}
              </div>
            )}
            <button
              type="submit"
              className="btn btn-outline btn-sm"
              style={{ marginTop: 8 }}
            >
              <Plus size={15} /> Crear Usuario
            </button>
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.users.map((u) => {
                const sessionPin = tempSessionPins[u.id];
                const shareViaWhatsApp = () => {
                  const link = `${window.location.origin}/?user=${encodeURIComponent(u.id)}`;
                  const msg = [
                    `Hola *${u.name}*, te paso tu acceso a la app *${state.config.companyName}*:`,
                    `Link: ${link}`,
                    `Rol: ${u.role.toUpperCase()}`,
                    sessionPin
                      ? `Tu clave (PIN): *${sessionPin}*`
                      : 'Solicitá tu PIN personal a Gerencia.',
                  ].join('\n');
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(msg)}`,
                    '_blank',
                    'noopener,noreferrer'
                  );
                };
                return (
                  <div
                    key={u.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 10px',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      background: '#fcfbf8',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ fontSize: '0.86rem' }}>
                      <strong>{u.name}</strong> ({u.role}) ·{' '}
                      <span
                        className={`badge ${u.active ? 'aprobado' : 'observado'}`}
                        style={{ fontSize: '0.72rem' }}
                      >
                        {u.active ? 'Activo' : 'Pausado'}
                      </span>{' '}
                      · PIN:{' '}
                      <code>{sessionPin ? sessionPin : '**** (cifrado)'}</code>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={shareViaWhatsApp}
                      >
                        <Share2 size={14} /> Enviar por WhatsApp
                      </button>
                      {u.id !== currentUserId && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={async () => {
                              const nextActive = !u.active;
                              const res = await toggleServerUserActive(
                                u.id,
                                nextActive
                              );
                              if (!res.ok) {
                                notify(
                                  res.error || 'No se pudo cambiar el estado.',
                                  'error'
                                );
                                return;
                              }
                              onToggleUserActive(u.id, nextActive);
                              notify(
                                `${u.name} ${nextActive ? 'activado' : 'pausado'}.`,
                                'info'
                              );
                            }}
                          >
                            {u.active ? 'Pausar' : 'Activar'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={async () => {
                              const res = await deleteServerUser(u.id);
                              if (!res.ok) {
                                notify(res.error || 'No se pudo eliminar.', 'error');
                                return;
                              }
                              onRemoveUser(u.id);
                              notify(`Usuario ${u.name} eliminado.`, 'info');
                            }}
                            title="Eliminar usuario"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </form>

          <form onSubmit={handleCreateSupplier}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Proveedores / Aserraderos de Viruta ({state.suppliers.length})
            </label>
            {state.suppliers.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
                {state.suppliers.map((s) => (
                  <span
                    key={s.id}
                    className="badge aprobado"
                    style={{ fontSize: '0.78rem', gap: 6 }}
                  >
                    {s.name} ({s.locality})
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveSupplier(s.id);
                        notify(`Proveedor ${s.name} eliminado.`, 'info');
                      }}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        padding: 0,
                        color: 'inherit',
                        fontWeight: 800,
                      }}
                      title="Quitar proveedor"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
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

          <form onSubmit={handleCreateCarrier} style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Catálogo de Fleteros / Transportistas ({state.freightCarriers.length})
            </label>
            {state.freightCarriers.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0' }}>
                {state.freightCarriers.map((c) => (
                  <span
                    key={c.id}
                    className="badge info"
                    style={{ fontSize: '0.78rem', gap: 6 }}
                  >
                    {c.name} · {FREIGHT_OWNER_LABELS[c.ownerType]}
                    {c.defaultPlate ? ` (${c.defaultPlate})` : ''}
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveFreightCarrier(c.id);
                        notify(`Fletero ${c.name} eliminado.`, 'info');
                      }}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        padding: 0,
                        color: 'inherit',
                        fontWeight: 800,
                      }}
                      title="Quitar fletero"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="form-grid" style={{ marginTop: 6 }}>
              <input
                type="text"
                placeholder="Nombre fletero / transporte..."
                value={carName}
                onChange={(e) => setCarName(e.target.value)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              />
              <select
                value={carOwnerType}
                onChange={(e) => setCarOwnerType(e.target.value as FreightOwnerType)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              >
                {Object.entries(FREIGHT_OWNER_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Patente habitual (opcional)"
                value={carPlate}
                onChange={(e) => setCarPlate(e.target.value)}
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
              <Plus size={15} /> Sumar Fletero
            </button>
          </form>
        </div>
      </div>

      {/* Seguridad, Cambio de PIN y Códigos de Recuperación */}
      <div className="card">
        <h3 className="card-title">
          <ShieldCheck size={19} /> Seguridad y Recuperación de Clave de Gerencia
        </h3>
        <div className="grid-2">
          <div>
            <strong style={{ fontSize: '0.9rem' }}>
              Nivel 1: Códigos de Recuperación de Un Solo Uso
            </strong>
            <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Si el Gerente olvida su PIN, puede restablecerlo desde el login usando uno de estos 6 códigos (se guardan cifrados en el servidor y se queman tras usarse).
            </p>
            {recoveryStatus && (
              <div style={{ fontSize: '0.84rem', marginBottom: 10 }}>
                Códigos disponibles actualmente:{' '}
                <strong>
                  {recoveryStatus.remaining} de {recoveryStatus.total}
                </strong>
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={generatingCodes}
              onClick={() => void handleGenerateCodes()}
            >
              <KeyRound size={15} />{' '}
              {recoveryStatus && recoveryStatus.total > 0
                ? 'Regenerar 6 Códigos de Respaldo'
                : 'Generar 6 Códigos de Respaldo'}
            </button>

            {generatedCodes && (
              <div
                style={{
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 10,
                  background: '#fff9ed',
                  border: '1px solid #f7d08a',
                }}
              >
                <div
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--warning)',
                    marginBottom: 8,
                  }}
                >
                  Guardá o imprimí estos códigos ahora. No se volverán a mostrar:
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(120px, 1fr))',
                    gap: 6,
                    fontFamily: 'monospace',
                    fontSize: '0.95rem',
                    fontWeight: 700,
                  }}
                >
                  {generatedCodes.map((code) => (
                    <div
                      key={code}
                      style={{
                        padding: '6px 8px',
                        background: '#fff',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                        textAlign: 'center',
                      }}
                    >
                      {code}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ marginTop: 10 }}
                  onClick={() => window.print()}
                >
                  <Printer size={14} /> Imprimir Códigos
                </button>
              </div>
            )}
          </div>

          <div>
            <strong style={{ fontSize: '0.9rem' }}>
              Cambiar PIN de un Perfil
            </strong>
            <form
              onSubmit={(e) => void handleChangeUserPin(e)}
              className="form-stack"
              style={{ marginTop: 8 }}
            >
              <div className="field">
                <label>Perfil</label>
                <select
                  value={pinTargetUserId}
                  onChange={(e) => setPinTargetUserId(e.target.value)}
                >
                  {state.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Nuevo PIN (4 a 12 caracteres)</label>
                <input
                  type="password"
                  minLength={4}
                  maxLength={12}
                  value={pinNewValue}
                  onChange={(e) => setPinNewValue(e.target.value)}
                  placeholder="Nuevo PIN..."
                  required
                />
              </div>
              <div>
                <button type="submit" className="btn btn-outline btn-sm">
                  Actualizar PIN
                </button>
              </div>
            </form>

            <div
              style={{
                marginTop: 14,
                padding: 10,
                borderRadius: 8,
                background: '#f8faf8',
                border: '1px solid var(--border)',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
              }}
            >
              <strong>Nivel 2 (Rescate Break-Glass en PC servidor):</strong> si se pierden tanto el PIN como los códigos de respaldo, ejecutá en la consola Windows del servidor:{' '}
              <code>npm run reset-manager-pin</code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
