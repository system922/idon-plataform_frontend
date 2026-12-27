# Auditoría integral de rendimiento — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Alcance

Se inspeccionaron los proyectos:

- Frontend: `C:\Users\JEFFERSON\idon-plataform`
- Backend: `C:\Users\JEFFERSON\idon-plataform_backend`

La auditoría se concentró en:

- React y contexto global.
- Navegación, carga diferida y tamaño del bundle.
- Timers, polling y listeners.
- Socket.IO y reconexión.
- Solicitudes HTTP duplicadas.
- Redis, caché y cuotas.
- PostgreSQL y pool.
- Logs y procesamiento del event loop.
- Consumo de memoria y crecimiento de sesiones largas.

No se modificó código. No se ejecutó SQL, migraciones, Git, acceso a producción ni emisiones tributarias.

## 2. Resumen ejecutivo

El deterioro global de la laptop no se explica por una sola función. El diagnóstico confirma una combinación de trabajo continuo, conexiones Socket.IO incorrectas, polling de impresión, trabajo DDL repetido en PostgreSQL y re-renderizados amplios de React.

Los hallazgos con mayor impacto son:

1. **Polling de impresión cada 3 segundos** que consulta órdenes no impresas.
2. **DDL repetido**: `/ordenes/unprinted` ejecuta `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` en cada consulta.
3. **Sockets con namespace incorrecto** en impresión y alerta de órdenes.
4. **Tres sockets por flujo activo** y validación de cada conexión con múltiples consultas a PostgreSQL.
5. **Contexto global de sesión sin memoización**, capaz de re-renderizar decenas de consumidores.
6. **Navegación cargada por cada hook**, produciendo solicitudes HTTP y consultas SQL duplicadas.
7. **Set de órdenes impresas sin límite**, que crece durante sesiones largas.

La ralentización de Chrome y otros programas puede producirse cuando el navegador mantiene timers, sockets, solicitudes y renderizados continuos mientras el backend realiza consultas y DDL repetitivos. No se capturaron métricas de CPU/RAM de procesos reales; por tanto, el documento distingue evidencia verificable de riesgo pendiente.

## 3. Método y evidencia

Se realizó:

- inspección estática de archivos activos;
- búsqueda de timers, sockets, listeners, polling, caché y consultas;
- conteo de imports y consumidores de contexto;
- revisión de rutas HTTP y middleware;
- comprobación de parsing de URL de Socket.IO;
- medición de tamaño de archivos críticos;
- revisión de scripts y dependencias.

Comprobación técnica realizada:

```text
url('https://backend.example/api', '/socket.io')
```

El parser de `socket.io-client` produjo:

```text
path: "/api"
source: "https://backend.example/api"
```

Esto confirma que `io(API_BASE)` utiliza `/api` como namespace. El servidor backend registra únicamente el namespace por defecto mediante `io.on('connection')`.

No se inició el backend porque su arranque valida PostgreSQL y ejecuta migraciones de control-plane. Esa ejecución está prohibida por esta auditoría.

## 4. Hallazgos priorizados

