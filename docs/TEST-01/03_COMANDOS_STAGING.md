# TEST-01 — Comandos de staging

## 1. Aislamiento

Nunca usar `DATABASE_URL` de producción.

PowerShell:

```powershell
$env:DATABASE_URL="postgresql://<staging-user>:<staging-password>@<staging-host>/<staging-db>?sslmode=require"
$env:INVENTORY_TEST_DATABASE_URL="postgresql://<local-inventory-user>:<local-inventory-password>@127.0.0.1:5432/inventory_test_<tenant>"
$env:NODE_ENV="staging"
```

Verificar el host antes de continuar:

```powershell
node -e "const u=new URL(process.env.DATABASE_URL); console.log(u.hostname,u.pathname)"
```

No continuar si el hostname coincide con producción.

## 2. Migraciones control plane

Solo staging:

```powershell
npm run migrate:control-plane
```

No ejecutar `migrate:tenant`, SQL destructivo ni scripts de producción.

## 3. Unitarias y estáticas

Backend:

```powershell
npm test
```

Chequeo de archivos backend:

```powershell
$files = Get-ChildItem -Path .\src -Recurse -File -Filter *.js
foreach ($file in $files) { node --check $file.FullName }
Get-ChildItem -Path .\test -Recurse -File -Filter *.test.js |
  ForEach-Object { node --check $_.FullName }
Get-ChildItem -Path .\src\services -Recurse -File -Filter *.test.js |
  ForEach-Object { node --check $_.FullName }
```

El proyecto frontend no define test runner en `package.json`; ejecutar
`node --check` solo en módulos `.js` que no contengan JSX.

## 4. Backend/Frontend staging

Backend:

```powershell
Set-Location C:\Users\JEFFERSON\idon-plataform_backend
npm run dev
```

Frontend:

```powershell
Set-Location C:\Users\JEFFERSON\idon-plataform
$env:REACT_APP_API_BASE="https://<staging-api-host>"
npm start
```

No usar un frontend local contra API de producción.

## 5. Aprobar/provisionar negocio de prueba

Registro público:

```http
POST /api/register
Content-Type: application/json
```

Guardar el `requestId` creado.

Guardar módulos en la solicitud:

```http
POST /api/admin/requests/:requestId/save-modules
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "moduleIds": ["<id-pos>", "<id-purchases>", "<id-inventory>", "<id-accounting>", "<id-activos-retornables>", "<id-einvoicing>"],
  "featureIds": []
}
```

Aprobar:

```http
POST /api/admin/:requestId/approve
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "adminId": "<admin-user-id>"
}
```

Provisionar:

```http
POST /api/admin/businesses/:businessId/provision
Authorization: Bearer <admin-token>
```

Ruta alternativa real indicada por el router:

- `src/routes/admin/clients.js:150-170`
- `src/routes/admin/requests.js:84-93,119-158`
- `src/routes/register.js`

Ejecutar el mismo provisionamiento dos veces y verificar que la respuesta no
introduzca tablas duplicadas ni cambie datos existentes.

## 6. Verificación SQL staging

Ejecutar solo lectura:

```powershell
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -v schema=tenant_staging_test -f C:\Users\JEFFERSON\idon-plataform\docs\TEST-01\02_VERIFICACION_DB_STAGING.sql
```

El script comienza `BEGIN TRANSACTION READ ONLY` y termina `ROLLBACK`.

## 7. E2E de matriz

Ejecutar en dos navegadores/usuarios como mínimo:

1. Registro, aprobación, provisionamiento y login owner/admin.
2. Caja, venta, inventario, factura y reporte.
3. Compra y recepción CENTRAL.
4. Venta crédito, cobro parcial y cobro final.
5. Factura, NC, saldo a favor y reembolso.
6. Dos cierres concurrentes, fallo/reintento.
7. Agua: sucursal/bodega, devolución y cobro.
8. Dos cuentas/sucursales/puntos para validar aislamiento.
9. Dos sesiones Socket.IO: evento remoto y reconexión.
10. SRI/PayPhone con timeout y reintentos controlados.

## 8. Criterios de salida

No cerrar TEST-01 hasta verificar:

- 0 respuestas 2xx falsas ante errores parciales.
- 0 doble stock, doble cobro, doble NC o doble transferencia.
- 0 stock agregado usado como fuente de verdad.
- 0 evento emitido antes de COMMIT.
- 0 datos cross-tenant/cross-branch/cross-cash.
- `products.stock = SUM(product_stock.quantity)` para todos los productos.
- Una sola CENTRAL activa.
- Una sola sesión abierta por punto.
