# Optimización de rendimiento — Fase 1

Fecha: 21 de diciembre de 2026

## 1. Alcance

Se trabajó sobre frontend y backend como una sola aplicación.

- Frontend: `C:\Users\JEFFERSON\idon-plataform`
- Backend: `C:\Users\JEFFERSON\idon-plataform_backend`

Se utilizó como referencia obligatoria:

- `AUDITORIA_INTEGRAL_RENDIMIENTO_IDON.md`

No se modificaron:

- facturación electrónica;
- notas de crédito;
- notas de débito;
- guías de remisión;
- anulación;
- provisioner tenant;
- cálculos financieros o tributarios;
- permisos de negocio;
- reglas de aislamiento.

No se ejecutó SQL, migraciones, acceso a producción, operaciones Git ni cambios de rama.

## 2. Problemas corregidos

### 2.1 Socket.IO compartido

Se centralizó la construcción del origen y la conexión Socket.IO.

Antes:

- `useAutoPrint` creaba un socket con `API_BASE`, incluyendo `/api`.
- `BusinessLayout` creaba otro socket con `REACT_APP_API_BASE`.
- `OrdersKitchenScreenPage` creaba otro socket.
- `useRealtimeSync` creaba un socket por instancia.
- Cada componente hacía `disconnect()` o `removeAllListeners()` sobre su propio socket.

Después:

- existe un manager compartido en `src/services/socketManager.js`;
- todos los clientes activos usan el mismo origen sin `/api`;
- una sola conexión se comparte por contexto de sesión;
- los eventos se suscriben y liberan individualmente;
- no se eliminan listeners ajenos;
- la reconexión usa un único manager;
- el contexto de autenticación, negocio, sucursal y caja se conserva.

Los clientes activos conectados al manager son:

- `useAutoPrint`;
- `useRealtimeSync`;
- `BusinessLayout`;
- `OrdersKitchenScreenPage`.

### 2.2 Recuperación de impresión sin eliminar el polling

Se mantuvo el polling de `useAutoPrint` cada 3 segundos como mecanismo de recuperación.

Se agregó escucha de `new_order` por el socket compartido:

- el evento intenta cargar e imprimir la orden nueva;
- el polling continúa como respaldo;
- no se cambió el intervalo;
- no se eliminó la recuperación de órdenes pendientes.

Esto evita depender únicamente del evento Socket.IO sin eliminar el mecanismo existente.

### 2.3 Crecimiento del Set de órdenes impresas

`printedIdsRef` pasó de crecer sin límite a conservar como máximo 512 IDs.

Cuando supera el límite:

- se elimina el ID más antiguo;
- se conserva el comportamiento de deduplicación;
- la memoria deja de crecer indefinidamente durante una sesión prolongada.

### 2.4 Configuración de impresora compartida

Se agregó caché por negocio y clave de impresora:

- TTL de 5 minutos;
- deduplicación de solicitudes concurrentes;
- invalidación al guardar impresora;
- separación entre negocios;
- protección contra una respuesta anterior que reescriba caché después de una invalidación.

La configuración ya no se solicita por cada orden cuando el valor sigue vigente.

### 2.5 Navegación compartida

Se agregó deduplicación de solicitudes concurrentes de navegación.

Antes:

- cada instancia de `useBusinessNavigation()` solicitaba `/business-status/navigation`;
- una página podía generar múltiples solicitudes concurrentes;
- el resultado anterior podía permanecer visible durante un cambio de negocio.

Después:

- solicitudes concurrentes con la misma clave reutilizan una sola promesa;
- la clave incluye negocio, sucursal, punto de emisión y rol;
- los datos anteriores se limpian al iniciar una carga nueva;
- una respuesta de contexto anterior no se aplica si el hook ya quedó inactivo.

### 2.6 Contexto global React

Se aplicó `useMemo` al value de `SessionContext`.

También se estabilizaron:

- `login`;
- `getToken`;
- `updateUser`;
- `checkSession`.

El objeto del contexto conserva identidad mientras no cambien sus datos o callbacks. Esto reduce renders globales innecesarios sin alterar la lógica de autenticación.

## 3. Archivos modificados

### Frontend

- `src/services/socketManager.js`
  - manager compartido;
  - normalización de origen;
  - suscripciones y liberación.
- `src/hooks/useAutoPrint.js`
  - socket compartido;
  - límite de IDs impresos;
  - polling conservado.
- `src/hooks/useRealtimeSync.js`
  - socket compartido;
  - listeners de conexión centralizados.
- `src/admin/layout/BusinessLayout.jsx`
  - suscripción compartida a `order_ready`.
- `src/pages/business/OrdersKitchenScreenPage.jsx`
  - suscripciones compartidas a `new_order` y `data_changed`.
- `src/hooks/useBusinessNavigation.js`
  - deduplicación concurrente;
  - limpieza de contexto anterior.
- `src/context/SessionContext.js`
  - `useMemo`;
  - callbacks estabilizados.
- `src/services/usePrinterService.js`
  - caché y deduplicación de configuración.
- `src/pages/business/CoreSettingsPage.jsx`
  - invalidación de caché de impresora.
