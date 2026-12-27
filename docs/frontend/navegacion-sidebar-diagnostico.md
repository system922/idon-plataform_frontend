# Diagnóstico de navegación del sidebar

## Alcance

Revisión limitada al frontend activo de IDON Control. No se modificaron backend, base de datos, migraciones ni esquemas.

## Hallazgos

| Hallazgo | Evidencia y efecto |
|---|---|
| Había rutas de navegación que terminaban en una navegación de documento. | Los manejadores globales de 401 en `src/index.js` y `src/services/apiClient.js` ahora notifican a React Router en lugar de asignar `window.location`. La sesión vencida podía llevar al usuario a interpretar el cambio de pantalla como recarga del sidebar. |
| Los cambios de empresa/sucursal incluían una recarga explícita. | `src/components/DashboardBusinessSelector.jsx` y `src/admin/layout/BusinessLayout.jsx` ahora actualizan el contexto de sesión sin recargar el documento. |
| Los elementos del menú no exponían consistentemente semántica de enlace ni estado de ruta. | `src/components/SidebarModern.jsx:63-95` usa `Link` para destinos internos y `aria-current="page"` para el destino actual; los botones quedan para acciones y secciones expandibles. |
| Las comprobaciones de estado/permisos y la carga de rutas podían hacer parecer que el shell se reiniciaba. | `src/App.js:294-450` reutiliza la comprobación de estado por identidad de sesión; `src/hooks/useBusinessNavigation.js:7-130` comparte solicitudes y resultados según usuario/empresa/sucursal/rol; `src/components/RouteGuard.jsx:14-50` mantiene el estado de permiso en el área de contenido. |
| Los límites de carga podían ocultar el layout junto al contenido diferido. | Los límites `Suspense` de `src/App.js:709-762, 821` y `src/admin/layout/BusinessLayout.jsx:1301-1308` muestran un skeleton dentro del contenido. El shell de negocio conserva su `<Outlet>`. |

## Estructura SPA y guardas

- `src/App.js:97-119, 847-863`: un puente recibe el evento interno `idon:navigate` y usa `useNavigate`; se valida que el destino sea una ruta interna.
- `src/admin/layout/BusinessLayout.jsx:463-520, 1298-1308`: el layout mantiene sidebar/header y presenta rutas hijas mediante `<Outlet>`.
- `src/admin/layout/AdminLayout.jsx:15-110`: el layout administrativo posee el sidebar y estado responsive; las rutas administrativas se renderizan dentro del layout.
- `src/components/RouteGuard.jsx:14-50`: usa el contexto de sesión, `Navigate` y la comprobación de permisos; no realiza una redirección de documento.
- `src/components/SidebarModern.jsx:63-95, 139-153`: los destinos usan React Router y marcan el actual con `aria-current`.

## Revisión de navegación dura restante

La búsqueda del código activo encontró recargas solo en recuperación/actualización:

- `src/components/ErrorBoundary.jsx:22`: recarga manual para recuperarse de un error fatal de renderizado.
- `src/hooks/useAppVersion.js:58`: recarga asociada a la actualización de versión.
- `src/pages/business/AccessDeniedPage.jsx:115`: lee `window.location.href` como dato de auditoría, no navega.
- `src/pages/LandingPage.jsx:105`: `href="#beneficios"` es un ancla dentro de la página.
- Enlaces `tel:`, `mailto:`, externos y una URL de pago dinámica no son rutas internas del sidebar.
- Las copias legacy `* copy.jsx` conservan código antiguo; no se encontraron importaciones que las conecten a la navegación activa y no se modificaron.

No se encontró evidencia de un guard del backend que fuerce recargas. No se cambió ni inspeccionó el backend para esta tarea.
