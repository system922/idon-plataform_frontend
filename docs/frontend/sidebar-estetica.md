# Decisiones de diseño del sidebar

## Sistema visual

- Fondo blanco y superficies gris claro; azul oscuro `#0B1F3A` para texto/identidad y naranja IDON `#FF6B00` para el acento.
- Tipografía heredada de `var(--font-family)` con alternativa de sistema.
- Iconografía existente del proyecto, con tamaño y alineación consistentes; no se añadió una dependencia.
- Secciones y destinos tienen alturas/padding uniformes. Los submenús usan separador lateral y espaciado jerárquico.
- El bloque de usuario conserva avatar, nombre y distintivo del rol; el menú inferior mantiene el mismo lenguaje visual.

## Estados e interacción

- Hover: fondo gris tenue; activo: fondo naranja muy claro, texto azul y acento lateral naranja.
- Focus de teclado: outline de alto contraste con separación visible.
- Los botones de menú comunican expansión mediante `aria-expanded`/`aria-controls`; los enlaces actuales declaran `aria-current="page"`.
- Transiciones de 180 ms para color/superficie; se desactivan con `prefers-reduced-motion`.
- En viewport móvil, el sidebar funciona como drawer y se puede cerrar desde el control, el backdrop o Escape.

## Implementación

- Estructura y semántica: `src/components/SidebarModern.jsx`.
- Estilos y breakpoints: `src/styles/General/Layouts/SidebarModern.css`.
- Controles del drawer: `src/admin/layout/AdminLayout.jsx` y `src/admin/layout/BusinessLayout.jsx`; estilos en `src/styles/General/Layouts/AdminLayout.css` y `src/styles/General/Layouts/BusinessLayout.css`.

La revisión visual se implementó en código, pero no se verificó con cuentas autenticadas en navegador; ver [pruebas-navegacion-sidebar.md](./pruebas-navegacion-sidebar.md).
