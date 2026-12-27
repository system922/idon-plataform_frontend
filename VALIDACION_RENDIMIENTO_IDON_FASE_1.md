# Validación funcional y de rendimiento — Fase 1

Fecha: 21 de diciembre de 2026

## 1. Alcance

Se validó la Fase 1 usando como referencia:

- `AUDITORIA_INTEGRAL_RENDIMIENTO_IDON.md`
- `OPTIMIZACION_RENDIMIENTO_IDON_FASE_1.md`

Proyectos:

- Frontend: `C:\Users\JEFFERSON\idon-plataform`
- Backend: `C:\Users\JEFFERSON\idon-plataform_backend`

Esta fase fue exclusivamente de validación:

- no se modificaron archivos fuente;
- no se ejecutó SQL;
- no se consultaron bases de datos;
- no se ejecutaron migraciones;
- no se accedió a producción;
- no se realizaron operaciones Git;
- no se instalaron dependencias;
- no se inició el backend;
- no se enviaron documentos al SRI;
- no se realizaron operaciones financieras reales.

## 2. Resumen ejecutivo

Dictamen: **APROBADO CON OBSERVACIONES**

Se aprobaron localmente:

- normalización del origen Socket.IO;
- compartición de una sola conexión por contexto;
- liberación individual de suscripciones;
- deduplicación de solicitudes concurrentes de navegación;
- sintaxis de los archivos backend auditados.

Se encontró una observación funcional:

- la clave de deduplicación de navegación no incluye el usuario;
- un cambio de usuario concurrente con una solicitud pendiente puede reutilizar la solicitud del usuario anterior.

La Fase 1 puede continuar a la siguiente etapa, pero antes debe ejecutarse una prueba manual de reconexión, impresión con QZ Tray y cambio de usuario.

## 3. Evidencia ejecutada

### 3.1 Pruebas frontend locales

Comando:

```text
npx react-scripts test --watchAll=false --runTestsByPath
src/services/socketManager.test.js
src/hooks/useBusinessNavigation.test.js
src/components/SidebarModern.test.jsx
```

Resultado:

- 3 suites aprobadas;
- 6 pruebas aprobadas;
- 0 fallos;
- 0 omitidas.

Pruebas cubiertas:

- origen Socket.IO sin `/api`;
- una conexión compartida;
- liberación individual;
- deduplicación de navegación concurrente;
- regresión del sidebar propietario.

### 3.2 Sintaxis backend

Comando:

```text
node --check src/socket.js
node --check src/app.js
node --check src/routes/ordenes.js
```

Resultado:

- 3 archivos aprobados;
- no se inició el backend;
- no se abrió conexión a PostgreSQL.

### 3.3 Build

No se volvió a ejecutar el build en esta validación.

El build modifica `public/meta.json` y genera `build/`, por lo que no se ejecutó para respetar la restricción de no modificar archivos.

La Fase 1 ya reportó un build previo exitoso. Esa evidencia no se considera una ejecución nueva de esta fase.

## 4. Validación de Socket.IO

| Comprobación | Clasificación | Evidencia / resultado |
|---|---|---|
| Una conexión compartida por sesión | APROBADA | `socketManager.test.js` verifica una sola llamada a `io()` para dos suscripciones |
| Origen correcto sin `/api` | APROBADA | Prueba local: `http://localhost:4000/api` → `http://localhost:4000` |
| Autenticación del socket | PENDIENTE DE PRUEBA MANUAL | La prueba usa token ficticio; no se inició servidor autenticado |
| Reconexión después de perder conectividad | PENDIENTE DE PRUEBA MANUAL | No se probó desconexión/reconexión real |
| Liberación individual de suscripciones | APROBADA | La prueba verifica `off()` y que el socket no se desconecta tras liberar una suscripción |
| Ausencia de listeners duplicados | PENDIENTE DE PRUEBA MANUAL | La prueba no observa listeners reales en servidor |
| Ausencia de eventos entre negocios/sesiones | PENDIENTE DE PRUEBA MANUAL | Requiere dos sesiones y servidor local autorizado |
| Desconexión al cerrar sesión | PENDIENTE DE PRUEBA MANUAL | No se ejecutó el flujo completo de logout |
| Cambio de negocio y sucursal | PENDIENTE DE PRUEBA MANUAL | Requiere cambio real de contexto y observación del socket |

### Evidencia estática

Archivos:

- `src/services/socketManager.js`
- `src/hooks/useAutoPrint.js`
- `src/hooks/useRealtimeSync.js`
- `src/admin/layout/BusinessLayout.jsx`
- `src/pages/business/OrdersKitchenScreenPage.jsx`

