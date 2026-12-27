# ES-02 — Permisos backend por acción

## Alcance y estado

Se implementó autorización por feature y acción (`read`, `create`, `update`,
`delete`) en los routers tenant identificados, junto con compatibilidad de
lectura para permisos legacy y controles de navegación/UI. La autorización del
backend obtiene el rol vigente en cada request. No se ejecutó SQL ni se accedió
a una base de datos. El cierre funcional queda sujeto a las pruebas runtime de
la fase final descritas al final de este informe.

## Inspección y evidencia

- **Permisos y navegación:** `src/services/navigationService.js:11-28` obtiene
  el rol y `permissions` desde `public.business_users`/`public.roles`;
  `src/services/navigationService.js:58-76` y `:132-188` filtra páginas por
  `read` y genera `canView`, `canCreate`, `canEdit`, `canDelete` según las
  acciones. `src/routes/navigation.js:16-40` publica los endpoints de
  navegación. `src/routes/businessStatus.js:959-975` y `:1119-1124` también
  arma páginas usando acciones.
- **JWT y rol vigente:** `src/middleware/auth.js:21-33` extrae `userId`,
  `businessId`, `roleCode`, `role`, `userType` e `isOwner` de los claims.
  `src/services/authService.js:1145-1158` firma el token de empleado de esquema
  con `roleCode`, pero sin `permissions`; el objeto de respuesta de login sí
  incluye `permissions` en `:1188-1200`. El middleware nuevo
  `src/middleware/requireFeatureAction.js:12-39` valida el contexto/membresía y
  consulta de nuevo el rol y sus permisos tenant para cada request. No confía
  en permisos del JWT ni usa caché de permisos.
- **Roles tenant:** `src/models/RoleModel.js:1-39` lee y escribe
  `roles.permissions` en el esquema tenant. `src/routes/roleRoutes.js:10-15`
  expone CRUD tenant y exige rol owner/admin además de la acción `core.roles`
  correspondiente. `src/controllers/roleController.js:2-9,37-57` valida el
  formato y actualiza la versión de navegación. La API de administración
  `/api/admin/tenant-roles` también normaliza/valida y actualiza esa versión:
  `src/routes/admin/roles.js:75-108,115-158`.
- **Features disponibles:** `src/db/migrations/seeds/seed-features.sql:11`,
  `:29-32`, `:164-167` y `:175-180` confirma códigos de roles, inventario,
  empleados y CRM usados por los controles.
- **UI de roles y guard:** `src/pages/business/CoreRolesPage.jsx:95-153,265-277`
  y `src/pages/admin_idon/Roles.jsx:27,329-373,560-561` convierten roles
  legacy y permiten configurar acciones. `src/components/RouteGuard.jsx:14-45`
  consulta `hasAccess` para la acción de la ruta y ya no concede acceso por
  nombre de rol. `src/hooks/useBusinessNavigation.js:64-75` evalúa la acción.
- **Montaje/autenticación de routers:** `src/app.js:197-249` monta los routers
  tenant con `authBusiness` o `authBusinessBranch`, que ejecutan autenticación y
  contexto de negocio antes de llegar al middleware de acción.
- **Rutas sensibles revisadas:** `src/routes/employeesRoutes.js:8-18`,
  `src/routes/attendanceRoutes.js:8-17`, `src/routes/hoursRouter.js:8-19`,
  `src/routes/payrollRoutes.js:8-18`, `src/routes/crmRoutes.js:14-34`,
  `src/routes/customers.js:14-23`, `src/routes/categoriesRoutes.js:14-26`,
  `src/routes/productos.js:8-14`, `src/routes/inventoryRoutes.js:14-41` y
  `src/routes/stockTransfers.js:17` contienen la asociación de métodos/features
  con las acciones.
- **Rutas UI y alcance pendiente:** `src/routes/businessRoutes.jsx:733-811`
  registra páginas de empleados y CRM. Las features
  `employees.schedules` y `employees.leaves` existen como referencias de
  producto, pero no se identificaron routers backend correspondientes en
  `src/app.js`; no se inventaron endpoints para ellas.

## Contrato canónico

```json
[
  {
    "modulo": "<UUID o código>",
    "features": [
      {
        "id": "<UUID o código>",
        "actions": ["read", "create", "update", "delete"]
      }
    ]
  }
]
```

