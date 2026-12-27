# CT-01B — Cobros legacy, gastos, CRM y empleados

## Alcance y restricciones

Se consolidaron los cobros legacy sobre CT-01A, se retiró el punto duplicado de
gastos dentro de `/api/purchases`, se fortalecieron permisos CRM/empleados y se
eliminaron DDL bajo demanda de nómina, CRM, cartera y gastos. No se ejecutó SQL,
no se accedió a la base de datos y no se modificó el provisioner.

## Evidencia de inspección

### Cobros legacy

- `src/controllers/accountingReceivable.js:203-227` ya envolvía
  `registerPaymentLegacy` sobre CT-01A.
- `src/controllers/accountingReceivable.js:778-801` contenía inserciones directas
  a `receivable_payments` y actualización manual de `accounts_receivable`.
- `src/routes/accountingReceivable.js:8-57` tenía rutas legacy y comunes con
  permisos parciales.
- `src/services/receivableService.js:315-405` es el contrato central que bloquea,
  reconcilia, registra pago y aplica idempotencia.

### Gastos

- `src/routes/expenses.js:1-13` era la ruta activa `/api/expenses`.
- `src/routes/expensesCategoriesRoutes.js:1-87` era la ruta activa
  `/api/expense-categories`.
- `src/routes/purchasesRouter.js` contenía duplicados en
  `/api/purchases/expense-categories`, `/api/purchases/categories`,
  `/api/purchases/expenses` y exportación.
- `app.js:247-249` montaba simultáneamente `/api/purchases`,
  `/api/expenses` y `/api/expense-categories`.
- `src/routes/purchasesRouter.js` también ejecutaba
  `CREATE TABLE IF NOT EXISTS` para gastos.
- `src/db/functions/provision_business_tenant.sql:2744-2768` ya crea
  `expense_categories` y `expenses` en el provisioner consolidado.

### CRM

- `src/routes/crmRoutes.js:133-151` creó `crm_custom_segments` bajo demanda.
- `src/routes/crmRoutes.js:769-793` ejecutó `ALTER TABLE` para
  `email_campaigns.image_url`.
- Segmentos y analítica tenían middleware ES-02 parcial
  (`src/routes/crmRoutes.js:14-33`).
- `src/db/functions/provision_business_tenant.sql:3218-3245` provisiona
  segmentos y campañas.

### Empleados, nómina y asistencia

- `src/routes/employeesRoutes.js:10-20` ya aplicaba
  `employees.manage` a toda la ruta.
- `src/routes/payrollRoutes.js:56-89` creó/alteró tablas de nómina bajo demanda.
- `src/routes/attendanceRoutes.js:7-20` aplicaba permisos de asistencia solo a
  GET/POST; horarios ya tiene acciones granulares en
  `src/routes/hoursRouter.js:8-21`.
- `src/db/functions/provision_business_tenant.sql:3072-3098` provisiona
  `worked_hours` y `attendance_records`.
- `src/db/functions/provision_business_tenant.sql:3145-3184` provisiona nómina
  y detalles.

## Cambios aplicados

### P2-13 — Cobros legacy

- `POST /api/accounting-receivable/receivable/:id/register-payment` ya delegaba
  en CT-01A.
- `addPaymentToReceivable` ahora delega cada entrada de pago a
  `registerPayment(..., client)` y ya no inserta `receivable_payments` ni
  actualiza manualmente `paid_amount/balance`.
- Se conserva compatibilidad con pago simple y desglose mixto.
- Cada entrada recibe una key derivada del Idempotency-Key o de la operación
  legacy.
- Las rutas de cuentas por cobrar ahora usan permisos
  `accounting.receivable` read/create/update/delete.

### P2-10 — Gastos

- `/api/expenses` y `/api/expense-categories` permanecen como puntos activos.
- Se eliminaron las rutas duplicadas de gastos y categorías de
  `src/routes/purchasesRouter.js`.
- `src/routes/purchasesRouter.js` conserva solo órdenes de compra legacy.
- `src/routes/expenses.js` aplica `accounting.expenses` por método.
- Categorías aplican read/create/update/delete en
  `src/routes/expensesCategoriesRoutes.js`.
- Create/update/delete gasto usan `runInTransaction`, evento post-COMMIT y
  `eventId`.
- Se eliminó creación bajo demanda de `expenses` y categorías.

