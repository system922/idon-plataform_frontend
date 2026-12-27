# FAC-01 — Facturación, notas de crédito y reembolsos

## Alcance y restricciones

Se implementó un servicio transaccional central para creación/aplicación de notas
de crédito y reembolsos independientes, con integración a cartera e inventario.
No se ejecutó SQL ni se accedió a la base de datos. No se creó ni modificó el
esquema: las tablas ya declaradas se usan como están.

## Evidencia de inspección

### Facturas y notas de crédito

- `src/routes/einvoicing.js:379-424` contenía creación directa de NC y actualizaba
  `einvoices.credited_amount/status` sin cliente dedicado ni lock.
- `src/routes/einvoicing.js:474-509` aplicaba una NC mediante lectura y UPDATE
  global de `remaining_balance`, sin validar cuenta por cobrar ni
  `credit_note_applications`.
- `src/routes/einvoicing.js:529-660` contiene emisión/reenvío/XML de NC, pero
  antes del cambio llamaba funciones de servicio no exportadas.
- `src/services/einvoicingService.js:232-590` crea y firma facturas dentro de
  una transacción dedicada, pero toma totales/ítems enviados por el caller y
  persiste `einvoices.items`, totales, XML firmado y `sri_json/status`.
  No existe una columna dedicada `invoice_snapshot` en `einvoices`.
- `src/db/functions/provision_business_tenant.sql:3514-3540` declara
  `einvoices` con orden, sucursal, punto, número, claves fiscales, clientes,
  totales, descuento, ítems, XML firmado y `credited_amount`.
- `src/db/functions/provision_business_tenant.sql:3578-3608` declara
  `credit_notes` con `invoice_snapshot`, `fiscal_snapshot`, totales, saldo,
  cliente y estado.
- `src/db/functions/provision_business_tenant.sql:3622-3640` declara
  `credit_note_applications` con NC, cuenta por cobrar, monto, estado,
  `idempotency_key`, snapshots, creador y reversión.
- `src/db/functions/provision_business_tenant.sql:3646-3654` declara
  `credit_note_balances` por cliente para saldo a favor.

### POS — serie de factura y caja activa

- `cashContextMiddleware` selecciona la sesión abierta más reciente del usuario
  (`opened_by`, `status = 'open'`); headers o claims antiguos no sustituyen esa
  sucursal y punto. `saleService.createSale` vuelve a resolver y bloquear esa
  sesión dentro de la transacción que inserta `pos_orders`.
- `emitInvoice` usa el `branch_id` y `emission_point_id` guardados en `pos_orders`
  cuando recibe `order_id`. Sin orden, exige un punto explícito o una sesión
  abierta del usuario; ya no elige el punto predeterminado de la sucursal.
- El secuencial se bloquea con `FOR UPDATE` por
  `(emission_point_id, document_type = '01')`. La serie es
  `EEE-PPP-SSSSSSSSS`, con establecimiento de `branches`,
  código de `emission_points` y nueve dígitos de secuencial.
- La clave generada por `osodreamer-sri-xml-signer` se valida como 49 dígitos y
  debe contener los mismos `EEE`, `PPP` y secuencial antes de firmar/persistir.
- `einvoices` guarda por separado el estado tributario (`pendiente`,
  `autorizada`, `rechazada` o `error`), la orden, sucursal, punto, número,
  clave, XML y respuesta/mensaje SRI; `pos_orders.status` conserva el estado
  comercial.

### Cartera y pagos

- `src/services/receivableService.js:48-126` obtiene la cuenta, bloquea por
  `FOR UPDATE` y calcula deuda/pagos.
- `src/services/receivableService.js:263-405` registra pagos parciales/finales
  con idempotencia persistida en `receivable_payments.notes`.
- `src/db/functions/provision_business_tenant.sql:2130-2158` declara
  `accounts_receivable` con monto, pagado, saldo, sucursal, punto, origen y
  estado.
- `src/db/functions/provision_business_tenant.sql:2174-2197` declara
  `receivable_payments` con cuenta, monto, método, referencia, usuario y fecha.

### Reembolsos y devoluciones

