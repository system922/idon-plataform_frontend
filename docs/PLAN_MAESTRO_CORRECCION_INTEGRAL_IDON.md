# PLAN MAESTRO DE CORRECCIÓN INTEGRAL IDON

Nombre oficial: `PLAN_MAESTRO_CORRECCION_INTEGRAL_IDON.md`

Fecha: 16 de diciembre de 2026

Estado: Propuesta técnica consolidada para autorización de implementación posterior

## 1. Información general

### 1.1 Repositorios y alcance

- Frontend: `C:\Users\JEFFERSON\idon-plataform`
- Código frontend: `C:\Users\JEFFERSON\idon-plataform\src`
- Backend: `C:\Users\JEFFERSON\idon-plataform_backend`
- Código backend: `C:\Users\JEFFERSON\idon-plataform_backend\src`
- Auditoría fuente: `C:\Users\JEFFERSON\idon-plataform\docs\AUDITORIA_INTEGRAL_ESTADO_ACTUAL_IDON.md`
- Aprovisionamiento crítico: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql`

### 1.2 Fuentes consultadas

Se consolidó:

- Auditoría integral de IDON de cuatro fases.
- Inventario de rutas de `src/routes/businessRoutes.jsx`.
- Registros Owner y Admin de `src/App.js`.
- Rutas, middleware, servicios, controladores y SQL backend.
- Archivo de aprovisionamiento y migraciones tenant/control-plane.
- Evidencia estática sobre dependencias, eventos y actualizaciones manuales.

No se encontró en `docs` un `PLAN_MAESTRO_IMPLEMENTACION_IDON.md` ni un plan anterior con el nombre `PLAN_MAESTRO_CORRECCION_INTEGRAL_IDON.md`. Por tanto, este documento nace sin un plan previo existente que conservar.

### 1.3 Restricciones

Este documento no autoriza ni ejecuta cambios. No se realizaron migraciones, aprovisionamientos, escrituras PostgreSQL, pruebas dinámicas, despliegues, instalaciones, operaciones Git ni cambios de código.

Odontología está fuera del alcance correctivo hasta autorización posterior.

### 1.4 Naturaleza de la evidencia

- Evidencia confirmada estáticamente: implementación visible en código.
- Evidencia parcial: evidencia suficiente para indicar riesgo, pero sin prueba runtime.
- Pendiente: requiere integración, E2E, concurrencia o PostgreSQL de desarrollo autorizado.
- No verificada: comportamiento externo, SRI, producción o estado real de bases existentes.

## 2. Propósito y objetivos

El plan convierte los hallazgos de la auditoría en una secuencia segura de correcciones con dependencias explícitas.

Debe lograr:

1. Aislamiento real multinegocio, multisucursal, multicaja y multiusuario.
2. Permisos granulares aplicados por backend y no solo por navegación.
3. Contextos revocables y revalidados.
4. Socket.IO autorizado por membresía y ámbito operativo.
5. Contratos únicos para ventas, pagos, cobros, caja e inventario.
6. Recepción y stock centralizados según D1 y D4.
7. Aprovisionamiento reproducible y verificable de tenants.
8. Facturación, NC, deuda, saldo a favor y reembolsos compatibles con T1/F3.
9. Actualización automática local y remota sin depender de botones manuales.
10. Migraciones compatibles con tenants nuevos y antiguos.

## 3. Estado actual de IDON

### 3.1 Confirmado estáticamente

- Existen esquemas PostgreSQL separados por tenant.
- Existe resolución de contexto de negocio y validación de membresía.
- Existen contexto de sucursal y punto de emisión en parte del sistema.
- Existen transacciones y locks en caja, inventario y recepciones.
- Socket.IO existe y genera rooms por negocio.
- Hay migraciones tenant con ledger `schema_migrations`.
- Hay provisioner SQL central y aprovisionamiento administrativo.
- Hay 135 entradas `path` declaradas en `businessRoutes.jsx`.
- Hay módulos extensos de POS, compras, inventario, agua, facturación y administración.

### 3.2 Confirmado parcialmente

- Autorización multinegocio.
- Revocación multisucursal.
- Selección multicaja.
- Permisos granulares.
- Actualización realtime.
- Aprovisionamiento de tenants.
- Facturación y NC.
- Inventario por ubicación.
- Integración entre módulos.

### 3.3 Pendiente de pruebas

- Cross-tenant y cross-sucursal runtime.
- Manipulación de socket.
- Refresh con contexto revocado.
- Cierres concurrentes.
- Venta incompleta y sobrepago.
- Recepciones duplicadas.
- NC concurrentes.
- Reembolsos.
- Aprovisionamiento real de tenant nuevo.
- Comparación tenant nuevo/tenant antiguo.
- Reconexión y reconciliación.

### 3.4 No verificado

- Estado real de producción.
- Base de datos de desarrollo inequívocamente identificada.
- Vigencia exacta de secretos.
- Compatibilidad SRI externa.
- Cobertura dinámica completa de cada endpoint.
- Comportamiento real de todos los tenants antiguos.

### 3.5 Fuera de alcance

- Odontología.
- Implementación de correcciones.
- Ejecución de migraciones o escrituras.

## 4. Decisiones aprobadas

### D1 — Inventario

- Mantener el servicio centralizado para escrituras de stock.
- Mantener `products.stock` sincronizado como agregado de compatibilidad hasta la fase aprobada de eliminación.

### D4 — Sucursales y bodegas

- Sucursales son unidades operativas.
- Bodegas son ubicaciones físicas.
- Tipos permitidos: CENTRAL, SUCURSAL, ADICIONAL.
- No crear tipos alternativos como `warehouse`, `store` o `mixed`.
- No aplicar fallback automático a CENTRAL.

### C1 — Cierre individual

- El cierre individual no descuenta inventario.
- Solo la última caja habilitada participante dispara la consolidación única de jornada/sucursal.

### C1-R — Devoluciones

- Aplicar las reglas aprobadas antes/después de la consolidación.
- No reabrir jornadas cerradas.

### C2 — Participantes

- Congelar el roster de cajas participantes.
- Solo las cajas habilitadas del roster pueden completar el cierre.

### A1 — Permisos

- Permisos granulares por negocio, sucursal, bodega, caja y operación.
- Separar solicitante, aprobador y ejecutor cuando corresponda.

### A2 — Devoluciones físicas

- Toda devolución física se registra e inspecciona.
- Clasificaciones: apto para venta, cuarentena, dañada/no apta y rechazada.
- Solo lo apto vuelve al stock disponible.
- La NC no incrementa inventario automáticamente.

### T1 — Snapshot fiscal

- El snapshot fiscal es inmutable.

### T2 — Separación de procesos

- Separar anulación comercial, anulación tributaria, devolución física y reembolso.

### T3 — Autoridad financiera

- Backend es autoridad única de importes y cantidades acreditables.
- Separar límites fiscales, límites monetarios, concurrencia e idempotencia.

### F1 — Aplicación de NC

- Aplicar la NC autorizada primero a la deuda de la factura de sustento.
- El excedente queda como saldo a favor.
- No existe reembolso automático.

### F2 — Pagos

- Pagos originales inmutables.
- Separar aplicación de NC, cartera, saldo a favor y reembolsos.
- Soportar contado, crédito, parcial y mixto.

### F3 — Reembolsos

- Estados: solicitado, aprobado, procesando, confirmado y fallido.
- Debe tener origen, método, evidencia, idempotencia y separación solicitante/aprobador/ejecutor.

## 5. Registro maestro de hallazgos

| Identificador | Prioridad | Hallazgo consolidado | Estado | Evidencia y archivos | Impacto | Etapa | Criterio de aceptación |
|---|---|---|---|---|---|---|---|
| IDON-P1-01 | P1 | Socket usa `businessId` del handshake sin validar membresía | Confirmado | `src/socket.js`; `src/routes/ordenes.js` | Cross-tenant | ES-01, ES-02, ES-03 | Conexión rechazada salvo membresía activa; room autorizada y revocable |
| IDON-P1-02 | P1 | Configuración fiscal global modificable por usuario autenticado | Confirmado | `src/routes/fiscalRoutes.js`; `src/app.js` | Configuración global alterada | ES-01 | Solo administrador autorizado puede escribir |
| IDON-P1-03 | P1 | Permisos JSON no se aplican uniformemente en backend; manager omite guards | Confirmado | `RouteGuard.jsx`; `navigationService.js`; rutas tenant | Operación fuera de rol | ES-02 | Permiso por acción en backend y frontend |
| IDON-P1-04 | P1 | Respuestas HTTP críticas pueden interpretarse como éxito | Confirmado parcialmente | `PosCheckoutPage.jsx`; `fetchWithAuth` | Pago/factura reportados incorrectamente | POS-01 | Toda 4xx/5xx produce error y no muestra éxito |
| IDON-P1-05 | P1 | Punto de emisión no es barrera común | Confirmado parcialmente | `SessionContext.js`; `auth.js`; `App.js` | Operación sin caja válida | CAJA-01 | Middleware exige caja autorizada y abierta cuando corresponda |
| IDON-P1-06 | P1 | Venta simple puede crear orden pagada sin validar partidas/pagos | Confirmado parcialmente | `routes/salesRouter.js` | Venta financiera incompleta | POS-01 | Venta solo persiste con partidas y pagos válidos |
| IDON-P1-07 | P1 | Ventas divergentes en varias rutas | Confirmado | `ordenes.js`; `posGeneral.js`; `retail.js`; `salesRouter.js` | Doble semántica y datos inconsistentes | POS-01 | Contrato único con una implementación central |
| IDON-P1-08 | P1 | Caja no está obligatoria uniformemente | Confirmado | POS routes; auth middleware | Operación entre cajas | CAJA-01 | Operación sensible rechazada sin caja válida |
| IDON-P1-09 | P1 | NC no aplica correctamente deuda/saldo/reembolso bajo T1/F1/F2/F3 | Confirmado estáticamente | `routes/einvoicing.js`; `credit_notes`; `accounts_receivable` | Divergencia fiscal y financiera | FAC-01 | Aplicación transaccional y reembolso independiente |
| IDON-P2-01 | P2 | Hook realtime usa sesión/URL potencialmente distinta | Confirmado parcialmente | `useRealtimeSync.js`; `config/api.js` | Datos no se refrescan | RT-01 | Hook usa API base y sesión activa |
| IDON-P2-02 | P2 | Socket solo tiene room por negocio | Confirmado | `src/socket.js` | Refrescos o datos entre ámbitos | ES-03 | Rooms por negocio/sucursal/caja/bodega autorizadas |
| IDON-P2-03 | P2 | Revocación de sucursal no se revalida uniformemente | Confirmado parcialmente | `auth.js`; `middleware/auth.js` | Acceso hasta expirar token | ES-04 | Refresh y solicitudes críticas revalidan asignación |
| IDON-P2-04 | P2 | Órdenes de compra usan pool global en transacción | Confirmado | `routes/purchaseOrders.js`; `config/database.js` | Orden parcial bajo concurrencia | COMP-01 | Todas las transacciones usan cliente dedicado |
| IDON-P2-05 | P2 | Exposición pública de datos de propietarios | Confirmado | `routes/businessOwners.js`; `src/app.js` | Enumeración y datos personales | ES-01 | Endpoint autorizado y minimizado |
| IDON-P2-06 | P2 | Cobertura realtime fragmentada | Confirmado | Hook; controladores; routes | Datos obsoletos | RT-01 | Catálogo entidad-evento con suscriptores |
| IDON-P2-07 | P2 | Controles manuales persistentes | Confirmado parcialmente por clasificación estática | 67 archivos contienen coincidencias textuales; no equivale a 67 controles activos | UX depende de refresh | RT-01 | Sustituir solo los controles de componentes/ rutas confirmados |
| IDON-P2-08 | P2 | Caché/polling/state local sin invalidación central | Confirmado parcialmente | frontend; `cacheHelper.js` | Datos obsoletos y carrera | RT-01 | Caché e invalidación central por entidad |
| IDON-P2-09 | P2 | Refresh conserva sucursal/caja revocadas | Confirmado | `authService.js` | Contexto inactivo persiste | ES-04 | Refresh revalida membership/branch/cash |
| IDON-P2-10 | P2 | Gastos tienen rutas duplicadas | Confirmado | `expenses.js`; `expensesCategoriesRoutes.js`; `purchasesRouter.js` | Semántica, caché y eventos divergentes | CT-01B | Un conjunto único de rutas y eventos |
| IDON-P2-11 | P2 | Inventario físico usa room solo por negocio | Confirmado | `inventoryRoutes.js`; `socket.js` | Refrescos cross-scope | INV-01, ES-03, RT-01 | Room e invalidación autorizadas por ámbito |
| IDON-P2-12 | P2 | Recepción robusta pero sin invalidación transversal | Confirmado | `purchaseReceipts.js`; frontend | Compra/stock/reportes obsoletos | REC-01, RT-01 | Evento relacionado invalida todas las entidades |
| IDON-P2-13 | P2 | Cobro legacy no valida uniformemente sucursal/caja/saldo | Confirmado parcialmente | `accountingReceivable.js` | Cobro inconsistente | CT-01A, CT-01B | Servicio común transaccional; legacy migrado sin duplicar lógica |
| IDON-P2-14 | P2 | Permisos insuficientes en empleados, roles y CRM | Integrado con P1-03 | `employeesRoutes.js`; `roleRoutes.js`; `crmRoutes.js` | Acciones administrativas no autorizadas | ES-02 | Matriz de acción aplicada por backend |
| IDON-P2-15 | P2 | Exposición pública de propietarios | Integrado con P2-05 | `businessOwners.js` | Enumeración | ES-01 | Sin acceso público |
| IDON-P2-16 | P2 | Agua muestra stock agregado como disponibilidad de sucursal | Confirmado | `waterDistributionController.js`; `RetornablesDashboardPage.jsx` | Stock cross-branch | AGUA-01 | Consultar `product_stock` por ubicación |
| IDON-P2-17 | P2 | Migración histórica de agua no garantiza el esquema consolidado | Confirmado | `migrate.js`; migraciones tenant/manual/control | Funciones incompletas | ET | Negocio nuevo usa provisioner consolidado; existentes fuera de alcance |
| IDON-P3-01 | P3 | Control-plane no tiene ledger equivalente | Confirmado y corregido parcialmente | `migrate.js`; control-plane SQL | Reejecución no trazable | ET | Ledger control-plane/versionado |
| IDON-P3-02 | P3 | Archivos heredados y sin referencias | Vigente | copias `copy` y servicios antiguos | Confusión y mantenimiento | LIM-01 | Clasificación/importación y limpieza autorizada |
| IDON-P3-03 | P3 | Variantes duplicadas | Vigente | archivos `copy`, versiones históricas | Riesgo de modificar flujo equivocado | LIM-01 | Registro activo vs heredado |
| IDON-P3-04 | P3 | Bodegas de devolución agua insuficientemente validadas | Confirmado | `waterDistributionController.js`; `waterDistribution.js` | Movimiento mal atribuido | AGUA-01 | Warehouse pertenece a sucursal autorizada |

Conteos únicos consolidados: P1=9, P2=15, P3=4. P2-14/P2-15 se mantienen como relaciones integradas y no duplican P1-03/P2-05.

## 6. Arquitectura objetivo

### 6.1 Identidad y tenant

- Access token corto con negocio seleccionado.
- Refresh token revocable.
- Contexto derivado y revalidado contra membresías activas.
- Owner separado de empleado operativo.
- Tenant schema resuelto por backend.
- No confiar en cabeceras o room seleccionada por el cliente.

### 6.2 Multisucursal

- Sucursal en JWT debe validarse contra asignación activa.
- Toda consulta SQL usa tenant y branch permitidos.
- Toda escritura requiere branch autorizado.
- Rooms incluyen negocio y sucursal.

### 6.3 Multicaja

- Middleware común de caja para POS, cobro, factura y cierre.
- Caja debe existir, pertenecer a branch y estar abierta cuando corresponda.
- Usuario no hereda acceso a otra caja.
- Roster C2 permanece congelado durante cierre.

### 6.4 Bodegas y stock

- `product_stock` es fuente de verdad por ubicación.
- `products.stock` conserva agregado de compatibilidad.
- `raw_material_stock` conserva cantidades por ubicación.
- `raw_materials.stock` conserva agregado global.
- Escritos pasan por D1.
- Recepciones apuntan siempre a CENTRAL.
- Transferencias usan origen/destino validados.

### 6.5 Permisos

- Matriz por módulo, página y operación.
- Contextos negocio/sucursal/bodega/caja.
- Separación solicitante/aprobador/ejecutor.
- Cache de navegación invalidada por versión.
- Cada endpoint de escritura verifica permiso y alcance.

### 6.6 Transacciones e idempotencia

- Reservar cliente dedicado para todo flujo multioperación.
- Usar locks por recurso.
- Persistir claves de idempotencia para compras, recepciones, cobros, NC y reembolsos.
- Devolver el resultado previo ante reintentos válidos.
- Contrastar payload y conflicto ante reutilización diferente.

### 6.7 Facturación y cartera

- Snapshot fiscal inmutable.
- Autoridad backend para cantidades e importes.
- NC primero a deuda soporte y excedente a saldo a favor.
- Pagos originales inmutables.
- Reembolso independiente.
- Separar operaciones tributarias, comerciales, físicas y financieras.

### 6.8 Eventos y actualización automática

- Evento contiene versión, entidad, acción, negocio, sucursal, caja/bodega cuando aplique.
- No emitir payloads sensibles innecesarios.
- Rooms autorizadas.
- Reconexión reconcilia desde backend.
- Operación propia se actualiza después de respuesta confirmada.
- Operaciones remotas invalidan entidades relacionadas.

### 6.9 Aprovisionamiento

- Provisioner debe ser un orquestador único, verificable e idempotente.
- Migraciones complementan y nunca crean estructuras incompatibles.
- Toda estructura transaccional se verifica después del aprovisionamiento.
- Los tenants existentes quedan fuera del alcance de actualización inmediata.

## 7. Dependencias y orden de implementación

### 7.1 Grafo bloqueante definitivo

La secuencia única de implementación debe usar el siguiente criterio:

1. `ET` establece estructura mínima, seeds y estados persistidos de aprovisionamiento.
2. `ES-01` fija identidad, tenant y portafolio.
3. `ES-02` fija permisos backend por acción y ámbito.
4. `ES-04` fija refresh, revalidación y revocación.
5. `ES-03` implementa rooms y suscripciones autorizadas después de ES-01/02/04.
6. `INV-01` fija stock por ubicación.
7. `CT-01A` fija el servicio común de cartera y cobros.
8. `CAJA-01` fija caja, sesión, roster y consolidación.
9. `POS-01` consume ES-01/02/04, INV-01 y CAJA-01; además consume CT-01A para ventas a crédito y abonos/cobros posteriores.
10. `COMP-01` consume ES-01/02/04 e INV-01.
11. `REC-01` consume COMP-01 e INV-01.
12. `FAC-01` consume POS-01, CAJA-01 y CT-01A.
13. `AGUA-01` consume ES-01/02/04, INV-01, CAJA-01 y CT-01A.
14. `CT-01B` integra cobros legacy, gastos, CRM, empleados y reportes sobre CT-01A.
15. `RT-01` prepara catálogo desde el inicio y activa sockets después de ES-03 y contratos persistidos.
16. `LIM-01` puede ejecutarse en paralelo después de confirmar bundle/import.
17. `TEST-01` integra todas las etapas.

```text
ET
 └─ ES-01
     └─ ES-02
         └─ ES-04
             └─ ES-03