El manager:

- normaliza el origen eliminando `/api`;
- usa `forceNew: true`;
- comparte `sharedSocket`;
- usa una clave de contexto con token, negocio, sucursal y punto de emisión;
- libera cada handler con `off()`;
- desconecta solo cuando el ref count llega a cero.

Riesgo pendiente:

- no se verificó una reconexión real;
- no se verificó autenticación contra el middleware backend;
- no se verificó el aislamiento entre dos sesiones.

## 5. Validación de impresión automática

| Comprobación | Clasificación | Evidencia / resultado |
|---|---|---|
| Recepción de `new_order` | PENDIENTE DE PRUEBA MANUAL | El handler está conectado al manager, pero no se emitió evento real |
| Detección de órdenes pendientes | PENDIENTE DE PRUEBA MANUAL | Requiere una orden controlada |
| Impresión mediante QZ Tray | PENDIENTE DE PRUEBA MANUAL | Requiere QZ Tray y impresora local |
| Prevención de impresiones duplicadas | PENDIENTE DE PRUEBA MANUAL | Se inspeccionó `printedIdsRef`, pero no se ejecutó impresión |
| Recuperación mediante polling | PENDIENTE DE PRUEBA MANUAL | El polling se conserva, pero no se ejecutó |
| Socket desconectado | PENDIENTE DE PRUEBA MANUAL | Requiere desconectar el socket y esperar el polling |
| QZ Tray desconectado | PENDIENTE DE PRUEBA MANUAL | Requiere desconectar QZ Tray |
| Caché de configuración de impresora | PENDIENTE DE PRUEBA MANUAL | No existe prueba automática de caché |
| Límite de 512 IDs | PENDIENTE DE PRUEBA MANUAL | El límite está en código, pero no se probó con 513 IDs |

### Evidencia estática

Archivo:

- `src/hooks/useAutoPrint.js`

Se confirmó:

- `POLL_INTERVAL = 3000`;
- el polling sigue activo;
- `new_order` usa el manager compartido;
- `MAX_PRINTED_IDS = 512`;
- el Set elimina el ID más antiguo al superar el límite.

Se confirmó también:

- `src/services/usePrinterService.js` usa caché por negocio y clave;
- `src/pages/business/CoreSettingsPage.jsx` invalida la caché al guardar.

No se eliminó ningún `ALTER TABLE`.

### Pasos de prueba manual recomendados

1. Activar QZ Tray y una impresora local.
2. Crear una orden controlada.
3. Confirmar una sola impresión.
4. Repetir el evento `new_order` y confirmar que no se duplica.
5. Desconectar el socket y confirmar que el polling recupera la orden.
6. Desconectar QZ Tray y confirmar que no se pierde la orden.
7. Reconectar QZ Tray y confirmar que la orden pendiente se procesa.
8. Cambiar la configuración de impresora y confirmar la invalidación.
9. Procesar más de 512 IDs y confirmar que el Set no crece indefinidamente.

No realizar estas pruebas con órdenes financieras reales.

## 6. Validación de navegación y sesión

| Comprobación | Clasificación | Evidencia / resultado |
|---|---|---|
| Deduplicación concurrente | APROBADA | Prueba local: dos hooks producen una sola llamada |
| Carga de navegación | APROBADA | Prueba local entrega `modules: []` y finaliza carga |
| Actualización de permisos | PENDIENTE DE PRUEBA MANUAL | Requiere cambiar permisos y recargar contexto |
| Cambio de negocio | PENDIENTE DE PRUEBA MANUAL | Requiere dos negocios controlados |
| Cambio de sucursal | PENDIENTE DE PRUEBA MANUAL | Requiere cambio real de sucursal |
| Cambio de usuario | FALLIDA | La clave de deduplicación no incluye el usuario |
| Cierre de sesión | PENDIENTE DE PRUEBA MANUAL | Requiere logout real |
| Información obsoleta del contexto anterior | PENDIENTE DE PRUEBA MANUAL | El guard `active` está presente, pero no se probó runtime |
| Renderizados innecesarios | PENDIENTE DE PRUEBA MANUAL | Requiere React Profiler y medición real |

### Hallazgo de navegación por cambio de usuario

Archivo:

- `src/hooks/useBusinessNavigation.js`

La clave de solicitud contiene:

- negocio;
- sucursal;
- punto de emisión;
- rol.

No contiene el ID del usuario.

