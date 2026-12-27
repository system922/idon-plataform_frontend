# Fase 6 — Frontend de Tesorería

## Rutas y permisos

Las páginas se montan dentro de `/app` y usan el guard de navegación del módulo
`accounting`. La navegación muestra solo páginas para las que el servidor
devuelve `canView`; las acciones internas se ocultan según create/update. Owner
conserva el bypass previsto por la navegación, condicionado a que la feature
esté incluida en el negocio. Admin y demás roles no reciben permisos implícitos
por su nombre.

| Ruta | Feature / acción para mostrar | Acciones |
| --- | --- | --- |
| `/app/treasury/boxes` | `treasury.boxes:read` | Crear `treasury.boxes:create`; editar/activar `treasury.boxes:update`. |
| `/app/treasury/movements` | `treasury.movements:read` | Crear `treasury.movements:create`; anular `treasury.movements:update`. |
| `/app/treasury/transfers` | `treasury.movements:read` | Crear requiere `treasury.movements:create` y owner/admin. Cajero bloqueado. |
| `/app/treasury/reconciliation` | `treasury.reconcile_branch:read` | Crear `:create`; confirmar `:update`. |
| `/app/treasury/reconciliation/business` | `treasury.reconcile_business:read` | Crear `:create`; confirmar `:update`. Cajero bloqueado. |

El menú de Contabilidad traduce explícitamente los códigos `treasury.*` a estas
rutas. El vínculo de Transferencias se oculta al cajero. El backend sigue siendo
la autoridad final para permisos y alcance; los errores `400`, `403` y `409` se
presentan al usuario.

## Integraciones operativas

- **Gastos:** el formulario requiere método normalizado y valida que exista una
  caja central activa de la sucursal antes de guardar. La caja se resuelve
  automáticamente por el API al crear; la edición mantiene el método original
  porque el `PUT /expenses/:id` actual no modifica el movimiento central.
  Detalle y tabla muestran método, caja y movimiento cuando el API los entrega.
- **Recepción:** el flujo de recepción inmediata/abono permite elegir método y
  referencia por proveedor; los campos se envían en `supplier_groups` y el
  mensaje refleja que la caja BUSINESS se resuelve automáticamente. El detalle
  y la tabla muestran método, referencia, caja y movimiento si la respuesta los
  incluye. En el flujo legado de pago posterior, `PATCH
  /purchase-receipts/:id/status` solo cambia estado y no devuelve ni crea un
  movimiento central; la pantalla lo indica en lugar de afirmar que se posteó.
- **Pago a proveedor:** se normalizan los métodos a efectivo, tarjeta,
  transferencia u otro. El formulario indica resolución automática; tras pagar
  muestra el `centralMovementId` recibido o advierte si el pago quedó sin
  movimiento central.
- **Cobro de cartera:** el acceso al POS explica el momento de contabilización
  y pasa `centralPostingMode`/sesión en el estado de navegación: con sesión,
  consolidación C1; sin sesión, posteo administrativo inmediato. El endpoint de
  historial de pagos actual no expone `cash_central_box_id` ni
  `central_movement_id`, por lo que la UI no inventa esos datos históricos.
- **Cierre C1:** el modal lee `closing` y `centralPost` de la respuesta y muestra
  el estado (por ejemplo `posted` o `missing_box`) y los IDs de movimientos
  cuando hay permiso de lectura de Tesorería. El endpoint de historial de
  cierres actual no selecciona `central_post_status` ni
  `central_consolidation_movement_ids`; ahí se indica que el API no informó el
  estado.

## Checklist manual por rol

1. Owner: con features activas, abrir Cajas, Movimientos y las dos
   conciliaciones; crear/editar según acciones disponibles y comprobar el
   vínculo al detalle de movimientos.
2. Admin: asignar explícitamente cada feature/acción en Roles y permisos;
   verificar que sin `read` no aparece la ruta y que create/update ocultan sus
   botones cuando faltan.
3. Contador/tesorero/rol personalizado: probar únicamente las acciones
   asignadas; comprobar el alcance de sucursal/caja y que errores `403` sean
   visibles.
4. Cajero con permiso de lectura de movimientos: confirmar que solo ve su
   sucursal/caja, sin caja BUSINESS, transferencias ni conciliación BUSINESS.
5. Negocio sin una feature de Tesorería: confirmar que la página no aparece en
   el menú ni permite lectura directa.
6. Cierre C1: probar jornada con caja central de sucursal y sin ella; verificar
   respectivamente `posted` y `missing_box`, sin atribuir efectos de inventario
   a la UI de Tesorería.
7. Recepción: probar pago total, abono y crédito; confirmar el método y los
   datos centrales devueltos por API y verificar la limitación del pago
   posterior legado.
8. Gastos y cartera: probar branch box ausente, cobro con sesión y cobro
   administrativo sin sesión; revisar mensajes y no duplicar movimientos.

## Riesgos y límites del contrato actual

- El API de conciliación BUSINESS devuelve el saldo de la caja BUSINESS, no un
  agregado de todas las cajas de sucursal; tampoco acepta un filtro de sucursal
  para ese resumen. La pantalla etiqueta esta limitación y no suma datos no
  disponibles. `fifoUtility` permanece `null`.
- La ruta de pago de cuenta por pagar resuelve caja `branch` cuando la cuenta
  tiene `branch_id` y `business` solo cuando no lo tiene. Esto no coincide con
  la decisión funcional de usar BUSINESS automáticamente para todo pago a
  proveedor; requiere alineación backend antes de afirmar esa política en la
  UI.
- El pago posterior desde el listado de recepciones usa `PATCH /status`, que no
  integra movimiento central. Se requiere endpoint/backend transaccional para
  cubrir ese flujo sin doble conteo.
- La edición de un gasto no actualiza su movimiento central ni sus enlaces
  cuando se cambia sucursal/monto. La UI mantiene el método bloqueado, pero el
  backend debe definir una operación de ajuste o impedir esos cambios para
  asegurar consistencia.
- El API de historial de cierres no incluye `central_*`; el estado solo se
  muestra con fiabilidad en la respuesta inmediata de cierre.
- Fase 5 limita el POST de transferencias a owner/admin y no acepta referencia
  de transferencia. El frontend respeta el límite y muestra el ID como
  identificador; anular el par completo sigue pendiente de fase posterior.
- Los roles personalizados dependen de la configuración explícita de
  `treasury.*`; no se asignan permisos automáticamente por nombre.
