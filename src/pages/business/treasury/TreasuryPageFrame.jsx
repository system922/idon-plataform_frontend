import React from 'react';
import PageTemplate from '../../../components/PageTemplate';
import '../../../styles/General/Components/FilterToolbarLabels.css';

export function TreasuryPageFrame({
  title,
  subtitle,
  loading,
  loadingContent,
  showLoadingContentOnRefresh = false,
  error,
  onRetry,
  headerAction,
  children,
}) {
  return (
    <PageTemplate
      theme="business"
      title={title}
      subtitle={subtitle}
      loading={loading}
      loadingContent={loadingContent}
      showLoadingContentOnRefresh={showLoadingContentOnRefresh}
      error={error}
      onRetry={onRetry}
      headerAction={headerAction}
      className="compact-page-template"
    >
      {children}
    </PageTemplate>
  );
}

export function TreasuryAccessNotice({
  title,
  loading,
  message = 'No tiene permiso Ver para este módulo de Tesorería.',
}) {
  return (
    <TreasuryPageFrame title={title} loading={loading}>
      {!loading && (
        <div role="alert" className="alert alert-error">
          {message}
        </div>
      )}
    </TreasuryPageFrame>
  );
}

export function TreasuryFormField({ label, children }) {
  return (
    <div className="form-group">
      <label>{label}</label>
      {children}
    </div>
  );
}
