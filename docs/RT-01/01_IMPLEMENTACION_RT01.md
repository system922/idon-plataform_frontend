# RT-01 — Actualización automática

## Alcance y restricciones

Se centralizó el catálogo de invalidación, se corrigió el transporte Socket.IO,
se agregó dedupe por `eventId` y reconciliación en reconexión. También se
completaron emisiones post-COMMIT para operaciones clave. No se ejecutó SQL,
no se accedió a la base de datos y no se modificó el esquema.

## Evidencia de inspección

### Frontend

- `src/hooks/useRealtimeSync.js:1-78` escuchaba `data_changed`, pero:
  - pasaba el objeto Axios como URL de Socket.IO;
  - no emitía refetch al reconectar;
  - mantenía dedupe local;
  - no ampliaba dependientes del catálogo.
- `src/config/api.js:1-123,392-393` usa `sessionStorage` para token/contexto
  y exporta `API_BASE` nombrado además del cliente Axios por defecto.
- `src/context/SessionContext.js:1-100` conserva negocio, sucursal y punto
  en el provider y `sessionStorage`.
- `src/hooks/useBusinessNavigation.js:1-90` recarga navegación al cambiar
  negocio, pero no participa en dedupe Socket.IO.
- Se encontraron botones manuales `Actualizar datos` en páginas business,
  odontología, copias y páginas admin_idon.

### Backend

- `src/socket.js:268-300` ofrece rooms business/branch/emission point.
- Ya existían emisiones en recepciones, ventas, retail, inventario y gasto.
- Faltaban emisiones centralizadas consistentes para transferencia, cobro,
  caja/consolidación y dependientes.
- Las emisiones nuevas se colocan después de `COMMIT`.

## Catálogo central

Frontend:

- `src/config/realtimeCatalog.js`
- Operaciones: `receipt`, `sale`, `payment`, `close`, `transfer`, `expense`,
  `crm`, `employee`, `payroll`, `attendance`.
- Las dependencias amplían una entidad recibida antes de invalidar.

Backend:

- `src/config/realtimeCatalog.js`
- `emitRealtimeOperation` usa un único `eventId` y emite el mismo payload a
  business, branch y emission-point cuando corresponda.

Ejemplos:

- recepción: purchase_receipts, purchase_orders, inventory, movements,
  suppliers, reports;
- venta: sales, items, payments, cash, receivable, invoicing, reports,
  inventory;
- cobro: receivable, payments, cash, reports;
- cierre: cash, journal, inventory, reports;
- transferencia: stock, transfers, warehouse, inventory, reports;
- gasto/CRM/empleado: entidad primaria y dependientes relacionados.

## Cambios aplicados

### Frontend

- `useRealtimeSync` usa `API_BASE` como URL HTTP y deriva la origin removiendo
  el sufijo `/api`.
- Usa token vigente del contexto/sesión y negocio/sucursal/caja en auth.
- Reconecta al cambiar negocio, sucursal o punto de emisión.
- Dedupe central por `eventId` en `realtimeInvalidation`.
- El catálogo amplía entidades dependientes.
- `connect`, reconexión Socket.IO y evento `online` disparan reconciliación
  mediante los callbacks registrados.
- Se añadió `isConfirmedHttpSuccess()` para actualizar UI solo con 2xx.

### Backend

- Nuevo `emitRealtimeOperation` en `src/socket.js`.
- Recepciones: emisión catalogada `receipt/created`.
- Ventas: salesRouter, retail y posGeneral emiten `sale/created`.
- Transferencias: emisión catalogada post-COMMIT y en reintento idempotente.
- Cobros: accountingReceivable emite `payment/created` post-COMMIT.
- Cierre/consolidación: cashRegister emite `close/consolidated` o
  `close/failed`.

## Botones manuales

Se hicieron pruebas de presencia sobre el frontend:

- `src/pages/business`: 49 coincidencias en archivos business; parte corresponde
  a archivos `copy` y odontología.
- `src/pages/business/Odontologia`: excluido por regla.
- Archivos `copy`: excluidos.
- `src/pages/admin_idon` y `src/admin`: no se consideraron rutas copy/odontología
  para reemplazo masivo sin confirmar su activación.

Páginas con hook realtime confirmado:

- AccountingExpensesPage
- InventoryAdjustmentsPage
- InventoryCategoriesPage
- InventoryProductsPage
- OrdersHistoryPage
- CRMCustomersPage
- ExpensesHistory
- ReportsInventoryPage

El botón manual permanece pendiente en páginas que no tienen hook confirmado.
No se reemplazó odontología ni archivos copy.

## Diffs aplicados

Frontend:

- `src/hooks/useRealtimeSync.js`
- `src/config/realtimeCatalog.js`
- `src/services/realtimeInvalidation.js`

Backend:

- `src/socket.js`
- `src/config/realtimeCatalog.js`
- `src/routes/purchaseReceipts.js`
- `src/routes/salesRouter.js`
- `src/routes/retail.js`
- `src/routes/posGeneral.js`
- `src/routes/stockTransfers.js`
- `src/routes/cashRegister.js`
- `src/controllers/accountingReceivable.js`
- `test/realtime-catalog.test.js`

## Decisiones ❓

1. No se retiraron los 49+ botones manuales de una sola vez porque el workspace
   contiene archivos activos, odontología y copias sin una confirmación única
   del enrutador. Falta declarar el conjunto exacto activo 54-55.
2. La base `API_BASE` puede contener `/api`; el hook deriva origin. Debe validarse
   runtime si el despliegue expone Socket.IO en un origen distinto.
3. Algunas rutas siguen emitindo solo `entity`/sin dependientes. El catálogo
   frontend ampliará dependencias conocidas, pero no reemplaza auditoría backend
   de operaciones post-COMMIT pendientes.

## Validación

```text
node --test test/realtime-catalog.test.js test/receivable-service.test.js test/inventory-stock-location.test.js
16 tests passed, 0 failed
```

Se ejecutaron `node --check` en hooks, catálogos, servicios y rutas RT backend.
`git diff --check` pasó en los archivos objetivo. No se ejecutó SQL, migración,
build, ni acceso real a BD.

## Checklist runtime

- [ ] Operación propia recibe 2xx antes de actualizar UI.
- [ ] Operación remota recibida por Socket.IO recarga entidades dependientes.
- [ ] Evento con `eventId` repetido no recarga ni modifica contadores.
- [ ] Reconexión Socket.IO dispara refetch autorizado.
- [ ] Evento `online` reconcilia estado actual.
- [ ] Cambio de negocio/sucursal/caja desconecta y no conserva datos ajenos.
- [ ] Recepción actualiza receipt, order, inventory, movements, suppliers y reports.
- [ ] Venta actualiza sales, payments, cash, receivable, invoicing y reports.
- [ ] Cobro actualiza receivable/payments/cash/reports.
- [ ] Cierre actualiza cash/journal/inventory/reports.
- [ ] Odontología y archivos copy no fueron modificados.
