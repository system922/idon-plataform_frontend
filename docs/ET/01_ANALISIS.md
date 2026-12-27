# ET — Análisis estático del aprovisionamiento tenant

## Alcance y método

Este documento contrasta el provisioner tenant activo con el plan maestro, la auditoría, las migraciones indicadas, el cargador de migraciones y las rutas/controladores que contienen DDL. Solo se hicieron lecturas y búsquedas estáticas: no se ejecutó SQL, no se consultó PostgreSQL y no se ejecutaron pruebas.

En las evidencias, `B` significa `C:\Users\JEFFERSON\idon-plataform_backend` y `D` significa `C:\Users\JEFFERSON\idon-plataform\docs`. Los números después de `:` son líneas del archivo citado.

En las secciones 2–4, los nombres de migración se resuelven desde `B\src\db\migrations`; por ejemplo, `tenant/core/00001-...sql:1` equivale a `B\src\db\migrations\tenant\core\00001-...sql:1`.

## 1. Inventario de tablas actuales del provisioner

Archivo fuente: `B\src\db\functions\provision_business_tenant.sql`.

| Declaración | Total estático |
|---|---:|
| `CREATE TABLE` | 124 ocurrencias; 117 nombres de tabla distintos |
| `CREATE FUNCTION` / `CREATE OR REPLACE FUNCTION` | 8 declaraciones |
| `CREATE INDEX` / `CREATE UNIQUE INDEX` | 215 declaraciones |
| `CREATE TRIGGER` | 15 declaraciones; 11 nombres distintos |
| `ALTER TABLE` | 0 |

Los conteos son declaraciones encontradas en el archivo, incluidas las sentencias SQL dinámicas. No equivalen a objetos observados en una base. Hay nombres de tabla definidos en más de un bloque condicional; por eso las 124 declaraciones no representan 124 tablas diferentes. El plan informa cifras históricas de 100 tablas, 7 funciones y 180 índices (`D\PLAN_MAESTRO_CORRECCION_INTEGRAL_IDON.md:430-435`); esos totales no coinciden con el contenido leído ahora.

### Tablas por dominio

La lista agrupa nombres distintos; no implica que todos se creen en cada tenant. Los gates se detallan en la sección 6.

| Dominio | Tablas definidas |
|---|---|
| Identidad y núcleo | `roles`, `users`, `settings`, `business_profile`, `branches`, `warehouses`, `emission_points`, `sri_sequences`, `user_branch_assignments`, `customers`, `categories`, `products`, `audit_logs` |
| Empleados | `employees`, `worked_hours`, `attendance_records`, `employee_schedules`, `employee_leaves`, `employee_payrolls`, `employee_payroll_details` |
| Agua | `water_containers`, `water_distribution_settings`, `water_customer_balances`, `water_distribution_routes`, `water_distribution_route_items`, `water_distribution_route_deliveries`, `water_distribution_delivery_items`, `water_distributor_bonus_settings`, `water_distributor_bonus_ledger`, `water_pos_sales`, `water_container_movements` |
| POS, caja y pedidos | `daily_order_counter`, `pos_discounts`, `pos_orders`, `pos_order_items`, `pos_payments`, `pos_order_discounts`, `coupons`, `cash_register_journals`, `cash_register_openings`, `cash_register_sessions`, `cash_register_closing`, `cash_register_journal_participants`, `incomes_extras`, `order_collaborators` |
| Inventario y producción | `inventory_physical`, `inventory_physical_categories`, `inventory_physical_items`, `inventory_movements`, `product_stock`, `recipes`, `raw_materials`, `recipe_ingredients`, `raw_material_movements`, `raw_material_stock`, `stock_transfers`, `stock_transfer_items`, `production_batches`, `production_batch_items`, `fifo_lots` |
| Compras y proveedores | `suppliers`, `purchase_orders`, `purchase_order_items_comm`, `purchase_order_items_man`, `purchase_order_item_suppliers`, `purchase_receipts`, `purchase_receipt_requests`, `purchase_receipt_items`, `purchase_receipt_items_comm`, `purchase_receipt_items_man`, `raw_material_supplier_history`, `product_supplier_history` |
| Cartera, contabilidad e ingresos/gastos | `accounts_receivable`, `receivable_payments`, `expense_categories`, `expenses`, `income_categories`, `incomes`, `accounts_payable`, `accounts_payable_payments` |
| Mesas, cocina, reservas, delivery y servicios | `dining_tables`, `kitchen_tasks`, `reservations`, `delivery_orders`, `delivery_routes`, `tracking_gps`, `services`, `appointments` |
| CRM, fidelización y comercio electrónico | `crm_interactions`, `crm_custom_segments`, `email_campaigns`, `loyalty_points`, `service_queue`, `ecommerce_orders`, `ecommerce_order_items` |
| Notificaciones | `notifications`, `email_templates`, `email_logs`, `push_subscriptions`, `push_notifications_history`, `scheduled_notifications` |
| Facturación electrónica | `einvoice_config`, `einvoices`, `credit_notes`, `credit_note_applications`, `credit_note_balances`, `refund_requests`, `debit_notes`, `einvoice_voids`, `einvoice_remissions`, `einvoice_reports`, `einvoice_retentions` |
| Retail y reportes | `retail_settings`, `retail_sessions`, `retail_session_orders`, `reports_cache` |
| Control de aprovisionamiento | `tenant_provisioning_manifest` |

