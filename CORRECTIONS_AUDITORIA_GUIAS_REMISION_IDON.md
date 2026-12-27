# Correcciones de Auditoría — Guías de Remisión IDON Control

Fecha: 2026-12-21

## 1. Hallazgos originales

| # | Severidad | Hallazgo |
|---|-----------|----------|
| 1 | ALTO | Actualización de borrador podía sobrescribir una guía de otra sucursal. |
| 2 | MEDIO | El listado no aplicaba la sucursal autenticada. |
| 3 | MEDIO | Emisiones concurrentes podían sobrescribir un estado autorizado. |
| 4 | ALTO | Orden XML incorrecto entre `obligadoContabilidad` y `contribuyenteEspecial`. |
| 5 | MEDIO | Tipo de identificación del transportista limitado a 04-06. |
| 6 | MEDIO | Validaciones de longitudes y campos adicionales incompletas. |
| 7 | MEDIO | XML existente no validado contra clave, tipo 06, punto y secuencial. |
| 8 | MEDIO | Creación sin idempotency key. |
| 9 | MEDIO | PDF incompleto. |
| 10 | MEDIO | Detalle incompleto. |
| 11 | MEDIO | No había edición de borradores. |
| 12 | MEDIO | Adaptación móvil incompleta. |
| 13 | MEDIO | Correo sin registro persistente ni protección básica de duplicados. |
| 14 | MEDIO | `parseJson` ocultaba corrupción JSON. |
| 15 | MEDIO | Fechas e identificadores podían llegar a SQL sin validación. |

## 2. Causa raíz

### Acceso por sucursal

La actualización seleccionaba la guía solo por tenant e ID. El listado aceptaba el filtro enviado por el cliente.

### Concurrencia SRI

La emisión hacía `COMMIT` antes de transmitir al SRI y luego hacía `UPDATE` sin comparar estado previo.

### XML

El builder emitía `contribuyenteEspecial` antes que `obligadoContabilidad`.

### Validaciones

El validador cubría campos mínimos, pero no todas las restricciones de longitud y estructura del XSD.

### Idempotencia

La creación siempre insertaba una nueva fila.

### Frontend

El modal solo podía crear. No había edición de borrador ni presentación completa del detalle.

## 3. Correcciones realizadas

### 3.1 Aislamiento por sucursal

- `getRemission` ahora exige coincidencia entre `data.branch_id` y la sucursal autenticada.
- `updateRemissionDraft` compara la sucursal existente antes de actualizar.
- `emitRemission` compara la sucursal existente antes de emitir.
- `listRemissions` recibe la sucursal autenticada desde el route y la aplica como filtro obligatorio.
- Si el cliente solicita otra sucursal, responde 403.

Archivos:

- `src/services/remissionService.js`
- `src/routes/einvoicing.js`

### 3.2 Concurrencia e idempotencia de emisión

- Se agregó claim de transmisión con `transmission_claim`.
- Solo una solicitud puede reclamar una guía pendiente.
- Las actualizaciones de estado usan compare-and-set:
  - `status`.
  - `data->>'status'`.
- Una respuesta lenta no puede sobrescribir una autorización más reciente.

Archivo:

- `src/services/remissionService.js`

### 3.3 Idempotencia de creación

- El frontend genera `idempotency_key` UUID.
- El backend:
  - Genera una clave si no llega.
  - Usa advisory lock por tenant + clave.
  - Consulta una guía existente con la misma clave.
  - Devuelve la guía existente en reintentos.

Archivos:

- `src/services/remissionService.js`
- `src/services/remissionXml.js`
- `src/components/Einvoicing/RemissionFormModal.jsx`

### 3.4 Integridad del XML existente

Antes de transmitir un XML ya firmado, se valida:

- `claveAcceso`.
- `codDoc = 06`.
- `estab`.
- `ptoEmi`.
- `secuencial`.
- Coincidencia con el punto de emisión.
- Coincidencia con el número guardado.
- Ambiente presente.

Archivo:

- `src/services/remissionService.js`

### 3.5 XML tributario

- Se cambió el orden:
  - `obligadoContabilidad`.
  - `contribuyenteEspecial`.
- Se aceptan tipos de identificación del transportista 04-08.
- Se agregaron límites de longitud.
- Se validan campos adicionales.
- Se validan detalles adicionales.
- Se valida `idempotency_key`.

Archivo:

- `src/services/remissionXml.js`

### 3.6 PDF

El PDF ahora incluye:

- Fecha de autorización.
- Ruta.
- Establecimiento destino.
- Documento aduanero.
- Documento sustento.
- Clave de documento sustento.
- Fecha de documento sustento.
- Información adicional.

Archivo:

- `src/services/remissionPdf.js`

### 3.7 Detalle

El modal ahora muestra:

- Ruta.
- Establecimiento destino.
- Documento aduanero.
- Documento sustento.
- Información adicional.
- XML firmado.

Archivo:

- `src/components/Einvoicing/RemissionDetailsModal.jsx`

