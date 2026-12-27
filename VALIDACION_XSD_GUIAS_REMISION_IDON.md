# Validación XSD Oficial — Guías de Remisión IDON Control

Fecha: 2026-12-21

## 1. Resumen ejecutivo

El XML real generado por IDON para Guías de Remisión fue validado contra el XSD oficial del SRI para versión 1.1.0.

Resultado:

- XML generado por IDON: **válido contra el XSD oficial**.
- XML ejemplo oficial del SRI: **válido contra el mismo XSD**.
- Múltiples destinatarios y productos: **válidos**.
- Tipos de transportista 04-08: **válidos**.
- Caracteres especiales: **válidos**.
- Orden incorrecto de `obligadoContabilidad` / `contribuyenteEspecial`: **rechazado por el XSD**.
- Datos inválidos: **rechazados antes de generar XML**.

La validación XSD queda aprobada para el XML sin firmar.

No se declara aprobada la firma criptográfica ni la aceptación del SRI.

## 2. Documentación oficial utilizada

### Página oficial

- URL: https://www.sri.gob.ec/web/intersri/facturacion-electronica
- Fecha de consulta: 2026-12-21.

### Ficha Técnica

- Nombre: Ficha Técnica de Comprobantes Electrónicos Esquema Off-line.
- Versión: 2.34.
- Actualización indicada por el SRI: julio de 2026.
- URL oficial publicada en la página del SRI.

### Esquemas oficiales de Guía de Remisión

- Archivo oficial: `XML y XSD Guía de Remisión.zip`.
- URL:
  https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar/642ba34d-82d0-49d8-9622-5946f8eda268/XML%20y%20XSD%20Gu%C3%ADa%20de%20Remisi%C3%B3n.zip
- Actualización indicada por el SRI: febrero de 2022.
- Contiene:
  - `GuiaRemision_V1.0.0.xml`
  - `GuiaRemision_V1.0.0.xsd`
  - `GuiaRemision_V1.1.0.xml`
  - `GuiaRemision_V1.1.0.xsd`

### Esquema de firma

El XSD oficial importa `xmldsig-core-schema.xsd`.

El ZIP del SRI no incluye ese archivo. Se utilizó el esquema oficial W3C:

- URL: https://www.w3.org/TR/xmldsig-core/xmldsig-core-schema.xsd
- Archivo: `xmldsig-core-schema.xsd`
- Fecha de consulta: 2026-12-21.

## 3. Archivos oficiales incorporados a pruebas

Directorios:

- `test/fixtures/sri/GuiaRemision_V1.1.0.xsd`
- `test/fixtures/sri/GuiaRemision_V1.1.0.xml`
- `test/fixtures/sri/xmldsig-core-schema.xsd`

Hashes SHA-256:

- `GuiaRemision_V1.1.0.xsd`
  - `4777FD94B5F7B108DA3DB0DD3D2C71D1539CED221CBA246EBEAA40FB17F3DEE1`
- `GuiaRemision_V1.1.0.xml`
  - `2CFA408C266ADDAA1BA91C8D11B531A0C32FFC96937746F7CA3B18C85256D099`
- `xmldsig-core-schema.xsd`
  - `D102AD3DF7664C307E0C2C776BA4A90513B1969974D8A940BAE1A77F9F21E15D`

## 4. Archivos del generador auditados

- `src/services/remissionXml.js`
- `src/services/remissionXml.test.js`
- `test/remission-xsd.test.js`
- `package.json`
- `package-lock.json`

El XML se genera mediante `buildRemissionXml`, la función real utilizada por `remissionService`.

## 5. Validación XSD automática

Se agregó `xmllint-wasm@5.3.0` como dependencia de desarrollo.

La prueba carga:

1. `GuiaRemision_V1.1.0.xsd`.
2. `xmldsig-core-schema.xsd`.
3. XML generado por IDON.

La validación se realiza en memoria, sin SQL, sin base de datos y sin llamadas al SRI.

### Resultado

Prueba ejecutada:

`node --test test/remission-xsd.test.js src/services/remissionXml.test.js`

Resultado:

- 11 pruebas aprobadas.
- 0 fallos.

## 6. Casos validados

### Caso 1 — Un destinatario

Resultado: aprobado.

Incluye:

- Un destinatario.
- Un producto.
- Documento sustento.
- Información adicional.
- Caracteres especiales.

### Caso 2 — XML ejemplo oficial del SRI

Resultado: aprobado.

Se validó `GuiaRemision_V1.1.0.xml` contra `GuiaRemision_V1.1.0.xsd`.

### Caso 3 — Múltiples destinatarios y productos

Resultado: aprobado.

Incluye:

- Dos destinatarios.
- Tres productos.
- Dos tipos de identificación.

### Caso 4 — Tipos de transportista 04-08

Resultado: aprobado.

Se probaron:

- 04 RUC.
- 05 Cédula.
- 06 Pasaporte.
- 07 Consumidor final.
- 08 Identificación del exterior.

### Caso 5 — Orden incorrecto

Resultado: rechazado por el XSD.

Se invirtió:

- `contribuyenteEspecial`.
- `obligadoContabilidad`.

El XSD reportó error de orden.

### Caso 6 — Datos inválidos

Resultado: rechazado antes de generar XML.

Se probaron:

- Fecha inválida.
- Placa vacía.
- Cantidad cero.
- Información adicional incompleta.

