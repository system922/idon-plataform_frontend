import React from 'react';
import './RouteContentFallback.css';

export default function RouteContentFallback() {
  return (
    <div
      className="route-content-fallback"
      role="status"
      aria-live="polite"
      aria-label="Cargando contenido"
    >
      <div className="route-content-fallback__heading" aria-hidden="true" />
      <div className="route-content-fallback__summary" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="route-content-fallback__panel" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