| Prioridad | Hallazgo | Evidencia | Impacto |
|---|---|---|---|
| P0 | DDL ejecutado por cada polling de impresión | `ordenes.js:349-352`, `ordenes.js:410-413` | Locks/schema churn, CPU y espera de PostgreSQL |
| P0 | Polling HTTP cada 3 segundos | `useAutoPrint.js:9`, `useAutoPrint.js:85-107` | Red permanente de solicitudes y trabajo backend |
| P1 | Namespace Socket.IO incorrecto | `useAutoPrint.js:117`, `BusinessLayout.jsx:666`, `socket.js:222-224` | Conexiones rechazadas, reintentos y CPU/red |
| P1 | Múltiples sockets y validaciones DB por conexión | `useAutoPrint.js`, `BusinessLayout.jsx:664-688`, `useRealtimeSync.js:42-66`, `socket.js:44-123` | Conexiones, consultas y carga de PostgreSQL |
| P1 | Contexto de sesión sin memoización | `SessionContext.js:944-1001` | Re-render global de decenas de consumidores |
| P1 | Navegación cargada por cada hook | `useBusinessNavigation.js:13-49`, `App.js:193`, `RouteGuard.jsx:17`, `useEinvoicingPageAccess.js:38` | HTTP duplicado y consultas SQL/Redis duplicadas |
| P1 | N+1 de navegación en cache miss | `businessStatus.js:1249-1260` | Una consulta de features por módulo |
| P2 | Set de impresiones sin límite | `useAutoPrint.js:25`, `useAutoPrint.js:43-46` | Crecimiento de RAM en sesiones largas |
| P2 | Configuración de impresora solicitada por orden | `useAutoPrint.js:58-76`, `usePrinterService.js:13-15`, `usePrinterService.js:136-163` | HTTP adicional por cada orden |
| P2 | Logging síncrono de todas las solicitudes | `app.js:165`, `logger.js:3` | CPU/I/O de stdout y presión en logs |
| P2 | Bundle inicial amplio | `App.js:68 imports`, `businessRoutes.jsx:73 imports`, `businessRoutes.jsx:11 lazy` | Mayor LCP, CPU y RAM al iniciar |
| P2 | Redis sin coalescencia de cache miss | `businessStatus.js:1069-1093` | Comandos Redis y consultas concurrentes duplicadas |
| P3 | Pool PostgreSQL sin límites explícitos | `database.js:6-10` | Dependencia del valor por defecto `pg`, sin presupuesto definido |
| P3 | Sin compresión HTTP | `app.js:152-165` | Payloads mayores en respuestas de API |

## 5. Causas raíz detalladas

### 5.1 P0 — Polling de impresión cada 3 segundos

Archivo: `src/hooks/useAutoPrint.js`

- `POLL_INTERVAL = 3000`.
- `poll()` se ejecuta inmediatamente.
- `setInterval(poll, POLL_INTERVAL)` mantiene el trabajo activo.
- El polling solo se omite si QZ Tray no está activo.

Cuando QZ Tray está activo, cada 3 segundos:

1. se solicita `/ordenes/unprinted`;
2. se ejecuta una consulta SQL;
3. se ejecuta `ALTER TABLE`;
4. se procesa el resultado;
5. se marca cada orden;
6. se solicita configuración de impresora por orden.

Esto genera trabajo continuo incluso sin nuevas órdenes.

### 5.2 P0 — DDL repetido en cada consulta de impresión

Archivo backend: `src/routes/ordenes.js`

En `/ordenes/unprinted`:

```sql
ALTER TABLE "<schema>".pos_orders
ADD COLUMN IF NOT EXISTS printed BOOLEAN NOT NULL DEFAULT FALSE
```

La misma sentencia se ejecuta en `/ordenes/mark-printed`.

El DDL está dentro de rutas de alta frecuencia. Aunque `IF NOT EXISTS` evita duplicar la columna, PostgreSQL sigue procesando el comando y puede requerir locks de esquema. Esto es trabajo innecesario y puede afectar todas las operaciones del tenant.

Corrección recomendada:

- crear la columna mediante migración aprobada;
- eliminar `ALTER TABLE` de rutas runtime;
- verificar el esquema al arrancar o en una prueba de despliegue;
- no ejecutar DDL desde solicitudes HTTP.

### 5.3 P1 — Namespace Socket.IO incorrecto

Archivos:

- `src/hooks/useAutoPrint.js:117`
- `src/admin/layout/BusinessLayout.jsx:666`
- `src/pages/business/OrdersKitchenScreenPage.jsx:180`

Estos tres flujos pasan `API_BASE` o `REACT_APP_API_BASE`, que incluyen `/api`, a `io(...)`.

El parser de Socket.IO interpreta `/api` como namespace. El servidor backend:

- inicializa `new Server(...)`;
- usa `io.use(...)`;
- registra `io.on('connection')`.

No existe namespace `/api`. Esto puede generar `connect_error`, intentos repetidos y tráfico innecesario.

El hook `useRealtimeSync` sí elimina `/api`:

```js
const socketOrigin = API_BASE.replace(/\/api\/?$/, '');
```

La diferencia confirma que el origen correcto es el host sin `/api`.

Corrección recomendada:

