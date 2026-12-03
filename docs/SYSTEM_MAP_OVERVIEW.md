# SYSTEM_MAP — IDON plataforma

## 1. Alcance y método

- Frontend: `src/` contiene 689 archivos. Se revisó el enrutador activo (`src/App.js`, `src/routes/businessRoutes.jsx`), la sesión, guards, cliente HTTP y las llamadas literales a HTTP.
- Backend: `../idon-plataform_backend/src/` contiene 279 archivos. `src/app.js` importa 90 módulos de rutas por nombre. Un análisis estático de handlers en esos módulos encontró 571 declaraciones directas y 584 combinaciones distintas método/ruta después de normalizar sus prefijos (588 registros al contar montajes repetidos).
- Frontend: 172 declaraciones `<Route>` entre `App.js` y `businessRoutes.jsx`; incluyen rutas de pantalla, patrones dinámicos, redirect y catch-all, por lo que no equivalen a 172 componentes únicos.
- Búsqueda literal FE: 110 llamadas con método y URL literal, 70 combinaciones método/ruta distintas, en 49 archivos. Se contrastaron con prefijos/métodos Express montados; las llamadas con URLs construidas dinámicamente requieren validar su configuración/runtime.
- No se modificaron fuentes. Al iniciar ya existían cambios locales en `src/pages/business/PosCashRegisterPage.jsx` y `src/routes/cashRegister.js`; se dejaron intactos.

## 2. Backend

### 2.1 Stack, scripts y dependencias backend

| Elemento | Evidencia |
|---|---|
| Node | ESM (`type: module`); `engines.node` no está declarado. Entrada efectiva `src/index.js`. `../idon-plataform_backend/package.json:5-6` |
| Gestor | Hay `pnpm-lock.yaml`, `pnpm-workspace.yaml` y también `package-lock.json`; no se declara `packageManager`. `../idon-plataform_backend/package.json:1-45` |
| API | Express 4.22.1; CORS 2.8.5; cookie-parser 1.4.7. `../idon-plataform_backend/package.json:22-42` |
| DB/auth | `pg` 8.11.3, `jsonwebtoken` 9.0.2, `bcrypt` y `bcryptjs`. Acceso SQL mediante `pg.Pool` en `../idon-plataform_backend/src/config/database.js:1-31`; JWT en `../idon-plataform_backend/src/services/authService.js:587,1294,1506`. |
| Integración/UI de documentos | axios, Cloudinary, Resend, Socket.IO, `web-push`, `multer`, `pdfkit`, `xml2js`, `bwip-js`, `osodreamer-sri-xml-signer`, `escpos` y `node-printer`. Declaraciones: `../idon-plataform_backend/package.json:22-42`. Usos observados: `../idon-plataform_backend/src/routes/payphone.js:120-135`, `../idon-plataform_backend/src/services/emailService.js:1-5`, `../idon-plataform_backend/src/services/pushService.js:1-16`, `../idon-plataform_backend/src/socket.js:24-48`. |
| Validación | Joi figura como dependencia, pero no se encontraron importaciones/uso de Joi, Zod o Yup en `src/`. Validaciones visibles son comprobaciones en handlers, p. ej. `../idon-plataform_backend/src/routes/auth.js:73-90, 406-475`. |
| Scripts | `start`, `dev`, `migrate:control-plane`, `migrate:tenant`, `seed`, `postinstall`. `../idon-plataform_backend/package.json:7-20`. |

### 2.2 Árbol y capas backend

Árbol `src/` (conteos de archivos; excluye artefactos de dependencias):

| Carpeta | Archivos | Propósito observado |
|---|---:|---|
| `config/` | 4 | Entorno, conexión PostgreSQL y configuración Cloudinary. `../idon-plataform_backend/src/config/env.js:1-17`, `config/database.js:1-31`. |
| `controllers/` | 37 | Handlers separados para registro, contabilidad y algunos módulos odontológicos. `../idon-plataform_backend/src/controllers/registerController.js:1`, `../idon-plataform_backend/src/controllers/accountingReceivable.js:1`. |
| `credentials/` | 2 | Material de credenciales para firma/impresión; contenido no reproducido. Referenciado por `../idon-plataform_backend/src/routes/print.js:15-46`. |
| `db/` | 34 | Runner de migraciones, SQL control-plane/tenant, funciones y seeds. `../idon-plataform_backend/src/db/migrate.js:42-195`, `db/seed.js:15-42`. |
| `helpers/` | 1 | Helpers compartidos. |
| `middleware/` | 4 | Autenticación, contexto tenant, autorización admin y errores. `../idon-plataform_backend/src/middleware/auth.js:1-80`, `middleware/errorHandler.js:1-27`. |
| `models/` | 29 | Modelos/repositorios puntuales, incluidos productos, usuario y odontología; no hay ORM declarado. Ejemplos: `../idon-plataform_backend/src/models/User.js:1`, `../idon-plataform_backend/src/models/productosModel.js:1`. |
| `routes/` | 106 | Routers Express por dominio, administración y odontología; coexisten archivos con sufijo `copy`. `../idon-plataform_backend/src/app.js:19-114`. |
| `services/` | 51 | Lógica de auth, correo, facturación, notificaciones, pagos y odontología. `../idon-plataform_backend/src/services/`. |
| `utils/` | 8 | Respuestas, logging, tenant, fecha y utilidades. `../idon-plataform_backend/src/utils/response.js:10-38`. |

