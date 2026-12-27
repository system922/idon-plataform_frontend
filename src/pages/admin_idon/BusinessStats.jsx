// ========== src/admin/pages/businesses/BusinessStats.jsx ==========
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FiTrendingUp,
  FiUsers,
  FiDollarSign,
  FiPackage,
  FiShoppingCart,
  FiTruck,
  FiUserCheck,
  FiSearch,
  FiRefreshCw,
  FiUser,
  FiBriefcase,
  FiCalendar,
  FiPhone,
  FiMail,
  FiCreditCard,
  FiShoppingBag,
  FiBarChart2,
  FiFileText,
  FiSettings,
  FiCheckCircle,
  FiClock,
  FiActivity,
  FiGrid,
  FiList,
  FiPlus,
  FiChevronDown,
  FiChevronRight,
  FiAlertCircle,
} from 'react-icons/fi';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import PageTemplate from '../../components/PageTemplate';
import CustomCombobox from '../../components/General/CustomCombobox';
import Input from '../../components/General/Input';
import { IconTextButton } from '../../components/General/Button';
import { adminApi } from '../../config/api';
import { getRoleLabel } from '../../utils/roleLabels';
import '../../styles/admin/BusinessStats.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── Constantes ────────────────────────────────────────────────
const COLORS = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#14b8a6', '#6366f1', '#ef4444'];

const STATUS_LABELS = {
  active: 'Activo',
  inactive: 'Inactivo',
  suspended: 'Suspendido',
  pending: 'Pendiente',
  provisioned: 'Provisionado',
};

const STATUS_COLORS = {
  active: '#10b981',
  inactive: '#ef4444',
  suspended: '#f59e0b',
  pending: '#3b82f6',
  provisioned: '#8b5cf6',
};

const SUBSCRIPTION_LABELS = {
  active: 'Activa',
  no_subscription: 'Sin suscripción',
  suspended: 'Suspendida',
  pending: 'Pendiente',
  inactive: 'Inactiva',
};

const SUBSCRIPTION_COLORS = {
  active: '#10b981',
  no_subscription: '#6b7280',
  suspended: '#ef4444',
  pending: '#f59e0b',
  inactive: '#6b7280',
};

const MODULE_ICONS = {
  core: FiSettings,
  pos: FiShoppingCart,
  inventory: FiPackage,
  reports: FiBarChart2,
  accounting: FiDollarSign,
  suppliers: FiTruck,
  purchases: FiShoppingBag,
  employees: FiUsers,
  crm: FiUserCheck,
  einvoicing: FiFileText,
};

const formatAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
};

