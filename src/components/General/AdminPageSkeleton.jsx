import React from 'react';
import './AdminPageSkeleton.css';

const AdminPageSkeleton = ({ variant = 'table' }) => {
  if (variant === 'dashboard') {
    return (
      <div className="admin-page-skeleton admin-page-skeleton-dashboard" aria-label="Cargando contenido" aria-busy="true">
        <div className="admin-skeleton-metrics" aria-hidden="true">
          {[1, 2, 3, 4].map(item => (
            <div className="admin-skeleton-metric" key={item}>
              <span className="admin-skeleton-block admin-skeleton-label" />
              <span className="admin-skeleton-block admin-skeleton-value" />
            </div>
          ))}
        </div>
        <div className="admin-skeleton-dashboard-grid" aria-hidden="true">
          <section className="admin-skeleton-panel admin-skeleton-chart">
            <span className="admin-skeleton-block admin-skeleton-heading" />
            <div className="admin-skeleton-chart-bars">
              {[42, 68, 51, 82, 61, 74, 47, 91, 58, 76, 49, 67].map((height, index) => (
                <span className="admin-skeleton-block" key={index} style={{ height: `${height}%` }} />
              ))}
            </div>
          </section>
          <section className="admin-skeleton-panel admin-skeleton-side-panel">
            <span className="admin-skeleton-block admin-skeleton-heading" />
            {[1, 2, 3, 4].map(item => (
              <div className="admin-skeleton-list-row" key={item}>
                <span className="admin-skeleton-block" />
                <span className="admin-skeleton-block" />
              </div>
            ))}
          </section>
        </div>
        <AdminSkeletonTable />
      </div>
    );
  }

  if (variant === 'form') {
    return (
      <div className="admin-page-skeleton admin-skeleton-panel admin-skeleton-form" aria-label="Cargando contenido" aria-busy="true">
        <span className="admin-skeleton-block admin-skeleton-heading" aria-hidden="true" />
        <div className="admin-skeleton-form-grid" aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <div className="admin-skeleton-field" key={index}>
              <span className="admin-skeleton-block admin-skeleton-label" />
              <span className="admin-skeleton-block admin-skeleton-input" />
            </div>
          ))}
        </div>
        <span className="admin-skeleton-block admin-skeleton-action" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="admin-page-skeleton" aria-label="Cargando contenido" aria-busy="true">
      <div className="admin-skeleton-toolbar" aria-hidden="true">
        <span className="admin-skeleton-block admin-skeleton-filter" />
        <span className="admin-skeleton-block admin-skeleton-search" />
      </div>
      <div className="admin-skeleton-metrics" aria-hidden="true">
        {[1, 2, 3].map(item => (
          <div className="admin-skeleton-metric" key={item}>
            <span className="admin-skeleton-block admin-skeleton-label" />
            <span className="admin-skeleton-block admin-skeleton-value" />
          </div>
        ))}
      </div>
      <AdminSkeletonTable />
    </div>
  );
};

const AdminSkeletonTable = () => (
  <section className="admin-skeleton-panel" aria-hidden="true">
    <div className="admin-skeleton-table-heading">
      <span className="admin-skeleton-block admin-skeleton-heading" />
      <span className="admin-skeleton-block admin-skeleton-search" />
    </div>
    <div className="admin-skeleton-table">
      <div className="admin-skeleton-table-row admin-skeleton-table-header">
        {[1, 2, 3, 4, 5].map(item => (
          <span className="admin-skeleton-block" key={item} />
        ))}
      </div>
      {[1, 2, 3, 4, 5].map(row => (
        <div className="admin-skeleton-table-row" key={row}>
          {[1, 2, 3, 4, 5].map(cell => (
            <span className="admin-skeleton-block" key={cell} />
          ))}
        </div>
      ))}
    </div>
  </section>
);

export default AdminPageSkeleton;
