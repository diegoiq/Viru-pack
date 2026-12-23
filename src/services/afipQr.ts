import type { InvoiceKind } from '../types/domain';

export interface ExtractedAfipInvoiceData {
  source: 'qr_afip' | 'pdf_text' | 'manual';
  date?: string;
  invoiceKind?: InvoiceKind;
  invoiceNumber?: string;
  emitterCuit?: string;
  receiverDoc?: string;
  totalAmount?: number;
  cae?: string;
  message: string;
}

const MAX_INVOICE_FILE_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
const ALLOWED_INVOICE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function mapAfipTipoCmp(code: number): InvoiceKind {
  switch (code) {
    case 1:
      return 'Factura A';
    case 6:
      return 'Factura B';
    case 11:
      return 'Factura C';
    case 51:
      return 'Factura M';
    case 2:
    case 7:
    case 12:
    case 52:
      return 'Nota de Débito';
    case 3:
    case 8:
    case 13:
    case 53:
      return 'Nota de Crédito';
    default:
      return 'Factura A';
  }
}

export function formatCuit(raw: string | number | undefined): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`;
  }
  return digits || undefined;
}

function decodeBase64Utf8(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function parseAfipQrUrl(rawText: string): ExtractedAfipInvoiceData | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(
    /https?:\/\/(?:www\.)?(?:afip|arca)\.gob\.ar\/fe\/qr\/\?p=([A-Za-z0-9\-_+/=]+)/i
  );
  const b64Candidate = urlMatch ? urlMatch[1] : trimmed;

  try {
    const jsonStr = decodeBase64Utf8(decodeURIComponent(b64Candidate));
    const parsed = JSON.parse(jsonStr) as {
      ver?: number;
      fecha?: string;
      cuit?: number | string;
      ptoVta?: number;
      tipoCmp?: number;
      nroCmp?: number;
      importe?: number;
      nroDocRec?: number | string;
      codAut?: number | string;
    };

    if (!parsed || typeof parsed !== 'object' || !parsed.fecha) {
      return null;
    }

    const pto = String(Number(parsed.ptoVta) || 0).padStart(5, '0');
    const nro = String(Number(parsed.nroCmp) || 0).padStart(8, '0');
    const invoiceNumber =
      parsed.ptoVta !== undefined && parsed.nroCmp !== undefined
        ? `${pto}-${nro}`
        : undefined;
    const invoiceKind =
      typeof parsed.tipoCmp === 'number'
        ? mapAfipTipoCmp(parsed.tipoCmp)
        : undefined;

    return {
      source: 'qr_afip',
      date: typeof parsed.fecha === 'string' ? parsed.fecha.slice(0, 10) : undefined,
      invoiceKind,
      invoiceNumber,
      emitterCuit: formatCuit(parsed.cuit),
      receiverDoc: formatCuit(parsed.nroDocRec),
      totalAmount:
        typeof parsed.importe === 'number' && Number.isFinite(parsed.importe)
          ? parsed.importe
          : undefined,
      cae: parsed.codAut ? String(parsed.codAut) : undefined,
      message: `QR AFIP/ARCA decodificado: ${invoiceKind || 'Comprobante'} ${invoiceNumber || ''}${parsed.importe ? ` · $${parsed.importe.toLocaleString('es-AR')}` : ''}`,
    };
  } catch {
    return null;
  }
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

async function tryScanQrFromImage(
  file: File
): Promise<ExtractedAfipInvoiceData | null> {
  const win = window as unknown as {
    BarcodeDetector?: NativeBarcodeDetectorConstructor;
  };
  if (typeof win.BarcodeDetector !== 'function') return null;

  try {
    const detector = new win.BarcodeDetector({ formats: ['qr_code'] });
    const bitmap = await createImageBitmap(file);
    try {
      const codes = await detector.detect(bitmap);
      for (const c of codes) {
        if (c.rawValue) {
          const parsed = parseAfipQrUrl(c.rawValue);
          if (parsed) return parsed;
        }
      }
    } finally {
      bitmap.close();
    }
  } catch {
    // Fallback graceful si el navegador o imagen no permite detección nativa
  }
  return null;
}

async function tryExtractFromPdf(
  file: File
): Promise<ExtractedAfipInvoiceData | null> {
  try {
    const buf = await file.arrayBuffer();
    const text = new TextDecoder('latin1').decode(new Uint8Array(buf));

    // 1. Buscar enlace QR AFIP/ARCA embebido dentro del PDF
    const qrRes = parseAfipQrUrl(text);
    if (qrRes) return qrRes;

    // 2. Fallback básico para PDFs con texto legible sin compresión
    const caeMatch = text.match(/CAE(?:\s*N[°ro.]*)?\s*[:-]?\s*(\d{14})/i);
    const compMatch = text.match(/(\d{4,5})\s*-\s*(\d{8})/);
    const cuitMatch = text.match(/(\d{2}-\d{8}-\d)/);
    if (caeMatch || compMatch) {
      return {
        source: 'pdf_text',
        invoiceNumber: compMatch
          ? `${compMatch[1].padStart(5, '0')}-${compMatch[2]}`
          : undefined,
        emitterCuit: cuitMatch ? cuitMatch[1] : undefined,
        cae: caeMatch ? caeMatch[1] : undefined,
        message: 'Se detectaron datos parciales del PDF; revisá y completá el importe.',
      };
    }
  } catch {
    // ignore PDF parse fallback error
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export async function processUploadedInvoiceFile(file: File): Promise<
  | {
      ok: true;
      fileDataUrl: string;
      fileName: string;
      fileMimeType: string;
      extracted: ExtractedAfipInvoiceData;
    }
  | { ok: false; error: string }
> {
  if (!ALLOWED_INVOICE_MIMES.has(file.type)) {
    return {
      ok: false,
      error: 'Formato no permitido. Subí un PDF o imagen (JPG, PNG, WEBP).',
    };
  }
  if (file.size > MAX_INVOICE_FILE_BYTES) {
    return {
      ok: false,
      error: 'El archivo supera 1.5 MB. Comprimilo o sacá una foto más liviana.',
    };
  }

  const fileDataUrl = await readFileAsDataUrl(file);
  let extracted: ExtractedAfipInvoiceData | null = null;

  if (file.type.startsWith('image/')) {
    extracted = await tryScanQrFromImage(file);
  } else if (file.type === 'application/pdf') {
    extracted = await tryExtractFromPdf(file);
  }

  return {
    ok: true,
    fileDataUrl,
    fileName: file.name,
    fileMimeType: file.type,
    extracted: extracted || {
      source: 'manual',
      message:
        'Archivo adjuntado. No se detectó QR AFIP legible: completá los datos o pegá el enlace del QR.',
    },
  };
}
