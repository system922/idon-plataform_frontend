# TEST-01 — Matriz consolidada de pruebas

## Resultado de ejecución local

Ejecutado:

```text
npm test
tests: 96
pasadas: 93
fallidas: 0
omitidas: 3
duration_ms: 5580.2954
```

Las 3 omitidas son integración real de inventario/warehouse/migración y requieren
`INVENTORY_TEST_DATABASE_URL` apuntando a una base PostgreSQL local cuyo nombre
sea `inventory_test_*`:

- Ledger stock, rollback y concurrencia.
- Migraciones tenant idempotentes y warehouse structures.
- Workflows HTTP API con tenant aislado.

Chequeo estático backend:

```text
node --check: 314/314 archivos pasados
errores: 0
```

Import activo:

- `node -e "import('./src/app.js')"` terminó con `APP_IMPORT_OK`.
- No se encontraron imports activos a archivos `copy` desde `app.js`.

## Matriz unitarias existentes

| Etapa | Cobertura | Evidencia | Estado |
|---|---|---|---|
| ES-01/02/03/04 | tenant, permisos, auth refresh, sockets | `test/auth-refresh-context.test.js`, `test/branch-context.test.js`, `test/permissions.test.js`, `test/socket-auth.test.js`, `test/tenant-context.test.js` | ✅ |
| INV-01 | stock por ubicación, stock negativo, CENTRAL, transferencias mock | `test/inventory-stock-location.test.js` | ✅ |
| CAJA-01 | sesión/caja, roster/consolidación mock | `test/cash-journal-context.test.js` | ✅ |
| CT-01A | deuda, pagos parciales/finales, sobrepago, idempotencia | `test/receivable-service.test.js` | ✅ |
| POS-01 | ventas, pagos y crédito mock | `test/sale-service.test.js` | ✅ |
| COMP/REC-01 | cliente dedicado, CENTRAL, cantidades, proveedor, idempotencia | `test/purchase-validation.test.js` | ✅ |
| FAC-01 | NC, excedente/saldo, stock físico, reembolsos | `test/credit-note-service.test.js` | ✅ |
| AGUA-01 | stock/bodega, retorno ajeno/inactivo, CT-01A y caja | `test/water-agua.test.js` | ✅ |
| CT-01B | cobro legacy, gastos duplicados, permisos CRM/empleados/DDL | `test/ct01b-legacy.test.js` | ✅ |
| RT-01 | catálogo, dependientes, transferencia/cierre/recepción | `test/realtime-catalog.test.js` | ✅ |
| Migración/warehouse | suite real PostgreSQL loopback | `test/inventory-stock.integration.test.js`, `test/tenant-migrations.test.js`, `test/warehouse-migrations.integration.test.js`, `test/warehouse-workflows.e2e.test.js` | ⏭️ |

## Integración staging requerida

| Área | Preparación | Resultado esperado |
|---|---|---|
| ET aprovisionamiento | Crear tenant nuevo con módulos; reejecutar provisioner | Sin datos parciales ni duplicados |
| ES-01/02/04 | Login owner/admin/cashier, refresh/revocación | Permisos y contexto correctos |
| ES-03 | Conectar sockets business/branch/cash | Solo rooms autorizadas |
| INV-01 | Alta de bodegas, stock por ubicación | Aggregado reconciliado |
| CAJA-01 | Apertura/cierres concurrentes | Última caja consolida una vez |
| CT-01A | Cuenta y cobros reales | Saldo igual a monto-pagos-NC |
| POS-01 | Venta doble, crédito/mixto | Una orden por idempotency key |
| COMP/REC-01 | Compra y recepción | Stock CENTRAL sin duplicar |
| FAC-01 | NC, aplicación y reembolso | No stock por NC |
| AGUA-01 | Entrega, retorno, cobro | Bodega/sucursal correcta |
| RT-01 | Eventos, reconexión y cambio contexto | Refetch autorizado, dedupe |

## Seguridad

| Caso | Método | Resultado esperado |
|---|---|---|
| Cross-tenant | Cambiar schema/business entre requests | 403/404 sin datos ajenos |
| Cross-branch | Caja/bodega/punto de otra sucursal | 403 |
| Cross-cash | Sesión cerrada o punto ajeno | 409/403 |
| Permisos 403 | Sin feature/acción ES-02 | 403 |
| Revocaciones | Usuario revocado/desactivado | Socket desconecta y API rechaza |
| SQL activo | Probar tenant nuevo con módulos parciales | Solo estructuras requeridas |

## Concurrencia

| Caso | Ejecución | Resultado |
|---|---|---|
| POS doble envío | Dos POST con misma key | Una venta, 200/201 idempotente |
| Cierres simultáneos | Dos sesiones cierran última simultáneamente | Una consolidación |
| Reintento cierre fallido | Repetir same journey/idempotency | Resultado previo, sin stock duplicado |
| Transferencia concurrente | Dos transferencias con mismo request | Una finalización |
| Cobro concurrente | Dos cobros sobre mismo saldo | Sumatoria no supera deuda |
| NC concurrente | Dos aplicaciones same key | Una aplicación |
| Recepción concurrente | Dos recibos same key | Una recepción |

## Realtime

| Caso | Resultado |
|---|---|
| Evento duplicado same eventId | Sin refetch ni cambio contador |
| Reconexión | Refetch completo autorizado |
| Cambio negocio/sucursal/caja | Socket anterior cerrado y nuevo room |
| Evento post-COMMIT | UI cambia solo después de commit confirmado |
| Operación propia HTTP error | No actualiza UI optimista |

## Aprovisionamiento

| Caso | Resultado |
|---|---|
| Negocio nuevo sin módulos | Solo estructuras base |
| Negocio con pos/purchases/inventory/accounting/activos_retornables | Todas estructuras activas |
| Reejecución | Idempotente |
| Warehouses | Una CENTRAL activa, tipos válidos |
| Roles | owner/admin, cashier si módulo POS |
| Settings | USD, America/Guayaquil, es-EC, tax_rate 15 |

## Flujos E2E críticos

1. Registro -> aprobación -> aprovisionamiento -> login -> caja -> venta ->
   inventario -> factura -> reporte.
2. Compra -> recepción a CENTRAL -> stock/ledger -> reportes.
3. Venta crédito -> cartera -> pago parcial -> pago final.
4. Factura -> NC -> deuda/saldo a favor -> reembolso independiente.
5. Cierre roster congelado -> última caja -> una consolidación; fallo/reintento.
6. Agua -> stock sucursal/bodega -> devolución válida -> cobro CT-01A.
7. SRI/PayPhone -> timeout/reintento/idempotencia, sin doble cobro o NC.

## Evidencia de inspección

- Suite/package: `src/db/migrate.js`, `package.json:6-13`.
- Provisioner: `src/db/functions/provision_business_tenant.sql:1318-1472`.
- Warehouse/CENTRAL: `src/db/functions/provision_business_tenant.sql:444-479`.
- Caja: `src/db/functions/provision_business_tenant.sql:1318-1472`.
- Settings/roles: `src/db/functions/provision_business_tenant.sql:3880-4020`.
- app imports activos: `src/app.js:45-100,221-249`.