Referencias representativas de definiciones: núcleo y bodegas (`B\src\db\functions\provision_business_tenant.sql:340-735`), Agua (`:767-970`, `:1189-1255`), POS/caja (`:980-1508`), inventario (`:1520-1948`), compras (`:2194-2705`), CRM/nómina/notificaciones (`:3041-3448`) y facturación (`:3451-3742`). El manifiesto se define en `:3853-3866`.

### Funciones y bodega CENTRAL

Las ocho funciones declaradas son `ANY_MATCH`, `public.provision_business_tenant`, `guard_warehouse_identity`, `guard_active_warehouse_reference`, `guard_central_receipt_warehouse`, `guard_active_transfer_warehouses`, `update_updated_at_column` y `get_next_order_number` (`B\src\db\functions\provision_business_tenant.sql:4`, `:17`, `:485`, `:514`, `:536`, `:562`, `:1000`, `:1023`).

La bodega CENTRAL sí existe en la definición: `warehouses` limita sus tipos a `CENTRAL`, `SUCURSAL` y `ADICIONAL`; hay un índice único parcial para asegurar una CENTRAL y un insert técnico condicional con `ON CONFLICT DO NOTHING` (`B\src\db\functions\provision_business_tenant.sql:440-480`). También hay una función que impide eliminarla o cambiar su tipo y su trigger (`:485-512`). El DDL y el seed están presentes estáticamente; su resultado real no se verificó en PostgreSQL.

## 2. Inventario de migraciones tenant

`migrateTenant()` agrega siempre `core` a la lista y `migrateTenantModule()` descubre y ordena los `.sql` del directorio seleccionado (`B\src\db\migrate.js:52-63`, `:88-104`). Por tanto, las migraciones 00006–00011 situadas en `tenant/core` son candidatas al procesar `core`; no se filtran por el módulo Agua en ese ejecutor. Esto describe código, no una ejecución en una base.

