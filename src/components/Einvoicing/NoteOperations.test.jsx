import React from 'react';
import { render, screen } from '@testing-library/react';
import { NoteDetailsModal } from './NoteOperations';

test('credit note details use one compact scrolling region', () => {
  const { container } = render(
    <NoteDetailsModal
      isOpen
      detail={{
        id: 'credit-note-1',
        credit_note_number: '001-001-000000003',
        status: 'autorizada',
      }}
      documentType="credit_note"
      onClose={jest.fn()}
    />
  );

  const dialogContent = container.querySelector('.einvoicing-note-details-modal');
  const content = container.querySelector('.einvoicing-note-details-body');

  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(dialogContent).toBeInTheDocument();
  expect(content).toBeInTheDocument();
  expect(content.style.maxHeight).toBe('');
  expect(content.style.overflowY).toBe('');
  expect(content.parentElement.style.overflowY).toBe('auto');
});
