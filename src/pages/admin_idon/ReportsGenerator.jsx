// src/admin/pages/global/ReportsGenerator.jsx
import React, { useState, useEffect, useMemo } from 'react';
import {
  FiFileText, FiFile, FiDownload, FiTrash2, FiRefreshCw,
  FiUsers, FiDollarSign, FiPackage, FiTrendingUp, FiPieChart, FiClock,
  FiCheckCircle, FiAlertCircle, FiSearch,
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import { IconTextButton } from '../../components/General/Button';
import { adminApi, api } from '../../config/api';
import '../../styles/General/Components/FilterToolbarLabels.css';
import '../../styles/General/Pages/ReportsGenerator.css';

export default function ReportsGenerator() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [reports, setReports] = useState([]);
  const [generatedReport, setGeneratedReport] = useState(null);
  const [selectedType, setSelectedType] = useState('revenue');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [reportConfig, setReportConfig] = useState({
    date_from: '',
    date_to: '',
    format: 'pdf',
    include_charts: true,
  });

  const reportTypes = [
    { id: 'revenue', name: 'Ingresos', icon: FiDollarSign, color: '#10b981' },
    { id: 'users', name: 'Usuarios', icon: FiUsers, color: '#3b82f6' },
    { id: 'modules', name: 'Módulos', icon: FiPackage, color: '#8b5cf6' },
    { id: 'businesses', name: 'Empresas', icon: FiTrendingUp, color: '#f59e0b' },
    { id: 'payments', name: 'Pagos', icon: FiFileText, color: '#ec4899' },
    { id: 'general', name: 'General', icon: FiPieChart, color: '#06b6d4' },
  ];

  const fetchReports = async (showLoading = true) => {
    try {
      setError(null);
      if (showLoading) setLoading(true);
      const res = await adminApi.get('/admin/reports');
      if (!Array.isArray(res.data)) throw new Error('La respuesta del historial de reportes no es válida.');
      setReports(res.data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Error al cargar reportes');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchReports(false);
    } finally {
      setRefreshing(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    setGeneratedReport(null);
    try {
      const res = await adminApi.post('/admin/reports/generate', {
        type: selectedType,
        ...reportConfig,
      });
      if (!res?.ok || !res.data) throw new Error(res?.message || 'El servidor no devolvió el reporte generado.');
      setGeneratedReport(res.data);
      await fetchReports(false);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Error al generar reporte');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (id) => {
    try {
      const res = await api.get(`/admin/reports/${id}/download`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      const disposition = res.headers['content-disposition'] || '';
      const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `report_${id}`;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Error al descargar reporte');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('¿Eliminar este reporte?')) {
      try {
        await adminApi.delete(`/admin/reports/${id}`);
        if (generatedReport?.id === id) setGeneratedReport(null);
        await fetchReports(false);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Error al eliminar reporte');
      }
    }
  };

  const getFormatBadge = (format) => {
    const formats = {
      pdf: { color: '#ef4444', label: 'PDF' },
      excel: { color: '#10b981', label: 'Excel' },
      csv: { color: '#3b82f6', label: 'CSV' },
    };
    const f = formats[format] || formats.pdf;
    return (
      <span className={`report-format-badge ${format}`} style={{ background: `${f.color}20`, color: f.color }}>
        {f.label}
      </span>
    );
  };

  const getStatusBadge = (status) => {
    const badges = {
      completed: { color: '#10b981', label: 'Completado', icon: FiCheckCircle },
      processing: { color: '#f59e0b', label: 'Procesando', icon: FiClock },
      failed: { color: '#ef4444', label: 'Fallido', icon: FiAlertCircle },
    };
    const badge = badges[status] || badges.completed;
    const Icon = badge.icon;
    return (
      <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: badge.color }}>
        <Icon size={12} className={status === 'processing' ? 'spinning' : ''} /> {badge.label}
      </span>
    );
  };

  const filteredReports = useMemo(() => {
    let result = reports;
    const term = searchTerm.trim().toLowerCase();

    if (filterType !== 'all') {
      result = result.filter(report => report.type === filterType);
    }
    if (filterStatus !== 'all') {
      result = result.filter(report => report.status === filterStatus);
    }
    if (term) {
      result = result.filter(report => [
        report.name,
        report.type,
        report.format,
        report.status,
        ({ completed: 'completado', processing: 'procesando', failed: 'fallido' })[report.status],
      ].some(value => value?.toLowerCase().includes(term)));
    }
    return result;
  }, [reports, searchTerm, filterType, filterStatus]);

  const typeFilterOptions = [
    { value: 'all', label: `Todos (${reports.length})` },
    ...reportTypes.map(type => ({
      value: type.id,
      label: `${type.name} (${reports.filter(report => report.type === type.id).length})`,
    })),
  ];
  const statusFilterOptions = [
    { value: 'all', label: `Todos (${reports.length})` },
    ...[
      ['completed', 'Completados'],
      ['processing', 'Procesando'],
      ['failed', 'Fallidos'],
    ].map(([status, label]) => ({
      value: status,
      label: `${label} (${reports.filter(report => report.status === status).length})`,
    })),
  ];
  const hasActiveFilters = Boolean(searchTerm.trim()) || filterType !== 'all' || filterStatus !== 'all';
  const clearFilters = () => {
    setSearchTerm('');
    setFilterType('all');
    setFilterStatus('all');
  };

  const reportColumns = [
    {
      accessor: 'name',
      label: 'Nombre',
      render: (report) => (
        <div className="reports-history-name">
          <FiFile size={14} color="#888" />
          <span>{report.name || `Reporte ${report.id}`}</span>
        </div>
      ),
    },
    {
      accessor: 'type',
      label: 'Tipo',
      render: (report) => reportTypes.find(type => type.id === report.type)?.name || report.type,
    },
    { accessor: 'format', label: 'Formato', render: (report) => getFormatBadge(report.format) },
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: (report) => report.created_at ? new Date(report.created_at).toLocaleString('es-EC') : '—',
    },
    { accessor: 'status', label: 'Estado', render: (report) => getStatusBadge(report.status) },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (report) => (
        <div className="admin-actions-cell">
          {report.status === 'completed' && (
            <button
              type="button"
              className="report-action-icon download"
              onClick={() => handleDownload(report.id)}
              title="Descargar"
              aria-label={`Descargar ${report.name || `reporte ${report.id}`}`}
            >
              <FiDownload size={15} />
            </button>
          )}
          <button
            type="button"
            className="report-action-icon delete"
            onClick={() => handleDelete(report.id)}
            title="Eliminar"
            aria-label={`Eliminar ${report.name || `reporte ${report.id}`}`}
          >
            <FiTrash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  const historyToolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar reports-history-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control reports-history-search-control">
        <span className="filter-toolbar-control-label">Buscar reportes</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Nombre, tipo, formato o estado..."
          size="sm"
          icon={<FiSearch size={15} />}
          clearable
          className="compact-page-search"
          aria-label="Buscar por nombre, tipo, formato o estado"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="filter-toolbar-control reports-products-style-filter-control reports-history-filter-control">
        <span className="filter-toolbar-control-label">Tipo</span>
        <CustomCombobox
          forceDropup={false}
          options={typeFilterOptions}
          value={filterType}
          onChange={setFilterType}
          placeholder="Todos los tipos"
          ariaLabel="Filtrar reportes por tipo"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control reports-history-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={statusFilterOptions}
          value={filterStatus}
          onChange={setFilterStatus}
          placeholder="Todos los estados"
          ariaLabel="Filtrar reportes por estado"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="reports-history-toolbar-actions">
        {hasActiveFilters && (
          <IconTextButton variant="" size="sm" onClick={clearFilters}>
            Limpiar
          </IconTextButton>
        )}
        <span className="reports-history-toolbar-count">
          {filteredReports.length} {filteredReports.length === 1 ? 'reporte' : 'reportes'}
        </span>
      </div>
    </div>
  );

  if (loading) {
    return (
      <PageTemplate title="Reportes" subtitle="Generación y análisis de reportes" theme="admin" loading={true}>
        <div className="admin-loading">Cargando reportes...</div>
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Reportes"
      subtitle="Generación y análisis de reportes"
      theme="admin"
      headerAction={
        <button onClick={handleRefresh} className="dashboard-refresh-btn-header" disabled={refreshing}>
          <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
          <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      }
    >
      <div className="reports-container">
        {/* Tipos de reportes */}
        <div className="reports-types-grid" role="group" aria-label="Tipo de reporte">
          {reportTypes.map((type) => {
            const Icon = type.icon;
            const isActive = selectedType === type.id;
            return (
              <button
                type="button"
                key={type.id}
                className={`report-type-card ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setSelectedType(type.id);
                  setGeneratedReport(null);
                }}
                aria-pressed={isActive}
              >
                <div className="report-type-icon" style={{ color: type.color }}>
                  <Icon size={28} />
                </div>
                <div className="report-type-name">{type.name}</div>
                <div className="report-type-desc">Reporte de {type.name.toLowerCase()}</div>
              </button>
            );
          })}
        </div>

        {error && <div className="reports-error" role="alert">{error}</div>}

        {/* Configuración de reporte */}
        <div className="report-config">
          <h3>Configuración de reporte</h3>
          <div className="report-config-grid">
            <div className="report-config-item">
              <label>Desde</label>
              <input
                type="date"
                value={reportConfig.date_from}
                onChange={(e) => setReportConfig({ ...reportConfig, date_from: e.target.value })}
              />
            </div>
            <div className="report-config-item">
              <label>Hasta</label>
              <input
                type="date"
                value={reportConfig.date_to}
                onChange={(e) => setReportConfig({ ...reportConfig, date_to: e.target.value })}
              />
            </div>
            <div className="report-config-item">
              <label>Formato</label>
              <select
                value={reportConfig.format}
                onChange={(e) => setReportConfig({ ...reportConfig, format: e.target.value })}
              >
                <option value="pdf">PDF</option>
                <option value="excel">Excel</option>
                <option value="csv">CSV</option>
              </select>
            </div>
            <div className="report-config-item">
              <label>Incluir gráficos</label>
              <select
                value={reportConfig.include_charts ? 'yes' : 'no'}
                onChange={(e) => setReportConfig({ ...reportConfig, include_charts: e.target.value === 'yes' })}
              >
                <option value="yes">Sí</option>
                <option value="no">No</option>
              </select>
            </div>
          </div>
          <div className="report-config-actions">
            <button 
              className="backup-action-btn primary" 
              onClick={handleGenerate}
              disabled={generating}
            >
              <FiFileText size={18} className={generating ? 'spinning' : ''} />
              {generating ? 'Generando...' : 'Generar reporte'}
            </button>
          </div>
        </div>

        {generatedReport && (
          <section className="reports-preview">
            <div className="reports-preview-header">
              <div>
                <h3>{generatedReport.name}</h3>
                <span>{generatedReport.row_count} registros encontrados</span>
              </div>
              <button
                type="button"
                className="report-action-icon download"
                onClick={() => handleDownload(generatedReport.id)}
                title="Descargar reporte"
                aria-label="Descargar reporte generado"
              >
                <FiDownload size={18} />
              </button>
            </div>
            {generatedReport.data?.length ? (
              <>
                <div className="reports-preview-table-wrap">
                  <table className="reports-preview-table">
                    <thead>
                      <tr>
                        {Object.keys(generatedReport.data[0]).map((column) => <th key={column}>{column.replace(/_/g, ' ')}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {generatedReport.data.map((row, rowIndex) => (
                        <tr key={`${generatedReport.id}-${rowIndex}`}>
                          {Object.keys(generatedReport.data[0]).map((column) => (
                            <td key={column}>
                              {row[column] == null ? '—' : typeof row[column] === 'boolean' ? (row[column] ? 'Sí' : 'No') : String(row[column])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(generatedReport.preview_truncated || generatedReport.truncated) && (
                  <p className="reports-preview-note">
                    Se muestran los primeros {generatedReport.data.length} registros. Descarga el archivo para consultar el reporte completo.
                  </p>
                )}
              </>
            ) : (
              <p className="reports-preview-empty">No se encontraron datos para el período seleccionado.</p>
            )}
          </section>
        )}

        <Table
          data={filteredReports}
          columns={reportColumns}
          keyField="id"
          className="compact-page-table reports-history-table"
          title="Historial de reportes"
          subtitle={`${filteredReports.length} ${filteredReports.length === 1 ? 'reporte' : 'reportes'}`}
          toolbar={historyToolbar}
          searchable={false}
          pagination
          itemsPerPage={10}
          itemsPerPageOptions={[10, 25, 50, 100]}
          emptyMessage={
            hasActiveFilters
              ? 'No hay reportes que coincidan con los filtros aplicados'
              : 'No hay reportes generados'
          }
          striped
          hoverable
          bordered={false}
          compact
        />
      </div>
    </PageTemplate>
  );
}