- `src/services/socketManager.test.js`
  - prueba de origen y compartición.
- `src/hooks/useBusinessNavigation.test.js`
  - prueba de deduplicación.

No se modificó backend.

## 4. DDL y PostgreSQL

La auditoría identificó `ALTER TABLE` dentro de:

- `/ordenes/unprinted`;
- `/ordenes/mark-printed`.

Se decidió no eliminar esas sentencias.

Motivo:

- el provisioner nuevo contiene `printed`, pero el código no demuestra que todos los tenants existentes tengan la columna garantizada;
- no se consultaron bases de datos;
- no se ejecutaron migraciones;
- no existe una migración verificable en `src/db` que garantice la columna para tenants antiguos.

Estado:

- DDL runtime permanece pendiente;
- requiere autorización para migración y validación de tenants existentes;
- no se creó ni ejecutó migración.

## 5. Pruebas ejecutadas

### 5.1 Pruebas focalizadas frontend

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

Cobertura:

- normalización de origen Socket.IO;
- una conexión compartida;
- liberación individual de suscripciones;
- deduplicación de navegación concurrente;
- regresión del sidebar propietario.

### 5.2 Build frontend

Comando:

```text
npm run build
```

Resultado:

- compilación exitosa;
- build generado;
- advertencia previa sobre bundle principal de 1.36 MB gzip;
- no se declaró mejora de LCP, INP o CLS sin medición runtime.

### 5.3 Sintaxis backend

Comando:

```text
node --check src/socket.js
node --check src/app.js
node --check src/routes/ordenes.js
```

Resultado:

- 3 archivos aprobados;
- no se inició backend;
- no se abrió conexión a PostgreSQL.

## 6. Comparación de rendimiento disponible

### Antes

- tres flujos activos podían crear sockets independientes;
- `useRealtimeSync` podía crear un socket por instancia;
- cada instancia de navegación hacía una solicitud;
- la configuración de impresora se solicitaba por orden;
- `printedIdsRef` crecía sin límite;
- el value de `SessionContext` tenía una identidad nueva en cada render.

### Después

- el socket activo se comparte por contexto;
- las suscripciones se liberan individualmente;
- solicitudes concurrentes de navegación reutilizan una promesa;
- configuración de impresora reutiliza caché por negocio;
- IDs impresos quedan limitados a 512;
- el value de `SessionContext` queda memoizado.

No se inventaron porcentajes de mejora.

No se capturaron métricas reales de CPU, RAM, solicitudes por minuto, conexiones Socket.IO, consultas PostgreSQL ni LCP/INP/CLS.

## 7. Problemas pendientes

- Medir CPU/RAM real de Chrome y Node.
- Medir sockets concurrentes en una sesión real.
- Medir solicitudes HTTP por minuto.
- Medir consultas PostgreSQL provocadas por navegación.
- Medir LCP, INP y CLS.
- Probar reconexión con desconexión real.
- Probar impresión en una sesión con QZ Tray real.
- Verificar recuperación después de pérdida de eventos.
- Validar la columna `printed` en todos los tenants existentes.
- Eliminar DDL runtime solo después de una migración autorizada.
- Evaluar compresión HTTP.
- Evaluar bundle y code splitting adicionales.

## 8. Riesgos de regresión

### Socket.IO

- una conexión compartida cambia el ciclo de vida;
- el contexto de negocio/sucursal/caja debe cambiar correctamente;
- una suscripción debe liberarse sin afectar otras.

Mitigación aplicada:

- clave de contexto;
- desconexión del socket anterior al cambiar contexto;
- ref count por suscripción;
- pruebas de compartición y liberación.

### Impresión

- el evento puede perderse;
- el polling sigue activo como recuperación;
- el Set limitado elimina IDs antiguos.

Riesgo:

- una orden muy antigua podría volver a entrar al polling después de que su ID salga del Set.

Mitigación:

- el backend mantiene `printed` como estado persistente;
- el polling solo consulta órdenes no impresas;
- el límite evita crecimiento de memoria.

### Navegación

- una solicitud puede quedar compartida entre hooks;
- una respuesta antigua podría aplicarse tras cambio de contexto.

Mitigación:

- clave de contexto;
- limpieza al iniciar carga;
- guard `active`;
- solicitud pendiente eliminada al completar.

### Caché de impresora

- una configuración cambiada puede mantenerse hasta 5 minutos.

Mitigación:

- invalidación al guardar desde la pantalla de configuración;
- separación por negocio;
- TTL corto.

## 9. Dictamen

**PRIMERA FASE IMPLEMENTADA CON PRUEBAS LOCALES**

La fase corrige los problemas de mayor impacto que podían implementarse sin SQL, migraciones, producción ni cambios tributarios:

- Socket.IO compartido;
- origen correcto;
- listeners liberados individualmente;
- recuperación de impresión conservada;
- límite de memoria de IDs;
- caché de impresora;
- deduplicación de navegación;
- memoización de sesión.

La eliminación del DDL runtime permanece pendiente hasta demostrar la garantía de `printed` en todos los tenants existentes.

No se declara una mejora porcentual ni cumplimiento completo de los objetivos de rendimiento. Se requiere medición runtime antes de una aprobación final.