- centralizar `SOCKET_ORIGIN`;
- eliminar `/api` en todos los clientes;
- usar un único helper de conexión;
- probar el namespace por defecto;
- observar `connect_error` y evitar reconexión infinita.

### 5.4 P1 — Sockets múltiples y validación DB por conexión

El layout de negocio monta:

- `useAutoPrint`, con socket propio;
- un socket adicional para `order_ready`.

Además, las páginas con `useRealtimeSync` crean otro socket.

Por cada socket, `createSocketAuthMiddleware`:

1. valida el token;
2. resuelve el tenant con consulta PostgreSQL;
3. consulta el usuario activo;
4. valida sucursal/punto de emisión con consulta PostgreSQL.

Archivos:

- `src/socket.js:44-123`
- `src/utils/tenantHelper.js:39-111`
- `src/utils/branchContext.js:29-107`

Cada conexión puede producir 3 consultas o más. Una reconexión repite el trabajo.

Corrección recomendada:

- compartir una sola conexión Socket.IO por sesión;
- crear un manager singleton;
- separar la suscripción a eventos de la conexión;
- desconectar al cerrar sesión;
- reutilizar validación de contexto;
- limitar reconexiones y aplicar backoff.

### 5.5 P1 — Contexto React global sin memoización

Archivo: `src/context/SessionContext.js`

El provider construye `const value = { ... }` en cada render y lo pasa directamente a:

```jsx
<SessionContext.Provider value={value}>
```

El objeto cambia de identidad en cada render.

Se encontraron 69 llamadas a `useSession()` en 67 archivos. El provider cambia por:

- carga de sesión;
- selección de negocio;
- sucursal;
- punto de emisión;
- caja;
- refresh;
- logout;
- actualización de usuario.

Con un provider no memoizado, todos esos consumidores pueden re-renderizar aunque solo hayan cambiado datos no usados.

Corrección recomendada:

- `useMemo` para el value del provider;
- separar contextos por dominio: sesión, negocio, sucursal/caja;
- usar selectores o hooks específicos;
- evitar funciones nuevas en el value;
- medir renders con React Profiler.

### 5.6 P1 — Navegación cargada por cada hook

Archivo: `src/hooks/useBusinessNavigation.js`

Cada instancia de `useBusinessNavigation()` ejecuta su propio `api.get('/business-status/navigation')`.

La ruta activa puede montar varias instancias:

- `App.js:193` — restauración de ruta;
- `RouteGuard.jsx:17` — autorización;
- `useEinvoicingPageAccess.js:38` — permisos de página;
- páginas individuales que también usan el hook.

No existe caché compartida en el frontend. La carga puede duplicarse tres veces al entrar a una página.

Corrección recomendada:

- crear un provider único de navegación;
- compartir una sola promesa por negocio;
- deduplicar solicitudes concurrentes;
- invalidar por versión de navegación;
- mantener caché de corto plazo.

### 5.7 P1 — N+1 de navegación en cache miss

Archivo backend: `src/routes/businessStatus.js`

La construcción de navegación:

1. consulta módulos;
2. recorre módulos;
3. consulta features por módulo.

Código: `for (const mod of modules)` y `SELECT ... features WHERE f.module_id = $2`.

Una navegación con `N` módulos ejecuta `N+1` consultas. Si el cache miss ocurre simultáneamente en tres solicitudes frontend, el trabajo puede multiplicarse por tres.

Corrección recomendada:

- obtener módulos y features en una sola consulta;
- usar `JSON_AGG` o una consulta con joins;
- agregar coalescencia de cache miss;
- limitar el tamaño del payload.

### 5.8 P2 — Set de órdenes impresas sin límite

Archivo: `src/hooks/useAutoPrint.js`

`printedIdsRef.current` es un `Set` creado una sola vez.

La clave se agrega al imprimir. Solo se elimina si ocurre una excepción. No existe límite ni limpieza por edad.

En una sesión prolongada con muchas órdenes, el Set conserva IDs indefinidamente. El crecimiento es lineal con la cantidad de órdenes procesadas.

Corrección recomendada:

- límite de 512/1024 IDs;
- TTL por ID;
- limpieza FIFO;
- persistencia mínima solo si es necesaria.