- `src/db/functions/provision_business_tenant.sql:3658-3685` declara
  `refund_requests` con NC/cuenta, monto, evidencia, estados
  solicitado/aprobado/procesando/confirmado/fallido, solicitante/aprobador/
  ejecutor y clave idempotente.
- No existe una tabla de devolución física con la clasificación
  `apto_venta/cuarentena/dañada_no_apta/rechazada`. `inventory_physical` registra
  conteos/ajustes, no clasificación de devolución comercial
  (`src/db/functions/provision_business_tenant.sql:1530-1625`).
- `src/routes/inventoryRoutes.js:1048-1070` admite movimiento manual `return`,
  pero no persiste una clasificación; solo conoce tipo, producto, bodega y
  cantidad.

### Permisos

- `einvoicing.credit_notes` existe en
  `src/db/migrations/seeds/seed-features.sql:237`.
- No existe una feature independiente para reembolsos. Las rutas creadas reutilizan
  temporalmente `einvoicing.credit_notes` y lo dejan documentado como decisión.

## Cambios aplicados

### T1 — Snapshot fiscal

- `src/services/creditNoteService.js:createCreditNote` bloquea la factura soporte
  con `FOR UPDATE`.
- Copia los totales, descuento, ítems, número, clave de acceso, sucursal, punto,
  cliente y estado fiscal a `credit_notes.invoice_snapshot/fiscal_snapshot`.
- Actualiza solo `einvoices.credited_amount`; no modifica el XML firmado, los
  ítems, los totales ni el estado tributario de la factura soportada.
- `einvoicingService.emitInvoice` ya conserva el XML firmado y las partidas.
- Las aplicaciones NC copian snapshots fiscales a
  `credit_note_applications.invoice_snapshot/fiscal_snapshot`.

`einvoices` no tiene una columna JSON dedicada de snapshot. Los campos de
factura existentes y el XML firmado funcionan como evidencia immutable, pero
una decisión formal puede exigir una columna/tabla adicional.

### T2/T3 — NC separada de anulación/reembolso/devolución

- La ruta `POST /api/einvoicing/credit-notes` delega en
  `creditNoteService.createCreditNote`.
- Se valida que la factura soporte exista y esté autorizada/pendiente.
- Se rechaza que el acumulado de NC exceda `einvoices.total`.
- La creación no cambia stock ni pagos originales.
- La aplicación `POST /api/einvoicing/credit-notes/:id/apply` delega en
  `creditNoteService.applyCreditNote`.
- Se eliminó el UPDATE directo global de `remaining_balance` sin lock.

### F1 — Aplicación a deuda y saldo a favor

- `applyCreditNote` bloquea NC y cuenta por cobrar.
- Primero aplica la NC a la deuda pendiente conciliada; excedente se registra en
  `credit_note_balances`.
- `credit_note_applications` registra aplicación y clave idempotente.
- `receivableService.reconcileReceivableCredit` recalcula:
  `balance = amount - receivable_payments - credit_note_applications applied`.
- Los pagos originales permanecen inmutables.
- No se inserta un pago de cartera al aplicar NC.

### F2 — Contado/crédito/parcial/mixto

- Las notas se aplican sobre `accounts_receivable` y no sobre registros
  `receivable_payments`.
- `receivableService.registerPayment` ahora resta NC aplicadas al calcular el
  saldo disponible de cobros posteriores.
- No se modifican pagos originales ni su tabla.

### F3 — Reembolsos independientes

- `POST /api/einvoicing/refunds` usa `refund_requests`.
- `PATCH /api/einvoicing/refunds/:id/status` aplica transiciones aprobadas:
  solicitado -> aprobado -> procesando -> confirmado/fallido.
- La clave idempotente es única y el hash del payload se conserva en `evidence`.
- Solicitud/aprobación/ejecución usan usuarios distintos.
- Confirmación/fallo solo pueden ser ejecutados por el ejecutor asignado.
- No existe reembolso automático al aplicar una NC.

### A2 — Devoluciones físicas

- `creditNoteService.applyPhysicalReturn` valida las cuatro clasificaciones.
- Solo `apto_venta` llama `inventoryStockService.applyMovement(type='return')`.
- `cuarentena`, `dañada_no_apta` y `rechazada` no generan movimiento.
- La bodega/sucursal se valida por `inventoryStockService`; no hay fallback
  CENTRAL.