| Archivo | DDL y otros cambios | Incorporación al provisioner activo |
|---|---|---|
| `tenant/core/00001-add-pos-order-inventory-processed-at.sql` | `ALTER TABLE pos_orders ADD COLUMN inventory_processed_at`; después actualiza órdenes existentes desde movimientos/facturas/cierres (`:1-55`). | **Sí, estructura:** columna en `pos_orders` (`B\src\db\functions\provision_business_tenant.sql:1093-1118`). El backfill es DML histórico, no estructura necesaria para un tenant vacío. |
| `tenant/core/00002-create-receivable-payments.sql` | Crea `receivable_payments` con FK, check y dos índices; inserta pagos agregados desde saldos históricos (`:1-28`). | **Sí, estructura:** tabla e índices (`B\src\db\functions\provision_business_tenant.sql:2167-2191`). No se traslada el backfill de pagos legacy. |
| `tenant/core/00003-configurable-bxgy-discounts.sql` | Añade `reward_product_id`, `free_quantity`, `per_user_limit` y reemplaza el check de `applies_to` (`:1-13`). | **Sí:** columnas y valores finales de `pos_discounts` están en su `CREATE TABLE` (`B\src\db\functions\provision_business_tenant.sql:1045-1068`). |
| `tenant/core/00004-create-warehouses.sql` | Crea `warehouses`, índices de código y CENTRAL, seed CENTRAL, `product_stock`, funciones `guard_warehouse_identity`, `guard_active_warehouse_reference`, `guard_central_receipt_warehouse`, y trigger de identidad. En bloques condicionales añade warehouse y sus FK/índices/triggers a stock, movimientos, inventario físico y recibos (`:1-269`). | **Sí, en definiciones finales:** bodega/seed/funciones (`B\src\db\functions\provision_business_tenant.sql:440-570`), stock y warehouse en movimientos/inventario/recibos (`:1520-1698`, `:2384-2436`). |
| `tenant/core/00005-warehouse-inventory-operations.sql` | Crea `purchase_receipt_requests`, transferencias e ítems, `raw_material_stock`, lotes de producción e ítems. Ajusta precisión numérica; añade `reference_type`, columnas warehouse/transfer/production a `fifo_lots`, campos a movimientos de materias primas, transferencias e inventario físico; crea FKs, checks, índices, función de guardia y triggers (`:1-383`). | **Parcial:** las tablas y casi todas las columnas/constraints están en definiciones finales (`B\src\db\functions\provision_business_tenant.sql:1812-1948`, `:2438-2454`, `:2656-2705`). La definición final de FIFO contiene las columnas `transfer_id`, `transfer_item_id` y `production_batch_id`, pero no declara sus tres FKs; no hay `ALTER TABLE` en el provisioner para agregarlos después. La migración sí crea esos FKs (`00005:309-331`). Deben incorporarse solo en la combinación donde existan esas tablas dependientes. |
| `tenant/core/00006-water-distribution-daily-routes.sql` | Agrega y rellena `route_date`, establece default/not-null; crea entregas e ítems; añade `route_id` a ventas Agua y `warehouse_id` a movimientos; índices asociados (`:1-82`). | **Sí, estructura final:** columnas, tablas e índices se encuentran en los bloques Agua (`B\src\db\functions\provision_business_tenant.sql:820-908`, `:852-910`, `:1191-1255`). No se reproduce el backfill histórico de `route_date`. |
| `tenant/core/00007-water-route-loaned-containers.sql` | Añade `quantity_loaned` y sustituye el check de cantidades de ruta (`:1-21`). | **Sí:** columna y check están en la definición inicial (`B\src\db\functions\provision_business_tenant.sql:835-850`). |
| `tenant/core/00008-water-refill-container-totals.sql` | DML de consolidación: elimina filas de ruta históricas y ajusta cantidades de ruta/entrega (`:1-54`). No contiene `CREATE` ni `ALTER`. | **No aplica como DDL:** no hay estructura que incorporar. El DML de datos preexistentes no corresponde a un tenant nuevo y no se ejecuta en esta revisión. |
| `tenant/core/00009-water-route-liquid-returns.sql` | Añade `liquid_quantity_returned` y un check que limita la devolución al líquido entregado (`:1-28`). | **Sí:** columna/check ya están en `water_distribution_delivery_items` (`B\src\db\functions\provision_business_tenant.sql:865-886`). |
| `tenant/core/00010-cash-register-sessions.sql` | Crea `cash_register_sessions` y un índice parcial de sesiones abiertas (`:1-17`). | **Sí:** tabla e índice están en `B\src\db\functions\provision_business_tenant.sql:1371-1396`, con campos adicionales de jornada. |
| `tenant/core/00011-water-distributor-bonuses.sql` | Crea `water_distributor_bonus_settings` y `water_distributor_bonus_ledger`; cuatro índices (`:1-81`). | **Sí:** tablas e índices están bajo el gate Agua (`B\src\db\functions\provision_business_tenant.sql:911-978`). |
| `tenant/core/00012-audit-log-branch.sql` | Añade `audit_logs.branch_id`, FK a `branches` e índice `(branch_id, created_at DESC)` (`:1-25`). | **Parcial:** columna y FK están en la definición inicial (`B\src\db\functions\provision_business_tenant.sql:715-726`), pero no se encontró el índice `audit_logs_branch_created_at_idx`; los índices allí son por tabla/acción y fecha (`:728-733`). |
| `tenant/einvoicing/00001-add-p12-base64.sql` | Añade `einvoice_config.p12_base64` (`:1-2`). | **Sí:** columna en la definición inicial (`B\src\db\functions\provision_business_tenant.sql:3455-3477`). |

Para las migraciones tenant, “incorporada” se refiere a DDL de la estructura final; los backfills/DML históricos no se consideran necesarios ni apropiados para tenants nuevos. El provisioner no invoca directamente estos archivos. El servicio de aprovisionamiento llama la función SQL y luego actualiza `provisioned_at` (`B\src\services\provisioningService.js:177-188`); no aparecen llamadas a 00004/00005 en ese flujo. El ejecutor genérico `migrateTenant()` y el modo dirigido siguen existiendo aparte en `migrate.js`.

