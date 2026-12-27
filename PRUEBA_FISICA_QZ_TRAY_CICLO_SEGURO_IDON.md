# Prueba física QZ Tray — Ciclo seguro de impresión

Fecha: 21 de diciembre de 2026

## Resultado

**PRUEBA PARCIAL — IMPRESIÓN O CONFIRMACIÓN INCOMPLETA**

La comprobación previa no cumplió las condiciones mínimas. No se enviaron trabajos físicos ni se creó una orden de prueba.

## Comprobación previa

| Condición | Resultado |
|---|---|
| Backend disponible | No disponible en 4101 ni 4000 |
| Frontend disponible | Disponible en `http://127.0.0.1:3000` |
| Sesión autenticada | No verificada |
| Tenant/sucursal efectivos | No verificados en sesión activa |
| Estación registrada | No verificada en sesión activa |
| QZ Tray conectado | No detectado |
| Impresora disponible | No verificada |
| Configuración existente | No verificada |
| Compatibilidad de formato | No verificada con hardware |

## Evidencia

- Backend:
  - `http://127.0.0.1:4101/health`: no conectó;
  - `http://127.0.0.1:4000/health`: no conectó.
- Frontend:
  - `http://127.0.0.1:3000`: respondió HTTP 200.
- Procesos:
  - Node, Chrome y CRACO están presentes;
  - no se inició un backend HTTP de prueba;
  - no se encontró proceso QZ Tray.
- QZ endpoints:
  - puertos 8182/8183 no respondieron dentro del timeout.

## Orden de prueba

No se creó una orden.

Motivo:

- backend no disponible;
- QZ Tray no detectado;
- estación/sesión no verificadas;
- no existe evidencia segura de que una vía de orden técnica no active procesos comerciales.

## Impresión física

No se ejecutó.

No se enviaron trabajos a QZ Tray.

## Confirmación backend

No se ejecutó.

## Incidencias

1. Backend no escuchando en puertos comprobados.
2. QZ Tray no encontrado como proceso.
3. Puertos 8182/8183 no respondieron.
4. Sesión, tenant, estación e impresora no pudieron verificarse.

## Evidencia de no afectación

- No se creó orden de prueba.
- No se alteraron órdenes históricas.
- No se emitió trabajo físico.
- No se modificaron configuraciones.

## Condiciones pendientes

Iniciar/verificar:

1. Backend en puerto autorizado.
2. Sesión autenticada.
3. tenant/sucursal/punto;
4. estación registrada;
5. QZ Tray;
6. impresora;
7. vía segura de orden técnica.

## Veredicto

**PRUEBA PARCIAL — IMPRESIÓN O CONFIRMACIÓN INCOMPLETA**

No se declaró una impresión física aprobada.
