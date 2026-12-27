import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAlert, useConfirm } from '../../../context/ConfirmContext';
import { FiPlus, FiX } from 'react-icons/fi';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import CustomCombobox from '../../../components/General/CustomCombobox';
import Input from '../../../components/General/Input';
import Modal from '../../../components/General/Modal';
import SearchInput from '../../../components/General/SearchInput';
import Table from '../../../components/General/Table';
import { useSession } from '../../../context/SessionContext';
import { useTreasuryPermissions } from '../../../hooks/useTreasuryPermissions';
import TreasuryReconciliationDetailModal from './TreasuryReconciliationDetailModal';
import {
  TreasuryAccessNotice,
  TreasuryPageFrame,
} from './TreasuryPageFrame';
import {
  buildCountedByMethod,
  formatTreasuryMoney,
  treasuryDateBoundary,
  treasuryDateInputValue,
  treasuryErrorMessage,
  treasuryQuery,
  treasuryRequest,
  TREASURY_METHODS,
} from './treasuryApi';
import './TreasuryReconciliationPage.css';

const emptyCounts = { cash: '0', card: '0', transfer: '0', other: '0' };
const roundedMoney = value => Math.round((Number(value) || 0) * 100) / 100;

const methodDifferenceClass = difference => {
  if (difference > 0) return 'treasury-reconciliation-difference--positive';
  if (difference < 0) return 'treasury-reconciliation-difference--negative';
  return 'treasury-reconciliation-difference--balanced';
};

