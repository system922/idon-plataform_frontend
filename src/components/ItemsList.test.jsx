import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ItemsList from './ItemsList';

test('renders the shared edit and delete buttons when requested', () => {
  const onEdit = jest.fn();
  const onDelete = jest.fn();
  const item = {
    id: 'item-1',
    product_name: 'Bidón retornable',
    quantity: 1,
    unit_price: 5,
  };

  render(
    <ItemsList
      items={[item]}
      abrirEditarItem={onEdit}
      eliminarItem={onDelete}
      standardActionButtons
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Editar producto' }));
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar producto' }));

  expect(onEdit).toHaveBeenCalledWith(item);
  expect(onDelete).toHaveBeenCalledWith('item-1');
  expect(screen.getByRole('group')).toHaveClass('order-history-item-actions');
});

test('keeps existing item actions as default for other ItemsList consumers', () => {
  render(
    <ItemsList
      items={[{ id: 'item-1', product_name: 'Producto', quantity: 1, unit_price: 5 }]}
      abrirEditarItem={jest.fn()}
      eliminarItem={jest.fn()}
    />
  );

  expect(screen.getByTitle('Editar')).not.toHaveClass('btn');
  expect(screen.getByTitle('Eliminar')).not.toHaveClass('btn');
});
