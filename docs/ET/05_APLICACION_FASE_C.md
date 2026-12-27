# ET — Fase C: aplicación de seeds mínimos

## Alcance

Se modificó únicamente la sección `DATOS INICIALES` de `src/db/functions/provision_business_tenant.sql`, después del seed de `business_profile` y antes de `tenant_provisioning_manifest`. No se ejecutó SQL ni se consultó/modificó la base de datos. El archivo SQL documenta el DDL/DML de aprovisionamiento estático; la comprobación realizada fue léxica, no runtime.

Antes de aplicar, la búsqueda del provisioner no encontró inserciones en `%I.roles` ni `%I.settings`; por eso no se duplicaron seeds existentes.

## 1. Tax rate: evidencia y valor

La ruta `src/routes/posSettings.js:63-66` consulta `iva_rate`, `vat_rate`, `iva_percentage` y `tax_rate`. En `:79-80`, calcula `rate = s.iva_rate ?? s.vat_rate ?? s.tax_rate ?? 15` y normaliza con `rate > 1 ? rate / 100 : rate`; la respuesta usa la tasa normalizada y calcula `iva_percentage` (`:82-85`).

Por tanto, el seed usa `tax_rate='15'` (guardado como texto en `settings.value`). Con ese valor, el endpoint devuelve `vat_rate=0.15`, `iva_rate=0.15` e `iva_percentage=15`. `tax_rate_default` no se siembra.

## 2. Diff exacto aplicado

**Contexto anterior:**

```sql
  EXECUTE format(
    'INSERT INTO %I.business_profile (id, legal_name) VALUES (1, %L) ON CONFLICT DO NOTHING',
    p_schema_name, v_request.business_name);

  EXECUTE format('
    CREATE TABLE %I.tenant_provisioning_manifest (
```

**Bloque agregado, líneas 3879-4023:**

