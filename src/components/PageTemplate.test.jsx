import React from 'react';
import { render, screen } from '@testing-library/react';
import PageTemplate from './PageTemplate';

test('keeps page content visible during refresh after initial load', () => {
  const { rerender } = render(
    <PageTemplate
      title="Reportes"
      loading
      loadingContent={<span>Cargando reporte inicial</span>}
    >
      <div>Filtros del reporte</div>
    </PageTemplate>
  );

  expect(screen.getByText('Cargando reporte inicial')).toBeInTheDocument();
  expect(screen.queryByText('Filtros del reporte')).not.toBeInTheDocument();

  rerender(
    <PageTemplate title="Reportes" loading={false}>
      <div>Filtros del reporte</div>
    </PageTemplate>
  );
  expect(screen.getByText('Filtros del reporte')).toBeInTheDocument();

  rerender(
    <PageTemplate title="Reportes" loading>
      <div>Filtros del reporte</div>
    </PageTemplate>
  );

  expect(screen.getByText('Filtros del reporte')).toBeInTheDocument();
  expect(screen.getByText('Filtros del reporte').parentElement).toHaveAttribute('aria-busy', 'true');
});

test('shows the provided skeleton during refresh when requested', () => {
  const { rerender } = render(
    <PageTemplate title="Reportes" loading={false}>
      <div>Filtros del reporte</div>
    </PageTemplate>
  );

  rerender(
    <PageTemplate
      title="Reportes"
      loading
      loadingContent={<span>Actualizando reporte</span>}
      showLoadingContentOnRefresh
    >
      <div>Filtros del reporte</div>
    </PageTemplate>
  );

  expect(screen.getByText('Actualizando reporte')).toBeInTheDocument();
  expect(screen.queryByText('Filtros del reporte')).not.toBeInTheDocument();
});