### 5.9 P2 — Configuración de impresora por orden

Archivo:

- `src/hooks/useAutoPrint.js:58-76`
- `src/services/usePrinterService.js:13-15`
- `src/services/usePrinterService.js:136-163`

Cada orden pasa por `print()`, y `print()` solicita `/settings/printer_main`.

Si el polling obtiene hasta 20 órdenes, se pueden realizar hasta 20 solicitudes adicionales de configuración.

Corrección recomendada:

- cargar configuración una sola vez;
- compartirla por sesión;
- invalidar solo cuando cambie;
- usar caché con TTL corto.

### 5.10 P2 — Logs síncronos de todas las solicitudes

Archivo:

- `src/app.js:165`
- `src/utils/logger.js:3`

El middleware registra cada request con `console.log`.

`logger.info` construye `new Date()` y escribe a stdout de forma síncrona. En producción, stdout puede convertirse en I/O de contenedor y almacenamiento remoto.

También `businessStatus.js` contiene múltiples `console.log` de navegación. Esto amplifica el volumen de logs en cada carga.

Corrección recomendada:

- usar logger estructurado asíncrono;
- registrar solo request-id, método, ruta, duración y estado;
- eliminar logs de payload y navegación;
- aplicar sampling para rutas frecuentes;
- configurar niveles por entorno.

### 5.11 P2 — Bundle inicial amplio

Evidencia:

- `App.js`: 68 imports.
- `businessRoutes.jsx`: 73 imports.
- Solo 11 componentes están declarados con `lazy`.

Muchas páginas y servicios se importan de forma eager. Esto aumenta el JavaScript inicial y puede aumentar RAM/CPU al iniciar Chrome.

No se midió el tamaño final del bundle. Este hallazgo es una oportunidad de optimización, no una prueba de impacto exacto.

Corrección recomendada:

- mantener lazy loading en rutas;
- separar módulos pesados: PDF, Excel, XLSX, gráficos y odontología;
- analizar el bundle antes de cambiar;
- definir presupuesto de chunk.

### 5.12 P2 — Redis sin coalescencia

Archivo: `src/routes/businessStatus.js`

La ruta realiza:

- dos `getCacheVersion`;
- un `getCache`;
- opcionalmente `setCache`.

Los hooks frontend pueden realizar tres solicitudes concurrentes. No existe un mecanismo que haga que las solicitudes concurrentes compartan el mismo cache miss.

Corrección recomendada:

- coalescer promesas por clave;
- invalidar caché por versión;
- evitar múltiples operaciones Redis por request;
- medir hit/miss y latencia.

### 5.13 P3 — Pool PostgreSQL sin presupuesto explícito

Archivo: `src/config/database.js`

El pool se crea con:

- `connectionString`;
- `ssl`;
- `options`.

No se configura `max`, `idleTimeoutMillis`, `connectionTimeoutMillis` ni `maxUses`.

El valor de `max` depende del default de `pg`. Esta configuración no demuestra una fuga, pero no permite controlar el presupuesto de conexiones bajo carga.

Corrección recomendada:

- definir `max` según capacidad del entorno;
- definir timeout de conexión;
- definir idle timeout;
- medir conexiones activas e idle;
- no aumentar el pool sin evidencia.

### 5.14 P3 — Sin compresión HTTP

Archivo: `src/app.js`

El middleware usa `express.json()` y `express.urlencoded()`, pero no se encontró `compression`.

Las respuestas grandes de reportes, inventario, clientes o navegación pueden transferir más bytes.

La compresión puede reducir ancho de banda, pero no debe aplicarse indiscriminadamente a respuestas pequeñas.

Corrección recomendada:

- habilitar compresión con umbral;
- excluir respuestas binarias;
- medir tamaño antes/después.

## 6. Flujo que amplifica el problema

En una sesión activa de negocio:

