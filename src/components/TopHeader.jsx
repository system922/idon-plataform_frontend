import React from 'react';
import { useLocation } from 'react-router-dom';
import { FiLock } from 'react-icons/fi';
import { usePageMeta } from '../context/PageMetaContext';
import { useSession } from '../context/SessionContext';
import { IconTextButton } from './General/Button';
import InboxNotificationBell from './InboxNotificationBell';
import { useInboxAccess } from '../hooks/useInbox';

const ROUTE_META = {
  '/app/dashboard': {
    title: 'Dashboard General',
    subtitle: 'Resumen consolidado y comparación de tus empresas',
  },
  '/owner/dashboard': {
    title: 'Dashboard General',
    subtitle: 'Resumen consolidado y comparación de tus empresas',
  },
  '/app/idon-news': {
    title: 'Novedades IDON',
    subtitle: 'Conoce las últimas actualizaciones y anuncios de la plataforma.',
  },
  '/owner/idon-news': {
    title: 'Novedades IDON',
    subtitle: 'Conoce las últimas actualizaciones y anuncios de la plataforma.',
  },
  '/app/alertas-notificaciones': {
    title: 'Alertas y Notificaciones',
    subtitle: 'Consulta tus alertas y el historial de actividad de esta empresa.',
  },
  '/owner/alertas-notificaciones': {
    title: 'Alertas y Notificaciones',
    subtitle: 'Consulta tus alertas y el historial de actividad de esta empresa.',
  },
  '/owner/branches': {
    title: 'Ubicaciones de la Empresa',
    subtitle: 'Gestiona sucursales, bodegas y puntos de emisión.',
  },
};

function routeMeta(pathname) {
  if (ROUTE_META[pathname]) return ROUTE_META[pathname];
  const parts = pathname.split('/').filter(Boolean);
  const routeName = (parts[parts.length - 1] || 'IDON Control')
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
  return {
    title: routeName,
    subtitle: 'Gestiona la información y actividad de tu empresa.',
  };
}

export default function TopHeader({ onCloseCash, activeCashSession = null }) {
  const location = useLocation();
  const { selectedBusiness } = useSession();
  const { pathname } = location;
  const businessId = new URLSearchParams(location.search).get('businessId') ||
    selectedBusiness?.id ||
    null;
  const pageMetaContext = usePageMeta();
  const { canView, loading } = useInboxAccess(businessId);
  const fallback = routeMeta(pathname);
  const title = pageMetaContext?.pageMeta?.title || fallback.title;
  const subtitle = pageMetaContext?.pageMeta?.subtitle || fallback.subtitle;
  const cashSessionName = String(
    activeCashSession?.emission_point_description ||
    activeCashSession?.emission_point_name ||
    activeCashSession?.emission_point_code ||
    activeCashSession?.emission_point_id ||
    ''
  ).trim();
  const closeCashLabel = cashSessionName
    ? /^caja\b/i.test(cashSessionName)
      ? `Cuadrar ${cashSessionName}`
      : `Cuadrar Caja ${cashSessionName}`
    : 'Cuadrar Caja';

  return (
    <header className="idon-top-header">
      <div className="idon-top-header-copy">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        <span className="idon-top-header-accent" aria-hidden="true" />
      </div>
      <div className="idon-top-header-actions">
        {onCloseCash && (
          <IconTextButton
            variant="success"
            size="sm"
            onClick={() => onCloseCash()}
            className="idon-top-header-close-cash"
            title={closeCashLabel}
            ariaLabel={closeCashLabel}
          >
            <FiLock size={16} />
            <span>{closeCashLabel}</span>
          </IconTextButton>
        )}
        {businessId && canView && !loading && (
          <InboxNotificationBell businessId={String(businessId)} />
        )}
      </div>
    </header>
  );
}