ET + ES-01/02/04
 ├─ INV-01
 │   ├─ COMP-01 ── REC-01
 │   └─ POS-01
 ├─ CT-01A
 │   ├─ POS-01 crédito/abonos
 │   ├─ FAC-01
 │   └─ AGUA-01
 ├─ CAJA-01
 │   └─ POS-01 contado/crédito/mixto con caja
 └─ CT-01B

RT-01: preparación paralela desde ET; activación después de ES-03
LIM-01: paralelo después de confirmar imports
TEST-01: por etapa y final
```

### 7.2 Tabla obligatoria de etapas

| Etapa | Prerrequisitos | Actividades paralelas | Bloqueos | Criterio de salida |
|---|---|---|---|---|
| ET | Ninguno de implementación; acceso a esquema de desarrollo aprobado | Inventario de tablas, clasificación migración/provisioner | Sin DDL/migración real hasta autorización | Negocio nuevo completo y verificable; tenants existentes excluidos |
| ES-01 | ET | Diseño de matriz tenant/scope | Nada operativo debe continuar con `businessId` libre | Cross-tenant bloqueado |
| ES-02 | ES-01 | Diseño de permisos por módulo/página/acción | Endpoints de escritura no pueden pasar a producción | 403 por acción no autorizada |
| ES-04 | ES-01, ES-02 | Diseño de revocación y sesiones | Socket/realtime no puede usar contextos revocados | Refresh revalida contexto |
| ES-03 | ES-01, ES-02, ES-04 | Catálogo de rooms/payloads | No ampliar eventos hasta membership y ámbitos | Room solo autorizada y revocable |
| INV-01 | ET, ES-01, ES-02 | Contratos stock/warehouse | Compras, POS, agua y recepciones no deben hacer escrituras de stock | D1/D4/Dual reconcilian |
| CAJA-01 | ET, ES-01, ES-02, ES-04 | Diseño C1/C1-R/C2 | POS no puede aceptar caja como contexto obligatorio | Roster/estado/consolidación probados |
| CT-01A | ET, ES-01, ES-02 | Contrato financiero compartido | FAC-01 y AGUA-01 no pueden registrar cobros por rutas independientes | Deuda/cobro/saldo transaccionales e idempotentes |
| POS-01 | ES-01/02/04, INV-01, CAJA-01; CT-01A para crédito/abonos | Contratos HTTP/e2e | Contado no debe depender artificialmente de deuda; crédito/abonos sí consumen CT-01A | Ventas completas y parciales transaccionales |
| COMP-01 | ES-01/02/04, INV-01 | Contrato proveedor/orden | No ejecutar recepciones hasta resolver unidades e items | Orden transaccional dedicada |
| REC-01 | COMP-01, INV-01 | Idempotencia/evidencia | No recibir a bodega distinta de CENTRAL | Recepción reintetable sin duplicar |
| FAC-01 | POS-01, CAJA-01, CT-01A | Snapshot fiscal y estados NC | No aplicar NC/reembolso sin deuda y snapshot | NC/deuda/saldo/reembolso trazables |
| AGUA-01 | INV-01, CAJA-01, CT-01A, ES-01/02/04 | Contratos rutas/cobros | No atribuir stock/cobro/caja sin contexto | Agua completa por sucursal/bodega |
| CT-01B | CT-01A, ES-02, POS-01 | Consolidación contable/reportes | No aceptar cobros legacy divergentes | Gastos/cobros/CRM/empleados consistentes |
| RT-01 | Catálogo entidad, ES-03 y operaciones confirmadas | Diseñar caché/frontend | No sustituir persistencia por eventos | Refetch propio/remoto y reconexión |
| LIM-01 | Inventario de imports/bundle | Depuración documental | No eliminar sin confirmación dinámica | Solo activos declarados |
| TEST-01 | Etapas por integrar; última después de RT-01 | Preparación de fixtures | No certificar sin entorno autorizado | Suite matriz completa |

### 7.3 Actividades paralelas y bloqueos explícitos

Actividades paralelas desde el inicio:

- Catálogo de entidades/eventos.
- Matriz de permisos.
- Inventario de tablas/migraciones.
- Clasificación de archivos activos, copias y heredados.
- Preparación de pruebas unitarias.
- Diseño de estados de aprovisionamiento y caja.

No son paralelos de implementación:

- Socket antes de membresía y scopes.
- POS antes de `CAJA-01`.
- Recepción antes de `COMP-01` e inventario por ubicación.
- NC/reembolso antes de snapshot fiscal y deuda.
- RT antes de contratos persistidos y eventos autorizados.
- Limpiar archivos antes de confirmar el import real.

## 8. Plan de implementación por etapas

## ET — Consolidación integral del aprovisionamiento tenant

### Objetivo

Actualizar `provision_business_tenant.sql` para que cada negocio nuevo nazca con toda la estructura tenant vigente de sus módulos seleccionados, sin depender de migraciones independientes ni creación dinámica desde rutas.

Las migraciones existentes siguen siendo fuentes históricas para identificar cambios acumulados. No son el mecanismo objetivo de aprovisionamiento de negocios nuevos.

### Alcance correcto

- El provisioner conserva su función de tenant.
- Recibe el negocio aprobado, el schema y los módulos seleccionados.
- Crea/verifica estructuras dentro de ese schema.
- Utiliza estructuras `public` existentes como entrada de configuración y módulos.
- No instala ni reemplaza el control-plane.
- No actualiza indiscriminadamente schemas de negocios existentes.

### Evidencia y diferencia con el archivo heredado

El archivo activo y `provision_business_tenant copy.sql` son byte por byte idénticos. La copia no tiene referencias/importaciones detectadas y no forma parte del flujo activo.

Estado pendiente de verificación: `migrateControlPlane()` carga todos los `.sql` de `src/db/functions` en el flujo registrado; por tanto, la existencia de un archivo con nombre `copy.sql` dentro de esa carpeta no puede declararse inactiva hasta comprobar el ejecutor real y el orden efectivo de definición.

Evidencia necesaria:

- Confirmar que `src/db/migrate.js` lee la carpeta completa de funciones y llama `fnClient.query(fnSql)` por archivo.
- Confirmar el orden lexicográfico real de `readdir()` en el entorno.
- Comprobar si PostgreSQL conserva la última definición o si el nombre de función coincide y una definición falla.
- Ejecutar una inspección autorizada de `pg_proc/procatalog` o una prueba aislada.
- Verificar si la copia produce duplicación observable de la función o solo una sustitución idempotente.

Hasta obtener esa evidencia: no declarar que la copia esté inactiva ni que no se ejecuta. El riesgo queda abierto y la copia no debe convertirse en fuente alternativa.

Análisis estático del provisioner activo:

- 100 declaraciones `CREATE TABLE`.
- 99 nombres únicos de tablas.
- 7 declaraciones `CREATE FUNCTION`.
- 180 declaraciones de índices.
- 39 cláusulas `FOREIGN KEY` explícitas.
- 161 apariciones de `REFERENCES`.
- 3 tipos ENUM.
- 5 triggers observados.
- Central warehouse y funciones de guardia.

Hallazgos relacionados: P2-16, P2-17, P3-01/P3-02/P3-03 y divergencias entre provisioner, migraciones y rutas.

### Matriz de estructuras tenant que deben quedar consolidadas

| Dominio | Tablas/estructura objetivo | Estado actual | Acción del provisioner |
|---|---|---|---|
| Identidad/roles | users, roles, permissions JSON, branch assignments | Provisioner crea users/roles/settings, pero permisos/owner y branch assignments requieren revisión | Incorporar usuarios, roles y permisos finales; conservar owner en control-plane |
| Sucursales/bodegas/caja | branches, warehouses, emission_points, sri_sequences, cash sessions/openings/closings, journeys/consolidation | Provisioner cubre branches/warehouses/emission/some cash; cierre/consolidación incompletos | Incorporar estructura final C1/C1-R/C2 y estado persistente |
| Inventario | products, product_stock, products.stock, inventory_movements, transfers, FIFO, production, physical | Provisioner cubre base; migrations 00004/00005 crean stock, transfers, raw stock y production | Incorporar todo el bloque de inventario final directamente |
| Compras/recepción | suppliers, purchase_orders, items, purchase_receipts, receipt items, request idempotency | Provisioner cubre solicitudes/compras/recepciones; purchase_receipt_requests es migration-only | Incorporar receipt_requests e integridad supplier/idempotencia |
| POS/pagos | pos_orders, pos_order_items, pos_payments, discounts, counters, collaborators | Provisioner cubre base; rutas crean pos_payments, order_collaborators y daily counter bajo demanda | Consolidar estas tablas y estados desde el primer aprovisionamiento |
| Facturación | einvoice_config, einvoices, credit_notes, remissions, voids, reports, retentions | Provisioner cubre base EINvoicing; activo/alterno debe verificarse contra desarrollo | Incorporar estructura/snapshot/NC/devolución final |
| Cartera | accounts_receivable, receivable_payments, payment applications, credit balance, refunds | Provisioner cubre base parcial; ruta crea accounts_receivable bajo demanda | Incorporar cuentas, pagos, aplicaciones, saldo y reembolsos aprobados |
| Agua | containers, balances, routes, deliveries, movements, sales, settings, loans/refills/returns, bonuses | Provisioner cubre contenedores/bases; 00006–00011 agregan rutas y bonificaciones | Incorporar todo el bloque condicionado al módulo agua |
| CRM/empleados/gastos | customers, crm segments/interactions, employees, attendance, payroll, expenses | Provisioner cubre muchas tablas; CRM/payroll/expenses usan DDL runtime | Incorporar tablas finales y relaciones sin creación por página |
| Producción | production_batches/items, raw_material_stock/movements | Migration 00005 y service code; provisioner no lo crea completamente | Incorporar solo si el módulo correspondiente/depende está seleccionado |
| Notificaciones/reportes | push, scheduled/email, reports_cache, notification history | Provisioner cubre parte; rutas crean plantillas/logs bajo demanda | Incorporar tablas y índices finales |

### Tablas migraciones-only

Confirmadas por comparación estática:

- `product_stock`.
- `purchase_receipt_requests`.
- `stock_transfers`.
- `stock_transfer_items`.
- `raw_material_stock`.
- `production_batches`.
- `production_batch_items`.

Además, `accounts_receivable`, `crm_custom_segments`, `expenses`, `email_templates`, `email_logs`, `employee_payrolls`, `employee_payroll_details`, `daily_order_counter`, `pos_payments` y `order_collaborators` pueden crearse bajo demanda por rutas/controladores aunque el provisioner ya intenta definir estructuras equivalentes.

Además, otras estructuras históricas o dinámicas deben auditarse antes de actualizar el SQL:

- Tablas y columnas de cierre/consolidación C1/C1-R/C2.
- Estructuras de NC, saldo a favor y reembolsos.
- Tablas de nómina y detalles.
- Tablas de reportes/notificaciones.
- Relaciones faltantes de receipt/supplier.
- Triggers y funciones que hoy existen solo en migraciones.

### Tablas bajo demanda identificadas

- Gastos y categorías.
- Segments CRM.
- Nómina y detalles.
- Tablas POS y pagos.
- Algunas tablas de recibos/notificaciones.
- Cuentas por cobrar.
- Tablas históricas o auxiliares creadas por rutas antiguas.

Todas deben incorporarse directamente en la estructura final del provisioner tenant consolidado.

### Inventario obligatorio de DDL bajo demanda

| Archivo | Función/proceso | Objeto | Esquema | Módulo | Condición | Estado actual | Tratamiento objetivo | Evidencia |
|---|---|---|---|---|---|---|---|---|
| `src/controllers/accountingReceivable.js`, `ensureReceivablesTable` | Handlers de cuentas por cobrar | `accounts_receivable` | Tenant | accounting/pos | La tabla se asegura antes de siete handlers | Provisioner la declara; DDL runtime puede definir una forma divergente | Consolidar una definición única | Auditoría de columnas e inserciones |
| `src/routes/posGeneral.js`, `ensureOrderMetadata` | Creación de venta POS general | `pos_orders` columnas, `order_collaborators` | Tenant | pos | Antes de búsquedas/creación de colaborador u orden | Provisioner cubre parte; DDL runtime agrega columnas | Incorporar columnas/FK desde el aprovisionamiento | Vista de migración/handler |
| `src/routes/posGeneral.js`, order submission | `daily_order_counter`, `pos_payments` | Tenant | pos | Durante creación/cobro de orden | Provisioner cubre ambos; puede haber divergencia de enum/default | Unificar definición final | Evidencia por rutas |
| `src/routes/ordenes.js` | PATCH paid/mark printed | `pos_payments`, `pos_orders.printed` | Tenant | pos/orders | Al pagar o marcar impreso | Provisioner cubre payment base; `printed` debe verificarse | Consolidar antes de uso | Rutas activas |
| `src/routes/retail.js`, `/orders` | `daily_order_counter`, `pos_payments` | Tenant | retail/pos | Durante creación de orden retail | Provisioner tiene base POS/retail | Consolidar sin crear bajo demanda | Ruta activa |
| `src/routes/payrollRoutes.js`, `ensureTablesExist` | Generate/save/pay payroll | `employee_payrolls`, `employee_payroll_details` | Tenant | employees/payroll | Al usar las operaciones de nómina | DDL runtime, con definición distinta del provisioner | Consolidar estructura final y omitir runtime DDL | Ruta activa |
| `src/routes/purchasesRouter.js`, `ensureExpensesTable` | CRUD/export gasto | `expenses` | Tenant | accounting/purchases | Al listar o modificar gastos | Provisioner declara estructura parcial; runtime usa forma distinta | Consolidar en provisioner | Ruta activa |
| `src/routes/notificationsEmailRoutes.js`, `ensureTables` | Plantillas/logs email | `email_templates`, `email_logs` | Tenant | notifications | Al consultar/crear plantillas y registrar envío | DDL runtime; `email_logs.template_id` no tiene FK | Incorporar estructura final | Ruta activa |
| `src/routes/crmRoutes.js`, `ensureSegmentsTable` | Segmentos CRM | `crm_custom_segments` | Tenant | crm | Al listar/crear segmentos | Provisioner y runtime crean estructuras equivalentes | Elegir una sola definición final | Ruta activa |
| `src/routes/crmRoutes.js`, campaign handlers | `email_campaigns.image_url` | Tenant | crm | Crear/editar campaña con `ADD COLUMN IF NOT EXISTS` | Error runtime se ignora con catch vacío | Incorporar o retirar el ADD dinámico tras validar | Handler activo |
| `src/services/einvoicingService.js` / `routes/einvoicing.js` | Emisión/nota/crédito | `einvoice_config.p12_base64`, `einvoices.discount_amount/credited_amount` | Tenant | einvoicing | Durante configuración, emisión o crédito | ALTER runtime/definición provisioner | Consolidar columnas e índices en provisioner | Servicio y ruta activos |
| `src/routes/einvoicing copy.js` | Dormant copy route | debit/void/remission/report/retention tables | Tenant | einvoicing | Solo si se monta; actualmente no | No activo; no copiar como evidencia funcional | Revisar antes de limpiar/activar | Copy no montada |
| `src/db/migrate.js`, `migrateTenantModule` | Migración tenant | `schema_migrations` y archivos SQL | Tenant | core/módulo activo | CLI/migración objetivo; no startup del aprovisionamiento directo | Histórica y separada del provisioner consolidado | Retirar cuando el provisioner esté completo y autorizado | Ejecutador activo |

### Configuración inicial obligatoria

### Orden definitivo de aprovisionamiento de negocio nuevo

El orden documental obligatorio es:

1. Solicitud aprobada y snapshot inmutable de módulos y funcionalidades.
2. Crear registro inactivo y schema tenant.
3. Crear estructuras comunes obligatorias.
4. Crear estructuras condicionales de módulos contratados y sus dependencias.
5. Garantizar exactamente una bodega CENTRAL.
6. Crear roles y permisos iniciales aprobados.
7. Aplicar seeds y configuraciones compatibles.
8. Crear sucursales, cajas y puntos solo cuando correspondan a la solicitud/configuración aprobada.
9. Verificar integridad estructural y funcional.
10. Registrar `provisioned_at` solo después de superar toda la verificación.
11. Activar el negocio según suscripción y pago.

No debe existir una secuencia alternativa que haga depender el negocio nuevo de migraciones tenant posteriores.

- Central warehouse única.
- Roles iniciales.
- Permisos iniciales.
- Settings core.
- Bodega inicial.
- Puntos de emisión solo cuando exista una sucursal configurada.
- Secuencias SRI.
- Fiscal config tenant donde corresponda.
- Configuración POS/retail.
- Configuración de agua solo si el módulo está activo.

No se consideran requeridas sucursales, cajas o puntos de emisión genéricos si no fueron definidos en la solicitud.

### Dependencias estructurales por módulo

| Solicitud | Dependencias añadidas por provisioner actual | Dependencia estructural a preservar |
|---|---|---|
| purchases | suppliers | purchase/supplier/procurement tables |
| kitchen/tables/delivery/einvoicing/orders/retail | pos | POS order/items/payment structures |
| accounting | einvoicing | Accounting and invoice structures |
| employees | employees + pos | Employee and POS collaboration structures |
| inventory | inventory stock structures | product_stock, warehouses, movements |
| water | tables determined by controller/module code | water structures and branch/warehouse context |

Los módulos no contratados no deben crear sus estructuras como efecto lateral.

### Flujo real actual verificable

El flujo actual está separado en cuatro capas:

1. Un administrador aprueba la solicitud con `POST /api/admin/:requestId/approve`.
2. `createBusinessFromRequest()` comienza una transacción, crea `public.businesses` inactivo, copia módulos/features solicitados, vincula al owner y marca la solicitud aprobada.
3. La aprobación no crea el esquema tenant ni las tablas.
4. Un administrador ejecuta por separado `POST /api/admin/businesses/:businessId/provision`.
5. `provisionTenantTables()` obtiene módulos activos y la solicitud aprobada.
6. Ejecuta `public.provision_business_tenant(request_id, schema_name, module_codes)`.
7. Ejecuta las migraciones tenant core `00004-create-warehouses.sql` y `00005-warehouse-inventory-operations.sql`.
8. Actualiza `public.businesses.provisioned_at`.
9. El pago confirma una suscripción y activa `public.businesses.is_active`.

Archivos comprobados:

- `src/routes/admin/requests.js`: aprobación.
- `src/services/provisioningService.js`: creación business, módulos, owner y provisioner.
- `src/db/functions/provision_business_tenant.sql`: creación de esquema/tablas.
- `src/db/migrate.js`: migraciones tenant y ledger.
- `src/routes/admin/clients.js`: punto de provisionamiento.
- `src/routes/payphone.js`: activación por pago.

### Configuración inicial actual

Verificación estática actual:

- El provisioner crea una fila única `business_profile` con nombre legal.
- Crea o verifica una bodega CENTRAL.
- Crea tablas de roles/usuarios/settings.
- Define `roles.permissions` vacío por defecto.
- No crea rol tenant, sucursal, punto de emisión, secuencia fiscal inicial ni settings generales como preparación completa.
- La membresía owner permanece en `public.business_users`; no se crea el usuario tenant owner automáticamente.
- Branches/emission points requieren configuración posterior aprobada.
- Módulos activos pueden condicionar módulos adicionales por dependencias dentro del provisioner.

Configuraciones que deben quedar obligatorias en la implementación futura:

- Central warehouse.
- Rol owner y permisos por defecto no genéricos.
- Settings mínimos definidos por módulo.
- Secuencias fiscales solo cuando exista el establecimiento/punto configurado.
- Configuración POS/retail solo si el módulo fue activado.
- Configuración agua solo si el módulo fue activado.
- Branch/box solo si fue creada o asignada por la solicitud de aprobación.

### Atomicidad y recuperación del aprovisionador tenant

No se debe presentar el provisioner tenant completo como una única transacción PostgreSQL indeterminada.

Diseño objetivo:

1. Aprobar y reservar el negocio con snapshot de módulos.
2. Crear o verificar el schema tenant completo desde el provisioner consolidado.
3. Persistir fases e intentos de aprovisionamiento.
4. Registrar errores sin mezclar migraciones como mecanismo futuro.
5. Ejecutar seeds tenant idempotentes.
6. Verificar toda la estructura tenant.
7. Marcar `provisioned_at` solo después de la verificación satisfactoria.
8. Permitir reanudación sin duplicar tablas, roles, bodega central o configuraciones.

Transacciones permitidas:

- aprobación/creación del negocio y snapshot de módulos;
- DDL tenant que pueda ejecutarse como una unidad segura;
- seeds tenant mediante insert/upsert y locks;
- actualización final del estado/provisioned_at después de verificar.

No se prometerá rollback global si PostgreSQL, DDL o extensiones no permiten una única transacción estable. El plan debe usar estados persistidos y reanudación idempotente.

### Idempotencia segura del aprovisionamiento

- Reejecutar no debe duplicar schemas, tablas, índices, restricciones, triggers, roles, relaciones o seeds.
- Los objetos existentes deben verificarse contra columnas, tipos, PK/FK, índices, checks y funciones esperadas.
- Las diferencias compatibles pueden reconciliarse solo según reglas explícitas.
- Las diferencias incompatibles deben reportarse y bloquear el aprovisionamiento.
- Las configuraciones personalizadas no se sobrescriben sin una regla aprobada.
- Los seeds no deben actualizar datos operativos ni desactivar recursos por defecto.
- Central warehouse se garantiza por su regla de identidad, no creando duplicados.
- El estado de reanudación debe saber qué fase terminó y qué fase está pendiente.

### Tenant nuevo

Flujo objetivo:

1. Solicitud aprobada y snapshot de módulos.
2. Crear registro inactivo y esquema.
3. Crear estructura tenant completa por el provisioner consolidado.
4. Crear únicamente estructuras requeridas por módulos habilitados y sus dependencias.
5. Aplicar seeds y settings tenant.
6. Crear Central warehouse obligatoria.
7. Crear permisos/roles iniciales aprobados.
8. Crear sucursales, cajas y puntos solo si fueron solicitados.
9. Verificar integridad.
10. Marcar `provisioned_at`.
11. Activar por pago conforme al flujo de suscripción.

### Tenant antiguo

Fuera de la implementación actual.

Los schemas existentes no se modifican ni se reconstruyen al crear un nuevo negocio.

Una etapa posterior deberá comparar tenants existentes, datos y diferencias antes de planificar cualquier actualización.

### Matriz completa real de migraciones

#### Tenant core

| Migración | Archivo | Ámbito | Módulo | Dependencias | Ejecución actual | Ledger | Estado |
|---|---|---|---|---|---|---|---|
| 00001 | `00001-add-pos-order-inventory-processed-at.sql` | Tenant | core/POS | POS orders | Por `migrateTenant()` core; no se ejecuta automáticamente al aprobar/provisionar | `schema_migrations` | Revisada |
| 00002 | `00002-create-receivable-payments.sql` | Tenant | core | accounts_receivable, receivable_payments | Por `migrateTenant()` core | `schema_migrations` | Revisada |
| 00003 | `00003-configurable-bxgy-discounts.sql` | Tenant | core/POS | POS discounts/orders | Por `migrateTenant()` core | `schema_migrations` | Revisada |
| 00004 | `00004-create-warehouses.sql` | Tenant | core/inventario | branches, products | Ejecutada explícitamente en aprovisionamiento y por `migrateTenant()` | `schema_migrations` | Revisada |
| 00005 | `00005-warehouse-inventory-operations.sql` | Tenant | core/inventario | 00004 y tablas de stock/compra | Ejecutada explícitamente después de 00004 y por `migrateTenant()` | `schema_migrations` | Revisada |
| 00006 | `00006-water-distribution-daily-routes.sql` | Tenant | core/agua | rutas base, items, contenedores, bodega, productos, clientes | Se descubre y puede ejecutarse al procesar `tenant/core`; el SQL puede no-op si faltan prerequisitos; provisioner directo no lo ejecuta | `schema_migrations` | Revisada |
| 00007 | `00007-water-route-loaned-containers.sql` | Tenant | core/agua | 00006 y tablas water | Se descubre al procesar `tenant/core`; no depende de un filtro de módulo Agua dentro del ejecutor | `schema_migrations` | Revisada |
| 00008 | `00008-water-refill-container-totals.sql` | Tenant | core/agua | 00006/00007 | Se descubre al procesar `tenant/core`; sus condiciones internas pueden omitir cambios | `schema_migrations` | Revisada |
| 00009 | `00009-water-route-liquid-returns.sql` | Tenant | core/agua | 00006/00007/00008 | Se descubre al procesar `tenant/core`; sus condiciones internas pueden omitir cambios | `schema_migrations` | Revisada |
| 00010 | `00010-cash-register-sessions.sql` | Tenant | core/caja | branches, emission_points, usuarios | Se descubre al procesar `tenant/core`; no está en el aprovisionamiento directo | `schema_migrations` | Revisada |
| 00011 | `00011-water-distributor-bonuses.sql` | Tenant | core/agua | 00006–00010 y customers/products/warehouses | Se descubre al procesar `tenant/core`; puede no-op o fallar si faltan dependencias internas | `schema_migrations` | Revisada |
| 00012 | `00012-audit-log-branch.sql` | Tenant | core/auditoría | audit_logs, branches | Por `migrateTenant()` core | `schema_migrations` | Revisada |

#### Tenant EINvoicing

| Migración | Archivo | Ámbito | Módulo | Dependencias | Ejecución actual | Ledger | Estado |
|---|---|---|---|---|---|---|---|
| 00001 | `00001-add-p12-base64.sql` | Tenant | EINvoicing | einvoice_config | Solo si `einvoicing` está activo en `migrateTenant()`; no se ejecuta en provisionTenantTables directo | `schema_migrations` | Revisada |

#### Control-plane

| Archivo | Ámbito | Objetivo principal | Ejecución actual | Ledger |
|---|---|---|---|---|
| `0001-roles.sql` | control-plane | Roles globales | `migrateControlPlane()` al arranque | Sin ledger equivalente |
| `0002-admin-users.sql` | control-plane | Usuarios admin | Arranque/control-plane | Sin ledger equivalente |
| `0003-fiscal-config.sql` | control-plane | Config fiscal global | Arranque/control-plane | Sin ledger equivalente |
| `0004-platform-settings.sql` | control-plane | Ajustes plataforma | Arranque/control-plane | Sin ledger equivalente |
| `0005-whatsapp-templates.sql` | control-plane | Plantillas WhatsApp | Arranque/control-plane | Sin ledger equivalente |
| `0006-business-types.sql` | control-plane | Tipos de negocio | Arranque/control-plane | Sin ledger equivalente |
| `0007-businesses.sql` | control-plane | Negocios | Arranque/control-plane | Sin ledger equivalente |
| `0008-users.sql` | control-plane | Usuarios públicos | Arranque/control-plane | Sin ledger equivalente |
| `0009-business_users.sql` | control-plane | Membresías | Arranque/control-plane | Sin ledger equivalente |
| `00010-bussiness_owners.sql` | control-plane | Dueños | Arranque/control-plane | Sin ledger equivalente |
| `00011-modules.sql` | control-plane | Catálogo módulos | Arranque/control-plane | Sin ledger equivalente |
| `00012-features.sql` | control-plane | Catálogo funcionalidades | Arranque/control-plane | Sin ledger equivalente |
| `00013-business_registration-requests.sql` | control-plane | Solicitudes | Arranque/control-plane | Sin ledger equivalente |
| `00014-business_registration_request_modules.sql` | control-plane | Módulos solicitados | Arranque/control-plane | Sin ledger equivalente |
| `00015-business-modules.sql` | control-plane | Activación módulos | Arranque/control-plane | Sin ledger equivalente |
| `00016-business_registration_request_features.sql` | control-plane | Features solicitadas | Arranque/control-plane | Sin ledger equivalente |
| `00017-business-features.sql` | control-plane | Activación features | Arranque/control-plane | Sin ledger equivalente |
| `00018-subscriptions.sql` | control-plane | Suscripciones | Arranque/control-plane | Sin ledger equivalente |
| `00019-subscription_line_items.sql` | control-plane | Líneas suscripción | Arranque/control-plane | Sin ledger equivalente |
| `00020-billing_history.sql` | control-plane | Historial facturación | Arranque/control-plane | Sin ledger equivalente |
| `00021-platform-einvoicing.sql` | control-plane | Facturación plataforma | Arranque/control-plane | Sin ledger equivalente |
| `00022-business-provisioned-at.sql` | control-plane | Backfill marker provisioned | Arranque/control-plane | Sin ledger equivalente |
| `00023-payphone-payments.sql` | control-plane | Pagos PayPhone | Arranque/control-plane | Sin ledger equivalente |
| `00024-payphone-payment-links.sql` | control-plane | Links PayPhone | Arranque/control-plane | Sin ledger equivalente |
| `00025-module-versions.sql` | control-plane | Versiones módulos | Arranque/control-plane | Sin ledger equivalente |
| `00026-admin-generated-reports.sql` | control-plane | Reportes admin | Arranque/control-plane | Sin ledger equivalente |
| `00027-emission-point-sri-environment.sql` | control-plane | Ambiente SRI puntos emisión | Arranque/control-plane | Sin ledger equivalente |
| `00028-pos-orders-multibranch.sql` | Multi-tenant orquestada desde control-plane | Branches POS | Arranque/control-plane iterando schemas | Sin ledger por tenant |
| `00029-user-branch-assignments.sql` | Multi-tenant orquestada desde control-plane | Asignación sucursal | Arranque/control-plane iterando schemas | Sin ledger por tenant |
| `00030-water-distribution.sql` | Multi-tenant orquestada desde control-plane | Tablas water básicas | Arranque/control-plane iterando schemas | Sin ledger por tenant |
| `00031-core-water-dashboard.sql` | Control-plane | Feature dashboard water | Arranque/control-plane sobre tablas públicas | Sin ledger equivalente |
| `00032-owner-account-subscription-history.sql` | control-plane | Historial cuenta owner | Arranque/control-plane | Sin ledger equivalente |
| `00033-water-distributor-bonuses-feature.sql` | control-plane/feature | Feature bonificaciones | Arranque/control-plane y feature activa | Sin ledger equivalente |

#### Seeds y SQL manual

| Archivo | Uso | Ejecución actual |
|---|---|---|
| `seeds/seed-features.sql` | Features globales | Semilla controlada; no se confirma ejecución automática en cada aprovisionamiento |
| `seeds/seed-fiscal-config.sql` | Config fiscal global | Semilla controlada |
| `seeds/seed-modules.sql` | Catálogo módulos | Semilla controlada |
| `seeds/seed-roles.sql` | Roles globales | Semilla controlada |
| `manual/00031-water-distributor-flow.sql` | Fundaciones water anteriores/manuales | No forma parte de `migrateTenant()` ni del provisioner directo |

### Ejecución real de agua 00006–00011

- `migrateTenant()` siempre migra `core` primero y después los módulos activos.
- Las migraciones 00006–00011 existen bajo `tenant/core`, no bajo un módulo agua separado.
- Solo se ejecutan si `migrateTenant()` recibe el schema y selecciona `core`; como parte de core, las 00006–00011 pueden recorrerse con la migración existente.
- El aprovisionamiento administrativo directo ejecuta únicamente `00004` y `00005`, no 00006–00011.
- Por tanto, la existencia de 00006–00011 no garantiza que el tenant quede preparado para agua.
- El cierre AGUA-01 requiere estructura efectiva comprobada para rutas, entregas, contenedores, ventas, caja y bonificaciones; no basta con haber descubierto o registrado archivos.

### Tabla específica 00006–00011

| Migración | Módulo | Directorio | ¿Se ejecuta al migrar core? | ¿Depende del módulo activo? | ¿Aprovisionamiento directo? | Ledger | Evidencia |
|---|---|---|---|---|---|---|---|
| 00006 | core/agua | `tenant/core` | Sí, porque `migrateTenant()` siempre procesa `core` | No hay filtro dentro de `migrateTenantModule`; las bases internas pueden no-op | No | `core_00006-water-distribution-daily-routes` | `migrateTenantModule()` descubre todos los `.sql`; archivo con guards |
| 00007 | core/agua | `tenant/core` | Sí al ejecutar core | No por nombre de módulo; el SQL verifica estructuras | No | `core_00007-water-route-loaned-containers` | Mismo ejecutor core |
| 00008 | core/agua | `tenant/core` | Sí al ejecutar core | No por nombre de módulo; recalcula si existen rutas | No | `core_00008-water-refill-container-totals` | Mismo ejecutor core |
| 00009 | core/agua | `tenant/core` | Sí al ejecutar core | No por nombre de módulo; valida tablas previas | No | `core_00009-water-route-liquid-returns` | Mismo ejecutor core |
| 00010 | core/caja | `tenant/core` | Sí al ejecutar core | No | No | `core_00010-cash-register-sessions` | Mismo ejecutor core |
| 00011 | core/agua | `tenant/core` | Sí al ejecutar core | No por nombre de módulo; puede no-op si faltan tablas | No | `core_00011-water-distributor-bonuses` | Mismo ejecutor core |

Resultado verificable: `migrateTenant()` no selecciona 00006–00011 por feature activa. Al migrar el módulo `core`, el ejecutor descubre y ordena todos los archivos de `tenant/core`, por lo que son candidatos a ejecución en todos los tenants que pasan por bulk/target tenant migration. Las condiciones internas pueden hacer que parte del archivo no cree estructuras.

### Tratamiento exacto de 00004 y 00005

#### 00004-create-warehouses.sql

Modificaciones que deben incorporarse al provisioner consolidado:

- Definición final de `warehouses` con tipos CENTRAL/SUCURSAL/ADICIONAL.
- Clave única de central warehouse.
- Índice único de código.
- Relaciones branch/warehouse.
- Central warehouse inicial.
- `product_stock` por warehouse/branch.
- Relaciones warehouse en `inventory_movements`, `inventory_physical`, `purchase_receipts` y stock relacionados.
- Tipos numéricos revisados.
- Funciones y triggers de guardia de warehouse.
- Foreign-key guards en stock, FIFO y recibos según 00005.

#### 00005-warehouse-inventory-operations.sql

Modificaciones que deben incorporarse al provisioner consolidado:

- `purchase_receipt_requests`.
- `stock_transfers` y `stock_transfer_items`.
- `raw_material_stock`.
- `production_batches` y `production_batch_items`.
- Campos warehouse/transfer/source en FIFO.
- Relación warehouse en movements, receptions, physical inventory y transfer.
- Índices únicos de stock por warehouse/producto.
- Índices FIFO/transfer/raw material.
- Triggers de warehouse reference y transfer.

El provisioner consolidado debe incluir el estado final de ambas migraciones y no asumir que 00004/00005 serán ejecutadas posteriormente.

#### Matriz ampliada 00028–00031

| Archivo | Esquema afectado | Tipo real | Ejecutor | Frecuencia | Ledger | Idempotencia | Fallo |
|---|---|---|---|---|---|---|---|
| `00028-pos-orders-multibranch.sql` | Todos los tenant schemas con `pos_orders` | Backfill multi-tenant de POS | `migrateControlPlane()` al arranque | En cada ejecución control-plane | Sin ledger por tenant | `ADD COLUMN IF NOT EXISTS`, backfill donde branch/emission son null, índices IF NOT EXISTS | Una excepción puede abortar el lote; no continúa otro tenant/archivo sin reejecución |
| `00029-user-branch-assignments.sql` | Todos los tenant schemas con `users` y `branches` | Asignación tenant | `migrateControlPlane()` al arranque | En cada ejecución control-plane | Sin ledger por tenant | CREATE TABLE/INDEX IF NOT EXISTS; composite PK; no altera datos existentes | Fallo puede abortar el control-plane completo |
| `00030-water-distribution.sql` | Todos los tenant schemas que tengan POS/orders/branches/emission/products/customers | Migraciones tenant de agua | `migrateControlPlane()` al arranque | En cada ejecución control-plane | Sin ledger por tenant | CREATE TABLE/INDEX/INSERT ON CONFLICT; no duplica settings row | Fallo puede abortar el lote; no hay resumen por tenant |
| `00031-core-water-dashboard.sql` | `public.features`, `public.business_features`, `public.business_registration_request_features` | Migración de control-plane | `migrateControlPlane()` al arranque | En cada ejecución control-plane | Sin ledger equivalente | Upsert/merge/delete condicionados | Fallo aborta control-plane completo |

Detalle tenant de `00028`:

- Añade `branch_id INTEGER` y `emission_point_id INTEGER` a `pos_orders`.
- Backfill solo si ambas tablas tenant existen y ambos campos del pedido siguen null.
- Crea `<schema>_pos_orders_branch_idx` y `<schema>_pos_orders_emission_point_idx`.
- No define FK en esta migración.
- La estructura final debe quedar incluida directamente en la definición tenant consolidada.

Detalle tenant de `00029`:

- Crea `user_branch_assignments(user_id, branch_id, created_at)`.
- FK a tenant `users(id)` y `branches(id)` con `ON DELETE CASCADE`.
- Composite primary key `(user_id, branch_id)`.
- Crea índice `(branch_id)`.
- La estructura final debe quedar en el provisioner tenant.

Detalle tenant de `00030`:

- Crea `water_containers`, `water_distribution_settings`, `water_customer_balances`, `water_pos_sales` y `water_container_movements`.
- Define relaciones/FKs a productos, clientes, contenedores, órdenes, sucursales y puntos de emisión.
- Crea settings row `(id=1)` con `ON CONFLICT DO NOTHING`.
- Crea índices de balances, ventas y movimientos.
- Este bloque completo de tabla/columna/FK/índice/seed debe consolidarse para el módulo Agua.

`00031` permanece fuera del provisioner tenant: modifica solo estructuras `public` y asignaciones de features.

### Actividades

1. Inventariar todas las tablas con script SQL read-only.
2. Comparar provisioner, migraciones, rutas y controladores.
3. Clasificar cada estructura.
4. Consolidar la estructura final por módulo directamente en el provisioner tenant.
5. Mantener las migraciones públicas e históricas fuera del provisioner tenant.
6. Eliminar creación de tablas bajo demanda.
7. Implementar fases y estado persistido sin asumir un rollback global.
8. Verificar todas las estructuras tenant base.
9. Verificar todas las estructuras condicionales de los módulos activos.
10. Crear seeds solo después de estructuras.
11. Crear ramas/sucursales/puntos según aprobación.
12. Marcar `provisioned_at` solo después de verificación.
13. Retornar diagnóstico detallado.

### Riesgos

- Provisioner puede haber creado parte del esquema antes de fallar otro paso.
- `provisioned_at` puede marcarse aunque falten verificaciones.
- Migraciones tenant no forman parte del mecanismo futuro y no deben compararse como ejecución.
- Migraciones históricas pueden dejar gaps que deben resolverse solo en la fuente consolidada.
- Rutas bajo demanda pueden crear estructuras incompletas.
- Una excepción puede dejar módulos parcialmente habilitados.

### Pruebas

- Aprovisionamiento nuevo mínimo.
- Aprovisionamiento con todos los módulos.
- Reaprovisionamiento idempotente.
- Fallo intermedio simulado sin escrituras permanentes.
- Comparación de una estructura tenant nueva contra catálogo esperado.
- Índices, FK, restricciones y funciones.
- Central warehouse única.
- No crear sucursales no solicitadas.

### Criterios de aceptación

- Ninguna tabla requerida falta.
- Ninguna estructura requerida se crea bajo demanda.
- La estructura final existe completa dentro del provisioner consolidado.
- `provisioned_at` significa estructura completa.
- Reejecución no modifica datos ni duplica estructura.
- Los tenants existentes quedan fuera del alcance actual de actualización.

### Condiciones de cierre

Debe existir reporte de verificación y evidencia de ejecución en entorno de desarrollo autorizado.

## ES-01 — Seguridad y aislamiento multinegocio

### Objetivo

Aislar autenticación, tenants, eventos y endpoints por negocio.

### Hallazgos

IDON-P1-01, P1-02, P2-05.

### Frontend

- [src/context/SessionContext.js](C:/Users/JEFFERSON/idon-plataform/src/context/SessionContext.js).
- [src/config/api.js](C:/Users/JEFFERSON/idon-plataform/src/config/api.js).

### Backend

- `src/socket.js`.
- `src/middleware/auth.js`.
- `src/utils/tenantHelper.js`.
- `src/routes/fiscalRoutes.js`.
- `src/routes/businessOwners.js`.

### Actividades

- Derivar negocio del JWT/membresía.
- Ignorar businessId manipulable del handshake.
- Validar memberships y estado activo.
- Restringir configuración fiscal a administración.
- Proteger/retirar endpoints públicos de propietarios.
- Separar owner portafolio de sesión operativa.

### Pruebas

- Dos negocios, eventos, queries y escrituras.
- Membresía revocada.
- Fiscal config usuario normal/admin.
- Owner consulta solo negocios propios.
- Usuario autenticado de negocio ajeno.
- Cambio de `x-business-id`, `x-owner-context` y `businessId` del handshake.
- Portafolio Owner con varios negocios y acceso aislado a la sesión operativa.
- Recurso por identificador perteneciente a otro negocio.
- Socket intenta seleccionar sala ajena.

### Cierre

Sin usuario ajeno puede leer, escribir o subscribirse.

## ES-02 — Permisos backend

### Objetivo

Aplicar permisos por módulo, página y acción.

### Hallazgos

P1-03, P2-14.

### Archivos

- `src/components/RouteGuard.jsx`.
- `src/routes/businessRoutes.jsx`.
- `src/routes/navigation.js`.
- `src/services/navigationService.js`.
- `src/routes/employeesRoutes.js`.
- `src/routes/roleRoutes.js`.
- `src/routes/crmRoutes.js`.

### Actividades

- Crear matriz de permisos y resolver función central.
- Exigir permiso en endpoints sensibles.
- Respetar solicitante/aprobador/executor.
- Eliminar bypass de `manager`.
- Validar permisos al cambiar rol.

### Criterios verificables

- Lectura sin permiso: 403.
- Creación sin permiso: 403.
- Edición sin permiso: 403.
- Eliminación sin permiso: 403.
- Aprobación sin permiso: 403.
- Ejecución sin permiso: 403.
- Rol modificado sin volver a iniciar sesión: el siguiente request usa permisos vigentes.
- Un endpoint puede ejecutarse directamente sin ocultar la ruta ni el botón.
- Permisos se evaluan por negocio, sucursal, bodega, caja y operación según corresponda.

### Cierre

Acción sin permiso devuelve 403 aun si el botón/route está disponible.

## ES-03 — Socket.IO autorizado

### Objetivo

Rooms aisladas por ámbitos.

### Hallazgos

P1-01, P2-02, P2-11.

### Actividades

- Validar token y membership.
- Rooms `business`, `branch`, `warehouse`, `cash`.
- Revalidar al cambiar contexto.
- Registrar/desregistrar rooms.
- Payload mínimo.
- Limpieza al desconectar.
- Dedupe por operación.

### Cierre

Usuario recibe solo eventos autorizados.

### Criterios verificables

- Un usuario no puede seleccionar libremente una room ajena.
- Cada suscripción revalida negocio y ámbito.
- Cambio de sucursal/caja/bodega elimina rooms anteriores y crea las nuevas autorizadas.
- Revocación desconecta o invalida la suscripción existente.
- Reconexión revalida toda autorización antes de aceptar eventos.
- Evento duplicado no altera contadores ni stock.
- Payload no incluye identificadores o datos ajenos.
- Un evento cross-tenant, cross-branch, cross-cash o cross-warehouse no llega al cliente.

## ES-04 — Revocación y refresh

### Objetivo

Invalidar contexto de negocio/sucursal/caja inmediatamente.

### Hallazgos

P2-03, P2-09.

### Actividades

- Revalidar membresía, sucursal y caja en refresh.
- Mantener refresh revocable.
- Invalidar sesiones y socket.
- No emitirse nuevo access token con contexto revocado.

### Cierre

Token existente no conserva asignación revocada.

### Criterios verificables

- Cambio de sucursal asignada.
- Eliminación de asignación mientras existe access token.
- Caja deshabilitada con sesión abierta.
- Membership revocada.
- Refresh con sucursal/caja inválida devuelve contexto degradado o deniega acceso.
- Access token vigente debe revalidarse en operaciones críticas.
- Socket conectado debe perder rooms y acceso al contexto revocado.
- Revocación inmediata no depende de esperar expiración natural.

## POS-01 — Unificación ventas/POS

### Objetivo

Crear un contrato único de venta.

### Hallazgos

P1-04, P1-05, P1-06, P1-07, P1-08.

### Archivos

- `src/pages/business/PosCheckoutPage.jsx`.
- `src/pages/business/PosRetailPage.jsx`.
- `src/pages/business/PosGeneralPage.jsx`.
- `src/routes/ordenes.js`.
- `src/routes/salesRouter.js`.
- `src/routes/posGeneral.js`.
- `src/routes/retail.js`.

### Actividades

- Definir caso de uso único.
- Validar caja, sucursal, colaborador, partidas y pagos.
- Crear orden/partidas/pagos en una transacción.
- Idempotencia por operación.
- Respuesta HTTP inequívoca.
- Actualizar caja, stock, cartera y factura según contrato.
- Contado: puede registrar el cobro local sin crear automáticamente una deuda. La adopción de CT-01A se limita al caso en que se desee un único servicio de cobro también para POS; no exige una cuenta por cobrar.
- Crédito: crea la deuda mediante CT-01A y luego registra abonos posteriores mediante el mismo servicio.
- Mixto: conserva métodos y montos desglosados; no puede representarse como un único cobro no descompuesto.
- Venta local y estado tributario quedan separados.

### Cierre

Venta parcial, completa, mixta y fallida son predecibles y reversibles.

### Divisiones de responsabilidad POS/CAJA

- `CAJA-01` garantiza que existe un punto de emisión válido, pertenece a la sucursal y que la sesión tiene el estado requerido.
- `POS-01` garantiza que una venta tiene sucursal, colaborador, partidas, importe, pagos y resultado financiero válidos.
- POS no autoriza la caja por sí mismo.
- POS no crea una venta financiera si falta una partida o el detalle de pago no coincide.
- Todas las rutas alternativas deben consumir el mismo caso de uso o delegar en él.

## CAJA-01 — Caja y punto de emisión

### Objetivo

Aplicar contexto multicaja uniforme.

### Hallazgos

P1-05, P1-08.

### Backend

- `src/routes/auth.js`.
- `src/routes/cashRegister.js`.
- `src/middleware/auth.js`.

### Actividades

- Implementar middleware compartido que valide punto de emisión, sucursal y sesión donde el dominio lo requiera.
- POS-01 consume el contexto validado y no debe repetir reglas de autorización de caja salvo validaciones de dominio propias.
- Validar punto por sucursal.
- Validar sesión abierta.
- Bloquear operaciones ajenas.
- Capturar el roster congelado de cajas participantes al iniciar la jornada/sucursal.
- Persistir un estado de consolidación: pendiente, ejecutándose, completada o fallida.
- Evitar cualquier descuento de inventario en el cierre individual.
- Ejecutar consolidación únicamente al completar la última caja habilitada del roster.
- Hacer la consolidación única, transaccional e idempotente.
- Bloquear cierres concurrentes con clave durable por jornada/sucursal.

### C1 — Consolidación de cajas

- El cierre individual registra la caja y sus cifras, pero no descuenta inventario.
- La consolidación de jornada/sucursal se ejecuta una sola vez cuando cierra la última caja participante habilitada.
- La consolidación debe persistir su estado y clave de idempotencia.
- Un reintento puede consultar el resultado previo y no repetir movimientos o descuentos.
- Si falla la consolidación, debe quedar `fallida` con diagnóstico y permitir reanudación controlada.
- Las cajas concurrentes pueden cerrar individualmente sin iniciar una consolidación doble.

### C1-R — Devoluciones

- Devolución anterior a consolidación:
  - debe permanecer trazable a caja y jornada;
  - su efecto físico y financiero debe resolverse según A2 y las reglas aprobadas;
  - no se permite inferir un ajuste no aprobado.
- Devolución posterior a consolidación:
  - no debe reabrir la jornada cerrada;
  - debe generar reconciliación posterior con trazabilidad a caja/jornada;
  - el inventario solo cambia según clasificación física, sin que la NC incremente stock automáticamente.
- El comportamiento exacto de efectivo y caja para devoluciones posteriores queda como decisión pendiente si C1-R no define una excepción adicional.

### C2 — Roster congelado

- Capturar las cajas habilitadas participantes al abrir la jornada.
- Impedir que modificaciones posteriores modifiquen el roster ya congelado.
- Validar que solo las cajas habilitadas del roster pueden completar el cierre.
- Una caja deshabilitada durante la jornada no puede ser reemplazada silenciosamente por otra.
- El tratamiento de una caja deshabilitada sin cierre debe quedar como decisión operativa pendiente y no inventada en este plan.
- Cambios administrativos posteriores crean una nueva configuración para jornadas futuras.

### Estado actual detectado

La implementación existente no contiene C1/C1-R/C2 completos:

- El cierre individual procesa inventario cuando `process_inventory=true`.
- No existe tabla de consolidación ni estado persistente pendiente/running/completed/failed.
- No existe roster congelado.
- Los cierres se identifican por fecha y usuario.
- Las sesiones solo tienen `open/closed`.
- Las devoluciones y NC no están conectadas a una tabla de consolidación de caja.

### Pruebas C1/C1-R/C2

- Una caja: cierre individual sin inventario y consolidación final única.
- Varias cajas: solo la última caja habilitada ejecuta consolidación.
- Dos cajas cierran concurrentemente: una consolidación.
- Reintento de consolidación: resultado previo, sin duplicado.
- Fallo durante consolidación: estado fallido, reanudación sin duplicado.
- Devolución antes de consolidación: trazada a caja/jornada.
- Devolución después de consolidación: reconciliación sin reabrir jornada.
- Cambiar una caja administrativamente durante jornada abierta: el roster histórico no cambia.
- Caja deshabilitada: comportamiento pendiente según autorización operativa.

### Criterio de cierre

La etapa finaliza cuando existe evidencia de una caja individual, cierre final único, roster congelado, estado persistido y reintento seguro.

## INV-01 — Inventario y bodegas

### Objetivo

Centralizar stock y bodega.

### Hallazgos

P2-11, P2-16, P3-04.

### Archivos

- `src/services/inventoryStockService.js`.
- `src/routes/inventoryRoutes.js`.
- `src/routes/stockTransfers.js`.
- `src/controllers/warehousesController.js`.

### Actividades

- Mantener D1.
- Mantener agregado compatible.
- Validar branch/warehouse en todas las escrituras.
- Reconciliar diferencia entre stock agregado y ubicación.
- Centralizar transferencias, ajustes, recepción, venta y devolución mediante el servicio aprobado.
- No asumir una cardinalidad única de bodegas SUCURSAL; validar pertenencia y selección aprobada por sucursal.
- Validar que cada escritura pertenece a sucursal/bodega autorizada.
- No aplicar fallback automático a CENTRAL.
- Reconciliar `product_stock.quantity` contra `products.stock` antes de cerrar una migración.
- Registrar movimientos por ubicación y origen.

### Criterios verificables

- Dos sucursales tienen cantidades distintas y no pueden leer/escribir stock ajeno.
- Venta concurrente no deja stock negativo.
- Recepción solo registra stock en CENTRAL.
- Transferencia origen/destino actualiza ambas ubicaciones y no duplica movimiento.
- Ajuste físico reconciliado contra `products.stock`.
- Devolución solo devuelve stock apto.
- Concurrencia usa locks y una única actualización efectiva.
- Puede existir más de una bodega SUCURSAL por sucursal mientras no se autorice una regla única.
- Toda operación debe validar pertenencia de bodega a sucursal y no asumir CENTRAL.

### Dictamen de cardinalidad

No existe evidencia de una decisión aprobada que establezca exactamente una bodega SUCURSAL por sucursal.

Existe una restricción operational en rutas de caja/venta que requiere exactamente una bodega SUCURSAL activa para procesar una venta, pero esa validación no crea ni prueba una restricción única en el modelo de datos y puede fallar si existen cero o varias.

Por tanto:

- No imponer cardinalidad única en INV-01.
- Mantener la exigencia de validación de pertenencia branch/warehouse.
- Mantener la prohibición de fallback automático a CENTRAL.
- Dejar como decisión funcional pendiente si una sucursal debe tener una sola, varias o una seleccionada.

## COMP-01 — Compras y proveedores

### Objetivo

Eliminar transacciones pool-global.

### Hallazgo

P2-04.

### Archivo

- `src/routes/purchaseOrders.js`.

### Actividades

- Reservar cliente.
- BEGIN/COMMIT/ROLLBACK en el mismo cliente.
- Lock de orden.
- Validación de proveedor/items.
- Idempotencia.

## REC-01 — Recepciones

### Objetivo

Conservar recepción robusta y conectar dependencias.

### Hallazgo

P2-12.

### Actividades

- Mantener recepción central.
- Mantener D1/D4.
- Mantener key de idempotencia.
- Emitir entidades relacionadas.
- Reconciliar compras, stock, movimientos y reportes.

### Criterios

- Todas las recepciones apuntan a una bodega CENTRAL activa.
- Recepción duplicada devuelve el resultado previo o rechaza una clave reutilizada con payload distinto.
- Ítem recibido no supera cantidad pendiente.
- Stock/movimiento/recibido se confirman en una transacción.
- Compra, proveedores, movimientos y reportes reciben invalidación posterior.

## FAC-01 — Facturación, NC y cartera

### Objetivo

Cumplir T1/T2/T3/F1/F2/F3.

### Hallazgo

P1-09.

### Archivos

- `src/routes/einvoicing.js`.
- `src/services/einvoicingService.js`.
- `src/controllers/accountingReceivable.js`.

### Actividades

- Crear snapshot fiscal inmutable.
- Transacción NC deudor/saldo.
- Inmovilidad de pagos originales.
- Reembolso independiente.
- Locks e idempotencia financiera.
- Separación tributaria/comercial/física.

### Trazabilidad obligatoria

- Factura de sustento y snapshot fiscal.
- Nota de crédito tributaria y comercial.
- Aplicación de NC contra deuda.
- Excedente a saldo a favor.
- Pagos originales sin modificación.
- Reembolso independiente con aprobador/ejecutor.
- Devolución física clasificada sin incrementar stock automáticamente.
- Concurrencia e idempotencia por operación.
- Conciliación de cartera y saldos.

### Dependencia explícita

FAC-01 consume `CT-01A — Servicio común de cartera y cobros`. No consume `CT-01B` para demostrar deuda/cobro. CT-01B integrará posteriormente las rutas legacy y módulos secundarios sin convertirse en prerrequisito de FAC-01.

## AGUA-01 — Distribución de agua

### Objetivo

Completar el flujo y el aislamiento.

### Hallazgos

P2-16, P2-17, P3-04.

### Archivos

- `src/routes/waterDistribution.js`.
- `src/controllers/waterDistributionController.js`.
- Migraciones `tenant/core/00006–00011`.

### Actividades

- Stock por sucursal/bodega.
- Validar warehouse destino.
- Verificar las estructuras de Agua en cada negocio nuevo cuando el módulo esté contratado.
- Crear las estructuras condicionales de Agua y sus dependencias desde el provisioner consolidado.
- Permiso backend de agua.
- Eventos cross-user.
- Consumir CT-01A para cobros y saldo, sin implementar una lógica financiera propia divergente.

Los tenants antiguos quedan fuera de AGUA-01 y de esta implementación. Su actualización será un proyecto posterior e independiente.

## CT-01A — Servicio común de cartera y cobros

### Objetivo

Crear una capacidad fundacional reutilizable por POS, FAC-01, AGUA-01 y CT-01B.

### Contrato obligatorio

- Consulta de deuda y saldo pendiente.
- Registro transaccional de cobros.
- Aplicación de pagos parciales y completos.
- Validación de sobrepago.
- Contexto de negocio y sucursal.
- Caja cuando el dominio lo requiera.
- Idempotencia persistida.
- Trazabilidad de usuario, medio, referencia y movimiento.
- Permisos por acción y ámbito.
- Reconciliación de saldo, cartera y pago.

### Responsabilidades excluidas

- Emitir factura o nota de crédito.
- Modificar pagos originales.
- Clasificar devolución física.
- Aprobar reembolsos.
- Ejecutar inventario.

### Criterios

- Ningún cobrador supera el saldo pendiente.
- Cobro parcial deja el saldo correcto.
- Cobro final concilia todos los registros asociados.
- Dos reintentos con la misma clave devuelven el mismo resultado.
- Payload diferente bajo la misma clave se rechaza.
- La deuda/cobro están acotados a negocio y sucursal.
- La caja se valida cuando aplica al dominio.

## CT-01B — Integración legacy, gastos, CRM y empleados

### Objetivo

Migrar consumidores legacy al servicio común CT-01A y consolidar módulos secundarios.

### Hallazgos

P2-10, P2-13, P2-14.

### Actividades

- Reemplazar cobros legacy por CT-01A.
- Consolidar rutas y categorías de gastos.
- Integrar CRM con ventas y cobros autorizados.
- Aplicar permisos de empleados, roles y nómina.
- Separar nómina y asistencias.
- Integrar reportes con el estado reconciliado.

### Dependencias

- CT-01A debe existir antes de iniciar CT-01B.
- FAC-01 consume CT-01A directamente y no depende de CT-01B.
- AGUA-01 consume CT-01A directamente y no depende de CT-01B.
- CT-01B no puede ser prerrequisito de sí mismo ni de FAC-01.

## RT-01 — Actualización automática

### Objetivo

Eliminar dependencia de botones manuales.

### Hallazgos

P1-01/P2-01/P2-02/P2-06/P2-07/P2-08/P2-11/P2-12.

### Actividades

- Crear catálogo de entidades.
- Centralizar invalidación React.
- Refetch propio confirmado.
- Eventos remotos por entidad.
- Reconexión reconciliada.
- Dedupe e idempotencia.
- Páginas sin botón manual una vez reemplazadas.

### Catálogo mínimo

El catálogo debe relacionar por entidad:

- Operación creadora.
- Acción.
- Entidad afectada.
- Entidades dependientes.
- Negocio/sucursal/caja/bodega.
- Permiso mínimo.
- Key de dedupe.
- Versión/evento.
- Suscriptores frontend.
- Función de invalidación/refetch.

Ejemplos obligatorios: recepción → recepción/orden/inventario/movimientos/proveedor/reportes; venta → ventas/partidas/pagos/caja/cartera/facturación/reportes; cobro → deuda/pagos/caja/reportes; cierre → caja/jornada/consolidación/reportes.

### Criterios

- Operación propia se actualiza solo después de respuesta 2xx confirmada.
- Usuario remoto recibe invalidación o estado autorizado.
- Evento duplicado no altera UI ni contadores.
- Eventos perdidos se reconcilian mediante refetch fuente backend.
- Reconexión descarga estado actual autorizado.
- Eventos no sustituyen la consulta persistida ni permisos.

### Criterio

Crear/editar/eliminar/recibir/cobrar/cerrar actualiza afectadas sin recargar.

## LIM-01 — Limpieza heredada

### Objetivo

Eliminación segura posterior.

### Actividades

- Matriz archivo activo/copia/sin referencia.
- Confirmar imports y bundles.
- Retirar copias solo después de pruebas.
- No confundir odontología con archivos activos.

### Clasificación cuantificada de controles manuales

La evidencia estática permite distinguir tres niveles:

| Nivel | Cantidad verificable | Interpretación |
|---|---:|---|
| Archivos con coincidencia textual exacta `title="Actualizar datos"` | 67 | Incluye odontología y variantes `copy` |
| Exactos fuera de odontología y sin nombre `copy` | 55 | Es un conteo de archivos fuente, no de controles activos demostrados |
| Exactos importados/renderizados desde rutas activas o `App.js` | 54 | Consumen una ruta real o se renderizan desde el entry actual |
| Variante Owner con texto largo e importada | 1 | Control activo distinto a 54 controles exactos |
| Controles activos confirmados conservadores | 55 | 54 exactos + OwnerAccount |
| Variantes `copy` sin imports detectados | 8 | Heredadas hasta confirmar bundle/import dinámico |
| Controles en odontología excluidos | 4 | No cuentan en esta clasificación correctiva |
| `InventorySuppliersPage.jsx` | 1 archivo no consumidor detectado | No es control activo confirmado |

Además, `InventorySuppliersPage.jsx` no aparece como consumidor de `businessRoutes.jsx`. La ruta activa importa `SuppliersManagePage.jsx`, cuyo export se llama también `InventorySuppliersPage`.

Los controles deben clasificarse individualmente por componente renderizado y operación ejecutada. Los casos anteriores no permiten afirmar que cada uno de los 55 controles ejecutará un reemplazo realtime idéntico.

## 9. Matriz de pruebas

### 9.1 Unitarias

- Validación de permisos.
- Contexto de tenant/branch/cash/warehouse.
- Cálculo de stock.
- Idempotencia.
- Estado de cobro.
- Importe NC.
- Reembolsos.
- Provisioner helpers.

### 9.2 Integración

- Login, negocio, sucursal y caja.
- Socket multinegocio.
- Venta completa/partial/mixta.
- Compra/recepción.
- Stock por ubicación.
- Cobro cartera.
- NC.
- Cierre caja.
- Agua.
- Provisioning.

### 9.3 Seguridad

- Cross-tenant.
- Cross-branch.
- Cross-cash.
- Cross-warehouse.
- Permisos por acción.
- Revocación de membresía.
- Refresh con branch/caja revocados.
- Socket con negocio/sucursal/bodega ajenos.

### 9.4 Concurrencia

- Doble envío POS.
- Recepción duplicada.
- Cierre de varias cajas.
- NC simultánea.
- Reembolso simultáneo.
- Stock transferido concurrentemente.
- Aprovisionamiento concurrente.

### 9.5 Realtime

- Cambio desde otra sesión.
- Reconexión.
- Evento duplicado.
- Cambio de negocio.
- Cambio de sucursal.
- Invalidación de reportes.

### 9.6 Aprovisionamiento

- Negocio nuevo mínimo.
- Negocio nuevo con todos módulos.
- Reejecución idempotente.
- Comparación contra catálogo consolidado.
- Índices, funciones, triggers, FK.
- Central warehouse.

### 9.7 Cierre de caja

- Una caja en una jornada.
- Varias cajas habilitadas.
- Última caja cerrada.
- Dos cierres individuales concurrentes.
- Reintento de consolidación.
- Fallo al consolidar inventario.
- Reanudación después de fallo.
- Devolución antes de consolidación.
- Devolución después de consolidación.
- Cambio administrativo de caja durante jornada abierta.

### 9.8 Facturación y NC

- NC parcial.
- NC que excede deuda.
- Aplicación doble.
- Snapshot fiscal modificado.
- Reembolso parcial.
- Reembolso fallido y reintento.
- Factura autorizada y factura rechazada.
- Devolución física sin NC.
- NC sin devolución física.

### 9.9 Recuperación y reconciliación

- Socket desconectado durante una operación.
- Reconexión con eventos perdidos.
- Evento duplicado.
- Consulta posterior por backend.
- Fallo intermedio de provisioner.
- Reanudación de tenant parcial.
- Compensación o replay controlado.

### 9.10 Flujos E2E completos

#### Login y operación comercial

`Login → negocio → sucursal → caja → venta → pago → inventario → factura → reporte`.

Validaciones:

- Contexto correcto en cada etapa.
- Permisos backend.
- Punto de emisión y sesión válidos.
- Persistencia financiera sin respuesta ambigua.
- Stock por ubicación consistente.
- Factura autorizada o pendiente sin falso éxito.
- Reporte reconciliado.

#### Compra y recepción

`Orden de compra → aprobación → recepción CENTRAL → movimientos → stock → proveedor → reportes`.

Validaciones:

- Cliente/transacción dedicado.
- Idempotencia de recepción.
- Cantidad pendiente y recibida.
- Destino CENTRAL.
- Stock y movimientos coherentes.

#### Venta a crédito y cartera

`Venta crédito → factura → deuda → pago parcial → saldo pendiente → pago final → conciliación`.

Validaciones:

- Pagos originales inmutables.
- Sobrepago rechazado.
- Caja y sucursal correctas.
- Idempotencia de cobro.
- Deuda final conciliada.

#### NC y reembolso

`Factura → snapshot → NC → deuda → saldo a favor → solicitud reembolso → aprobación → ejecución → conciliación`.

Validaciones:

- T1/T2/T3/F1/F2/F3.
- NC no incrementa inventario.
- Reembolso independiente.
- Evidencia e idempotencia.
- La devolución física se clasifica por separado.

#### Cierre de cajas

`Jornada → roster congelado → cierres individuales → última caja → consolidación → reporte`.

Validaciones:

- Cierre individual no descuenta inventario.
- Última caja dispara una única consolidación.
- Cierres concurrentes no duplican.
- Fallo/reintento mantiene estado.
- Devolución antes/después no reabre jornada.

#### Aprovisionamiento

`Solicitud → aprobación → tenant → estructura consolidada → seeds/configuración → verificación → provisioned_at → activación por suscripción`.

Validaciones separadas:

- Negocio nuevo mínimo.
- Negocio nuevo con todos los módulos seleccionados.
- Reejecución.
- Fase intermedia fallida.
- Reporte de diferencias.

#### Aislamiento y realtime

Validar con dos usuarios y ámbitos:

- Dos negocios.
- Dos sucursales.
- Dos cajas.
- Dos bodegas.
- Revocación de permisos.
- Reconexión Socket.IO.
- Eventos perdidos.
- Reconciliación backend.

#### Servicios externos

SRI, PayPhone y otros servicios se prueban fuera de una única transacción PostgreSQL:

- Estados de envío/respuesta.
- Idempotencia.
- Reintentos.
- Errores.
- Operaciones pendientes.
- Conciliación posterior.
- Recuperación ante timeout.

Arquitectura objetivo:

- Persistir operación local antes de llamar al servicio externo cuando corresponda.
- Estado inicial `pending` o `processing`.
- Identificador externo y referencia de correlación persistidos.
- Timeout no confirma éxito.
- Reintento usa idempotencia.
- Respuesta autorizada/rechazada/fallida actualiza el estado local.
- PayPhone usa reconciliación posterior; no activar la suscripción solo por timeout.
- Factura tributaria no muestra autorización hasta recibirla; la venta comercial puede estar confirmada independientemente.

Todas las pruebas requieren autorización y entorno de desarrollo; no están ejecutadas.

## 10. Estrategia de migraciones y datos

### 10.1 Provisioner

- Mantener aprobación previa.
- Crear un snapshot de módulos solicitados.
- No asumir una transacción global única para provisioner, migraciones, seeds y operaciones externas.
- Reservar transacciones por aprobación, estructura tenant, seed y verificación.
- Persistir fases, intentos y errores para permitir reanudación.
- No marcar provisión hasta que la verificación pase.
- Cada fase debe ser idempotente y verificable por sí misma.

### 10.2 Migraciones tenant

- Tratar las migraciones como fuentes históricas.
- No usar `schema_migrations` como mecanismo futuro del provisioner consolidado.
- No ejecutar migraciones tenant desde el aprovisionamiento de negocios nuevos.
- No crear estructuras bajo demanda desde rutas/controladores.
- Mantener archivos históricos temporalmente hasta validar la consolidación.
- La retirada de ejecutor y archivos se planifica en una etapa posterior.

### 10.3 Control-plane

- Mantener las estructuras públicas fuera del provisioner tenant.
- No usar el provisioner tenant como instalador global.
- Las migraciones públicas permanecen históricas hasta una decisión posterior.
- Mantener seeds publicados fuera del alcance de ET tenant.

### 10.4 Tenants antiguos

- Fuera del alcance actual.
- No ejecutar migraciones ni backfills.
- No reconstruir producción.
- No modificar datos.
- Una etapa posterior deberá comparar tenants existentes y preparar diagnóstico, respaldo y recuperación.

### 10.5 Datos

- No borrar datos.
- No backfill para tenants existentes en esta etapa.
- Lock y snapshot en operaciones sensibles.
- Evidencia de ejecución.

### Matriz de recuperación de aprovisionamiento

| Fase | Límite transaccional | Evidencia persistida | Fallo | Recuperación |
|---|---|---|---|---|
| Aprobación | Transacción dedicada | Estado approved, business, modules, owner | Rollback de aprobación | Reintentar aprobación desde estado pendiente |
| Esquema base | DDL tenant por fase | Resultado intento, fase, error | Rollback/compensación según DDL | Reanudar fase sin duplicar |
| Estructura tenant consolidada | Transacción o fase DDL segura | Resultado de estructura, fase, error | Rollback/compensación según DDL | Reejecutar fase idempotente |
| Seeds/configuración | Transacción o upsert por seed | Resultado y versión de aprovisionamiento | Compensación/reconciliación | Reejecutar idempotente |
| Módulos | Selección de módulos activa | Snapshot módulos/features | Rollback o reconciliación | Activar solo módulos faltantes |
| Verificación | Lectura y reporte | Reporte de faltantes/diferencias | No marcar provisión | Corregir fases fallidas y verificar |
| Marcado final | Update control-plane | `provisioned_at`, estado y tiempo | Reconcilia con verificación | Marcar solo después de pass |
| Activación suscripción | Transacción PayPhone/pago | Billing, suscripción y negocio | Reconciliación externa | Conciliar fuente externa |

Fase fallida debe registrar intento y diagnóstico sin exigir que desaparezca toda escritura técnica. Las fases confirmadas se reusan o reconcilian. No se debe ejecutar una restauración genérica como única estrategia.

### Cobertura de pruebas existente

Evidencia estática de archivos de prueba existentes:

- `test/warehouse-migrations.integration.test.js` cubre repetición de 00004/00005, índices, triggers y provisión normal.
- `test/warehouse-workflows.e2e.test.js` cubre transferencias, recepciones, inventario, producción y POS con base aislada.
- `test/inventory-stock.integration.test.js` cubre stock, FIFO y rollback.
- `test/tenant-context.test.js` cubre contexto tenant y autorización.
- `test/tenant-migrations.test.js` cubre reemplazo de placeholders y migraciones.

Cobertura pendiente para actualizar el provisioner:

- Aprobar y aprovisionar un negocio nuevo sin ejecutar migraciones tenant posteriores.
- Todas las combinaciones de módulos.
- Dependencias de módulos.
- Creación y verificación de tablas dinámicas.
- Estados de aprovisionamiento concurrente.
- Reaprovisionamiento idempotente.
- Revisión de todas las estructuras/columnas/constraints.
- Cobertura de facturación, nómina, CRM, agua y caja por módulo seleccionado.

### Clasificación formal de pruebas

#### Pruebas propuestas

- No se han ejecutado.
- Incluyen aprovisionamiento de negocio nuevo, módulo mínimo/todos, fallo intermedio, reanudación, cross-tenant/branch/cash/warehouse, E2E comercial, POS, NC, caja y servicios externos.

#### Pruebas existentes identificadas estáticamente

- `test/warehouse-migrations.integration.test.js`
- `test/warehouse-workflows.e2e.test.js`
- `test/inventory-stock.integration.test.js`
- `test/tenant-context.test.js`
- `test/tenant-migrations.test.js`

Su presencia no certifica que hayan pasado en el entorno actual.

#### Pruebas realmente ejecutadas

- No se ejecutaron pruebas de base de datos, integración, E2E ni migración en esta revisión.
- No se ejecutó el provisioner, los flujos de aprobación ni las migraciones.
- Las búsquedas, lecturas y análisis descritos son estáticos.

#### Pruebas pendientes de autorización

- Toda base de datos de pruebas debe identificarse inequívocamente y configurarse como loopback/desarrollo aislado.
- Ninguna prueba debe consultar producción ni un tenant existente.
- Las pruebas de fallo intermedio deben verificar reanudación y ausencia de duplicados.
- No requieren eliminar todas las escrituras técnicas; sí requieren que las fases fallidas queden diagnosticadas y que las fases completadas sean reutilizables.

### N-03 — Auditoría `audit_logs.branch_id`

Estado en auditoría fuente:

- No aparece literalmente como identificador N-03.
- Existe la migración tenant `00012-audit-log-branch.sql`.
- Esta migración agrega `branch_id`, FK a branches y índice por branch/fecha si existe `audit_logs`.
- El plan no debe declararla aplicada por el provisioner consolidado.
- Su estado actual es histórico y no autoriza modificar negocios existentes.

Responsable: ET y ES-01.

Criterio de aceptación:

- `audit_logs.branch_id` existe.
- FK e índice existen.
- La auditoría conserva sucursal.
- Negocio nuevo recibe la estructura consolidada directamente; ningún tenant existente se modifica en esta etapa.

### Matriz de aplicación de 00012

| Punto de entrada | Invoca migrateTenant | Schemas alcanzados | Migraciones | Evidencia |
|---|---|---|---|---|
| Arranque backend | No; solo `migrateControlPlane()` | Ningún tenant por tenant migration | Control-plane | `src/index.js`, `src/db/migrate.js` |
| Aprobación | No | Negocio creado, aún sin tenant | Ninguna tenant migration | `createBusinessFromRequest()` |
| Provisionamiento directo | No; usa solo `migrateTenantFile(00004/00005)` | Tenant objetivo | 00004 y 00005 | `provisionTenantTables()` |
| CLI `tenant-target` | No; usa `migrateTenantFile()` | Tenant objetivo | Solo archivo seleccionado | `src/db/migrate.js` |
| CLI bulk tenant | Sí | Tenants activos seleccionados | Core y módulos activos | `migrateActiveTenants()` |
| Login/selección negocio | No encontrado | No aplica | No aplica | No hay llamada en auth routes |

Hasta demostrarse ejecución bulk/target en el entorno autorizado, no declarar que 00012 llega automáticamente a todos los tenants. La existencia de `schema_migrations` permite saber qué tenant registró la versión, pero no reemplaza la verificación de que la estructura existe.

### N-05 — Verificación de `purchase_receipt_items` con supplier

Estado en auditoría fuente:

- No aparece literalmente como identificador N-05.
- El provisioner crea `purchase_receipt_items`, `purchase_receipt_items_comm` y `purchase_receipt_items_man`.
- Las tablas comerciales/manufacturadas incluyen identificadores de supplier.
- La ruta activa de recepción usa las tablas `comm/man` y valida ítems por orden; no se encontró una verificación estática final de que toda recepción derive exactamente el supplier esperado.

Responsable: COMP-01 y REC-01.

Criterio de aceptación:

- El supplier del ítem coincide con el proveedor seleccionado.
- La tabla usada por la recepción contiene la relación correcta.
- No se verifica solamente conteo de ítems sin proveedor.
- Doble recepción no duplica ni pierde la relación proveedor.

No se incorporan N-03/N-05 al conteo P1/P2/P3 sin evidencia de la auditoría histórica original. Son controles de trazabilidad que deben seguir vinculados a sus etapas.

### Otros hallazgos V2

No se encontraron referencias adicionales con IDs V2 explícitos en la auditoría o el plan consolidado. Los hallazgos sin identificador no pueden reclasificarse automáticamente; deben permanecer en observaciones técnicas hasta encontrarse en una fuente histórica verificable.

## 11. Objetivo estratégico: máximo rendimiento de IDON Control

El objetivo de IDON Control es alcanzar el mayor rendimiento técnicamente posible, sin sacrificar seguridad, integridad de datos, funcionalidad ni consistencia de la arquitectura.

No se busca únicamente eliminar errores de rendimiento. IDON debe ser una plataforma rápida, ligera, eficiente y preparada para crecer.

### 11.1. Velocidad de navegación

- Apertura rápida de módulos.
- Transiciones fluidas entre páginas.
- Carga rápida de formularios.
- Respuesta inmediata a las interacciones.
- Evitar pantallas congeladas.
- Evitar renderizados innecesarios.
- Cargar únicamente los recursos necesarios.
- Implementar carga diferida donde aporte beneficios reales.
- Evitar solicitudes duplicadas.
- Optimizar componentes compartidos.

### 11.2. Velocidad de operaciones

Optimizar los tiempos de:

- Inicio de sesión.
- Selección de negocio.
- Cambio de sucursal.
- Apertura y cierre de caja.
- Ventas y cobros.
- Consultas de inventario.
- Registro de compras.
- Facturación electrónica.
- Generación de PDF y XML.
- Reportes.
- Clientes y proveedores.
- Pedidos.
- Consultas de información.
- Sincronización en tiempo real.

No modificar la lógica tributaria ni los cálculos financieros para obtener mejoras artificiales.

### 11.3. Eficiencia de recursos

IDON debe consumir la menor cantidad razonable de recursos para realizar sus operaciones:

- Reducir CPU innecesaria.
- Reducir RAM innecesaria.
- Evitar fugas de memoria.
- Evitar procesamiento repetitivo.
- Optimizar el uso de Redis.
- Optimizar las conexiones.
- Evitar solicitudes HTTP innecesarias.
- Evitar procesos duplicados.
- Liberar recursos cuando dejan de utilizarse.
- Evitar que una sesión prolongada degrade progresivamente el rendimiento.

### 11.4. Escalabilidad

El rendimiento debe mantenerse con:

- Múltiples negocios.
- Múltiples sucursales.
- Múltiples bodegas.
- Múltiples cajas.
- Múltiples usuarios.
- Numerosos productos y clientes.
- Historiales extensos.
- Operaciones concurrentes.

Las optimizaciones deben respetar el aislamiento de cada tenant y los permisos de negocio, sucursal, caja y usuario.

### 11.5. Arquitectura de alto rendimiento

Evaluar mejoras en:

- Code splitting.
- Lazy loading.
- Memoización selectiva.
- Virtualización de listas y tablas.
- Paginación eficiente.
- Caché con invalidación coherente.
- Optimización de consultas.
- Compresión de respuestas.
- Reducción de payloads.
- Control de concurrencia.
- Gestión de conexiones.
- Procesamiento asíncrono de tareas pesadas.
- Optimización del event loop.
- Gestión eficiente de WebSockets.
- Eliminación de código y dependencias innecesarias.

No implementar técnicas por moda. Cada optimización debe justificarse con evidencia y mediciones.

### 11.6. Objetivos de rendimiento medibles

Proponer objetivos técnicos para:

- LCP inferior o igual a 2,5 segundos.
- INP inferior o igual a 200 milisegundos.
- CLS inferior o igual a 0,1.
- Respuestas API rápidas y consistentes.
- Navegación fluida entre módulos.
- Consumo estable de memoria durante sesiones prolongadas.
- Ausencia de crecimiento injustificado de CPU y RAM.
- Ausencia de bloqueos perceptibles del navegador.

Estos son objetivos de referencia, no resultados que deban declararse cumplidos sin mediciones.

Establecer presupuestos de rendimiento para frontend, backend y recursos.

### 11.7. Regla de optimización

Toda futura corrección deberá demostrar:

1. Cómo funcionaba antes.
2. Qué problema se corrigió.
3. Qué cambió técnicamente.
4. Qué pruebas se realizaron.
5. Cómo funciona después.
6. Cuánto mejoró el rendimiento.
7. Qué funcionalidades se verificaron para evitar regresiones.

**Resultado esperado:** IDON Control debe sentirse rápido desde el inicio de sesión hasta las operaciones más complejas, mantener un consumo eficiente de recursos y funcionar fluidamente sin volver lenta la laptop del usuario.

## 12. Criterios globales de aceptación

IDON estará preparado cuando:

1. Ningún endpoint sensible omite autorización.
2. Ningún usuario accede a tenant/sucursal/caja/bodega ajena.
3. Revocaciones invalidan contexto y socket.
4. Todas las ventas generan partidas/pagos/stock consistentes.
5. Recepciones son idempotentes y Central.
6. Stock por ubicación y agregado son consistentes.
7. Cajas siguen C1/C1-R/C2.
8. NC sigue T1/T2/T3/F1/F2.
9. Reembolsos siguen F3.
10. Negocio nuevo tiene estructura tenant completa y verificable.
11. Negocios existentes permanecen fuera del alcance hasta una etapa posterior.
12. Socket recibe solo eventos autorizados.
13. Operaciones propias y remotas se reflejan automáticamente.
14. Reportes se reconcilian y no dependen de botón manual.
15. Pruebas críticas pasan en entorno autorizado.

## 13. Riesgos y bloqueos

- Falta autorización de PostgreSQL de desarrollo inequívocamente identificado.
- Estado real de los schemas tenant no fue certificado.
- Las migraciones no forman parte del mecanismo objetivo de nuevos tenants.
- Archivos `copy` pueden estar fuera del bundle activo.
- Mecanismos externos SRI no fueron probados.
- Redis puede no estar disponible.
- Algunas migraciones control-plane no tienen ledger.
- Provisioner no usa una transacción externa visible.
- Permisos y roles reales no se validaron dinámicamente.
- Cierre de caja y NC requieren evidencias runtime.

## 14. Exclusiones y pendientes

Odontología excluida.

Pendientes adicionales:

- Inventario completo de todas las páginas Admin/Owner.
- Rutas genéricas.
- Cobertura completa de notificaciones.
- Pruebas de facturación SRI.
- Confirmación de esquema real de PostgreSQL.
- Clasificación final de todas las variantes heredadas.

## 15. Control de cambios y autorizaciones

Este documento no autoriza:

- Cambios de código.
- Cambios SQL.
- Aprovisionamiento.
- Migraciones.
- Escrituras de datos.
- Operaciones Git.
- Despliegues.

Cada etapa debe aprobarse por separado antes de implementación.

## 16. Estado final y siguiente paso

El plan consolida:

- 9 P1.
- 15 P2.
- 4 P3.
- Etapa independiente de aprovisionamiento.
- Dependencias por etapas.
- Matriz de pruebas.
- Arquitectura objetivo.
- Criterios de cierre.

El siguiente paso autorizado será elaborar el plan de ejecución para actualizar el provisioner tenant, después de validar el entorno PostgreSQL de desarrollo y confirmar la estructura final requerida para negocios nuevos.

### Trazabilidad final de hallazgos

El registro único conserva los identificadores históricos y evita perderlos:

- P1: 9 identificadores.
- P2: 15 identificadores únicos, con P2-14 integrado en P1-03 y P2-15 integrado en P2-05.
- P3: 4 identificadores.
- Total único: 28.

P2-16 y P2-17 permanecen independientes. P3-02, P3-03 y P3-04 permanecen asignados a limpieza o agua.

### Dictamen

**APTO PARA PREPARAR LA ACTUALIZACIÓN DEL PROVISIONER TENANT:** el plan identifica el flujo activo, distingue estructuras comunes, módulos y dependencias, consolida 00004/00005 y las estructuras migration-only, y define la verificación requerida para nuevos tenants. Conserva las migraciones únicamente como fuentes históricas y excluye producción y tenants existentes. La evidencia sobre la copia SQL dentro de `src/db/functions` permanece pendiente de una verificación autorizada.

Este dictamen no autoriza cambios de código, SQL, datos, migraciones, despliegues ni pruebas con efectos secundarios.
