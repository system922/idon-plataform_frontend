import React from 'react';
import { render, screen } from '@testing-library/react';
import ProductPickerModal from './ProductPickerModal';

jest.mock('../General/Modal', () => ({ children, isOpen }) => (
  isOpen ? <div role="dialog">{children}</div> : null
));

jest.mock('../General/CustomCombobox', () => ({
  options = [],
  value,
  onChange,
  ariaLabel,
}) => (
  <select
    aria-label={ariaLabel}
    value={value}
    onChange={event => onChange(event.target.value)}
  >
    {options.map(option => (
      <option key={option.value} value={option.value}>{option.label}</option>
    ))}
  </select>
));

test('renders one inventory-style search with the existing category filter', () => {
  render(
    <ProductPickerModal
      isOpen
      onClose={jest.fn()}
      searchQuery=""
      onSearchChange={jest.fn()}
      categories={[{ id: 1, name: 'Bebidas' }]}
      selectedCategory={null}
      onCategoryChange={jest.fn()}
      products={[]}
      onAddProduct={jest.fn()}
      error=""
      fmt={value => String(value)}
      filterLayout="inventory"
    />
  );

  expect(screen.getByText('Buscar productos')).toBeInTheDocument();
  expect(screen.getByText('Filtrar por:')).toBeInTheDocument();
  expect(screen.getByLabelText('Buscar código, producto o categoría')).toBeInTheDocument();
  expect(screen.queryByLabelText('Buscar por código de barras')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Categoría')).toHaveValue('');
  expect(screen.getByRole('option', { name: 'Bebidas' })).toBeInTheDocument();
});

test('keeps the existing barcode and product search inputs for the default POS layout', () => {
  render(
    <ProductPickerModal
      isOpen
      onClose={jest.fn()}
      barcodeInput=""
      onBarcodeChange={jest.fn()}
      onBarcodeSubmit={jest.fn()}
      searchQuery=""
      onSearchChange={jest.fn()}
      categories={[]}
      selectedCategory={null}
      onCategoryChange={jest.fn()}
      products={[]}
      onAddProduct={jest.fn()}
      error=""
      fmt={value => String(value)}
    />
  );

  expect(screen.getByText('Código de barras')).toBeInTheDocument();
  expect(screen.getByText('Buscar productos')).toBeInTheDocument();
  expect(screen.getByText('Filtrar por:')).toBeInTheDocument();
  expect(screen.getByText('Categoría')).toBeInTheDocument();
  expect(screen.getByLabelText('Buscar por código de barras')).toBeInTheDocument();
  expect(screen.getByLabelText('Buscar productos por nombre, código o SKU')).toBeInTheDocument();
});