### 3.8 Edición de borradores

- Se agregó acción Editar para borradores.
- El modal carga datos existentes.
- Se usa `PUT /einvoicing/remissions/:id`.
- Se conserva la clave de idempotencia.

Archivos:

- `src/pages/business/EinvoicingRemissionsPage.jsx`
- `src/components/Einvoicing/RemissionFormModal.jsx`

### 3.9 Formulario de productos

- Se agregaron detalles adicionales de producto.
- Máximo tres detalles.
- Validación de nombre y valor.

Archivo:

- `src/components/Einvoicing/RemissionFormModal.jsx`

### 3.10 Adaptación móvil

- Grids del formulario y detalle ahora cambian a una columna en pantallas pequeñas.

Archivo:

- `src/styles/General/Components/FilterToolbarLabels.css`

### 3.11 Correo

- Se registra el envío en `data.email_history`.
- Se registra el evento `email_sent`.
- Se aplica una ventana de 60 segundos para evitar reenvío inmediato al mismo correo.

Archivos:

- `src/services/remissionService.js`
- `src/routes/einvoicing.js`

### 3.12 Integridad JSONB

`parseJson` ya no cae silenciosamente a `{}`. Los JSONB inválidos producen error 409.

Archivo:

- `src/services/remissionService.js`

### 3.13 Validación de filtros e identificadores

- ID guía validado antes de SQL.
- Fecha de filtro validada.
- Estado de filtro validado.
- Fecha inválida responde 400.

Archivo:

- `src/services/remissionService.js`

## 4. Archivos modificados

Backend:

- `src/services/remissionXml.js`
- `src/services/remissionService.js`
- `src/services/remissionPdf.js`
- `src/routes/einvoicing.js`
- `src/services/remissionXml.test.js`

Frontend:

- `src/components/Einvoicing/RemissionFormModal.jsx`
- `src/components/Einvoicing/RemissionDetailsModal.jsx`
- `src/pages/business/EinvoicingRemissionsPage.jsx`
- `src/styles/General/Components/FilterToolbarLabels.css`

No se modificaron:

- Facturación electrónica.
- Notas de crédito.
- Notas de débito.
- Anulación.
- Provisioner tenant.
- Servicios compartidos protegidos.

## 5. Evidencia de validación

### Sintaxis backend

Ejecutado:

- `node --check` de `remissionXml.js`.
- `node --check` de `remissionService.js`.
- `node --check` de `remissionPdf.js`.
- `node --check` de `remissionEmailService.js`.
- `node --check` de `routes/einvoicing.js`.

Resultado: aprobado.

### Pruebas unitarias

Ejecutado:

- `node --test src/services/remissionXml.test.js`.

Resultado:

- 4 pruebas aprobadas.
- 0 fallos.

### Build frontend

Ejecutado con `BUILD_PATH` temporal:

- `npx craco build`.

Resultado:

- Compilación exitosa.
- No se usó `npm run build`.
- No se escribió al directorio de producción.

### No ejecutado

- SQL.
- Migraciones.
- Consulta de base.
- Firma real.
- SRI real.
- Correo real.
- Operaciones Git.

## 6. Riesgos pendientes

### Concurrencia de claim

El claim evita doble transmisión mientras el claim está activo.

Si el proceso cae después de colocar el claim, una guía puede quedar bloqueada hasta una intervención. No se agregó tabla de claim ni TTL persistente.

### Idempotencia de creación

El advisory lock evita carreras dentro de PostgreSQL, pero no existe restricción única de base.

La solución depende del lock transaccional y del JSONB.

### XSD oficial

No se pudo confirmar una URL oficial estable del XSD vigente.

La estructura fue contrastada contra el XSD `1.1.0` incluido en el paquete de referencia.

### Correo

La protección de duplicados es una ventana de 60 segundos y no es una transacción idempotente global.

### Firma y SRI

No se realizó prueba criptográfica real ni emisión SRI real.

### Base de datos

No se consultó ni modificó una base real.

## 7. Vulnerabilidades no corregidas

### Claim stale

No se implementó TTL de claim.

Motivo: requiere una política de expiración y una prueba real de concurrencia.

### Validación XSD oficial

No se ejecutó validación XSD oficial.

Motivo: no se obtuvo una URL oficial estable y no se autorizó acceso al SRI.

### ZIP masivo

No se implementó.

Motivo: no pertenece a un hallazgo de seguridad y requiere una definición funcional adicional.

### Envío masivo

No se implementó.

Motivo: no pertenece a un hallazgo de seguridad y requiere autorización de correo masivo.

## 8. Dictamen final

**CORRECCIONES PRINCIPALES IMPLEMENTADAS, PENDIENTE DE PRUEBAS REALES.**

Los hallazgos de seguridad y de integridad encontrados en la auditoría fueron corregidos en código.

La preparación para pruebas funcionales sigue condicionada a:

- Validación XSD oficial.
- Firma real.
- Recepción/autorización SRI test.
- Concurrencia real.
- Persistencia real.
- Correo real.
