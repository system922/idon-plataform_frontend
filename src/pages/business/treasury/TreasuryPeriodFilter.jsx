import React, { useState } from 'react';
import CustomCombobox from '../../../components/General/CustomCombobox';
import Modal from '../../../components/General/Modal';

export const treasuryDateOptions = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'day', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Este trimestre' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
];

export function getTreasuryDateRange(period, customStart, customEnd) {
  const now = new Date();
  let from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let to = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (period === 'all') {
    from = new Date(2020, 0, 1);
  } else if (period === 'week') {
    from.setDate(from.getDate() - 6);
  } else if (period === 'month') {
    from = new Date(now.getFullYear(), now.getMonth(), 1);
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  } else if (period === 'quarter') {
    const quarter = Math.floor(now.getMonth() / 3);
    from = new Date(now.getFullYear(), quarter * 3, 1);
    to = new Date(now.getFullYear(), quarter * 3 + 3, 0);
  } else if (period === 'year') {
    from = new Date(now.getFullYear(), 0, 1);
    to = new Date(now.getFullYear(), 11, 31);
  } else if (period === 'custom') {
    if (!customStart || !customEnd || customStart > customEnd) {
      return { from: null, to: null };
    }
    return { from: customStart, to: customEnd };
  }

  const formatDate = date => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

  return { from: formatDate(from), to: formatDate(to) };
}

function DateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');
  const validRange = localStart && localEnd && localStart <= localEnd;

  return (
    <div className="report-date-range-picker">
      <div className="report-date-range-inputs">
        <input
          type="date"
          value={localStart}
          onChange={event => setLocalStart(event.target.value)}
        />
        <span>a</span>
        <input
          type="date"
          value={localEnd}
          onChange={event => setLocalEnd(event.target.value)}
        />
      </div>
      <div className="report-date-range-actions">
        <button type="button" onClick={onClose} className="report-btn-cancel">
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => onApply(localStart, localEnd)}
          className="report-btn-apply"
          disabled={!validRange}
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

export default function TreasuryPeriodFilter({
  value,
  from,
  to,
  onChange,
  ariaLabel = 'Período',
}) {
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);

  return (
    <>
      <CustomCombobox
        forceDropup={false}
        options={treasuryDateOptions}
        value={value}
        onChange={period => {
          if (period === 'custom') {
            setShowCustomDate(true);
            return;
          }
          onChange({ period, ...getTreasuryDateRange(period) });
        }}
        placeholder="Todas las fechas"
        filterable={false}
        size="sm"
        ariaLabel={ariaLabel}
        className="compact-page-filter reports-advanced-filter-combobox"
      />
      <Modal
        isOpen={showCustomDate}
        onClose={() => setShowCustomDate(false)}
        title="Seleccionar fechas"
        size="sm"
        closeOnOverlayClick={false}
      >
        <DateRangePicker
          startDate={from || customStartDate}
          endDate={to || customEndDate}
          onApply={(from, to) => {
            setCustomStartDate(from);
            setCustomEndDate(to);
            onChange({ period: 'custom', from, to });
            setShowCustomDate(false);
          }}
          onClose={() => setShowCustomDate(false)}
        />
      </Modal>
    </>
  );
}
