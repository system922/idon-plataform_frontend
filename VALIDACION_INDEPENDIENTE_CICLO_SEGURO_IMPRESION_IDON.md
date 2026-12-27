# Validación independiente del ciclo seguro de impresión — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Resumen ejecutivo

Veredicto: **NO APTO PARA PRUEBAS OPERATIVAS**

La implementación separa parcialmente reclamación y confirmación, pero contiene defectos que impiden declararla apta para pruebas de hardware:

1. La autenticación/autorización no vincula `consumer_id` a un consumidor registrado o a la sesión autenticada.
2. La recuperación de una reclamación vencida en `printing` la convierte en `ambiguous` y no tiene salida automática segura.
3. La confirmación puede aceptar una reclamación ya marcada `printed` si conserva token/consumidor, aunque esto puede ser idempotente, pero no valida expiración ni una fase única.
4. Los estados `failed` y `retry_pending` no tienen una política completa y segura frente a órdenes con reintentos agotados.
5. El frontend usa `localStorage` para identidad persistente y no demuestra que esa identidad esté vinculada al usuario/sesión/backend.
6. No se identificó una política segura para el caso en que QZ recibió el trabajo y se perdió la confirmación.

La auditoría fue estática y no ejecutó SQL, base de datos, migraciones, provisioner, producción ni hardware.

## 2. Arquitectura encontrada

Backend:

- `src/services/orderPrintService.js`
- `src/routes/ordenes.js`
- `src/utils/salesReadScope.js`

Frontend:

- `src/hooks/useAutoPrint.js`
- `src/services/socketManager.js`
- `src/services/usePrinterService.js`
- `src/components/useQzTray.js`

Esquema:

- `src/db/migrations/tenant/core/00020-safe-order-printing.sql`
- `src/db/functions/provision_business_tenant.sql`

El diseño usa columnas persistentes en `pos_orders` y transiciones mediante sentencias `UPDATE`.

## 3. Flujo reconstruido

1. Una orden se crea y puede emitir `new_order`.
2. El frontend recibe el evento o encuentra la orden por polling.
3. `useAutoPrint` llama `POST /ordenes/mark-printed`.
4. El backend cambia `print_status` a `claimed` y devuelve token.
5. El frontend llama `mark-printing`.
6. QZ ejecuta `print()`.
7. El frontend confirma `confirm-printed` o informa `fail-printed`.

Resultado: reclamación y confirmación están separadas por rutas, pero no existe una identidad de impresora registrada ni una transacción completa de varias operaciones.

## 4. Matriz de estados

| Estado actual | Operación | Estado esperado | Permitido |
|---|---|---|---|
| `pending` | reclamo válido | `claimed` | Sí |
| `pending` | imprimir sin reclamo | — | No |
| `retry_pending` | reclamo válido | `claimed` | Sí |
| `claimed` | marcar impresión | `printing` | Sí |
| `claimed` | vencimiento | `retry_pending` | Sí |
| `printing` | confirmación válida | `printed` | Sí |
| `printing` | fallo válido | `retry_pending` o `failed` | Sí |
| `printing` | vencimiento | `ambiguous` | Sí, conservador |
| `printed` | reclamo | — | No |
| `printed` | confirmación repetida | `printed` | Sí, idempotente |
| `failed` | reclamo | — | No |
| `retry_pending` | vencimiento | Sin política adicional | No definido |
| `ambiguous` | recuperación | Sin salida implementada | No |

Hallazgos:

- `ambiguous` no tiene salida automática segura.
- `failed` no tiene mecanismo de reintento posterior a intervención.
- `retry_pending` puede reclamar mientras no esté limitado por número de intentos.
- El estado `failed` desaparece de `/unprinted`.

## 5. Seguridad de reclamaciones

### Reclamación

`claimOrders` usa un único `UPDATE` SQL con predicado de estado. PostgreSQL protege la transición a nivel de fila, pero no se encontró:

- tabla separada de reclamaciones;
- clave persistente vinculada a consumidor registrado;
- verificación de que `consumer_id` pertenece al usuario/sesión;
- verificación de asignación de PC a sucursal/punto;
- autorización específica de impresión.

`consumer_id` es enviado por el cliente. El backend lo valida como UUID, pero no lo autentica.

### Confirmación

`confirmOrderPrinted` exige:

- order ID;
- consumer ID;
- claim token;
- scope de negocio/sucursal/punto.

Esto impide una confirmación de otro claim cuando el token/consumer no coincide. Sin embargo, no vincula el consumer a la sesión o PC registrada.

### Concurrencia

Confirmado por código:

- el reclamo es una sentencia SQL de una fila con estado esperado.
- PostgreSQL debe permitir que solo una ejecución satisfaga el estado vigente.

