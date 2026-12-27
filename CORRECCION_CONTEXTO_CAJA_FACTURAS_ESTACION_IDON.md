# Corrección de contexto de caja, facturas y estación

## Causa raíz

1. `useAutoPrint` no incluía `activeCashSession`, por lo que podía registrar sucursal/punto diferentes del CAJA activo.
2. El registro de estación aceptaba sucursal y punto por separado y podía rechazar combinaciones válidas por asignación o contexto stale.
3. `resolveSalesReadScope` prefería el último cash session abierto en lugar del contexto explícito de caja activo.

## Corrección

- `useAutoPrint` usa sucursal/punto efectivos de `activeCashSession`.
- `PosRetailPage` usa sucursal/punto efectivos de la caja abierta en solicitudes scoped.
- Registro de estación deriva sucursal desde los puntos de emisión autorizados y exige que todos pertenezcan a una misma sucursal.
- Scope de facturas preferirá headers activos de caja y buscará una sesión abierta coincidente.

## Facturas entre puntos

`resolveSalesReadScope` ahora usa X-Branch-Id/X-Emission-Point-Id cuando están presentes y busca una sesión abierta coincidente para usuarios no business-wide.

Esto evita que un usuario con varias cajas tome el último session abierto sin relacionarlo al punto activo.

## Validación

- Sintaxis backend aprobada.
- 9 pruebas frontend relacionadas aprobadas.
- No se modificaron facturación electrónica, NC, ND ni módulos tributarios.

No se verificó una sesión real ni se declaró resuelto el entorno de producción.
