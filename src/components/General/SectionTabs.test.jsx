import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import SectionTabs from './SectionTabs';

const items = [
  { id: 'summary', label: 'Resumen' },
  { id: 'subscription', label: 'Suscripción' },
  { id: 'modules', label: 'Módulos contratados' },
];

function TabsHarness() {
  const [activeKey, setActiveKey] = useState('summary');

  return (
    <>
      <SectionTabs
        items={items}
        activeKey={activeKey}
        onChange={setActiveKey}
        ariaLabel="Suscripción y facturación"
        idPrefix="billing"
      />
      <section
        id="billing-panel"
        role="tabpanel"
        aria-labelledby={`billing-tab-${activeKey}`}
      />
    </>
  );
}

test('selects tabs and supports arrow-key navigation', () => {
  render(<TabsHarness />);

  const summaryTab = screen.getByRole('tab', { name: 'Resumen' });
  const subscriptionTab = screen.getByRole('tab', { name: 'Suscripción' });

  expect(summaryTab).toHaveAttribute('aria-selected', 'true');
  expect(summaryTab).toHaveAttribute('aria-controls', 'billing-panel');
  expect(screen.getByRole('tabpanel')).toHaveAttribute(
    'aria-labelledby',
    'billing-tab-summary'
  );

  fireEvent.keyDown(summaryTab, { key: 'ArrowRight' });

  expect(subscriptionTab).toHaveFocus();
  expect(subscriptionTab).toHaveAttribute('aria-selected', 'true');
  expect(summaryTab).toHaveAttribute('tabindex', '-1');

  fireEvent.keyDown(subscriptionTab, { key: 'End' });
  expect(screen.getByRole('tab', { name: 'Módulos contratados' })).toHaveFocus();

  fireEvent.click(summaryTab);
  expect(summaryTab).toHaveAttribute('aria-selected', 'true');
});
