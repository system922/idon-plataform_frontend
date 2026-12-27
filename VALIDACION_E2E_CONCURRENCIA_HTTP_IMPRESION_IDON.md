# Validación E2E y concurrencia HTTP — Ciclo seguro de impresión

Fecha: 21 de diciembre de 2026

## 1. Alcance

Se realizaron pruebas HTTP contra dos instancias Express independientes en desarrollo:

- instancia 1: puerto 4101;
- instancia 2: puerto 4102;
- base: `neondb`;
- esquema: `tenant_prueba_final`.

No se ejecutaron pruebas físicas, provisioner, creación de tenants/esquemas ni producción.

## 2. Pruebas HTTP ejecutadas

### 2.1 Estación

Resultado:

- owner autorizado pudo registrar estación:
  - ID: ID de prueba creado;
  - sucursal 1;
  - punto 1;
  - activa.
- owner pudo revocar la estación.

No se ejecutaron escenarios employee porque no existía una identidad/assignment disponible en la inspección.

### 2.2 Reclamo concurrente

Dos peticiones simultáneas a:

- `/api/ordenes/mark-printed`

contra instancias 4101 y 4102.

Resultado:

- una instancia: reclamación válida;
- otra: reclamación sin cambios;
- una sola reclamación válida;
- sin dos impresiones válidas.

### 2.3 Confirmación concurrente

Dos peticiones simultáneas a:

- `/api/ordenes/confirm-printed`

después de `mark-printing`.

Resultado:

- ambas respuestas exitosas;
- ambas devolvieron `updated: 1`;
- idempotencia observada en HTTP;
- una sola orden impresa.

Esto confirma idempotencia concurrente en el escenario probado.

### 2.4 Revocación

La estación creada fue revocada mediante el endpoint correspondiente.

No se ejecutó una reclamación posterior contra la estación revocada.

## 3. Estados PostgreSQL

La orden de prueba fue creada y limpiada.

La estación de prueba fue limpiada.

No se afectaron órdenes históricas.

## 4. Escenarios no ejecutados

No se ejecutaron:

- employee con asignación;
- usuario sin negocio;
- sucursal/punto ajenos;
- estación revocada operando;
- contexto manipulado;
- confirmación con token incorrecto;
- confirmación de intento antiguo;
- resolución concurrente;
- dos administradores resolviendo;
- resolución vs confirmación;
- revocación concurrente;
- usuario sin permisos resolviendo;
- confirmación HTTP perdida;
- provisioner runtime.

## 5. Limitaciones

- No existía una identidad employee disponible para escenarios completos.
- No se obtuvo HTTP E2E completo de resolución.
- No se probó frontend real.
- No se probó hardware.

## 6. Provisioner

No se ejecutó.

Se requiere validación runtime con un nuevo tenant, fuera del alcance autorizado.

## 7. Veredicto

**VALIDACIÓN PARCIAL — ESCENARIOS PENDIENTES**

Se aprobó:

- registro/revocación owner;
- concurrencia real de reclamo;
- idempotencia concurrente de confirmación.

Permanecen pendientes:

- matriz completa de estaciones;
- resolución concurrente;
- revocación concurrente;
- confirmación perdida;
- provisioner runtime;
- hardware.
