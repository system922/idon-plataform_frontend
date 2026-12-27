import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAlert, useConfirm } from '../../../context/ConfirmContext';
import { FiEdit2, FiPlus, FiX } from 'react-icons/fi';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import CustomCombobox from '../../../components/General/CustomCombobox';
import Input from '../../../components/General/Input';
import Modal from '../../../components/General/Modal';
import SectionTabs from '../../../components/General/SectionTabs';
import Table from '../../../components/General/Table';
import TableSkeleton from '../../../components/General/TableSkeleton';
import { useSession } from '../../../context/SessionContext';
import { useTreasuryPermissions } from '../../../hooks/useTreasuryPermissions';
import {
  TreasuryAccessNotice,
  TreasuryPageFrame,
} from './TreasuryPageFrame';
import TreasuryReconciliationDetailModal from './TreasuryReconciliationDetailModal';
import TreasuryConsolidatedBoxDetailModal from './TreasuryConsolidatedBoxDetailModal';
import TreasuryFifoDashboard from './TreasuryFifoDashboard';
import TreasuryPeriodFilter, { getTreasuryDateRange } from './TreasuryPeriodFilter';
import {
  buildConsolidatedRows,
  buildCountedByMethod,
  formatTreasuryMoney,
  treasuryDateBoundary,
  treasuryErrorMessage,
  treasuryQuery,
  treasuryRequest,
  TREASURY_METHODS,
} from './treasuryApi';
import { formatCentsInput } from '../../../utils/amountInput';
import './TreasuryBusinessReconciliationPage.css';

const emptyCounts = { cash: '', card: '', transfer: '', other: '' };

