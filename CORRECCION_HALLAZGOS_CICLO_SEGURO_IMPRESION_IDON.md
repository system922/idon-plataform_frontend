# Corrección de hallazgos del ciclo seguro de impresión — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Hallazgos originales

- IMP-001: consumer_id no estaba autorizado.
- IMP-002: ambiguous no tenía resolución controlada.
- IMP-003: confirmación no identificaba intento suficiente.
- IMP-004: localStorage no autorizaba identidad.
- IMP-005: operaciones sin tabla de intentos.
- IMP-006: política incompleta de failed/retry.
- IMP-007: concurrencia dependía parcialmente de cola local.

## 2. Correcciones realizadas

### IMP-001 — Estaciones autorizadas

Se agregó `print_consumers` y endpoints de registro/revocación.

El backend valida:

- usuario autenticado;
- consumer registrado;
- usuario propietario;
- sucursal;
- punto de emisión;
- estación activa.

La estación se identifica por ID persistido en localStorage, pero ese ID no reemplaza la autorización backend.

### IMP-002 — Resolución de ambiguos

Se agregaron:

- consulta de órdenes ambiguas para roles admin/owner;
- resolución como impresa;
- resolución autorizada para reimpresión.

Las resoluciones se registran en `print_resolutions`.

No se permite reimpresión automática.

### IMP-003 — Confirmación por intento

Las rutas y operaciones incluyen:

- order ID;
- attempt ID;
- claim token;
- consumer;
- scope.

Se creó `print_attempts` y `print_attempt_id` en `pos_orders`.

### IMP-004 — Frontend

`useAutoPrint`:

- registra la estación cuando no existe;
- usa el ID registrado;
- limpia la referencia al cambiar usuario/contexto;
- no usa localStorage como prueba de autorización.

### IMP-005 — Trazabilidad

Se creó `print_attempts` con:

- orden;
- consumer;
- token;
- estado;
- número;
- fechas;
- error.

### IMP-006 — Política de fallos

Se conserva el límite de 3 reintentos. `failed` y `retry_pending` están definidos, y `ambiguous` no vuelve automáticamente a cola.

### IMP-007 — Concurrencia

La reclamación y estados activos están protegidos por PostgreSQL y índices parciales. Se mantiene deduplicación React.

## 3. Archivos modificados

Backend:

- `src/services/orderPrintService.js`
- `src/routes/ordenes.js`
- `src/db/migrations/tenant/core/00021-corrective-safe-order-printing.sql`
- `src/db/functions/provision_business_tenant.sql`

Frontend:

- `src/hooks/useAutoPrint.js`

Pruebas:

- `test/order-print-service.test.js`
- `test/order-print-integration.test.js`
- `src/hooks/useAutoPrint.test.js`

## 4. Migración aplicada

Base:

- `neondb`
- `tenant_prueba_final`

Ledger:

- `core_00021-corrective-safe-order-printing`

Objetos agregados:

- `print_consumers`;
- `print_attempts`;
- `print_resolutions`;
- `pos_orders.print_attempt_id`.

No se modificaron otros tenants.

## 5. Identidad autorizada

Registro:

- `POST /ordenes/print-consumers/register`

Revocación:

- `POST /ordenes/print-consumers/:consumerId/revoke`

El consumer no es secreto permanente. El backend valida identidad y contexto.

## 6. Confirmación perdida

Si QZ devuelve éxito y falla la confirmación HTTP:

- el frontend reintenta confirmación del mismo intento;
- no crea una reclamación nueva;
- no declara impresión local;
- no informa automáticamente un fallo que contradiga QZ.

Si agotado, el estado puede permanecer en impresión hasta vencimiento/ambiguo según backend.

## 7. Pruebas

Backend unitarias:

- 6 aprobadas.

Backend integración tenant:

- 5 aprobadas.

Frontend:

- 8 aprobadas.

No se ejecutaron pruebas físicas ni concurrencia real multiinstancia.

## 8. Limitaciones

- El provisioner no se ejecutó.
- No se validó su ejecución completa contra un nuevo tenant.
- No se verificó hardware.
- No se ejecutó concurrencia real de varias instancias.
- No se declaró aptitud física.

## 9. Reversión

La reversión requiere:

- eliminar resoluciónes;
- eliminar intentos;
- eliminar estaciones;
- eliminar `pos_orders.print_attempt_id`;
- retirar ledger si se decide reversión completa.

No se ejecutó reversión.

## 10. Restricciones

- no se modificaron otros tenants;
- no se ejecutó el provisioner sobre tenants existentes;
- no se modificaron módulos tributarios o financieros;
- no se accedió a producción;
- no se realizaron operaciones Git;
- no se instaló dependencias;
- no se realizó hardware.

## 11. Veredicto

**CORRECCIONES PARCIALES — REQUIERE MÁS TRABAJO**

La identidad, intentos y resolución tienen una implementación inicial, pero quedan pendientes:

- equivalencia provisioner validada;
- resolución y estaciones probadas end-to-end;
- concurrencia real;
- hardware;
- validación independiente.
