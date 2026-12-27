# Pruebas de navegación y sidebar

## Entorno local

- Frontend iniciado mediante `pnpm start`; servidor disponible en `http://127.0.0.1:3000` y respondió HTTP 200 con el montaje HTML de la aplicación.
- El proyecto consume `REACT_APP_API_BASE`; hay un valor configurado para host local. Su valor no se incluye aquí.
- La URL base de API respondió HTTP 401 sin autenticación. El backend contestó, pero no se probaron endpoints protegidos ni se presentaron credenciales.
- No se inició el backend desde este proyecto.

## Validación de navegación en navegador

| Sesión/paso | Resultado |
|---|---|
| Anónima: inicio → Precios mediante enlace de la aplicación | URL cambió a `/precios`; 0 solicitudes `Document` durante el clic. |
| Anónima: Precios → Login | URL cambió a `/login`; 0 solicitudes `Document` durante el clic. |
| Anónima: acceso a `/app/dashboard` seguido de evaluación del guard | Redirigió de vuelta a `/login`; 0 solicitudes `Document`. Se simuló el cambio interno de history para probar el guard sin una cuenta. |
| `super_admin`: sidebar, layout, permisos, cambio de empresa/sucursal | Pendiente: no se inició sesión. |
| `cajero`: sidebar, layout y permisos | Pendiente: no se inició sesión. |
| Sidebar en desktop/móvil; hover, active, focus, disabled, contraste y submenús | Pendiente de inspección visual con sesión autenticada. |

Lo observado confirma ausencia de recarga de documento para los dos enlaces públicos probados y para la redirección anónima. No confirma todavía persistencia del nodo de sidebar/header ni permisos por rol, porque esas comprobaciones requieren sesión autenticada.

## Build del frontend

- Comando: `npm run build --ignore-scripts`.
- Resultado: compilación de producción exitosa.
- Advertencias: no se encontró `ESLintWebpackPlugin`; `mini-css-extract-plugin` informó conflicto de orden entre `EinvoicingCompactTables.css` y `DebitNotesPage.css`.
- Se omitió el hook `prebuild`: escribe una marca de tiempo en `public/meta.json`, archivo que ya tenía cambios previos. El script de build (`craco build`) sí se ejecutó. No se modificó ese archivo mediante el build.

## Validación automatizada previa

| Validación | Resultado |
|---|---|
| Pruebas dirigidas de `useBusinessNavigation`, `RouteGuard`, `SidebarModern`, `PageTemplate` y `OwnerBusinessFeaturePage` | 5 suites aprobadas; 22/22 pruebas aprobadas. |
| Parseo Babel de los archivos fuente modificados | 18 archivos parseados correctamente. |
| `git diff --check` sobre archivos fuente del cambio | Correcto; Git informó avisos de conversión LF/CRLF, sin errores de whitespace. |

Comando de pruebas ejecutado:

```powershell
$env:CI='true'
.\node_modules\.bin\react-scripts.cmd test --watchAll=false --runTestsByPath `
  src/hooks/useBusinessNavigation.test.js `
  src/components/RouteGuard.test.jsx `
  src/components/SidebarModern.test.jsx `
  src/components/PageTemplate.test.jsx `
  src/pages/owner/OwnerBusinessFeaturePage.test.jsx
```

## Pendiente para cerrar QA manual

El usuario debe iniciar sesión localmente, sin compartir credenciales, primero con `super_admin` y luego con `cajero` si aplica. Con cada sesión abierta se debe comprobar en DevTools:

- que los clics del sidebar no generan solicitudes `Document` y que la URL cambia mediante history;
- que el nodo sidebar/header permanece y el contenido cambia sin parpadeo;
- que las rutas sin permiso redirigen sin recargar;
- cambio de empresa/sucursal y estados visuales del sidebar en desktop y móvil.

No se usaron datos de producción ni se expusieron secretos.
