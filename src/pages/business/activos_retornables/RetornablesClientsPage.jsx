import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, X } from 'lucide-react';
import PageTemplate from '../../../components/PageTemplate';
import { useSession } from '../../../context/SessionContext';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import CustomCombobox from '../../../components/General/CustomCombobox';
import SearchInput from '../../../components/General/SearchInput';
import BranchFilter from '../../../components/General/BranchFilter';
import Table from '../../../components/General/Table';
import Modal from '../../../components/General/Modal';
import ReportPdfButton from '../../../components/ReportPdfGenerator';
import ReportExcelButton from '../../../components/ReportExcelGenerator';
import { fetchWithAuth } from '../../../config/api';
import '../../../styles/General/Components/FilterToolbarLabels.css';
import { RetornablesSkeletonTable } from './RetornablesLoadingSkeleton';
import RetornablesDateRangeModal from './RetornablesDateRangeModal';
import './RetornablesPages.css';

const DATE_OPTIONS = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'day', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Este trimestre' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' }
];

const toBusinessDateKey = value => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  const day = parts.find(part => part.type === 'day')?.value;
  return `${year}-${month}-${day}`;
};

const toDateKey = date => date.toISOString().slice(0, 10);
const SPANISH_MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];
const fmtCurrency = value => `$${(Number(value) || 0).toFixed(2)}`;

function getDateRangeFromPeriod(period, customStartDate, customEndDate) {
  if (period === 'custom') {
    return { from: customStartDate || null, to: customEndDate || null };
  }
  if (period === 'all') return { from: null, to: null };

  const [year, month, day] = toBusinessDateKey(new Date()).split('-').map(Number);
  const from = new Date(Date.UTC(year, month - 1, day));
  const to = new Date(from);

  if (period === 'week') {
    const weekday = from.getUTCDay();
    from.setUTCDate(from.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
    to.setTime(from.getTime());
    to.setUTCDate(from.getUTCDate() + 6);
  } else if (period === 'month') {
    from.setUTCDate(1);
    to.setUTCMonth(to.getUTCMonth() + 1, 0);
  } else if (period === 'quarter') {
    from.setUTCMonth(Math.floor((month - 1) / 3) * 3, 1);
    to.setUTCMonth(from.getUTCMonth() + 3, 0);
  } else if (period === 'year') {
    from.setUTCMonth(0, 1);
    to.setUTCMonth(11, 31);
  }

  return { from: toDateKey(from), to: toDateKey(to) };
}

function formatCustodyDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).split('-');
  return year && month && day ? `${day}/${month}/${year}` : '—';
}

