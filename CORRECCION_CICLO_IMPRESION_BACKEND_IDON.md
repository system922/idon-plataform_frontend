# Corrección del ciclo de reclamación, impresión y confirmación — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Dictamen

**DETENIDO ANTES DE MODIFICAR CÓDIGO**

No se pudo implementar una separación segura de reclamación y confirmación sin modificar:

- el esquema de base de datos, o
- el frontend actual.

La modificación backend propuesta no sería compatible con el flujo actual de `useAutoPrint.js`.

Se preservó el comportamiento existente y no se modificaron archivos de código.

## 2. Diagnóstico del comportamiento anterior

Archivos inspeccionados:

- `src/routes/ordenes.js`
- `src/db/functions/provision_business_tenant.sql`
- `src/hooks/useAutoPrint.js`
- `src/services/socketManager.js`
- `src/services/usePrinterService.js`

### 2.1 Momento actual de `printed`

`POST /api/ordenes/mark-printed` ejecuta:

```sql
UPDATE ... pos_orders
SET printed = TRUE
WHERE id = ANY($1::uuid[]) AND printed = FALSE
```

La ruta marca `printed = TRUE` en la misma operación que sirve como reclamación.

Consecuencia:

- reclamar una orden equivale a marcarla como impresa;
- el frontend no informa una confirmación posterior;
- una falla de QZ Tray puede dejar la orden marcada como impresa;
- la orden no se recupera por `/ordenes/unprinted`.

### 2.2 `/ordenes/unprinted`

La ruta devuelve:

```sql
o.printed = FALSE
```

Por tanto:

- una orden reclamada ya no aparece;
- no existe una recuperación por reclamación vencida;
- no existe una recuperación por falla;
- no existe estado persistente de “reclamada”.

### 2.3 Contrato frontend actual

`useAutoPrint.js`:

1. llama a `/ordenes/mark-printed`;
2. usa `claimed_ids`;
3. carga el detalle si falta;
4. ejecuta `print()`;
5. no llama a una ruta de confirmación.

El frontend no envía:

- identificador del consumidor;
- token de reclamación;
- confirmación de éxito;
- confirmación de fallo.

No existe una operación disponible para que el backend conozca el resultado de QZ Tray.

## 3. Campos existentes encontrados

El provisioner contiene:

- `printed_at TIMESTAMP`;
- `printed BOOLEAN NOT NULL DEFAULT FALSE`.

No se encontró uso de `printed_at` en las rutas de impresión.

Limitaciones:

- `printed_at` no contiene identidad del consumidor;
- no contiene token de reclamación;
- no contiene vencimiento de reclamación;
- no existe campo de propietario de impresión;
- no existe campo de estado `pending/claimed/confirmed/failed`;
- no se verificó que `printed_at` exista en todos los tenants existentes;
- la ruta actual solo garantiza `printed` mediante `ALTER TABLE`.

No se consultaron bases de datos, por lo que no se pudo certificar la estructura real de tenants existentes.

## 4. Por qué no se puede aplicar una solución segura con el esquema actual

### 4.1 Sin propietario persistente

Una reclamación atomizada podría usar `printed_at` como timestamp, pero:

- una segunda PC no tendría identidad persistente;
- una confirmación no podría demostrar que corresponde al consumidor que reclamó;
- una PC distinta podría confirmar una reclamación ajena;
- una reclamación antigua podría invalidar una reclamación nueva.

### 4.2 Sin token de reclamación

El frontend actual no recibe un token.

Una confirmación basada solo en `order_id` no puede demostrar:

- qué PC reclamó;
- qué sucursal reclamó;
- qué punto de emisión reclamó;
- qué intento de reclamación se confirmó.

### 4.3 Sin confirmación frontend

Aunque el backend agregara:

- `/ordenes/claim`;
- `/ordenes/confirm-printed`;
- `/ordenes/fail-printed`;

el frontend actual no llamaría la confirmación.

El backend seguiría sin saber si QZ Tray imprimió correctamente.

### 4.4 Sin garantía exactamente una vez

Si se pierde la comunicación después de que QZ recibe el trabajo:

- el backend no puede saber si el papel fue imprimido;
- recuperar la orden puede provocar una segunda impresión;
- marcar la orden como impresa sin confirmación puede perderla.

No existe una confirmación física de extremo a extremo en la arquitectura actual.

## 5. Propuesta segura pendiente de autorización

### 5.1 Cambio de esquema requerido

Se necesita persistir, como mínimo:

- consumidor de impresión;
- token o nonce de reclamación;
- timestamp de reclamación;
- timestamp de confirmación;
- estado de impresión;
- contexto de negocio, sucursal y punto de emisión.

La modificación debe aplicarse mediante migración autorizada y validada en todos los tenants.

No se creó ni ejecutó migración.

### 5.2 Cambio frontend requerido

`useAutoPrint.js` debe:

1. reclamar una orden;
2. recibir el token de reclamación;
3. ejecutar QZ Tray;
4. confirmar éxito o informar fallo;
5. conservar la orden si el backend no recibe la confirmación.

Este cambio está fuera del alcance backend solicitado.

### 5.3 Flujo backend objetivo

1. `/ordenes/unprinted` devuelve:
   - pendientes;
   - reclamaciones vencidas;
   - fallos recuperables.
2. `/ordenes/claim` crea una reclamación atomizada.
3. `/ordenes/confirm-printed` confirma únicamente el token correcto.
4. `/ordenes/fail-printed` libera la orden para recuperación.
5. `printed = TRUE` se usa solo después de confirmación exitosa.

No se implementó este flujo.

## 6. Archivos inspeccionados

- `src/routes/ordenes.js`
- `src/db/functions/provision_business_tenant.sql`
- `src/hooks/useAutoPrint.js`
- `src/services/socketManager.js`
- `src/services/usePrinterService.js`

## 7. Archivos modificados

Ninguno.

No se modificó código backend ni frontend.

## 8. Pruebas ejecutadas

No se ejecutaron pruebas de código porque no se realizó modificación.

No se ejecutó:

- SQL;
- migraciones;
- acceso a producción;
- operaciones Git;
- instalación;
- build;
- prueba de impresora física.

## 9. Riesgos que permanecen

- Una reclamación sigue marcando la orden como impresa.
- Una falla de QZ puede perder la orden.
- Una desconexión puede impedir recuperación.
- Dos PCs pueden compartir el mismo comportamiento de reclamación.
- No existe confirmación de éxito desde el frontend.
- No existe garantía exactamente una vez.

## 10. Cambios que necesitan autorización adicional

1. Migración para persistir propietario, token y estado de impresión.
2. Validación de todos los tenants existentes.
3. Cambio de `useAutoPrint.js` para confirmar éxito/fallo.
4. Contratos nuevos o adaptados de reclamación y confirmación.
5. Prueba real con varias PCs y QZ Tray.

## 11. Confirmación de restricciones

Se respetaron las restricciones:

- no se ejecutó SQL;
- no se consultaron bases de datos;
- no se modificaron tablas;
- no se ejecutaron migraciones;
- no se modificó el provisioner;
- no se accedió a producción;
- no se realizaron operaciones Git;
- no se instalaron dependencias;
- no se modificaron módulos tributarios;
- no se modificaron procesos financieros;
- no se modificó el frontend.

## 12. Próximo paso seguro

Antes de implementar, autorizar:

1. una migración de esquema segura;
2. una modificación mínima de `useAutoPrint.js`;
3. pruebas unitarias aisladas;
4. prueba controlada con varias PCs y QZ Tray.

Sin esa autorización, la opción segura es conservar el comportamiento actual.
