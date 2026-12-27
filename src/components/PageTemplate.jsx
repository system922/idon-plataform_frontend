/**
 * ════════════════════════════════════════════════════════════════
 * PAGETEMPLATE - Componente Universal para TODO el Sistema
 *
 * UN componente para controlar TODAS las páginas:
 * - Admin pages (theme="admin")
 * - Business pages (theme="business")
 * - Public pages (theme="default")
 *
 * Estilos moderno naranja + dark theme
 * ════════════════════════════════════════════════════════════════
 */

import React, { useEffect, useRef } from 'react';
import { FiAlertCircle, FiRotateCcw } from 'react-icons/fi';
import Logo from './Logo';
import AdminPageSkeleton from './General/AdminPageSkeleton';
import { usePageMeta } from '../context/PageMetaContext';

/**
 * PageTemplate - Componente Universal
 *
 * @param {string} title - Título principal de la página
 * @param {string} subtitle - Subtítulo descriptivo (opcional)
 * @param {React.ReactNode} children - Contenido de la página
 * @param {React.ReactNode} headerAction - Botones/acciones en el header (opcional)
 * @param {boolean} loading - Estado de carga
 * @param {React.ReactNode} loadingContent - Contenido de carga personalizado (opcional)
 * @param {string} error - Mensaje de error (opcional)
 * @param {function} onRetry - Callback para reintentar (opcional)
 * @param {string} theme - Tema visual: "admin" | "business" | "default"
 * @param {string} className - Clases CSS adicionales
 * @param {boolean} showLoadingContentOnRefresh - Muestra el skeleton durante recargas de datos
 */
const PageTemplate = ({
  title,
  subtitle,
  children,
  headerAction,
  loading = false,
  loadingContent = null,
  error = null,
  onRetry,
  theme = 'default',
  className = '',
  loadingVariant = 'table',
  showLoadingContentOnRefresh = false,
}) => {
  const hasLoadedContent = useRef(false);
  const pageMetaContext = usePageMeta();
  const setPageMeta = pageMetaContext?.setPageMeta;
  const resetPageMeta = pageMetaContext?.resetPageMeta;

  useEffect(() => {
    if (!loading) hasLoadedContent.current = true;
  }, [loading]);

  useEffect(() => {
    if (!setPageMeta) return undefined;
    setPageMeta({ title: title || '', subtitle: subtitle || '' });
    return () => resetPageMeta?.();
  }, [setPageMeta, resetPageMeta, title, subtitle]);

  const showInitialLoading = loading && (
    !hasLoadedContent.current || showLoadingContentOnRefresh
  );

  return (
    <div className={`page-template page-template-${theme} ${className}`}>
      {/* HEADER CON TÍTULO Y ACCIONES */}
      {(headerAction || (!pageMetaContext && (title || subtitle))) && (
        <div className="page-template-header">
          <div className="page-template-header-content">
            {!pageMetaContext && title && <h1 className="page-template-title">{title}</h1>}
            {!pageMetaContext && subtitle && <p className="page-template-subtitle">{subtitle}</p>}
          </div>
          {headerAction && (
            <div className="page-template-header-actions">
              {headerAction}
            </div>
          )}
        </div>
      )}

      {/* ERROR STATE */}
      {error && (
        <div className="page-template-error">
          <div className="page-template-error-content">
            <div className="page-template-error-icon">
              <FiAlertCircle size={24} />
            </div>
            <div>
              <h4 className="page-template-error-title">⚠️ Error al cargar</h4>
              <p className="page-template-error-message">{error}</p>
            </div>
          </div>
          {onRetry && (
            <button
              className="page-template-error-retry"
              onClick={onRetry}
              title="Reintentar cargar"
            >
              <FiRotateCcw size={14} />
              Reintentar
            </button>
          )}
        </div>
      )}

      {/* LOADING STATE */}
      {showInitialLoading ? (
        loadingContent || (
          theme === 'admin' ? (
            <AdminPageSkeleton variant={loadingVariant} />
          ) : (
            <div className="page-template-loading">
              <Logo size="sm" />
              <div className="page-template-spinner"></div>
              <p>Cargando...</p>
            </div>
          )
        )
      ) : (
        /* CONTENT */
        <div className="page-template-content" aria-busy={loading}>
          {children}
        </div>
      )}
    </div>
  );
};

export default PageTemplate;
