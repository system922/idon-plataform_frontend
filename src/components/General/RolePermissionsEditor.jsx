import React, { useMemo, useState } from 'react';
import { FiChevronDown, FiChevronRight } from 'react-icons/fi';
import {
  normalizePermissionsForModules,
  PERMISSION_ACTIONS,
} from '../../utils/permissions';
import {
  getSpecialPageActions,
  getSupportedPageActions,
} from '../../config/pagePermissions';

const ACTION_LABELS = {
  read: 'Ver',
  create: 'Crear',
  update: 'Modificar',
  delete: 'Eliminar',
};

function findModule(modules, moduleId) {
  return modules.find(module =>
    String(module.id) === String(moduleId) || module.code === moduleId
  );
}

export function RolePermissionsSummary({ permissions, modules }) {
  const normalized = normalizePermissionsForModules(permissions, modules);

  if (!normalized.length) {
    return <span className="roles-perms-empty">Sin acceso</span>;
  }

  const moduleNames = normalized.map(permission =>
    findModule(modules, permission.modulo)?.name || 'Módulo no disponible'
  );
  return <span className="role-permission-summary-text">{moduleNames.join(', ')}</span>;
}

export default function RolePermissionsEditor({
  modules = [],
  permissions = [],
  onChange,
}) {
  const [expandedModules, setExpandedModules] = useState([]);
  const [expandedFeatures, setExpandedFeatures] = useState([]);
  const normalized = useMemo(
    () => normalizePermissionsForModules(permissions, modules),
    [permissions, modules]
  );

  const featureKey = (moduleId, featureId) => `${moduleId}:${featureId}`;

  const toggleModuleExpanded = moduleId => {
    setExpandedModules(current => current.includes(moduleId)
      ? current.filter(id => id !== moduleId)
      : [...current, moduleId]);
  };

  const toggleModuleAssignment = module => {
    const moduleId = String(module.id);
    const assigned = normalized.some(permission => permission.modulo === moduleId);
    if (assigned) {
      onChange(normalized.filter(permission => permission.modulo !== moduleId));
      setExpandedModules(current => current.filter(id => id !== moduleId));
      setExpandedFeatures(current => current.filter(key => !key.startsWith(`${moduleId}:`)));
      return;
    }

    onChange([...normalized, { modulo: moduleId, features: [] }]);
    setExpandedModules(current => current.includes(moduleId) ? current : [...current, moduleId]);
  };

  const toggleFeature = (moduleId, featureId) => {
    const modulePermission = normalized.find(item => item.modulo === moduleId);
    const selected = modulePermission?.features.find(item => item.id === featureId);
    const key = featureKey(moduleId, featureId);

    if (selected) {
      onChange(normalized.map(permission => permission.modulo === moduleId
        ? {
          ...permission,
          features: permission.features.filter(item => item.id !== featureId),
        }
        : permission));
      setExpandedFeatures(current => current.filter(item => item !== key));
      return;
    }

    const features = [...(modulePermission?.features || []), { id: featureId, actions: ['read'] }];
    onChange(modulePermission
      ? normalized.map(permission => permission.modulo === moduleId
        ? { ...permission, features }
        : permission)
      : [...normalized, { modulo: moduleId, features }]);
    setExpandedModules(current => current.includes(moduleId) ? current : [...current, moduleId]);
    setExpandedFeatures(current => current.includes(key) ? current : [...current, key]);
  };

  const toggleAction = (moduleId, featureId, action) => {
    const modulePermission = normalized.find(item => item.modulo === moduleId);
    const feature = modulePermission?.features.find(item => item.id === featureId);
    const actions = feature
      ? feature.actions.includes(action)
        ? feature.actions.filter(item => item !== action)
        : [...feature.actions, action]
      : [action];
    const updatedFeature = {
      id: featureId,
      actions: PERMISSION_ACTIONS.filter(item => actions.includes(item)),
    };

    onChange(modulePermission
      ? normalized.map(permission => permission.modulo === moduleId
        ? {
          ...permission,
          features: feature
            ? permission.features.map(item => item.id === featureId ? updatedFeature : item)
            : [...permission.features, updatedFeature],
        }
        : permission)
      : [...normalized, { modulo: moduleId, features: [updatedFeature] }]);
  };

  const toggleFeatureExpanded = (moduleId, featureId) => {
    const key = featureKey(moduleId, featureId);
    setExpandedFeatures(current => current.includes(key)
      ? current.filter(item => item !== key)
      : [...current, key]);
  };

  return (
    <div className="roles-permissions-section">
      <label>Módulos y funcionalidades</label>
      <p className="roles-permissions-hint">
        Selecciona los módulos, funcionalidades y acciones que tendrá este rol.
      </p>

      {modules.length === 0 ? (
        <div className="roles-no-modules">Esta empresa no tiene módulos activos.</div>
      ) : (
        <div className="roles-module-accordion-list">
          {modules.map(module => {
            const moduleId = String(module.id);
            const modulePermission = normalized.find(item => item.modulo === moduleId);
            const moduleExpanded = expandedModules.includes(moduleId);

            return (
              <section className="roles-module-accordion-item" key={moduleId}>
                <div className="roles-module-row">
                  <input
                    type="checkbox"
                    checked={Boolean(modulePermission)}
                    onClick={event => event.stopPropagation()}
                    onChange={() => toggleModuleAssignment(module)}
                    aria-label={`Asignar módulo ${module.name}`}
                    className="roles-module-checkbox"
                  />
                  <button
                    type="button"
                    className="roles-module-name-button"
                    onClick={() => toggleModuleExpanded(moduleId)}
                    aria-expanded={moduleExpanded}
                  >
                    {module.name}
                  </button>
                  <button
                    type="button"
                    className="roles-accordion-chevron"
                    onClick={() => toggleModuleExpanded(moduleId)}
                    aria-label={`${moduleExpanded ? 'Colapsar' : 'Expandir'} módulo ${module.name}`}
                    aria-expanded={moduleExpanded}
                  >
                    {moduleExpanded
                      ? <FiChevronDown size={17} />
                      : <FiChevronRight size={17} />}
                  </button>
                </div>

                {moduleExpanded && (
                  <div className="roles-module-panel">
                    {module.features?.length ? (
                      <div className="roles-feature-accordion-list">
                        {module.features.map(feature => {
                          const featureId = String(feature.id);
                          const featurePermission = modulePermission?.features.find(
                            item => item.id === featureId
                          );
                          const featureSelected = Boolean(featurePermission);
                          const key = featureKey(moduleId, featureId);
                          const featureExpanded = expandedFeatures.includes(key);

                          return (
                            <section className="roles-feature-accordion-item" key={featureId}>
                              <div className="roles-feature-row">
                                <input
                                  type="checkbox"
                                  checked={featureSelected}
                                  onClick={event => event.stopPropagation()}
                                  onChange={() => toggleFeature(moduleId, featureId)}
                                  aria-label={`Asignar funcionalidad ${feature.name}`}
                                  className="roles-feature-checkbox"
                                />
                                <button
                                  type="button"
                                  className="roles-feature-name-button"
                                  onClick={() => toggleFeatureExpanded(moduleId, featureId)}
                                  aria-expanded={featureExpanded}
                                >
                                  <span>{feature.name}</span>
                                  {feature.is_premium && (
                                    <span className="roles-feature-premium">PRO</span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  className="roles-accordion-chevron"
                                  onClick={() => toggleFeatureExpanded(moduleId, featureId)}
                                  aria-label={`${featureExpanded ? 'Colapsar' : 'Expandir'} funcionalidad ${feature.name}`}
                                  aria-expanded={featureExpanded}
                                >
                                  {featureExpanded
                                    ? <FiChevronDown size={16} />
                                    : <FiChevronRight size={16} />}
                                </button>
                              </div>

                              {featureExpanded && (
                                <div className="roles-feature-permissions">
                                  {PERMISSION_ACTIONS.filter(action =>
                                    getSupportedPageActions(feature.code).includes(action)
                                  ).map(action => (
                                    <label key={action}>
                                      <input
                                        type="checkbox"
                                        checked={featurePermission?.actions.includes(action) || false}
                                        onChange={() => toggleAction(moduleId, featureId, action)}
                                      />
                                      {ACTION_LABELS[action]}
                                    </label>
                                  ))}
                                  {getSpecialPageActions(feature.code).length > 0 && (
                                    <div className="roles-special-actions">
                                      <span className="roles-special-actions-title">Acciones especiales</span>
                                      {getSpecialPageActions(feature.code).map(action => (
                                        <span
                                          className="roles-special-action"
                                          key={action.name}
                                          title={`Disponible con permiso: ${ACTION_LABELS[action.operation]}`}
                                        >
                                          {action.name}
                                          <small>{ACTION_LABELS[action.operation]}</small>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </section>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="roles-permissions-hint">
                        Este módulo no tiene funcionalidades activas.
                      </p>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