export default function TreasuryBusinessReconciliationPage() {
  const navigate = useNavigate();
  const access = useTreasuryPermissions('treasury.reconcile_business');
  const branchAccess = useTreasuryPermissions('treasury.reconcile_branch');
  const movementAccess = useTreasuryPermissions('treasury.movements');
  const { branches = [], activeBranchId, user } = useSession();
  const initialBranch = String(activeBranchId || user?.branchId || '');
  const [searchParams, setSearchParams] = useSearchParams();
  const canReadBusiness = access.can('read') && !access.isCashier;
  const canReadBranch = branchAccess.can('read');
  const branchOptions = useMemo(() => access.isBusinessWide
    ? branches
    : branches.filter(branch => String(branch.id) === initialBranch), [
    access.isBusinessWide,
    branches,
    initialBranch,
  ]);
  const requestedTab = searchParams.get('tab');
  const activeTab = requestedTab === 'branches'
    ? 'branches'
    : requestedTab === 'fifo'
      ? 'fifo'
      : requestedTab === 'business' || requestedTab === 'general'
        ? 'business'
        : 'consolidated';
  const [branchId, setBranchId] = useState(initialBranch);
  const [consolidatedBranchId, setConsolidatedBranchId] = useState('');
  const [period, setPeriod] = useState(() => ({
    period: 'month',
    ...getTreasuryDateRange('month'),
  }));
  const [reconciliationPeriod, setReconciliationPeriod] = useState({ from: '', to: '' });
  const [statusFilter, setStatusFilter] = useState('');
  const [summary, setSummary] = useState(null);
  const [reconciliations, setReconciliations] = useState([]);
  const [counts, setCounts] = useState(emptyCounts);
  const [notes, setNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editingReconciliation, setEditingReconciliation] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedReconciliation, setSelectedReconciliation] = useState(null);
  const [selectedConsolidatedBox, setSelectedConsolidatedBox] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);
  const alert = useAlert();
  const { showConfirm } = useConfirm();
  const isFifoScope = activeTab === 'fifo';
  const isConsolidatedScope = activeTab === 'consolidated';
  const isBusinessScope = activeTab === 'business';
  const isBranchScope = activeTab === 'branches';
  const scopeLabel = isConsolidatedScope || isFifoScope
    ? 'Empresa'
    : isBusinessScope
      ? 'CAJA CENTRAL'
      : branches.find(branch => String(branch.id) === String(branchId))?.name || 'Sucursal';
  const summaryMatchesScope = isBusinessScope
    ? summary?.scopeType === 'business' && summary?.branchId == null
    : isBranchScope &&
      summary?.scopeType === 'branch' &&
      String(summary?.branchId) === String(branchId);
  const hasValidReconciliationPeriod = Boolean(
    reconciliationPeriod.from &&
    reconciliationPeriod.to &&
    reconciliationPeriod.from <= reconciliationPeriod.to
  );
  const openCreateModal = () => {
    setEditingReconciliation(null);
    setReconciliationPeriod({ from: period.from || '', to: period.to || '' });
    setCounts(emptyCounts);
    setNotes('');
    setEditReason('');
    setShowModal(true);
  };
  const openEditModal = item => {
    const countedByMethod = Object.fromEntries(TREASURY_METHODS.map(method => {
      const storedMethod = item.methods?.find(
        row => row.payment_method === method.value
      );
      const amount = Number(storedMethod?.counted_amount) || 0;
      return [
        method.value,
        formatCentsInput(String(Math.round(amount * 100))),
      ];
    }));
    setEditingReconciliation(item);
    setReconciliationPeriod({
      from: String(item.period_from || '').slice(0, 10),
      to: String(item.period_to || '').slice(0, 10),
    });
    setCounts(countedByMethod);
    setNotes(item.notes || '');
    setEditReason('');
    setShowModal(true);
  };
  const closeReconciliationModal = () => {
    setShowModal(false);
    setEditingReconciliation(null);
    setEditReason('');
  };
  const selectTab = useCallback(tab => {
    if (tab === activeTab) return;
    setSearchParams(tab === 'consolidated' ? {} : { tab }, { replace: true });
    setShowModal(false);
    setSelectedReconciliation(null);
    setCounts(emptyCounts);
    setNotes('');
    setStatusFilter('');
    setError('');
    setReconciliations([]);
    const currentDataScope = ['consolidated', 'fifo'].includes(activeTab)
      ? 'consolidated'
      : activeTab;
    const nextDataScope = ['consolidated', 'fifo'].includes(tab)
      ? 'consolidated'
      : tab;
    if (currentDataScope !== nextDataScope) {
      setSummary(null);
      setLoading(true);
      requestIdRef.current += 1;
    }
  }, [activeTab, setSearchParams]);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if ((isBusinessScope || isConsolidatedScope || isFifoScope)
      ? !canReadBusiness
      : !canReadBranch) {
      setSummary(null);
      setReconciliations([]);
      setError('');
      setLoading(false);
      return;
    }
    if (isFifoScope) {
      setLoading(false);
      setError('');
      return;
    }
    if (isBranchScope && !branchId) {
      setError('Seleccione una sucursal autorizada.');
      setSummary(null);
      setReconciliations([]);
      setLoading(false);
      return;
    }
    if (!period.from || !period.to) {
      setError('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      let endpoint;
      if (isConsolidatedScope) {
        const params = new URLSearchParams({
          from: period.from,
          to: period.to,
        });
        if (consolidatedBranchId) params.set('branchId', consolidatedBranchId);
        endpoint = `/reconciliation/business/consolidated?${params.toString()}`;
      } else if (isBusinessScope) {
        endpoint = `/reconciliation/business${treasuryQuery(period)}`;
      } else {
        endpoint = `/reconciliation/branch/${encodeURIComponent(branchId)}${treasuryQuery(period)}`;
      }
      const data = await treasuryRequest(endpoint);
      if (requestId !== requestIdRef.current) return;
      setSummary(data);
      if (isConsolidatedScope) {
        setReconciliations([]);
      } else if (data.box?.id) {
        const history = await treasuryRequest(`/reconciliations${treasuryQuery({
          boxId: data.box.id,
          from: period.from,
          to: period.to,
          limit: 100,
          offset: 0,
        })}`);
        if (requestId !== requestIdRef.current) return;
        setReconciliations(Array.isArray(history.reconciliations) ? history.reconciliations : []);
      } else {
        setReconciliations([]);
      }
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return;
      setError(treasuryErrorMessage(loadError));
      setSummary(null);
      setReconciliations([]);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [
    branchId,
    canReadBranch,
    canReadBusiness,
    consolidatedBranchId,
    isBranchScope,
    isBusinessScope,
    isConsolidatedScope,
    isFifoScope,
    period,
  ]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (access.isLoading || branchAccess.isLoading) return;
    if ((activeTab === 'consolidated' || activeTab === 'business' || activeTab === 'fifo') &&
        !canReadBusiness && canReadBranch) {
      selectTab('branches');
    } else if (activeTab === 'branches' && !canReadBranch && canReadBusiness) {
      selectTab('consolidated');
    }
  }, [
    access.isLoading,
    activeTab,
    branchAccess.isLoading,
    canReadBranch,
    canReadBusiness,
    selectTab,
  ]);

  const submit = async event => {
    event.preventDefault();
    if (!hasValidReconciliationPeriod) {
      await alert.error('Seleccione una fecha de inicio y una fecha de fin válidas para la conciliación.');
      return;
    }
    if (!editingReconciliation && (!summaryMatchesScope || !summary?.box?.id)) {
      await alert.error(`No se encontró una caja central activa para ${scopeLabel}.`);
      return;
    }
    if (editingReconciliation && !editReason.trim()) {
      await alert.error('Indique el motivo del ajuste para mantener la trazabilidad.');
      return;
    }
    setSaving(true);
    try {
      if (editingReconciliation) {
        const requestBody = {
          periodFrom: treasuryDateBoundary(reconciliationPeriod.from),
          periodTo: treasuryDateBoundary(reconciliationPeriod.to, true),
          countedByMethod: buildCountedByMethod(counts),
          notes: notes.trim() || null,
          reason: editReason.trim(),
          confirmClosedImpact: false,
        };
        let result;
        try {
          result = await treasuryRequest(`/reconciliations/${editingReconciliation.id}`, {
            method: 'PUT',
            body: JSON.stringify(requestBody),
          });
        } catch (saveError) {
          if (saveError.code !== 'RECONCILIATION_CLOSED_ACTIVITY') throw saveError;
          const confirmed = await showConfirm({
            title: 'Período con cierres consolidados',
            message: `${saveError.message} Si continúa, solo se actualizará la conciliación y quedará registrada la auditoría; no se recalcularán FIFO ni inventario.`,
            confirmText: 'Continuar con el ajuste',
            cancelText: 'Cancelar',
            danger: true,
          });
          if (!confirmed) return;
          result = await treasuryRequest(`/reconciliations/${editingReconciliation.id}`, {
            method: 'PUT',
            body: JSON.stringify({ ...requestBody, confirmClosedImpact: true }),
          });
        }
        closeReconciliationModal();
        requestIdRef.current += 1;
        setPeriod({
          period: 'custom',
          from: reconciliationPeriod.from,
          to: reconciliationPeriod.to,
        });
        await alert.success(
          result.status === 'adjusted'
            ? 'Conciliación ajustada. Se guardó la versión anterior y el motivo en el historial.'
            : 'Borrador de conciliación actualizado con historial de cambios.'
        );
        return;
      }
      const result = await treasuryRequest('/reconciliations', {
        method: 'POST',
        body: JSON.stringify({
          boxId: summary.box.id,
          scopeType: 'period',
          periodFrom: treasuryDateBoundary(reconciliationPeriod.from),
          periodTo: treasuryDateBoundary(reconciliationPeriod.to, true),
          countedByMethod: buildCountedByMethod(counts),
          notes: notes.trim() || null,
        }),
      });
      setShowModal(false);
      setCounts(emptyCounts);
      setNotes('');
      requestIdRef.current += 1;
      setPeriod({
        period: 'custom',
        from: reconciliationPeriod.from,
        to: reconciliationPeriod.to,
      });
      await alert.success(`Conciliación ${scopeLabel} ${result.reconciliationId} creada; diferencia ${formatTreasuryMoney(result.difference)}.`);
    } catch (saveError) {
      await alert.error(treasuryErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const confirm = async item => {
    const confirmed = await showConfirm({
      title: `Confirmar conciliación ${scopeLabel}`,
      message: '¿Desea confirmar esta conciliación? Esta acción no se puede deshacer.',
      confirmText: 'Confirmar',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!confirmed) return;
    try {
      const result = await treasuryRequest(`/reconciliations/${item.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await load();
      await alert.success(`Conciliación confirmada${result.idempotent ? ' (ya estaba confirmada)' : ''}.`);
    } catch (confirmError) {
      await alert.error(treasuryErrorMessage(confirmError));
    }
  };

  const consolidatedView = useMemo(() => buildConsolidatedRows(
    summary?.boxes || [],
    '',
    statusFilter
  ), [statusFilter, summary]);
  const consolidatedPeriodLabel = period.from && period.to
    ? `${period.from} – ${period.to}`
    : '—';

  const metricRows = useMemo(() => {
    if (isConsolidatedScope) return consolidatedView.totals;
    return TREASURY_METHODS.reduce((totals, method) => {
      const values = summary?.balance?.byMethod?.[method.value] || {};
      totals.opening += Number(values.opening) || 0;
      totals.income += Number(values.income) || 0;
      totals.expense += Number(values.expense) || 0;
      totals.expected += Number(values.balance) || 0;
      return totals;
    }, { opening: 0, income: 0, expense: 0, expected: 0 });
  }, [consolidatedView, isConsolidatedScope, summary]);

  const canCreate = isBusinessScope
    ? canReadBusiness && access.can('create')
    : isBranchScope && canReadBranch && branchAccess.can('create');
  const reconciliationTabs = [
    ...(canReadBusiness ? [
      { id: 'consolidated', label: 'Consolidado' },
      { id: 'business', label: 'CAJA CENTRAL' },
    ] : []),
    ...(canReadBranch ? [{ id: 'branches', label: 'CAJAS SUCURSALES' }] : []),
    ...(canReadBusiness ? [{ id: 'fifo', label: 'Utilidad FIFO' }] : []),
  ];

  const visibleReconciliations = useMemo(() => {
    return reconciliations.filter(item => {
      if (statusFilter && item.status !== statusFilter) return false;
      return true;
    });
  }, [reconciliations, statusFilter]);

  const reconciliationColumns = [
    {
      accessor: 'period_from',
      label: 'Período',
      render: item => `${item.period_from?.slice(0, 10) || '—'} – ${item.period_to?.slice(0, 10) || '—'}`,
    },
    {
      accessor: 'status',
      label: 'Estado',
      render: item => ({
        confirmed: 'Confirmada',
        adjusted: 'Ajustada',
        draft: 'Borrador',
      }[item.status] || '—'),
    },
    { accessor: 'expected_balance', label: 'Esperado', render: item => formatTreasuryMoney(item.expected_balance) },
    { accessor: 'counted_balance', label: 'Contado', render: item => formatTreasuryMoney(item.counted_balance) },
    { accessor: 'difference', label: 'Diferencia', render: item => formatTreasuryMoney(item.difference) },
    {
      accessor: 'id',
      label: 'Acciones',
      searchable: false,
      render: item => (
        <ButtonGroup>
          <IconTextButton
            size="sm"
            variant="blue"
            onClick={() => setSelectedReconciliation(item)}
          >
            Detalle
          </IconTextButton>
          {item.status === 'draft' &&
            (item.branch_id == null ? access.can('update') : branchAccess.can('update')) && (
              <IconTextButton size="sm" variant="success" onClick={() => confirm(item)}>
                Confirmar
              </IconTextButton>
            )}
              {['draft', 'confirmed'].includes(item.status) &&
                (item.branch_id == null ? access.can('update') : branchAccess.can('update')) && (
                  <IconTextButton
                    size="sm"
                    variant=""
                    icon={<FiEdit2 size={14} />}
                    onClick={() => openEditModal(item)}
                  >
                    Editar
                  </IconTextButton>
                )}
        </ButtonGroup>
      ),
    },
  ];
  const consolidatedColumns = [
    {
      accessor: 'period',
      label: 'Período',
      render: item => item.periodFrom && item.periodTo
        ? `${String(item.periodFrom).slice(0, 10)} – ${String(item.periodTo).slice(0, 10)}`
        : consolidatedPeriodLabel,
    },
    { accessor: 'boxLabel', label: 'Sucursal / Caja' },
    { accessor: 'expected', label: 'Esperado', render: item => formatTreasuryMoney(item.expected) },
    {
      accessor: 'status',
      label: 'Estado',
      render: item => ({
        confirmed: 'Confirmada',
        draft: 'Borrador',
        adjusted: 'Ajustada',
        unreconciled: 'Sin conciliar',
      }[item.status] || '—'),
    },
    {
      accessor: 'details',
      label: 'Detalle',
      searchable: false,
      render: item => item.rowType === 'box' ? (
        <IconTextButton
          variant=""
          size="sm"
          onClick={() => setSelectedConsolidatedBox(item)}
          ariaLabel={`Ver detalle de ${item.boxLabel}`}
        >
          Ver
        </IconTextButton>
      ) : '—',
    },
  ];
  const filterToolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar treasury-business-reconciliation-toolbar treasury-business-reconciliation-toolbar--right">
      {(isBranchScope || isConsolidatedScope) && (
        <div className="filter-toolbar-control reports-products-style-filter-control">
          <span className="filter-toolbar-control-label">Sucursal</span>
          <CustomCombobox
            forceDropup={false}
            options={[
              ...(isConsolidatedScope
                ? [{ value: '', label: 'Todas las sucursales' }]
                : []),
              ...branchOptions.map(branch => ({
                value: String(branch.id),
                label: branch.name,
              })),
            ]}
            value={isConsolidatedScope ? consolidatedBranchId : branchId}
            ariaLabel="Sucursal"
            onChange={value => {
              if (isConsolidatedScope) {
                setConsolidatedBranchId(value);
              } else {
                setBranchId(value);
              }
              setSummary(null);
              setReconciliations([]);
              setLoading(true);
              requestIdRef.current += 1;
            }}
            filterable={branchOptions.length > 5}
            size="sm"
            className="compact-page-filter"
          />
        </div>
      )}
      <div className="filter-toolbar-control reports-products-style-filter-control treasury-business-reconciliation-period-control">
        <span className="filter-toolbar-control-label">Período</span>
        <TreasuryPeriodFilter
          value={period.period}
          from={period.from}
          to={period.to}
          onChange={selection => {
            requestIdRef.current += 1;
            setLoading(true);
            setPeriod(selection);
          }}
        />
      </div>
      {!isFifoScope && (
        <div className="filter-toolbar-control reports-products-style-filter-control">
          <span className="filter-toolbar-control-label">Estado</span>
          <CustomCombobox
            forceDropup={false}
            options={[
              { value: '', label: 'Todos' },
              { value: 'draft', label: 'Borrador' },
              { value: 'confirmed', label: 'Confirmada' },
              { value: 'adjusted', label: 'Ajustada' },
              ...(isConsolidatedScope
                ? [{ value: 'unreconciled', label: 'Sin conciliar' }]
                : []),
            ]}
            value={statusFilter}
            ariaLabel="Estado"
            onChange={setStatusFilter}
            filterable={false}
            size="sm"
            className="compact-page-filter"
          />
        </div>
      )}
      <ButtonGroup>
        {canCreate && period.from && period.to && summaryMatchesScope && summary?.box?.id && !loading && (
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={14} />}
            onClick={openCreateModal}
          >
            Crear conciliación
          </IconTextButton>
        )}
        {movementAccess.can('read') && (
          <IconTextButton
            variant=""
            size="sm"
            onClick={() => navigate('/app/treasury/movements')}
          >
            Movimientos
          </IconTextButton>
        )}
      </ButtonGroup>
    </div>
  );

  if (!canReadBusiness && !canReadBranch && !access.isLoading && !branchAccess.isLoading) {
    return <TreasuryAccessNotice title="Conciliaciones" loading={false} />;
  }

  return (
    <TreasuryPageFrame
      title="Conciliación general"
      subtitle="Consolidado de cajas y utilidad FIFO."
      loading={access.isLoading || branchAccess.isLoading || loading}
      loadingContent={(
        isFifoScope ? (
          <div className="treasury-fifo-dashboard__status" role="status">
            Cargando análisis FIFO…
          </div>
        ) : (
          <TableSkeleton
            rows={6}
            columns={isConsolidatedScope
              ? consolidatedColumns.length
              : reconciliationColumns.length}
            title={isConsolidatedScope
              ? 'Consolidado de Tesorería'
              : isBusinessScope
                ? 'CAJA CENTRAL'
                : 'CAJAS SUCURSALES'}
            subtitle="Cargando conciliaciones"
            showSearch={false}
          />
        )
      )}
      showLoadingContentOnRefresh
      error={error}
      onRetry={load}
    >
      {reconciliationTabs.length > 0 && (
        <>
          <SectionTabs
            items={reconciliationTabs}
            activeKey={activeTab}
            onChange={selectTab}
            ariaLabel="Tipo de conciliación"
            idPrefix="treasury-reconciliation"
          />
          <div
            role="tabpanel"
            id="treasury-reconciliation-panel"
            aria-labelledby={`treasury-reconciliation-tab-${activeTab}`}
            className="treasury-business-reconciliation-panel"
          >
            <div className="treasury-business-reconciliation-results">
              {!isFifoScope && (
                <section
                  className={`rd-kpi-strip treasury-business-reconciliation-kpis ${
                    isConsolidatedScope ? 'rd-kpi-strip-5' : ''
                  }`}
                  aria-label={isConsolidatedScope
                    ? 'Resumen total empresa'
                    : `Resumen de caja ${scopeLabel}`}
                >
              <div className="rd-kpi">
                <div className="rd-kpi-label">{isConsolidatedScope ? 'Saldo inicial total' : 'Saldo inicial'}</div>
                <div className="rd-kpi-value">{formatTreasuryMoney(metricRows.opening)}</div>
              </div>
              <div className="rd-kpi">
                <div className="rd-kpi-label">{isConsolidatedScope ? 'Ingresos operativos' : 'Ingresos'}</div>
                <div className="rd-kpi-value">{formatTreasuryMoney(isConsolidatedScope ? metricRows.operatingIn : metricRows.income)}</div>
              </div>
              <div className="rd-kpi">
                <div className="rd-kpi-label">{isConsolidatedScope ? 'Egresos operativos' : 'Egresos'}</div>
                <div className="rd-kpi-value">{formatTreasuryMoney(isConsolidatedScope ? metricRows.operatingOut : metricRows.expense)}</div>
              </div>
              {isConsolidatedScope && (
                <div className="rd-kpi">
                  <div className="rd-kpi-label">Transferencias internas (neto)</div>
                  <div className="rd-kpi-value">{formatTreasuryMoney(metricRows.internalTransferNet)}</div>
                </div>
              )}
              <div className="rd-kpi">
                <div className="rd-kpi-label">{isConsolidatedScope ? 'Saldo esperado total' : 'Saldo esperado'}</div>
                <div className="rd-kpi-value">{formatTreasuryMoney(metricRows.expected)}</div>
              </div>
                </section>
              )}
            {isFifoScope ? (
              <TreasuryFifoDashboard
                branches={branchOptions}
                branchId={consolidatedBranchId}
                onBranchChange={setConsolidatedBranchId}
                period={period}
                onPeriodChange={selection => {
                  requestIdRef.current += 1;
                  setPeriod(selection);
                }}
              />
            ) : isConsolidatedScope ? (
              <Table
                data={consolidatedView.rows}
                columns={consolidatedColumns}
                keyField="rowId"
                title="Consolidado por sucursal/caja"
                subtitle={`${consolidatedView.rows.filter(row => row.rowType === 'box').length} cajas`}
                toolbar={filterToolbar}
                loading={loading}
                searchable={false}
                emptyMessage="No hay cajas centrales activas para los filtros seleccionados."
                className="compact-page-table treasury-business-reconciliations-table treasury-business-consolidated-table"
              />
            ) : (
              <Table
                data={visibleReconciliations}
                columns={reconciliationColumns}
                keyField="id"
                title={isBusinessScope ? 'CAJA CENTRAL' : 'CAJAS SUCURSALES'}
                subtitle={`${visibleReconciliations.length} conciliaciones`}
                toolbar={filterToolbar}
                loading={loading}
                searchable={false}
                emptyMessage={`No hay conciliaciones para ${scopeLabel} en el período.`}
                className="compact-page-table treasury-business-reconciliations-table"
              />
            )}
            </div>
          </div>
        </>
      )}

      <Modal
        isOpen={showModal}
        onClose={closeReconciliationModal}
        title={editingReconciliation
          ? `Editar conciliación ${scopeLabel}`
          : isBusinessScope
            ? 'Crear conciliación CAJA CENTRAL'
            : `Crear conciliación ${scopeLabel}`}
        size="lg"
        className="inventory-product-modal"
        closeOnOverlayClick={false}
        footer={(
          <ButtonGroup>
            <IconTextButton
              variant=""
              icon={<FiX size={14} />}
              onClick={closeReconciliationModal}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              type="submit"
              form="treasury-business-reconciliation-form"
              variant="success"
              loading={saving}
              disabled={saving || !hasValidReconciliationPeriod || !summaryMatchesScope || !summary?.box?.id}
            >
              {editingReconciliation ? 'Guardar cambios' : 'Crear conciliación'}
            </IconTextButton>
          </ButtonGroup>
        )}
      >
        <form
          id="treasury-business-reconciliation-form"
          onSubmit={submit}
          className="product-modal-form"
        >
          <div className="form-grid">
            <div className="treasury-reconciliation-date-range">
              <Input
                label="Fecha de inicio"
                id="treasury-reconciliation-period-from"
                type="date"
                required
                value={reconciliationPeriod.from}
                max={reconciliationPeriod.to || undefined}
                onChange={from => setReconciliationPeriod(current => ({ ...current, from }))}
              />
              <Input
                label="Fecha de fin"
                id="treasury-reconciliation-period-to"
                type="date"
                required
                value={reconciliationPeriod.to}
                min={reconciliationPeriod.from || undefined}
                onChange={to => setReconciliationPeriod(current => ({ ...current, to }))}
              />
            </div>
            <div className="modal-grid-4">
              {TREASURY_METHODS.map(method => (
                <Input
                  key={method.value}
                  label={method.label}
                  type="money"
                  inputMode="numeric"
                  size="sm"
                  value={counts[method.value]}
                  onChange={amount => setCounts(current => ({
                    ...current,
                    [method.value]: formatCentsInput(amount),
                  }))}
                />
              ))}
            </div>
            <Input
              label="Notas"
              value={notes}
              onChange={setNotes}
              size="sm"
            />
            {editingReconciliation && (
              <Input
                label="Motivo del ajuste"
                id="treasury-reconciliation-adjustment-reason"
                value={editReason}
                onChange={setEditReason}
                size="sm"
                required
              />
            )}
          </div>
        </form>
      </Modal>
      <TreasuryReconciliationDetailModal
        reconciliation={selectedReconciliation}
        branches={branchOptions}
        box={summary?.box}
        onClose={() => setSelectedReconciliation(null)}
      />
      <TreasuryConsolidatedBoxDetailModal
        box={selectedConsolidatedBox}
        period={period}
        onClose={() => setSelectedConsolidatedBox(null)}
      />
    </TreasuryPageFrame>
  );
}