No verificable estáticamente:

- comportamiento de dos instancias concurrentes reales;
- locking exacto bajo carga;
- latencia de transacciones.

## 6. Hallazgos clasificados

### IMP-001 — CRÍTICO — Identidad de consumidor no autorizada

Archivo:

- `src/services/orderPrintService.js`
- `src/routes/ordenes.js`
- `src/hooks/useAutoPrint.js`

Evidencia:

- `consumer_id` llega en el body.
- `assertUuid` valida formato.
- No se encontró registro de identidad de impresora en sesión o backend.
- Las rutas usan `resolveSalesReadScope`, pero no vinculan el consumer con el usuario o PC.

Consecuencia:

- Un usuario autenticado con scope correcto podría enviar otro UUID si conoce o controla el claim token.
- Una identidad local no demuestra que pertenece a la PC configurada.

Corrección recomendada:

- emitir o registrar consumer ID autorizado;
- vincularlo a usuario/sesión/PC;
- no aceptar cualquier UUID arbitrario;
- validar impresión asignada.

### IMP-002 — CRÍTICO — Caso ambiguo no tiene resolución segura

Archivo:

- `src/services/orderPrintService.js`

Evidencia:

- `printing` expirado pasa a `ambiguous`;
- `ambiguous` no aparece en `/unprinted`;
- no existe ruta de resolución.

Consecuencia:

- Una orden puede quedar bloqueada sin intervención;
- no puede reimprimirse automáticamente con seguridad;
- una intervención manual no tiene contrato.

Corrección recomendada:

- definir resolución administrativa/controlada;
- registrar evidencia del resultado;
- decidir reimpresión, cierre o revisión;
- no reintentar automáticamente el estado ambiguo.

### IMP-003 — ALTO — Confirmación idempotente permite estado impreso sin vencimiento

Archivo:

- `src/services/orderPrintService.js`

Evidencia:

- confirmación permite:
  - `printing` vigente, o
  - `print_status = printed`.
- No exige que el token esté vigente en la rama `printed`.

Consecuencia:

- Una confirmación repetida puede continuar aceptándose después de recuperación/cambio;
- puede ocultar qué intento confirmó originalmente.

Aunque es idempotente por los mismos datos, no existe una identificación de intento confirmado.

Corrección recomendada:

- separar confirmación repetida por token reconocido;
- registrar intento/confirmación;
- no aceptar confirmación de otros estados sin prueba explícita.

### IMP-004 — ALTO — PC y usuario compartido no están ligados

Archivo:

- `src/hooks/useAutoPrint.js`

Evidencia:

- `getPrintConsumerId` usa `localStorage`;
- persiste entre usuarios y sesiones en el mismo origen/perfil.
- no se renueva ni se registra backend.

Consecuencia:

- la identidad puede representar navegador/perfil, no PC segura;
- otro usuario en el mismo perfil reutiliza el mismo consumer.

Corrección recomendada:

- identidad de PC registrada;
- vincular consumer a dispositivo/sesión;
- no usar localStorage como prueba de identidad.

### IMP-005 — ALTO — No hay transacción multioperación

Archivo:

- `src/services/orderPrintService.js`

Evidencia:

- reclamación, transición a printing y recuperación son sentencias independientes;
- no hay fila de intento separada;
- `recoverExpiredClaims` ejecuta dos updates independientes.

Consecuencia:

- un reinicio o error puede dejar estados intermedios;
- no existe auditoría completa de intentos.

Corrección recomendada:

- tabla de intentos/reclamaciones;
- transacciones donde se requiera atomicidad;
- registro de eventos.

### IMP-006 — MEDIO — `failed` no tiene ruta de salida

Archivo:

- `src/services/orderPrintService.js`

Evidencia:

- al alcanzar 3 reintentos pasa a `failed`;
- `/unprinted` no incluye `failed`.

Consecuencia:

- requiere intervención externa no definida.

Corrección recomendada:

- endpoint administrativo/controlado;
- política de reintento manual;
- estado conservado con trazabilidad.

### IMP-007 — MEDIO — Doble notificación puede llamar el mismo flujo

Archivos:

- `useAutoPrint.js`
- `orderPrintService.js`

Evidencia:

- existe cola local por contexto;
- el backend evita reclamos activos por estado;
- dos instancias de navegador pueden llamar rutas.

No confirmado como duplicado real.

Riesgo:

- si llega dos veces y las reclamaciones cambian, una instancia puede fallar o procesar dos veces.

Corrección recomendada:

- prueba real de dos navegadores;
- tabla de intentos;
- lock persistente visible.

## 7. Escenarios

