import React from 'react';
import CustomCombobox from './CustomCombobox';

export default function OwnerBusinessFilter({
  filter,
  className = '',
  comboboxClassName = '',
}) {
  if (!filter) return null;

  return (
    <div className={`filter-toolbar-control ${className}`.trim()}>
      <span className="filter-toolbar-control-label">EMPRESA</span>
      <CustomCombobox
        forceDropup={false}
        options={filter.options}
        value={filter.value}
        onChange={filter.onChange}
        placeholder="Selecciona una empresa"
        ariaLabel="Filtrar por empresa"
        filterable={filter.options.length > 5}
        size="sm"
        className={comboboxClassName}
        disabled={filter.options.length <= 1}
      />
    </div>
  );
}