export default function TreasuryReconciliationPage() {
  const access = useTreasuryPermissions('treasury.reconcile_branch');
  const businessAccess = useTreasuryPermissions('treasury.reconcile_business');
  const { branches = [], activeBranchId, user } = useSession();
  const initialBranch = String(activeBranchId || user?.branchId || '');
  const [branchId, setBranchId] = useState(initialBranch);
  const [period, setPeriod] = useState({ from: treasuryDateInputValue(), to: treasuryDateInputValue() });
  const [methodFilter, setMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [summary, setSummary] = useState(null);
  const [reconciliations, setReconciliations] = useState([]);
  const [counts, setCounts] = useState(emptyCounts);
  const [notes, setNotes] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [selectedReconciliation, setSelectedReconciliation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const alert = useAlert();
  const { showConfirm } = useConfirm();

  const branchOptions = useMemo(() => access.isBusinessWide
    ? branches
    : branches.filter(branch => String(branch.id) === initialBranch), [
    access.isBusinessWide,
    branches,
    initialBranch,
  ]);
  const summaryMatchesBranch = String(summary?.branchId || '') === String(branchId);

  const load = useCallback(async () => {
    if (!access.can('read')) return;
    if (!branchId) {
      setError('Seleccione una sucursal autorizada.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const query = treasuryQuery(period);
      const data = await treasuryRequest(`/reconciliation/branch/${encodeURIComponent(branchId)}${query}`);
      setSummary(data);
      const list = await treasuryRequest(`/reconciliations${treasuryQuery({
        boxId: data.box?.id,
        from: period.from,
        to: period.to,
        limit: 100,
        offset: 0,
      })}`);
      setReconciliations(Array.isArray(list.reconciliations) ? list.reconciliations : []);
    } catch (loadError) {
      setError(treasuryErrorMessage(loadError));
      setSummary(null);
      setReconciliations([]);
    } finally {
      setLoading(false);
    }
  }, [access, branchId, period]);

  useEffect(() => { load(); }, [load]);

  const submit = async event => {
    event.preventDefault();
    if (!summaryMatchesBranch || !summary?.box?.id) {
      await alert.error('No se encontró una caja central activa para esta sucursal.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const data = await treasuryRequest('/reconciliations', {
        method: 'POST',
        body: JSON.stringify({
          boxId: summary.box.id,
          scopeType: 'period',
          periodFrom: treasuryDateBoundary(period.from),
          periodTo: treasuryDateBoundary(period.to, true),
          countedByMethod: buildCountedByMethod(counts),
          notes: notes.trim() || null,
        }),
      });
      setShowModal(false);
      setCounts(emptyCounts);
      setNotes('');
      await load();
      await alert.success(`Conciliación ${data.reconciliationId} creada con diferencia ${formatTreasuryMoney(data.difference)}.`);
    } catch (saveError) {
      await alert.error(treasuryErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const confirm = async reconciliation => {
    const confirmed = await showConfirm({
      title: 'Confirmar conciliación',
      message: '¿Desea confirmar esta conciliación? Esta acción no se puede deshacer.',
      confirmText: 'Confirmar',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!confirmed) return;
    setError('');
    try {
      const data = await treasuryRequest(`/reconciliations/${reconciliation.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await load();
      await alert.success(`Conciliación confirmada${data.idempotent ? ' (ya estaba confirmada)' : ''}.`);
    } catch (confirmError) {
      await alert.error(treasuryErrorMessage(confirmError));
    }
  };

  const metricRows = useMemo(() => {
    const selectedMethods = TREASURY_METHODS.filter(method =>
      !methodFilter || method.value === methodFilter
    );
    return selectedMethods.reduce((totals, method) => {
      const values = summary?.balance?.byMethod?.[method.value] || {};
      totals.opening += Number(values.opening) || 0;
      totals.income += Number(values.income) || 0;
      totals.expense += Number(values.expense) || 0;
      totals.expected += Number(values.balance) || 0;
      return totals;
    }, { opening: 0, income: 0, expense: 0, expected: 0 });
  }, [methodFilter, summary]);

  const countPreviewRows = useMemo(() => TREASURY_METHODS.map(method => {
    const methodBalance = summary?.balance?.byMethod?.[method.value] || {};
    const opening = Number(methodBalance.opening) || 0;
    const expected = Number(methodBalance.balance) || 0;
    const counted = Number(counts[method.value]) || 0;
    return {
      ...method,
      opening: roundedMoney(opening),
      expected: roundedMoney(expected),
      counted: roundedMoney(counted),
      difference: roundedMoney(counted - expected),
    };
  }), [counts, summary]);
  const hasMethodDifference = countPreviewRows.some(row => row.difference !== 0);
  const countPreviewTotals = countPreviewRows.reduce((totals, row) => ({
    opening: roundedMoney(totals.opening + row.opening),
    expected: roundedMoney(totals.expected + row.expected),
    counted: roundedMoney(totals.counted + row.counted),
    difference: roundedMoney(totals.difference + row.difference),
  }), { opening: 0, expected: 0, counted: 0, difference: 0 });

  const visibleReconciliations = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reconciliations.filter(item => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (methodFilter && !(item.methods || []).some(method =>
        method.payment_method === methodFilter
      )) return false;
      if (!term) return true;
      return [
        item.period_from,
        item.period_to,
        item.status,
        item.expected_balance,
        item.counted_balance,
        item.difference,
        ...(item.methods || []).flatMap(method => [
          method.payment_method,
          method.counted_amount,
        ]),
      ].some(value => String(value || '').toLowerCase().includes(term));
    });
  }, [methodFilter, reconciliations, search, statusFilter]);

  const reconciliationColumns = [
    {
      accessor: 'period_from',
      label: 'Período',
      render: item => `${item.period_from?.slice(0, 10) || '—'} – ${item.period_to?.slice(0, 10) || '—'}`,
    },
    {
      accessor: 'status',
      label: 'Estado',
      render: item => item.status === 'confirmed' ? 'Confirmada' : 'Borrador',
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
          <IconTextButton size="sm" variant="" onClick={() => setSelectedReconciliation(item)}>
            Detalle
          </IconTextButton>
          {item.status !== 'confirmed' && access.can('update') && (
            <IconTextButton size="sm" variant="success" onClick={() => confirm(item)}>
              Confirmar
            </IconTextButton>
          )}
        </ButtonGroup>
      ),
    },
  ];
  const filterToolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control">
        <span className="filter-toolbar-control-label">Buscar conciliación</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          onClear={() => setSearch('')}
          placeholder="Buscar período, estado o monto..."
          size="sm"
          className="compact-page-search"
          autoFocus={false}
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Sucursal</span>
        <CustomCombobox
        options={[
          { value: '', label: 'Seleccionar' },
          ...branchOptions.map(branch => ({ value: String(branch.id), label: branch.name })),
        ]}
        value={branchId}
        onChange={setBranchId}
        placeholder="Seleccionar sucursal"
        filterable
        size="sm"
        className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Desde</span>
        <Input type="date" size="sm" className="compact-page-filter" value={period.from} onChange={from => setPeriod(current => ({ ...current, from }))} />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Hasta</span>
        <Input type="date" size="sm" className="compact-page-filter" value={period.to} onChange={to => setPeriod(current => ({ ...current, to }))} />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Método</span>
        <CustomCombobox
          options={[{ value: '', label: 'Todos' }, ...TREASURY_METHODS]}
          value={methodFilter}
          onChange={setMethodFilter}
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          options={[
            { value: '', label: 'Todos' },
            { value: 'draft', label: 'Borrador' },
            { value: 'confirmed', label: 'Confirmada' },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <ButtonGroup>
        <IconTextButton variant="" size="sm" onClick={load} loading={loading}>Consultar</IconTextButton>
        {access.can('create') && summaryMatchesBranch && summary?.box?.id && !loading && (
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={14} />}
            onClick={() => setShowModal(true)}
          >
            Crear conciliación
          </IconTextButton>
        )}
        {businessAccess.can('read') && (
        <Link className="btn btn-secondary btn-sm" to="/app/treasury/reconciliation/business">
          Conciliación general
        </Link>
        )}
      </ButtonGroup>
    </div>
  );

  if (!access.can('read') && !access.isLoading) {
    return <TreasuryAccessNotice title="Conciliación por sucursal" loading={false} />;
  }

  return (
    <TreasuryPageFrame
      title="Conciliación por sucursal"
      subtitle="Compare saldo esperado y conteo físico de la caja central."
      loading={access.isLoading || loading}
      error={error}
      onRetry={load}
    >
      <section className="rd-kpi-strip" aria-label="Resumen de caja central por sucursal">
        <div className="rd-kpi">
          <div className="rd-kpi-label">Saldo inicial</div>
          <div className="rd-kpi-value">{formatTreasuryMoney(metricRows.opening)}</div>
        </div>
        <div className="rd-kpi">
          <div className="rd-kpi-label">Ingresos</div>
          <div className="rd-kpi-value">{formatTreasuryMoney(metricRows.income)}</div>
        </div>
        <div className="rd-kpi">
          <div className="rd-kpi-label">Egresos</div>
          <div className="rd-kpi-value">{formatTreasuryMoney(metricRows.expense)}</div>
        </div>
        <div className="rd-kpi">
          <div className="rd-kpi-label">Saldo esperado</div>
          <div className="rd-kpi-value">{formatTreasuryMoney(metricRows.expected)}</div>
        </div>
      </section>
      <Table
        data={visibleReconciliations}
        columns={reconciliationColumns}
        keyField="id"
        title="Conciliaciones por sucursal"
        subtitle={`${visibleReconciliations.length} conciliaciones`}
        toolbar={filterToolbar}
        loading={loading}
        searchable={false}
        emptyMessage="No hay conciliaciones para el período."
        className="compact-page-table treasury-reconciliations-table"
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Crear conciliación del período"
        size="lg"
        closeOnOverlayClick={false}
        footer={(
          <ButtonGroup>
            <IconTextButton variant="" icon={<FiX size={14} />} onClick={() => setShowModal(false)} disabled={saving}>
              Cancelar
            </IconTextButton>
            <IconTextButton
              type="submit"
              form="treasury-branch-reconciliation-form"
              variant="success"
              loading={saving}
              disabled={saving || !summary?.box?.id}
            >
              Crear conciliación
            </IconTextButton>
          </ButtonGroup>
        )}
      >
        <form id="treasury-branch-reconciliation-form" onSubmit={submit}>
          <div className="treasury-reconciliation-method-table-wrap">
            <table className="treasury-reconciliation-method-table">
              <thead>
                <tr>
                  <th>Método</th>
                  <th>Saldo inicial</th>
                  <th>Esperado</th>
                  <th>Contado</th>
                  <th>Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {countPreviewRows.map(method => (
                  <tr key={method.value}>
                    <th scope="row">{method.label}</th>
                    <td>{formatTreasuryMoney(method.opening)}</td>
                    <td>{formatTreasuryMoney(method.expected)}</td>
                    <td>
                      <Input
                        aria-label={`Contado · ${method.label}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={counts[method.value]}
                        onChange={amount => setCounts(current => ({
                          ...current,
                          [method.value]: amount,
                        }))}
                        size="sm"
                      />
                    </td>
                    <td>
                      <span className={`treasury-reconciliation-difference ${methodDifferenceClass(method.difference)}`}>
                        {method.difference > 0 ? '+' : ''}
                        {formatTreasuryMoney(method.difference)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td>{formatTreasuryMoney(countPreviewTotals.opening)}</td>
                  <td>{formatTreasuryMoney(countPreviewTotals.expected)}</td>
                  <td>{formatTreasuryMoney(countPreviewTotals.counted)}</td>
                  <td>
                    <span className={`treasury-reconciliation-difference ${methodDifferenceClass(countPreviewTotals.difference)}`}>
                      {countPreviewTotals.difference > 0 ? '+' : ''}
                      {formatTreasuryMoney(countPreviewTotals.difference)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {hasMethodDifference && (
            <div className="treasury-reconciliation-method-alert" role="alert">
              Hay diferencias por método de pago. Verifique los conteos antes de crear la conciliación.
            </div>
          )}
          <Input label="Notas" value={notes} onChange={setNotes} />
        </form>
      </Modal>

      <TreasuryReconciliationDetailModal
        reconciliation={selectedReconciliation}
        branches={branchOptions}
        box={summary?.box}
        onClose={() => setSelectedReconciliation(null)}
      />
    </TreasuryPageFrame>
  );
}