| Escenario | Resultado estático |
|---|---|
| A. QZ cerrado | No reclama por `isActive()` |
| B. Impresora desconectada | Depende de `print()` y callbacks; no se probó hardware |
| C. Pérdida de conexión después de QZ | Puede vencer y pasar `printing` → `ambiguous` |
| D. Confirmación tardía | Reclamación nueva reemplaza token; confirmación antigua no debe coincidir |
| E. Dos PC | Solo una debería reclamar por estado SQL, no confirmado en concurrencia real |
| F. Reinicio backend | Reclamaciones vencen según timestamp al consultarse |
| G. Pérdida Socket.IO | Polling conserva recuperación |
| H. Doble notificación | Cola local y estado backend reducen duplicados; no probado multiinstancia |

## 8. Auditoría frontend

Confirmado:

- polling adaptativo;
- cola por contexto;
- limpieza de timers;
- limpieza de listeners;
- límite 512;
- reclamación antes de llamar print;
- confirmación después de `print()`;
- manejo de falla.

No confirmado:

- hardware real;
- reconexión real;
- funcionamiento de varios navegadores;
- identidad de PC.

Riesgo:

- si `print()` resuelve éxito pero la confirmación HTTP falla, el código no informa `fail-printed`, porque `confirmationAttempted=true` antes de confirmar.
- La reclamación queda `printing` y puede terminar `ambiguous` al vencer.

Esto es conservador, pero puede impedir una recuperación rápida.

## 9. Auditoría backend

Confirmado:

- no hay DDL en las rutas nuevas;
- consultas parametrizadas;
- scope por sucursal/punto;
- reclamación no marca `printed`;
- confirmación marca `printed`.

Pendiente:

- autorización específica de consumer;
- transacción de intentos;
- pruebas de concurrencia real;
- validación de permisos de impresión.

Rutas antiguas o alternativas pueden seguir marcando impresas:

- se encontró `retail.js` con consultas que usan `printed = TRUE`, pero no se encontró en este auditoría una ruta de impresión alternativa que marque el campo.
- No se puede afirmar que no existe otra ruta sin recorrido completo.

## 10. Migración y provisioner

La migración y el provisioner parecen equivalentes:

- columnas;
- defaults;
- constraints;
- índices.

No se verificó el provisioner ejecutado ni se comparó tenant real dinámicamente.

El provisioner no debe contener referencia fija a `tenant_prueba_final`.

No se ejecutó para verificar.

## 11. Auditoría de pruebas

Archivos existentes:

- `test/order-print-service.test.js`
- `test/order-print-integration.test.js`
- `src/hooks/useAutoPrint.test.js`
- `src/components/useQzTray.test.js`
- `src/services/socketManager.test.js`

Resumen estático:

- unitarias backend: 6;
- integración PostgreSQL: 5;
- frontend: no se puede afirmar el total de todas las suites sin ejecución.
- `useAutoPrint.test.js`: 8 pruebas identificadas;
- `useQzTray.test.js`: 1;
- `socketManager.test.js`: 2;
- posibles suites relacionadas adicionales.

No se ejecutaron pruebas en esta auditoría.

No cubren:

- dos instancias/backend reales;
- hardware;
- PC distinta;
- autenticación de consumer;
- pérdida de confirmación real;
- reinicio backend;
- varios tenants.

## 12. Rendimiento

Estático:

- polling adaptativo;
- cola compartida;
- límites;
- recuperación por vencimiento.

No se midió CPU/RAM/solicitudes.

## 13. Riesgos pendientes

- hardware QZ;
- impresora física;
- confirmación física;
- varias PC;
- reinicio;
- vínculo consumer/autenticación;
- estado ambiguo;
- provisioner runtime.

## 14. Correcciones recomendadas

1. Registrar consumer ID como identidad autorizada.
2. Crear tabla de intentos/reclamaciones o mecanismo persistente equivalente.
3. Resolver `ambiguous` con política explícita.
4. Definir salida de `failed` y reintentos.
5. Distinguir éxito de confirmación HTTP y éxito de QZ.
6. Agregar auditoría de intentos.
7. Ejecutar concurrencia real con dos instancias.

## 15. Plan de pruebas físicas

Primero una PC:

- impresión normal;
- impresora desconectada;
- QZ cerrado;
- desconexión antes de confirmación;
- reinicio backend;
- pérdida Socket.IO.

Después varias PC:

- dos PC reclaman;
- una de cada punto;
- PC equivocada confirma;
- token antiguo;
- reinicio;
- orden desde celular.

## 16. Veredicto

**NO APTO PARA PRUEBAS OPERATIVAS**

Razones:

- identidad de consumidor no registrada/autorizada;
- estado ambiguo sin salida;
- no se demuestra concurrencia real;
- no se demuestra hardware;
- no existe resolución segura para pérdida de confirmación después de enviar a QZ.
