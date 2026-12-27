# 3. Decisiones aprobadas

Todas las decisiones de negocio ya están cerradas para el diseño. No quedan ambigüedades funcionales abiertas.

## ✅1. Alcance de cajas centrales

Decision: caja central BUSINESS global + caja central por SUCURSAL.

- BUSINESS: `branch_id NULL`, alcance global.
- SUCURSAL: una caja por sucursal, agrupando los puntos de emisión de esa sucursal.
- Las cajas se implementan en `cash_central_boxes.scope_type`.

## ✅2. Ingreso al consolidar C1

Decision: automático al consolidar la jornada.

- El cierre C1 alimenta caja central por método.
- Idempotencia por `(closing_id, payment_method)`.
- FIFO sigue fuera de tesorería.
- Evidencia actual: `/closing` y `/consolidate-journey` en `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\cashRegister.js:1081-1100` y `:1804-1840`.

## ✅3. Métodos de pago

Decision: `cash`, `card`, `transfer`, `other`.

- Normalizar nombres legacy antes de insertar.
- Ejemplos legacy: efectivo/cash; tarjeta/card/credit/debit; transferencia/transferencia bancaria.

## ✅4. Gastos y retiros

Decision: obligatorios caja central + método.

- Gastos deben resolver sucursal y caja central.
- Retiro es movimiento de caja central.
- Evidencia actual de gastos: `C:\Users\JEFFERSON\idon-plataform_backend\src\controllers\expenseController.js:307-340`.

## ✅5. Tipos de retiro y transferencias

Decision:

- `withdrawal_subtype = owner_withdrawal | bank_deposit`.
- Transferencias se registran en `cash_central_transfers`.
- No usar manualmente ingreso/egreso sueltos para un traslado.

## ✅6. Conciliación

Decision:

- Central por método.
- Vista central por sucursal.
- Vista general BUSINESS.
- Vista de cajas SRI de sucursal.

Permisos:

- Owner/admin/contador/tesorero: general y sucursales según rol.
- Cajero: solo sucursal/caja operativa.

## ✅7. Ventas netas y utilidad

Decision:

- Ventas netas = ventas cobradas/pagadas menos devoluciones y NC aplicadas.
- Costo = costo FIFO usado.
- Gastos = gastos totales de la sucursal una sola vez.
- Utilidad neta = ventas netas - costo FIFO - gastos.

Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\reportsRoutes.js:1004-1048`.

## ✅8. Gastos en utilidad

Decision:

- Gastos totales de sucursal una sola vez.
- Evitar doble conteo entre caja central y caja SRI.
- Un gasto ya registrado no debe volver a restar utilidad por un movimiento central separado.

## ✅9. Fecha y cierre

Decision:

- Conciliación diaria por jornada.
- Conciliación por período.
- La fecha de jornada sirve como llave de consolidación C1.

Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql:1724-1747`.

## ✅10. Saldos iniciales

Decision:

- Configurable al crear caja.
- Después se hereda del último cierre/conciliación confirmada.
- La fecha inicial queda en `opening_date`.

## ✅11. Transferencias

Decision:

- Por ahora solo owner/admin pueden transferir.
- Caja origen = egreso.
- Caja destino = ingreso.
- Ambos movimientos comparten `transfer_id` e idempotencia.

## ✅12. Recepción con pago

Decision:

- Pago total.
- Abono parcial.
- Crédito/cuenta por pagar.

Evidencia: `C:\Users\JEFFERSON\idon-plataform_backend\src\routes\purchaseReceipts.js:804-940`.

## ✅13. Caja central en recepción

Decision:

- Caja obligatoria solo si hay pago inmediato o abono.
- Si no hay pago inmediato/abono, no registra movimiento central.
- La selección se resuelve por sucursal.

## ✅14. Permisos

Decision:

- Crear estas features públicas:
  - `treasury.boxes`
  - `treasury.movements`
  - `treasury.reconcile_branch`
  - `treasury.reconcile_business`
- Acciones ES-02: `read/create/update/delete`.
- Owner/admin pueden ver todo el negocio.
- Contador/tesorero según permisos asignados.
- Cajero solo caja/sucursal operativa.

## ✅15. SRI

Decision:

- Tesorería interna no genera comprobante tributario.
- Gastos pueden adjuntar referencia/comprobante no tributario.
- No modificar facturas, notas de crédito ni retenciones desde tesorería.

## ✅16. Métodos

Decision:

- Catálogo fijo `cash/card/transfer/other`.
- `other` permite métodos legacy sin permitir texto libre silencioso.
