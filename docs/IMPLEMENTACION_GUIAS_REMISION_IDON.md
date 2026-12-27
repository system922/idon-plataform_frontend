# Implementación de Guías de Remisión — IDON Control

## 1. Arquitectura implementada

El módulo se implementó como una extensión independiente de facturación electrónica:

- Frontend React para listado, creación, detalle, emisión, PDF, XML y correo.
- Backend Express separado en `remissionService`, `remissionXml`, `remissionPdf` y `remissionEmailService`.
- Persistencia reutilizando la tabla existente `einvoice_remissions.data` JSONB.
- Secuencia SRI independiente con `document_type = '06'`.
- Firma reutilizando el certificado existente y `signXml`.
- Recepción y autorización reutilizando `validateXml` y `authorizeXml`.
- Sin cambios de rutas, servicios o comportamiento de facturas, notas de crédito, notas de débito o anulaciones.

## 2. Archivos creados

### Backend

- `src/services/remissionXml.js`
- `src/services/remissionService.js`
- `src/services/remissionPdf.js`
- `src/services/remissionEmailService.js`
- `src/services/remissionXml.test.js`

### Frontend

- `src/components/Einvoicing/RemissionFormModal.jsx`
- `src/components/Einvoicing/RemissionDetailsModal.jsx`

### Documentación

- `docs/IMPLEMENTACION_GUIAS_REMISION_IDON.md`

## 3. Archivos modificados

### Backend

- `src/routes/einvoicing.js`

### Frontend

- `src/pages/business/EinvoicingRemissionsPage.jsx`

## 4. Endpoints nuevos

- `GET /api/einvoicing/remissions`
- `POST /api/einvoicing/remissions`
- `PUT /api/einvoicing/remissions/:id`
- `GET /api/einvoicing/remissions/:id`
- `POST /api/einvoicing/remissions/:id/emit`
- `GET /api/einvoicing/remissions/:id/xml`
- `GET /api/einvoicing/remissions/:id/pdf`
- `POST /api/einvoicing/remissions/:id/email`

Los endpoints están protegidos con permisos de `einvoicing.remissions` y contexto tenant.

## 5. Servicios nuevos

### remissionXml

- Validación de payload.
- Construcción XML `guiaRemision` versión `1.1.0`.
- Código tributario `06`.
- Destinatarios múltiples.
- Productos y cantidades.
- Documentos sustento.
- Información adicional.
- Escape XML.

### remissionService

- Borrador.
- Actualización de borrador.
- Secuencia SRI `06`.
- Clave de acceso.
- Firma.
- Idempotencia por clave/XML guardado.
- Recepción y autorización SRI.
- Persistencia JSONB.
- Consulta de detalle.
- Consulta XML firmado.
- Generación PDF.

### remissionPdf

- RIDE PDF profesional para guía.
- Datos de emisor, guía, transporte, destinatarios, productos, clave y autorización.
- Código de barras de clave de acceso.

### remissionEmailService

- Envío independiente de PDF y XML firmado.
- Validación de correo.
- Registro de errores con logger.

## 6. Componentes frontend

- `RemissionFormModal`: sucursal, punto de emisión, fechas, partida, transportista, múltiples destinatarios, productos, documentos sustento e información adicional.
- `RemissionDetailsModal`: detalle, estados, clave, autorización, transportista, destinatarios, productos y eventos.
- `EinvoicingRemissionsPage`: listado, búsqueda, fecha, estado, sucursal, creación, emisión, detalle, PDF, XML y correo.

## 7. Flujo tributario implementado

1. Crear borrador.
2. Validar datos.
3. Resolver punto de emisión y sucursal.
4. Reservar secuencia `06` con bloqueo.
5. Generar clave de acceso.
6. Construir XML guía `1.1.0`.
7. Firmar con certificado existente.
8. Guardar XML, clave y secuencia.
9. Enviar recepción al SRI.
10. Consultar autorización.
11. Actualizar estado y respuesta.
12. Descargar PDF/XML.
13. Enviar correo con PDF/XML.

Los reintentos reutilizan el XML y la clave existentes.

## 8. Persistencia requerida

No se ejecutaron SQL ni migraciones.

Se reutiliza la tabla existente:

- `einvoice_remissions`
- `id`
- `invoice_id`
- `number`
- `emission_date`
- `status`
- `data JSONB`
- `created_at`

Todo el contenido específico de guía se almacena en `data`.

No se realizaron cambios al provisioner tenant ni a migraciones.

## 9. Validaciones tributarias

Implementadas:

- Fecha de emisión.
- Fechas de transporte.
- Dirección de partida.
- Transportista.
- Tipo de identificación.
- RUC, cédula y pasaporte.
- Destinatarios múltiples.
- Dirección y motivo de destino.
- Productos y cantidades.
- Documento sustento.
- Establecimiento destino.
- Documento aduanero.
- Información adicional.
- Clave de acceso tipo `06`.
- Secuencia SRI.

Pendiente de autorización posterior:

- Validación XSD oficial mediante herramienta de esquema.
- Prueba criptográfica real.
- Prueba en ambiente de pruebas SRI.
- Prueba en producción.

## 10. Pruebas ejecutadas

- `node --check` de servicios y rutas backend.
- `node --test src/services/remissionXml.test.js`.
- Pruebas unitarias de XML:
  - Construcción guía tipo `06`.
  - Destinatario.
  - Producto.
  - Cantidad.
  - Información adicional.
  - Errores de validación.
- Parseo JSX con ESLint sin configuración de reglas.

## 11. Pruebas pendientes

- Firma real con certificado.
- Recepción SRI.
- Autorización SRI.
- Reintentos e idempotencia con servicios reales.
- PDF real.
- Correo real.
- Concurrencia de secuencia.
- Aislamiento tenant.
- Permisos de lectura/escritura.
- Descarga masiva ZIP.
- Envío masivo.
- Actualización de borrador desde interfaz.

## 12. Limitaciones

- No se ejecutaron SQL ni migraciones.
- No se consultó ni modificó una base de datos.
- No se realizaron emisiones reales al SRI.
- No se enviaron correos reales.
- No se ejecutó una firma criptográfica real.
- No se validó el XML contra XSD oficial en este entorno.
- No se implementó ZIP masivo.
- No se implementó edición visual de borradores.

## 13. Riesgos

- El esquema real de `einvoice_remissions.data` debe coincidir con el JSON esperado.
- La respuesta real del SRI puede variar en nombres de campos.
- La versión vigente del XSD debe ser confirmada antes de producción.
- El certificado y ambiente deben estar correctamente configurados.
- El número de secuencia depende de que exista una fila `document_type='06'`.

## 14. Porcentaje de implementación real

Estimado: 72%.

La infraestructura, formulario, persistencia JSONB, XML, firma, autorización, PDF y correo están implementados. Falta probarlos con datos reales y completar ZIP masivo/edición visual.

## 15. Criterios pendientes para producción

- Validación XSD oficial.
- Firma real.
- Prueba SRI test.
- Confirmación de respuesta de autorización.
- Prueba de concurrencia.
- Prueba de permisos.
- Prueba tenant.
- Confirmación de PDF.
- Confirmación de correo.
- Migración formal si el modelo JSONB no es suficiente.
- Activación de ZIP masivo.

## Dictamen final

**IMPLEMENTADO PARCIALMENTE.**

El flujo principal está implementado, pero no se declara verificado hasta ejecutar pruebas reales de firma, SRI, PDF, correo y aislamiento tenant.
