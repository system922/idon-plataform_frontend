# ET — Fase C: propuesta de seeds mínimos

## Alcance y dictamen estático

Este entregable propone seeds en el tenant nuevo; no modifica el provisioner ni ejecuta SQL. Las propuestas deben resolverse con las decisiones pendientes de la sección 7 antes de incorporarlas. El frontend no está incluido en el workspace disponible, por lo que su consumo de roles y settings es **NO VERIFICABLE ESTÁTICAMENTE**.

## 1. Estructura real de las tablas tenant

### `roles`

El `CREATE TABLE` del provisioner define exactamente:

| Columna | Tipo/propiedad |
|---|---|
| `id` | `SERIAL PRIMARY KEY` |
| `name` | `VARCHAR(50) NOT NULL UNIQUE` |
| `description` | `TEXT` |
| `permissions` | `JSONB DEFAULT '[]'::jsonb` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` |

Evidencia: `src/db/functions/provision_business_tenant.sql:363-372`.

No hay columnas `code`, `active`, `is_system` ni tabla separada de permisos. El nombre es la única columna disponible para identificar y hacer `ON CONFLICT` de un rol. La tabla `users` referencia `roles.id` mediante `role_id` (`provision_business_tenant.sql:375-388`).

### `settings`

El `CREATE TABLE` define:

| Columna | Tipo/propiedad |
|---|---|
| `key` | `VARCHAR(100) PRIMARY KEY` |
| `value` | `TEXT` |
| `data_type` | `VARCHAR(50)` nullable |
| `description` | `TEXT` |
| `created_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | `TIMESTAMP DEFAULT CURRENT_TIMESTAMP` |

Evidencia: `src/db/functions/provision_business_tenant.sql:392-402`.

No hay columna `category`. Los endpoints tenant leen y escriben `key` y `value` (`src/routes/posSettings.js:35-36, 63-66, 216-219, 285-288`); `data_type` y `description` pueden omitirse, sin inventar convenciones para sus valores.

## 2. Modelo y consumo actual de permisos

1. **Formato persistido:** JSONB. El modelo de roles serializa/deserializa `permissions` como JSON (`src/models/RoleModel.js:3-5,19-35`) y la ruta administrativa lo devuelve en la respuesta (`src/routes/admin/roles.js:87-106`).
2. **Forma consumida por navegación:** arreglo de objetos `{ "modulo": <id o code>, "features": [<feature id o code>, ...] }`. `navigationService` compara `modulo` con el ID o código del módulo y filtra `features` por ID o código (`src/services/navigationService.js:124-160`).
3. **Forma exigida por `businessStatus`:** las ramas de empleados indexan permisos por ID del módulo y filtran por IDs de funcionalidades (`src/routes/businessStatus.js:989-1033,1107-1179`). Para compatibilidad con ambos consumidores, la propuesta usa IDs UUID de `public.modules` y `public.features` en `modulo` y `features`.
4. **No representa acciones CRUD:** `navigationService` construye `canView: true`, `canCreate: true`, `canEdit: true`, `canDelete: false` para cada funcionalidad permitida (`src/services/navigationService.js:169-180`). No se encontró una semántica JSON que permita convertir `products.read` o `customers.read` en permisos de sólo lectura. Esto no es una autorización CRUD implementada por los seeds.
5. **Inconsistencia de `[]`:** la columna tiene default `[]`. En `businessStatus`, un arreglo vacío no crea `permsByModule` y se aplica la ruta sin filtro de rol (`businessStatus.js:989-1018`); en el menú de `navigationService`, el arreglo vacío no produce módulos (`navigationService.js:124-161`). No usar el default vacío como “sin permisos”; cualquier seed de rol debe generar una entrada por módulo activo y no insertar roles cuando no haya módulos activos.
6. **Features disponibles:** el catálogo define IDs UUID y códigos únicos (`db/migrations/control-plane/00012-features.sql:27-39`). Los módulos y features activos por negocio se registran en `business_modules` y `business_features` (`00015-business-modules.sql:26-59`, `00017-business-features.sql:31-42`). Ejemplos de códigos sembrados: `core.users`, `core.roles`, `core.settings`, `pos.sales`, `pos.cash_register`, `inventory.products`, `crm.customers` (`db/migrations/seeds/seed-features.sql:10-21,31-33,175-180`).
7. **Frontend:** no hay fuente frontend en el workspace de esta tarea; no es posible verificar si el cliente interpreta estos flags u otra estructura.

