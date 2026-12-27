# Optimización segura de impresiones automáticas — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Diagnóstico anterior

`useAutoPrint.js` mantenía:

- polling cada 3 segundos;
- una solicitud `/ordenes/unprinted` inmediata;
- una solicitud por ciclo;
- una configuración de impresora por orden;
- `printedIdsRef` limitado a 512 IDs;
- escucha `new_order` mediante el manager compartido.

El polling permanecía activo aun cuando Socket.IO estaba conectado. Esto mantenía solicitudes periódicas aunque el evento real ya estuviera disponible.

El flujo anterior no distinguía el estado de conexión de Socket.IO para adaptar el intervalo.

## 2. Archivos modificados

Frontend:

- `src/hooks/useAutoPrint.js`
- `src/components/useQzTray.js`
- `src/admin/layout/BusinessLayout.jsx`
- `src/services/socketManager.js`
- `src/hooks/useAutoPrint.test.js`
- `src/components/useQzTray.test.js`
- `src/services/socketManager.test.js`

No se modificaron:

- rutas backend;
- contratos API;
- DDL existente;
- provisioner;
- facturación electrónica;
- NC;
- ND;
- anulaciones;
- Guías;
- procesos financieros;
- bases de datos.

## 3. Cambios implementados

### 3.1 Polling adaptativo

Intervalos:

- Socket.IO conectado: 30 segundos;
- Socket.IO desconectado: 3 segundos.

El polling no se eliminó.

Cuando Socket.IO:

- se desconecta, el intervalo pasa a 3 segundos;
- reconecta, se ejecuta recuperación inmediata;
- reconecta, el intervalo vuelve a 30 segundos.

El intervalo se reinicia al cambiar el estado, evitando intervalos anteriores activos.

### 3.2 Detección prioritaria

`new_order` sigue siendo el mecanismo prioritario.

El evento:

- carga la orden;
- pasa por la cola compartida;
- usa el mismo flujo de deduplicación que el polling.

El polling continúa como mecanismo de recuperación.

### 3.3 Cola compartida por contexto

Se agregó una cola de órdenes en proceso por:

- negocio;
- sucursal;
- punto de emisión;
- ID de orden.

Si Socket.IO y polling detectan simultáneamente una orden:

- reutilizan la misma promesa;
- solo se ejecuta una reclamación;
- solo se inicia una impresión.

La cola se limpia al finalizar la solicitud.

### 3.4 Un polling por contexto

Cuando múltiples componentes montan `useAutoPrint` con el mismo contexto:

- comparten una sola instancia de intervalo;
- comparten una sola recuperación inmediata;
- no crean intervalos duplicados.

La clave incluye negocio, sucursal y punto de emisión.

### 3.5 Recuperación al volver a la pestaña

Se agregó un listener compartido de `visibilitychange`.

Cuando la pestaña vuelve a visible:

- se ejecuta recuperación inmediata;
- no se suspende la impresión en curso;
- no se cancela QZ Tray;
- no se depende de timers mientras la pestaña está oculta.

El listener se elimina cuando ya no existen consumidores.

### 3.6 Recuperación de QZ Tray

`useQzTray` registra el callback de cierre de QZ Tray.

Cuando se desconecta:

- `printerConnected` pasa a falso;
- `isQzReady` pasa a falso;
- se programa una reconexión controlada;
- `useAutoPrint` deja de intentar imprimir durante la desconexión.

Cuando vuelve a estar listo:

- `useAutoPrint` ejecuta recuperación inmediata;
- las órdenes pendientes siguen disponibles en el backend.

### 3.7 Error de impresión

`printOrder` ahora verifica `success === false`.

Una falla de QZ:

- elimina el ID del Set local;
- no se registra como impresión completada localmente;
- queda disponible para un nuevo intento.

No se modificó el comportamiento de persistencia del backend.

## 4. Frecuencia de polling

