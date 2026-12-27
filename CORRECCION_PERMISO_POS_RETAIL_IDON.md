# Corrección de permiso POS Retail — IDON Control

## Causa raíz

`POST /api/retail/orders` estaba protegido con:

- feature `pos.sales`;
- acción `create`.

La página POS Retail está protegida y registrada con:

- feature `pos.retail`.

Por tanto, un cajero autorizado para POS Retail podía tener acceso a la página pero el backend podía responder 403 al crear la venta si no tenía el permiso separado `pos.sales`.

La validación exacta depende de los permisos reales del usuario, pero la causa técnica es una discrepancia entre la feature de la página y la feature exigida por el endpoint.

## Corrección

Se cambió el guard de `src/routes/retail.js` para aceptar
cualquiera de las features operativas POS:

- `pos.retail`;
- `pos.sales`;
- `pos.general`.

La operación requiere acción `create`.

No se cambió el flujo de venta ni el middleware de caja.

## Validación

- Sintaxis backend aprobada.
- Prueba focalizada aprobada:
  - 1 prueba;
  - 0 fallos.

No se confirmó el usuario real ni el payload de permisos de la sesión.

Si el 403 persiste, puede provenir de:

- `cashContextMiddleware` por no tener caja abierta;
- rol/feature `pos.retail` sin acción `create`;
- contexto sucursal/punto incorrecto;
- permisos cargados desde el tenant o esquema distinto.