## 3. Migraciones control-plane multi-tenant

`migrateControlPlane()` lee los `.sql` del directorio `control-plane`, los ordena y ejecuta dentro de una transacción (`B\src\db\migrate.js:276-304`). El arranque del backend llama esa función (`B\src\index.js:9-23`). Las migraciones 00028–00030 recorren `public.businesses` y aplican DDL dentro de schemas tenant; no son DDL de tablas públicas.

| Archivo | Cambios sobre tenants | ¿Está en provisioner? | Ejecutor |
|---|---|---|---|
| `control-plane/00028-pos-orders-multibranch.sql` | En cada schema con `pos_orders`, añade `branch_id INTEGER` y `emission_point_id INTEGER`; si existen branches y puntos, hace backfill; crea índices para ambas columnas (`:1-61`). | **Sí, estructura:** columnas y dos índices (`B\src\db\functions\provision_business_tenant.sql:1093-1139`). El backfill de pedidos existentes no aplica al tenant vacío. | Se procesa como `.sql` del directorio control-plane en `migrateControlPlane()` (`B\src\db\migrate.js:286-297`). |
| `control-plane/00029-user-branch-assignments.sql` | Crea `user_branch_assignments(user_id UUID, branch_id INTEGER, created_at TIMESTAMPTZ)`, PK compuesta, FKs a `users`/`branches`, e índice por `branch_id` (`:1-32`). | **Sí:** tabla e índice (`B\src\db\functions\provision_business_tenant.sql:619-628`). | Mismo recorrido de `migrateControlPlane()`. |
| `control-plane/00030-water-distribution.sql` | Bajo prerequisitos de productos, clientes, POS, branches y puntos crea: `water_containers(id,name,sku,guarantee_price,active,created_at,updated_at)`; `water_distribution_settings(id,default_product_id,default_container_id,updated_at)`; `water_customer_balances(customer_id,container_id,quantity,guarantee_balance,updated_at)`; `water_pos_sales(id,order_id,customer_id,created_by,branch_id,emission_point_id,product_id,container_id,cart,total,status,created_at)`; `water_container_movements(id,sale_id,customer_id,container_id,movement_type,quantity,guarantee_amount,created_by,branch_id,created_at)`. Crea índices de cliente/balance/venta/movimiento y la fila singleton de settings (`:1-126`). | **Sí, con definiciones ampliadas y gate Agua:** `B\src\db\functions\provision_business_tenant.sql:772-818`, `:1191-1255`. La provisión condicional usa `activos_retornables`; no instala Agua indiscriminadamente por la mera existencia de POS. | Mismo recorrido de `migrateControlPlane()`. |

El cargador no tiene ledger de versiones para las migraciones control-plane en el fragmento inspeccionado y vuelve a recorrer los `.sql` al llamar `migrateControlPlane()`; las sentencias dependen de su propia idempotencia. La migración 00031 cambia únicamente tablas `public` de funcionalidades y queda fuera del provisioner tenant (`D\PLAN_MAESTRO_CORRECCION_INTEGRAL_IDON.md:797` y `B\src\db\migrations\control-plane\00031-core-water-dashboard.sql:1-84`).

## 4. Lista consolidada de estructuras migration-only

Tras comparar las 12 migraciones core, la migración tenant de e-invoicing y 00028–00030 con las declaraciones actuales del provisioner, los siguientes objetos son brechas estructurales confirmadas:

| Tabla/estructura | Fuente | ¿Está en provisioner? | Acción propuesta en ET |
|---|---|---|---|
| FK `fifo_lots.transfer_id` → `stock_transfers(id)` | `tenant/core/00005-warehouse-inventory-operations.sql:309-315` | **No encontrada**. La columna `transfer_id` existe; la FK no. | Definirla dentro del `CREATE TABLE fifo_lots` para la combinación que crea `stock_transfers`. |
| FK `fifo_lots.transfer_item_id` → `stock_transfer_items(id)` | `tenant/core/00005-warehouse-inventory-operations.sql:318-324` | **No encontrada**. La columna existe; la FK no. | Definirla en el bloque compatible con `stock_transfer_items`. |
| FK `fifo_lots.production_batch_id` → `production_batches(id)` | `tenant/core/00005-warehouse-inventory-operations.sql:327-333` | **No encontrada**. La columna existe; la FK no. | Definirla cuando el módulo/estructura de producción exista, sin crear producción como efecto lateral en otros módulos. |
| Índice `audit_logs_branch_created_at_idx(branch_id, created_at DESC)` | `tenant/core/00012-audit-log-branch.sql:23-24` | **No encontrado**. La columna y FK sí están. | Añadirlo a la definición inicial común de `audit_logs`. |

