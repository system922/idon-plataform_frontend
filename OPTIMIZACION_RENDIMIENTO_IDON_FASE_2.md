# Optimización de rendimiento — Fase 2

Fecha: 21 de diciembre de 2026

## 1. Alcance

Se trabajó sobre:

- Frontend: `C:\Users\JEFFERSON\idon-plataform`
- Backend: `C:\Users\JEFFERSON\idon-plataform_backend`

Referencia obligatoria:

- `AUDITORIA_INTEGRAL_RENDIMIENTO_IDON.md`
- `OPTIMIZACION_RENDIMIENTO_IDON_FASE_1.md`
- `VALIDACION_RENDIMIENTO_IDON_FASE_1.md`
- `CORRECCION_DEDUPLICACION_NAVEGACION_IDON.md`

No se reconstruyó la Fase 1.

No se modificaron:

- facturación electrónica;
- notas de crédito;
- notas de débito;
- guías de remisión;
- anulaciones;
- procesos financieros;
- provisioner tenant;
- aislamiento multinegocio;
- permisos ni reglas de negocio.

No se ejecutó SQL, migraciones, acceso a producción, operaciones Git ni cambios de rama.

No se ejecutó build en esta fase.

## 2. Problemas encontrados

### 2.1 N+1 en navegación

La ruta `/api/business-status/navigation`:

- consultaba módulos;
- recorría módulos;
- ejecutaba una consulta de features por módulo.

El número de consultas crecía con la cantidad de módulos.

### 2.2 Cache stampede de navegación

Los cache misses concurrentes podían ejecutar la misma carga de módulos/features en paralelo.

El frontend ya deduplicaba solicitudes concurrentes, pero el backend no protegía la carga compartida de módulos/features.

### 2.3 Carga inicial del frontend

`businessRoutes.jsx` importaba de forma eager 70 páginas de negocio.

`App.js` importaba de forma eager 37 páginas administrativas, owner y de negocio.

Esto cargaba código de módulos que el usuario podía nunca utilizar.

### 2.4 Logging síncrono por request

`app.js` ejecutaba `logger.info` en cada solicitud.

El logger usa `console.log`, por lo que cada request generaba serialización y escritura de log aun cuando la solicitud era normal.

## 3. Causas raíz

### Navegación

- consultas separadas por módulo;
- ausencia de coalescencia de carga de módulos/features;
- caché Redis solo protegía el resultado final, no el trabajo concurrente de cache miss.

### Frontend

- páginas de rutas cargadas mediante imports estáticos;
- ausencia de `React.lazy` para módulos administrativos y de negocio;
- importación de dependencias pesadas aunque el usuario no entrara a esa ruta.

### Logging

- middleware de request registraba todas las solicitudes;
- el logger era síncrono;
- no había umbral de duración ni clasificación por estado.

## 4. Optimizaciones implementadas

### 4.1 Consulta única de módulos/features

Archivo:

- `src/routes/businessStatus.js`

Se agregó `loadNavigationModules()` con una única consulta:

- módulos;
- `business_features`;
- features;
- orden de módulos;
- orden de features.

Los resultados se agrupan en memoria mediante `groupNavigationRows`.

Se reemplazaron:

- consulta de módulos + loop de consultas de features;
- consulta de módulos + loop de consultas de features para empleado tenant.

Resultado estático:

- una consulta de módulos/features por cache miss;
- no se ejecuta una consulta adicional por módulo.

### 4.2 Coalescencia de cache miss

Archivo:

- `src/routes/businessStatus.js`
- `src/utils/navigationRows.js`

Se agregó un registro de solicitudes pendientes por:

- negocio;
- schema tenant.

Las solicitudes concurrentes idénticas reutilizan la misma promesa.

La limpieza solo elimina la promesa si sigue siendo la entrada actual. Una solicitud antigua no elimina una nueva.

Esto protege el trabajo de módulos/features ante solicitudes simultáneas sin mezclar usuarios, negocios o tenants.

### 4.3 Carga diferida de rutas

Archivos:

- `src/routes/businessRoutes.jsx`
- `src/App.js`

Se convirtió a `React.lazy`:

- 70 páginas de negocio previamente eager;
- 37 páginas administrativas, owner y de negocio en `App.js`.

Las páginas se cargan al entrar a la ruta correspondiente.

`App.js` ya usa `Suspense`; `businessRoutes.jsx` se renderiza dentro de ese límite.

La modificación no cambia:

- rutas;
- permisos;
- guards;
- parámetros;
- contratos de componentes.

### 4.4 Logging de request optimizado

Archivo:

- `src/app.js`

El middleware ya no registra todas las solicitudes normales.

Ahora registra únicamente:

- respuestas con estado 4xx/5xx;
- solicitudes que tardan 750 ms o más.

Se mantiene el registro de errores y operaciones lentas. `/health` permanece sin logging de request.

