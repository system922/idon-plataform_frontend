import React from 'react';

export default function ActiveCashSessionBadge({ session }) {
  if (!session) return null;

  const description = session.emission_point_description ||
    session.emissionPointDescription ||
    session.emission_point_name ||
    session.emissionPointName ||
    session.emission_point?.description ||
    session.emission_point?.name;
  const code = session.emission_point_code ||
    session.emissionPointCode ||
    session.emission_point?.code;
  const label = description || (code ? `Caja ${code}` : 'Caja');

  return (
    <span className="pos-cash-session-badge" title={label}>
      {label}
    </span>
  );
}
