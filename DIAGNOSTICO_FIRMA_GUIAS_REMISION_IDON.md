# Diagnóstico de Firma Electrónica — Guías de Remisión IDON Control

Fecha: 2026-12-21

## 1. Causa raíz

El error:

`TypeError: Cannot read properties of undefined (reading 'sha1')`

se producía en el firmador compartido, no en el generador de Guías.

El objeto `forge2.md` estaba indefinido porque el paquete `osodreamer-sri-xml-signer` cargaba `node-forge` mediante:

```js
import * as forge2 from "node-forge";
```

En el entorno ESM de Node, el namespace puede contener únicamente `default`.

El código esperaba:

```js
forge2.md.sha1.create()
```

pero `forge2.md` era `undefined`.

El error no dependía de la llamada de Guías ni del certificado.

## 2. Archivo y línea del error

Antes del parche:

- Archivo: `node_modules/osodreamer-sri-xml-signer/dist/index.mjs`
- Línea aproximada: 923
- Función: `HashProviderImplement.sha1Base64`
- Código:

```js
const md3 = forge2.md.sha1.create();
```

Actualmente el archivo instalado contiene el parche:

- `index.mjs:937-941`
- `forge2` se obtiene mediante:

```js
var forge2 = _forge2Import.default || _forge2Import;
```

También está parcheado el signer RSA:

- `index.mjs:920-921`

```js
var forge = _forgeImport.default || _forgeImport;
```

## 3. Dependencia involucrada

- Paquete: `osodreamer-sri-xml-signer`
- Versión: `0.3.0`
- Dependencia criptográfica: `node-forge`
- Versión instalada: `1.4.0`
- Entorno: Node.js ESM.

El problema no fue una incompatibilidad de `node-forge` 1.4.0. La API `md.sha1` existe.

El problema fue el import ESM de `node-forge` dentro del firmador.

## 4. Comparación con facturas, NC y ND

Las llamadas son equivalentes:

### Factura

```js
signXml({
  p12Buffer: new Uint8Array(p12Buffer),
  password: cfg.p12_password || '',
  xmlBuffer: new TextEncoder().encode(generatedXml),
})
```

### Nota de crédito

```js
signXml({
  p12Buffer: new Uint8Array(await getSignatureBuffer(config)),
  password: config.p12_password || '',
  xmlBuffer: new TextEncoder().encode(buildCreditNoteXml(...)),
})
```

### Nota de débito

```js
signXml({
  p12Buffer: new Uint8Array(await getSignatureBuffer(config)),
  password: config.p12_password || '',
  xmlBuffer: new TextEncoder().encode(buildDebitNoteXml(...)),
})
```

### Guía

```js
signXml({
  p12Buffer: new Uint8Array(await getSignatureBuffer(config)),
  password: config.p12_password || '',
  xmlBuffer: new TextEncoder().encode(xml),
})
```

No hay diferencia funcional en los parámetros.

Guías utiliza el mismo firmador, el mismo certificado y el mismo flujo de firma.

## 5. Corrección aplicada

El proyecto ya contiene el parche compartido:

- `scripts/patch-osodreamer.js`
- Script `postinstall`.

El parche transforma los imports ESM de `node-forge`:

```js
import * as _forgeImport from "node-forge";
var forge = _forgeImport.default || _forgeImport;
```

Y:

```js
import * as _forge2Import from "node-forge";
var forge2 = _forge2Import.default || _forge2Import;
```

Se decidió no modificar el firmador compartido directamente.

Se mantiene la corrección en `scripts/patch-osodreamer.js`, aplicada por `postinstall`.

## 6. Resultado de la prueba aislada

Se creó una prueba aislada que:

1. Genera XML real de Guía con `buildRemissionXml`.
2. Usa un P12 de prueba local.
3. Usa la contraseña `test`.
4. Ejecuta `signXml`.
5. Verifica presencia de `ds:Signature`.
6. Verifica presencia de `ds:SignedInfo`.
7. Verifica presencia de `ds:SignatureValue`.
8. Canonicaliza `SignedInfo`.
9. Extrae el certificado X509.
10. Verifica la firma con `crypto.verify`.
11. Valida el XML firmado contra el XSD oficial 1.1.0.

Resultado:

- Firma generada: aprobado.
- Verificación criptográfica: aprobado.
- XML firmado válido contra XSD: aprobado.

Prueba:

- `test/remission-signature.test.js`

## 7. Resultado de verificación criptográfica

La prueba utiliza:

- `RSA-SHA1`.
- Canonicalización XML C14N.
- Clave pública extraída del certificado del P12.
- `SignatureValue` extraído del XML firmado.

Resultado:

`Verified OK`

La firma fue verificada criptográficamente.

## 8. Pruebas de regresión

Ejecutadas:

- `test/credit-note-sri.test.js`
- `test/debitNoteIvaCatalog.test.js`
- `test/remission-xsd.test.js`
- `src/services/remissionXml.test.js`
- `test/remission-signature.test.js`

Resultado:

- 21 pruebas aprobadas.
- 0 fallos.

Las pruebas existentes de NC y ND siguieron aprobadas.

## 9. Certificado de prueba

Archivo de prueba:

- `test/fixtures/sri/test-signing.p12`
- SHA-256:
  `2B81DD0E9BC1DB346404CCC9EFF578E86EA3B8AC3CF5D2AB5A762D55F3DF022C`

El P12 es exclusivamente de prueba.

No contiene certificados ni contraseñas de producción.

## 10. Riesgos pendientes

- El parche se aplica mediante `postinstall`; si `node_modules` se restaura sin ejecutar postinstall, el error puede reaparecer.
- No se realizó firma con certificado real de producción.
- No se realizó firma con certificados reales de ANFAC, Banco Central, Security Data, Uanataca o FirmaSegura.
- No se realizó prueba SRI.
- No se realizó validación de autorización.

## 11. Dictamen final

**CAUSA RAÍZ IDENTIFICADA Y FIRMA DE GUÍA VERIFICADA CRIPTOGRÁFICAMENTE.**

La integración de Guías utiliza el mismo mecanismo de firma que facturas, NC y ND.

El error `sha1` estaba en el firmador compartido sin parche ESM.

El parche existente en `scripts/patch-osodreamer.js` corrige la carga de `node-forge`.

La prueba aislada confirmó:

- XML firmado.
- Firma criptográfica válida.
- XML firmado compatible con XSD oficial.

Pendiente únicamente:

- Prueba con certificado real.
- Recepción y autorización SRI.
