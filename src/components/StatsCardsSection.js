import React from 'react';

const fmt = n =>
  typeof n !== 'number'
    ? '$0,00'
    : n.toLocaleString('es-EC', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

export default function StatsCardsSection({ stats, periodLabel = 'Hoy' }) {
  const { sales, purchases, balance, receivable } = stats;
  const isToday = periodLabel === 'Hoy';
  const rangeLabel = isToday ? 'hoy' : periodLabel.toLowerCase();

  const salesDetail = sales.tickets > 0
    ? `${sales.tickets} ticket${sales.tickets !== 1 ? 's' : ''}`
    : sales.month > 0
      ? `Cobros ${rangeLabel}: ${fmt(sales.month)}`
      : `Sin cobros ${rangeLabel}`;

  return (
    <section className="rd-kpi-strip dashboard-stat-kpis" aria-label="Resumen ejecutivo">
      <div className="rd-kpi">
        <div className="rd-kpi-label">
          {isToday ? 'Ventas cobradas hoy' : `Ventas cobradas · ${periodLabel}`}
        </div>
        <div className="rd-kpi-value">{fmt(sales.total)}</div>
        <div className="rd-kpi-meta">{salesDetail}</div>
      </div>
      <div className="rd-kpi">
        <div className="rd-kpi-label">
          {isToday ? 'Gastos hoy' : `Gastos · ${periodLabel}`}
        </div>
        <div className="rd-kpi-value">{fmt(purchases.total)}</div>
        <div className="rd-kpi-meta">Gastos operativos</div>
      </div>
      <div className="rd-kpi">
        <div className="rd-kpi-label">Balance neto</div>
        <div
          className="rd-kpi-value"
          style={{ color: balance < 0 ? 'var(--danger)' : 'var(--text-primary)' }}
        >
          {fmt(balance)}
        </div>
        <div className="rd-kpi-meta">Ganancia neta</div>
      </div>
      <div className="rd-kpi">
        <div className="rd-kpi-label">Saldo cuentas por cobrar</div>
        <div className="rd-kpi-value">{fmt(receivable.balance)}</div>
        <div className="rd-kpi-meta">
          {receivable.count} cuentas abiertas · crédito hoy: {fmt(receivable.createdToday)}
        </div>
      </div>
    </section>
  );
}