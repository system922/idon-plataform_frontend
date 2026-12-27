import React from 'react';

export function RetornablesSkeletonLine({ className = '' }) {
  return <span className={`retornables-skeleton__line ${className}`} aria-hidden="true" />;
}

export function RetornablesSkeletonMetrics({ count = 4 }) {
  return (
    <section className="retornables-bonuses-metrics retornables-skeleton__metrics" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <article key={index}>
          <RetornablesSkeletonLine className="retornables-skeleton__line--label" />
          <RetornablesSkeletonLine className="retornables-skeleton__line--value" />
        </article>
      ))}
    </section>
  );
}

export function RetornablesSkeletonTable({ columns = 5, rows = 6, toolbar = true }) {
  const gridStyle = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };

  return (
    <section className="retornables-card retornables-skeleton__table-card" aria-hidden="true">
      {toolbar && (
        <div className="retornables-skeleton__toolbar">
          <RetornablesSkeletonLine className="retornables-skeleton__line--search" />
          <RetornablesSkeletonLine className="retornables-skeleton__line--filter" />
          <RetornablesSkeletonLine className="retornables-skeleton__line--filter" />
        </div>
      )}
      <div className="retornables-skeleton__table">
        <div className="retornables-skeleton__row retornables-skeleton__row--head" style={gridStyle}>
          {Array.from({ length: columns }, (_, index) => (
            <RetornablesSkeletonLine key={index} className="retornables-skeleton__line--label" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, rowIndex) => (
          <div className="retornables-skeleton__row" style={gridStyle} key={rowIndex}>
            {Array.from({ length: columns }, (_, columnIndex) => (
              <RetornablesSkeletonLine
                key={columnIndex}
                className={columnIndex === 0
                  ? 'retornables-skeleton__line--long'
                  : 'retornables-skeleton__line--cell'}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export function RetornablesSkeletonSettingsCard() {
  return (
    <section className="retornables-bonuses-settings retornables-skeleton__settings" aria-hidden="true">
      <div>
        <RetornablesSkeletonLine className="retornables-skeleton__line--title" />
        <RetornablesSkeletonLine className="retornables-skeleton__line--description" />
      </div>
      <div className="retornables-skeleton__settings-controls">
        <RetornablesSkeletonLine className="retornables-skeleton__line--control" />
        <RetornablesSkeletonLine className="retornables-skeleton__line--button" />
      </div>
    </section>
  );
}

export function RetornablesSkeletonRouteForm() {
  return (
    <section className="retornables-card retornables-skeleton__route-form" aria-hidden="true">
      <div className="retornables-card__header">
        <div className="retornables-skeleton__form-heading">
          <RetornablesSkeletonLine className="retornables-skeleton__line--title" />
          <RetornablesSkeletonLine className="retornables-skeleton__line--description" />
        </div>
      </div>
      <div className="retornables-skeleton__form-fields">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="retornables-skeleton__form-field" key={index}>
            <RetornablesSkeletonLine className="retornables-skeleton__line--label" />
            <RetornablesSkeletonLine className="retornables-skeleton__line--control" />
          </div>
        ))}
      </div>
      <div className="retornables-skeleton__form-footer">
        <RetornablesSkeletonLine className="retornables-skeleton__line--quantity" />
        <RetornablesSkeletonLine className="retornables-skeleton__line--price" />
        <RetornablesSkeletonLine className="retornables-skeleton__line--search" />
        <RetornablesSkeletonLine className="retornables-skeleton__line--button" />
      </div>
    </section>
  );
}
