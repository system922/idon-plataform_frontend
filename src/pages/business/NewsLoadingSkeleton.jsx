import React from 'react';

const NewsLoadingSkeleton = () => (
  <div
    className="news-grid news-loading-skeleton"
    role="status"
    aria-label="Cargando novedades"
    aria-busy="true"
  >
    {[1, 2, 3, 4].map(card => (
      <article className="news-card news-card-skeleton" key={card} aria-hidden="true">
        <div className="news-card-header">
          <span className="news-skeleton-block news-skeleton-icon" />
          <span className="news-skeleton-block news-skeleton-badge" />
        </div>
        <span className="news-skeleton-block news-skeleton-title" />
        <div className="news-skeleton-content">
          <span className="news-skeleton-block" />
          <span className="news-skeleton-block" />
          <span className="news-skeleton-block news-skeleton-line-short" />
        </div>
        <div className="news-card-footer">
          <span className="news-skeleton-block news-skeleton-date" />
        </div>
      </article>
    ))}
  </div>
);

export default NewsLoadingSkeleton;
