import React, { useMemo } from 'react';
import { useSession } from '../../context/SessionContext';
import CustomCombobox from './CustomCombobox';

export default function BranchFilter({
  value,
  onChange,
  includeAll = true,
  placeholder = 'Filtrar por sucursal',
  size = 'sm',
  className = '',
}) {
  const { branches = [] } = useSession();
  const options = useMemo(() => [
    ...(includeAll ? [{ value: 'all', label: 'Todas las sucursales' }] : []),
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches, includeAll]);

  if (branches.length <= 1) return null;

  return (
    <CustomCombobox
      forceDropup={false}
      options={options}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      filterable={branches.length > 5}
      size={size}
      className={className}
      ariaLabel="Filtrar por sucursal"
    />
  );
}
