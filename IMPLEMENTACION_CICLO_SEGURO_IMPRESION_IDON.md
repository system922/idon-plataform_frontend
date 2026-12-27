# Implementación del ciclo seguro de impresión — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Diagnóstico inicial

El flujo anterior hacía que `POST /ordenes/mark-printed` marcara `printed = TRUE`. El frontend no tenía una confirmación independiente y una falla de QZ podía dejar la orden marcada como impresa.

La base autorizada fue:

- base: `neondb`;
- host: Neon;
- esquema: `tenant_prueba_final`;
- negocio: `4e835f6f-f547-477a-8d11-9cb516516a15`.

La estructura real de `tenant_prueba_final.pos_orders` contenía `printed` y `printed_at`, pero no propietario, token, vencimiento ni estados de impresión.

## 2. Arquitectura nueva

Estados:

- `pending`;
- `claimed`;
- `printing`;
- `printed`;
- `failed`;
- `retry_pending`;
- `ambiguous`.

Flujo:

1. el frontend detecta una orden;
2. reclama por `/ordenes/mark-printed`;
3. recibe orden, token y vencimiento;
4. marca `/ordenes/mark-printing`;
5. ejecuta QZ;
6. confirma `/ordenes/confirm-printed` o informa `/ordenes/fail-printed`.

Reclamar no marca `printed = TRUE`.

## 3. Migración aplicada

Archivo:

- `src/db/migrations/tenant/core/00020-safe-order-printing.sql`

Migration ledger:

- `core_00020-safe-order-printing`

Verificación:

- aplicada únicamente a `tenant_prueba_final`;
- 23 órdenes históricas conservadas;
- todas las órdenes históricas `printed=true` quedaron `print_status='printed'`;
- ninguna fue convertida a pendiente.

La migración falló inicialmente por sintaxis del índice y fue revertida. Una corrección de nombre de índice permitió aplicar la migración en una segunda ejecución.

## 4. DDL aplicado

Columnas:

- `print_status VARCHAR(20) NOT NULL DEFAULT 'pending'`;
- `print_consumer_id UUID`;
- `print_claim_token UUID`;
- `print_claimed_at TIMESTAMPTZ`;
- `print_claim_expires_at TIMESTAMPTZ`;
- `print_printing_at TIMESTAMPTZ`;
- `print_failed_at TIMESTAMPTZ`;
- `print_retry_count INTEGER NOT NULL DEFAULT 0`;
- `print_last_error TEXT`.

Índices:

- único parcial de `print_claim_token`;
- índice de recuperación por estado, vencimiento, sucursal y punto.

Constraints:

- estados permitidos;
- reintentos no negativos;
- consistencia `print_status='printed'` con `printed`.

## 5. Provisioner

Se actualizó:

- `src/db/functions/provision_business_tenant.sql`.

Los nuevos tenants reciben las columnas, restricciones e índices equivalentes. No se ejecutó el provisioner sobre otros tenants.

## 6. Backend

Archivos:

- `src/services/orderPrintService.js`;
- `src/routes/ordenes.js`.

Operaciones:

- reclamo atomizado;
- transición a impresión;
- confirmación;
- fallo;
- recuperación de reclamaciones vencidas.

La reclamación usa persistencia PostgreSQL y no un bloqueo exclusivo en memoria.

## 7. Contratos API

Compatibilidad:

- `/ordenes/mark-printed` conserva respuesta con `claimed_ids`;
- agrega `claims` con token y vencimiento;
- requiere `consumer_id`.

Nuevas rutas:

- `/ordenes/mark-printing`;
- `/ordenes/confirm-printed`;
- `/ordenes/fail-printed`.

## 8. Frontend

Archivo:

- `src/hooks/useAutoPrint.js`.

El frontend:

- mantiene un consumidor estable;
- reclama;
- inicia impresión;
- confirma éxito;
- informa fallos;
- conserva deduplicación y polling adaptativo.

No se afirmó prueba física.

## 9. Pruebas

Backend unitarias:

- 6 pruebas aprobadas.

Backend integración en `tenant_prueba_final`:

- 5 pruebas aprobadas.

Frontend:

- 12 pruebas aprobadas.

No se afirmó concurrencia real entre varias instancias por las pruebas unitarias.

## 10. Riesgos residuales

- Si QZ envía el trabajo y la confirmación se pierde, el estado puede quedar ambiguo.
- No existe confirmación física de salida de papel.
- Una impresión enviada a QZ puede reimprimirse si se adopta una política ambigua automática.
- No se probó hardware real ni varias PCs reales.

## 11. Reversión

Reversión aplicada por estructura:

1. eliminar índices de impresión;
2. eliminar constraints;
3. eliminar columnas nuevas;
4. eliminar ledger de migración si se decide reversión completa.

La reversión no se ejecutó.

## 12. Restricciones

- no se modificaron otros tenants;
- no se ejecutó el provisioner sobre tenants existentes;
- no se modificaron módulos tributarios o financieros;
- no se accedió a producción;
- no se instalaron dependencias;
- no se ejecutó build.
