# Validación de cierre técnico — Ciclo seguro de impresión

Fecha: 21 de diciembre de 2026

## Resumen

Veredicto: **CIERRE TÉCNICO PARCIAL — PENDIENTES IDENTIFICADOS**

Se completaron correcciones y pruebas locales, incluida una prueba concurrente real contra PostgreSQL `neondb`/`tenant_prueba_final`.

No se ejecutaron pruebas físicas, no se inició el provisioner sobre tenants existentes y no se creó otro tenant.

## Hallazgos originales

| Hallazgo | Estado |
|---|---|
| IMP-001 consumidor autorizado | Parcialmente corregido |
| IMP-002 órdenes ambiguas | Implementado |
| IMP-003 confirmación por intento | Implementado |
| IMP-004 identidad frontend | Parcialmente corregido |
| IMP-005 trazabilidad de intentos | Implementado |
| IMP-006 fallos/reintentos | Implementado parcialmente |
| IMP-007 concurrencia | Protección PostgreSQL comprobada en prueba concurrente real |

## Pruebas ejecutadas

### Backend unitario

Comando:

```text
node --test test/order-print-service.test.js
```

Resultado:

- 6 pruebas aprobadas;
- 0 fallos.

### Integración PostgreSQL

Comando:

```text
node --test test/order-print-integration.test.js
```

Resultado:

- 5 pruebas aprobadas;
- 0 fallos.

### Frontend

Comando:

```text
npx react-scripts test --watchAll=false --runTestsByPath
src/hooks/useAutoPrint.test.js
```

Resultado:

- 8 pruebas aprobadas;
- 0 fallos.

### Concurrencia real

Se ejecutaron dos procesos Node independientes contra PostgreSQL `neondb`, esquema `tenant_prueba_final`, intentando reclamar la misma orden.

Resultado:

- un proceso obtuvo una reclamación;
- el otro obtuvo cero reclamaciones;
- no hubo dos reclamaciones válidas;
- la prueba fue limpia y los datos de prueba fueron eliminados.

Esto demuestra concurrencia real de reclamo en el entorno probado. No demuestra concurrencia real de confirmación/resolución ni varias instancias HTTP.

## Estaciones

La autorización backend valida:

- usuario;
- estación activa;
- usuario propietario;
- sucursal;
- punto de emisión.

Pendientes:

- el registro no exige explícitamente permisos de feature ni asignación de sucursal/punto para empleados;
- el registro acepta sucursales/puntos enviados por el navegador y solo valida membership público/owner;
- no se probó revocación real end-to-end;
- no se probó cambio de usuario/contexto real.

Consecuencia:

- IMP-001 permanece parcial hasta que el registro use el scope autorizado existente y valide asignaciones tenant.

## Intentos y transiciones

Se corrigieron:

- reclamos no elegibles no crean intentos huérfanos;
- reclamaciones concurrentes se protegen por lock y índice activo;
- transición mark printing/fail/confirm incluye scope en validación.

Pendientes:

- confirmación repetida no registra inequívocamente el intento en todos los estados;
- recuperación no está probada con dos instancias HTTP;
- resolución concurrente no tiene prueba real.

## Órdenes ambiguas

Se implementaron:

- consulta de ambiguas;
- resolución confirmada;
- resolución para reimpresión;
- registro de resolución.

Pendientes:

- autorización end-to-end;
- concurrencia de dos administradores;
- prueba de resolución contra PostgreSQL;
- ausencia de ruta frontend administrativa.

## Provisioner

Se revisó estática y parcialmente:

- incluye columnas 00020;
- incluye tablas 00021;
- incluye índices.

No se validó mediante ejecución y no se declaró equivalente sin aprovisionar otro tenant.

El bloque DO usado para agregar la FK de `print_attempt_id` requiere validación sintáctica/runtime antes de declarar aptitud.

## Rendimiento

No se realizaron benchmarks ni mediciones de CPU/RAM/consultas.

Se conservaron pruebas de polling adaptativo y limpieza frontend.

## Restricciones

- no se accedió a producción;
- no se modificaron otros tenants;
- no se ejecutó el provisioner;
- no se creó otro tenant/esquema;
- no se realizaron operaciones Git;
- no se instaló dependencias;
- no se realizaron pruebas físicas.

## Riesgos pendientes

1. Registro de estaciones no restringido por asignación tenant.
2. Provisioner no validado en ejecución.
3. Resoluciones no probadas concurrentemente.
4. Confirmaciones concurrentes/resoluciones concurrentes no probadas con dos instancias HTTP.
5. Hardware y QZ pendientes.

## Veredicto

**CIERRE TÉCNICO PARCIAL — PENDIENTES IDENTIFICADOS**

La concurrencia real de reclamo contra PostgreSQL fue demostrada. No es suficiente para declarar el cierre completo mientras existan pendientes de autorización de estaciones, provisioner y resoluciones.
