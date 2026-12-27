// src/admin/pages/users/ActivityLogs.jsx
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FiSearch, FiRefreshCw,
  FiEye, FiEdit2, FiTrash2, FiPlus, FiLogIn, FiLogOut,
  FiDownload, FiMail,
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton } from '../../components/General/Button';
import { adminApi } from '../../config/api';
import '../../styles/General/Components/FilterToolbarLabels.css';

export default function ActivityLogs() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [logs, setLogs] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAction, setFilterAction] = useState('all');
  const [filterUser, setFilterUser] = useState('all');

  const fetchLogs = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      setError(null);
      const res = await adminApi.get('/admin/activity-logs');
      if (!Array.isArray(res.data)) {
        throw new Error('La respuesta de actividad no tiene el formato esperado');
      }
      setLogs(res.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Error al cargar logs de actividad'
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchLogs(false);
    } finally {
      setRefreshing(false);
    }
  };

  const getActionBadge = (action) => {
    const actions = {
      create: { color: '#10b981', label: 'Creación', icon: FiPlus },
      update: { color: '#3b82f6', label: 'Actualización', icon: FiEdit2 },
      delete: { color: '#ef4444', label: 'Eliminación', icon: FiTrash2 },
      login: { color: '#8b5cf6', label: 'Login', icon: FiLogIn },
      logout: { color: '#f59e0b', label: 'Logout', icon: FiLogOut },
      view: { color: '#06b6d4', label: 'Visualización', icon: FiEye },
      export: { color: '#ec4899', label: 'Exportación', icon: FiDownload },
    };
    const act = actions[action] || actions.view;
    const Icon = act.icon;
    return (
      <span className={`log-action-badge ${action}`} style={{ background: `${act.color}20`, color: act.color }}>
        <Icon size={12} /> {act.label}
      </span>
    );
  };

  const getUsers = useMemo(() => {
    const users = new Map();
    logs.forEach(log => {
      if (log.user_id && log.user_name && !users.has(String(log.user_id))) {
        users.set(String(log.user_id), log.user_name);
      }
    });
    return Array.from(users, ([id, name]) => ({ id, name }));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    let filtered = logs;
    const term = searchTerm.trim().toLowerCase();
    
    if (filterAction !== 'all') {
      filtered = filtered.filter(log => log.action === filterAction);
    }
    
    if (filterUser !== 'all') {
      filtered = filtered.filter(log => String(log.user_id) === filterUser);
    }
    
    if (term) {
      filtered = filtered.filter(log =>
        log.user_name?.toLowerCase().includes(term) ||
        log.user_email?.toLowerCase().includes(term) ||
        log.action?.toLowerCase().includes(term) ||
        log.details?.toLowerCase().includes(term)
      );
    }
    
    return filtered;
  }, [logs, filterAction, filterUser, searchTerm]);

  const actionOptions = [
    { value: 'all', label: `Todas (${logs.length})` },
    ...[
      ['create', 'Creación'],
      ['update', 'Actualización'],
      ['delete', 'Eliminación'],
      ['login', 'Login'],
      ['logout', 'Logout'],
      ['view', 'Visualización'],
      ['export', 'Exportación'],
    ].map(([value, label]) => ({
      value,
      label: `${label} (${logs.filter(log => log.action === value).length})`,
    })),
  ];
  const userOptions = [
    { value: 'all', label: `Todos (${logs.length})` },
    ...getUsers.map(user => ({
      value: user.id,
      label: user.name,
    })),
  ];
  const hasActiveFilters = Boolean(searchTerm.trim()) || filterAction !== 'all' || filterUser !== 'all';
  const clearFilters = () => {
    setSearchTerm('');
    setFilterAction('all');
    setFilterUser('all');
  };

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const columns = [
    {
      accessor: 'user_name',
      label: 'Usuario',
      render: (log) => (
        <div className="log-user-info">
          <div className="log-user-avatar">{getInitials(log.user_name)}</div>
          <div>
            <div className="log-user-name">{log.user_name || 'Usuario'}</div>
            {log.user_email && <div className="log-user-email"><FiMail size={11} /> {log.user_email}</div>}
          </div>
        </div>
      ),
    },
    { accessor: 'action', label: 'Acción', render: (log) => getActionBadge(log.action) },
    {
      accessor: 'details',
      label: 'Detalles',
      render: (log) => <div className="log-details" title={log.details}>{log.details || '—'}</div>,
    },
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: (log) => (
        <span className="log-date">
          {log.created_at ? new Date(log.created_at).toLocaleString('es-EC') : '—'}
        </span>
      ),
    },
  ];

  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar activity-logs-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control activity-logs-search-control">
        <span className="filter-toolbar-control-label">Buscar actividad</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Usuario, acción o detalle..."
          size="sm"
          icon={<FiSearch size={15} />}
          clearable
          className="compact-page-search"
          aria-label="Buscar actividad por usuario, acción o detalle"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="filter-toolbar-control reports-products-style-filter-control activity-logs-filter-control">
        <span className="filter-toolbar-control-label">Acción</span>
        <CustomCombobox
          forceDropup={false}
          options={actionOptions}
          value={filterAction}
          onChange={setFilterAction}
          placeholder="Todas las acciones"
          ariaLabel="Filtrar actividad por acción"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control activity-logs-filter-control">
        <span className="filter-toolbar-control-label">Usuario</span>
        <CustomCombobox
          forceDropup={false}
          options={userOptions}
          value={filterUser}
          onChange={setFilterUser}
          placeholder="Todos los usuarios"
          ariaLabel="Filtrar actividad por usuario"
          filterable
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="activity-logs-toolbar-actions">
        {hasActiveFilters && (
          <IconTextButton variant="" size="sm" onClick={clearFilters}>
            Limpiar
          </IconTextButton>
        )}
        <span className="activity-logs-toolbar-count">
          {filteredLogs.length} {filteredLogs.length === 1 ? 'registro' : 'registros'}
        </span>
      </div>
    </div>
  );

  return (
    <PageTemplate
      title="Logs de actividad"
      subtitle="Trazabilidad de acciones de usuarios"
      theme="admin"
      loading={loading}
      error={error}
      onRetry={() => fetchLogs()}
      headerAction={
        <button onClick={handleRefresh} className="dashboard-refresh-btn-header" disabled={refreshing}>
          <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
          <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      }
    >
      <Table
        data={filteredLogs}
        columns={columns}
        keyField="id"
        className="compact-page-table activity-logs-data-table"
        title="Registro de Actividades"
        subtitle={`${filteredLogs.length} ${filteredLogs.length === 1 ? 'registro' : 'registros'}`}
        toolbar={toolbar}
        searchable={false}
        pagination
        itemsPerPage={20}
        itemsPerPageOptions={[10, 20, 50, 100]}
        loading={loading}
        emptyMessage={
          hasActiveFilters
            ? 'No hay registros que coincidan con los filtros aplicados'
            : 'No hay logs de actividad registrados'
        }
        striped
        hoverable
        bordered={false}
        compact
      />
    </PageTemplate>
  );
}