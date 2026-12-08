const previewHtml = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>IDON Control | Ventas, Inventario y Facturación electrónica</title>
    <meta name="description" content="IDON: Software de gestión para negocios en Ecuador. Facturación electrónica SRI, control de inventario, POS y CRM desde $10/mes. ¡Simplifica tu negocio hoy!" />
    <link rel="canonical" href="https://www.idonplataform.site/" />
    <meta property="og:title" content="IDON Control | Simplifica tu Gestión de Negocios" />
    <meta property="og:description" content="Software de gestión para negocios en Ecuador. Controla ventas, inventario y facturación electrónica SRI desde una sola plataforma." />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://www.idonplataform.site/" />
    <meta property="og:site_name" content="IDON" />
    <meta property="og:locale" content="es_EC" />
    <meta property="og:image" content="https://www.idonplataform.site/logo-og.png" />
    <meta property="og:image:secure_url" content="https://www.idonplataform.site/logo-og.png" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="2000" />
    <meta property="og:image:height" content="2000" />
    <meta property="og:image:alt" content="Logo de IDON Control" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="IDON Control | Simplifica tu Gestión de Negocios" />
    <meta name="twitter:description" content="Software de gestión para negocios en Ecuador. Controla ventas, inventario y facturación electrónica SRI desde una sola plataforma." />
    <meta name="twitter:image" content="https://www.idonplataform.site/logo-og.png" />
    <meta name="twitter:image:alt" content="Logo de IDON Control" />
  </head>
  <body></body>
</html>`;

module.exports = (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    response.statusCode = 405;
    response.end();
    return;
  }

  response.statusCode = 200;
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Vary', 'User-Agent');
  response.end(request.method === 'HEAD' ? undefined : previewHtml);
};
