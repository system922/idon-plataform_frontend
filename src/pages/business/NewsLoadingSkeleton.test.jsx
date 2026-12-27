import React from 'react';
import { render, screen } from '@testing-library/react';
import NewsLoadingSkeleton from './NewsLoadingSkeleton';

test('renders accessible news-card placeholders while loading', () => {
  const { container } = render(<NewsLoadingSkeleton />);

  expect(screen.getByRole('status', { name: 'Cargando novedades' }))
    .toHaveAttribute('aria-busy', 'true');
  expect(container.querySelectorAll('.news-card-skeleton')).toHaveLength(4);
});