Patrón no uniforme: varios routers realizan SQL directamente; otros delegan en controller/service/model. Ejemplos: `../idon-plataform_backend/src/routes/auth.js:187-266` (SQL directo), `../idon-plataform_backend/src/routes/register.js:1-10` → `../idon-plataform_backend/src/controllers/registerController.js:1`, y `../idon-plataform_backend/src/routes/accountingReceivable.js:1-26` → `../idon-plataform_backend/src/controllers/accountingReceivable.js:1`.

### 2.3 Arranque, middleware y CORS

El arranque hace una consulta de salud a PostgreSQL, ejecuta migraciones de control-plane, migra cada tenant activo, inicializa Socket.IO y escucha en `env.port`: `../idon-plataform_backend/src/index.js:12-40`.

Orden en `src/app.js`:

1. JSON y form-urlencoded: `../idon-plataform_backend/src/app.js:123-124`.
2. CORS: origen sin `Origin` permitido; con `Origin`, comparación exacta contra `env.corsOrigin`; `credentials: true`; métodos `GET, POST, PUT, PATCH, DELETE, OPTIONS`; headers `Content-Type, Authorization, x-business-id, x-db-name`: `../idon-plataform_backend/src/app.js:125-136`.
3. `cookieParser`, `app.options('*', cors())` y logging Pino por request: `../idon-plataform_backend/src/app.js:137-139`.
4. `/health` sin prefijo `/api`: `../idon-plataform_backend/src/app.js:146`.
5. Routers públicos y de configuración: `/api/auth`, `/register`, `/catalog`, `/business-types`, `/security`, `/audit-log`, `/business-owners`, `/blog`, `/business_ws`, `/public`, `/fiscal`, `/payphone`: `../idon-plataform_backend/src/app.js:149-169`.
6. Routers autenticados: la mayoría usan `authMiddleware` + `businessContextMiddleware`; business-status usa solo auth: `../idon-plataform_backend/src/app.js:171-217`.
7. Odontología: los routers usan ese grupo excepto `periodontogramasRoutes`, montado sin middleware a nivel `app.js`; verificar si aplica auth internamente: `../idon-plataform_backend/src/app.js:224-241`.
8. Admin: `authMiddleware` + `adminMiddleware`; luego push y notificaciones programadas usan auth + contexto de negocio: `../idon-plataform_backend/src/app.js:245-268`.
9. 404 y error handler, en ese orden: `../idon-plataform_backend/src/app.js:273-274`.

No se encontraron middlewares globales de Helmet, Morgan ni rate-limit en `src/`; la configuración de seguridad observada se limita a CORS y middleware propio. `app.options('*', cors())` utiliza la configuración por defecto de `cors` en vez del callback de allowlist configurado unas líneas antes (`src/app.js:125-137`).

### 2.4 Variables de entorno

