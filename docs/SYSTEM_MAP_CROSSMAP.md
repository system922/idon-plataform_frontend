# SYSTEM_MAP — IDON plataforma

## 4. Mapa cruzado FE ↔ BE

### 4.1 Llamadas y correspondencias

El inventario completo del anexo enumera 160 pares literales y 214 callsites; este cuadro resume flujos representativos con correspondencia en rutas BE. Los paths relativos se comparan bajo la hipotesis de prefijo `/api`; el baseURL efectivo depende de la configuracion.

| # | Pantalla/función FE | Archivo FE:línea | Método/path FE | Endpoint BE efectivo | Archivo BE:línea | Auth | Estado |
|---:|---|---|---|---|---|---|---|
| 1 | Login de sesión | `src/context/SessionContext.js:312` | POST `/auth/login` | POST `/api/auth/login` | `../idon-plataform_backend/src/routes/auth.js:73` | Público | ✅ |
| 2 | Restaurar usuario | `src/context/SessionContext.js:170,242` | GET `/auth/me` | GET `/api/auth/me` | `../idon-plataform_backend/src/routes/auth.js:187` | JWT dentro del handler | ✅ |
| 3 | Seleccionar negocio | `src/context/SessionContext.js:437` | POST `/auth/select-business` `{businessId}` | POST `/api/auth/select-business` | `../idon-plataform_backend/src/routes/auth.js:134` | JWT dentro del handler | ✅ |
| 4 | Renovar token | `src/config/api.js:180`, `src/context/SessionContext.js:135,226` | POST `/auth/refresh` `{refreshToken}` | POST `/api/auth/refresh` | `../idon-plataform_backend/src/routes/auth.js:12` | Refresh token | ✅ |
| 5 | Logout | `src/context/SessionContext.js:419` | POST `/auth/logout` `{refreshToken}` | POST `/api/auth/logout` | `../idon-plataform_backend/src/routes/auth.js:50` | Invalida refresh si se envía | ✅ |
| 6 | Recuperación | `src/pages/ForgotPasswordPage.jsx:85`; `ResetPasswordPage.jsx:108,171` | POST `/auth/forgot-password`, `/validate-reset-token`, `/reset-password` | Mismas rutas bajo `/api/auth` | `../idon-plataform_backend/src/routes/auth.js:406,429,456` | Público | ✅ |
| 7 | Estado de negocio | `src/App.js:213`, `src/pages/PendingApprovalPage.jsx:61` | GET `/business-status/my-status` | GET `/api/business-status/my-status` | `../idon-plataform_backend/src/routes/businessStatus.js:46` (router montado en `../idon-plataform_backend/src/app.js:217`) | Token verificado en router | ✅ |
| 8 | Navegación negocio | `src/hooks/useBusinessNavigation.js:16` | GET `/business-status/navigation` | GET `/api/business-status/navigation` | `../idon-plataform_backend/src/routes/businessStatus.js:792` | Token verificado en router | ✅ |
| 9 | Admin solicitudes/clientes/módulos | `src/pages/admin_idon/Requests.jsx:197`, `Clientes.jsx:739`, `Modulos.jsx:29` | GET `/admin/requests`, `/admin/clients`, `/admin/modules` | `/api/admin/...` | `../idon-plataform_backend/src/routes/admin/requests.js:10`, `../idon-plataform_backend/src/routes/admin/clients.js:11`, `../idon-plataform_backend/src/routes/admin/modules.js:30` | Admin por montaje (`../idon-plataform_backend/src/app.js:245-255`) | ✅ |
| 10 | Templates/roles/versión | `src/pages/admin_idon/Templates.jsx:40,159`, `Roles.jsx:364`, `VersionsManager.jsx:31,59` | GET/POST `/admin/templates`, `/admin/tenant-roles`, `/admin/versions` | `/api/admin/...` | `../idon-plataform_backend/src/routes/admin/templates.js:15`, `../idon-plataform_backend/src/routes/admin/roles.js:68-142`, `../idon-plataform_backend/src/routes/admin/versions.js:54,77` | Admin por montaje (`../idon-plataform_backend/src/app.js:245-255`) | ✅ |
| 11 | PayPhone admin | `src/pages/admin_idon/Payments.jsx:128`, `PendingPayments.jsx:154` | POST `/payphone/enviar-link-email` | POST `/api/payphone/enviar-link-email` | `../idon-plataform_backend/src/routes/payphone.js:70` | Auth+admin en handler | ✅ |
| 12 | Registro | `src/pages/RegisterPage.jsx:186`, `src/services/registerService.js:5` | POST `/register` | POST `/api/register` | `../idon-plataform_backend/src/routes/register.js:7` | Público | ✅ |
| 13 | Módulos negocio | `src/components/DashboardBusinessSelector.jsx:63` | GET `/api/business/{id}/modules-and-features` | GET `/api/business/:businessId/modules-and-features` | `../idon-plataform_backend/src/routes/business.js:16` | Auth local + business-context mount | ✅, confirmar prefijo base |
| 14 | Categorías y gastos | `src/components/GlobalExpenseBubble.js:44,85` | GET/POST `/expense-categories`, `/expenses` | `/api/expense-categories/` y `/api/expenses/` | `../idon-plataform_backend/src/routes/expensesCategoriesRoutes.js:9,24`; `routes/expenses.js:6,10` | Auth+business context | ✅, verificar normalización de slash/base |

Hallazgos representativos sin correspondencia metodo/path en routers montados (normalizando trailing slash y `:param`); el anexo contiene el inventario completo. Son candidatos a rotura, no respuestas observadas en runtime:

| # | Llamada FE | Archivo FE:línea | Evidencia backend |
|---:|---|---|---|
| 1 | GET `/admin/activity-logs` | `src/pages/admin_idon/ActivityLogs.jsx:25` | No se encontró ruta equivalente en routers admin montados. `admin/audit.js:7,21` solo muestra billing-history y system notifications. |
| 2 | GET `/admin/backups`, `/admin/backups/settings`; POST `/admin/backups/create`; PUT `/admin/backups/settings` | `src/pages/admin_idon/BackupsManager.jsx:28-29,55,94` | No existe router de backups importado en `src/app.js:19-114,245-264`. |
| 3 | GET `/admin/reports`; POST `/admin/reports/generate` | `src/pages/admin_idon/ReportsGenerator.jsx:38,60` | No se encontró endpoint admin equivalente; sí existe `/api/reports` de negocio (`src/app.js:209`). |
| 4 | GET `/admin/updates` | `src/pages/admin_idon/UpdatesManager.jsx:21` | No se encontró endpoint `/api/admin/updates` en los módulos admin montados. |
| 5 | GET `/businesses` | `src/components/DashboardBusinessSelector.jsx:29` | No coincide con `/api/auth/businesses` (`routes/auth.js:233`) ni `/api/admin/businesses` (`src/app.js:259`). |
| 6 | GET `/health` vía api client | `src/config/api.js:345` | El backend define `/health` sin `/api` (`src/app.js:146`); si el baseURL incluye `/api` (como requieren las llamadas `/auth/*`), el destino será `/api/health`, inexistente. Conflicto de convención. |
| 7 | POST `/api/pos/cash-register/validate-jefa-caja` con `{email, clave}` | `src/components/UserPasswordModal.jsx:16-23` | Backend expone POST `/api/auth/validate-jefe-caja`, body `{password,schema}`, respuesta `{ok,jefe:{nombre}}`: `routes/auth.js:371-400`. ❌ Ruta, body y response desalineados. |
| 8 | GET `/register` | `src/services/registerService.js:10` | Backend solo expone POST `/api/register` (`routes/register.js:7`). ❌ Método incorrecto. |
| 9 | POST `/auth/login-business` | `src/services/authService.js:24` | `auth.js` activo no declara login-business; el archivo `auth copy.js` que sí lo contiene no está importado en `app.js`. ❌ |
| 10 | POST `/auth/register` | `src/services/authService.js:5` | No existe POST `/api/auth/register` en el router activo; registro activo está en `/api/register`. ❌ |

