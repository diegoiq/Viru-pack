import React, { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Factory,
  FileSpreadsheet,
  HelpCircle,
  KeyRound,
  Landmark,
  Printer,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { type AppConfig, type Role, ROLE_LABELS } from '../types/domain';

interface Props {
  role: Role;
  config: AppConfig;
}

interface ManualSection {
  id: string;
  roles: Role[];
  category: 'operacion' | 'stock' | 'finanzas' | 'afip' | 'seguridad';
  title: string;
  summary: string;
  icon: React.ReactNode;
  steps: string[];
  tips?: string[];
}

interface FaqItem {
  id: string;
  roles: Role[];
  question: string;
  answer: string;
}

export const HelpManualPanel: React.FC<Props> = ({ role, config }) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<
    'all' | ManualSection['category']
  >('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  const sections: ManualSection[] = useMemo(
    () => [
      {
        id: 'sec-operario',
        roles: ['operario', 'supervisor', 'gerente'],
        category: 'operacion',
        title: '1. Operación en Planta (Prensa y Paquetes)',
        summary:
          'Cómo registrar los paquetes prensados del turno, bolsas usadas/rotas y novedades de máquina.',
        icon: <Factory size={18} />,
        steps: [
          'Ingresá con tu PIN personal y revisá arriba si hay alguna Consigna del Gerente (tocar "Confirmar lectura").',
          'Seleccioná fecha, turno (Mañana/Tarde), madera y cantidad de paquetes cerrados (13 a 15 kg promedio).',
          'Indicá las bolsas rotas (si hubo): el sistema descuenta automáticamente la viruta consumida y las bolsas usadas.',
          'Si la prensa tuvo demoras o falla mecánica, marcá "Reportar novedad en máquina" y describí el problema para alertar a Gerencia.',
        ],
        tips: [
          'Los datos se sincronizan automáticamente cada 10 segundos con la PC central (o podés tocar "Sync 10s").',
        ],
      },
      {
        id: 'sec-supervisor',
        roles: ['supervisor', 'gerente'],
        category: 'operacion',
        title: '2. Supervisión (Checklist, Muestreo y Cierre de Turno)',
        summary:
          'Control previo de la prensa hidráulica, muestreo de calidad 13–15 kg y arqueo de paquetes.',
        icon: <ClipboardCheck size={18} />,
        steps: [
          'Al iniciar el turno, completá el Checklist de Prensa (nivel de aceite, temperatura de termosellado, guardas de seguridad y bolsas).',
          'Durante la jornada, cargá Muestreos de Calidad pesando paquetes de muestra para verificar compactación y sellado.',
          'Al finalizar el turno, cargá el Cierre de Turno contando los paquetes reales para contrastar con lo declarado por el operario.',
        ],
      },
      {
        id: 'sec-recepcion',
        roles: ['supervisor', 'gerente'],
        category: 'stock',
        title: '3. Recepción de Viruta y Fletes',
        summary:
          'Registro de ingresos de viruta suelta desde aserraderos (por carga o por tonelada) y control de fletes.',
        icon: <Truck size={18} />,
        steps: [
          'Elegí la modalidad del viaje: "Por carga" (monto fijo) o "Por tonelada" (calcula según peso pesado/estimado).',
          'Indicá proveedor/aserradero, madera, humedad, volumen en m³ o kg pesados y sacá foto/audio del remito si hace falta.',
          'Asigná el fletero (tercero, proveedor o propio) para llevar la cuenta corriente separada de aserraderos vs. transportistas.',
        ],
        tips: [
          'El consumo de viruta en planta descuenta en orden FIFO (primero los ingresos más antiguos).',
        ],
      },
      {
        id: 'sec-stock-reventa',
        roles: ['supervisor', 'gerente'],
        category: 'stock',
        title: '4. Stock, Pallets y Packs Terminados (Reventa)',
        summary:
          'Armado de pallets propios, reposición de bolsas y compras de packs terminados para reventa.',
        icon: <ShoppingBag size={18} />,
        steps: [
          'Armado de Pallets: abrí un pallet con paquetes sueltos propios, sumá (+1 / +5) hasta completar capacidad y cerrá la estiba.',
          'Compra de Bolsas (Gerente): cargá las bolsas compradas (+ cantidad y costo) para controlar el stock mínimo.',
          'Packs Terminados de Reventa (Gerente): cargá los packs comprados ya hechos en "Compra de Packs Terminados para Reventa". Suman a un stock separado sin alterar los rendimientos ni costos de la prensa propia.',
        ],
      },
      {
        id: 'sec-despachos-cobros',
        roles: ['supervisor', 'gerente'],
        category: 'stock',
        title: '5. Envíos / Despachos, Remitos y Cobros de Clientes',
        summary:
          'Salidas de mercadería (pallets propios, sueltos y/o packs de reventa) y seguimiento de cuenta corriente.',
        icon: <Send size={18} />,
        steps: [
          'Seleccioná los pallets estibados a cargar, paquetes sueltos propios y/o packs de reventa (pueden ir mezclados en el mismo envío).',
          'Completá cliente, transporte/chofer/patente y N° de remito; luego podés imprimir o enviar el Remito por WhatsApp.',
          'Cobros (Gerente): en la tabla de envíos, tocá "Cobrar" para registrar pagos totales o parciales (transferencia, depósito, efectivo o cheque) acreditando directo en el Banco o Caja elegida.',
        ],
      },
      {
        id: 'sec-tesoreria',
        roles: ['gerente'],
        category: 'finanzas',
        title: '6. Tesorería: Cajas (AFIP / Caja 2), Bancos e Impuestos',
        summary:
          'Control de saldos reales, múltiples cajas/bancos, IIBB, Impuesto al Cheque y pases internos.',
        icon: <Landmark size={18} />,
        steps: [
          'Agregar Cajas/Bancos: usá "+ Caja Fiscal / AFIP", "+ Caja 2" o "+ Nuevo Banco" para administrar tus cuentas por separado.',
          'Movimientos: cargá depósitos, transferencias recibidas, retiros o pases atómicos entre Caja y Banco.',
          'Impuestos Bancarios: desde la pestaña "IIBB / Imp. al Cheque / Gastos Bancarios" descontá débitos automáticos de IIBB, Ley 25.413, SIRCREB y comisiones.',
          'Anulación segura: por trazabilidad contable los movimientos no se borran; el botón "Anular" genera un contraasiento inverso y sella el motivo en la auditoría cifrada.',
        ],
      },
      {
        id: 'sec-facturas',
        roles: ['gerente'],
        category: 'finanzas',
        title: '7. Facturas Digitales (Subida PDF/Foto + QR AFIP/ARCA)',
        summary:
          'Archivo digital de comprobantes emitidos y recibidos con lectura automática del QR oficial.',
        icon: <Boxes size={18} />,
        steps: [
          'En Tesorería → "Subir Factura Digital (QR AFIP)", subí el PDF o foto (máx. 1.5 MB) o pegá la URL del QR AFIP.',
          'Si el QR es legible, se completan automáticamente fecha, tipo (Factura A/B/C/NC), punto de venta-número, CUIT, CAE e importe.',
          'Clasificá como "Fiscal / AFIP (Blanco)" o "Interno / Caja 2" y vinculala a un envío si corresponde.',
          'Si necesitás corregir Neto, IVA, Exento o período de imputación, usá el botón Editar (lápiz) indicando el motivo.',
        ],
      },
      {
        id: 'sec-afip',
        roles: ['gerente'],
        category: 'afip',
        title: '8. Gestiones AFIP / ARCA, Libros IVA y Optimizador Legal',
        summary:
          'Herramientas editables para preparar declaraciones, simular cierre del mes y recuperar créditos fiscales.',
        icon: <FileSpreadsheet size={18} />,
        steps: [
          'Configurá tu Perfil Fiscal editable (CUIT, Condición IVA, alícuotas IVA e IIBB Misiones, % computable de Imp. al Cheque y tope Monotributo).',
          'Revisá el "Optimizador Legal": detecta compras/gastos sin Factura A cargada, beneficio MiPyME 100% en Imp. al Cheque, saldos a favor del mes anterior y retenciones SIRCREB.',
          'Usá "Comprobantes ARCA" para copiar los datos calculados de envíos pendientes hacia Comprobantes en Línea y subir la factura emitida.',
          'En "Libros IVA y Ajustes" cargá saldos anteriores o deducciones de tu contador y descargá Libro IVA Ventas CSV, Libro IVA Compras CSV o el Resumen Imprimible.',
          'Usá el "Simulador Cierre Mes" para probar escenarios antes de facturar sin alterar tus registros reales.',
        ],
      },
      {
        id: 'sec-admin-tecnico',
        roles: ['admin_tecnico', 'gerente'],
        category: 'seguridad',
        title: '9. Perfil Admin Técnico (Creador — Cero Dinero)',
        summary:
          'Acceso de soporte técnico aislado de toda información financiera, bancaria y fiscal.',
        icon: <Activity size={18} />,
        steps: [
          'El servidor bloquea y vacía automáticamente Tesorería, cobros, facturas, AFIP, costos y precios para este perfil (solo lectura).',
          'Muestra salud de sincronización, tamaño de disco, integridad criptográfica HMAC-SHA256 de la auditoría y cantidades físicas de materia prima y producción.',
          'El Gerente puede Pausar o Activar este perfil en un clic desde Usuarios y Ajustes.',
        ],
      },
      {
        id: 'sec-seguridad',
        roles: ['operario', 'supervisor', 'gerente', 'admin_tecnico'],
        category: 'seguridad',
        title: 'Seguridad, PINs Cifrados y Recuperación de Clave',
        summary:
          'Protección de accesos por PIN con hash scrypt, códigos de respaldo y auditoría inviolable.',
        icon: <KeyRound size={18} />,
        steps: [
          'Cada usuario accede únicamente con su PIN personal (se verifica en servidor mediante hash scrypt y cookie HttpOnly firmada; tras 5 intentos fallidos se bloquea temporalmente).',
          'Gerencia: desde Usuarios y Ajustes generá e imprimí tus 6 Códigos de Recuperación de un solo uso para restablecer tu PIN desde el login si lo olvidás.',
          'Rescate de emergencia en PC servidor (Break-Glass): si se pierden PIN y códigos, ejecutá en consola de Windows: npm run reset-manager-pin.',
        ],
        tips: [
          'Toda edición, anulación o recuperación queda registrada en la cadena cifrada AES-256-GCM + HMAC-SHA256.',
        ],
      },
    ],
    []
  );

  const faqs: FaqItem[] = useMemo(
    () => [
      {
        id: 'faq-pin',
        roles: ['gerente', 'supervisor', 'operario', 'admin_tecnico'],
        question: '¿Qué hago si el Gerente olvida su PIN de acceso?',
        answer:
          'En la pantalla de ingreso tocá "¿Olvidaste tu PIN de Gerencia?" e ingresá uno de los 6 códigos de recuperación impresos junto con el nuevo PIN. Si también se perdieron los códigos, en la PC donde corre el servidor ejecutá "npm run reset-manager-pin" en la consola.',
      },
      {
        id: 'faq-mov-error',
        roles: ['gerente'],
        question: 'Cargué mal un importe en Banco o Caja, ¿por qué no se puede borrar?',
        answer:
          'Por seguridad contable antifraude los movimientos confirmados son inmutables. Usá el botón "Anular" en el libro de movimientos: esto genera un contraasiento automático por el mismo importe y deja el motivo sellado en la auditoría cifrada.',
      },
      {
        id: 'faq-reventa',
        roles: ['gerente', 'supervisor'],
        question: '¿Los packs terminados que compramos para revender afectan el rendimiento de la prensa?',
        answer:
          'No. Se registran en un stock separado ("Packs Reventa") y sus costos no se mezclan con el "Costo Real / Paquete" fabricado en planta ni consumen viruta suelta ni bolsas.',
      },
      {
        id: 'faq-qr',
        roles: ['gerente'],
        question: '¿Cómo logro que la factura cargue sus datos automáticamente?',
        answer:
          'Subiendo el PDF original de AFIP/ARCA o una foto nítida donde se vea el código QR (en Chrome/Android/Edge compatibles), o pegando directamente el enlace "https://www.afip.gob.ar/fe/qr/?p=..." en el campo QR. El sistema extrae fecha, tipo, número, CUIT, CAE e importe al instante.',
      },
      {
        id: 'faq-cajas',
        roles: ['gerente'],
        question: '¿Puedo manejar dos Cajas separadas (por ejemplo AFIP y Caja 2)?',
        answer:
          'Sí. En Tesorería tenés los accesos directos "+ Caja Fiscal / AFIP" y "+ Caja 2" para crear cajas independientes, ver sus saldos por separado y hacer pases entre cajas o hacia bancos.',
      },
      {
        id: 'faq-sync',
        roles: ['operario', 'supervisor', 'gerente', 'admin_tecnico'],
        question: '¿Cómo funciona si se corta internet en el galpón?',
        answer:
          'La app es una PWA con guardado local y re-sincronización cada 10 segundos. Apenas vuelve la conexión con el servidor central, podés tocar "Sync 10s" en la barra superior para asegurar la actualización.',
      },
    ],
    []
  );

  const visibleSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sections.filter((s) => {
      if (!s.roles.includes(role)) return false;
      if (catFilter !== 'all' && s.category !== catFilter) return false;
      if (!q) return true;
      const hay = `${s.title} ${s.summary} ${s.steps.join(' ')} ${(s.tips || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [sections, role, catFilter, search]);

  const visibleFaqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return faqs.filter((f) => {
      if (!f.roles.includes(role)) return false;
      if (!q) return true;
      return `${f.question} ${f.answer}`.toLowerCase().includes(q);
    });
  }, [faqs, role, search]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Manual de Uso y Ayuda ({ROLE_LABELS[role]})</h2>
          <p>
            Guía paso a paso de {config.companyName} adaptada a tu perfil de acceso y preguntas frecuentes.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm no-print"
          onClick={() => window.print()}
        >
          <Printer size={15} /> Imprimir / Guardar PDF
        </button>
      </div>

      {/* Buscador y Filtros */}
      <div className="card no-print">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flex: '1 1 260px',
            }}
          >
            <Search size={17} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Buscar en el manual (ej. QR, reventa, contraasiento, PIN, IVA)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
              }}
            />
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['all', 'Todo'],
                ['operacion', 'Planta'],
                ['stock', 'Stock / Envíos'],
                ...(role === 'gerente'
                  ? ([
                      ['finanzas', 'Bancos / Facturas'],
                      ['afip', 'AFIP / ARCA'],
                    ] as const)
                  : []),
                ['seguridad', 'Seguridad / PIN'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`btn btn-sm ${
                  catFilter === k ? 'btn-primary' : 'btn-outline'
                }`}
                onClick={() =>
                  setCatFilter(k as 'all' | ManualSection['category'])
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Capítulos del Manual */}
      {visibleSections.length === 0 ? (
        <div className="card">
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            No se encontraron secciones del manual para &quot;{search}&quot;.
          </p>
        </div>
      ) : (
        <div className="grid-2">
          {visibleSections.map((sec) => (
            <div key={sec.id} className="card">
              <h3 className="card-title">
                {sec.icon} {sec.title}
              </h3>
              <p
                style={{
                  fontSize: '0.86rem',
                  color: 'var(--text-muted)',
                  marginTop: 0,
                }}
              >
                {sec.summary}
              </p>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: '0.86rem',
                }}
              >
                {sec.steps.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ol>
              {sec.tips && sec.tips.length > 0 && (
                <div
                  style={{
                    marginTop: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: '#ecfdf3',
                    border: '1px solid #abefc6',
                    fontSize: '0.82rem',
                    color: 'var(--primary)',
                  }}
                >
                  <strong>Tip:</strong> {sec.tips.join(' ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Preguntas Frecuentes */}
      {visibleFaqs.length > 0 && (
        <div className="card">
          <h3 className="card-title">
            <HelpCircle size={19} /> Preguntas Frecuentes (FAQ)
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {visibleFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div
                  key={faq.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                    background: '#fcfbf8',
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFaqId(isOpen ? null : faq.id)
                    }
                    style={{
                      width: '100%',
                      border: 'none',
                      background: 'transparent',
                      padding: '10px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      color: 'var(--primary)',
                    }}
                  >
                    <span>{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp size={16} />
                    ) : (
                      <ChevronDown size={16} />
                    )}
                  </button>
                  {isOpen && (
                    <div
                      style={{
                        padding: '0 12px 12px',
                        fontSize: '0.85rem',
                        color: 'var(--text)',
                      }}
                    >
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        className="card"
        style={{
          background: '#f8faf8',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          fontSize: '0.84rem',
          color: 'var(--text-muted)',
        }}
      >
        <ShieldCheck size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
        <div>
          <BookOpen size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Este manual solo muestra las funciones habilitadas para tu rol (
          <strong>{ROLE_LABELS[role]}</strong>) respetando las políticas de privacidad y seguridad de{' '}
          <strong>{config.companyName}</strong>.
        </div>
      </div>
    </div>
  );
};
