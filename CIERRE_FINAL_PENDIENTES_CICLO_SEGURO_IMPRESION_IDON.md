# Cierre final de pendientes — Ciclo seguro de impresión

Fecha: 21 de diciembre de 2026

## 1. Pendientes originales

### Pendiente 1 — Aislamiento tenant de estaciones

Causa:

- el registro de estaciones consultaba membership público, pero no resolvía explícitamente el contexto tenant efectivo;
- la sucursal podía validarse sin exigir asignación de sucursal para empleados;
- no había una vinculación explícita de la estación al tenant fuera del esquema que la contiene.

Corrección aplicada:

- registro y revocación resuelven `resolveTenantContext(req)` antes de operar;
- el esquema se deriva del contexto tenant;
- el negocio se deriva de `context.businessId`;
- empleados deben tener asignación de sucursal;
- owners conservan acceso business-wide;
- puntos se validan contra sucursal y tenant.

Estado:

- corregido parcialmente;
- requiere pruebas end-to-end y matriz de permisos.

### Pendiente 2 — Integridad de intentos

Causa:

- el reclamo podía crear intentos y actualizar la orden sin bloqueo/eligibilidad completa;
- las tablas de intentos no se actualizaban en todas las rutas;
- scope no se incluía en algunos subselects.

Corrección aplicada:

- reclamo bloquea órdenes elegibles y filtra por scope;
- transiciones mark-printing, confirm, fail y recovery actualizan intentos;
- no se creó un claim fallback global.

Estado:

- corregido en código;
- requiere concurrencia HTTP multiinstancia adicional.

### Pendiente 3 — Resoluciones

Estado:

- endpoints existentes;
- resolución como impresa y reimpresión implementados;
- autorización admin/owner.

Pendiente:

- pruebas end-to-end;
- concurrencia real;
- evidencia HTTP.

### Pendiente 4 — Concurrencia HTTP

Evidencia real disponible:

- dos procesos independientes reclamaron la misma orden contra PostgreSQL;
- una reclamación válida y una devolución cero.

Pendiente:

- confirmación HTTP;
- resolución HTTP;
- revocación concurrente;
- dos instancias Express.

### Pendiente 5 — Provisioner

El provisioner contiene:

- columnas 00020;
- tablas 00021;
- índices;
- constraints;
- FK de `print_attempt_id`.

Pendiente:

- validación runtime requiere un nuevo tenant/esquema;
- no ejecutado;
- no declarado equivalente runtime.

## 2. Archivos modificados

Backend:

- `src/routes/ordenes.js`
- `src/services/orderPrintService.js`
- `src/db/functions/provision_business_tenant.sql`

No se modificó frontend ni otros módulos.

## 3. Pruebas ejecutadas

Backend unitario:

- 6 aprobadas;
- 0 fallos.

Integración PostgreSQL:

- 5 aprobadas;
- 0 fallos.

Concurrencia real:

- dos procesos independientes;
- una reclamación válida;
- una reclamación cero;
- sin dos reclamaciones válidas.

No se ejecutaron pruebas físicas ni HTTP multiinstancia.

## 4. Provisioner

Revisión estática:

- 00020 y 00021 aparecen representadas;
- esquema dinámico;
- índices presentes;
- relaciones presentes.

No se ejecutó validación runtime.

## 5. Restricciones

- no se accedió a producción;
- no se modificaron otros tenants;
- no se ejecutó el provisioner;
- no se creó otro tenant;
- no se realizaron operaciones Git;
- no se instalaron dependencias;
- no se realizaron pruebas físicas;
- no se modificaron módulos tributarios o financieros.

## 6. Riesgos abiertos

- registro de estaciones requiere prueba end-to-end;
- resolución administrativa requiere concurrencia real;
- bloque DO del provisioner requiere validación runtime;
- confirmaciones/resoluciones concurrentes HTTP pendientes;
- hardware pendiente.

## Veredicto

**CORRECCIÓN PARCIAL — PENDIENTES IDENTIFICADOS**

Se resolvió parte del aislamiento tenant y la consistencia de reclamo. Permanecen pendientes válidos en provisioner, E2E y concurrencia HTTP, por lo que no corresponde declarar cierre completo.