| Estado | Antes | Después |
|---|---:|---:|
| Socket.IO conectado | 3 s | 30 s |
| Socket.IO desconectado | 3 s | 3 s |
| Reconexión | Sin recuperación inmediata | Recuperación inmediata |
| QZ vuelve a estar listo | Próximo ciclo | Recuperación inmediata |
| Pestaña vuelve visible | Sin recuperación explícita | Recuperación inmediata |

No se midieron solicitudes reales antes/después. No se inventaron porcentajes.

## 5. Protección de duplicados

Se mantienen:

- `printedIdsRef`;
- límite de 512 IDs;
- reclamación `/ordenes/mark-printed`;
- cola compartida por contexto.

Estados diferenciados:

- Detectada: evento o polling encontró una orden.
- En cola: existe una promesa compartida.
- En proceso: `tryPrint` está ejecutándose.
- Completada localmente: `print()` devolvió éxito.
- Fallida: `print()` devolvió error o lanzó excepción.

Una orden detectada simultáneamente por evento y polling reutiliza la promesa.

## 6. Pruebas ejecutadas

Comando:

```text
npx react-scripts test --watchAll=false --runTestsByPath
src/hooks/useAutoPrint.test.js
src/components/useQzTray.test.js
src/services/socketManager.test.js
src/hooks/useBusinessNavigation.test.js
src/components/SidebarModern.test.jsx
```

Resultado:

- 5 suites aprobadas;
- 22 pruebas aprobadas;
- 0 fallos.

Casos cubiertos:

- polling conectado: 30 segundos;
- polling desconectado: 3 segundos;
- reconexión con recuperación inmediata;
- evento y polling coalescidos;
- QZ desconectado sin solicitud;
- QZ reconectado con recuperación inmediata;
- un intervalo compartido entre componentes;
- limpieza de timers/listeners;
- fallo de impresión no registrado como completado;
- recuperación al volver a la pestaña;
- origen Socket.IO;
- compartición y liberación del socket;
- regresión de navegación y sidebar.

No se ejecutó build.

## 7. Pruebas que requieren hardware

No se ejecutaron:

- impresión real en impresora física;
- QZ Tray real;
- reconexión real de red;
- recepción real de `new_order`;
- prueba con dos navegadores;
- prueba con dos negocios/sucursales.

Estas pruebas requieren ejecutar el frontend y backend local autorizado.

## 8. Consumo antes/después

No se midieron solicitudes HTTP reales antes/después.

No se midieron:

- CPU;
- RAM;
- conexiones Socket.IO;
- eventos recibidos;
- solicitudes de configuración;
- renderizados;
- tiempo de respuesta.

No se declaran porcentajes de mejora.

## 9. Riesgos pendientes

1. El backend marca `printed` antes de que QZ confirme la impresión.
   - No se modificó por restricción.
   - Una falla después del reclamo puede impedir recuperación por polling.
2. No se probó hardware QZ real.
3. No se probó reconexión real de Socket.IO.
4. No se probó aislamiento real entre negocios/sucursales.
5. No se midió el número real de solicitudes por minuto.
6. El polling oculto puede ser throttled por el navegador.
   - La pestaña visible ejecuta recuperación inmediata.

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
- no se ejecutó build;
- no se modificaron contratos API;
- no se modificaron rutas backend.

## 11. Dictamen

**OPTIMIZACIÓN IMPLEMENTADA CON VALIDACIÓN LOCAL**

La optimización:

- reduce el polling a 30 segundos con Socket.IO conectado;
- mantiene 3 segundos cuando Socket.IO está desconectado;
- recupera inmediatamente al reconectar;
- recupera inmediatamente al volver a la pestaña;
- recupera al reconectar QZ Tray;
- coalesca detecciones simultáneas;
- comparte el intervalo por contexto;
- conserva el límite de 512 IDs;
- protege la falla local de impresión.

No se declara aprobación completa de hardware ni consumo real. El riesgo de persistencia de `printed` después de una falla de QZ permanece pendiente y requiere autorización backend.