La función de navegación actual muestra funcionalidades, pero la revisión estática no encontró una política de acciones CRUD asociada al JSON de roles. Por ello, un seed compatible con el modelo actual concede visibilidad a funcionalidades activas, no un permiso de “sólo lectura”.

## 3. Seeds que ya existen y que no deben duplicarse

La búsqueda del provisioner no encontró `INSERT` en `%I.roles` ni `%I.settings`. Tampoco encontró seeds de usuarios, productos, clientes, proveedores, órdenes, sucursales o puntos de emisión.

Sí existen estos datos iniciales:

| Objeto | Seed actual | Ubicación | Efecto |
|---|---|---|---|
| `warehouses` | Inserta `CENTRAL` si aún no existe y usa `ON CONFLICT DO NOTHING` | `provision_business_tenant.sql:480-486` | Bodega singleton técnica ya existente; no duplicar ni crear branches |
| `water_distribution_settings` | Inserta sólo `id=1` con `ON CONFLICT (id) DO NOTHING` | `:804-808` | Singleton Agua; `default_product_id` y `default_container_id` quedan sin seleccionar |
| `einvoice_config` | Inserta sólo `id=1` con `ON CONFLICT DO NOTHING` | `:3505-3508` | Singleton técnico del módulo; no contiene credenciales comerciales |
| `retail_settings` | Inserta sólo `id=1` con `ON CONFLICT DO NOTHING` | `:3789-3792` | Singleton con defaults declarados en la tabla |
| `business_profile` | Inserta `id=1` y `legal_name` desde la solicitud aprobada; `ON CONFLICT DO NOTHING` | `:3875-3877` | Dato derivado del registro aprobado, no producto ni usuario |
| `tenant_provisioning_manifest` | Inserta metadatos de versión, módulos, firma y tablas | `:3880-3900` | Registro técnico de aprovisionamiento |
| `daily_order_counter` | No se inserta una fila durante el aprovisionamiento. `get_next_order_number()` inserta/incrementa el contador cuando se invoca | `:1028-1044` | DDL y comportamiento operativo posterior, no un seed de órdenes |

La creación de `branches` y `emission_points` no implica sembrar filas. Se respeta la decisión de no crear sucursales ni puntos de emisión por defecto.

## 4. Propuesta de seeds

### Settings

Los cuatro valores aprobados caben en `key`/`value` (el valor se almacena como texto):

| Key | Valor propuesto | Nota |
|---|---|---|
| `business_currency` | `USD` | No se encontró consumidor específico de esta key en `src`; el endpoint general sólo expone pares key/value |
| `business_timezone` | `America/Guayaquil` | No se encontró consumidor específico de esta key en `src` |
| `business_locale` | `es-EC` | No se encontró consumidor específico de esta key en `src` |
| `tax_rate_default` | `15` | La ruta `/api/settings/tax` no lee esta key; lee `iva_rate`, `vat_rate`, `iva_percentage` o `tax_rate` (`posSettings.js:63-81`) |

El fragmento propuesto inserta sólo `key` y `value`, evita inventar `data_type`, y usa `ON CONFLICT (key) DO NOTHING`. Así, una configuración existente no se sobrescribe.

### Roles

La propuesta de JSON compatible es un arreglo de entradas por módulo contratado:

```json
[
  {
    "modulo": "<UUID de public.modules.id>",
    "features": ["<UUID de public.features.id>"]
  }
]
```

La lista debe construirse a partir de `public.business_modules` y `public.business_features` activos del negocio indicado por `v_request.provisioned_business_id`, no a partir de todos los features globales. La dependencia estructural `purchases → inventory` no debe conceder por sí sola acceso funcional a inventario.

