# CT-01A — Servicio común de cartera y cobros

## Alcance

Se creó un servicio central para consultar y registrar pagos de
`accounts_receivable`. Los endpoints activos de cartera usan el servicio; no se
ejecutó SQL, no se accedió a la BD y no se ejecutó build.

## Evidencia de inspección

### Esquema real

- `src/db/functions/provision_business_tenant.sql:1098-1146` define
  `pos_orders` con `branch_id`, `emission_point_id`, cliente y total.
- `src/db/functions/provision_business_tenant.sql:1177-1190` define
  `pos_payments` asociado a `pos_orders`; tiene método, monto, referencia,
  estado y fecha.
- `src/db/functions/provision_business_tenant.sql:2124-2171` define
  `accounts_receivable`: `order_number`, `invoice_number`, cliente, monto,
  `paid_amount`, `balance`, estado, sucursal, punto, `source_type`,
  `source_id` y restricciones no negativas.
- `src/db/functions/provision_business_tenant.sql:2173-2191` define
  `receivable_payments`: cuenta, monto positivo, método, referencia,
  `user_id`, notas, `paid_at` y `created_at`.
- El servicio de cartera no tiene columnas nuevas `idempotency_key`,
  `branch_id` o `emission_point_id` en `receivable_payments`.
- `src/db/functions/provision_business_tenant.sql:3620-3635` define
  idempotencia para aplicaciones de notas de crédito, no para cobros.

### Código previo

- `src/controllers/accountingReceivable.js:199-252` implementaba
  `registerPaymentLegacy` y modificaba `pos_orders`/`pos_payments`.
- `src/controllers/accountingReceivable.js:678-958` contenía lógica duplicada
  para `receivable_payments`, saldo, estado y actualización de orden.
- `src/routes/accountingReceivable.js:8-22` exponía cobro legacy y cobro de
  `accounts_receivable`; ambas rutas tenían controles distintos.
- `src/routes/cashRegister.js:110-180` resumía pagos desde `pos_payments`.
- `src/middleware/cashContext.js:1-72` exige punto y sesión abierta. Los cobros
  de cartera no dependen necesariamente de caja activa, por lo que el servicio
  común no los obliga a usar caja.
- `src/middleware/requireFeatureAction.js:61-107` aplica permisos vigentes
  desde la feature y acción.
- `src/db/migrations/seeds/seed-features.sql:61` confirma la feature
  `accounting.receivable`.
- `src/services/inventoryStockService.js:209-267` establece el patrón
  transaccional con `FOR UPDATE`, movimiento e reconciliación.

## Servicio común

### Contrato

El servicio está en `src/services/receivableService.js`.

`getReceivableBalance({ schemaName, businessId, branchId?, receivableId,
customerId?, orderId?, client? })`

Devuelve:

- `receivableId`
- `amount`
- `paidAmount`
- `balance`
- `status`
- `branchId`
- `emissionPointId`
- `customerId`
- `orderNumber`
- `sourceType`
- `sourceId`

El saldo se recalcula desde la suma real de `receivable_payments`, no desde
`paid_amount` almacenado.

`registerPayment({ schemaName, businessId, branchId, emissionPointId?,
userId, receivableId, amount, method, reference, idempotencyKey, notes,
client })`

Reglas:

- monto finito mayor que cero y máximo dos decimales;
- bloquea la cuenta con `FOR UPDATE`;
- rechaza cuenta de otra sucursal;
- rechaza punto diferente si la cuenta tiene `emission_point_id`;
- reconcila `paid_amount` y `balance` desde pagos persistidos;
- rechaza sobrepago;
- `partial` deja saldo pendiente;
- `paid` se usa al llegar a saldo cero;
- permite `receivableId` o `orderId`.

`listPayments({ schemaName, businessId, branchId?, receivableId })`

Devuelve el balance conciliado y el historial desde
`receivable_payments`.

### Idempotencia

La tabla `receivable_payments` no tiene `idempotency_key`. CT-01A no inventa ni
migra columnas. Para persistir de manera compatible:

- el servicio guarda en `receivable_payments.notes` una línea:
  `ct01a:idempotency:v1:<key>:<sha256-payload>`;
- el hash incluye monto, método, referencia y notas;
- la misma clave con mismo hash devuelve `idempotent: true`;
- la misma clave con otro hash devuelve 409;
- el lock `FOR UPDATE` sobre la cuenta evita dos cobros simultáneos.

Este mecanismo permite idempotencia persistida sin alterar esquema, aunque
`notes` contiene metadatos técnicos además de texto del usuario.

## Integración

### Servicio

`src/services/receivableService.js`:

- crea una cuenta desde una orden cuando se usa `orderId`;
- relaciona la cuenta con `source_type='pos_order'` y `source_id=<order UUID>`;
- usa sucursal/punto de la orden si faltan argumentos;
- no escribe `pos_payments`;
- no modifica inventario;
- no crea factura o NC;
- no modifica devoluciones físicas ni reembolsos.

### Controlador

