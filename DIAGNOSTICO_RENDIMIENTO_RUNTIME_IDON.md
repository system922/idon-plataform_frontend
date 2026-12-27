# Diagnóstico de rendimiento runtime — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Resultado ejecutivo

El proceso que más recursos mostró en la instantánea real fue:

- `node.exe` PID 9168;
- comando: `craco start`;
- servidor de desarrollo frontend;
- working set: 49,72 MB;
- memoria privada: 1.009,65 MB;
- CPU acumulada: 128,36 segundos;
- CPU no aumentó durante una segunda medición de 30 segundos.

No se inició el backend. No se encontró un proceso backend Node activo.

La memoria privada de 1 GB no equivale a 1 GB de RAM física. Es memoria privada/commit; el working set indica aproximadamente 49 MB residentes. El proceso puede reservar memoria virtual elevada por Webpack, source maps y HMR.

## 2. Medición real realizada

### 2.1 Procesos Chrome

Instantánea:

- 7 procesos Chrome;
- working set total: 143,92 MB;
- memoria privada total: 238,36 MB;
- 3 procesos renderer visibles;
- GPU, red y almacenamiento activos.

La segunda medición de 30 segundos mostró CPU casi sin crecimiento:

- proceso principal Chrome: 13,53125 → 13,640625 segundos;
- renderer 1488: 0,078125 → 0,09375 segundos.

Esto no demuestra que Chrome esté consumiendo CPU continuamente. Tampoco permite atribuir los renderers a una pestaña concreta porque el proceso no expuso URL.

### 2.2 Procesos Node

Se encontraron 2 procesos Node:

- PID 9168: `craco start`;
- PID 14948: proceso padre de CRACO.

El proceso 9168 mostró:

- working set 49,72 MB;
- memoria privada 1.009,65 MB;
- CPU acumulada 128,36 segundos;
- CPU sin crecimiento en 30 segundos.

Este proceso es el candidato principal a consumo de memoria virtual y trabajo de desarrollo.

### 2.3 Artefacto frontend existente

El `build/` existente contiene:

- `main.dc6080d8.js`: 5,45 MB raw;
- `main.dc6080d8.js.map`: 31,57 MB;
- build report previo: 1,36 MB gzip para el main.

El artifact existente corresponde al build anterior a la Fase 2. No se ejecutó build nuevo y no se puede usar para probar el efecto de `React.lazy`.

## 3. Diagnóstico por prioridad

### P1 — Servidor de desarrollo frontend activo

Evidencia:

- proceso `craco start` activo;
- memoria privada elevada;
- `craco.config.js` usa el servidor de desarrollo;
- el proyecto usa Webpack/React Scripts.

Probabilidad:

- alta de que el servidor de desarrollo reserve memoria por bundles, source maps y HMR;
- baja de que el proceso esté usando CPU alta en reposo, porque el CPU no creció en 30 segundos.

Decisión:

- detener `craco start` cuando no se esté desarrollando;
- usar una build de producción para medir la experiencia real;
- no juzgar RAM de producción por el proceso de desarrollo.

Este cambio es operativo, no requiere modificar código.

### P2 — Polling de impresión cada 3 segundos

Archivo:

- `src/hooks/useAutoPrint.js`

Evidencia:

- `POLL_INTERVAL = 3000`;
- `setInterval(poll, 3000)`;
- `poll()` se ejecuta inmediatamente;
- el polling solo se omite si QZ Tray no está activo.

Impacto probable:

- solicitudes HTTP periódicas;
- trabajo backend periódico;
- navegación de red;
- CPU/GC cuando QZ Tray está activo.

Este es el proceso funcional más importante que sigue consumiendo trabajo cuando no hay una acción visible.

Decisión segura:

- mantener el polling como recuperación;
- no eliminarlo todavía;
- medir solicitudes por minuto con QZ Tray activo;
- validar que `new_order` sea fiable antes de reducir el intervalo.

### P3 — Timers de cocina y actualización

Archivos:

- `src/pages/business/OrdersKitchenScreenPage.jsx`
  - `setInterval(loadOrders, 30000)`;
- `src/hooks/useAppVersion.js`
  - chequeo cada 3 minutos.

Impacto:

- menor que el polling de impresión;
- aun así, el timer de cocina continúa en la página activa.

Decisión:

- no cambiar intervalos sin medición;
- detener timers al ocultar la pestaña o salir de la página cuando sea seguro.

### P4 — Sockets compartidos

Archivos:

- `src/services/socketManager.js`
- `src/hooks/useAutoPrint.js`
- `src/hooks/useRealtimeSync.js`
- `src/admin/layout/BusinessLayout.jsx`
- `src/pages/business/OrdersKitchenScreenPage.jsx`

La Fase 1 centralizó una conexión por contexto. La revisión estática confirma:

- origen sin `/api`;
- suscripciones individuales;
- ref count;
- desconexión al liberar la última suscripción.