`src/utils/permissions.js:1-104` define la normalización, validación y
evaluación:

- Una feature legacy representada como string se normaliza a las cuatro
  acciones, para conservar el acceso previo.
- Una feature objeto sin `actions` se normaliza a `read`.
- Las acciones de un objeto se limitan a `read`, `create`, `update`, `delete`;
  el límite de API además rechaza acciones inválidas.
- `permissions: []`, permisos ausentes o malformados no conceden acciones.
- Los IDs o códigos de módulos/features son admitidos; la autorización coteja
  el feature con los features y módulos activos del negocio.

## Aplicación e invalidación

El middleware `src/middleware/requireFeatureAction.js:12-95` resuelve el
contexto tenant, comprueba la membresía activa, consulta el rol vigente y exige
que el feature y su módulo estén activos. Una modificación de rol se refleja
en el siguiente request porque los permisos se consultan directamente en cada
request. Las APIs de rol también incrementan la versión de navegación para
invalidar la caché del menú (`src/controllers/roleController.js:9` y
`src/routes/admin/roles.js:133,158`).

## Endpoints protegidos

Los siguientes grupos tienen gates por feature/acción; el método HTTP determina
la acción cuando se indica por método:

- `/api/core/roles`: `core.roles`, CRUD por acción
  (`src/routes/roleRoutes.js:11-15`).
- `/api/employees`: `employees.manage`; GET/HEAD=`read`, POST=`create`,
  PUT/PATCH=`update`, DELETE=`delete`
  (`src/routes/employeesRoutes.js:8-18`).
- `/api/attendance` y `/api/hours`: `employees.attendance`; lecturas=`read`,
  POST=`create`, PUT/PATCH=`update`, DELETE=`delete`
  (`src/routes/attendanceRoutes.js:8-17`,
  `src/routes/hoursRouter.js:8-19`).
- `/api/payroll`: `employees.payroll`; lecturas=`read`, POST=`create`,
  `/pay`=`update`, DELETE=`delete` (`src/routes/payrollRoutes.js:8-18`).
- `/api/crm`: `crm.segments`, `crm.analytics` y `crm.email`; lectura y
  operaciones de campaña se mapean a acciones CRUD. El envío de campaña usa
  `update` (`src/routes/crmRoutes.js:14-34`).
- `/api/customers`: `crm.customers`, CRUD por acción
  (`src/routes/customers.js:14-23`).
- `/api/categories`: `inventory.categories`, CRUD por acción
  (`src/routes/categoriesRoutes.js:14-26`).
- `/api/products` y `/api/productos`: `inventory.products`, CRUD por acción
  (`src/routes/productos.js:8-14`).
- `/api/inventory`: `inventory.physical` para conteos físicos y
  `inventory.adjustments` para ajustes/movimientos; operaciones de cierre y
  reapertura requieren `update` (`src/routes/inventoryRoutes.js:14-41`).
- `/api/stock-transfers`: creación protegida por
  `inventory.adjustments:create` (`src/routes/stockTransfers.js:17`).

Las rutas `/api/admin/tenant-roles` pertenecen al plano de administración y
están montadas bajo autenticación de administrador de plataforma
(`src/app.js:286`); el editor tenant de `/api/core/roles` aplica owner/admin y
permisos `core.roles`.

## Cambios realizados

### Backend

- Nuevos: `src/utils/permissions.js`,
  `src/middleware/requireFeatureAction.js`, `test/permissions.test.js`.
- Adaptados: `src/controllers/roleController.js`, `src/models/RoleModel.js`,
  `src/routes/admin/roles.js`, `src/routes/roleRoutes.js`,
  `src/routes/businessStatus.js`, `src/services/navigationService.js`,
  `src/routes/employeesRoutes.js`, `src/routes/attendanceRoutes.js`,
  `src/routes/hoursRouter.js`, `src/routes/payrollRoutes.js`,
  `src/routes/crmRoutes.js`, `src/routes/customers.js`,
  `src/routes/categoriesRoutes.js`, `src/routes/productos.js`,
  `src/routes/inventoryRoutes.js`, `src/routes/stockTransfers.js`.
- Diferencias clave: normalizador y evaluador compartidos; middleware de
  autorización con permisos frescos por request; validación del payload de
  roles; filtrado de navegación por `read`; eliminación del tratamiento
  permisivo de `permissions=[]`; acciones explícitas por feature en rutas
  sensibles.

