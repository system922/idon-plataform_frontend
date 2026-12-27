import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import RolePermissionsEditor, {
  RolePermissionsSummary,
} from './RolePermissionsEditor';

const modules = [{
  id: 'module-uuid',
  code: 'core',
  name: 'Core',
  features: [{
    id: 'feature-uuid',
    code: 'core.roles',
    name: 'Roles',
  }],
}, {
  id: 'inventory-uuid',
  code: 'inventory',
  name: 'Inventario',
  features: [],
}];

function EditorHarness({ initialPermissions = [] }) {
  const [permissions, setPermissions] = useState(initialPermissions);
  return (
    <>
      <RolePermissionsEditor
        modules={modules}
        permissions={permissions}
        onChange={setPermissions}
      />
      <output data-testid="permissions">{JSON.stringify(permissions)}</output>
    </>
  );
}

test('module and feature checkboxes save canonical permissions and remove assignments', () => {
  render(<EditorHarness />);

  expect(screen.getByRole('checkbox', {
    name: 'Asignar módulo Inventario',
  })).not.toBeChecked();
  const moduleCheckbox = screen.getByRole('checkbox', { name: 'Asignar módulo Core' });
  fireEvent.click(moduleCheckbox);
  expect(JSON.parse(screen.getByTestId('permissions').textContent)).toEqual([{
    modulo: 'module-uuid',
    features: [],
  }]);

  fireEvent.click(screen.getByRole('checkbox', { name: 'Asignar funcionalidad Roles' }));
  ['Crear', 'Modificar', 'Eliminar'].forEach(action => {
    fireEvent.click(screen.getByRole('checkbox', { name: action }));
  });
  expect(JSON.parse(screen.getByTestId('permissions').textContent)).toEqual([{
    modulo: 'module-uuid',
    features: [{
      id: 'feature-uuid',
      actions: ['read', 'create', 'update', 'delete'],
    }],
  }]);

  fireEvent.click(moduleCheckbox);
  expect(JSON.parse(screen.getByTestId('permissions').textContent)).toEqual([]);
});

test('unassigning a feature collapses it and keeps its module assignment', () => {
  render(
    <EditorHarness
      initialPermissions={[{
        modulo: 'module-uuid',
        features: [{ id: 'feature-uuid', actions: ['read', 'create'] }],
      }]}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Expandir módulo Core' }));
  fireEvent.click(screen.getByRole('button', { name: 'Expandir funcionalidad Roles' }));
  fireEvent.click(screen.getByRole('checkbox', {
    name: 'Asignar funcionalidad Roles',
  }));

  expect(JSON.parse(screen.getByTestId('permissions').textContent)).toEqual([{
    modulo: 'module-uuid',
    features: [],
  }]);
  expect(screen.queryByRole('checkbox', { name: 'Ver' })).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Asignar módulo Core' })).toBeChecked();
});

test('legacy module and feature codes resolve to catalog names and full access', () => {
  const { container } = render(
    <>
      <RolePermissionsEditor
        modules={modules}
        permissions={[{ modulo: 'core', features: ['core.roles'] }]}
        onChange={() => {}}
      />
      <RolePermissionsSummary
        modules={modules}
        permissions={[{ modulo: 'core', features: ['core.roles'] }]}
      />
    </>
  );

  const moduleCheckbox = screen.getByRole('checkbox', { name: 'Asignar módulo Core' });
  expect(moduleCheckbox).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Expandir módulo Core' }));
  const featureCheckbox = screen.getByRole('checkbox', {
    name: 'Asignar funcionalidad Roles',
  });
  expect(featureCheckbox).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Expandir funcionalidad Roles' }));
  ['Ver', 'Crear', 'Modificar', 'Eliminar'].forEach(action => {
    expect(screen.getByRole('checkbox', { name: action })).toBeChecked();
  });
  expect(container.querySelector('.role-permission-summary-text').textContent).toBe('Core');
  expect(container.querySelector('.role-permission-summary-text').textContent)
    .not.toContain('Inventario');
  expect(container.textContent).not.toContain('module-uuid');
  expect(container.textContent).not.toContain('feature-uuid');
});