| Rol | Seed candidato | Gate | Limitación |
|---|---|---|---|
| `owner` | Todas las features activas de los módulos contratados | Rol común | “Todas las acciones” no existe en el JSON actual; sólo se modela acceso a features |
| `admin` | Features activas salvo las que se confirmen como billing, configuración fiscal y gestión de usuarios | Rol común | Los códigos exactos para billing/fiscal_config no aparecen identificados en el catálogo estático; no asumirlos |
| `cashier` | Features activas `pos.sales`, `pos.cash_register`, `inventory.products`, `crm.customers` | Sólo con POS activo; las features de inventario/CRM sólo si están contratadas y activas | No equivale a `products.read`/`customers.read`: el menú marca crear/editar como permitidos para cada feature visible |

Los códigos `products.read` y `customers.read` no aparecen en el catálogo estático revisado. Los equivalentes más cercanos son `inventory.products` (“Crear y editar catálogo de productos”) y `crm.customers` (“Registro completo de clientes”), que no expresan acceso de sólo lectura (`seed-features.sql:31-33,175-180`).

Los tres `INSERT` propuestos están en `04_SEEDS_A_APLICAR.sql`. La parte común genera el JSON con IDs UUID de módulos/features activos y usa `ON CONFLICT (name) DO NOTHING`. El insert de `admin` conserva como exclusiones conocidas `core.users` y `core.roles`, pero queda incompleto hasta definir los códigos de billing y fiscal_config. El insert de `cashier` es sólo una propuesta de visibilidad de features, no un control de acciones.

## 5. Idempotencia y protección de personalizaciones

- Roles: `ON CONFLICT (name) DO NOTHING` aprovecha la restricción `UNIQUE(name)` y no sobrescribe permisos personalizados cuando ya existe un rol con ese nombre.
- Settings: `ON CONFLICT (key) DO NOTHING` aprovecha la PK de `key` y no reemplaza valores personalizados.
- No usar `DO UPDATE` para estos defaults: el provisioner no debe reinstalar valores aprobados encima de cambios del administrador.
- Los nombres `owner`, `admin`, `cashier` son candidatos estables, pero se guardan en `name` porque no hay `code`; confirmar si se prefiere usar etiquetas localizadas.
- No insertar roles con `permissions=[]`: los consumidores no interpretan ese caso de manera consistente.

## 6. Datos que no se deben sembrar

No insertar usuarios ni asignar `role_id`; tampoco productos, clientes, proveedores, órdenes, datos de caja, branches o emission_points. No añadir categorías comerciales, credenciales fiscales, certificados, tasas SRI o datos de venta. Los singleton técnicos ya existentes se conservan según sus bloques actuales.

## 7. Decisiones que requieren respuesta humana

1. **Nombre persistido:** ¿se guardan literalmente `owner`, `admin`, `cashier` en `roles.name`, o se usan etiquetas localizadas (`Propietario`, `Administrador`, `Cajero`)? La tabla no tiene columna separada de código y etiqueta.
2. **Alcance de permisos:** ¿se acepta que los roles controlen visibilidad de features con el modelo actual, o se exige seguridad CRUD real? Para `admin`, confirmar los feature codes que representan billing y fiscal_config; para `cashier`, el modelo actual no puede cumplir la restricción de sólo lectura.
3. **Key fiscal canónica:** ¿se conserva `tax_rate_default='15'` aunque `/api/settings/tax` no la consume, o se autoriza usar una de sus keys existentes (`iva_rate`, `vat_rate`, `iva_percentage`, `tax_rate`) y confirmar si el valor debe ser `15` o `0.15`? `business_currency`, `business_timezone` y `business_locale` tampoco tienen consumidores específicos identificados en el backend revisado.

## 8. Evidencia y límites

La evidencia procede del provisioner activo, código backend y migraciones/seeds control-plane citados arriba. No se consultó la base de datos. El contenido real de `public.business_modules`/`public.business_features` de cada tenant, los códigos añadidos fuera de los seeds versionados y el comportamiento del frontend son **NO VERIFICABLES ESTÁTICAMENTE**.