```sql
  EXECUTE format('
    INSERT INTO %I.settings (key, value)
    VALUES
      (''business_currency'', ''USD''),
      (''business_timezone'', ''America/Guayaquil''),
      (''business_locale'', ''es-EC''),
      (''tax_rate'', ''15'')
    ON CONFLICT (key) DO NOTHING',
    p_schema_name);

  -- DEUDA TÉCNICA: el modelo actual (features por módulo, sin acciones CRUD)
  -- otorga canCreate/canEdit=true por defecto en navigationService.
  -- La granularidad read/create/update/delete se implementa en ES-02
  -- del PLAN MAESTRO.

  EXECUTE format($role_seed$
    INSERT INTO %I.roles (name, description, permissions)
    SELECT $2, $3,
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'modulo', module_permissions.module_id,
            'features', module_permissions.feature_ids
          ) ORDER BY module_permissions.module_id
        )
        FROM (
          SELECT bm.module_id,
            COALESCE(
              jsonb_agg(f.id ORDER BY f.code) FILTER (WHERE f.id IS NOT NULL),
              '[]'::jsonb
            ) AS feature_ids
          FROM public.business_modules bm
          LEFT JOIN public.business_features bf
            ON bf.business_id = bm.business_id
           AND bf.is_active IS TRUE
          LEFT JOIN public.features f
            ON f.id = bf.feature_id
           AND f.module_id = bm.module_id
           AND f.is_active IS TRUE
           AND ($4::text[] IS NULL OR f.code = ANY($4::text[]))
           AND ($5::text[] IS NULL OR f.code <> ALL($5::text[]))
          WHERE bm.business_id = $1
            AND bm.is_active IS TRUE
          GROUP BY bm.module_id
        ) AS module_permissions
      ), '[]'::jsonb)
    WHERE EXISTS (
      SELECT 1 FROM public.business_modules bm
      WHERE bm.business_id = $1 AND bm.is_active IS TRUE
    )
    ON CONFLICT (name) DO NOTHING
  $role_seed$, p_schema_name)
  USING v_request.provisioned_business_id,
        'owner',
        'Acceso total al negocio',
        NULL::text[],
        NULL::text[];

  EXECUTE format($role_seed$
    INSERT INTO %I.roles (name, description, permissions)
    SELECT $2, $3,
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'modulo', module_permissions.module_id,
            'features', module_permissions.feature_ids
          ) ORDER BY module_permissions.module_id
        )
        FROM (
          SELECT bm.module_id,
            COALESCE(
              jsonb_agg(f.id ORDER BY f.code) FILTER (WHERE f.id IS NOT NULL),
              '[]'::jsonb
            ) AS feature_ids
          FROM public.business_modules bm
          LEFT JOIN public.business_features bf
            ON bf.business_id = bm.business_id
           AND bf.is_active IS TRUE
          LEFT JOIN public.features f
            ON f.id = bf.feature_id
           AND f.module_id = bm.module_id
           AND f.is_active IS TRUE
           AND ($4::text[] IS NULL OR f.code = ANY($4::text[]))
           AND ($5::text[] IS NULL OR f.code <> ALL($5::text[]))
          WHERE bm.business_id = $1
            AND bm.is_active IS TRUE
          GROUP BY bm.module_id
        ) AS module_permissions
      ), '[]'::jsonb)
    WHERE EXISTS (
      SELECT 1 FROM public.business_modules bm
      WHERE bm.business_id = $1 AND bm.is_active IS TRUE
    )
    ON CONFLICT (name) DO NOTHING
  $role_seed$, p_schema_name)
  USING v_request.provisioned_business_id,
        'admin',
        'Gestión operativa',
        NULL::text[],
        ARRAY['core.users', 'core.roles']::text[];

  IF ANY_MATCH(v_modules, 'pos') THEN
    EXECUTE format($role_seed$
      INSERT INTO %I.roles (name, description, permissions)
      SELECT $2, $3,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'modulo', module_permissions.module_id,
              'features', module_permissions.feature_ids
            ) ORDER BY module_permissions.module_id
          )
          FROM (
            SELECT bm.module_id,
              COALESCE(
                jsonb_agg(f.id ORDER BY f.code) FILTER (WHERE f.id IS NOT NULL),
                '[]'::jsonb
              ) AS feature_ids
            FROM public.business_modules bm
            LEFT JOIN public.business_features bf
              ON bf.business_id = bm.business_id
             AND bf.is_active IS TRUE
            LEFT JOIN public.features f
              ON f.id = bf.feature_id
             AND f.module_id = bm.module_id
             AND f.is_active IS TRUE
             AND ($4::text[] IS NULL OR f.code = ANY($4::text[]))
             AND ($5::text[] IS NULL OR f.code <> ALL($5::text[]))
            WHERE bm.business_id = $1
              AND bm.is_active IS TRUE
            GROUP BY bm.module_id
          ) AS module_permissions
        ), '[]'::jsonb)
      WHERE EXISTS (
        SELECT 1 FROM public.business_modules bm
        WHERE bm.business_id = $1 AND bm.is_active IS TRUE
      )
      ON CONFLICT (name) DO NOTHING
    $role_seed$, p_schema_name)
    USING v_request.provisioned_business_id,
          'cashier',
          'POS y caja',
          ARRAY['pos.sales', 'pos.cash_register', 'inventory.products', 'crm.customers']::text[],
          NULL::text[];
  END IF;
```

El separador en blanco anterior a `tenant_provisioning_manifest` también se conserva; el manifiesto comienza ahora en la línea 4025. El bloque de inserción se limita a módulos activos y funcionalidades activas para `v_request.provisioned_business_id`. El array `permissions` incluye una entrada por módulo activo, incluso si su lista de features está vacía; el `WHERE EXISTS` evita insertar un rol con array vacío si no hay módulos activos.

## 3. Seeds aplicados e idempotencia

- **Roles definidos:** 3 inserciones (`owner`, `admin`, `cashier`). `cashier` se inserta sólo si `v_modules` contiene `pos`.
- **Settings definidos:** 4 claves: `business_currency`, `business_timezone`, `business_locale`, `tax_rate`.
- **Permisos:** owner recibe las features activas de los módulos activos del negocio; admin excluye `core.users` y `core.roles`; cashier filtra por `pos.sales`, `pos.cash_register`, `inventory.products` y `crm.customers`.
- **No se asignan usuarios a roles** ni se crean productos, clientes, proveedores, sucursales, puntos de emisión, órdenes o datos comerciales.
- **Idempotencia:** settings usan `ON CONFLICT (key) DO NOTHING`; roles usan `ON CONFLICT (name) DO NOTHING`. Esto preserva valores o roles preexistentes con esos nombres.
- En un schema nuevo con módulos activos, se insertan owner y admin; cashier se agrega condicionalmente cuando POS está en la lista efectiva de módulos. No se afirma resultado runtime, porque no se ejecutó la función.