No se identificaron otras tablas o columnas de esas migraciones que falten en las definiciones del provisioner. Esta conclusión es estática; no certifica el esquema resultante en PostgreSQL. Las diferencias de nombre de índices se evaluaron por la expresión/columnas visibles, no por identidad textual del nombre.

Las migraciones también contienen DML histórico que no se convierte en estructura del tenant nuevo: backfill de `inventory_processed_at` (00001), creación de pagos a partir de `paid_amount` (00002), normalización de cantidades/refill existentes (00008), backfill de branches/puntos en órdenes (00028), y backfill de `route_date` (00006). La ET no debe trasladar esas actualizaciones a negocios nuevos ni aplicarlas a tenants existentes.

## 5. DDL bajo demanda en rutas y controladores

La búsqueda estática de `CREATE TABLE`, `ALTER TABLE` y `ADD COLUMN` en `src/routes/` y `src/controllers/` encontró lo siguiente. “Debe estar en provisioner” significa que la estructura base de negocio nuevo debe declararse allí bajo el gate correcto, y que el DDL por solicitud debe retirarse o quedar fuera del flujo nuevo cuando se autorice su cambio.

| Archivo y líneas | DDL bajo demanda | ¿Debe estar en provisioner? / observación |
|---|---|---|
| `B\src\controllers\accountingReceivable.js:14-32` | Crea `accounts_receivable` desde un helper legacy. | **Sí, condicional:** ya existe en el provisioner (`:2123-2164`), pero las definiciones difieren: el helper no declara branch/emission/source ni FK de cliente. Riesgo de esquema distinto si se alcanza un tenant sin tabla. |
| `B\src\routes\crmRoutes.js:112-123` | Crea `crm_custom_segments`. | **Sí, bajo `crm`:** ya existe en provisioner (`:3191-3203`); mantener una sola definición. |
| `B\src\routes\crmRoutes.js:748`, `:772` | `ALTER TABLE email_campaigns ADD COLUMN image_url`; ambos errores se ignoran con `.catch(() => {})`. | **No falta DDL:** `image_url` ya está en el `CREATE TABLE` del provisioner (`:3206-3219`). El runtime DDL es redundante y oculta fallos. |
| `B\src\routes\einvoicing.js:394-398` | Añade `einvoices.credited_amount` con `ALTER TABLE IF EXISTS`; error ignorado. | **No falta columna:** ya está en el `CREATE TABLE` de `einvoices` (`:3487-3515`). DDL redundante. |
| `B\src\routes\notificationsEmailRoutes.js:15-38` | Crea `email_templates` y `email_logs`. | **Sí, bajo `notifications`:** ambas tablas están en provisioner (`:3347-3388`). Retirar la creación bajo demanda al consolidar el flujo. |
| `B\src\routes\ordenes.js:284-288`, `:338-342` | Añade `pos_orders.printed`. | **No falta columna:** `printed` se declara en `pos_orders` (`:1093-1118`). DDL redundante. |
| `B\src\routes\ordenes.js:461-475` | Crea `pos_payments`. | **Sí, bajo POS/Agua compartido:** ya existe en provisioner (`:1172-1188`). La ruta usa `status VARCHAR(50)` mientras el provisioner define el enum `payment_status`; verificar consumidores, no asumir equivalencia. |
| `B\src\routes\payrollRoutes.js:48-66`, `:68`, `:71-80` | Crea `employee_payrolls`, añade `payment_type` con `ALTER TABLE`, crea `employee_payroll_details`. | **Sí, bajo `employees`:** ambas tablas y `payment_type` están en definiciones del provisioner (`:3120-3167`). La forma runtime no incluye todas las relaciones/columnas del esquema provisionado. |
| `B\src\routes\posGeneral.js:11-27` | Añade metadata a `pos_orders` y crea `order_collaborators`. | **Ya definido para POS:** columnas en `pos_orders` (`:1093-1118`) y tabla bajo POS (`:1484-1510`). Retirar DDL de metadata cuando el esquema consolidado sea la fuente única. |
| `B\src\routes\posGeneral.js:181-189` | Crea `daily_order_counter`. | **Sí, compartido por POS/Agua:** ya declarado en provisioner (`:984-1042`). |
| `B\src\routes\posGeneral.js:276-289` | Crea `pos_payments`. | **Sí, compartido por POS/Agua:** ya declarado en provisioner (`:1172-1188`); revisar la diferencia del tipo de `status` indicada arriba. |
| `B\src\routes\purchasesRouter.js:80-96` | Crea `expenses` sin `created_by` ni FK de categoría. | **Sí, si la funcionalidad de gastos queda habilitada para esa selección:** provisioner crea una definición más completa (`:2732-2750`), pero su gate es `accounting`, `pos` o Agua, no `purchases` por sí solo (`:2710-2714`). El propietario funcional del endpoint bajo `/api/purchases` debe alinearse con el gate aprobado. |
| `B\src\routes\retail.js:64-76`, `:264-281` | Crea `daily_order_counter` y `pos_payments`. | **Sí, bajo POS/retail:** ambos objetos ya están en provisioner (`:984-1042`, `:1172-1188`). |
| `B\src\routes\einvoicing copy.js:280-306`, `:335-338`, `:471-712` | Copia heredada con DDL para crédito, débito, anulaciones, remisiones, reportes y retenciones, además de ALTERs. | El archivo contiene DDL, pero `src/app.js` importa y monta `routes/einvoicing.js`, no se encontró import/montaje de `einvoicing copy.js` (`B\src\app.js:74`, `:208-235`). No tratarlo como ruta activa sin comprobar carga dinámica/bundle. La mayoría de las tablas aparecen ya en el provisioner bajo `einvoicing`. |

