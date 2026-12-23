import React from 'react';
import { Printer, Share2, X } from 'lucide-react';
import {
  type AppConfig,
  type DispatchRecord,
  FREIGHT_OWNER_LABELS,
  type PaymentReceipt,
  RECEPTION_PAYMENT_MODE_LABELS,
  type ShavingReception,
  WOOD_TYPE_LABELS,
} from '../types/domain';

interface RemitoModalProps {
  config: AppConfig;
  dispatch: DispatchRecord;
  onClose: () => void;
}

export const RemitoModal: React.FC<RemitoModalProps> = ({
  config,
  dispatch,
  onClose,
}) => {
  const remitoNum = dispatch.remitoNumber || dispatch.id.slice(-5).toUpperCase();
  const dateStr = new Date(dispatch.timestamp).toLocaleString('es-AR');

  const shareWhatsApp = () => {
    const text = [
      `*REMITO DE SALIDA N° ${remitoNum}*`,
      `Empresa emisora: ${config.companyName}`,
      `Fecha: ${dateStr}`,
      `Cliente / Destino: ${dispatch.clientName}`,
      `Cantidad: ${dispatch.totalPackages} paquetes (~${dispatch.totalKg} kg)`,
      `Pallets: ${dispatch.palletCodes.length > 0 ? dispatch.palletCodes.join(', ') : 'Sueltos'}${(dispatch.resalePackagesCount || 0) > 0 ? ` + ${dispatch.resalePackagesCount} packs reventa` : ''}`,
      dispatch.transportCompany ? `Transporte: ${dispatch.transportCompany}` : '',
      dispatch.driverName ? `Chofer: ${dispatch.driverName}` : '',
      dispatch.vehiclePlate ? `Patente: ${dispatch.vehiclePlate}` : '',
      dispatch.notes ? `Obs: ${dispatch.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 520 }}>
        <div
          className="no-print"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <strong style={{ color: 'var(--primary)' }}>Remito de Salida</strong>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div
          id="printable-remito"
          style={{
            border: '2px solid var(--primary)',
            borderRadius: 10,
            padding: 16,
            background: '#fff',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border)',
              paddingBottom: 10,
              marginBottom: 10,
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: 'var(--primary)' }}>
                {config.companyName}
              </h3>
              <small style={{ color: 'var(--text-muted)' }}>{config.location}</small>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                REMITO N° {remitoNum}
              </div>
              <small style={{ color: 'var(--text-muted)' }}>{dateStr}</small>
            </div>
          </div>

          <div style={{ fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div>
              <strong>Entregado a (Empresa / Cliente):</strong> {dispatch.clientName}
            </div>
            <div>
              <strong>Detalle de Carga:</strong> {dispatch.totalPackages} paquetes
              prensados (~{dispatch.totalKg} kg)
            </div>
            <div>
              <strong>Pallets incluidos:</strong>{' '}
              {dispatch.palletCodes.length > 0
                ? dispatch.palletCodes.join(', ')
                : 'Paquetes sueltos'}
              {dispatch.loosePackagesCount > 0 &&
                dispatch.palletCodes.length > 0 &&
                ` + ${dispatch.loosePackagesCount} sueltos`}
              {(dispatch.resalePackagesCount || 0) > 0 &&
                ` + ${dispatch.resalePackagesCount} packs terminados (reventa)`}
            </div>
            <div
              style={{
                marginTop: 6,
                padding: 10,
                borderRadius: 8,
                background: '#f8f7f3',
                border: '1px solid var(--border)',
              }}
            >
              <strong>Datos del Transporte:</strong>
              <div>Transporte: {dispatch.transportCompany || 'A confirmar / Propio'}</div>
              <div>Chofer: {dispatch.driverName || '-'}</div>
              <div>Patente: {dispatch.vehiclePlate || '-'}</div>
            </div>
            {dispatch.notes && (
              <div>
                <strong>Observaciones:</strong> {dispatch.notes}
              </div>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 16,
              marginTop: 22,
              paddingTop: 12,
              borderTop: '1px dashed var(--border)',
              fontSize: '0.8rem',
              textAlign: 'center',
            }}
          >
            <div>
              <div style={{ height: 24 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Despachó ({dispatch.verifiedBySupervisor || dispatch.operatorName})
              </div>
            </div>
            <div>
              <div style={{ height: 24 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Recibí Conforme (Chofer / Cliente)
              </div>
            </div>
          </div>
        </div>

        <div
          className="no-print"
          style={{
            display: 'flex',
            gap: 8,
            justifyContent: 'flex-end',
            marginTop: 14,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={shareWhatsApp}
          >
            <Share2 size={15} /> Compartir WhatsApp
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.print()}
          >
            <Printer size={15} /> Imprimir / PDF
          </button>
        </div>
      </div>
    </div>
  );
};

interface PaymentReceiptModalProps {
  config: AppConfig;
  receipt: PaymentReceipt;
  onClose: () => void;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  config,
  receipt,
  onClose,
}) => {
  const dateStr = new Date(receipt.timestamp).toLocaleString('es-AR');

  const shareWhatsApp = () => {
    const text = [
      `*COMPROBANTE DE PAGO ${receipt.receiptNumber}*`,
      `Empresa: ${config.companyName}`,
      `Fecha: ${dateStr}`,
      `Operario: ${receipt.operatorName}`,
      `Bolsas completas pagadas: ${receipt.packagesCount} u.`,
      `Valor por bolsa: $${receipt.ratePerBag.toLocaleString('es-AR')}`,
      `*Total abonado: $${receipt.totalAmount.toLocaleString('es-AR')}*`,
    ].join('\n');

    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 460 }}>
        <div
          className="no-print"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <strong style={{ color: 'var(--primary)' }}>Comprobante de Pago</strong>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            border: '2px solid var(--primary)',
            borderRadius: 10,
            padding: 16,
            background: '#fff',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border)',
              paddingBottom: 8,
              marginBottom: 10,
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: 'var(--primary)' }}>
                {config.companyName}
              </h3>
              <small style={{ color: 'var(--text-muted)' }}>Recibo Interno</small>
            </div>
            <div style={{ textAlign: 'right' }}>
              <strong>{receipt.receiptNumber}</strong>
              <div>
                <small style={{ color: 'var(--text-muted)' }}>{dateStr}</small>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.92rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div>
              <strong>Operario:</strong> {receipt.operatorName}
            </div>
            <div>
              <strong>Concepto:</strong> Pago por bolsas completas prensadas
            </div>
            <div>
              <strong>Cantidad liquidada:</strong> {receipt.packagesCount} bolsas
            </div>
            <div>
              <strong>Valor unitario:</strong> $
              {receipt.ratePerBag.toLocaleString('es-AR')}
            </div>
            <div
              style={{
                marginTop: 6,
                padding: 10,
                borderRadius: 8,
                background: '#ecfdf3',
                color: 'var(--success)',
                fontSize: '1.1rem',
                fontWeight: 800,
              }}
            >
              TOTAL PAGADO: ${receipt.totalAmount.toLocaleString('es-AR')}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 16,
              marginTop: 22,
              paddingTop: 12,
              borderTop: '1px dashed var(--border)',
              fontSize: '0.8rem',
              textAlign: 'center',
            }}
          >
            <div>
              <div style={{ height: 22 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Abonó ({receipt.paidBy})
              </div>
            </div>
            <div>
              <div style={{ height: 22 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Recibí Conforme ({receipt.operatorName})
              </div>
            </div>
          </div>
        </div>

        <div
          className="no-print"
          style={{
            display: 'flex',
            gap: 8,
            justifyContent: 'flex-end',
            marginTop: 14,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={shareWhatsApp}
          >
            <Share2 size={15} /> Compartir WhatsApp
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.print()}
          >
            <Printer size={15} /> Imprimir / PDF
          </button>
        </div>
      </div>
    </div>
  );
};

interface ReceptionRemitoModalProps {
  config: AppConfig;
  reception: ShavingReception;
  supplierName: string;
  showPrices?: boolean;
  onClose: () => void;
}

export const ReceptionRemitoModal: React.FC<ReceptionRemitoModalProps> = ({
  config,
  reception,
  supplierName,
  showPrices = false,
  onClose,
}) => {
  const internalNum = 'ING-' + reception.id.slice(-5).toUpperCase();
  const dateStr = new Date(reception.timestamp).toLocaleString('es-AR');
  const modeLabel =
    RECEPTION_PAYMENT_MODE_LABELS[reception.paymentMode || 'por_carga'];
  const freightLabel = reception.freightOwnerType
    ? FREIGHT_OWNER_LABELS[reception.freightOwnerType]
    : 'No especificado';

  const shareWhatsApp = () => {
    const text = [
      `*COMPROBANTE INTERNO DE INGRESO ${internalNum}*`,
      `Planta: ${config.companyName}`,
      `Fecha: ${dateStr}`,
      `Aserradero / Carpintería: ${supplierName}`,
      reception.remitoNumber ? `Remito proveedor: ${reception.remitoNumber}` : '',
      `Material: ${WOOD_TYPE_LABELS[reception.woodType]} · ${(reception.weighedKg || reception.estimatedKg).toLocaleString('es-AR')} kg`,
      `Modalidad: ${modeLabel}`,
      `Flete: ${freightLabel}${reception.freightCarrierName ? ` (${reception.freightCarrierName})` : ''}`,
      reception.notes ? `Obs: ${reception.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 540 }}>
        <div
          className="no-print"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <strong style={{ color: 'var(--primary)' }}>
            Comprobante Interno de Ingreso
          </strong>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div
          id="printable-reception"
          style={{
            border: '2px solid var(--primary)',
            borderRadius: 10,
            padding: 16,
            background: '#fff',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border)',
              paddingBottom: 10,
              marginBottom: 10,
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: 'var(--primary)' }}>
                {config.companyName}
              </h3>
              <small style={{ color: 'var(--text-muted)' }}>{config.location}</small>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 800, fontSize: '1rem' }}>{internalNum}</div>
              <small style={{ color: 'var(--text-muted)' }}>{dateStr}</small>
            </div>
          </div>

          <div style={{ fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div>
              <strong>Aserradero / Carpintería:</strong> {supplierName}
              {reception.remitoNumber ? ` (Remito: ${reception.remitoNumber})` : ''}
            </div>
            <div>
              <strong>Carga recibida:</strong> {WOOD_TYPE_LABELS[reception.woodType]} ·{' '}
              {(reception.weighedKg || reception.estimatedKg).toLocaleString('es-AR')} kg
            </div>
            <div>
              <strong>Modalidad viruta:</strong> {modeLabel}
            </div>

            <div
              style={{
                marginTop: 4,
                padding: 10,
                borderRadius: 8,
                background: '#f8f7f3',
                border: '1px solid var(--border)',
              }}
            >
              <strong>Transporte / Flete (camino separado):</strong>
              <div>Origen: {freightLabel}</div>
              <div>Transportista: {reception.freightCarrierName || '-'}</div>
              <div>
                Chofer / Patente: {reception.freightDriverName || '-'} /{' '}
                {reception.freightPlate || '-'}
              </div>
            </div>

            {showPrices && (
              <div
                style={{
                  marginTop: 4,
                  padding: 10,
                  borderRadius: 8,
                  background: '#ecfdf3',
                  border: '1px solid #b7ebce',
                }}
              >
                <strong>Resumen Valorizado:</strong> Aserradero $
                {reception.costTotal.toLocaleString('es-AR')} + Flete $
                {(reception.freightCost || 0).toLocaleString('es-AR')} ={' '}
                <strong>
                  $
                  {(reception.costTotal + (reception.freightCost || 0)).toLocaleString(
                    'es-AR'
                  )}
                </strong>
              </div>
            )}

            {reception.notes && (
              <div>
                <strong>Observaciones:</strong> {reception.notes}
              </div>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 16,
              marginTop: 22,
              paddingTop: 12,
              borderTop: '1px dashed var(--border)',
              fontSize: '0.8rem',
              textAlign: 'center',
            }}
          >
            <div>
              <div style={{ height: 24 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Recibió en planta ({reception.operatorName})
              </div>
            </div>
            <div>
              <div style={{ height: 24 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Entregó (Chofer / Proveedor)
              </div>
            </div>
          </div>
        </div>

        <div
          className="no-print"
          style={{
            display: 'flex',
            gap: 8,
            justifyContent: 'flex-end',
            marginTop: 14,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={shareWhatsApp}
          >
            <Share2 size={15} /> Compartir WhatsApp
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.print()}
          >
            <Printer size={15} /> Imprimir / PDF
          </button>
        </div>
      </div>
    </div>
  );
};

export interface SettlementData {
  settlementNumber: string;
  timestamp: string;
  kind: 'aserradero' | 'fletero' | 'reventa';
  payeeName: string;
  items: { date: string; description: string; amount: number }[];
  totalAmount: number;
}

interface SettlementReceiptModalProps {
  config: AppConfig;
  settlement: SettlementData;
  onClose: () => void;
}

export const SettlementReceiptModal: React.FC<SettlementReceiptModalProps> = ({
  config,
  settlement,
  onClose,
}) => {
  const kindLabel =
    settlement.kind === 'aserradero'
      ? 'Liquidación a Aserradero / Carpintería'
      : settlement.kind === 'reventa'
      ? 'Liquidación a Proveedor de Packs (Reventa)'
      : 'Liquidación a Fletero / Transportista';

  const shareWhatsApp = () => {
    const text = [
      `*COMPROBANTE DE LIQUIDACIÓN ${settlement.settlementNumber}*`,
      `Empresa: ${config.companyName}`,
      `Concepto: ${kindLabel}`,
      `Beneficiario: ${settlement.payeeName}`,
      `Viajes / Remitos incluidos: ${settlement.items.length}`,
      ...settlement.items.map(
        (it) => `- ${it.date}: ${it.description} ($${it.amount.toLocaleString('es-AR')})`
      ),
      `*TOTAL LIQUIDADO: $${settlement.totalAmount.toLocaleString('es-AR')}*`,
    ].join('\n');

    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 540 }}>
        <div
          className="no-print"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <strong style={{ color: 'var(--primary)' }}>{kindLabel}</strong>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            border: '2px solid var(--primary)',
            borderRadius: 10,
            padding: 16,
            background: '#fff',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--border)',
              paddingBottom: 10,
              marginBottom: 10,
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: 'var(--primary)' }}>
                {config.companyName}
              </h3>
              <small style={{ color: 'var(--text-muted)' }}>{kindLabel}</small>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                {settlement.settlementNumber}
              </div>
              <small style={{ color: 'var(--text-muted)' }}>
                {new Date(settlement.timestamp).toLocaleString('es-AR')}
              </small>
            </div>
          </div>

          <div style={{ fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <div>
              <strong>Beneficiario:</strong> {settlement.payeeName}
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Detalle</th>
                    <th>Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {settlement.items.map((it, idx) => (
                    <tr key={idx}>
                      <td>{it.date}</td>
                      <td>{it.description}</td>
                      <td>${it.amount.toLocaleString('es-AR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                background: '#ecfdf3',
                border: '1px solid #b7ebce',
                fontSize: '1.05rem',
              }}
            >
              <strong>Total Liquidado:</strong> $
              {settlement.totalAmount.toLocaleString('es-AR')}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 16,
              marginTop: 22,
              paddingTop: 12,
              borderTop: '1px dashed var(--border)',
              fontSize: '0.8rem',
              textAlign: 'center',
            }}
          >
            <div>
              <div style={{ height: 24 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Autorizó / Pagó (Gerencia)
              </div>
            </div>
            <div>
              <div style={{ height: 24 }} />
              <div style={{ borderTop: '1px solid #888', paddingTop: 4 }}>
                Recibió Conforme ({settlement.payeeName})
              </div>
            </div>
          </div>
        </div>

        <div
          className="no-print"
          style={{
            display: 'flex',
            gap: 8,
            justifyContent: 'flex-end',
            marginTop: 14,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={shareWhatsApp}
          >
            <Share2 size={15} /> Compartir WhatsApp
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.print()}
          >
            <Printer size={15} /> Imprimir / PDF
          </button>
        </div>
      </div>
    </div>
  );
};