`src/controllers/accountingReceivable.js`:

- `registerPaymentLegacy` es wrapper compatible que delega a
  `registerPayment({ orderId })`;
- `addPaymentToReceivableCommon` delega a `registerPayment({ receivableId })`;
- `getReceivablePayments` delega a `listPayments`;
- el endpoint legacy ya no marca `pos_orders.status='paid'` ni escribe
  `pos_payments` directamente.
- el flujo activo mantiene el contrato HTTP `{ success, idempotent, message,
  data }`.

El export anterior `addPaymentToReceivable` quedó como implementación legacy
internamente; la ruta activa usa `addPaymentToReceivableCommon`.

### Rutas

`src/routes/accountingReceivable.js`:

- `/receivable/:id/register-payment`: `accounting.receivable/update`;
- `/create-from-order`: `accounting.receivable/create`;
- `/receivables/:id/payments` POST: `accounting.receivable/update`;
- `/receivables/:id/payments` GET: `accounting.receivable/read`.

Se retiró `cashContextMiddleware` de estas rutas. Los cobros de cartera pueden
registrarse sin exigir una sesión de caja abierta; el servicio valida
sucursal/punto de la cuenta y nunca cambia este contrato para cobros fuera de
caja.

## Acotación por negocio y sucursal

- La tabla está dentro del esquema tenant obtenido de `getSchemaName(req)`;
- una cuenta con `branch_id` distinto del contexto se rechaza;
- una cuenta con `emission_point_id` distinto del contexto se rechaza;
- `source_id` permite vincular la cuenta a una venta sin inventar `order_id`;
- no se aceptan datos de negocio/sucursal desde el body para sobrescribir el
  contexto.

## Consumo desde futuras etapas

- **POS-01:** usar `registerPayment` al cobrar una cuenta desde POS;
  pasar `branchId`, `emissionPointId`, `orderId` o `receivableId`.
- **FAC-01:** usar `getReceivableBalance` antes de emitir o conciliar documentos;
  no modificar pagos.
- **AGUA-01:** usar `registerPayment` solo para pagos financieros de cartera;
  no mezclar cobro con movimiento físico de envases.
- Todas deben crear `Idempotency-Key` persistible y manejar respuesta
  `idempotent`.

## Concurrencia

- El registro usa un cliente dedicado y `BEGIN/COMMIT/ROLLBACK`;
- `accounts_receivable` se bloquea con `FOR UPDATE`;
- el saldo se calcula desde pagos persistidos dentro de la transacción;
- la clave se busca antes de insertar;
- sobrepago se rechaza antes de escribir;
- dos transacciones concurrentes deben serializarse por la cuenta y producir
  un solo pago.

## Archivos modificados

- `src/services/receivableService.js`
- `src/controllers/accountingReceivable.js`
- `src/routes/accountingReceivable.js`
- `test/receivable-service.test.js`

## Decisiones pendientes

1. **Columna idempotency persistida:** `receivable_payments` no tiene
   `idempotency_key`. ❓ Confirmar si se aprueba migrar una columna indexada,
   índice único o tabla dedicada.
2. **Acoplamiento POS:** `accounts_receivable` tiene `source_id/source_type`,
   pero no `order_id` directo. Usar estos campos para POS es compatible con el
   esquema y evita inventar una relación.
3. **Caja obligatoria:** el cobro de cartera no exige sesión abierta; esta
   decisión aplica al módulo contable. Si un POS requiere caja, debe validar
   `cashContextMiddleware` además del servicio.
4. **Pagos mixtos:** el servicio registra un pago de cartera único con el
   método/resumen combinado. POS-01 puede implementar descomposición de
   `receivable_payments` solo si se aprueba una estructura nueva.

## Validación

- `node --check src/services/receivableService.js`: pasó.
- `node --check src/controllers/accountingReceivable.js`: pasó.
- `node --check src/routes/accountingReceivable.js`: pasó.
- `node --test test/receivable-service.test.js`: 6/6 pasaron.
- `git diff --check`: pasó.
- No se ejecutó SQL ni se accedió a la BD.
- No se ejecutó build.

## Checklist runtime

- [ ] Cobro parcial deja `paid_amount` y `balance` correctos.
- [ ] Cobro final marca `paid` y no deja saldo positivo.
- [ ] Sobrepago devuelve 400/409 sin insertar pago.
- [ ] Reintento con misma clave/payload devuelve resultado previo.
- [ ] Reintento con misma clave/payload distinto devuelve 409.
- [ ] Cuenta de otra sucursal devuelve 403.
- [ ] Cuenta de otra emisión devuelve 403.
- [ ] Dos cobros concurrentes no dejan saldo negativo ni pagan dos veces.
- [ ] Reintento de webhook/API no duplica `receivable_payments`.
- [ ] Cobro de cartera no modifica inventario ni crea NC.
- [ ] Legacy wrapper conserva contrato HTTP y usa el servicio común.
- [ ] Feature `accounting.receivable` controla create/update/read.
