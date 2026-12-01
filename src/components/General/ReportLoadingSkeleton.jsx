import React from 'react';
import './ReportLoadingSkeleton.css';

const ReportLoadingSkeleton = ({ kpiCount = 4, variant = 'chart' }) => (
  <div className="report-loading-skeleton" aria-label="Cargando reporte" aria-busy="true">
    {kpiCount > 0 && (
      <section
        className={`rd-kpi-strip ${kpiCount === 3 ? 'rd-kpi-strip-3' : ''} report-loading-kpis-${kpiCount}`}
        aria-hidden="true"
      >
        {Array.from({ length: kpiCount }, (_, index) => (
          <div className="rd-kpi" key={index}>
            <span className="report-skeleton-block report-skeleton-kpi-label" />
            <span className="report-skeleton-block report-skeleton-kpi-value" />
          </div>
        ))}
      </section>
    )}

    {variant === 'chart' && (
      <section className="rd-panel report-loading-panel" aria-hidden="true">
        <header className="rd-panel-header">
          <span className="report-skeleton-block report-skeleton-heading" />
        </header>
        <div className="report-loading-chart">
          {[40, 72, 53, 88, 61, 77, 45, 68, 92, 56, 74, 49].map((height, index) => (
            <span key={index} style={{ height: `${height}%` }} />
          ))}
        </div>
      </section>
    )}

    {variant === 'ranking' && (
      <section className="rd-panel report-loading-panel" aria-hidden="true">
        <header className="rd-panel-header">
          <span className="report-skeleton-block report-skeleton-heading" />
        </header>
        <div className="report-loading-ranking">
          {[1, 2, 3, 4, 5].map(item => (
            <div className="report-loading-ranking-row" key={item}>
              <span className="report-skeleton-block report-loading-rank" />
              <span className="report-skeleton-block report-loading-rank-name" />
              <span className="report-skeleton-block report-loading-rank-value" />
            </div>
          ))}
        </div>
      </section>
    )}

    {variant === 'cards' && (
      <div className="report-loading-card-stack" aria-hidden="true">
        {[1, 2, 3, 4].map(card => (
          <section className="rd-panel report-loading-panel" key={card}>
            <header className="rd-panel-header">
              <span className="report-skeleton-block report-skeleton-heading" />
            </header>
            <div className="report-loading-form">
              <span className="report-skeleton-block report-loading-form-description" />
              <div className="report-loading-form-row">
                <span className="report-skeleton-block" />
                <span className="report-skeleton-block" />
              </div>
              <span className="report-skeleton-block report-loading-form-action" />
            </div>
          </section>
        ))}
      </div>
    )}

    {variant !== 'cards' && (
      <section className="rd-panel report-loading-panel" aria-hidden="true">
        <header className="rd-panel-header">
          <span className="report-skeleton-block report-skeleton-heading" />
        </header>
        <div className="report-loading-table">
          <div className="report-loading-table-row report-loading-table-head">
            {[1, 2, 3, 4, 5].map(item => (
              <span className="report-skeleton-block" key={item} />
            ))}
          </div>
          {[1, 2, 3, 4, 5].map(row => (
            <div className="report-loading-table-row" key={row}>
              {[1, 2, 3, 4, 5].map(cell => (
                <span className="report-skeleton-block" key={cell} />
              ))}
            </div>
          ))}
        </div>
      </section>
    )}
  </div>
);

export default ReportLoadingSkeleton;
