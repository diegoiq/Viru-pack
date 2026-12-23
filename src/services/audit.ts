export type AuditActionKind =
  | 'EDITAR'
  | 'ELIMINAR'
  | 'VACIAR_SISTEMA'
  | 'CREAR_MOVIMIENTO_TESORERIA'
  | 'ANULAR_MOVIMIENTO_TESORERIA'
  | 'REGISTRAR_COBRO_CLIENTE'
  | 'COMPRA_PACKS_REVENTA'
  | 'AJUSTE_STOCK_REVENTA'
  | 'REGISTRAR_FACTURA'
  | 'EDITAR_FACTURA'
  | 'ANULAR_FACTURA'
  | 'ACTUALIZAR_GESTION_AFIP'
  | 'RECUPERACION_PIN_GERENTE'
  | 'REGENERAR_CODIGOS_RECUPERACION';

export interface AuditEntryInput {
  action: AuditActionKind;
  entityType: string;
  entityId: string;
  summary: string;
  reason: string;
  actorName: string;
  actorRole: string;
  beforeSnapshot: unknown;
  afterSnapshot: unknown;
}

export interface DecodedAuditEntry {
  seq: number;
  timestamp: string;
  prevHash: string;
  entryHash: string;
  iv: string;
  authTag: string;
  ciphertextPreview: string;
  tampered: boolean;
  payload: AuditEntryInput | null;
}

export interface AuditChainReport {
  integrity: {
    valid: boolean;
    totalEntries: number;
    headHash: string;
    algorithm: string;
    tamperedAtSeq?: number;
  };
  entries: DecodedAuditEntry[];
}

export async function recordEncryptedAudit(
  entry: AuditEntryInput
): Promise<{ ok: boolean; seq?: number; entryHash?: string }> {
  try {
    const res = await fetch('/api/audit', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify(entry),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as {
      ok?: boolean;
      seq?: number;
      entryHash?: string;
    };
    return {
      ok: Boolean(data.ok),
      seq: data.seq,
      entryHash: data.entryHash,
    };
  } catch {
    return { ok: false };
  }
}

export async function fetchAuditChainReport(): Promise<AuditChainReport | null> {
  try {
    const res = await fetch(`/api/audit?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return (await res.json()) as AuditChainReport;
  } catch {
    return null;
  }
}

export function downloadEncryptedAuditFile(): void {
  const a = document.createElement('a');
  a.href = `/api/audit/raw?t=${Date.now()}`;
  a.download = `virupak-audit-cifrado-${new Date().toISOString().slice(0, 10)}.enc.jsonl`;
  a.click();
}