- No existe tabla/columna actual para persistir la clasificación o vincularla
  con la NC, por lo que el flujo no se expuso como una ruta HTTP.

### Permisos

- Rutas NC: `einvoicing.credit_notes` create/update/read.
- Rutas refund: reutilizan temporalmente create/update de
  `einvoicing.credit_notes`.
- Falta una feature dedicada de reembolso.

## Idempotencia y concurrencia

- NC: `credit_note_applications.idempotency_key` tiene unique constraint.
- Misma clave/payload devuelve la aplicación previa.
- Misma clave/payload diferente rechaza 409 mediante payload hash persistido en
  `invoice_snapshot`.
- Factura, NC y cuenta se bloquean con `FOR UPDATE`.
- La creación de NC tiene header idempotente recibido, pero el esquema no tiene
  tabla/columna para registrar su key; por eso no se declara idempotencia
  persistida para creación.
- Reembolsos: `refund_requests.idempotency_key` tiene unique constraint y hash
  persistido en `evidence`.

## Diffs aplicados

- Nuevo `src/services/creditNoteService.js`.
- Integración NC/refund en `src/routes/einvoicing.js`.
- Integración de NC en saldo de `src/services/receivableService.js`.
- Nuevas funciones PDF NC y respuestas 501 explícitas para emisión/reenvío SRI
  sin implementación tributaria en `src/services/einvoicingService.js`.
- Nueva suite `test/credit-note-service.test.js`.
- Actualizado mock de `test/receivable-service.test.js`.

## Decisiones ❓

1. Emisión tributaria NC: las rutas existen, pero no había funciones
   implementadas de generación/emisión/reenvío NC. Se devuelve 501 explícito
   hasta completar el XML/SRI NC sin inventar flujo.
2. Idempotencia creación NC: no existe clave o tabla compatible en
   `credit_notes`. Solo `credit_note_applications` garantiza idempotencia de
   aplicación.
3. Snapshot factura: `einvoices` no tiene `invoice_snapshot`/`fiscal_snapshot`.
   Se usa `signed_xml`, campos actuales e ítems como evidencia, y los snapshots
   viven en `credit_notes`/`credit_note_applications`.
4. Devoluciones físicas: no existe clasificación persistida ni vínculo NC-
   devolución. Solo se implementó el dominio de movimiento en memoria; no se
   agregó una ruta ni columna.
5. Reembolsos: existe tabla y estados, pero no feature ES-02 dedicada ni flujo
   de aprobación externo comprobado. Las rutas usan temporalmente
   `einvoicing.credit_notes`.

## Validación ejecutada

```text
node --test test/credit-note-service.test.js test/receivable-service.test.js test/inventory-stock-location.test.js
18 tests passed, 0 failed
```

Pasaron también `node --check` de rutas/servicios modificados y
`git diff --check`. No se ejecutó SQL, migración, build ni acceso real a BD.

## Checklist runtime

- [ ] Emitir factura y verificar que XML firmado, ítems y totales no cambian al
  crear/aplicar NC.
- [ ] Crear NC parcial menor que deuda y verificar aplicación y saldo cartera.
- [ ] Crear NC mayor que deuda y verificar `credit_note_balances` sin reembolso.
- [ ] Repetir aplicación con misma clave/payload: 200 idempotente sin duplicar.
- [ ] Cambiar payload conservando clave: 409.
- [ ] Rechazar NC que exceda `einvoices.total - credited_amount`.
- [ ] Confirmar que NC no inserta movimientos ni cambia stock.
- [ ] Para devolución apto_venta, confirmar entrada por ubicación y reconciliación.
- [ ] Confirmar que cuarentena/daño/rechazo no generan movimiento.
- [ ] Crear reembolso, aprobar, procesar, confirmar; validar tres usuarios distintos.
- [ ] Confirmar que no hay reembolso automático tras excedente de NC.
- [ ] Resolver pendientes de emisión SRI NC, snapshot dedicado, devolución física
  persistente e feature dedicada de reembolsos.
