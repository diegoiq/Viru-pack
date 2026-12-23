import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  type AuditChainReport,
  downloadEncryptedAuditFile,
  fetchAuditChainReport,
} from '../services/audit';
import { useToast } from './ToastNotification';

interface Props {
  onClose: () => void;
}

export const AuditLogModal: React.FC<Props> = ({ onClose }) => {
  const { notify } = useToast();
  const [report, setReport] = useState<AuditChainReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    const data = await fetchAuditChainReport();
    if (!data) {
      notify(
        'No se pudo conectar con el servidor de auditoría cifrada.',
        'error'
      );
    }
    setReport(data);
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadReport();
    }, 10);
    return () => window.clearTimeout(t);
  }, [loadReport]);

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 860 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={20} style={{ color: 'var(--primary)' }} />
            <div>
              <strong style={{ color: 'var(--primary)', fontSize: '1.05rem' }}>
                Registro de Auditoría Inviolable (Cifrado)
              </strong>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Cadena append-only AES-256-GCM + HMAC-SHA256 — No editable ni
                borrable
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={onClose}
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        {report && (
          <div
            className={`alert ${report.integrity.valid ? 'success' : 'danger'}`}
            style={{
              marginBottom: 14,
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              {report.integrity.valid ? (
                <ShieldCheck size={20} />
              ) : (
                <AlertTriangle size={20} />
              )}
              <div>
                <strong>
                  {report.integrity.valid
                    ? 'Integridad Criptográfica Verificada (Cadena Intacta)'
                    : `ALERTA: Se detectó alteración en la secuencia #${report.integrity.tamperedAtSeq}`}
                </strong>
                <div style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>
                  Registros: <strong>{report.integrity.totalEntries}</strong> ·{' '}
                  Algoritmo: {report.integrity.algorithm} · Hash cabeza:{' '}
                  <code>{report.integrity.headHash.slice(0, 18)}...</code>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => void loadReport()}
                disabled={loading}
              >
                <RefreshCw size={14} /> Verificar
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  downloadEncryptedAuditFile();
                  notify('Descargando log cifrado (.enc.jsonl).', 'success');
                }}
              >
                <Download size={14} /> Descargar Cifrado
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Verificando firma HMAC y descifrando registros...
          </p>
        ) : !report || report.entries.length === 0 ? (
          <div
            style={{
              padding: 18,
              borderRadius: 10,
              background: '#f8faf8',
              border: '1px solid var(--border)',
              fontSize: '0.88rem',
              color: 'var(--text-muted)',
            }}
          >
            Aún no se registraron ediciones ni eliminaciones por parte de
            Gerencia. Cada vez que se edite o borre una carga, lote, envío o
            flete, quedará sellado criptográficamente aquí.
          </div>
        ) : (
          <div className="table-wrap" style={{ maxHeight: '55dvh' }}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Fecha / Hora</th>
                  <th>Acción</th>
                  <th>Módulo / Detalle</th>
                  <th>Motivo</th>
                  <th>Firma Hash</th>
                  <th>Snapshot</th>
                </tr>
              </thead>
              <tbody>
                {report.entries.map((entry) => {
                  const p = entry.payload;
                  const isExpanded = expandedSeq === entry.seq;
                  return (
                    <React.Fragment key={entry.seq}>
                      <tr>
                        <td>
                          <strong>#{entry.seq}</strong>
                        </td>
                        <td>
                          {new Date(entry.timestamp).toLocaleDateString('es-AR')}
                          <div
                            style={{
                              fontSize: '0.74rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {new Date(entry.timestamp).toLocaleTimeString(
                              'es-AR'
                            )}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              entry.tampered
                                ? 'observado'
                                : p?.action === 'ELIMINAR' ||
                                  p?.action === 'VACIAR_SISTEMA'
                                ? 'observado'
                                : 'pendiente'
                            }`}
                          >
                            {entry.tampered ? 'ALTERADO' : p?.action || 'N/A'}
                          </span>
                        </td>
                        <td>
                          <strong>{p?.entityType || '-'}</strong>
                          <div
                            style={{
                              fontSize: '0.78rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {p?.summary || '-'}
                          </div>
                          <div
                            style={{
                              fontSize: '0.72rem',
                              color: 'var(--text-muted)',
                            }}
                          >
                            Por: {p?.actorName || '-'}
                          </div>
                        </td>
                        <td style={{ fontSize: '0.82rem' }}>
                          {p?.reason || '-'}
                        </td>
                        <td style={{ fontSize: '0.72rem' }}>
                          <code>{entry.entryHash.slice(0, 12)}...</code>
                          <div style={{ color: 'var(--text-muted)' }}>
                            prev: <code>{entry.prevHash.slice(0, 8)}...</code>
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() =>
                              setExpandedSeq(isExpanded ? null : entry.seq)
                            }
                          >
                            {isExpanded ? 'Ocultar' : 'Ver'}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={7} style={{ background: '#f8faf8' }}>
                            <div
                              style={{
                                display: 'grid',
                                gap: 8,
                                fontSize: '0.78rem',
                              }}
                            >
                              <div>
                                <strong>Ciphertext en disco (AES-256-GCM):</strong>{' '}
                                <code>{entry.ciphertextPreview}</code>
                              </div>
                              <div>
                                <strong>Antes:</strong>
                                <pre
                                  style={{
                                    margin: '4px 0',
                                    padding: 8,
                                    background: '#fff',
                                    border: '1px solid var(--border)',
                                    borderRadius: 6,
                                    overflowX: 'auto',
                                    maxHeight: 160,
                                  }}
                                >
                                  {JSON.stringify(p?.beforeSnapshot, null, 2)}
                                </pre>
                              </div>
                              {p?.afterSnapshot !== null &&
                                p?.afterSnapshot !== undefined && (
                                  <div>
                                    <strong>Después:</strong>
                                    <pre
                                      style={{
                                        margin: '4px 0',
                                        padding: 8,
                                        background: '#fff',
                                        border: '1px solid var(--border)',
                                        borderRadius: 6,
                                        overflowX: 'auto',
                                        maxHeight: 160,
                                      }}
                                    >
                                      {JSON.stringify(p?.afterSnapshot, null, 2)}
                                    </pre>
                                  </div>
                                )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