| Variable | Uso | Evidencia |
|---|---|---|
| `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRATION`, `CORS_ORIGIN` | Configuración del proceso, PostgreSQL, JWT, expiración y allowlist CORS. | `../idon-plataform_backend/src/config/env.js:6-17` |
| `RENDER_EXTERNAL_URL` | Ping de health para mantener Render activo. | `../idon-plataform_backend/src/index.js:48-53` |
| `CLOUDINARY_URL` | Subidas Cloudinary. | `../idon-plataform_backend/src/config/cloudinary.js:1-8` |
| `RESEND_API_KEY`, `FROM_EMAIL`, `FACTURAS_EMAIL`, `NOTIFICATIONS_EMAIL`, `SOPORTE_EMAIL`, `FRONTEND_URL`, `APP_URL` | Correo, links y remitentes. | `../idon-plataform_backend/src/services/emailService.js:4-5`, `crmEmailService.js:4-9, 193`, `authService.js:135`. |
| `PAYPHONE_TOKEN`, `PAYPHONE_STORE_ID` | Solicitud de link y validación de callback PayPhone. | `../idon-plataform_backend/src/routes/payphone.js:112-135, 222-223`. |
| `VAPID_MAIL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push. | `../idon-plataform_backend/src/services/pushService.js:4-7`. |
| `QZ_CERT`, `QZ_CERT_PATH`, `QZ_KEY`, `QZ_KEY_PATH` | Firma de impresión QZ. | `../idon-plataform_backend/src/routes/print.js:15-46`. |

No existe `.env.example`, `.env.sample` ni `.env.template` en la raíz backend examinada; sí existe `.env`, que no se abrió. Tampoco se encontró plantilla equivalente del frontend. Sin `JWT_SECRET`, `env.js` usa el fallback literal `your-secret-key-change-in-production` (`../idon-plataform_backend/src/config/env.js:12`).


### 2.6 Persistencia e integraciones

- PostgreSQL con `pg.Pool`, `DATABASE_URL`; consultas SQL parametrizadas en muchas rutas y conexiones por tenant. `../idon-plataform_backend/src/config/database.js:1-31`.
- Multi-tenant por schemas PostgreSQL: migraciones tenant crean schema y tabla `schema_migrations`; control-plane ejecuta SQL ordenado. `../idon-plataform_backend/src/db/migrate.js:42-126,150-195`.
- 25 migraciones de control-plane y migraciones tenant organizadas por módulo. El runner enumera cinco seeds, pero la carpeta contiene cuatro SQL; `seed-business-types.sql` está referenciado por el runner y no apareció en el árbol inspeccionado. `../idon-plataform_backend/src/db/seed.js:15-23`.
- No se declara ORM/ODM ni Redis en las dependencias; los modelos son módulos puntuales y predomina SQL/`pg`.
- PayPhone: solicitud de pago por axios y callback en router. `../idon-plataform_backend/src/routes/payphone.js:70-145,202-236`.
- Correo: Resend. `../idon-plataform_backend/src/services/emailService.js:1-20`, `crmEmailService.js:1-20`.
- Archivos: Cloudinary para imágenes/firma/certificados. `../idon-plataform_backend/src/services/einvoicingService.js:17-21,88-140`; pacientes: `services/odontologia/pacientesService.js:3-51`.
- Realtime: Socket.IO valida JWT y agrupa por `business:{businessId}`. `../idon-plataform_backend/src/socket.js:24-66`.
- Push: `web-push` con VAPID. `../idon-plataform_backend/src/services/pushService.js:1-16`.
- Firma y facturación electrónica Ecuador: `osodreamer-sri-xml-signer`, `xml2js`, `pdfkit`; llamados de red y servicios aparecen en `package.json:22-42` y `services/einvoicingService.js`.
- Cron/colas: `node-schedule` está declarado (`../idon-plataform_backend/package.json:38`) pero no se halló un uso directo en búsqueda de `src`; no se infiere que exista un cron activo.

## 3. Frontend

### 3.1 Stack, scripts y dependencias frontend

| Elemento | Evidencia |
|---|---|
| UI | React `^19.2.5`, React DOM, JavaScript/JSX. `package.json:24-25` |
| Bundler/tooling | Create React App (`react-scripts 5.0.1`) con CRACO 7.1.0; scripts `start: craco start`, `build: craco build`, `eject`. `package.json:6,35-39` |
| Router | `react-router-dom ^7.14.0`. `package.json:28`; `BrowserRouter`, `Routes`, `Route` en `src/App.js:3,373` |
| HTTP | axios `^1.15.0`; también `fetch` nativo. `package.json:11`, `src/config/api.js:1-5`, `src/index.js:12-50` |
| UI/visualización | PrimeReact, PrimeIcons, Lucide/Feather/React Icons, Recharts; Excel/PDF/ZIP y QZ Tray. `package.json:15-31` |
| Node/package manager | No se declara `engines` ni `packageManager`; están `pnpm-lock.yaml`, `pnpm-workspace.yaml` y `package-lock.json.backup`. `package.json:1-40` |

### 3.2 Árbol y patrón arquitectónico

`src/` (689 archivos): `components/` 225, `styles/` 176, `pages/` 159, `hooks/` 24, `services/` 13, `utils/` 12, `assets/` 46, `admin/` 8, `config/` 5, `context/` 5, `Helper/` 4, `routes/` 1. Arquitectura feature/domain-oriented parcial, con páginas de negocio/admin, componentes compartidos, hooks y dos capas de sesión/clientes. Conteos obtenidos del árbol de `src/`; puntos de entrada: `src/index.js:1-7`, `src/App.js:1-50`.

### 3.3 Rutas de UI

`src/App.js:373-547` define rutas públicas, auth, estados, admin y `/app/*`; `src/routes/businessRoutes.jsx:93-1020` declara rutas de negocio. El padre `/app/*` exige sesión y redirige usuarios admin a `/admin/dashboard` (`src/App.js:322-337`); admin se monta solo si `isAdminUser(user)` es true (`src/App.js:478-479`). La mayoría de rutas de negocio usan `RouteGuard` con códigos de módulo/feature (`businessRoutes.jsx:104-1001`).

| Path / grupo de paths | Componente(s) / layout | Protegida / roles | Redirección | Evidencia |
|---|---|---|---|---|
| `/:slug/qr`, `/:slug/menu` | `PublicOrderPage` | No | — | `src/App.js:375-376` |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Páginas de auth | No; login/register redirigen sesión activa según tipo | `/app` o `/admin/dashboard` | `src/App.js:385-416` |
| `/`, `/precios`, `/contacto`, `/blog`, `/terms-and-conditions`, `/privacy-policy` | Páginas públicas en `PublicLayout` | No | — | `src/App.js:420-425` |
| `/pending-approval`, `/app/inactive`, `/app/no-access`, `/app/payment-pending` | Páginas de estado | Requiere `isAuthenticated`; no hay rol explícito | Anónimo → `/login` | `src/App.js:428-451` |
| `/admin/dashboard`, `/admin/requests`, `/admin/businesses`, `/admin/business-types`, `/admin/business-stats` | Admin pages en `AdminLayout` | Condición `isAdminUser`; roles en frontend: `admin_idon`, `admin`, `superadmin`, `super_admin` | `/admin/*` y desconocidas → dashboard | `src/App.js:71-77,478-522` |
| `/admin/modules`, `/features`, `/versions`, `/updates`, `/plans`, `/payments`, `/einvoicing`, `/einvoicing/invoices`, `/pending-payments`, `/email-templates`, `/idon_news` | Admin modules/comercial | Misma condición admin | — | `src/App.js:492-504` |
| `/admin/users`, `/roles`, `/activity-logs`, `/settings`, `/audit`, `/backups`, `/reports`, `/profile` | Admin users/global | Misma condición admin | — | `src/App.js:507-518` |
| `/app/` (index), `/app/home`, `/app/dashboard`, `/app/profile` | `BusinessHome`, dashboard y perfil; `BusinessLayout` | Sesión; `AppRouter` redirige admin | No autenticado → `/login` | `src/routes/businessRoutes.jsx:95-98`, `src/App.js:322-337` |
| `/app/core/*`, `/app/pos/*`, `/app/inventory/*`, `/app/reports/*`, `/app/payments/*`, `/app/accounting/*` | Páginas de negocio o `GenericFeaturePage` | `RouteGuard` por módulo y opcionalmente feature | catch-all a `/app/core/dashboard` | `src/routes/businessRoutes.jsx:103-467,1007-1019` |
| `/app/orders/*`, `/app/kitchen/*`, `/app/delivery/*`, `/app/tables/*`, `/app/reservations/*`, `/app/loyalty/*` | Order/KDS o `GenericFeaturePage` | `RouteGuard` por módulo/feature | catch-all global | `src/routes/businessRoutes.jsx:477-608` |
| `/app/suppliers/*`, `/app/purchases/*`, `/app/appointments/*`, `/app/employees/*`, `/app/crm/*` | Proveedores, compras, RRHH, CRM | `RouteGuard` por módulo/feature | catch-all global | `src/routes/businessRoutes.jsx:609-782` |
| `/app/routes/*`, `/app/tracking/*`, `/app/queue/*`, `/app/ecommerce/*` | `GenericFeaturePage` y feature route | `RouteGuard` | catch-all global | `src/routes/businessRoutes.jsx:783-832` |
| `/app/notifications/*`, `/app/einvoicing/*`, `/app/odontologia/*`, `/app/odontologia/atencion/:citaId` | Páginas de notificaciones, factura y odontología | `RouteGuard`; códigos `notifications`, `einvoicing`, `odontologia` | catch-all global | `src/routes/businessRoutes.jsx:836-1001` |
| `/dashboard`, `/`, `*` | Redirect | Condicional a sesión/rol | `/app`, login o destino rol | `src/App.js:454-472,542-547` |

La tabla agrupa rutas literales por módulo para conservar legibilidad; las declaraciones individuales y parámetros están en las líneas citadas. No se halló un mapa de roles por ruta que vaya más allá de la condición admin y los códigos de acceso de `RouteGuard`.

### Catálogo estático de las 172 declaraciones Route

Rutas resueltas desde los padres `/admin/*` y `/app/*` cuando se pudo inferir del JSX. Los componentes se extraen del bloque JSX de la declaración; rutas condicionales/redirect siguen señaladas como tales. Fuente y línea indican la apertura `<Route>`.

| Path | Componente(s) / pantalla | Layout | Protección/rol | Archivo:línea |
|---|---|---|---|---|
| /:slug/qr | PublicOrderPage | según elemento | sin guard explícito | src/App.js:375 |
| /:slug/menu | PublicOrderPage | según elemento | sin guard explícito | src/App.js:376 |
| /pago-completado | PagoCompletado | según elemento | sin guard explícito | src/App.js:379 |
| /pago-cancelado | PagoCancelado | según elemento | sin guard explícito | src/App.js:382 |
| /login | LoginPage | según elemento | sin guard explícito | src/App.js:385 |
| /forgot-password | ForgotPasswordPage | según elemento | sin guard explícito | src/App.js:395 |
| /reset-password | ResetPasswordPage | según elemento | sin guard explícito | src/App.js:402 |
| /register | RegisterPageWrapper | según elemento | sin guard explícito | src/App.js:410 |
| / | PublicLayout, LandingPage | PublicLayout | sin guard explícito | src/App.js:420 |
| /precios | PublicLayout, PreciosPage | PublicLayout | sin guard explícito | src/App.js:421 |
| /contacto | PublicLayout, ContactoPage | PublicLayout | sin guard explícito | src/App.js:422 |
| /blog | PublicLayout, BlogPage | PublicLayout | sin guard explícito | src/App.js:423 |
| /terms-and-conditions | PublicLayout, TermsAndConditions | PublicLayout | sin guard explícito | src/App.js:424 |
| /privacy-policy | PublicLayout, PrivacyPolicy | PublicLayout | sin guard explícito | src/App.js:425 |
| /pending-approval | PendingApprovalPage | según elemento | isAuthenticated condicional | src/App.js:428 |
| /app/inactive | InactiveUserPage | según elemento | isAuthenticated condicional | src/App.js:434 |
| /app/no-access | NoAccessPage | según elemento | isAuthenticated condicional | src/App.js:440 |
| /app/payment-pending | PaymentPendingPage | según elemento | isAuthenticated condicional | src/App.js:446 |
| / | ver JSX de la ruta | PublicLayout | sin guard explícito | src/App.js:454 |
| /dashboard | ver JSX de la ruta | según elemento | sin guard explícito | src/App.js:466 |
| /admin/* | AdminLayout | AdminLayout | isAdminUser | src/App.js:479 |
| /admin/dashboard | AdminDashboard | AdminLayout | isAdminUser | src/App.js:483 |
| /admin/requests | Requests | AdminLayout | isAdminUser | src/App.js:486 |
| /admin/businesses | Clientes | AdminLayout | isAdminUser | src/App.js:487 |
| /admin/business-types | BusinessTypes | AdminLayout | isAdminUser | src/App.js:488 |
| /admin/business-stats | BusinessStats | AdminLayout | isAdminUser | src/App.js:489 |
| /admin/modules | Modulos | AdminLayout | isAdminUser | src/App.js:492 |
| /admin/features | Features | AdminLayout | isAdminUser | src/App.js:493 |
| /admin/versions | VersionsManager | AdminLayout | isAdminUser | src/App.js:494 |
| /admin/updates | UpdatesManager | AdminLayout | isAdminUser | src/App.js:495 |
| /admin/plans | Plans | AdminLayout | isAdminUser | src/App.js:498 |
| /admin/payments | Payments | AdminLayout | isAdminUser | src/App.js:499 |
| /admin/einvoicing | PlatformEinvoicingPage | AdminLayout | isAdminUser | src/App.js:500 |
| /admin/einvoicing/invoices | PlatformInvoicesPage | AdminLayout | isAdminUser | src/App.js:501 |
| /admin/pending-payments | PendingPayments | AdminLayout | isAdminUser | src/App.js:502 |
| /admin/email-templates | EmailTemplatesPage | AdminLayout | isAdminUser | src/App.js:503 |
| /admin/idon_news | AdminIdonNews | AdminLayout | isAdminUser | src/App.js:504 |
| /admin/users | Users | AdminLayout | isAdminUser | src/App.js:507 |
| /admin/roles | Roles | AdminLayout | isAdminUser | src/App.js:508 |
| /admin/activity-logs | ActivityLogs | AdminLayout | isAdminUser | src/App.js:509 |
| /admin/settings | Settings | AdminLayout | isAdminUser | src/App.js:512 |
| /admin/audit | Audit | AdminLayout | isAdminUser | src/App.js:513 |
| /admin/backups | BackupsManager | AdminLayout | isAdminUser | src/App.js:514 |
| /admin/reports | ReportsGenerator | AdminLayout | isAdminUser | src/App.js:515 |
| /admin/profile | ProfilePage | AdminLayout | isAdminUser | src/App.js:518 |
| / | ver JSX de la ruta | PublicLayout | sin guard explícito | src/App.js:521 |
| /admin/* | ver JSX de la ruta | AdminLayout | isAdminUser | src/App.js:522 |
| /app/* | LoadingOverlay, AppRouter | según elemento | sin guard explícito | src/App.js:529 |
| /admin/* | LoadingOverlay, ErrorBoundary, DrawerProvider, AppRoutes, GlobalExpenseBubble, TermsAndConditions, PrivacyPolicy, AppContent, BrowserRouter, ConfirmProvider, SessionProvider, AppShell | AdminLayout | isAdminUser | src/App.js:541 |
| /app | BusinessHome | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:95 |
| /app/home | BusinessHome | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:96 |
| /app/dashboard | Dashboard | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:97 |
| /app/profile | ProfilePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:98 |
| /app/core | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:103 |
| /app/core/core.settings | Settings | BusinessLayout | RouteGuard moduleCode="core" pageCode="core.settings" | src/routes/businessRoutes.jsx:104 |
| /app/core/core.dashboard | Dashboard | BusinessLayout | RouteGuard moduleCode="core" pageCode="core.dashboard" | src/routes/businessRoutes.jsx:112 |
| /app/core/core.retail_dashboard | DashboardRetail | BusinessLayout | RouteGuard moduleCode="core" pageCode="core.retail_dashboard" | src/routes/businessRoutes.jsx:120 |
| /app/core/core.users | CoreUsersPage | BusinessLayout | RouteGuard moduleCode="core" pageCode="core.users" | src/routes/businessRoutes.jsx:128 |
| /app/core/core.roles | CoreRolesPage | BusinessLayout | RouteGuard moduleCode="core" pageCode="core.roles" | src/routes/businessRoutes.jsx:136 |
| /app/core/core.audit_log | AuditLogs | BusinessLayout | RouteGuard moduleCode="core" pageCode="core.audit_log" | src/routes/businessRoutes.jsx:144 |
| /app/core/gestion-de-sucursales | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="core" | src/routes/businessRoutes.jsx:152 |
| /app/core/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="core" | src/routes/businessRoutes.jsx:160 |
| /app/pos/pos.cash_register | HistoryCajaPage | BusinessLayout | RouteGuard moduleCode="pos" pageCode="pos.cash_register" | src/routes/businessRoutes.jsx:172 |
| /app/pos/pos.einvoicing | EinvoicingInvoicesPage | BusinessLayout | RouteGuard moduleCode="pos" pageCode="pos.einvoicing" | src/routes/businessRoutes.jsx:180 |
| /app/pos/pos.receipt_print | ReceiptPrint | BusinessLayout | RouteGuard moduleCode="pos" pageCode="pos.receipt_print" | src/routes/businessRoutes.jsx:188 |
| /app/pos/pos.sales | Checkout | BusinessLayout | RouteGuard moduleCode="pos" pageCode="pos.sales" | src/routes/businessRoutes.jsx:196 |
| /app/pos/pos.retail | PosRetail | BusinessLayout | RouteGuard moduleCode="pos" pageCode="pos.retail" | src/routes/businessRoutes.jsx:204 |
| /app/pos/pos.general | PosGeneral | BusinessLayout | RouteGuard moduleCode="pos" pageCode="pos.general" | src/routes/businessRoutes.jsx:212 |
| /app/pos/cotizaciones | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="pos" | src/routes/businessRoutes.jsx:220 |
| /app/pos/pos.discounts | PosDiscounts | BusinessLayout | RouteGuard moduleCode="pos" pageCode="pos.discounts" | src/routes/businessRoutes.jsx:228 |
| /app/pos/devoluciones-y-cambios | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="pos" | src/routes/businessRoutes.jsx:236 |
| /app/pos/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="pos" | src/routes/businessRoutes.jsx:244 |
| /app/inventory | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:256 |
| /app/inventory/inventory.adjustments | Inventory | BusinessLayout | RouteGuard moduleCode="inventory" pageCode="inventory.adjustments" | src/routes/businessRoutes.jsx:257 |
| /app/inventory/inventory.categories | InventoryCategories | BusinessLayout | RouteGuard moduleCode="inventory" pageCode="inventory.categories" | src/routes/businessRoutes.jsx:265 |
| /app/inventory/inventory.products | InventoryProducts | BusinessLayout | RouteGuard moduleCode="inventory" pageCode="inventory.products" | src/routes/businessRoutes.jsx:273 |
| /app/inventory/inventory.physical | InventoryPhysical | BusinessLayout | RouteGuard moduleCode="inventory" pageCode="inventory.physical" | src/routes/businessRoutes.jsx:281 |
| /app/inventory/inventory.recipes | InventoryRecipes | BusinessLayout | RouteGuard moduleCode="inventory" pageCode="inventory.recipes" | src/routes/businessRoutes.jsx:289 |
| /app/inventory/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="inventory" | src/routes/businessRoutes.jsx:297 |
| /app/reports | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:309 |
| /app/reports/reports.advanced | ReportsAdvancedPage | BusinessLayout | RouteGuard moduleCode="reports" pageCode="reports.advanced" | src/routes/businessRoutes.jsx:310 |
| /app/reports/ventas.colaborador | ReportsCollaborators | BusinessLayout | RouteGuard moduleCode="reports" pageCode="ventas.colaborador" | src/routes/businessRoutes.jsx:318 |
| /app/reports/reports.customers | ReportsCustomersPage | BusinessLayout | RouteGuard moduleCode="reports" pageCode="reports.customers" | src/routes/businessRoutes.jsx:326 |
| /app/reports/reports.inventory | ReportsInventoryPage | BusinessLayout | RouteGuard moduleCode="reports" pageCode="reports.inventory" | src/routes/businessRoutes.jsx:334 |
| /app/reports/reports.products | ReportProducts | BusinessLayout | RouteGuard moduleCode="reports" pageCode="reports.products" | src/routes/businessRoutes.jsx:342 |
| /app/reports/reports.profit | ReportProfitPage | BusinessLayout | RouteGuard moduleCode="reports" pageCode="reports.profit" | src/routes/businessRoutes.jsx:350 |
| /app/reports/reports.sales | ReportsSales | BusinessLayout | RouteGuard moduleCode="reports" pageCode="reports.sales" | src/routes/businessRoutes.jsx:358 |
| /app/reports/reporte-de-ganancias | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="reports" | src/routes/businessRoutes.jsx:366 |
| /app/reports/reporte-de-turnos | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="reports" | src/routes/businessRoutes.jsx:374 |
| /app/reports/reporte-por-cajero | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="reports" | src/routes/businessRoutes.jsx:382 |
| /app/reports/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="reports" | src/routes/businessRoutes.jsx:390 |
| /app/payments | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:402 |
| /app/payments/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="payments" | src/routes/businessRoutes.jsx:403 |
| /app/accounting | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:415 |
| /app/accounting/accounting.balance | AccountingBalancePage | BusinessLayout | RouteGuard moduleCode="accounting" pageCode="accounting.balance" | src/routes/businessRoutes.jsx:416 |
| /app/accounting/accounting.close | AccountingClosingPage | BusinessLayout | RouteGuard moduleCode="accounting" pageCode="accounting.close" | src/routes/businessRoutes.jsx:424 |
| /app/accounting/accounting.receivable | AccountingReceivablePage | BusinessLayout | RouteGuard moduleCode="accounting" pageCode="accounting.receivable" | src/routes/businessRoutes.jsx:432 |
| /app/accounting/accounting.payable | AccountingPayablePage | BusinessLayout | RouteGuard moduleCode="accounting" pageCode="accounting.payable" | src/routes/businessRoutes.jsx:440 |
| /app/accounting/accounting.tax | AccountingTaxPage | BusinessLayout | RouteGuard moduleCode="accounting" pageCode="accounting.tax" | src/routes/businessRoutes.jsx:448 |
| /app/accounting/accounting.sri | AccountingSriPage | BusinessLayout | RouteGuard moduleCode="accounting" pageCode="accounting.sri" | src/routes/businessRoutes.jsx:456 |
| /app/accounting/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="accounting" | src/routes/businessRoutes.jsx:464 |
| /app/orders/orders.create | Order | BusinessLayout | RouteGuard moduleCode="orders" pageCode="orders.create" | src/routes/businessRoutes.jsx:476 |
| /app/orders/orders.table | OrderTable | BusinessLayout | RouteGuard moduleCode="orders" pageCode="orders.table" | src/routes/businessRoutes.jsx:484 |
| /app/orders/orders.tables | OrderTable | BusinessLayout | RouteGuard moduleCode="orders" pageCode="orders.tables" | src/routes/businessRoutes.jsx:492 |
| /app/orders/orders.history | OrderHistory | BusinessLayout | RouteGuard moduleCode="orders" pageCode="orders.history" | src/routes/businessRoutes.jsx:500 |
| /app/orders/orders.kitchen_screen | OrdersKitchenScreenPage | BusinessLayout | RouteGuard moduleCode="orders" pageCode="orders.kitchen_screen" | src/routes/businessRoutes.jsx:508 |
| /app/orders/orders.qr | OrdersQrPage | BusinessLayout | RouteGuard moduleCode="orders" pageCode="orders.qr" | src/routes/businessRoutes.jsx:516 |
| /app/orders/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="orders" | src/routes/businessRoutes.jsx:524 |
| /app/kitchen | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:536 |
| /app/kitchen/kitchen.kds | OrdersKitchenScreenPage | BusinessLayout | RouteGuard moduleCode="kitchen" pageCode="kitchen.kds" | src/routes/businessRoutes.jsx:537 |
| /app/kitchen/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="kitchen" | src/routes/businessRoutes.jsx:545 |
| /app/delivery | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:557 |
| /app/delivery/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="delivery" | src/routes/businessRoutes.jsx:558 |
| /app/tables | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:570 |
| /app/tables/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="tables" | src/routes/businessRoutes.jsx:571 |
| /app/reservations | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:583 |
| /app/reservations/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="reservations" | src/routes/businessRoutes.jsx:584 |
| /app/loyalty | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:596 |
| /app/loyalty/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="loyalty" | src/routes/businessRoutes.jsx:597 |
| /app/suppliers | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:609 |
| /app/suppliers/suppliers.manage | SuppliersManagePage | BusinessLayout | RouteGuard moduleCode="suppliers" pageCode="suppliers.manage" | src/routes/businessRoutes.jsx:610 |
| /app/suppliers/suppliers.prices | SuppliersPricesPage | BusinessLayout | RouteGuard moduleCode="suppliers" pageCode="suppliers.prices" | src/routes/businessRoutes.jsx:618 |
| /app/suppliers/suppliers.receiving | SuppliersReceiving | BusinessLayout | RouteGuard moduleCode="suppliers" pageCode="suppliers.receiving" | src/routes/businessRoutes.jsx:626 |
| /app/suppliers/suppliers.orders | SuppliersOrders | BusinessLayout | RouteGuard moduleCode="suppliers" pageCode="suppliers.orders" | src/routes/businessRoutes.jsx:634 |
| /app/suppliers/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="suppliers" | src/routes/businessRoutes.jsx:642 |
| /app/purchases/purchases.categories | ExpensesCategory | BusinessLayout | RouteGuard moduleCode="purchases" pageCode="purchases.categories" | src/routes/businessRoutes.jsx:654 |
| /app/purchases/purchases.history | ExpensesHistory | BusinessLayout | RouteGuard moduleCode="purchases" pageCode="purchases.history" | src/routes/businessRoutes.jsx:662 |
| /app/purchases/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="purchases" | src/routes/businessRoutes.jsx:670 |
| /app/appointments | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:682 |
| /app/appointments/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="appointments" | src/routes/businessRoutes.jsx:683 |
| /app/employees/employees.payroll | EmployeesPayRoll | BusinessLayout | RouteGuard moduleCode="employees" pageCode="employees.payroll" | src/routes/businessRoutes.jsx:695 |
| /app/employees/employees.manage | Employees | BusinessLayout | RouteGuard moduleCode="employees" pageCode="employees.manage" | src/routes/businessRoutes.jsx:703 |
| /app/employees/employees.attendance | Attendance | BusinessLayout | RouteGuard moduleCode="employees" pageCode="employees.attendance" | src/routes/businessRoutes.jsx:711 |
| /app/employees/employees.schedules | Schedules | BusinessLayout | RouteGuard moduleCode="employees" pageCode="employees.schedules" | src/routes/businessRoutes.jsx:719 |
| /app/employees/employees.leaves | EmployeesLeaves | BusinessLayout | RouteGuard moduleCode="employees" pageCode="employees.leaves" | src/routes/businessRoutes.jsx:727 |
| /app/employees/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="employees" | src/routes/businessRoutes.jsx:735 |
| /app/crm/crm.customers | CRMCustomers | BusinessLayout | RouteGuard moduleCode="crm" pageCode="crm.customers" | src/routes/businessRoutes.jsx:747 |
| /app/crm/crm.email | CRMEmail | BusinessLayout | RouteGuard moduleCode="crm" pageCode="crm.email" | src/routes/businessRoutes.jsx:755 |
| /app/crm/crm.analytics | CRMAnalytics | BusinessLayout | RouteGuard moduleCode="crm" pageCode="crm.analytics" | src/routes/businessRoutes.jsx:763 |
| /app/crm/crm.segments | CrmSegments | BusinessLayout | RouteGuard moduleCode="crm" pageCode="crm.segments" | src/routes/businessRoutes.jsx:771 |
| /app/routes | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:783 |
| /app/routes/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="routes" | src/routes/businessRoutes.jsx:784 |
| /app/tracking | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:796 |
| /app/tracking/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="tracking" | src/routes/businessRoutes.jsx:797 |
| /app/queue | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:809 |
| /app/queue/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="queue" | src/routes/businessRoutes.jsx:810 |
| /app/ecommerce | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:822 |
| /app/ecommerce/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="ecommerce" | src/routes/businessRoutes.jsx:823 |
| /app/notifications/notifications.push | NotificationsPush | BusinessLayout | RouteGuard moduleCode="notifications" pageCode="notifications.push" | src/routes/businessRoutes.jsx:835 |
| /app/notifications/notifications.scheduled | NotificationsScheduled | BusinessLayout | RouteGuard moduleCode="notifications" pageCode="notifications.scheduled" | src/routes/businessRoutes.jsx:843 |
| /app/notifications/notifications.email | NotificationsEmail | BusinessLayout | RouteGuard moduleCode="notifications" pageCode="notifications.email" | src/routes/businessRoutes.jsx:851 |
| /app/einvoicing/einvoicing.status | EinvoicingInvoicesPage | BusinessLayout | RouteGuard moduleCode="einvoicing" pageCode="einvoicing.status" | src/routes/businessRoutes.jsx:863 |
| /app/einvoicing/einvoicing.credit_notes | CreditNotes | BusinessLayout | RouteGuard moduleCode="einvoicing" pageCode="einvoicing.credit_notes" | src/routes/businessRoutes.jsx:871 |
| /app/einvoicing/einvoicing.debit_notes | DebitNotes | BusinessLayout | RouteGuard moduleCode="einvoicing" pageCode="einvoicing.debit_notes" | src/routes/businessRoutes.jsx:879 |
| /app/einvoicing/einvoicing.void | EinvoicingVoidPage | BusinessLayout | RouteGuard moduleCode="einvoicing" pageCode="einvoicing.void" | src/routes/businessRoutes.jsx:887 |
| /app/einvoicing/einvoicing.remissions | EinvoicingRemissionsPage | BusinessLayout | RouteGuard moduleCode="einvoicing" pageCode="einvoicing.remissions" | src/routes/businessRoutes.jsx:895 |
| /app/einvoicing/einvoicing.reports | EinvoicingReportsPage | BusinessLayout | RouteGuard moduleCode="einvoicing" pageCode="einvoicing.reports" | src/routes/businessRoutes.jsx:903 |
| /app/einvoicing/einvoicing.retentions | EinvoicingRetentionsPage | BusinessLayout | RouteGuard moduleCode="einvoicing" pageCode="einvoicing.retentions" | src/routes/businessRoutes.jsx:911 |
| /app/odontologia | GenericFeaturePage | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:923 |
| /app/odontologia/odontologia.configuracion | OdontologiaConfiguracion | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.configuracion" | src/routes/businessRoutes.jsx:924 |
| /app/odontologia/odontologia.pacientes | OdontologiaPacientes | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.pacientes" | src/routes/businessRoutes.jsx:932 |
| /app/odontologia/odontologia.tratamientos | OdontologiaTratamientos | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.tratamientos" | src/routes/businessRoutes.jsx:940 |
| /app/odontologia/odontologia.planes | OdontologiaPlanes | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.planes" | src/routes/businessRoutes.jsx:948 |
| /app/odontologia/odontologia.agenda | OdontologiaAgenda | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.agenda" | src/routes/businessRoutes.jsx:956 |
| /app/odontologia/atencion/:citaId | AtencionPacientePage | BusinessLayout | RouteGuard moduleCode="odontologia" | src/routes/businessRoutes.jsx:964 |
| /app/odontologia/odontologia.plantilla.recetas | OdontologiaPlantRecetas | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.plantilla.recetas" | src/routes/businessRoutes.jsx:972 |
| /app/odontologia/odontologia.historias | OdontologiaHistorias | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.historias" | src/routes/businessRoutes.jsx:980 |
| /app/odontologia/odontologia.reportes | OdontologiaReportes | BusinessLayout | RouteGuard moduleCode="odontologia" pageCode="odontologia.reportes" | src/routes/businessRoutes.jsx:988 |
| /app/odontologia/:feature | GenericFeaturePage | BusinessLayout | RouteGuard moduleCode="odontologia" | src/routes/businessRoutes.jsx:996 |
| /app/:module | ver JSX de la ruta | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:1006 |
| /app/:module/:feature | ver JSX de la ruta | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:1012 |
| /app/* | ver JSX de la ruta | BusinessLayout | AppRouter/session | src/routes/businessRoutes.jsx:1018 |

### 3.4 Cliente HTTP, estado y guards

- Cliente principal `api`: `REACT_APP_API_BASE`, elimina slash final, Axios con timeout 30 s, `withCredentials:false`; token access y refresh en `sessionStorage` como `auth_token`/`refresh_token`, contexto tenant en `X-Business-ID` y `X-DB-Name`. `src/config/api.js:4-10,122-132,218-253`.
- Interceptor principal: en 401 intenta refresh una sola vez, cola solicitudes concurrentes, actualiza ambos tokens y dispara `auth:logout` si refresh falla. `src/config/api.js:134-213`.
- Cliente legado `apiClient`: base `REACT_APP_API_URL`, token `localStorage.authToken`, al 401 elimina `authToken/user` y redirige a `/login`; no usa el mismo storage/contrato. `src/services/apiClient.js:3-34`.
- Se utiliza además `fetch` nativo, con wrapper global que solo trata 401 y lee otras claves legacy (`idonToken`, `token`, etc.). `src/index.js:12-50`.
- Estado de sesión activo: `SessionProvider`/`useSession` en `src/context/SessionContext.js:18-38,526-552`; maneja usuario, token, negocios, refresh y business context. No Redux/Zustand/Jotai ni cache query global identificados.
- `AuthContext.js` y `usePrivateRoute.js` son una implementación anterior; `App.js` monta `SessionProvider`, no `AuthProvider` (`src/App.js:615-619`, referencias legacy en `src/App copy.js`/`App_.js`).
- Guard UI: `AppRouter` comprueba sesión y tipo de usuario (`src/App.js:322-337`); `RouteGuard` consulta `useBusinessNavigation`, permite role admin/owner/manager y renderiza `AccessDeniedPage` (`src/components/RouteGuard.jsx:17-75`).
- ErrorBoundary global bajo el shell de rutas: `src/App.js:589-596`; Suspense con `LoadingOverlay`: `src/App.js:531-538,590-594`.
- Variables FE observadas: `REACT_APP_API_BASE`, `REACT_APP_API_URL`, `REACT_APP_API_BASE` también para Socket.IO; CRA usa `REACT_APP_*`, no `VITE_*`. `src/config/api.js:4`, `src/services/apiClient.js:3`, `src/admin/layout/BusinessLayout.jsx:503`.