La existencia de DDL runtime no demuestra que esa ruta se ejecute en cada aprovisionamiento. Sí demuestra que una petición posterior puede crear o alterar estructura fuera del provisioner, por lo que la consolidación ET debe resolverlo antes de declarar que el provisioner es la única fuente estructural.

## 6. Estructuras condicionales por módulo

El provisioner sí contiene gates de módulo. La dependencia y los principales bloques observables son:

| Módulo/selección | Activación observada en SQL | Estructuras principales |
|---|---|---|
| Núcleo | Tablas base definidas antes de los bloques condicionales (`:340-735`). | Identidad, perfil, branches, bodegas, puntos/secuencias, clientes, categorías, productos, auditoría y asignaciones de sucursal. `warehouses` recibe el seed CENTRAL. |
| `pos` | `ANY_MATCH(v_modules,'pos')` combinado en bloques compartidos (`:980`, `:1261`, `:1484`). | Órdenes, ítems, pagos, contador, caja/jornadas; `coupons` y `order_collaborators` tienen gates POS específicos. |
| `activos_retornables` (Agua) | Comparte estructuras POS/caja con POS comercial (`:767`, `:980`); las tablas exclusivas se anidan bajo el gate de Agua (`:769`, `:1189`). | Rutas, entregas, contenedores, balances, ventas/enlace POS, movimientos y bonificaciones; Agua no exige agregar `pos` al array de módulos. El gate POS/Agua compartido también alcanza `pos_discounts` y `pos_order_discounts` (`:1045`, `:1261`). |
| `inventory` | Bloque completo `:1520-1948`. | Inventario físico, movimientos, stock por ubicación, recetas, materias primas, transferencias y producción. |
| `purchases` | Dependencia automática a `suppliers` (`:173-175`); tablas de compras bajo `:2219-2652`. | Proveedores, órdenes, ítems, recibos e idempotencia. Si `inventory` no está activo, se crean dependencias parciales de stock/recetas/materias primas en `:1955-2114`; no es el bloque completo de `inventory`. |
| `accounting` | Añade `einvoicing` al conjunto resuelto (`:190-191`); cuentas de cobro compartidas bajo `:2120-2191`; contabilidad adicional bajo `:2710-2840`. | Cartera, gastos compartidos, ingresos y cuentas por pagar. |
| `employees`, `einvoicing`, `retail`, `reports`, `crm`, `notifications` | La tabla base `employees` se crea con `employees` o con POS/Agua compartido (`:738-765`); nómina y otras tablas de empleados tienen gate `employees` (`:3041-3167`). Los demás gates dedicados están en `:3169`, `:3230`, `:3325`, `:3451`, `:3745`, `:3824`. | Empleados compartidos para colaboradores POS, nómina/asistencia, CRM, notificaciones, facturación, retail y caché de reportes, respectivamente. |
| `kitchen`, `tables`, `reservations`, `delivery`, `routes`, `tracking`, `appointments`, `loyalty`, `queue`, `ecommerce` | Gates dedicados entre `:2841-3330`; dependencias POS se resuelven para cocina/mesas/delivery/e-invoicing/orders/retail (`:178-187`). | Tablas de cada área y FKs hacia las tablas base que requiere cada definición. |