export default function RetornablesClientsPage() {
  const { user, branches = [], activeBranchId } = useSession();
  const [accounts, setAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState(() =>
    String(activeBranchId || branches[0]?.id || '')
  );
  const [dateRange, setDateRange] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [custodyDetail, setCustodyDetail] = useState(null);
  const [custodyDetailLoading, setCustodyDetailLoading] = useState(false);

  useEffect(() => {
    if (!branchFilter && (activeBranchId || branches[0]?.id)) {
      setBranchFilter(String(activeBranchId || branches[0].id));
    }
  }, [activeBranchId, branches, branchFilter]);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchWithAuth(
        `/water-distribution/balances${branchFilter
          ? `?branch_id=${encodeURIComponent(branchFilter)}`
          : ''}`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || 'No se pudieron cargar las cuentas');
      }
      setAccounts((Array.isArray(data.data) ? data.data : []).map(account => {
        const updatedAtKey = toBusinessDateKey(account.updated_at);
        const updatedAtDate = account.updated_at ? new Date(account.updated_at) : null;
        return {
          id: `${account.customer_id}-${account.container_id}`,
          customerId: account.customer_id,
          customer: account.customer_name || '',
          document: account.document_number || '',
          containerId: account.container_id,
          container: account.container_name || '',
          quantity: Number(account.quantity) || 0,
          guarantee: Number(account.guarantee_balance) || 0,
          updatedAtKey,
          updatedAt: updatedAtKey && updatedAtDate
            ? updatedAtDate.toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' })
            : ''
        };
      }));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    window.addEventListener('water-distribution:balances-updated', loadAccounts);
    return () => window.removeEventListener('water-distribution:balances-updated', loadAccounts);
  }, [loadAccounts]);

  const openCustodyDetail = async (account) => {
    setSelectedAccount(account);
    setCustodyDetail(null);
    setCustodyDetailLoading(true);
    try {
      const params = new URLSearchParams();
      if (branchFilter) params.set('branch_id', branchFilter);
      if (account.containerId) params.set('containerId', String(account.containerId));
      const response = await fetchWithAuth(
        `/water-distribution/balances/${encodeURIComponent(account.customerId)}${params.toString() ? `?${params}` : ''}`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || 'No se pudo cargar el detalle');
      }
      const detailData = data.data || { balances: [], liquidations: [] };
      setCustodyDetail(detailData);
      const derivedBalance = (detailData.balances || []).find(balance =>
        String(balance.container_id) === String(account.containerId)
      );
      if (derivedBalance) {
        setSelectedAccount(current => current
          ? {
              ...current,
              quantity: Number(derivedBalance.quantity) || 0
            }
          : current);
      }
    } catch (detailError) {
      setCustodyDetail({
        balances: [],
        liquidations: [],
        error: detailError.message
      });
    } finally {
      setCustodyDetailLoading(false);
    }
  };

  const visibleAccounts = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    const todayKey = toBusinessDateKey(new Date());
    const [year, month, day] = todayKey.split('-').map(Number);
    const today = new Date(Date.UTC(year, month - 1, day));
    let rangeStart = '';
    let rangeEnd = '';

    if (dateRange === 'day') {
      rangeStart = todayKey;
      rangeEnd = todayKey;
    } else if (dateRange === 'week') {
      const weekStart = new Date(today);
      const weekday = weekStart.getUTCDay();
      weekStart.setUTCDate(weekStart.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
      const weekEnd = new Date(weekStart);
      weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
      rangeStart = toDateKey(weekStart);
      rangeEnd = toDateKey(weekEnd);
    } else if (dateRange === 'month') {
      rangeStart = toDateKey(new Date(Date.UTC(year, month - 1, 1)));
      rangeEnd = toDateKey(new Date(Date.UTC(year, month, 0)));
    } else if (dateRange === 'quarter') {
      const quarterStartMonth = Math.floor((month - 1) / 3) * 3;
      rangeStart = toDateKey(new Date(Date.UTC(year, quarterStartMonth, 1)));
      rangeEnd = toDateKey(new Date(Date.UTC(year, quarterStartMonth + 3, 0)));
    } else if (dateRange === 'year') {
      rangeStart = toDateKey(new Date(Date.UTC(year, 0, 1)));
      rangeEnd = toDateKey(new Date(Date.UTC(year, 12, 0)));
    } else if (dateRange === 'custom') {
      rangeStart = startDate;
      rangeEnd = endDate;
    }

    return accounts.filter(account => {
      if (account.quantity <= 0) return false;

      if (searchTerm) {
        const searchableText = `${account.customer} ${account.document}`.toLowerCase();
        if (!searchableText.includes(searchTerm)) return false;
      }

      if (dateRange !== 'all') {
        if (!account.updatedAtKey ||
          (rangeStart && account.updatedAtKey < rangeStart) ||
          (rangeEnd && account.updatedAtKey > rangeEnd)) {
          return false;
        }
      }

      return true;
    });
  }, [accounts, search, dateRange, startDate, endDate]);

  const resolvedRange = useMemo(
    () => getDateRangeFromPeriod(dateRange, startDate, endDate),
    [dateRange, startDate, endDate]
  );

  const periodSpanish = useMemo(() => {
    const { from, to } = resolvedRange;
    if (!from || !to) return 'Todas las fechas';

    const [fromYear, fromMonth] = from.split('-');
    const [toYear, toMonth] = to.split('-');
    if (fromYear === toYear && fromMonth === toMonth) {
      const monthName = SPANISH_MONTHS[Number(fromMonth) - 1];
      if (monthName) {
        return `${monthName.toLocaleLowerCase('es-EC')} ${fromYear} al ${formatCustodyDate(to)}`;
      }
    }

    return `${formatCustodyDate(from)} al ${formatCustodyDate(to)}`;
  }, [resolvedRange]);

  const sortedRows = useMemo(() => visibleAccounts
    .map(account => ({
      distributor_name: account.customer || '—',
      document: account.document || '—',
      container_type: account.container || '—',
      qty: Number(account.quantity) || 0,
      pending_guarantee: Number(account.guarantee) || 0,
      updated_at: account.updatedAtKey || '',
      customer_id: account.customerId,
    }))
    .sort((a, b) => (
      a.distributor_name.localeCompare(b.distributor_name, 'es')
      || a.container_type.localeCompare(b.container_type, 'es')
    )), [visibleAccounts]);

  const totals = useMemo(() => ({
    totalDistribuidores: new Set(sortedRows.map(row => row.customer_id ?? row.distributor_name)).size,
    totalEnvases: sortedRows.reduce((sum, row) => sum + row.qty, 0),
    totalGarantia: sortedRows.reduce((sum, row) => sum + row.pending_guarantee, 0),
    registros: sortedRows.length,
  }), [sortedRows]);

  const custodyColumns = useMemo(() => [
    { label: 'Distribuidor', key: 'distributor_name', align: 'left', width: 28 },
    { label: 'Cédula/RUC', key: 'document', align: 'left', width: 16 },
    { label: 'Tipo de Envase', key: 'container_type', align: 'left', width: 22 },
    { label: 'En poder del distribuidor', key: 'qty', align: 'right', width: 14, numFmt: '#,##0', total: true },
    { label: 'Garantía pendiente', key: 'pending_guarantee', align: 'right', width: 16, numFmt: '"$"#,##0.00', total: true },
    { label: 'Actualizado', key: 'updated_at', align: 'center', width: 14, formatter: formatCustodyDate },
  ], []);

  const getFilename = useCallback(
    () => `envases_en_custodia_${new Date().toISOString().slice(0, 10)}`,
    []
  );

  const excelConfig = useMemo(() => {
    const signatures = [
      { name: user?.firstName || user?.nombre || 'Usuario', role: 'Responsable del Reporte', date: new Date().toISOString() },
      { name: 'Gerencia', role: 'Aprobación', date: new Date().toISOString() },
    ];

    return {
      columns: custodyColumns,
      title: 'ENVASES EN CUSTODIA',
      subtitle: 'Saldo pendiente por distribuidor y tipo de envase',
      period: periodSpanish ? `Período: ${periodSpanish}` : 'Todas las fechas',
      filename: getFilename(),
      confidential: true,
      sheetName: 'Envíases en custodia',
      kpis: [
        { label: 'Distribuidores', value: totals.totalDistribuidores, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Registros', value: totals.registros, formatter: value => Number(value).toLocaleString('es-EC') },
        { label: 'Envases en poder', value: totals.totalEnvases, formatter: value => Number(value).toLocaleString('es-EC'), bold: true },
        { label: 'Garantía pendiente', value: totals.totalGarantia, formatter: fmtCurrency, bold: true },
      ],
      sections: [{
        title: 'SALDOS POR DISTRIBUIDOR',
        columns: custodyColumns,
        rows: sortedRows,
        showTotals: true,
      }],
      observations: [
        `Reporte generado para el período ${periodSpanish || 'Todas las fechas'}.`,
        `Total de distribuidores: ${totals.totalDistribuidores}.`,
        'Las cifras están expresadas en dólares americanos (USD).',
      ],
      signatures,
    };
  }, [custodyColumns, getFilename, periodSpanish, sortedRows, totals, user]);

  const pdfConfig = useMemo(() => ({
    title: 'ENVASES EN CUSTODIA',
    subtitle: 'Saldo pendiente por distribuidor y tipo de envase',
    period: periodSpanish ? `Período: ${periodSpanish}` : 'Todas las fechas',
    filename: getFilename(),
    confidential: true,
    landscape: true,
    kpis: excelConfig.kpis,
    sections: [{
      title: 'SALDOS POR DISTRIBUIDOR',
      columns: custodyColumns.map(column => ({
        label: column.label,
        key: column.key,
        align: column.align,
        total: column.total,
        formatter: column.formatter || (column.numFmt
          ? value => {
            if (column.numFmt.includes('"$"')) return fmtCurrency(value);
            if (column.numFmt.includes('%')) return `${Number(value || 0).toFixed(1)}%`;
            return Number(value || 0).toLocaleString('es-EC');
          }
          : undefined),
      })),
      rows: sortedRows,
      showTotals: true,
    }],
    observations: excelConfig.observations,
    signatures: excelConfig.signatures,
    chartRefs: [],
  }), [custodyColumns, excelConfig, getFilename, periodSpanish, sortedRows]);

  const toolbar = (
    <div className="compact-page-toolbar retornables-clients-toolbar">
      <div className="compact-page-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar clientes</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar distribuidor o cédula/RUC..."
          size="sm"
          variant="bordered"
          className="compact-page-search retornables-clients-toolbar__search"
          onClear={() => setSearch('')}
          autoFocus={false}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      {branches.length > 1 && (
        <div className="filter-toolbar-control">
          <span className="filter-toolbar-control-label">Sucursal</span>
          <BranchFilter
            value={branchFilter}
            onChange={setBranchFilter}
            includeAll={false}
            className="compact-page-filter"
          />
        </div>
      )}
      <label className="compact-page-period filter-toolbar-control">
        <span>Período</span>
        <CustomCombobox
          forceDropup={false}
          options={DATE_OPTIONS}
          value={dateRange}
          onChange={value => {
            if (value === 'custom') {
              setShowCustomDate(true);
              return;
            }
            setDateRange(value);
            setStartDate('');
            setEndDate('');
          }}
          placeholder="Todas las fechas"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </label>
      {(search || dateRange !== 'all' || startDate || endDate) && (
        <IconTextButton
          variant="secondary"
          size="sm"
          icon={<X size={14} />}
          onClick={() => {
            setSearch('');
            setDateRange('all');
            setStartDate('');
            setEndDate('');
            setShowCustomDate(false);
          }}
        >
          Limpiar
        </IconTextButton>
      )}
      <ButtonGroup>
        <ReportExcelButton config={excelConfig} />
        <ReportPdfButton
          customConfig={pdfConfig}
          dateRange={{ from: resolvedRange.from, to: resolvedRange.to }}
          groupBy={null}
        />
      </ButtonGroup>
    </div>
  );

  const columns = [
    {
      accessor: 'customer',
      label: 'Distribuidor',
      searchable: false,
      render: account => <strong>{account.customer}</strong>
    },
    {
      accessor: 'document',
      label: 'Cédula/RUC',
      searchable: false,
      render: account => account.document || '—'
    },
    {
      accessor: 'container',
      label: 'Tipo de envase',
      searchable: false,
      render: account => account.container
    },
    {
      accessor: 'quantity',
      label: 'En poder del distribuidor',
      align: 'center',
      searchable: false,
      render: account => <span className="retornables-badge">{account.quantity}</span>
    },
    {
      accessor: 'guarantee',
      label: 'Garantía pendiente',
      searchable: false,
      render: account => new Intl.NumberFormat('es-EC', {
        style: 'currency',
        currency: 'USD'
      }).format(account.guarantee)
    },
    {
      accessor: 'updatedAt',
      label: 'Actualizado',
      searchable: false,
      render: account => account.updatedAt || '—'
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      searchable: false,
      render: account => (
        <IconTextButton
          variant="blue"
          size="sm"
          inline
          icon={<Eye size={13} />}
          onClick={() => openCustodyDetail(account)}
        >
          Detalle
        </IconTextButton>
      )
    }
  ];

  return (
    <PageTemplate
      title="Envases en custodia"
      subtitle="Saldo pendiente por distribuidor y tipo de envase"
      theme="business"
      loading={loading}
      loadingContent={(
        <div className="retornables-page retornables-clients-page retornables-skeleton" aria-label="Cargando cuentas de envases" aria-busy="true">
          <RetornablesSkeletonTable columns={5} rows={6} />
        </div>
      )}
      error={error}
      onRetry={loadAccounts}
    >
      <div className="retornables-page retornables-clients-page">
        <Table
          data={visibleAccounts}
          columns={columns}
          keyField="id"
          title="Saldos por distribuidor"
          subtitle={`${visibleAccounts.length} ${visibleAccounts.length === 1 ? 'registro' : 'registros'}`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={itemsPerPage}
          itemsPerPageOptions={[10, 15, 25]}
          onItemsPerPageChange={setItemsPerPage}
          loading={loading}
          emptyMessage="No hay saldos de custodia para esta búsqueda o período."
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
          className="retornables-clients-table compact-page-table"
        />
        <Modal
          isOpen={Boolean(selectedAccount)}
          onClose={() => {
            setSelectedAccount(null);
            setCustodyDetail(null);
          }}
          title="Detalle de envases en custodia"
          size="lg"
          className="retornables-custody-detail-modal"
          footer={
            <div className="retornables-custody-detail-actions">
              <IconTextButton
                variant=""
                size="sm"
                icon={<X size={14} />}
                onClick={() => {
                  setSelectedAccount(null);
                  setCustodyDetail(null);
                }}
              >
                Cerrar
              </IconTextButton>
            </div>
          }
        >
          {selectedAccount && (
            <div className="retornables-custody-detail">
              <div className="retornables-custody-detail-summary">
                <div>
                  <span>Distribuidor</span>
                  <strong>{selectedAccount.customer}</strong>
                </div>
                <div>
                  <span>Cédula/RUC</span>
                  <strong>{selectedAccount.document || '—'}</strong>
                </div>
                <div>
                  <span>Tipo de envase</span>
                  <strong>{selectedAccount.container}</strong>
                </div>
                <div>
                  <span>En custodia actual</span>
                  <strong>{selectedAccount.quantity}</strong>
                </div>
              </div>

              {custodyDetailLoading ? (
                <p className="retornables-custody-detail-empty">Cargando liquidaciones...</p>
              ) : custodyDetail?.error ? (
                <p className="retornables-custody-detail-error">{custodyDetail.error}</p>
              ) : (
                <>
                  <h3>Detalle por liquidación</h3>
                  {(custodyDetail?.liquidations || [])
                    .filter(item =>
                      String(item.container_id) === String(selectedAccount.containerId)
                    ).length > 0 ? (
                    <div className="retornables-custody-detail-table-wrap">
                      <table className="retornables-custody-detail-table">
                        <thead>
                          <tr>
                            <th>Liquidación</th>
                            <th>Total asignado</th>
                            <th>Entregados</th>
                            <th>Devueltos</th>
                            <th>Vendidos</th>
                            <th>Prestados</th>
                            <th>En custodia</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(custodyDetail?.liquidations || [])
                            .filter(item =>
                              String(item.container_id) === String(selectedAccount.containerId)
                            )
                            .map(item => {
                              const total = Number(item.quantity_sent) || 0;
                              const returned = Number(item.quantity_returned) || 0;
                              const sold = Number(item.quantity_sold) || 0;
                              const loaned = Number(item.quantity_loaned) || 0;
                              const lost = Number(item.quantity_lost) || 0;
                              const broken = Number(item.quantity_broken) || 0;
                              const decommissioned = Number(item.quantity_decommissioned) || 0;
                              const custody = Number(item.quantity_custody) ||
                                Math.max(
                                  0,
                                  total - returned - sold - lost - broken - decommissioned
                                );
                              const dateValue = item.route_date || item.settled_at;
                              const dateLabel = formatCustodyDate(
                                dateValue ? String(dateValue).slice(0, 10) : ''
                              );
                              return (
                                <tr key={item.route_id}>
                                  <td>{dateLabel}</td>
                                  <td>{total}</td>
                                  <td>{total - returned}</td>
                                  <td>{returned}</td>
                                  <td>{sold}</td>
                                  <td>{loaned}</td>
                                  <td><strong>{custody}</strong></td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="retornables-custody-detail-empty">
                      No hay liquidaciones registradas para este envase.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </Modal>
        <RetornablesDateRangeModal
          isOpen={showCustomDate}
          startDate={startDate}
          endDate={endDate}
          onClose={() => setShowCustomDate(false)}
          onApply={(start, end) => {
            setStartDate(start);
            setEndDate(end);
            setDateRange('custom');
            setShowCustomDate(false);
          }}
        />
      </div>
    </PageTemplate>
  );
}
