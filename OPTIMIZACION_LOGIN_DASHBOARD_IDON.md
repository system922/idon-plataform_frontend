# Optimización de login y dashboard — IDON Control

Fecha: 21 de diciembre de 2026

## 1. Alcance

Se trabajó en frontend y backend sin ejecutar migraciones, SQL, producción ni operaciones Git.

Archivos principales modificados:

- `src/services/authService.js`
- `src/pages/business/CoreDashboardPage.jsx`

No se modificaron módulos SRI, tributarios, financieros, aprovisionamiento ni impresión.

## 2. Tres principales motivos de lentitud

### 2.1 Consultas de login en secuencia

Antes:

- el login público consultaba admin;
- después consultaba usuario público;
- para owner ejecutaba una consulta adicional de propiedad;
- para owner ejecutaba una consulta adicional de estados de negocios.

Causa raíz:

- trabajo independiente realizado en secuencia;
- una segunda consulta de estado de negocios repetía información ya obtenida.

### 2.2 Empleados buscados secuencialmente en tenants

Antes:

- el login recorría negocios activos;
- consultaba tenant por tenant;
- verificaba contraseña por tenant;
- continuaba hasta encontrar coincidencia.

Causa raíz:

- consultas y bcrypt no se ejecutaban en paralelo;
- el tiempo crecía con la cantidad de negocios.

### 2.3 Dashboard secundario bloqueaba el inicio visual

Antes:

- `fetchStats()` y `fetchGraphs()` se iniciaban juntos en el mount;
- tres consultas de gráficos/asistencia podían competir con la información principal.

Causa raíz:

- trabajo secundario se iniciaba con prioridad equivalente;
- no existía aplazamiento al navegador idle.

## 3. Mejoras implementadas

### 3.1 Login admin y público en paralelo

`authService.login` ejecuta ahora en paralelo:

- búsqueda de admin;
- búsqueda de usuario público con indicador de owner.

Esto elimina una ronda serial cuando el usuario no es admin y evita una consulta adicional de ownership.

### 3.2 Estado de negocios sin segunda consulta

Para owner:

- la consulta principal de negocios incluye estado de suscripción y conteo de pagos pendientes;
- el login calcula el estado localmente;
- se eliminó `checkMultipleBusinessStatus` de esta ruta.

Esto conserva la semántica existente:

- suspended/inactive;
- payment_pending;
- pending;
- active.

### 3.3 Búsqueda tenant en paralelo

El login de empleado operativo procesa los negocios activos con `Promise.all`.

- las consultas tenant se ejecutan independientemente;
- bcrypt se ejecuta en paralelo por candidato;
- el primer candidato exitoso se conserva;
- no se introdujo un resultado global inseguro.

Los errores 403 y pagos pendientes siguen propagándose.

### 3.4 Dashboard secundario diferido

El dashboard:

- carga estadísticas principales inmediatamente;
- difiere gráficos/asistencia a `requestIdleCallback`;
- usa timeout de 1200 ms;
- usa fallback de 300 ms;
- limpia timers/callback al desmontar.

## 4. Archivos modificados

- `src/services/authService.js`
- `src/pages/business/CoreDashboardPage.jsx`

No se modificaron módulos tributarios, financieros, aprovisionamiento ni impresión.

## 5. Pruebas ejecutadas

### Backend

Comando:

```text
node --check src/services/authService.js
node --check src/routes/auth.js
```

Resultado:

- sintaxis aprobada.

Comando:

```text
node --test test/auth-refresh-context.test.js test/socket-auth.test.js
```

Resultado:

- 8 pruebas aprobadas;
- 0 fallos.

### Frontend

Comando:

```text
npx react-scripts test --watchAll=false --runTestsByPath
src/hooks/useBusinessNavigation.test.js
src/components/SidebarModern.test.jsx
```

Resultado:

- 2 suites aprobadas;
- 10 pruebas aprobadas;
- 0 fallos.

No se ejecutó build.

## 6. Tiempos medidos

No se midieron tiempos runtime.

No se inició backend ni se consultó base de datos en esta tarea.

No se ejecutaron mediciones de login, sesión o dashboard.

No se declararon porcentajes de mejora ni tiempos antes/después.

## 7. Pendientes reales

- Medir login owner y empleado con backend local autorizado.
- Medir `/auth/me`, selección de negocio y navegación.
- Medir dashboard stats y gráficos.
- Verificar la semántica de estados de negocio con datos reales.
- Verificar que `Promise.all` de empleados no exceda límites de conexiones o rate limits.
- Medir CPU/memoria del frontend.
- Agregar instrumentación temporal solo si se autoriza.

## 8. Riesgos

- `Promise.all` en empleados aumenta la concurrencia PostgreSQL proporcionalmente al número de negocios.
- Debe medirse con el pool/configuración real.
- Un tenant con esquema inválido sigue siendo omitido.
- La lógica de pagos pendientes depende de suscripciones y billing history.

## 9. Veredicto

Se implementaron mejoras concretas y de bajo riesgo sin cambiar seguridad:

- búsquedas iniciales independientes en paralelo;
- eliminación de una consulta de ownership;
- eliminación de una consulta adicional de estado de negocios para owner;
- búsquedas tenant en paralelo;
- dashboard secundario diferido.

La aprobación runtime requiere mediciones reales y una ejecución autorizada contra desarrollo.