## 5. Archivos modificados

Frontend:

- `src/App.js`
- `src/routes/businessRoutes.jsx`
- `src/performanceRoutes.test.js`

Backend:

- `src/routes/businessStatus.js`
- `src/utils/navigationRows.js`
- `src/app.js`
- `test/navigation-rows.test.js`

No se modificó el provisioner.

## 6. Pruebas ejecutadas

### 6.1 Frontend

Comando:

```text
npx react-scripts test --watchAll=false --runTestsByPath
src/performanceRoutes.test.js
src/hooks/useBusinessNavigation.test.js
src/services/socketManager.test.js
```

Resultado:

- 3 suites aprobadas;
- 10 pruebas aprobadas;
- 0 fallos.

Cobertura:

- compilación de `App.js`;
- compilación de `businessRoutes.jsx`;
- deduplicación de navegación;
- compartición de socket.

El test de rutas usa mocks de `react-router-dom` y `jspdf` para validar la carga de módulos sin iniciar navegador ni servicios.

### 6.2 Backend

Comando:

```text
node --test test/navigation-rows.test.js
node --check src/routes/businessStatus.js
node --check src/app.js
```

Resultado:

- 2 pruebas aprobadas;
- 0 fallos;
- sintaxis de ambos archivos aprobada.

Cobertura:

- agrupación de módulos/features;
- coalescencia concurrente;
- limpieza segura de promesas.

### 6.3 Build

No se ejecutó build, conforme a la instrucción actual.

No se generaron archivos de producción ni se modificó `public/meta.json`.

## 7. Comparación antes/después

### Antes

- navegación: módulo + consulta de features por módulo;
- cache miss concurrente: carga de módulos/features duplicada;
- rutas de negocio: 70 imports eager;
- páginas administrativas/owner: 37 imports eager;
- request logger: una escritura por request.

### Después

- navegación: una consulta agrupada;
- cache miss concurrente: promesa compartida por negocio/schema;
- rutas de negocio: 81 declaraciones lazy en total;
- páginas App: 37 declaraciones lazy;
- request logger: solo 4xx/5xx o solicitudes lentas.

No se inventaron porcentajes de mejora.

No se midieron:

- CPU;
- RAM;
- LCP;
- INP;
- CLS;
- tamaño final del bundle;
- tiempo de respuesta real;
- consultas PostgreSQL reales;
- comandos Redis reales.

## 8. Riesgos y regresiones

### Lazy loading

Riesgo:

- una página puede tardar más en el primer acceso.
- una ruta puede mostrar el fallback de `Suspense`.

Mitigación:

- `Suspense` ya existe en `App.js`;
- el test compila `App.js` y `businessRoutes.jsx`;
- no cambian rutas ni guards.

### Consulta agrupada

Riesgo:

- diferencias de orden o agrupación.

Mitigación:

- `ORDER BY` conserva orden de módulos/features;
- prueba pura valida agrupación;
- la salida conserva `id`, `code`, `name`, `icon`, `description`.

### Coalescencia

Riesgo:

- una solicitud fallida puede quedar registrada.

Mitigación:

- limpieza en resolve y reject;
- comparación de identidad antes de eliminar.

### Logging

Riesgo:

- se elimina el registro normal de todas las solicitudes.

Mitigación:

- se conservan 4xx/5xx;
- se conservan solicitudes lentas;
- `/health` no tenía valor operativo en el log normal.

## 9. Optimizaciones pendientes

- medir tamaño real del bundle;
- medir tiempo de navegación;
- medir CPU/RAM;
- medir consultas PostgreSQL reales;
- medir Redis hit/miss y cache stampede;
- evaluar compresión HTTP;
- evaluar caché HTTP cuando sea apropiada;
- revisar configuración del pool PostgreSQL;
- probar el lazy loading en rutas reales;
- medir el bloqueo del event loop.

No se modificó el pool PostgreSQL.

No se añadió compresión porque la dependencia no está disponible sin instalación.

## 10. Restricciones respetadas

- no se ejecutó SQL;
- no se consultaron bases de datos;
- no se ejecutaron migraciones;
- no se modificó el provisioner;
- no se accedió a producción;
- no se realizaron operaciones Git;
- no se modificaron módulos tributarios;
- no se modificaron procesos financieros;
- no se instalaron dependencias;
- no se introdujeron botones manuales;
- no se eliminó sincronización;
- no se ejecutó build.

## 11. Dictamen

**FASE 2 IMPLEMENTADA CON VALIDACIÓN LOCAL**

Se implementaron optimizaciones de bajo riesgo y causa identificada:

- navegación sin N+1;
- coalescencia de cache miss;
- carga diferida de rutas;
- logging de request reducido.

La Fase 2 requiere medición runtime antes de declarar una reducción porcentual de recursos.
