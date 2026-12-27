# Corrección de sucursal y estación al iniciar sesión

## Causa

`useAutoPrint` podía ejecutarse antes de tener `activeCashSession` y enviaba sucursal/punto desde contexto stale.

Además, el backend exigía que el branch enviado coincidiera con el punto, aunque el punto debe resolver su sucursal real.

## Corrección

- `useAutoPrint` requiere caja activa.
- Usa sucursal/punto efectivos de la caja.
- El registro ya no confía en `branch_id` enviado; deriva la sucursal de los puntos de emisión.
- Todos los puntos deben pertenecer a una misma sucursal.
- Empleados deben tener asignación a esa sucursal.
- Facturas scoped rechazan cabeceras sucursal/punto que no correspondan a una caja abierta.

## Validación

- Sintaxis backend aprobada.
- No se declaró sesión runtime.

## Pendiente

- Verificar caja activa real: sucursal/punto.
- Verificar asignación tenant del usuario.
- Confirmar si el mensaje "Sucursal no autorizada" continúa desde otro endpoint.