La separación no es absoluta en todos los bloques: `purchases` crea algunas estructuras compartidas de inventario cuando `inventory` no está activo, y Agua comparte POS/caja con POS comercial. La distinción está expresada en los gates y comentarios (`:1955-1960`, `:767-770`), pero requiere una matriz funcional aprobada para validar que el subconjunto compartido sea exactamente el necesario. La clasificación histórica de 00006–00011 dentro de `tenant/core` no debe interpretarse como autorización para instalar Agua indiscriminadamente: el provisioner actual aplica un gate propio a Agua.

## 7. Estado de `provision_business_tenant copy.sql`

- **Confirmación recibida del usuario:** la copia no se ejecuta. No se hizo comparación byte por byte, según el alcance pedido.
- **Evidencia estática local:** el archivo `B\src\db\functions\provision_business_tenant copy.sql` existe.
- **Código del cargador:** `migrateControlPlane()` enumera los archivos de `src/db/functions`, conserva todos los nombres que terminan en `.sql`, los ordena y ejecuta el contenido de cada archivo (`B\src\db\migrate.js:309-317`). No se observa filtro por `copy`, basename ni nombre exacto de archivo.
- **Ruta de arranque:** `src/index.js` llama `migrateControlPlane()` al iniciar (`B\src\index.js:22`).

Por lo tanto, la afirmación humana de que no se ejecuta está en contradicción con el recorrido estático actual: si la copia está presente en el directorio desplegado, el código la incluye en la lista y, si el loop llega a ese archivo sin un error previo, envía su SQL a `fnClient.query`. **RIESGO: el código no excluye `copy.sql`; la ejecución real/desplegada queda PENDIENTE DE VERIFICACIÓN.** No se afirma cuál definición queda efectiva en PostgreSQL ni que la copia sea byte por byte idéntica.

Evidencia necesaria para cerrar la discrepancia: comprobar el contenido del directorio de funciones en el artefacto desplegado y el flujo real de arranque; obtener evidencia de qué archivos registró el proceso; confirmar la secuencia de carga y el resultado de la definición de función. Hasta entonces, no clasificar la copia como inactiva basándose únicamente en la confirmación verbal.

## 8. Propuesta de consolidación ET

La propuesta mantiene las migraciones como fuentes históricas y no como pasos obligatorios de creación de un tenant nuevo, de acuerdo con `D\PLAN_MAESTRO_CORRECCION_INTEGRAL_IDON.md:399-407`, `:1640-1675`.

### Fase B — DDL final en el provisioner

1. Añadir los tres FKs faltantes de `fifo_lots` a la definición final, condicionados a que la selección incluya las estructuras referenciadas (`00005:309-331`).
2. Añadir `audit_logs_branch_created_at_idx` directamente a la definición inicial de `audit_logs` (`00012:23-24`).
3. Preservar el resto de columnas, checks, claves, índices, funciones y triggers ya incorporados desde 00001–00012, e-invoicing y 00028–00030; validar nombres de columnas y firmas antes de cerrar ET.
4. Eliminar como mecanismo estructural futuro el DDL por petición de rutas/controladores, una vez comprobado que la definición final bajo el gate correcto lo reemplaza. No trasladar al provisioner objetos de `public` ni archivos históricos completos.
5. Resolver la diferencia `expenses`/módulo y la forma alternativa de `pos_payments` antes de retirar esos `CREATE TABLE` runtime.

### Fase C — Seeds y configuraciones

- Ya se observan seeds técnicos: CENTRAL (`:469-482`), perfil del negocio desde la solicitud (`:3849-3852`), singleton de Agua (`:790-802`), configuración e-invoicing (`:3479-3482`) y configuración retail (`:3763-3766`).
- El código define tablas `roles` y `settings`, pero no se encontró un seed de roles/permisos aprobados; `roles.permissions` tiene default vacío (`:361-370`). Definir roles, permisos iniciales y settings mínimos conforme a aprobación, sin sobrescribir configuraciones personalizadas.
- `branches`, `emission_points` y `sri_sequences` existen como estructuras; no se encontró creación genérica de sucursales, puntos ni secuencias iniciales en el seed final. Crearlos solo si corresponden a la solicitud/configuración aprobada.
- No precargar usuarios operativos, productos, clientes, proveedores, órdenes, ventas ni otros datos comerciales.

