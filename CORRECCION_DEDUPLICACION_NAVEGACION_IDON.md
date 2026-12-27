# Corrección de deduplicación de navegación por usuario — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Causa raíz

`useBusinessNavigation()` deduplicaba solicitudes pendientes usando una clave formada por:

- negocio;
- sucursal;
- punto de emisión;
- rol.

No incluía el identificador del usuario.

Consecuencia:

- el usuario B podía reutilizar una promesa pendiente creada por el usuario A;
- una respuesta tardía del usuario A podía actualizar el estado de la sesión del usuario B;
- el cierre de sesión podía permitir que una respuesta pendiente actualizara estado local.

El identificador estable disponible en la sesión es `user.id`, proveniente de la respuesta `/auth/me`. También existe `user.userId` como compatibilidad para algunos flujos.

## 2. Archivos inspeccionados

- `src/hooks/useBusinessNavigation.js`
- `src/hooks/useBusinessNavigation.test.js`
- `src/context/SessionContext.js`
- `src/routes/businessRoutes.jsx`
- `src/components/RouteGuard.jsx`
- `src/hooks/useEinvoicingPageAccess.js`
- Backend `/api/auth/me`

La inspección confirmó que `/auth/me` devuelve `profile.id`, y `SessionContext` conserva ese campo al construir `user`.

No fue necesario modificar `SessionContext.js`.

## 3. Archivos modificados

- `src/hooks/useBusinessNavigation.js`
- `src/hooks/useBusinessNavigation.test.js`

No se modificaron otros módulos.

## 4. Solución implementada

### 4.1 Clave de deduplicación aislada por usuario

La clave ahora usa JSON con:

- `user.id` o `user.userId`;
- negocio;
- sucursal;
- punto de emisión;
- rol.

El valor `user.id` es el identificador estable de sesión. No se usa nombre, correo ni valor inventado.

### 4.2 Protección frente a respuestas obsoletas

Cada efecto conserva una bandera `active`.

Cuando cambia el usuario, negocio, sucursal, punto de emisión o rol:

- el efecto anterior se desactiva;
- la respuesta tardía no actualiza estado;
- los datos anteriores se limpian al iniciar el contexto nuevo.

### 4.3 Protección al cerrar sesión

Cuando `isAuthenticated` es falso o no existe un ID de usuario:

- no se inicia solicitud de navegación;
- el estado se limpia;
- `loading` termina en falso;
- una respuesta pendiente del usuario anterior queda bloqueada por la bandera `active`.

### 4.4 Limpieza segura del registro de promesas

La limpieza de una promesa solo elimina la entrada si:

```js
pendingNavigationRequests.get(requestKey) === request
```

Una solicitud antigua no puede eliminar una promesa nueva con otra clave.

### 4.5 Rendimiento conservado

Dos consumidores del mismo usuario y contexto continúan compartiendo una sola promesa.

Usuarios distintos, negocios distintos y sucursales distintas crean solicitudes independientes.

No se añadió polling, listeners, botón manual ni cambio de contrato API.

## 5. Pruebas automatizadas

### 5.1 Prueba específica

Comando:

```text
npx react-scripts test --watchAll=false --runTestsByPath
src/hooks/useBusinessNavigation.test.js
```

Resultado:

- 1 suite aprobada;
- 7 pruebas aprobadas;
- 0 fallos.

Casos cubiertos:

1. Dos consumidores del mismo usuario/contexto comparten solicitud.
2. Usuarios distintos no comparten solicitud pendiente.
3. El usuario A cambia a B antes de recibir respuesta.
4. La respuesta tardía de A no modifica navegación de B.
5. Cerrar sesión impide actualizar estado desde respuesta pendiente.
6. Cambiar negocio o sucursal no reutiliza contexto anterior.
7. Una solicitud antigua no elimina una solicitud nueva.
8. Una solicitud fallida conserva el error y termina la carga.

### 5.2 Regresión relacionada

Comando:

```text
npx react-scripts test --watchAll=false --runTestsByPath
src/hooks/useBusinessNavigation.test.js
src/services/socketManager.test.js
src/components/SidebarModern.test.jsx
```

Resultado:

- 3 suites aprobadas;
- 12 pruebas aprobadas;
- 0 fallos.

## 6. Pruebas no ejecutadas

No se ejecutó:

- build;
- sesión real con backend;
- cambio real de usuario;
- cambio real de negocio/sucursal;
- pruebas con producción;
- pruebas con PostgreSQL;
- pruebas con servicios externos.

Las pruebas de cambio de usuario usan promesas controladas y sesión simulada. No se declara validación runtime real de sesión.

## 7. Riesgos residuales

- El ID de usuario debe estar presente en `SessionContext`; si una variante de sesión no lo entrega, la navegación queda deshabilitada hasta que exista identidad válida.
- El cambio real de usuario aún debe comprobarse en una sesión local autenticada.
- Una respuesta antigua queda protegida por la bandera `active`, pero no se cancela la solicitud HTTP.
- No se midieron solicitudes HTTP reales ni tiempos de navegación.

## 8. Restricciones respetadas

Se respetaron las restricciones:

- no se ejecutó SQL;
- no se consultaron bases de datos;
- no se ejecutaron migraciones;
- no se modificó el provisioner;
- no se accedió a producción;
- no se realizaron operaciones Git;
- no se modificaron módulos tributarios;
- no se instaló dependencias;
- no se ejecutó build;
- no se realizaron refactorizaciones generales.

## 9. Dictamen

**APROBADO**

La corrección:

- distingue usuarios;
- impide reutilización entre usuarios;
- protege respuestas antiguas;
- protege el cierre de sesión;
- conserva la deduplicación del mismo usuario/contexto;
- mantiene la limpieza segura del registro de promesas;
- pasa las pruebas nuevas y de regresión relacionadas.
