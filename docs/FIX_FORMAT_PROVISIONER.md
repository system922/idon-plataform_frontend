# Corrección de format() en el provisioner

## Archivo y bloque afectados

- Archivo: `C:\Users\JEFFERSON\idon-plataform_backend\src\db\functions\provision_business_tenant.sql`
- Bloque: bonificaciones de distribuidores de agua
- Línea exacta: 953
- Fragmento antes:

```sql
AND eligible_units % 100 = 0
```

- Fragmento después:

```sql
AND eligible_units %% 100 = 0
```

La línea pertenece a `EXECUTE format(' CREATE TABLE IF NOT EXISTS
%I.water_distributor_bonus_ledger ... CHECK (...)')` cerca de las líneas
920-960. El módulo activo `activos_retornables` alcanza este bloque durante el
aprovisionamiento.

## Causa

PostgreSQL interpreta el contenido de una cadena usada con `format()` mediante
los especificadores `%I`, `%L`, `%s` y `%%`.

`% 100` no es un especificador válido: el carácter de espacio aparece después
de `%`, por lo que PostgreSQL informa `unrecognized format() type specifier " "`
(SQLSTATE `42601`). Dentro de SQL generado para la tabla, el operador módulo sí
debe conservarse como `%`, por eso la cadena `format()` necesita el literal
escapado `%%`. PostgreSQL convierte `%%` en un `%` literal al ejecutar el
`format()`.

No era necesario cambiar tablas, columnas ni la lógica de bonificaciones.

## Verificación estática

Se extrajeron las cadenas de argumento de las 395 llamadas `format(...)` del
archivo y se validaron sus secuencias `%`.

Resultado:

```text
FORMAT_COUNT 395
INVALID_COUNT 0
```

Por lo tanto, no quedó otro `%` literal seguido de un especificador inválido
en cadenas pasadas a `format()`. También se revisaron los bloques `fifo_lots`,
`audit_logs`, compras/inventario, agua/POS, settings y seeds de roles.

Las apariciones `Tenant schema %` son placeholders válidos de `RAISE EXCEPTION`,
no cadenas de `format()`; no se modificaron.

## Corrección posterior: argumentos insuficientes

Se volvió a analizar las cadenas de los 395 `format(...)`. Después de contar
placeholders válidos (%I, %L, %s) y argumentos reales, se encontraron y
corregieron los siguientes desajustes:

### 1. Cierre de caja

- Línea exacta: `src/db/functions/provision_business_tenant.sql:1410`
- `EXECUTE format(' CREATE TABLE IF NOT EXISTS %I.cash_register_closing`
- Antes: 4 placeholders reales con 3 argumentos:

```sql
)' , p_schema_name, p_schema_name, p_schema_name);
```

- Después: se agregó el cuarto `p_schema_name`:

```sql
)' , p_schema_name, p_schema_name, p_schema_name, p_schema_name);
```

Los placeholders corresponden a `cash_register_closing`, `cash_register_journals`,
`branches` y `emission_points`.

### 2. Items de lote de producción

- Línea exacta: `src/db/functions/provision_business_tenant.sql:1929`
- `EXECUTE format(' CREATE TABLE IF NOT EXISTS %I.production_batch_items`
- Antes: 4 placeholders reales con 3 argumentos:

```sql
)' , p_schema_name, p_schema_name, p_schema_name);
```

- Después:

```sql
)' , p_schema_name, p_schema_name, p_schema_name, p_schema_name);
```

Los placeholders corresponden a `production_batch_items`,
`production_batches`, `raw_materials` y `recipes`.

### 3. Items de entrega de agua

- Línea exacta: `src/db/functions/provision_business_tenant.sql:872`
- `EXECUTE format(' CREATE TABLE IF NOT EXISTS %I.water_distribution_delivery_items`
- Antes: 4 placeholders reales con 3 argumentos:

```sql
)' , p_schema_name, p_schema_name, p_schema_name);
```

- Después:

```sql
)' , p_schema_name, p_schema_name, p_schema_name, p_schema_name);
```

Los placeholders corresponden a `water_distribution_delivery_items`,
`water_distribution_route_deliveries`, `products` y `water_containers`.

## Limpieza de argumentos extra accidentales

Para completar el chequeo exacto placeholder/argumento también se quitaron
argumentos extra que no tenían placeholders reales:

| Línea | Bloque | Antes | Después |
|---|---|---|---|
| 444 | warehouses | 4 argumentos | 2 argumentos |
| 623 | user_branch_assignments | 4 argumentos | 3 argumentos |
| 1915 | production_batches | 5 argumentos | 4 argumentos |
| 2037 | raw_materials | 3 argumentos | 2 argumentos |

No se cambió ninguna tabla, columna, FK, índice ni lógica de negocio.

## Verificación final

Resultado de la verificación exacta de placeholders vs argumentos:

```text
FORMAT_COUNT 395
MISMATCH_COUNT 0
```

Resultado de la verificación de especificadores/literales `%`:

```text
FORMAT_COUNT 395
INVALID_PERCENT_COUNT 0
```

## Corrección posterior: `"char" || text`

La función de fingerprint de esquema combinaba el literal de prefijo con
`c.relkind`, una columna de PostgreSQL de tipo interno `"char"`:

- Línea exacta: `src/db/functions/provision_business_tenant.sql:205`
- Antes:

```sql
SELECT 'relation|' || c.relname || '|' || c.relkind AS definition
```

- Después:

```sql
SELECT 'relation|' || c.relname || '|' || c.relkind::text AS definition
```

El operador `||` tenía como operandos `text` y `"char"` y PostgreSQL no podía
resolver de forma única qué operador usar. El cast convierte `relkind` a `text`
antes de concatenarlo, sin modificar el tipo de catálogo ni la lógica del
fingerprint.

Se revisaron todas las concatenaciones `||` del provisioner y las columnas
catálogo internas conocidas:

- `relkind`
- `contype`
- `prokind`
- `attidentity`
- `attgenerated`

Solo `c.relkind` participaba en una concatenación. No quedó ninguna expresión
`text || "char"` o `"char" || text` sin cast explícito.

## Reintento de staging

1. Configurar únicamente una variable de staging:

```powershell
$env:DATABASE_URL="postgresql://<staging-user>:<staging-password>@<staging-host>/<staging-db>?sslmode=require"
```

2. Confirmar que el host no sea producción.

```powershell
node -e "const u=new URL(process.env.DATABASE_URL); console.log(u.hostname,u.pathname)"
```

3. Volver a aprovisionar el tenant de prueba mediante la ruta existente:

```http
POST /api/admin/businesses/:businessId/provision
Authorization: Bearer <staging-admin-token>
```

4. Reejecutar el provisionamiento una segunda vez y verificar idempotencia
   (sin duplicar tablas ni columnas).

5. Verificar el tenant con el script solo lectura de TEST-01:

```powershell
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -v schema=tenant_prueba_cafeteria `
  -f C:\Users\JEFFERSON\idon-plataform\docs\TEST-01\02_VERIFICACION_DB_STAGING.sql
```