### Fase D — Verificación estructural

Agregar una verificación explícita posterior al DDL, parametrizada por el conjunto final de módulos/dependencias. Debe comprobar tablas y columnas, tipos, PK/FK/checks, índices, funciones y triggers requeridos; verificar CENTRAL única y que no existan estructuras exclusivas de módulos deshabilitados; devolver faltantes/diferencias con diagnóstico. El manifiesto actual compara la firma guardada con la firma actual del mismo schema y bloquea diferencias (`B\src\db\functions\provision_business_tenant.sql:258-303`), pero no se encontró una función separada que contraste el resultado contra un catálogo esperado por módulo.

### Fase E — `provisioned_at`

La función SQL guarda `provisioned_at` en su manifiesto (`B\src\db\functions\provision_business_tenant.sql:3853-3872`) y el servicio actual actualiza `public.businesses.provisioned_at` inmediatamente después de recibir `success` (`B\src\services\provisioningService.js:177-188`). La lógica futura debe ejecutar D antes de registrar el timestamp de control-plane; un fallo de verificación debe dejar el negocio sin marcar como aprovisionado, con estado y diagnóstico recuperables.

## 9. Riesgos y decisiones pendientes

### Riesgos confirmados estáticamente

1. **Brechas de integridad:** faltan tres FKs de FIFO procedentes de 00005 y un índice de auditoría de 00012 (sección 4).
2. **DDL en tiempo de petición:** persiste en rutas/controladores, a veces con definiciones distintas de las del provisioner; esto puede crear estructuras divergentes o ocultar fallos (sección 5).
3. **Gating por módulo por cerrar:** compras/Agua reutilizan subconjuntos de stock y FIFO; los endpoints de gastos y el gate de `expenses` deben alinearse con módulos contratados.
4. **Copia SQL:** existe y no hay filtro en el cargador; la confirmación de no ejecución no está demostrada por el código local (sección 7).
5. **Marcado prematuro:** el servicio establece `businesses.provisioned_at` tras el retorno exitoso de la función, sin una verificación independiente identificada.
6. **Límite control-plane/tenant:** el archivo contiene `CREATE OR REPLACE FUNCTION public.provision_business_tenant` y la función `ANY_MATCH` sin schema explícito (`B\src\db\functions\provision_business_tenant.sql:4`, `:17`). No se encontró `CREATE TABLE public.*` en el provisioner, pero la definición de funciones de control-plane comparte archivo/carga con el SQL de provisioning tenant; conviene conservar explícita esta distinción.
7. **Diferencia de inventario respecto del plan:** el archivo actual arroja 124 declaraciones de tablas, 8 funciones y 215 índices, frente a los 100/7/180 del registro del plan (`D\PLAN_MAESTRO_CORRECCION_INTEGRAL_IDON.md:430-435`). Revisar el conteo del plan cuando se cierre ET; no cambiar el registro de hallazgos por esta diferencia.
8. **Sin validación runtime:** no se ejecutaron tests ni SQL y no se observó un schema tenant generado. Compleción real, compatibilidad del DDL y ejecución de la copia son **NO VERIFICABLE ESTÁTICAMENTE**.

### Decisiones que requieren respuesta humana

- ❓ ¿Qué evidencia de despliegue/arranque confirma o refuta que `provision_business_tenant copy.sql` se procesa, considerando que `migrate.js` recorre todos los `.sql` sin excluirlo?
- ❓ ¿Se aprueba como dependencia estructural de `purchases` el subconjunto actual de stock/recetas/materias primas/FIFO, y qué módulo debe gobernar gastos disponibles desde `/api/purchases/expenses`?
- ❓ ¿Cuáles son los roles, permisos y settings iniciales aprobados para el tenant nuevo, dado que el provisioner crea las tablas pero no siembra roles/permisos?

### Conservación del registro de hallazgos

Se conservan los conteos aprobados de **9 P1, 15 P2 y 4 P3**. Esta revisión estática no reclasifica ni duplica los hallazgos del plan (`D\PLAN_MAESTRO_CORRECCION_INTEGRAL_IDON.md:225`, `:1925`) ni de la auditoría (`D\AUDITORIA_INTEGRAL_ESTADO_ACTUAL_IDON.md:1337-1344`). El presente documento no certifica funcionamiento en runtime ni autoriza cambios, migraciones o escrituras.