1. React monta `BusinessLayout`.
2. `useAutoPrint` inicia polling cada 3 segundos.
3. `useAutoPrint` intenta crear un socket con namespace `/api`.
4. `BusinessLayout` crea otro socket con namespace `/api`.
5. La página activa puede crear un tercer socket con namespace por defecto.
6. Cada socket valida contexto con PostgreSQL.
7. El polling realiza `/ordenes/unprinted`.
8. El backend ejecuta `ALTER TABLE`.
9. Si existen órdenes, se realizan solicitudes de configuración de impresora.
10. El contexto global de sesión puede re-renderizar múltiples consumidores.
11. La navegación puede solicitarse varias veces.
12. El cache miss de navegación puede ejecutar consultas N+1.

Este flujo explica por qué la laptop puede sentirse ralentizada incluso cuando el usuario no está realizando una operación visible.

## 7. Riesgos confirmados frente a riesgos pendientes

### Confirmado por código

- Polling cada 3 segundos.
- DDL runtime en rutas de polling.
- Namespace `/api` en sockets.
- Múltiples sockets.
- Contexto global no memoizado.
- Navegación duplicada por hook.
- Set de IDs sin límite.
- Configuración de impresora por orden.
- Logging de todas las solicitudes.
- N+1 de navegación.

### Pendiente de medición runtime

- Uso exacto de CPU por Chrome.
- Uso exacto de RAM por Chrome.
- Uso exacto de CPU por Node.
- Número real de sockets concurrentes.
- Latencia real de PostgreSQL.
- Hit/miss real de Redis.
- Tamaño real del bundle.
- LCP, INP y CLS reales.
- Crecimiento real de RAM en una sesión prolongada.

No se declararon cumplidos los objetivos de rendimiento del plan maestro.

## 8. Correcciones recomendadas por orden

### Primera intervención

1. Eliminar `ALTER TABLE` de `/ordenes/unprinted` y `/ordenes/mark-printed`.
2. Sustituir el polling de impresión por evento Socket.IO válido o aumentar el intervalo con evidencia.
3. Corregir el origen Socket.IO en los tres clientes.
4. Compartir una sola conexión Socket.IO.

### Segunda intervención

5. Memoizar el value de `SessionContext`.
6. Crear provider único de navegación.
7. Coalescer cache miss y convertir navegación a una consulta única.
8. Limitar el Set de IDs impresos.

### Tercera intervención

9. Caché de configuración de impresora.
10. Reducir logging.
11. Medir bundle y aplicar lazy loading a módulos pesados.
12. Definir presupuesto de pool PostgreSQL.
13. Evaluar compresión HTTP.

## 9. Pruebas requeridas antes de declarar una mejora

Toda corrección debe demostrar:

1. Estado anterior.
2. Problema reproducido.
3. Cambio técnico.
4. Prueba realizada.
5. Estado posterior.
6. Mejora medible.
7. Regresión funcional.

Mediciones mínimas:

- CPU de Chrome y Node.
- RAM de Chrome y Node.
- Número de sockets.
- Número de solicitudes HTTP por minuto.
- Número de consultas PostgreSQL por minuto.
- Número de comandos Redis por minuto.
- Latencia P50/P95/P99.
- LCP, INP y CLS.
- Tiempo de navegación entre módulos.
- Crecimiento de RAM después de 1, 4 y 8 horas.

## 10. Limitaciones

- No se ejecutó SQL.
- No se consultaron bases de datos.
- No se accedió a producción.
- No se ejecutaron migraciones.
- No se realizaron operaciones Git.
- No se inició el backend local.
- No se capturaron métricas reales de procesos del sistema.
- No se midió el bundle final.
- No se declaró aceptación SRI ni funcionalidad tributaria.

La auditoría es técnicamente verificable por archivos y líneas, pero requiere pruebas runtime controladas antes de afirmar porcentajes de mejora.

## 11. Dictamen

**RIESGO ALTO DE DEGRADACIÓN CONTINUA**

El código contiene mecanismos suficientes para explicar una ralentización progresiva:

- trabajo HTTP continuo;
- DDL repetido;
- sockets incorrectos;
- múltiples conexiones;
- re-renderizados globales;
- solicitudes de navegación duplicadas;
- crecimiento de memoria.

La prioridad inmediata es eliminar el DDL runtime y el polling cada 3 segundos, corregir los namespaces Socket.IO y compartir una sola conexión. Después debe medirse el impacto real antes de aplicar optimizaciones adicionales.