### P2-14 — CRM

- Segmentos y analítica continúan usando `crm.segments`/`crm.analytics`.
- Campañas usan `crm.email`.
- `crm_custom_segments` ya no se crea bajo demanda; se valida que exista en el
  provisioner.
- Se retiraron ALTER TABLE de campañas.
- Las estadísticas CRM usan órdenes POS pagadas y pueden acotarse por sucursal
  mediante `branch_id`.
- No se creó una segunda tabla financiera; ventas/cobros siguen siendo fuentes
  POS/CT-01A.

### Empleados, nómina y asistencia

- Empleados continúa protegido por `employees.manage`.
- Nómina usa `employees.payroll` con read/create/update/delete.
- Asistencia usa `employees.attendance`; horarios también usan
  `employees.attendance` con acciones granulares.
- Nómina ahora verifica tablas provisionadas con `to_regclass` y rechaza 409 si
  faltan; no ejecuta CREATE/ALTER.
- CRM también verifica tabla provisionada y rechaza 409 si falta.
- Horarios usan `employee_id`, el nombre real previsto por el provisioner,
  conservando `collaborator_id` solo como compatibilidad de entrada.

## Estructuras provisionadas verificadas

- `expense_categories` y `expenses`
  `src/db/functions/provision_business_tenant.sql:2744-2770`.
- `worked_hours` y `attendance_records`
  `src/db/functions/provision_business_tenant.sql:3072-3100`.
- `employee_payrolls` y `employee_payroll_details`
  `src/db/functions/provision_business_tenant.sql:3145-3184`.
- `crm_custom_segments` y `email_campaigns`
  `src/db/functions/provision_business_tenant.sql:3218-3245`.

## Archivos modificados

- `src/controllers/accountingReceivable.js`
- `src/routes/accountingReceivable.js`
- `src/routes/expenses.js`
- `src/routes/expensesCategoriesRoutes.js`
- `src/routes/purchasesRouter.js`
- `src/controllers/expenseController.js`
- `src/routes/payrollRoutes.js`
- `src/routes/crmRoutes.js`
- `src/routes/employeesRoutes.js`
- `src/routes/attendanceRoutes.js`
- `src/routes/hoursRouter.js`
- `test/ct01b-legacy.test.js`

## Decisiones ❓

1. `/api/purchases` conserva rutas legacy genéricas de compra que no forman parte
   de COMP-REC-01. Solo se retiraron gastos/categorías duplicados.
2. La ruta `hoursRouter` mantenía `collaborator_id`; el contrato real usado por
   el provisioner es `employee_id`. Se acepta ambos temporalmente.
3. CRM puede acotar POS por sucursal, pero los endpoints de analítica aún usan
   distintas fuentes fiscales en `getDataSource`. Falta fijar una única
   definición de venta autorizada para cada reporte.
4. Nómina/asistencia están protegidas por features existentes, pero no se hizo
   una validación adicional de roles para separar solicitante/aprobador/ejecutor
   en pagos sensibles.

## Validación ejecutada

```text
node --test test/ct01b-legacy.test.js test/receivable-service.test.js test/permissions.test.js
14 tests passed, 0 failed
```

También pasaron `node --check` en rutas/controlador modificados y
`git diff --check`. No se ejecutó SQL, migración, build ni acceso real a BD.

## Checklist runtime

- [ ] Cobrar una cuenta por receivable legacy y verificar un pago único en CT-01A.
- [ ] Repetir el cobro con misma key/payload: no duplicar pago.
- [ ] Cambiar monto/pago con misma key: debe responder 409.
- [ ] Usar `/api/expenses` y `/api/expense-categories`, no rutas duplicadas bajo
  `/api/purchases/*`.
- [ ] Crear/editar/eliminar gasto y verificar evento post-COMMIT con `eventId`.
- [ ] Crear segmentación CRM y campaña sin tablas bajo demanda.
- [ ] Filtrar analítica CRM por sucursal y comprobar ventas pagadas de POS.
- [ ] Crear y generar nómina solo si las tablas provisionadas existen.
- [ ] Registrar asistencia y horas usando `employee_id` real.
- [ ] Verificar permisos `employees.manage`, `employees.payroll`,
  `employees.attendance`, `crm.*`, `accounting.expenses` y
  `accounting.receivable`.