// ─── Componente ──────────────────────────────────────────────────
export default function BusinessStats() {
  // ─── Estados ──────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [businessTypeFilter, setBusinessTypeFilter] = useState('all');
  const [migrationStatusFilter, setMigrationStatusFilter] = useState('all');
  const [subscriptionStatusFilter, setSubscriptionStatusFilter] = useState('all');
  const [expandedSections, setExpandedSections] = useState({
    owner: true,
    users: true,
    sales: true,
    modules: true,
    subscription: true,
    customers: true,
  });

  // ─── Logs de datos ─────────────────────────────────────────────
  const logData = (label, data) => {
    console.log(`📊 [BusinessStats] ${label}:`);
    console.log(JSON.stringify(data, null, 2));
  };

  // ─── Fetch Data ──────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    console.log('🔄 [BusinessStats] Iniciando fetch de datos...');
    
    try {
      setLoading(true);
      setError(null);

      const res = await adminApi.get('/admin/businesses/stats');
      
      console.log('📥 [BusinessStats] Respuesta:', res);
      console.log('📥 [BusinessStats] res.success:', res.success);

      // ✅ CORREGIDO: Verificar res.success (no res.data?.success)
      if (res.success !== true) {
        console.warn('⚠️ [BusinessStats] La respuesta no fue exitosa');
        console.warn('⚠️ [BusinessStats] res:', res);
        setError(res.message || 'Error al cargar estadísticas');
        setLoading(false);
        return;
      }

      // ✅ CORREGIDO: Los datos están en res.data
      const businessList = res.data?.businesses || [];

      console.log(`📊 [BusinessStats] Empresas encontrados: ${businessList.length}`);

      const migrationStatusEntries = await Promise.all(businessList.map(async (business) => {
        try {
          const response = await adminApi.get(
            `/admin/businesses/${business.id}/migration-status`
          );
          const payload = response?.data ?? response;
          return [business.id, payload?.data ?? payload];
        } catch (statusError) {
          console.warn(
            `[BUSINESS-STATS] No se pudo consultar la migración de ${business.name}:`,
            statusError
          );
          return [business.id, {
            status: 'unavailable',
            error: statusError.response?.data?.message || statusError.message,
          }];
        }
      }));
      const migrationStatusByBusiness = new Map(migrationStatusEntries);
      const businessesWithMigrationStatus = businessList.map(business => ({
        ...business,
        migrationStatus: migrationStatusByBusiness.get(business.id) || { status: 'unavailable' },
      }));

      setBusinesses(businessesWithMigrationStatus);

      if (businessesWithMigrationStatus.length > 0) {
        setSelectedBusiness((prev) => {
          if (prev && businessesWithMigrationStatus.some((b) => b.id === prev.id)) {
            return prev;
          }
          return businessesWithMigrationStatus[0];
        });
      } else {
        setSelectedBusiness(null);
      }

    } catch (err) {
      console.error('❌ [BusinessStats] Error en fetchData:', err);
      console.error('❌ [BusinessStats] err.response:', err.response);
      console.error('❌ [BusinessStats] err.response?.data:', err.response?.data);
      setError(err.message || 'Error al cargar estadísticas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ─── Handlers ──────────────────────────────────────────────────
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  }, [fetchData]);

  const handleBusinessChange = useCallback(
    (businessId) => {
      const biz = businesses.find((business) => String(business.id) === String(businessId));
      if (biz) {
        console.log(`🎯 [BusinessStats] Empresa seleccionada: ${biz.name}`);
        setSelectedBusiness(biz);
        setExpandedSections({
          owner: true,
          users: true,
          sales: true,
          modules: true,
          subscription: true,
          customers: true,
        });
      }
    },
    [businesses]
  );

  const toggleSection = useCallback((section) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  }, []);

  const clearFilters = useCallback(() => {
    setSearchTerm('');
    setBusinessTypeFilter('all');
    setMigrationStatusFilter('all');
    setSubscriptionStatusFilter('all');
  }, []);

  // ─── Memorizados ──────────────────────────────────────────────
  const businessTypeOptions = useMemo(() => {
    const types = new Map();
    businesses.forEach((business) => {
      const label = String(business.business_type || '').trim();
      const value = label.toLowerCase();
      if (value && !types.has(value)) types.set(value, label);
    });

    return [
      { value: 'all', label: 'Todos los tipos' },
      ...Array.from(types, ([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ];
  }, [businesses]);

  const migrationStatusOptions = [
    { value: 'all', label: 'Todos los estados' },
    { value: 'pending', label: 'Pendiente' },
    { value: 'running', label: 'En progreso' },
    { value: 'completed', label: 'Migrado' },
    { value: 'failed', label: 'Error / rollback' },
    { value: 'unavailable', label: 'No disponible' },
  ];

  const subscriptionStatusOptions = useMemo(() => {
    const statuses = new Set(
      businesses.map(business => business.subscription_status || 'no_subscription')
    );
    return [
      { value: 'all', label: 'Todas las suscripciones' },
      ...Array.from(statuses, value => ({
        value,
        label: SUBSCRIPTION_LABELS[value] || value,
      })).sort((a, b) => a.label.localeCompare(b.label, 'es')),
    ];
  }, [businesses]);

  const filteredBusinesses = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return businesses.filter((business) => {
      const businessType = String(business.business_type || '').trim().toLowerCase();
      const migrationStatus = business.migrationStatus?.status || 'unavailable';
      const subscriptionStatus = business.subscription_status || 'no_subscription';
      const matchesSearch = !term || [
        business.name,
        business.client_name,
        business.client_email,
        business.schema_name,
        business.business_type,
      ].some(value => String(value || '').toLowerCase().includes(term));

      if (!matchesSearch) return false;
      if (businessTypeFilter !== 'all' && businessType !== businessTypeFilter) return false;
      if (migrationStatusFilter === 'failed'
        ? !['failed', 'rolled_back'].includes(migrationStatus)
        : migrationStatusFilter !== 'all' && migrationStatus !== migrationStatusFilter) {
        return false;
      }
      if (subscriptionStatusFilter !== 'all'
        && subscriptionStatus !== subscriptionStatusFilter) return false;
      return true;
    });
  }, [
    businesses,
    searchTerm,
    businessTypeFilter,
    migrationStatusFilter,
    subscriptionStatusFilter,
  ]);

  const hasActiveFilters = Boolean(searchTerm.trim())
    || businessTypeFilter !== 'all'
    || migrationStatusFilter !== 'all'
    || subscriptionStatusFilter !== 'all';
  const migrationStatusErrorCount = businesses.filter(
    business => business.migrationStatus?.error
  ).length;
  const businessOptions = filteredBusinesses.map(business => ({
    value: String(business.id),
    label: `${business.name} - ${business.client_name}`,
  }));

  useEffect(() => {
    if (searchTerm.trim()) {
      setSelectedBusiness(filteredBusinesses[0] || null);
      return;
    }

    setSelectedBusiness((current) =>
      filteredBusinesses.find((business) => business.id === current?.id) ||
      filteredBusinesses[0] ||
      null
    );
  }, [filteredBusinesses, searchTerm]);

  const statsCards = useMemo(() => {
    if (!selectedBusiness) return [];

    return [
      {
        id: 'revenue',
        label: 'Ingresos Totales',
        value: `$${formatAmount(selectedBusiness.total_revenue)}`,
        icon: FiDollarSign,
        color: '#10b981',
        subtitle: `${selectedBusiness.total_sales || 0} ventas`,
      },
      {
        id: 'users',
        label: 'Usuarios',
        value: selectedBusiness.total_users || 0,
        icon: FiUsers,
        color: '#3b82f6',
        subtitle: `${selectedBusiness.active_users || 0} activos`,
      },
      {
        id: 'modules',
        label: 'Módulos Activos',
        value: selectedBusiness.active_modules || 0,
        icon: FiPackage,
        color: '#8b5cf6',
        subtitle: 'del sistema',
      },
      {
        id: 'growth',
        label: 'Crecimiento',
        value: `${selectedBusiness.growth || 0}%`,
        icon: FiTrendingUp,
        color: '#f59e0b',
        subtitle: 'vs mes anterior',
      },
      {
        id: 'customers',
        label: 'Clientes',
        value: selectedBusiness.customers?.total || 0,
        icon: FiUsers,
        color: '#ec4899',
        subtitle: `${selectedBusiness.customers?.active || 0} activos`,
      },
      {
        id: 'sales',
        label: 'Ventas',
        value: selectedBusiness.total_sales || 0,
        icon: FiShoppingBag,
        color: '#06b6d4',
        subtitle: 'ventas registradas',
      },
    ];
  }, [selectedBusiness]);

  const chartData = useMemo(() => {
    if (!selectedBusiness?.monthly_data?.length) return [];
    return selectedBusiness.monthly_data;
  }, [selectedBusiness]);

  const modules = useMemo(() => {
    return selectedBusiness?.modules || [];
  }, [selectedBusiness]);

  const topProducts = useMemo(() => {
    return selectedBusiness?.top_products || [];
  }, [selectedBusiness]);

  // ─── Render ────────────────────────────────────────────────────
  if (loading) {
    return (
      <PageTemplate
        title="Estadísticas por empresa"
        subtitle="Análisis detallado de rendimiento por empresa"
        theme="admin"
        loading={true}
      >
        <div className="admin-loading">Cargando estadísticas...</div>
      </PageTemplate>
    );
  }

  if (error) {
    return (
      <PageTemplate
        title="Estadísticas por empresa"
        subtitle="Análisis detallado de rendimiento por empresa"
        error={error}
      >
        <div className="admin-error-content">
          <p>Error al cargar los datos: {error}</p>
          <button className="admin-retry-btn" onClick={fetchData}>
            <FiRefreshCw size={16} /> Reintentar
          </button>
        </div>
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Estadísticas por empresa"
      subtitle="Análisis detallado de rendimiento por empresa"
      theme="admin"
      headerAction={
        <button
          className="dashboard-refresh-btn-header"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
          <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      }
    >
      <div className="business-stats-container">
        <div className="business-stats-controls compact-page-toolbar reports-products-style-toolbar admin-business-stats-toolbar">
          <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control">
            <span className="filter-toolbar-control-label">Buscar empresas</span>
            <Input
              type="text"
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Nombre, cliente, correo o esquema..."
              size="sm"
              icon={<FiSearch size={15} />}
              clearable
              className="compact-page-search"
              aria-label="Buscar por empresa, cliente, correo, tipo o esquema"
            />
          </div>
          <span className="filter-toolbar-intro">Filtrar por:</span>
          <div className="filter-toolbar-control reports-products-style-filter-control">
            <span className="filter-toolbar-control-label">Tipo</span>
            <CustomCombobox
              forceDropup={false}
              options={businessTypeOptions}
              value={businessTypeFilter}
              onChange={setBusinessTypeFilter}
              placeholder="Todos los tipos"
              ariaLabel="Tipo de empresa"
              filterable={false}
              size="sm"
              className="compact-page-filter"
            />
          </div>
          <div className="filter-toolbar-control reports-products-style-filter-control">
            <span className="filter-toolbar-control-label">Migración</span>
            <CustomCombobox
              forceDropup={false}
              options={migrationStatusOptions}
              value={migrationStatusFilter}
              onChange={setMigrationStatusFilter}
              placeholder="Todos los estados"
              ariaLabel="Estado de migración"
              filterable={false}
              size="sm"
              className="compact-page-filter"
            />
          </div>
          <div className="filter-toolbar-control reports-products-style-filter-control">
            <span className="filter-toolbar-control-label">Suscripción</span>
            <CustomCombobox
              forceDropup={false}
              options={subscriptionStatusOptions}
              value={subscriptionStatusFilter}
              onChange={setSubscriptionStatusFilter}
              placeholder="Todas las suscripciones"
              ariaLabel="Estado de suscripción"
              filterable={false}
              size="sm"
              className="compact-page-filter"
            />
          </div>
          <div className="filter-toolbar-control reports-products-style-filter-control business-stats-business-select">
            <span className="filter-toolbar-control-label">Empresa seleccionada</span>
            <CustomCombobox
              forceDropup={false}
              options={businessOptions}
              value={selectedBusiness ? String(selectedBusiness.id) : ''}
              onChange={handleBusinessChange}
              placeholder={filteredBusinesses.length ? 'Seleccionar empresa' : 'Sin coincidencias'}
              ariaLabel="Empresa para consultar estadísticas"
              filterable
              size="sm"
              className="compact-page-filter"
              disabled={!filteredBusinesses.length}
            />
          </div>
          <div className="business-stats-toolbar-meta">
            {hasActiveFilters && (
              <IconTextButton variant="" size="sm" onClick={clearFilters}>
                Limpiar
              </IconTextButton>
            )}
            <span>{filteredBusinesses.length} {filteredBusinesses.length === 1 ? 'empresa' : 'empresas'}</span>
          </div>
        </div>
        {migrationStatusErrorCount > 0 && (
          <div className="business-stats-migration-warning" role="status">
            <FiAlertCircle size={14} />
            No se pudo consultar el estado de migración de {migrationStatusErrorCount}
            {migrationStatusErrorCount === 1 ? ' empresa.' : ' empresas.'}
            Se muestran como no disponibles.
          </div>
        )}

        {/* ─── Detalle del Negocio Seleccionado ───────────────── */}
        {selectedBusiness ? (
          <div className="business-detail-container">
            {/* ─── Header del Negocio ────────────────────────── */}
            <div className="business-detail-header">
              <div className="business-detail-title">
                <h2>{selectedBusiness.name}</h2>
                <div className="business-detail-badges">
                  <span
                    className={`status-badge ${selectedBusiness.status}`}
                    style={{
                      backgroundColor: `${STATUS_COLORS[selectedBusiness.status] || '#888'}20`,
                      color: STATUS_COLORS[selectedBusiness.status] || '#888',
                    }}
                  >
                    {STATUS_LABELS[selectedBusiness.status] || selectedBusiness.status}
                  </span>
                  <span
                    className="status-badge verified"
                    style={{
                      backgroundColor: selectedBusiness.is_verified ? '#10b98120' : '#f59e0b20',
                      color: selectedBusiness.is_verified ? '#10b981' : '#f59e0b',
                    }}
                  >
                    {selectedBusiness.is_verified ? '✓ Verificado' : '⏳ Pendiente'}
                  </span>
                  <span
                    className="status-badge subscription"
                    style={{
                      backgroundColor: `${SUBSCRIPTION_COLORS[selectedBusiness.subscription_status] || '#888'}20`,
                      color: SUBSCRIPTION_COLORS[selectedBusiness.subscription_status] || '#888',
                    }}
                  >
                    {SUBSCRIPTION_LABELS[selectedBusiness.subscription_status] || selectedBusiness.subscription_status}
                  </span>
                </div>
              </div>

            </div>

            {/* ─── Información General del Negocio ───────────── */}
            <div className="business-detail-info">
              <div className="info-item">
                <FiBriefcase size={14} />
                <span><strong>Schema:</strong> {selectedBusiness.schema_name}</span>
              </div>
              <div className="info-item">
                <FiGrid size={14} />
                <span><strong>Tipo:</strong> {selectedBusiness.business_type}</span>
              </div>
              <div className="info-item">
                <FiCalendar size={14} />
                <span><strong>Creado:</strong> {selectedBusiness.created_at ? new Date(selectedBusiness.created_at).toLocaleDateString('es-EC') : 'N/A'}</span>
              </div>
            </div>

            {/* ─── Stats Cards ────────────────────────────────── */}
            <div className="admin-stats-grid">
              {statsCards.map((stat) => (
                <div key={stat.id} className="admin-stat-card">
                  <div
                    className="admin-stat-icon"
                    style={{
                      backgroundColor: `${stat.color}20`,
                      color: stat.color,
                    }}
                  >
                    <stat.icon size={22} />
                  </div>
                  <div className="admin-stat-content">
                    <div className="admin-stat-value">{stat.value}</div>
                    <div className="admin-stat-label">{stat.label}</div>
                    {stat.subtitle && (
                      <div className="admin-stat-subtitle">{stat.subtitle}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* ─── Sección: Dueño del Negocio ─────────────────── */}
            <div className="business-section">
              <div
                className="business-section-header"
                onClick={() => toggleSection('owner')}
              >
                <div className="section-header-left">
                  <FiUser size={18} />
                  <h3>Dueño de la empresa</h3>
                </div>
                <button className="section-toggle">
                  {expandedSections.owner ? <FiChevronDown size={18} /> : <FiChevronRight size={18} />}
                </button>
              </div>
              {expandedSections.owner && (
                <div className="business-section-content owner-info">
                  <div className="owner-avatar">
                    {selectedBusiness.client_name?.charAt(0).toUpperCase() || '?'}
                  </div>
                  <div className="owner-details">
                    <div className="owner-name">
                      <strong>{selectedBusiness.client_name || 'Sin nombre'}</strong>
                    </div>
                    <div className="owner-contact">
                      <div className="contact-item">
                        <FiMail size={14} />
                        <span>{selectedBusiness.client_email || 'Sin email'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ─── Sección: Usuarios ───────────────────────────── */}
            <div className="business-section">
              <div
                className="business-section-header"
                onClick={() => toggleSection('users')}
              >
                <div className="section-header-left">
                  <FiUsers size={18} />
                  <h3>Usuarios de la empresa</h3>
                  <span className="section-badge">
                    {selectedBusiness.total_users || 0} total
                  </span>
                </div>
                <button className="section-toggle">
                  {expandedSections.users ? <FiChevronDown size={18} /> : <FiChevronRight size={18} />}
                </button>
              </div>
              {expandedSections.users && (
                <div className="business-section-content users-grid">
                  <div className="user-stat-card">
                    <div className="user-stat-number">{selectedBusiness.total_users || 0}</div>
                    <div className="user-stat-label">Total Usuarios</div>
                  </div>
                  <div className="user-stat-card success">
                    <div className="user-stat-number">{selectedBusiness.active_users || 0}</div>
                    <div className="user-stat-label">Usuarios Activos</div>
                  </div>
                  <div className="user-stat-card warning">
                    <div className="user-stat-number">
                      {(selectedBusiness.total_users || 0) - (selectedBusiness.active_users || 0)}
                    </div>
                    <div className="user-stat-label">Inactivos</div>
                  </div>
                  <div className="user-stat-card info">
                    <div className="user-stat-number">
                      {selectedBusiness.total_users > 0
                        ? Math.round(((selectedBusiness.active_users || 0) / (selectedBusiness.total_users || 1)) * 100)
                        : 0}%
                    </div>
                    <div className="user-stat-label">Tasa de Actividad</div>
                  </div>
                  <div className="business-users-list">
                    <div className="business-users-list-heading">
                      <span>Usuario</span>
                      <span>Rol</span>
                      <span>Estado</span>
                    </div>
                    {selectedBusiness.users?.length ? (
                      selectedBusiness.users.map(user => (
                        <div key={user.id} className="business-user-row">
                          <div className="business-user-identity">
                            <strong>
                              {[user.first_name, user.last_name].filter(Boolean).join(' ') || user.email}
                            </strong>
                            <span>{user.email}</span>
                          </div>
                          <span className="business-user-role">
                            {getRoleLabel(user.role_name || user.role_code, 'Sin rol')}
                          </span>
                          <span className={`business-user-status ${user.is_active ? 'active' : 'inactive'}`}>
                            {user.is_active ? 'Activo' : 'Inactivo'}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="business-users-empty">No hay usuarios registrados en esta empresa.</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ─── Sección: Ventas ────────────────────────────── */}
            <div className="business-section">
              <div
                className="business-section-header"
                onClick={() => toggleSection('sales')}
              >
                <div className="section-header-left">
                  <FiShoppingBag size={18} />
                  <h3>Ventas</h3>
                  <span className="section-badge">
                    ${formatAmount(selectedBusiness.total_revenue)}
                  </span>
                </div>
                <button className="section-toggle">
                  {expandedSections.sales ? <FiChevronDown size={18} /> : <FiChevronRight size={18} />}
                </button>
              </div>
              {expandedSections.sales && (
                <div className="business-section-content sales-content">
                  <div className="sales-summary">
                    <div className="sales-item">
                      <span className="sales-label">Total Ventas</span>
                      <span className="sales-value">{selectedBusiness.total_sales || 0}</span>
                    </div>
                    <div className="sales-item">
                      <span className="sales-label">Ingresos Totales</span>
                      <span className="sales-value">${formatAmount(selectedBusiness.total_revenue)}</span>
                    </div>
                    <div className="sales-item">
                      <span className="sales-label">Ingresos últimos 30 días</span>
                      <span className="sales-value">${formatAmount(selectedBusiness.monthly_revenue)}</span>
                    </div>
                    <div className="sales-item">
                      <span className="sales-label">Crecimiento</span>
                      <span className={`sales-value ${selectedBusiness.growth > 0 ? 'positive' : 'negative'}`}>
                        {selectedBusiness.growth > 0 ? '+' : ''}{selectedBusiness.growth || 0}%
                      </span>
                    </div>
                  </div>

                  {/* Gráficos */}
                  <div className="admin-charts-row">
                    <div className="admin-chart-card">
                      <div className="admin-chart-header">
                        <FiBarChart2 size={16} />
                        <span>Ingresos Mensuales</span>
                      </div>
                      {chartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={250}>
                          <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" />
                            <XAxis dataKey="month" tick={{ fill: '#888', fontSize: 10 }} />
                            <YAxis tick={{ fill: '#888', fontSize: 10 }} />
                            <Tooltip
                              contentStyle={{
                                background: '#1f1f23',
                                border: '1px solid #333',
                                borderRadius: 'var(--radius-standard)',
                              }}
                              formatter={(value) => `$${formatAmount(value)}`}
                            />
                            <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="admin-chart-empty">No hay datos de ingresos</div>
                      )}
                    </div>

                    <div className="admin-chart-card">
                      <div className="admin-chart-header">
                        <FiActivity size={16} />
                        <span>Actividad de Ventas</span>
                      </div>
                      {chartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={250}>
                          <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" />
                            <XAxis dataKey="month" tick={{ fill: '#888', fontSize: 10 }} />
                            <YAxis tick={{ fill: '#888', fontSize: 10 }} />
                            <Tooltip
                              contentStyle={{
                                background: '#1f1f23',
                                border: '1px solid #333',
                                borderRadius: 'var(--radius-standard)',
                              }}
                            />
                            <Line
                              type="monotone"
                              dataKey="sales"
                              stroke="#8b5cf6"
                              strokeWidth={2}
                              dot={{ fill: '#8b5cf6' }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="admin-chart-empty">No hay datos de actividad</div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ─── Sección: Módulos ───────────────────────────── */}
            <div className="business-section">
              <div
                className="business-section-header"
                onClick={() => toggleSection('modules')}
              >
                <div className="section-header-left">
                  <FiPackage size={18} />
                  <h3>Módulos Activos</h3>
                  <span className="section-badge">
                    {selectedBusiness.active_modules || 0} módulos
                  </span>
                </div>
                <button className="section-toggle">
                  {expandedSections.modules ? <FiChevronDown size={18} /> : <FiChevronRight size={18} />}
                </button>
              </div>
              {expandedSections.modules && (
                <div className="business-section-content modules-content">
                  {modules.length > 0 ? (
                    <div className="business-modules-grid">
                      {modules.map((mod, index) => (
                        <div key={mod.id || index} className="business-module-card">
                          <div
                            className="business-module-icon"
                            style={{
                              backgroundColor: `${COLORS[index % COLORS.length]}20`,
                            }}
                          >
                            {React.createElement(MODULE_ICONS[mod.code] || FiPackage, {
                              size: 20,
                              color: COLORS[index % COLORS.length],
                            })}
                          </div>
                          <div className="business-module-info">
                            <span className="business-module-name">{mod.name}</span>
                            <span className="business-module-code">{mod.code}</span>
                            <span className="business-module-status">
                              <FiCheckCircle size={12} /> Activo
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="business-empty-modules">
                      <FiPackage size={32} />
                      <p>No hay módulos activos para esta empresa</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ─── Sección: Suscripción ────────────────────────── */}
            <div className="business-section">
              <div
                className="business-section-header"
                onClick={() => toggleSection('subscription')}
              >
                <div className="section-header-left">
                  <FiFileText size={18} />
                  <h3>Suscripción</h3>
                </div>
                <button className="section-toggle">
                  {expandedSections.subscription ? <FiChevronDown size={18} /> : <FiChevronRight size={18} />}
                </button>
              </div>
              {expandedSections.subscription && (
                <div className="business-section-content subscription-content">
                  <div className="subscription-info">
                    <div className="sub-item">
                      <span className="sub-label">Estado</span>
                      <span
                        className="sub-value status"
                        style={{
                          color: SUBSCRIPTION_COLORS[selectedBusiness.subscription_status] || '#888',
                        }}
                      >
                        {SUBSCRIPTION_LABELS[selectedBusiness.subscription_status] || selectedBusiness.subscription_status}
                      </span>
                    </div>
                    <div className="sub-item">
                      <span className="sub-label">Activación</span>
                      <span className="sub-value">
                        {selectedBusiness.subscription_activated_at
                          ? new Date(selectedBusiness.subscription_activated_at).toLocaleDateString('es-EC')
                          : 'N/A'}
                      </span>
                    </div>
                    <div className="sub-item">
                      <span className="sub-label">Próxima Facturación</span>
                      <span className="sub-value">
                        {selectedBusiness.next_billing_at
                          ? new Date(selectedBusiness.next_billing_at).toLocaleDateString('es-EC')
                          : 'N/A'}
                      </span>
                    </div>
                    {selectedBusiness.suspended_at && (
                      <div className="sub-item">
                        <span className="sub-label">Suspendido</span>
                        <span className="sub-value" style={{ color: '#ef4444' }}>
                          {new Date(selectedBusiness.suspended_at).toLocaleDateString('es-EC')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* ─── Sección: Clientes ───────────────────────────── */}
            <div className="business-section">
              <div
                className="business-section-header"
                onClick={() => toggleSection('customers')}
              >
                <div className="section-header-left">
                  <FiUsers size={18} />
                  <h3>Clientes</h3>
                  <span className="section-badge">
                    {selectedBusiness.customers?.total || 0} total
                  </span>
                </div>
                <button className="section-toggle">
                  {expandedSections.customers ? <FiChevronDown size={18} /> : <FiChevronRight size={18} />}
                </button>
              </div>
              {expandedSections.customers && (
                <div className="business-section-content customers-content">
                  <div className="customers-summary">
                    <div className="customer-stat">
                      <span className="customer-number">{selectedBusiness.customers?.total || 0}</span>
                      <span className="customer-label">Total Clientes</span>
                    </div>
                    <div className="customer-stat success">
                      <span className="customer-number">{selectedBusiness.customers?.active || 0}</span>
                      <span className="customer-label">Clientes Activos</span>
                    </div>
                    <div className="customer-stat">
                      <span className="customer-number">
                        {selectedBusiness.customers?.total > 0
                          ? Math.round(((selectedBusiness.customers?.active || 0) / (selectedBusiness.customers?.total || 1)) * 100)
                          : 0}%
                      </span>
                      <span className="customer-label">Tasa de Actividad</span>
                    </div>
                  </div>
                  {topProducts.length > 0 && (
                    <div className="top-products">
                      <h4>Productos Más Vendidos</h4>
                      <div className="products-list">
                        {topProducts.map((product, index) => (
                          <div key={index} className="product-item">
                            <span className="product-rank">#{index + 1}</span>
                            <span className="product-name">{product.name}</span>
                            <span className="product-sales">
                              <FiShoppingBag size={12} /> {product.sales_count || 0} ventas
                            </span>
                            <span className="product-revenue">
                              ${formatAmount(product.total_revenue)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="business-empty-state">
            <FiPackage size={48} color="#666" />
            <p>
              {hasActiveFilters
                ? 'No hay empresas que coincidan con los filtros'
                : 'No hay empresas disponibles'}
            </p>
          </div>
        )}
      </div>
    </PageTemplate>
  );
}