Si el usuario cambia mientras una solicitud anterior sigue pendiente, ambos consumidores pueden reutilizar la misma promesa. Esto puede mostrar permisos del usuario anterior durante el cambio.

Corrección propuesta, no aplicada:

- incluir el ID de usuario en la clave;
- invalidar solicitudes pendientes al cerrar sesión;
- conservar la limpieza de datos al cambiar contexto.

### Evidencia de contexto de sesión

Archivo:

- `src/context/SessionContext.js`

Se confirmó:

- `useMemo` para el value del provider;
- callbacks estabilizados;
- `login` convertido a `useCallback`.

No se ejecutó React Profiler, por lo que no se declara una reducción porcentual de renders.

## 7. Rendimiento

| Métrica | Clasificación | Resultado |
|---|---|---|
| Solicitudes HTTP por minuto | NO EJECUTADA | No se inició la aplicación ni se capturó tráfico |
| Conexiones Socket.IO | NO EJECUTADA | No se inició servidor/socket real |
| Eventos recibidos | NO EJECUTADA | No se emitieron eventos reales |
| Solicitudes de configuración de impresora | NO EJECUTADA | No se ejecutó QZ Tray/impresión |
| Renderizados React | NO EJECUTADA | No se usó React Profiler |
| CPU/RAM de Chrome | NO EJECUTADA | No hay medición atribuible a una sesión controlada |
| CPU/RAM de Node.js | NO EJECUTADA | Backend no iniciado por restricción |
| Tiempo de navegación | NO EJECUTADA | No se realizó navegación runtime |

No se inventaron métricas ni porcentajes de mejora.

La evidencia disponible es:

- pruebas locales;
- validación estática;
- sintaxis backend;
- pruebas de deduplicación;
- pruebas de compartición de socket.

## 8. DDL y PostgreSQL

Se verificó que las sentencias `ALTER TABLE` permanecen en:

- `src/routes/ordenes.js`

No se eliminaron.

Se confirmó que el provisioner contiene `printed`, pero no se pudo demostrar que todos los tenants existentes tengan la columna garantizada.

Clasificación:

- **PENDIENTE DE PRUEBA MANUAL / AUTORIZACIÓN**

La eliminación requiere:

- migración autorizada;
- validación de tenants existentes;
- prueba de despliegue;
- no ejecución SQL en esta fase.

## 9. Riesgos pendientes

1. Reconexión real no comprobada.
2. Autenticación real del socket no comprobada.
3. Aislamiento entre sesiones/negocios no comprobado.
4. Impresión real con QZ Tray no comprobada.
5. Recuperación por polling no comprobada runtime.
6. Caché de impresora no probada con invalidación real.
7. Cambio de usuario puede reutilizar navegación anterior.
8. No se midieron CPU, RAM, LCP, INP, CLS ni renderizados.
9. DDL runtime permanece pendiente.

## 10. Pruebas manuales requeridas

### Socket.IO

- iniciar backend local autorizado;
- abrir dos sesiones de negocios distintos;
- verificar que ninguna recibe eventos ajenos;
- desconectar red;
- confirmar reconexión;
- cerrar sesión;
- confirmar desconexión;
- cambiar negocio/sucursal;
- confirmar que el socket anterior se libera.

### Impresión

- usar una orden controlada;
- activar QZ Tray;
- confirmar una impresión;
- repetir evento;
- confirmar no duplicado;
- desconectar socket;
- confirmar recuperación por polling;
- desconectar QZ Tray;
- confirmar que la orden no se pierde;
- confirmar caché de impresora;
- probar más de 512 IDs.

### Navegación

- cambiar usuario en el mismo negocio;
- confirmar que no se reutiliza navegación anterior;
- cambiar permisos;
- cambiar negocio;
- cambiar sucursal;
- cerrar sesión;
- confirmar que no queda información del contexto anterior.

## 11. Dictamen final

**APROBADO CON OBSERVACIONES**

La Fase 1 está lista para continuar a la siguiente etapa desde el punto de vista de las pruebas locales:

- la compartición de socket está implementada;
- el origen se normaliza;
- las suscripciones se liberan;
- la navegación concurrente se deduplica;
- el contexto de sesión está memoizado;
- el polling de impresión permanece como recuperación;
- los `ALTER TABLE` no fueron eliminados.

No se declara aprobación funcional completa porque:

- falta prueba runtime de reconexión;
- falta prueba real de autenticación del socket;
- falta prueba real de impresión/QZ Tray;
- falta medición de CPU/RAM/renderizados;
- existe una falla de validación al cambiar usuario por ausencia del ID en la clave de navegación.
