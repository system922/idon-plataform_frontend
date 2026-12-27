# Cambios de navegación del sidebar

## Navegación SPA

- `src/components/SidebarModern.jsx:63-153`: elementos de página y sección de destino migrados a `Link`; acciones/expansión usan botones. El destino activo declara `aria-current="page"`.
- Los accesos de reportes y Tributación SRI del dueño usan ahora `/reports/:pageCode` y `/einvoicing/:pageCode`, sin incluir el ID de empresa en la URL. La empresa activa sigue en el contexto de sesión y los guards verifican el módulo/página; se conserva `/owner/features/:businessId/:moduleCode/:pageCode` para enlaces anteriores.
- `src/App.js:97-119, 847-863`, `src/index.js:15-17` y `src/services/apiClient.js:25-30`: eventos internos de sesión vencida se resuelven mediante el puente React Router (`useNavigate`) en lugar de una asignación de ubicación.
- `src/admin/layout/BusinessLayout.jsx:488-520` y `src/components/DashboardBusinessSelector.jsx`: cambio de sucursal/empresa sin recarga completa.
- `src/components/NotificationBell.jsx:170`, `src/components/General/CookieConsentBanner.jsx:61`, `src/pages/RegisterPage.jsx:434-438` y `src/pages/LoginPage.jsx:1309-1315`: enlaces internos expresados como enlaces de React Router.
- `src/pages/business/PaymentPendingPage.jsx:57` y manejadores relacionados: navegación interna a través de `useNavigate`.

## Persistencia y carga

- `src/App.js`: las rutas cortas `/reports/:pageCode` y `/einvoicing/:pageCode` comparten `OwnerRouter` y `BusinessLayout` con `/owner/*`, para conservar el shell al navegar.
- `src/admin/layout/BusinessLayout.jsx:1298-1308`: `<Outlet>` permanece dentro del shell; `RouteContentFallback` se limita al contenido.
- `src/App.js:709-762, 788-831` y `src/admin/layout/AdminLayout.jsx`: fallbacks de rutas diferidas dentro del área de contenido.
- `src/components/General/RouteContentFallback.jsx` y `src/components/General/RouteContentFallback.css`: skeleton local, accesible mediante `role="status"`.
- `src/components/RouteGuard.jsx:14-50`: autorización declarativa y carga localizada, sin overlay de página completa durante cada ruta.
- `src/hooks/useBusinessNavigation.js:5-130`: solicitudes compartidas y caché acotada por identidad/contexto, con TTL de 60 segundos y revalidación al caducar.
- `src/App.js:294-450`: conserva la verificación de estado ya resuelta para la identidad de sesión en lugar de repetirla por cada ruta.

## Estética y accesibilidad

- `src/styles/General/Layouts/SidebarModern.css`: se retiró el bloque visual previo que estaba dentro del media query móvil; se mantuvieron las reglas base y los resets visuales necesarios para enlaces/botones de React Router. El scrollbar usa un thumb neutro.
- `src/styles/General/Layouts/AdminLayout.css` y `src/styles/General/Layouts/BusinessLayout.css`: ajustes del contenedor responsive/drawer.
- `src/admin/layout/AdminLayout.jsx`: botón de menú móvil con atributos accesibles y cierre con Escape.

## Pruebas añadidas/actualizadas

- `src/components/SidebarModern.test.jsx`: estado de ruta y contenido del menú.
- `src/pages/owner/OwnerBusinessFeaturePage.test.jsx`: rutas cortas de reportes/SRI y selección de empresa.
- `src/components/RouteGuard.test.jsx`: autorización, denegación y carga localizada.
- `src/hooks/useBusinessNavigation.test.js`: solicitudes concurrentes, aislamiento de usuario/contexto, expiración y errores.

Los detalles de decisiones visuales están en [sidebar-estetica.md](./sidebar-estetica.md); resultados y límites de validación, en [pruebas-navegacion-sidebar.md](./pruebas-navegacion-sidebar.md).
