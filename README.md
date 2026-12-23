# ViruPack — Gestión de Planta, Stock, Tesorería y Facturación

Aplicación web progresiva (**PWA**) orientada a la gestión operativa, comercial, financiera y tributaria de plantas de viruta prensada y comercialización de packs sanitarios.

---

## Módulos Principales

* **Operación en Planta**: registro de producción por turno, consumo de viruta e insumos (bolsas), control de roturas y reporte de novedades mecánicas.
* **Supervisión y Calidad**: checklist previo de prensa hidráulica, muestreo de peso por paquete, cierre de turno y verificación física de despachos.
* **Recepción de Materia Prima y Fletes**: registro de ingresos por carga o por tonelada, seguimiento de saldos FIFO, adjuntos de remito y liquidación separada entre aserraderos y transportistas.
* **Stock, Pallets y Packs de Reventa**: armado y estiba de pallets propios, reposición de bolsas e inventario separado de packs terminados adquiridos para reventa (sin alterar métricas ni costos de fabricación propia).
* **Envíos / Despachos y Cuenta Corriente**: salidas mixtas (pallets propios, sueltos y packs de reventa), remitos imprimibles/compartibles, cobros totales o parciales, registro de anticipos de clientes y extracto cronológico por cliente.
* **Tesorería (Cajas, Bancos e Impuestos)**: administración de múltiples cajas y cuentas bancarias, depósitos, transferencias, pases entre cuentas, impuestos bancarios (IIBB, Impuesto al Cheque, retenciones y comisiones) y contraasientos auditados.
* **Facturas Digitales**: carga de comprobantes en PDF o imagen con decodificación automática de códigos QR oficiales de ARCA/AFIP.
* **Gestiones AFIP / ARCA**: perfil fiscal parametrizable, asistente para emisión en Comprobantes en Línea, Libros IVA Ventas y Compras (exportación CSV), simulador de cierre mensual, checklist personalizable y asistente de optimización legal de recursos.
* **Manual y Ayuda Integrada**: guía paso a paso filtrada según el rol del usuario autenticado y preguntas frecuentes.

---

## Roles y Control de Acceso

| Rol | Alcance |
| :--- | :--- |
| **Gerente** | Acceso integral a planta, finanzas, tesorería, facturas, gestión fiscal, configuración de usuarios y auditoría. |
| **Supervisor** | Control operativo de planta, muestreos, recepciones, stock físico y verificación de despachos (sin acceso a tesorería ni datos fiscales). |
| **Operario** | Registro de producción del turno, lectura de consignas y reporte de novedades de máquina. |
| **Admin Técnico** | Vista de solo lectura enfocada en salud del sistema, integridad técnica y cantidades físicas de materia prima/producción, con bloqueo total de datos monetarios y bancarios. |

---

## Arquitectura y Seguridad

* **Frontend**: React 19, TypeScript, Vite y `vite-plugin-pwa`.
* **Backend / Middleware**: API integrada en Node.js/Vite con sincronización de estado multi-dispositivo.
* **Autenticación y Autorización**:
  * Verificación de credenciales en servidor con hashing robusto y sesiones firmadas mediante cookies `HttpOnly` (`SameSite=Strict`).
  * Protección contra fuerza bruta mediante limitación de intentos por IP.
  * Control de acceso por rol (RBAC) y redacción de información sensible aplicada directamente en el servidor.
* **Integridad y Auditoría**:
  * Inmutabilidad de movimientos financieros y comprobantes (correcciones mediante contraasiento/anulación trazable).
  * Registro de auditoría cifrado *append-only* con verificación criptográfica de cadena.
* **Recuperación de Acceso**:
  * Códigos de respaldo de un solo uso administrables desde la configuración de Gerencia.
  * Rescate local desde la consola del servidor mediante `npm run reset-manager-pin` (requiere acceso físico/local al equipo anfitrión).

---

## Puesta en Marcha

### Requisitos
* Node.js 20+
* npm

### Instalación y Ejecución

```bash
# Instalar dependencias
npm install

# Iniciar en modo desarrollo
npm run dev

# Compilar versión de producción (incluye PWA)
npm run build

# Servir la compilación de producción
npm run preview

# Ejecutar verificación de lint
npm run lint
```

### Variables y Datos Locales
* Los archivos de configuración sensible (`.env*`) y la carpeta de persistencia local (`data/`) están excluidos del control de versiones en `.gitignore`.
* **No** subas claves, tokens ni archivos de `data/` a repositorios públicos o compartidos.