La tabla anterior resume los flujos principales; el anexo enumera los pares literales detectados, incluidos destinos sin ruta equivalente y URLs externas o dinamicas.

#### Inventario completo de pares literales FE (busqueda estatica)

Se recorrieron **459 archivos fuente FE** (`src/**/*.{js,jsx,ts,tsx}`), incluidos archivos `copy`/legacy. Se identificaron **160 pares unicos y 214 callsites**: 118 candidatos metodo/ruta en el catalogo BE, 29 sin ruta equivalente y 13 con URL externa o construida dinamicamente. La comparacion de paths relativos asume el prefijo `/api`; la ruta efectiva depende de `REACT_APP_API_BASE`/`REACT_APP_API_URL` y no se valida contra trafico runtime. Los archivos `copy`/legacy se marcan en la columna de funcion y no se asumen activos.

El nombre de funcion se infiere mediante la declaracion nominal mas cercana (heuristica); archivo:linea es la evidencia auditable. Los wrappers con argumento `endpoint` y las URLs construidas sin literal no se descomponen aqui; vease Preguntas abiertas.

| # | Funcion FE (heuristica) | Archivo FE:linea | Metodo/path FE | Ruta BE candidata | Archivo BE:linea | Auth | Estado |
|---:|---|---|---|---|---|---|---|
| 1 | handleDelete | `src/pages/admin_idon/AdminIdonNews.jsx:142` | DELETE `${ADMIN_NEWS_API}/${id}` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 2 | handleRemoveImage | `src/pages/admin_idon/AdminIdonNews.jsx:489` | DELETE `${ADMIN_NEWS_API}/${item.id}/image` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 3 | handleDelete | `src/pages/admin_idon/BackupsManager.jsx:84` | DELETE `/admin/backups/${id}` | `/api/admin/backups/:param` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 4 | handleDelete | `src/pages/admin_idon/BusinessTypes.jsx:59` | DELETE `/admin/business-types/${id}` | `/api/admin/business-types/:param` | `../idon-plataform_backend/src/routes/admin/businessTypes.js:124` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 5 | handleDelete | `src/pages/admin_idon/EmailTemplatesPage.jsx:67` | DELETE `/admin/email-templates/${type}` | `/api/admin/email-templates/:param` | `../idon-plataform_backend/src/routes/admin/emailTemplates.js:56` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 6 | handleDelete | `src/pages/admin_idon/Features.jsx:63` | DELETE `/admin/features/${id}` | `/api/admin/features/:param` | `../idon-plataform_backend/src/routes/admin/features.js:44` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 7 | handleDelete | `src/pages/admin_idon/Modulos.jsx:56` | DELETE `/admin/modules/${id}` | `/api/admin/modules/:param` | `../idon-plataform_backend/src/routes/admin/modules.js:64` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 8 | handleDelete | `src/pages/admin_idon/ReportsGenerator.jsx:94` | DELETE `/admin/reports/${id}` | `/api/admin/reports/:param` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 9 | handleDelete | `src/pages/admin_idon/Templates.jsx:173` | DELETE `/admin/templates/${id}` | `/api/admin/templates/:param` | `../idon-plataform_backend/src/routes/admin/templates.js:257` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 10 | handleDelete | `src/pages/admin_idon/Roles.jsx:136` | DELETE `/admin/tenant-roles/${id}?businessId=${selectedBiz.id}` | `/api/admin/tenant-roles/:param` | `../idon-plataform_backend/src/routes/admin/roles.js:142` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 11 | handleDelete | `src/pages/admin_idon/Users.jsx:82` | DELETE `/admin/users/${user.id}` | `/api/admin/users/:param` | `../idon-plataform_backend/src/routes/admin/users.js:107` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 12 | handleDelete | `src/pages/admin_idon/VersionsManager.jsx:73` | DELETE `/admin/versions/${id}` | `/api/admin/versions/:param` | `../idon-plataform_backend/src/routes/admin/versions.js:127` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 13 | handleDelete | `src/pages/business/OrdersList.jsx:51` | DELETE `/api/orders/${id}` | `/api/orders/:param` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 14 | fetchProtected; includes copy/legacy | `src/utils/auth_viejo.js:293`, `src/utils/auth_viejo.js:305` | GET `${API_BASE}${path}` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 15 | meApi; includes copy/legacy | `src/utils/auth_viejo.js:127` | GET `${API_BASE}/api/auth/me` | `/api/auth/me` | `../idon-plataform_backend/src/routes/auth.js:187` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 16 | handleDocumentNumberChange; includes copy/legacy | `src/pages/LoginPage copy.jsx:344` | GET `${API_BASE}/api/business-owners/find?type=cedula&number=${truncated}` | `/api/business-owners/find` | `../idon-plataform_backend/src/routes/businessOwners.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 17 | handleOwnerDocumentChange; includes copy/legacy | `src/pages/RegisterPage copy.jsx:47` | GET `${API_BASE}/api/business-owners/find?type=cedula&number=${value}` | `/api/business-owners/find` | `../idon-plataform_backend/src/routes/businessOwners.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 18 | handleDocumentNumberChange; includes copy/legacy | `src/pages/LoginPage copy.jsx:397` | GET `${API_BASE}/api/business-owners/find?type=ruc&number=${truncated}` | `/api/business-owners/find` | `../idon-plataform_backend/src/routes/businessOwners.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 19 | load; includes copy/legacy | `src/admin/layout/BusinessLayout copy.jsx:865` | GET `${API_BASE}/api/business-status/navigation` | `/api/business-status/navigation` | `../idon-plataform_backend/src/routes/businessStatus.js:792` | Sí | [MATCH] Coincidencia estatica |
| 20 | showError, inline callsite; includes copy/legacy | `src/pages/LoginPage copy.jsx:265`, `src/pages/RegisterPage copy.jsx:30` | GET `${API_BASE}/api/business-types` | `/api/business-types` | `../idon-plataform_backend/src/routes/businessTypeRoutes.js:6` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 21 | searchUserByCedula; includes copy/legacy | `src/utils/auth_viejo.js:217` | GET `${API_BASE}/api/businesses/user/search-by-cedula/${cedula}` | `/api/businesses/user/search-by-cedula/:param` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 22 | inline callsite | `src/config/qzConfig.js:14` | GET `${API_BASE}/api/print/cert` | `/api/print/cert` | `../idon-plataform_backend/src/routes/print.js:61` | Sí | [MATCH] Coincidencia estatica |
| 23 | loadNotifications | `src/components/NotificationBell.jsx:29` | GET `${API_BASE}/notifications-admin/all?filterType=pending` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 24 | loadConfig | `src/pages/business/SriConfigTestPage.jsx:150` | GET `${SRI_API}/api/einvoicing/config` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 25 | fetchLogs | `src/pages/admin_idon/ActivityLogs.jsx:25` | GET `/admin/activity-logs` | `/api/admin/activity-logs` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 26 | fetchBackups | `src/pages/admin_idon/BackupsManager.jsx:28` | GET `/admin/backups` | `/api/admin/backups` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 27 | handleDownload | `src/pages/admin_idon/BackupsManager.jsx:66` | GET `/admin/backups/${id}/download` | `/api/admin/backups/:param/download` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 28 | fetchBackups | `src/pages/admin_idon/BackupsManager.jsx:29` | GET `/admin/backups/settings` | `/api/admin/backups/settings` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 29 | Audit | `src/pages/admin_idon/Audit.jsx:39` | GET `/admin/billing-history` | `/api/admin/billing-history` | `../idon-plataform_backend/src/routes/admin/audit.js:7` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 30 | BusinessTypes, loadData | `src/pages/admin_idon/BusinessTypes.jsx:30`, `src/pages/admin_idon/Templates.jsx:41` | GET `/admin/business-types` | `/api/admin/business-types` | `../idon-plataform_backend/src/routes/admin/businessTypes.js:8` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 31 | Roles | `src/pages/admin_idon/Roles.jsx:98` | GET `/admin/businesses` | `/api/admin/businesses` | `../idon-plataform_backend/src/routes/admin/roles.js:9` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 32 | load; includes copy/legacy | `src/pages/admin_idon/Clientes copy.jsx:66`, `src/pages/admin_idon/Clientes.jsx:71` | GET `/admin/businesses/${business.id}/modules` | `/api/admin/businesses/:param/modules` | `../idon-plataform_backend/src/routes/admin/clients.js:450` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 33 | loadSubscriptionData | `src/pages/admin_idon/SubscriptionModal.jsx:109` | GET `/admin/businesses/${business.id}/subscription` | `/api/admin/businesses/:param/subscription` | `../idon-plataform_backend/src/routes/admin/clients.js:376` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 34 | load; includes copy/legacy | `src/pages/admin_idon/Requests copy.jsx:71` | GET `/admin/businesses/${request.business_id}/modules` | `/api/admin/businesses/:param/modules` | `../idon-plataform_backend/src/routes/admin/clients.js:450` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 35 | logData | `src/pages/admin_idon/BusinessStats.jsx:115` | GET `/admin/businesses/stats` | `/api/admin/businesses/stats` | `../idon-plataform_backend/src/routes/admin/businesses.js:10` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 36 | fetchAllData, ClientsPage; includes copy/legacy | `src/pages/admin_idon/AdminDashboard.jsx:34`, `src/pages/admin_idon/Clientes copy.jsx:651`, `src/pages/admin_idon/Clientes.jsx:739` | GET `/admin/clients` | `/api/admin/clients` | `../idon-plataform_backend/src/routes/admin/clients.js:11` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 37 | PlatformEinvoicingPage | `src/pages/admin_idon/PlatformEinvoicingPage.jsx:49` | GET `/admin/einvoicing/config` | `/api/admin/einvoicing/config` | `../idon-plataform_backend/src/routes/admin/einvoicing.js:18` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 38 | PlatformInvoicesPage | `src/pages/admin_idon/PlatformInvoicesPage.jsx:35` | GET `/admin/einvoicing/invoices` | `/api/admin/einvoicing/invoices` | `../idon-plataform_backend/src/routes/admin/einvoicing.js:47` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 39 | downloadFile | `src/pages/admin_idon/PlatformInvoicesPage.jsx:70` | GET `/admin/einvoicing/invoices/${invoice.invoice_id}/${format}` | `/api/admin/einvoicing/invoices/:param/:param` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 40 | EmailTemplatesPage, EmailModal | `src/pages/admin_idon/EmailTemplatesPage.jsx:39`, `src/pages/admin_idon/Payments.jsx:823` | GET `/admin/email-templates` | `/api/admin/email-templates` | `../idon-plataform_backend/src/routes/admin/emailTemplates.js:7` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 41 | Features | `src/pages/admin_idon/Features.jsx:33` | GET `/admin/features` | `/api/admin/features` | `../idon-plataform_backend/src/routes/admin/features.js:7` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 42 | Settings | `src/pages/admin_idon/Settings.jsx:41` | GET `/admin/fiscal-config` | `/api/admin/fiscal-config` | `../idon-plataform_backend/src/routes/fiscalConfigRoutes.js:6` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 43 | loadNews | `src/pages/business/BusinessHome.jsx:58` | GET `/admin/idon-news/active` | `/api/admin/idon-news/active` | `../idon-plataform_backend/src/routes/idonNewsRoutes.js:134` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 44 | fetchAllData, Features, AdminModulos... | `src/pages/admin_idon/AdminDashboard.jsx:36`, `src/pages/admin_idon/Features.jsx:34`, `src/pages/admin_idon/Modulos.jsx:29`, `src/pages/admin_idon/Templates.jsx:42`, `src/pages/admin_idon/VersionsManager.jsx:32` | GET `/admin/modules` | `/api/admin/modules` | `../idon-plataform_backend/src/routes/admin/modules.js:30` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 45 | load, AdminSolicitudes; includes copy/legacy | `src/pages/admin_idon/Clientes copy.jsx:63`, `src/pages/admin_idon/Clientes.jsx:68`, `src/pages/admin_idon/Requests copy.jsx:356` | GET `/admin/modules-with-features` | `/api/admin/modules-with-features` | `../idon-plataform_backend/src/routes/admin/modules.js:8` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 46 | Notifications | `src/pages/admin_idon/Notifications.jsx:27` | GET `/admin/notifications/system` | `/api/admin/notifications/system` | `../idon-plataform_backend/src/routes/admin/audit.js:21` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 47 | fetchAllData, Payments | `src/pages/admin_idon/AdminDashboard.jsx:37`, `src/pages/admin_idon/Payments.jsx:52` | GET `/admin/payments` | `/api/admin/payments` | `../idon-plataform_backend/src/routes/admin/payments.js:164` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 48 | PendingPayments | `src/pages/admin_idon/PendingPayments.jsx:93` | GET `/admin/payments/${encodeURIComponent(payment.sub_id)}/collection-history` | `/api/admin/payments/:param/collection-history` | `../idon-plataform_backend/src/routes/admin/payments.js:92` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 49 | PendingPayments | `src/pages/admin_idon/PendingPayments.jsx:67` | GET `/admin/payments/pending` | `/api/admin/payments/pending` | `../idon-plataform_backend/src/routes/admin/payments.js:31` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 50 | Settings | `src/pages/admin_idon/Settings.jsx:42` | GET `/admin/platform-settings` | `/api/admin/platform-settings` | `../idon-plataform_backend/src/routes/admin/settings.js:9` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 51 | fetchReports | `src/pages/admin_idon/ReportsGenerator.jsx:38` | GET `/admin/reports` | `/api/admin/reports` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 52 | handleDownload | `src/pages/admin_idon/ReportsGenerator.jsx:75` | GET `/admin/reports/${id}/download` | `/api/admin/reports/:param/download` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 53 | fetchAllData, Audit, mapRequests; includes copy/legacy | `src/pages/admin_idon/AdminDashboard.jsx:35`, `src/pages/admin_idon/Audit.jsx:40`, `src/pages/admin_idon/Requests copy.jsx:399`, `src/pages/admin_idon/Requests.jsx:197` | GET `/admin/requests` | `/api/admin/requests` | `../idon-plataform_backend/src/routes/admin/requests.js:10` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 54 | loadSubscriptionData | `src/pages/admin_idon/SubscriptionModal.jsx:141` | GET `/admin/subscriptions/${existingSubscription.id}/items` | `/api/admin/subscriptions/:param/items` | `../idon-plataform_backend/src/routes/admin/clients.js:356` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 55 | loadSubscriptionData | `src/pages/admin_idon/SubscriptionModal.jsx:123` | GET `/admin/subscriptions/${subRes.data.id}/items` | `/api/admin/subscriptions/:param/items` | `../idon-plataform_backend/src/routes/admin/clients.js:356` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 56 | loadData | `src/pages/admin_idon/Templates.jsx:40` | GET `/admin/templates` | `/api/admin/templates` | `../idon-plataform_backend/src/routes/admin/templates.js:15` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 57 | Roles | `src/pages/admin_idon/Roles.jsx:109` | GET `/admin/tenant-roles?businessId=${selectedBiz.id}` | `/api/admin/tenant-roles` | `../idon-plataform_backend/src/routes/admin/roles.js:68` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 58 | fetchUpdates | `src/pages/admin_idon/UpdatesManager.jsx:21` | GET `/admin/updates` | `/api/admin/updates` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 59 | UsersList | `src/pages/admin_idon/Users.jsx:30` | GET `/admin/users` | `/api/admin/users` | `../idon-plataform_backend/src/routes/admin/users.js:9` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 60 | fetchVersions | `src/pages/admin_idon/VersionsManager.jsx:31` | GET `/admin/versions` | `/api/admin/versions` | `../idon-plataform_backend/src/routes/admin/versions.js:54` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 61 | loadModulesAndFeatures | `src/components/DashboardBusinessSelector.jsx:63` | GET `/api/business/${businessId}/modules-and-features` | `/api/business/:param/modules-and-features` | `../idon-plataform_backend/src/routes/business.js:16` | Sí | [MATCH] Coincidencia estatica |
| 62 | loadBusinesses | `src/components/DashboardBusinessSelector.jsx:29` | GET `/api/businesses` | `/api/businesses` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 63 | useNavigationMenu | `src/hooks/useNavigationMenu.js:15` | GET `/api/navigation` | `/api/navigation` | `../idon-plataform_backend/src/routes/navigation.js:16` | Sí | [MATCH] Coincidencia estatica |
| 64 | OrdersList | `src/pages/business/OrdersList.jsx:23` | GET `/api/orders` | `/api/orders` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 65 | useSession; includes copy/legacy | `src/context/SessionContext copy.js:88`, `src/context/SessionContext.js:94` | GET `/auth/businesses` | `/api/auth/businesses` | `../idon-plataform_backend/src/routes/auth.js:233` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 66 | useSession, handleAuthLogout, loadProfile; includes copy/legacy | `src/context/SessionContext copy.js:165`, `src/context/SessionContext copy.js:237`, `src/context/SessionContext copy.js:522`, `src/context/SessionContext.js:170`, `src/context/SessionContext.js:242`, `src/context/SessionContext.js:539`, `src/pages/business/ProfilePage.jsx:49` | GET `/auth/me` | `/api/auth/me` | `../idon-plataform_backend/src/routes/auth.js:187` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 67 | fetchNews | `src/pages/BlogPage.jsx:55` | GET `/blog/news` | `/api/blog/news` | `../idon-plataform_backend/src/routes/blogRoutes.js:13` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 68 | handleDocumentNumberChange | `src/pages/LoginPage.jsx:272` | GET `/business-owners/find?type=cedula&number=${truncated}` | `/api/business-owners/find` | `../idon-plataform_backend/src/routes/businessOwners.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 69 | handleOwnerDocumentChange | `src/pages/RegisterPage.jsx:47` | GET `/business-owners/find?type=cedula&number=${value}` | `/api/business-owners/find` | `../idon-plataform_backend/src/routes/businessOwners.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 70 | handleDocumentNumberChange | `src/pages/LoginPage.jsx:325` | GET `/business-owners/find?type=ruc&number=${truncated}` | `/api/business-owners/find` | `../idon-plataform_backend/src/routes/businessOwners.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 71 | checkStatus, checkBusinessStatus, fetchBusinessInfo | `src/App.js:213`, `src/components/BusinessStatusGuard_.jsx:30`, `src/pages/PendingApprovalPage.jsx:61`, `src/pages/business/PaymentPendingPage.jsx:80` | GET `/business-status/my-status` | `/api/business-status/my-status` | `../idon-plataform_backend/src/routes/businessStatus.js:46` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 72 | loadNavigation, load | `src/hooks/useBusinessNavigation.js:16`, `src/admin/layout/BusinessLayout.jsx:810` | GET `/business-status/navigation` | `/api/business-status/navigation` | `../idon-plataform_backend/src/routes/businessStatus.js:792` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 73 | showError, inline callsite | `src/pages/LoginPage.jsx:225`, `src/pages/RegisterPage.jsx:29` | GET `/business-types` | `/api/business-types` | `../idon-plataform_backend/src/routes/businessTypeRoutes.js:6` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 74 | inline callsite | `src/services/catalogService.js:5` | GET `/catalog/business-types` | `/api/catalog/business-types` | `../idon-plataform_backend/src/routes/catalog.js:9` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 75 | inline callsite | `src/services/catalogService.js:10` | GET `/catalog/business-types/${typeId}/modules` | `/api/catalog/business-types/:param/modules` | `../idon-plataform_backend/src/routes/catalog.js:23` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 76 | inline callsite | `src/services/catalogService.js:15` | GET `/catalog/modules` | `/api/catalog/modules` | `../idon-plataform_backend/src/routes/catalog.js:61` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 77 | inline callsite | `src/services/catalogService.js:20` | GET `/catalog/modules/${moduleId}/pages` | `/api/catalog/modules/:param/pages` | `../idon-plataform_backend/src/routes/catalog.js:77` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 78 | loadCategories | `src/components/GlobalExpenseBubble.js:44` | GET `/expense-categories` | `/api/expense-categories` | `../idon-plataform_backend/src/routes/expensesCategoriesRoutes.js:9` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 79 | checkApiConnection; includes copy/legacy | `src/config/api copy.js:354`, `src/config/api.js:345` | GET `/health` | `/api/health` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 80 | fetchVersion | `src/hooks/useAppVersion.js:13` | GET `/meta.json?_=${Date.now()}` | `/api/meta.json` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 81 | BusinessContextProvider | `src/admin/config/BusinessContext.js:57` | GET `/public/businesses/slug/${subdomain}` | `/api/public/businesses/slug/:param` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 82 | inline callsite | `src/services/registerService.js:10` | GET `/register` | `/api/register` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 83 | inline callsite | `src/services/registerService.js:17` | GET `/register/${requestId}` | `/api/register/:param` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 84 | inline callsite | `src/services/subscriptionService.js:5` | GET `/subscriptions` | `/api/subscriptions` | `../idon-plataform_backend/src/routes/subscription.js:9` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 85 | handleToggle | `src/pages/admin_idon/AdminIdonNews.jsx:154` | PATCH `${ADMIN_NEWS_API}/${item.id}/toggle` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 86 | handleResolve | `src/components/NotificationBell.jsx:55` | PATCH `${API_BASE}/notifications-admin/${notificationId}/resolve` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 87 | handleToggleActive | `src/pages/admin_idon/Users.jsx:62` | PATCH `/admin/users/${user.id}/toggle-active` | `/api/admin/users/:param/toggle-active` | `../idon-plataform_backend/src/routes/admin/users.js:77` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 88 | handleUploadImage | `src/pages/admin_idon/AdminIdonNews.jsx:450` | POST `${ADMIN_NEWS_API}/${id}/image` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 89 | handleSave | `src/pages/admin_idon/AdminIdonNews.jsx:530` | POST `${ADMIN_NEWS_API}/${savedId}/image` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 90 | handleLoginSubmit; includes copy/legacy | `src/pages/LoginPage copy.jsx:524` | POST `${API_BASE}/api/auth/login` | `/api/auth/login` | `../idon-plataform_backend/src/routes/auth.js:73` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 91 | logoutApi; includes copy/legacy | `src/utils/auth_viejo.js:108` | POST `${API_BASE}/api/auth/logout` | `/api/auth/logout` | `../idon-plataform_backend/src/routes/auth.js:50` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 92 | refreshAccessTokenFlow; includes copy/legacy | `src/utils/auth_viejo.js:237` | POST `${API_BASE}/api/auth/refresh` | `/api/auth/refresh` | `../idon-plataform_backend/src/routes/auth.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 93 | registerBusinessApi; includes copy/legacy | `src/utils/auth_viejo.js:164` | POST `${API_BASE}/api/auth/register-business` | `/api/auth/register-business` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 94 | handleSelectBusiness; includes copy/legacy | `src/pages/LoginPage copy.jsx:608` | POST `${API_BASE}/api/auth/select-business` | `/api/auth/select-business` | `../idon-plataform_backend/src/routes/auth.js:134` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 95 | submitBusinessRegistrationRequest; includes copy/legacy | `src/utils/auth_viejo.js:179` | POST `${API_BASE}/api/businesses/requests/register` | `/api/businesses/requests/register` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 96 | getBusinessesByCedula; includes copy/legacy | `src/utils/auth_viejo.js:194` | POST `${API_BASE}/api/businesses/user/get-by-cedula` | `/api/businesses/user/get-by-cedula` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 97 | inline callsite | `src/config/qzConfig.js:39` | POST `${API_BASE}/api/print/sign` | `/api/print/sign` | `../idon-plataform_backend/src/routes/print.js:77` | Sí | [MATCH] Coincidencia estatica |
| 98 | handleRegisterSubmit, handleSubmit; includes copy/legacy | `src/pages/LoginPage copy.jsx:646`, `src/pages/RegisterPage copy.jsx:184` | POST `${API_BASE}/api/register` | `/api/register` | `../idon-plataform_backend/src/routes/register.js:7` | No en montaje; revisar handler | [MATCH] Coincidencia estatica |
| 99 | handleUpload | `src/pages/business/SriConfigTestPage.jsx:209` | POST `${SRI_API}/api/einvoicing/config/signature` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 100 | handleSubmit | `src/pages/business/SriConfigTestPage.jsx:61` | POST `${SRI_API}/auth` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 101 | inline callsite, handleApprove; includes copy/legacy | `src/services/registerService.js:22`, `src/pages/admin_idon/Requests copy.jsx:423`, `src/pages/admin_idon/Requests.jsx:221` | POST `/admin/${requestId}/approve` | `/api/admin/:param/approve` | `../idon-plataform_backend/src/routes/admin/requests.js:85` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 102 | inline callsite, handleReject; includes copy/legacy | `src/services/registerService.js:30`, `src/pages/admin_idon/Requests copy.jsx:434`, `src/pages/admin_idon/Requests.jsx:231` | POST `/admin/${requestId}/reject` | `/api/admin/:param/reject` | `../idon-plataform_backend/src/routes/admin/requests.js:103` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 103 | handleCreateBackup | `src/pages/admin_idon/BackupsManager.jsx:55` | POST `/admin/backups/create` | `/api/admin/backups/create` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 104 | handleSubmit | `src/pages/admin_idon/BusinessTypes.jsx:290` | POST `/admin/business-types` | `/api/admin/business-types` | `../idon-plataform_backend/src/routes/admin/businessTypes.js:39` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 105 | handleProvision | `src/pages/admin_idon/Clientes.jsx:159` | POST `/admin/businesses/${business.id}/provision` | `/api/admin/businesses/:param/provision` | `../idon-plataform_backend/src/routes/admin/clients.js:129` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 106 | handleSave | `src/pages/admin_idon/SubscriptionModal.jsx:214` | POST `/admin/businesses/${business.id}/subscribe` | `/api/admin/businesses/:param/subscribe` | `../idon-plataform_backend/src/routes/admin/clients.js:146` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 107 | handleUploadSignature | `src/pages/admin_idon/PlatformEinvoicingPage.jsx:91` | POST `/admin/einvoicing/config/signature` | `/api/admin/einvoicing/config/signature` | `../idon-plataform_backend/src/routes/admin/einvoicing.js:35` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 108 | handleSendEmail | `src/pages/admin_idon/PlatformInvoicesPage.jsx:91` | POST `/admin/einvoicing/invoices/${selectedInvoice.invoice_id}/email` | `/api/admin/einvoicing/invoices/:param/email` | `../idon-plataform_backend/src/routes/admin/einvoicing.js:137` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 109 | handleRetry | `src/pages/admin_idon/PlatformInvoicesPage.jsx:104` | POST `/admin/einvoicing/payments/${invoice.billing_history_id}/emit` | `/api/admin/einvoicing/payments/:param/emit` | `../idon-plataform_backend/src/routes/admin/einvoicing.js:84` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 110 | handleSave | `src/pages/admin_idon/EmailTemplatesPage.jsx:337` | POST `/admin/email-templates` | `/api/admin/email-templates` | `../idon-plataform_backend/src/routes/admin/emailTemplates.js:18` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 111 | handleSend | `src/pages/admin_idon/Payments.jsx:835` | POST `/admin/email/send-template` | `/api/admin/email/send-template` | `../idon-plataform_backend/src/routes/admin/payments.js:796` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 112 | handleSubmit | `src/pages/admin_idon/Features.jsx:328` | POST `/admin/features` | `/api/admin/features` | `../idon-plataform_backend/src/routes/admin/features.js:18` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 113 | handleSubmit | `src/pages/admin_idon/Modulos.jsx:300` | POST `/admin/modules` | `/api/admin/modules` | `../idon-plataform_backend/src/routes/admin/modules.js:38` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 114 | handleMarkPaid | `src/pages/admin_idon/Payments.jsx:83` | POST `/admin/payments/record` | `/api/admin/payments/record` | `../idon-plataform_backend/src/routes/admin/payments.js:491` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 115 | handleGenerate | `src/pages/admin_idon/ReportsGenerator.jsx:60` | POST `/admin/reports/generate` | `/api/admin/reports/generate` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 116 | handleSave, handleApproveWithModules; includes copy/legacy | `src/pages/admin_idon/Requests copy.jsx:142`, `src/pages/admin_idon/Requests copy.jsx:168` | POST `/admin/requests/${request.id}/save-modules` | `/api/admin/requests/:param/save-modules` | `../idon-plataform_backend/src/routes/admin/requests.js:120` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 117 | handleConfirmPayment; includes copy/legacy | `src/pages/admin_idon/Clientes copy.jsx:690`, `src/pages/admin_idon/Clientes.jsx:829` | POST `/admin/subscriptions/${subId}/mark-paid` | `/api/admin/subscriptions/:param/mark-paid` | `../idon-plataform_backend/src/routes/admin/payments.js:221` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 118 | handleReactive | `src/pages/admin_idon/Payments.jsx:176` | POST `/admin/subscriptions/${subId}/reactivate` | `/api/admin/subscriptions/:param/reactivate` | `../idon-plataform_backend/src/routes/admin/payments.js:739` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 119 | handleSuspend | `src/pages/admin_idon/Payments.jsx:156` | POST `/admin/subscriptions/${subId}/suspend` | `/api/admin/subscriptions/:param/suspend` | `../idon-plataform_backend/src/routes/admin/payments.js:723` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 120 | handleSave | `src/pages/admin_idon/Templates.jsx:159` | POST `/admin/templates` | `/api/admin/templates` | `../idon-plataform_backend/src/routes/admin/templates.js:130` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 121 | handleSubmit | `src/pages/admin_idon/Roles.jsx:364` | POST `/admin/tenant-roles` | `/api/admin/tenant-roles` | `../idon-plataform_backend/src/routes/admin/roles.js:105` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 122 | handleApplyUpdate | `src/pages/admin_idon/UpdatesManager.jsx:43` | POST `/admin/updates/${id}/apply` | `/api/admin/updates/:param/apply` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 123 | handleSubmit | `src/pages/admin_idon/VersionsManager.jsx:59` | POST `/admin/versions` | `/api/admin/versions` | `../idon-plataform_backend/src/routes/admin/versions.js:77` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 124 | handleValidate | `src/components/UserPasswordModal.jsx:16` | POST `/api/pos/cash-register/validate-jefa-caja` | `/api/pos/cash-register/validate-jefa-caja` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 125 | handleSubmit | `src/pages/ForgotPasswordPage.jsx:85` | POST `/auth/forgot-password` | `/api/auth/forgot-password` | `../idon-plataform_backend/src/routes/auth.js:406` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 126 | login, inline callsite; includes copy/legacy | `src/context/SessionContext copy.js:307`, `src/context/SessionContext.js:312`, `src/services/authService.js:10` | POST `/auth/login` | `/api/auth/login` | `../idon-plataform_backend/src/routes/auth.js:73` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 127 | inline callsite | `src/services/authService.js:24` | POST `/auth/login-business` | `/api/auth/login-business` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 128 | login; includes copy/legacy | `src/context/SessionContext copy.js:403`, `src/context/SessionContext.js:419` | POST `/auth/logout` | `/api/auth/logout` | `../idon-plataform_backend/src/routes/auth.js:50` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 129 | processQueue, useSession, inline callsite; includes copy/legacy | `src/config/api copy.js:193`, `src/config/api.js:180`, `src/context/SessionContext copy.js:130`, `src/context/SessionContext copy.js:221`, `src/context/SessionContext.js:135`, `src/context/SessionContext.js:226`, `src/services/authService.js:43` | POST `/auth/refresh` | `/api/auth/refresh` | `../idon-plataform_backend/src/routes/auth.js:12` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 130 | inline callsite | `src/services/authService.js:5` | POST `/auth/register` | `/api/auth/register` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 131 | handleSubmit | `src/pages/ResetPasswordPage.jsx:171` | POST `/auth/reset-password` | `/api/auth/reset-password` | `../idon-plataform_backend/src/routes/auth.js:456` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 132 | login; includes copy/legacy | `src/context/SessionContext copy.js:420`, `src/context/SessionContext.js:437` | POST `/auth/select-business` | `/api/auth/select-business` | `../idon-plataform_backend/src/routes/auth.js:134` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 133 | validateToken | `src/pages/ResetPasswordPage.jsx:108` | POST `/auth/validate-reset-token` | `/api/auth/validate-reset-token` | `../idon-plataform_backend/src/routes/auth.js:429` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 134 | handleSave | `src/components/GlobalExpenseBubble.js:85` | POST `/expenses` | `/api/expenses` | `../idon-plataform_backend/src/routes/expenses.js:10` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 135 | handleSendPaymentLinkByEmail, handleSendPaymentLink | `src/pages/admin_idon/Payments.jsx:128`, `src/pages/admin_idon/PendingPayments.jsx:154` | POST `/payphone/enviar-link-email` | `/api/payphone/enviar-link-email` | `../idon-plataform_backend/src/routes/payphone.js:70` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 136 | handleRegisterSubmit, handleSubmit, inline callsite | `src/pages/LoginPage.jsx:476`, `src/pages/RegisterPage.jsx:186`, `src/services/registerService.js:5` | POST `/register` | `/api/register` | `../idon-plataform_backend/src/routes/register.js:7` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 137 | inline callsite | `src/services/subscriptionService.js:10` | POST `/subscriptions/${subscriptionId}/activate` | `/api/subscriptions/:param/activate` | `../idon-plataform_backend/src/routes/subscription.js:49` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 138 | inline callsite | `src/services/subscriptionService.js:22` | POST `/subscriptions/${subscriptionId}/cancel` | `/api/subscriptions/:param/cancel` | `../idon-plataform_backend/src/routes/subscription.js:94` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 139 | inline callsite | `src/services/subscriptionService.js:15` | POST `/subscriptions/${subscriptionId}/suspend` | `/api/subscriptions/:param/suspend` | `../idon-plataform_backend/src/routes/subscription.js:72` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 140 | handleSave | `src/pages/admin_idon/AdminIdonNews.jsx:521` | PUT `${ADMIN_NEWS_API}/${item.id}` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 141 | handleSaveConfig | `src/pages/business/SriConfigTestPage.jsx:173` | PUT `${SRI_API}/api/einvoicing/config` | external/dynamic | - | - | [UNRESOLVED] No asignable a router BE desde este literal |
| 142 | handleSaveSettings | `src/pages/admin_idon/BackupsManager.jsx:94` | PUT `/admin/backups/settings` | `/api/admin/backups/settings` (no matching route) | - | - | [NO_MATCH] Sin coincidencia metodo/ruta |
| 143 | handleSubmit | `src/pages/admin_idon/BusinessTypes.jsx:287` | PUT `/admin/business-types/${item.id}` | `/api/admin/business-types/:param` | `../idon-plataform_backend/src/routes/admin/businessTypes.js:75` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 144 | handleSave; includes copy/legacy | `src/pages/admin_idon/Clientes copy.jsx:353`, `src/pages/admin_idon/Clientes.jsx:416` | PUT `/admin/businesses/${business.id}` | `/api/admin/businesses/:param` | `../idon-plataform_backend/src/routes/admin/clients.js:115` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 145 | handleSave; includes copy/legacy | `src/pages/admin_idon/Clientes copy.jsx:120`, `src/pages/admin_idon/Clientes.jsx:126` | PUT `/admin/businesses/${business.id}/modules` | `/api/admin/businesses/:param/modules` | `../idon-plataform_backend/src/routes/admin/clients.js:476` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 146 | handleSave | `src/pages/admin_idon/SubscriptionModal.jsx:211` | PUT `/admin/businesses/${business.id}/subscription/${existingSub.id}` | `/api/admin/businesses/:param/subscription/:param` | `../idon-plataform_backend/src/routes/admin/clients.js:388` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 147 | handleSave; includes copy/legacy | `src/pages/admin_idon/Requests copy.jsx:137` | PUT `/admin/businesses/${request.business_id}/modules` | `/api/admin/businesses/:param/modules` | `../idon-plataform_backend/src/routes/admin/clients.js:476` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 148 | handleSave; includes copy/legacy | `src/pages/admin_idon/Clientes copy.jsx:237`, `src/pages/admin_idon/Clientes.jsx:299` | PUT `/admin/clients/${client.id}` | `/api/admin/clients/:param` | `../idon-plataform_backend/src/routes/admin/clients.js:86` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 149 | handleSave | `src/pages/admin_idon/PlatformEinvoicingPage.jsx:70` | PUT `/admin/einvoicing/config` | `/api/admin/einvoicing/config` | `../idon-plataform_backend/src/routes/admin/einvoicing.js:26` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 150 | handleToggle, handleSave | `src/pages/admin_idon/EmailTemplatesPage.jsx:79`, `src/pages/admin_idon/EmailTemplatesPage.jsx:340` | PUT `/admin/email-templates/${tpl.type}` | `/api/admin/email-templates/:param` | `../idon-plataform_backend/src/routes/admin/emailTemplates.js:37` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 151 | handleSubmit | `src/pages/admin_idon/Features.jsx:325` | PUT `/admin/features/${item.id}` | `/api/admin/features/:param` | `../idon-plataform_backend/src/routes/admin/features.js:31` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 152 | handleSave | `src/pages/admin_idon/Settings.jsx:71` | PUT `/admin/fiscal-config` | `/api/admin/fiscal-config` | `../idon-plataform_backend/src/routes/fiscalConfigRoutes.js:7` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 153 | handleSubmit | `src/pages/admin_idon/Modulos.jsx:297` | PUT `/admin/modules/${item.id}` | `/api/admin/modules/:param` | `../idon-plataform_backend/src/routes/admin/modules.js:51` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 154 | handleSavePlatform | `src/pages/admin_idon/Settings.jsx:84` | PUT `/admin/platform-settings` | `/api/admin/platform-settings` | `../idon-plataform_backend/src/routes/admin/settings.js:21` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 155 | handleSave | `src/pages/admin_idon/Templates.jsx:157` | PUT `/admin/templates/${editingTemplate.id}` | `/api/admin/templates/:param` | `../idon-plataform_backend/src/routes/admin/templates.js:192` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 156 | handleSubmit | `src/pages/admin_idon/Roles.jsx:361` | PUT `/admin/tenant-roles/${item.id}` | `/api/admin/tenant-roles/:param` | `../idon-plataform_backend/src/routes/admin/roles.js:123` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 157 | handleSubmit | `src/pages/admin_idon/Users.jsx:315` | PUT `/admin/users/${user.id}` | `/api/admin/users/:param` | `../idon-plataform_backend/src/routes/admin/users.js:42` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 158 | handleSubmit | `src/pages/admin_idon/VersionsManager.jsx:57` | PUT `/admin/versions/${editingVersion.id}` | `/api/admin/versions/:param` | `../idon-plataform_backend/src/routes/admin/versions.js:96` | Sí | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 159 | handlePasswordChange | `src/pages/business/ProfilePage.jsx:112` | PUT `/auth/change-password` | `/api/auth/change-password` | `../idon-plataform_backend/src/routes/auth.js:318` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |
| 160 | handleSave | `src/pages/business/ProfilePage.jsx:77` | PUT `/auth/me` | `/api/auth/me` | `../idon-plataform_backend/src/routes/auth.js:268` | No en montaje; revisar handler | [MATCH] Coincidencia estatica; confirmar baseURL/prefijo |

### 4.2 Contratos de autenticación

1. Login FE envía `{email,password}` (`src/context/SessionContext.js:312`); BE lee esos campos y llama `authService.login` (`../idon-plataform_backend/src/routes/auth.js:73-98`). Respuesta BE usa `successResponse({token,user,businesses,requiresBusinessSelection,...,refreshToken})` (`auth.js:107-130`, `utils/response.js:10-17`). SessionContext exige `response.data.success === true` y consume `data.token/user/refreshToken` (`src/context/SessionContext.js:314-388`). ✅
2. Tokens de la ruta principal se almacenan en `sessionStorage` (`src/config/api.js:40-71`); otro cliente guarda `authToken`/usuario en `localStorage` (`src/services/authService.js:10-20`); fetch legacy utiliza otros nombres (`src/index.js:25-40`). No hay un único almacén/contrato.
3. Refresh principal envía `refreshToken`; BE lo acepta desde body o cookie y devuelve nuevo token/refresh (`src/config/api.js:180-184`, `../idon-plataform_backend/src/routes/auth.js:12-48`). Cookie `HttpOnly` es respaldo; el body también expone refresh al FE (`auth.js:24-32`).
4. Logout FE envía refresh token; BE lo invalida y limpia cookie (`src/context/SessionContext.js:419`, `../idon-plataform_backend/src/routes/auth.js:50-70`). El `logout()` de `services/authService.js` solo borra localStorage y no llama API (`src/services/authService.js:34-37`).
5. `/auth/login-business` existe en service FE legacy, pero no en router activo; flujo de selección de negocio actual usa `/auth/select-business`.

### 4.3 Contrato de errores

- Backend `errorResponse` emite `{success:false,statusCode,message,errors?}`; `errorHandler` registra error y convierte errores comunes a 409/400; resto a 500 genérico. `../idon-plataform_backend/src/utils/response.js:27-38`, `middleware/errorHandler.js:4-27`.
- Cliente Axios principal: en 401 refresca; al fallar, limpia token y dispara `auth:logout` (`src/config/api.js:134-213`). `SessionProvider` escucha el evento y limpia contexto (`src/context/SessionContext.js:509-520`).
- El cliente legacy navega directamente a `/login` para 401 (`src/services/apiClient.js:22-34`); fetch nativo tiene otro conjunto de claves y redirecciones (`src/index.js:12-50`).
- `SessionContext.loadBusinesses`, refresh, logout y varias rutas de carga silencian errores mediante `catch` vacío (`src/context/SessionContext.js:85-103,130-160,220-272,412-429`). La UI puede no mostrar el error de API al usuario.

## 5. Diagnóstico y propuestas

### 5.1 Hallazgos

| Severidad | Hallazgo trazable |
|---|---|
| 🔥 | Fallback JWT inseguro si falta `JWT_SECRET`: `../idon-plataform_backend/src/config/env.js:12`. Fallar el arranque en producción si no está configurado. |
| 🔥 | Contrato de validar Jefe/a de Caja no coincide en ruta, body ni response: `src/components/UserPasswordModal.jsx:16-33` vs `../idon-plataform_backend/src/routes/auth.js:371-400`. |
| 🔥 | CORS combina callback allowlist con `app.options('*', cors())` independiente: `../idon-plataform_backend/src/app.js:125-137`; revisar preflight y validar una única política. |
| ⚠️ | Endpoints de backups, reports, updates y activity-logs solicitados por UI no aparecieron en backend montado: `src/pages/admin_idon/BackupsManager.jsx:28-94`, `ReportsGenerator.jsx:38-60`, `UpdatesManager.jsx:21`, `ActivityLogs.jsx:25`. |
| ⚠️ | `login-business`, `auth/register` y GET `/register` no coinciden con el backend activo: `src/services/authService.js:5,24`, `src/services/registerService.js:10`, `../idon-plataform_backend/src/routes/register.js:7`. |
| ⚠️ | Tres estrategias de transporte/credenciales (api/sessionStorage, apiClient/localStorage, fetch nativo/legacy) con nombres y comportamiento 401 diferentes: `src/config/api.js:4-10,134-213`, `src/services/apiClient.js:3-34`, `src/index.js:12-50`. |
| ⚠️ | BaseURL de API y paths `/api` mezclados; health usa `/health` mientras el resto presupone base `/api`. Variables de entorno no documentadas en plantilla. `src/config/api.js:4-5,345`; `../idon-plataform_backend/src/app.js:146`. |
| ⚠️ | Sin Node engine ni `packageManager`; lockfiles npm y pnpm coexisten en ambos proyectos. `package.json` de cada raíz y archivos lock. |
| ⚠️ | Copias y código legacy (`App copy.js`, `App_.js`, `api copy.js`, routers/services `copy`) aumentan riesgo de editar el flujo inactivo. Los routers activos se determinan por imports de `../idon-plataform_backend/src/app.js:19-114`. |
| ⚠️ | No se encontró Helmet, rate limiting ni validación Joi/Zod/Yup, pese a dependencia Joi. `../idon-plataform_backend/package.json:34`; búsqueda de `src/`. |
| 💡 | Lógica SQL inline en rutas y módulos separados no uniformes dificultan tests y refactors; ejemplo auth directo vs register controller: `../idon-plataform_backend/src/routes/auth.js:187-266`, `routes/register.js:1-10`. |
| 💡 | Catch vacíos de sesión ocultan fallos de refresh/selección de negocios. `src/context/SessionContext.js:85-103,130-160,412-429`. |

Código muerto y endpoints huérfanos no se etiquetan como definitivos sin rastrear todas las llamadas dinámicas; los archivos `copy` no importados por `app.js` son inactivos como routers, aunque podrían seguir siendo referenciados por código fuera del router.

### 5.2 Cambios priorizados

| Prioridad | Cambio | Archivos | Impacto | Esfuerzo | Riesgo |
|---|---|---|---|---|---|
| 🔥 Crítico | Exigir `JWT_SECRET` y configuración crítica en producción, quitar secreto fallback. | `../idon-plataform_backend/src/config/env.js`, configuración de deploy | Evita emitir/verificar JWT con secreto conocido. | Bajo | Bajo |
| 🔥 Crítico | Alinear validación de Jefe/a de Caja: URL, payload, respuesta y auth; agregar prueba FE/BE. | `src/components/UserPasswordModal.jsx`, `../idon-plataform_backend/src/routes/auth.js` o `cashRegister.js` | Restaura flujo y reduce contrato ambiguo. | Medio | Medio |
| ⚠️ Medio | Confirmar cada ruta admin ausente; implementar en backend o retirar navegación/llamadas no soportadas. | `src/pages/admin_idon/{BackupsManager,ReportsGenerator,UpdatesManager,ActivityLogs}.jsx`, routers admin | Elimina 404 de administración. | Medio/alto | Medio |
| ⚠️ Medio | Consolidar Axios/fetch y estrategia de storage/refresh; retirar wrappers legacy solo tras migración. | `src/config/api.js`, `src/services/apiClient.js`, `src/index.js`, `src/services/authService.js`, `SessionContext.js` | Unifica auth, errores y baseURL. | Alto | Medio |
| ⚠️ Medio | Definir `engines`, `packageManager` y un único lockfile por workspace; documentar env keys no secretas. | `package.json`, lockfiles, `.env.example` | Builds reproducibles y onboarding. | Bajo/medio | Bajo |
| 💡 Mejora | Extraer SQL de rutas a servicios/repositorios y normalizar validación. | `../idon-plataform_backend/src/routes/**`, `controllers/**`, `services/**` | Reduce acoplamiento y mejora pruebas. | Alto | Medio |
| 💡 Mejora | Retirar duplicados legacy tras comprobar referencias; usar imports de `app.js` como fuente de verdad. | FE/BE archivos `copy` y variantes | Menos ambigüedad y deuda. | Medio | Medio |

### 5.3 Quick wins

1. Validar `JWT_SECRET` en producción y bloquear startup si falta.
2. Añadir prueba de contrato a `validate-jefe/jefa-caja` (actualmente tres discrepancias).
3. Resolver `/health` de forma explícita con baseURL independiente o endpoint `/api/health`, sin depender de un prefijo ambiguo.
4. Comprobar si Backups/Reports/Updates/Activity Logs deben existir; retirar temporalmente llamadas que no tienen endpoint si no están en alcance.
5. Añadir `.env.example` con nombres y valores dummy; nunca incluir credenciales.
6. Hacer que fallos de refresh/carga de negocios lleguen a estado UI o logger en lugar de `catch {}` silencioso.

### 5.4 Roadmap

1. 🔥 Cerrar gaps de seguridad/configuración y contratos de auth/caja.
2. ⚠️ Inventariar/decidir endpoints admin huérfanos y reparar rutas/métodos.
3. ⚠️ Unificar capa HTTP, baseURL, token storage y errores con pruebas de contrato.
4. ⚠️ Establecer validación request y migrar SQL inline a services/repositorios por dominios.
5. 💡 Eliminar archivos inactivos/duplicados después de comprobar imports y tests.
6. 💡 Formalizar OpenAPI y generar tipos FE↔BE para evitar divergencia de DTOs.

## 6. Diagramas

### Arquitectura FE → API → persistencia

```mermaid
flowchart LR
  UI["React 19 · App.js / pages / components"] --> ROUTES["React Router 7 · RouteGuard"]
  ROUTES --> SESSION["SessionProvider · api.js"]
  SESSION --> HTTP["Axios / fetch"]
  HTTP --> API["Express · src/app.js"]
  API --> AUTH["authMiddleware / businessContext / admin"]
  AUTH --> ROUTER["Routers · controllers/services/models"]
  ROUTER --> PG["PostgreSQL · pg Pool"]
  ROUTER --> CLOUD["Cloudinary"]
  ROUTER --> MAIL["Resend"]
  ROUTER --> PAY["PayPhone / SRI"]
  API --> SOCKET["Socket.IO"]
```

### Flujo de autenticación (código activo esperado)

```mermaid
sequenceDiagram
  participant UI as LoginPage / SessionProvider
  participant AX as api (Axios)
  participant BE as /api/auth
  participant DB as PostgreSQL
  UI->>AX: POST /auth/login {email,password}
  AX->>BE: Authorization no requerido
  BE->>DB: authService.login (consulta usuarios/negocios)
  BE-->>AX: {success:true,data:{token,refreshToken,user,...}}
  AX-->>UI: persiste access/refresh en sessionStorage
  UI->>BE: GET /auth/me con Bearer token
  BE-->>UI: profile {ok:true,data}
  Note over AX,BE: En 401 privado, api.js POST /auth/refresh con refreshToken
  UI->>BE: POST /auth/logout {refreshToken}
  BE-->>UI: invalida refresh y limpia cookie
```

Nota: el código tiene flujos legacy alternos en `services/apiClient.js`, `services/authService.js` y `src/index.js`; no comparten storage ni comportamiento de refresh.

## 7. ❓ Preguntas abiertas

1. ¿Cuál es el valor/forma esperada de `REACT_APP_API_BASE` y `REACT_APP_API_URL` en cada entorno (origen raíz o sufijo `/api`)? El archivo `.env` no se leyó.
2. ¿Los endpoints de Backups, Reports, Updates y Activity Logs están planeados, o deben retirarse de la UI?
3. ¿`/auth/login-business`, `/auth/register` y la validación Jefe/a de Caja son flujos todavía soportados? El backend activo no coincide con esas llamadas.
4. ¿Qué rutas deben permitir sin token la selección de negocio, periodontogramas y endpoints de PayPhone? El análisis de montaje no sustituye pruebas de autorización internas.
5. ¿Qué valores de role son canónicos (`superadmin` vs `super_admin`, `admin`/`admin_idon`) y dónde se define el RBAC de tenant?
6. ¿Hay cron/colas o caché desplegados fuera del código? `node-schedule` está declarado pero no se halló uso directo; no hay Redis declarado.
7. ¿Cuál lockfile/package manager se considera fuente de verdad y qué versiones de Node están certificadas?
8. ¿Debe prepararse un catálogo OpenAPI/exportable? El inventario de 588 registros estáticos incluye parámetros y montajes repetidos; sus contratos y autorización deben validarse en ejecución.