No se inició Socket.IO real. No se puede afirmar que no existan reconexiones o listeners duplicados.

Decisión:

- mantener el manager;
- medir conexiones y `connect_error` en una sesión local autorizada;
- no modificar el manager sin evidencia runtime.

### P5 — Navegación y backend

La Fase 2 implementó:

- consulta agrupada de módulos/features;
- coalescencia de cache miss;
- logging reducido.

No se inició backend ni se consultó PostgreSQL.

No se puede medir:

- consultas reales;
- cache stampede real;
- latencia P50/P95/P99;
- uso del pool;
- Redis.

Decisión:

- conservar estas optimizaciones;
- no cambiar el pool;
- no habilitar compresión sin confirmar infraestructura y medir tamaño.

### P6 — Compresión HTTP

No se encontró middleware `compression` en el backend.

No se encontró dependencia `compression` en `package.json`.

Decisión:

- no instalar dependencias;
- probar compresión en una infraestructura autorizada;
- medir tamaño de respuestas JSON antes de habilitarla.

### P7 — Lazy loading

La Fase 2 convirtió rutas a `React.lazy`.

No se realizó build nuevo. El artifact existente no puede demostrar la reducción del JavaScript inicial.

Decisión:

- ejecutar build en una sesión autorizada;
- comparar `asset-manifest.json`, main chunk y chunks lazy;
- no declarar mejora porcentual hasta tener la comparación.

## 4. Qué consume más recursos

### Evidencia real

1. `craco start` mostró la mayor memoria privada.
2. Chrome mostró 7 procesos y 143,92 MB de working set.
3. CPU no creció significativamente en 30 segundos.

### Evidencia estática

1. `useAutoPrint` mantiene polling cada 3 segundos.
2. El backend conserva `ALTER TABLE` dentro de rutas de impresión.
3. La navegación usa una consulta agrupada y coalescencia.
4. Socket.IO usa un manager compartido.

## 5. Cambio de mayor beneficio

Para el entorno observado, el cambio operativo de mayor beneficio es:

**detener el servidor de desarrollo cuando no se esté desarrollando**.

El proceso `craco start` mostró memoria privada elevada y es el único proceso Node activo observado.

Para el uso normal de la aplicación, el cambio técnico de mayor beneficio probable es:

**comprobar que `new_order` es fiable y, después, reducir o eliminar el polling de impresión sin perder recuperación**.

Este cambio requiere medición runtime y prueba de:

- desconexión/reconexión;
- pérdida de evento;
- QZ Tray desconectado;
- órdenes pendientes;
- impresiones duplicadas.

## 6. Cambios seguros ahora

- detener `craco start` al finalizar desarrollo;
- cerrar pestañas innecesarias;
- mantener el polling actual;
- mantener el manager Socket.IO;
- mantener el DDL existente;
- no cambiar el pool PostgreSQL;
- no instalar compresión;
- no ejecutar build en esta fase.

## 7. Requiere autorización

- iniciar backend local con PostgreSQL;
- consultar bases de datos;
- ejecutar migraciones;
- cambiar DDL runtime;
- modificar el pool;
- habilitar compresión;
- ejecutar build de producción;
- medir producción o staging.

## 8. Procedimiento mínimo para completar medición

1. En Chrome DevTools:
   - Performance → grabar 5 minutos;
   - Memory → heap snapshot antes/después;
   - Network → filtrar `/ordenes/unprinted`.
2. En Task Manager:
   - registrar Chrome y Node cada 60 segundos;
   - distinguir working set y commit.
3. Con QZ Tray activo:
   - contar `/ordenes/unprinted`;
   - contar `/settings/printer_ticket`;
   - contar conexiones Socket.IO.
4. Con backend local autorizado:
   - registrar consultas por request;
   - registrar latencia P50/P95/P99;
   - registrar conexiones PostgreSQL;
   - registrar Redis commands.
5. Ejecutar build autorizado:
   - comparar main chunk;
   - comparar chunks lazy;
   - comparar gzip.

## 9. Limitaciones

- no se inició backend;
- no se consultó PostgreSQL;
- no se accedió a producción;
- no se ejecutó SQL;
- no se ejecutaron migraciones;
- no se ejecutó build;
- no se modificó código;
- no se atribuyó una pestaña Chrome a IDON;
- no se midió Redis;
- no se midió event loop;
- no se midió LCP/INP/CLS.

## 10. Dictamen

**DIAGNÓSTICO RUNTIME COMPLETADO SIN MODIFICAR CÓDIGO**

El mayor recurso observado fue el servidor de desarrollo `craco start`, con memoria privada elevada pero CPU estable.

El trabajo continuo más probable en la aplicación es el polling de impresión cada 3 segundos. La corrección de mayor beneficio requiere medir su tráfico real y comprobar la confiabilidad de `new_order`.

No se declaran porcentajes de mejora ni una causa única. Se requiere una medición controlada de Chrome, QZ Tray y backend local autorizado antes de cambiar intervalos o eliminar mecanismos.