### Caso 7 — Campos obligatorios ausentes

Resultado: rechazado antes de generar XML.

Se probaron:

- Dirección de partida vacía.
- Dirección de destino vacía.

## 7. Discrepancias encontradas y corregidas

### 7.1 Orden XML

Problema:

El builder emitía:

1. `contribuyenteEspecial`.
2. `obligadoContabilidad`.

El XSD exige:

1. `obligadoContabilidad`.
2. `contribuyenteEspecial`.

Corrección:

Se cambió el orden en `src/services/remissionXml.js`.

### 7.2 Tipo de transportista

Problema:

El validador solo permitía 04-06.

El XSD oficial permite 04-08.

Corrección:

Se agregaron 07 y 08.

### 7.3 Restricciones de longitud

Se agregaron validaciones para:

- Dirección de partida.
- Nombre del transportista.
- Placa.
- Nombre del destinatario.
- Dirección de destino.
- Motivo.
- Ruta.
- Código interno.
- Código adicional.
- Descripción.
- Detalles adicionales.
- Información adicional.

### 7.4 Información adicional

Se agregó validación de:

- Nombre obligatorio.
- Valor obligatorio.
- Máximo 300 caracteres.
- Máximo 15 campos.

### 7.5 Detalles adicionales

Se agregó validación de:

- Máximo 3 detalles.
- Nombre obligatorio.
- Valor obligatorio.
- Máximo 300 caracteres.

## 8. Validación de estructura oficial

El XSD oficial confirma:

- Raíz `guiaRemision`.
- Versión `1.1.0`.
- Código `06`.
- `infoTributaria`.
- `infoGuiaRemision`.
- `destinatarios`.
- `destinatario`.
- `detalles`.
- `detalle`.
- `infoAdicional`.

Orden confirmado:

1. `infoTributaria`.
2. `infoGuiaRemision`.
3. `destinatarios`.
4. `maquinaFiscal` opcional.
5. `infoAdicional` opcional.
6. `Signature` opcional.

Orden confirmado dentro de `infoGuiaRemision`:

1. `dirEstablecimiento`.
2. `dirPartida`.
3. `razonSocialTransportista`.
4. `tipoIdentificacionTransportista`.
5. `rucTransportista`.
6. `rise`.
7. `obligadoContabilidad`.
8. `contribuyenteEspecial`.
9. `fechaIniTransporte`.
10. `fechaFinTransporte`.
11. `placa`.

## 9. Catálogos y formatos

### Transportista

El XSD permite tipos 04-08.

### Fechas

El XSD requiere formato `dd/mm/yyyy`.

El builder convierte fechas ISO `yyyy-mm-dd` a `dd/mm/yyyy`.

### Cantidad

El XSD permite decimal con:

- Máximo 18 dígitos.
- Máximo 6 decimales.
- Valor mínimo 0.

El builder imprime seis decimales.

### Documentos sustento

El XSD requiere:

- `codDocSustento`: 2 dígitos.
- `numDocSustento`: `001-001-000000001`.
- `numAutDocSustento`: 10-49 dígitos.
- Fecha: `dd/mm/yyyy`.

### Información adicional

Máximo 15 campos.

Nombre y valor: 1-300 caracteres.

## 10. Firma electrónica

Se intentó una prueba criptográfica aislada con:

- Certificado P12 generado localmente.
- Contraseña de prueba.
- XML generado por IDON.
- `signXml` del firmador existente.

Resultado:

- La prueba no pudo completarse.
- El firmador lanzó `TypeError: Cannot read properties of undefined (reading 'sha1')`.
- No se generó XML firmado.

No se modificó el firmador compartido.

### Diferenciación

- XML válido antes de firmar: aprobado.
- Firma criptográfica válida: no probado.
- XML firmado íntegro: no probado.
- XML aceptado por el SRI: no probado.

## 11. Pruebas ejecutadas

### Sintaxis

- `node --check` de `remissionXml.js`.
- `node --check` de `remissionService.js`.
- `node --check` de `remissionPdf.js`.
- `node --check` de `remissionEmailService.js`.
- `node --check` de `routes/einvoicing.js`.

Resultado: aprobado.

### Pruebas unitarias

- `node --test test/remission-xsd.test.js src/services/remissionXml.test.js`.

Resultado:

- 11 pruebas aprobadas.
- 0 fallos.

### Build frontend

No se ejecutó build durante esta fase.

No hubo cambios frontend en esta fase.

### Operaciones no realizadas

- SQL.
- Migraciones.
- Consulta de base.
- Emisiones al SRI.
- Correos reales.
- Operaciones Git.

## 12. Limitaciones

- No se pudo confirmar la firma criptográfica con el firmador actual.
- No se realizó prueba SRI.
- No se realizó validación en ambiente de pruebas.
- No se realizó validación en producción.
- No se consultó una base de datos.
- No se probó concurrencia real.

## 13. Dictamen final

**XML DE GUÍAS DE REMISIÓN VALIDADO CONTRA EL XSD OFICIAL 1.1.0.**

El XML sin firmar generado por IDON cumple el XSD oficial utilizado.

El módulo está listo para continuar con pruebas controladas de:

- Firma criptográfica.
- Recepción SRI.
- Autorización SRI.

No se declara aprobada la firma ni la autorización tributaria.