### Frontend

- Nuevo: `src/components/PermissionDeniedToast.jsx`.
- Adaptados: `src/utils/permissions.js`,
  `src/hooks/useBusinessNavigation.js`, `src/components/RouteGuard.jsx`,
  `src/index.js`, `src/config/api.js`,
  `src/pages/business/CoreRolesPage.jsx`, `src/pages/admin_idon/Roles.jsx`,
  `src/components/ProductModal.jsx`,
  `src/pages/business/InventoryCategoriesPage.jsx`,
  `src/pages/business/InventoryProductsPage.jsx`,
  `src/pages/business/InventoryAdjustmentsPage.jsx`,
  `src/pages/business/InventoryPhysicalPage.jsx`,
  `src/pages/business/EmployeesPage.jsx`,
  `src/pages/business/EmployeesPayRoll.jsx`,
  `src/pages/business/EmployeesAttendancePage.jsx`,
  `src/pages/business/CRMCustomersPage.jsx`,
  `src/pages/business/CrmSegments.jsx` y
  `src/pages/business/CRMEmailPage.jsx`.
- Diferencias clave: checks por feature con acciones en ambos editores de roles,
  permisos legacy convertidos al cargar, guardas de páginas y acciones en UI,
  controles de acciones en páginas y aviso global para respuestas HTTP 403.

## Pendientes y decisiones a confirmar

1. **Identidad del rol operativo:** la autorización usa el rol tenant de
   `tenant.users/tenant.roles` cuando está disponible y usa la membresía/rol
   público como alternativa; el owner de `public.business_users` conserva su
   atributo `is_owner`. Confirmar que esta precedencia coincide con todos los
   flujos activos de negocio y con el alta/asignación de usuarios.
2. **Features sin router:** confirmar cuándo se implementarán los endpoints de
   horarios y permisos/ausencias asociados a `employees.schedules` y
   `employees.leaves`; por ahora no tienen protección de endpoint que agregar.
3. **Mapeo funcional:** confirmar que enviar campañas como `update`, aplicar
   conteo físico como `update` y crear transferencias bajo
   `inventory.adjustments:create` son las reglas de negocio esperadas.
4. **Cobertura fuera del alcance listado:** no se añadieron gates por acción a
   otros dominios/router (por ejemplo, compras, proveedores, POS, contabilidad
   y odontología). Antes de considerar la autorización global completa, hay
   que asignar sus endpoints a features existentes y aplicar/validar sus
   acciones; no se infirieron mappings para ellos en ES-02.

## Validación estática realizada

- `node --check` pasó para los archivos JavaScript backend modificados y la
  suite focalizada.
- `node --test test/permissions.test.js test/tenant-context.test.js`: 10/10
  pruebas pasaron, incluyendo compatibilidad legacy, acciones inválidas,
  `permissions=[]` y validación de contexto tenant.
- `node --check` pasó para los archivos frontend JavaScript sin JSX
  (`src/utils/permissions.js`, `src/hooks/useBusinessNavigation.js`,
  `src/config/api.js`).
- `git diff --check` pasó en ambos repositorios; Git reportó advertencias de
  conversión LF/CRLF en archivos ya modificados.
- No se ejecutó build. El chequeo Node no analiza JSX; no había parser JSX
  disponible en las dependencias inspeccionadas para validar esos componentes
  sin ejecutar build.
- No se ejecutaron scripts SQL, migraciones ni consultas a una base de datos.

## Checklist de pruebas runtime para fase final

- [ ] Rol con solo `read`: GET=200; POST/PUT/DELETE=403; UI sin botones de
      escritura.
- [ ] Rol con `create` y sin `update`: POST=200 y PUT=403.
- [ ] Rol legacy con features como strings conserva las cuatro acciones.
- [ ] Rol con `permissions=[]` recibe 403 en todas las features.
- [ ] Cambiar el permiso del rol sin cerrar sesión afecta el siguiente request.
- [ ] `RouteGuard` sin `read` bloquea la página incluso si el usuario tiene un
      rol llamado `manager`.
- [ ] Validar en cada tenant los límites de negocio/sucursal esperados para
      endpoints con alcance por sucursal.