## 4. Verificación estática de sintaxis

- El escaneo léxico de todo el archivo pasó: paréntesis balanceados; comillas simples y delimitadores dollar-quoted cerrados.
- Los tres bloques dinámicos `$role_seed$` tienen un único `%I` para el schema y usan los parámetros `$1` a `$5` mediante `USING`.
- Se verificó que el bloque no tiene comas colgantes ni termina una lista de argumentos con coma. Las operaciones usan columnas existentes: `roles(name, description, permissions)` y `settings(key, value)`.
- Se revisó estáticamente la estructura `INSERT ... SELECT ... WHERE EXISTS ... ON CONFLICT`; no se ejecutó parser ni SQL en PostgreSQL. No se ejecutó `node --check`, ya que el archivo es SQL.

### Integridad del cambio

| Medición | Resultado |
|---|---:|
| Líneas antes | 3919 |
| Líneas después | 4065 |
| Líneas agregadas | 146 |
| Líneas eliminadas/sustituidas | 0 |
| Otras secciones modificadas | 0 |

Se reconstruyó en memoria el archivo previo retirando exclusivamente la sección insertada; el SHA-256 reconstruido coincide con el baseline previo a esta tarea (`2ACE00F3A746F672E3521628673B155669CF6AD8F617BCAF4B4C59A243814CB1`). SHA-256 actual: `E95F73716E529C2A14D59DEF030FAF65B51359FCEC79F00B01B1E49979934F56`.

## 5. Deuda técnica para ES-02

- Permisos CRUD granular pendientes: el JSON actual concede acceso por módulo/feature, no read/create/update/delete.
- Corregir la semántica de `permissions=[]`: actualmente `businessStatus.js` lo interpreta como ausencia de filtro; debe representar sin acceso.
- `navigationService` asigna `canCreate=true` y `canEdit=true` a cada feature visible. La lógica granular corresponde a ES-02 del PLAN MAESTRO.

## 6. Prueba propuesta en staging (no ejecutada)

Usar exclusivamente una base staging aislada y un negocio descartable. `npm run migrate:control-plane` ejecuta las migraciones control-plane y registra los `.sql` de `src/db/functions`, así que no debe apuntarse a producción.

```powershell
$env:DATABASE_URL = "<URL exclusiva de staging>"
npm run migrate:control-plane

curl.exe -X POST "$env:STAGING_API/api/admin/businesses/$env:BUSINESS_ID/provision" `
  -H "Authorization: Bearer $env:STAGING_ADMIN_TOKEN"
```

Con el schema resultante, verificar settings y que las tres entradas tengan permisos JSON no vacíos:

```powershell
psql $env:STAGING_DATABASE_URL -v ON_ERROR_STOP=1 -v tenant_schema="$env:TENANT_SCHEMA" -c 'SELECT key, value FROM :"tenant_schema".settings WHERE key IN (''business_currency'', ''business_timezone'', ''business_locale'', ''tax_rate'') ORDER BY key;'
psql $env:STAGING_DATABASE_URL -v ON_ERROR_STOP=1 -v tenant_schema="$env:TENANT_SCHEMA" -c 'SELECT name, jsonb_typeof(permissions), jsonb_array_length(permissions) AS module_entries FROM :"tenant_schema".roles WHERE name IN (''owner'', ''admin'', ''cashier'') ORDER BY name;'
```

Consultar `GET /api/settings/tax` para comprobar `vat_rate=0.15`, `iva_rate=0.15` e `iva_percentage=15`; probar un tenant con POS y otro sin POS para confirmar la condición del rol cashier. No ejecutar estos comandos contra producción. No se ejecutaron durante esta tarea.
