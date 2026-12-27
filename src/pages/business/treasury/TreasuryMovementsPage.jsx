import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '../../../context/SessionContext';
import { useAlert, useConfirm } from '../../../context/ConfirmContext';
import { FiPlus, FiSlash, FiX } from 'react-icons/fi';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import CustomCombobox from '../../../components/General/CustomCombobox';
import Input from '../../../components/General/Input';
import Modal from '../../../components/General/Modal';
import SectionTabs from '../../../components/General/SectionTabs';
import Table from '../../../components/General/Table';
import TableSkeleton from '../../../components/General/TableSkeleton';
import { useSearchParams } from 'react-router-dom';
import { useTreasuryPermissions } from '../../../hooks/useTreasuryPermissions';
import { createIdempotencyKey } from '../../../utils/idempotencyKey';
import {
  TreasuryAccessNotice,
  TreasuryFormField,
  TreasuryPageFrame,
} from './TreasuryPageFrame';
import TreasuryPeriodFilter, { getTreasuryDateRange } from './TreasuryPeriodFilter';
import TreasuryTransfersPage from './TreasuryTransfersPage';
import './TreasuryMovementsPage.css';
import { formatCentsInput } from '../../../utils/amountInput';
import {
  formatTreasuryMoney,
  treasuryErrorMessage,
  treasuryQuery,
  treasuryRequest,
  TREASURY_METHODS,
} from './treasuryApi';

const initialMovement = {
  boxId: '',
  direction: 'in',
  movementType: 'manual_income',
  paymentMethod: 'cash',
  amount: '',
  withdrawalSubtype: 'owner_withdrawal',
  referenceNumber: '',
  notes: '',
  idempotencyKey: '',
};

const manualMovementTypeOptions = [
  { value: 'manual_income', label: 'Ingreso manual' },
  { value: 'manual_expense', label: 'Egreso manual' },
  { value: 'withdrawal', label: 'Retiro' },
];

const movementTypeOptions = [
  { value: 'manual', label: 'Manual' },
  { value: 'manual_income', label: 'Ingreso manual' },
  { value: 'manual_expense', label: 'Egreso manual' },
  { value: 'income', label: 'Ingreso' },
  { value: 'expense', label: 'Egreso' },
  { value: 'withdrawal', label: 'Retiro' },
  { value: 'journey_close', label: 'Cierre de caja' },
  { value: 'purchase_payment', label: 'Pago a proveedor' },
  { value: 'receivable_payment', label: 'Cobro de cuenta por cobrar' },
  { value: 'transfer_out', label: 'Transferencia enviada' },
  { value: 'transfer_in', label: 'Transferencia recibida' },
];

export default function TreasuryMovementsPage() {
  const access = useTreasuryPermissions('treasury.movements');
  const boxesAccess = useTreasuryPermissions('treasury.boxes');
  const { branches = [], activeBranchId, user } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') === 'transfers' ? 'transfers' : 'movements';
  const activeTab = requestedTab === 'transfers' && access.isCashier ? 'movements' : requestedTab;
  const [transferReloadKey, setTransferReloadKey] = useState(0);
  const branchId = String(activeBranchId || user?.branchId || '');
  const [boxes, setBoxes] = useState([]);
  const [movements, setMovements] = useState([]);
  const [form, setForm] = useState(initialMovement);
  const [showModal, setShowModal] = useState(false);
  const [period, setPeriod] = useState(() => ({
    period: 'month',
    ...getTreasuryDateRange('month'),
  }));
  const [filters, setFilters] = useState({
    boxId: '',
    branchId: access.isBusinessWide ? '' : branchId,
    method: '',
    type: '',
    direction: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const alert = useAlert();
  const { showConfirm } = useConfirm();

  useEffect(() => {
    if (access.isCashier && requestedTab === 'transfers') {
      setSearchParams({}, { replace: true });
    }
  }, [access.isCashier, requestedTab, setSearchParams]);

  const loadBoxes = useCallback(async () => {
    if (activeTab !== 'movements' || !boxesAccess.can('read')) {
      setBoxes([]);
      return;
    }
    try {
      const params = access.isBusinessWide
        ? ''
        : treasuryQuery({ scope: 'branch', branchId });
      const data = await treasuryRequest(`/boxes${params}`);
      let allBoxes = Array.isArray(data.boxes) ? data.boxes : [];
      if (!access.isBusinessWide && !access.isCashier) {
        try {
          const businessData = await treasuryRequest('/boxes?scope=business');
          allBoxes = [...allBoxes, ...(businessData.boxes || [])];
        } catch (businessError) {
          if (businessError.status !== 403) throw businessError;
        }
      }
      setBoxes(allBoxes);
    } catch (loadError) {
      setError(treasuryErrorMessage(loadError));
    }
  }, [access, activeTab, boxesAccess, branchId]);

  const loadMovements = useCallback(async () => {
    if (activeTab !== 'movements') {
      setLoading(false);
      return;
    }
    if (!access.can('read')) return;
    setLoading(true);
    setError('');
    try {
      const params = treasuryQuery({
        boxId: filters.boxId,
        branchId: filters.boxId ? '' : filters.branchId,
        method: filters.method,
        type: filters.type,
        from: period.from,
        to: period.to,
        limit: 500,
        offset: 0,
      });
      const data = await treasuryRequest(`/movements${params}`);
      setMovements(Array.isArray(data.movements) ? data.movements : []);
    } catch (loadError) {
      setError(treasuryErrorMessage(loadError));
      setMovements([]);
    } finally {
      setLoading(false);
    }
  }, [access, activeTab, filters, period]);

  useEffect(() => {
    loadBoxes();
  }, [loadBoxes]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  const submitMovement = async event => {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      await alert.error('Ingrese un monto mayor que cero.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const movement = {
        boxId: form.boxId,
        direction: form.movementType === 'manual_expense' || form.movementType === 'expense' ||
          form.movementType === 'withdrawal' ? 'out' : form.direction,
        movementType: form.movementType,
        paymentMethod: form.paymentMethod,
        amount,
        referenceNumber: form.referenceNumber.trim() || null,
        notes: form.notes.trim() || null,
        ...(form.movementType === 'withdrawal'
          ? { withdrawalSubtype: form.withdrawalSubtype }
          : {}),
        idempotencyKey: form.idempotencyKey,
      };
      const data = await treasuryRequest('/movements', {
        method: 'POST',
        body: JSON.stringify(movement),
      });
      setShowModal(false);
      setForm(initialMovement);
      if (data.boxId) {
        setFilters(current => ({ ...current, boxId: data.boxId }));
      }
      await loadMovements();
      await alert.success(data.movementId
        ? `Movimiento ${data.movementId} registrado. Saldo posterior: ${formatTreasuryMoney(data.balanceAfter)}. ${data.idempotent ? 'La operación ya estaba registrada.' : ''}`
        : 'Movimiento procesado.');
    } catch (saveError) {
      await alert.error(treasuryErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const openMovementModal = () => {
    setForm({ ...initialMovement, idempotencyKey: createIdempotencyKey() });
    setShowModal(true);
  };

  const voidMovement = async movement => {
    const confirmed = await showConfirm({
      title: 'Anular movimiento de Tesorería',
      message: '¿Desea anular este movimiento?',
      confirmText: 'Anular',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!confirmed) return;
    setError('');
    try {
      const data = await treasuryRequest(`/movements/${movement.id}/void`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadMovements();
      await alert.success(data.idempotent
        ? 'El movimiento ya estaba anulado.'
        : 'Movimiento anulado.');
    } catch (voidError) {
      await alert.error(voidError.status === 409
        ? 'Anular el par completo de transferencia (fase posterior).'
        : treasuryErrorMessage(voidError));
    }
  };

  const getBoxLabel = useCallback(movement => {
    const box = boxes.find(item => String(item.id) === String(movement.box_id));
    const branch = branches.find(item => String(item.id) === String(movement.branch_id));
    return box
      ? `${box.scope_type === 'business' ? 'BUSINESS' : `Sucursal ${branch?.name || movement.branch_id}`} · ${box.name}`
      : movement.box_id || '—';
  }, [boxes, branches]);

  const methodLabel = useCallback(value =>
    TREASURY_METHODS.find(method => method.value === value)?.label || value || '—', []);

  const visibleMovements = useMemo(() => {
    return movements.filter(movement => {
      if (filters.direction && movement.direction !== filters.direction) return false;
      return true;
    });
  }, [filters.direction, movements]);

  const columns = [
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: movement => movement.created_at
        ? new Date(movement.created_at).toLocaleString('es-EC')
        : '—',
    },
    { accessor: 'box_id', label: 'Caja', render: getBoxLabel },
    { accessor: 'payment_method', label: 'Método', render: movement => methodLabel(movement.payment_method) },
    { accessor: 'movement_type', label: 'Tipo' },
    {
      accessor: 'direction',
      label: 'Dirección',
      render: movement => movement.direction === 'in' ? 'Ingreso' : 'Egreso',
    },
    { accessor: 'amount', label: 'Monto', render: movement => formatTreasuryMoney(movement.amount) },
    {
      accessor: 'accumulated_balance',
      label: 'Saldo acumulado',
      render: movement => movement.accumulated_balance == null
        ? '—'
        : formatTreasuryMoney(movement.accumulated_balance),
    },
    { accessor: 'reference_number', label: 'Referencia' },
    { accessor: 'user_id', label: 'Usuario' },
    {
      accessor: 'id',
      label: 'Acciones',
      searchable: false,
      render: movement => movement.status === 'posted' && access.can('update') && (
        <IconTextButton
          variant="danger"
          size="sm"
          icon={<FiSlash size={14} />}
          onClick={() => voidMovement(movement)}
        >
          Anular
        </IconTextButton>
      ),
    },
  ];

  const filterToolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar treasury-movements-toolbar">
      <div className="filter-toolbar-control reports-products-style-filter-control treasury-movement-filter-box">
        <span className="filter-toolbar-control-label">Caja</span>
        <CustomCombobox
          options={[
            { value: '', label: 'Todas' },
            ...boxes.map(box => ({
              value: String(box.id),
              label: `${box.scope_type === 'business' ? 'BUSINESS' : `Sucursal ${branches.find(branch => String(branch.id) === String(box.branch_id))?.name || box.branch_id}`} · ${box.name}`,
            })),
          ]}
          value={filters.boxId}
          onChange={boxId => setFilters(current => ({ ...current, boxId }))}
          filterable
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control treasury-movement-filter-method">
        <span className="filter-toolbar-control-label">Método</span>
        <CustomCombobox
          options={[{ value: '', label: 'Todos' }, ...TREASURY_METHODS]}
          value={filters.method}
          onChange={method => setFilters(current => ({ ...current, method }))}
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control treasury-movement-filter-type">
        <span className="filter-toolbar-control-label">Tipo</span>
        <CustomCombobox
          options={[{ value: '', label: 'Todos' }, ...movementTypeOptions]}
          value={filters.type}
          onChange={type => setFilters(current => ({ ...current, type }))}
          filterable
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control treasury-movement-filter-direction">
        <span className="filter-toolbar-control-label">Dirección</span>
        <CustomCombobox
          options={[
            { value: '', label: 'Todas' },
            { value: 'in', label: 'Ingreso' },
            { value: 'out', label: 'Egreso' },
          ]}
          value={filters.direction}
          onChange={direction => setFilters(current => ({ ...current, direction }))}
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control compact-page-period treasury-movement-filter-period">
        <span className="filter-toolbar-control-label">Período</span>
        <TreasuryPeriodFilter value={period.period} onChange={setPeriod} />
      </div>
      {access.can('create') && (
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={14} />}
            onClick={openMovementModal}
          >
            Nuevo movimiento
          </IconTextButton>
        </ButtonGroup>
      )}
    </div>
  );

  if (!access.can('read') && !access.isLoading) {
    return <TreasuryAccessNotice title="Movimientos de Tesorería" loading={false} />;
  }

  return (
    <TreasuryPageFrame
      title={activeTab === 'transfers' ? 'Transferencias de Tesorería' : 'Movimientos de Tesorería'}
      subtitle={activeTab === 'transfers'
        ? 'Transferencias entre cajas centrales del mismo negocio.'
        : 'Ingresos, egresos y retiros de cajas centrales.'}
      loading={access.isLoading || (activeTab === 'movements' && loading)}
      loadingContent={(
        <TableSkeleton
          rows={6}
          columns={activeTab === 'movements' ? columns.length : 7}
          title={activeTab === 'transfers' ? 'Transferencias' : 'Movimientos de Tesorería'}
          subtitle={activeTab === 'transfers' ? 'Cargando transferencias' : 'Cargando movimientos'}
          showSearch={activeTab === 'transfers'}
        />
      )}
      showLoadingContentOnRefresh
      error={activeTab === 'movements' ? error : ''}
      onRetry={() => {
        if (activeTab === 'transfers') {
          setTransferReloadKey(key => key + 1);
        }
        else loadMovements();
      }}
    >
      <SectionTabs
        items={[
          { id: 'movements', label: 'Movimientos' },
          ...(!access.isCashier ? [{ id: 'transfers', label: 'Transferencias' }] : []),
        ]}
        activeKey={activeTab}
        onChange={tab => {
          setSearchParams(tab === 'transfers' ? { tab: 'transfers' } : {}, { replace: true });
          if (tab === 'movements') setLoading(true);
          setShowModal(false);
          setError('');
        }}
        ariaLabel="Movimientos y transferencias"
        idPrefix="treasury-cash-flow"
      />
      <div
        role="tabpanel"
        id="treasury-cash-flow-panel"
        aria-labelledby={`treasury-cash-flow-tab-${activeTab}`}
      >
        {activeTab === 'transfers' ? (
          <TreasuryTransfersPage key={transferReloadKey} embedded />
        ) : (
          <>
            <Table
              data={visibleMovements}
              columns={columns}
              keyField="id"
              title="Movimientos de Tesorería"
              subtitle={`${visibleMovements.length} movimientos`}
              toolbar={filterToolbar}
              loading={loading}
              searchable={false}
              emptyMessage="No hay movimientos para los filtros seleccionados."
              className="compact-page-table treasury-movements-table"
            />

            <Modal
              isOpen={showModal}
              onClose={() => setShowModal(false)}
              title="Nuevo movimiento"
              size="md"
              className="inventory-product-modal"
              closeOnOverlayClick={false}
              footer={(
                <ButtonGroup>
                  <IconTextButton
                    variant=""
                    icon={<FiX size={14} />}
                    onClick={() => setShowModal(false)}
                    disabled={saving}
                  >
                    Cancelar
                  </IconTextButton>
                  <IconTextButton
                    type="submit"
                    form="treasury-movement-form"
                    variant="success"
                    loading={saving}
                    disabled={saving || !boxesAccess.can('read') || !boxes.length}
                  >
                    Registrar movimiento
                  </IconTextButton>
                </ButtonGroup>
              )}
            >
              {!boxesAccess.can('read') || !boxes.length ? (
                <div className="alert alert-warning" role="alert">
                  Para registrar movimientos necesita una caja accesible
                </div>
              ) : (
                <form
                  id="treasury-movement-form"
                  onSubmit={submitMovement}
                  className="product-modal-form"
                >
                  <div className="form-grid">
                    <div className="product-modal-grid-3 treasury-movement-source-grid">
                      <TreasuryFormField label="Caja">
                        <CustomCombobox
                          size="sm"
                          options={boxes.filter(box => box.is_active).map(box => ({
                            value: String(box.id),
                            label: `${box.scope_type === 'business' ? 'BUSINESS' : `Sucursal ${branches.find(branch => String(branch.id) === String(box.branch_id))?.name || box.branch_id}`} · ${box.name}`,
                          }))}
                          value={form.boxId}
                          onChange={boxId => setForm(current => ({ ...current, boxId }))}
                          placeholder="Seleccionar caja"
                        />
                      </TreasuryFormField>
                      <TreasuryFormField label="Tipo">
                        <CustomCombobox
                          size="sm"
                          options={manualMovementTypeOptions}
                          value={form.movementType}
                          onChange={movementType => setForm(current => ({
                            ...current,
                            movementType,
                            direction: ['manual_expense', 'expense', 'withdrawal'].includes(movementType)
                              ? 'out'
                              : 'in',
                          }))}
                          filterable={false}
                        />
                      </TreasuryFormField>
                      <TreasuryFormField label="Método">
                        <CustomCombobox
                          size="sm"
                          options={TREASURY_METHODS}
                          value={form.paymentMethod}
                          onChange={paymentMethod => setForm(current => ({ ...current, paymentMethod }))}
                          filterable={false}
                        />
                      </TreasuryFormField>
                    </div>
                    <div className="modal-grid-2">
                      <Input
                        label="Monto"
                        type="money"
                        inputMode="numeric"
                        required
                        size="sm"
                        value={form.amount}
                        onChange={amount => setForm(current => ({
                          ...current,
                          amount: formatCentsInput(amount),
                        }))}
                      />
                      <Input
                        label="Referencia"
                        size="sm"
                        value={form.referenceNumber}
                        onChange={referenceNumber => setForm(current => ({ ...current, referenceNumber }))}
                      />
                    </div>
                    {form.movementType === 'withdrawal' && (
                      <TreasuryFormField label="Subtipo de retiro">
                        <CustomCombobox
                          size="sm"
                          options={[
                            { value: 'owner_withdrawal', label: 'Retiro del dueño' },
                            { value: 'bank_deposit', label: 'Depósito bancario' },
                          ]}
                          value={form.withdrawalSubtype}
                          onChange={withdrawalSubtype => setForm(current => ({ ...current, withdrawalSubtype }))}
                          filterable={false}
                        />
                      </TreasuryFormField>
                    )}
                    <Input
                      label="Notas"
                      size="sm"
                      value={form.notes}
                      onChange={notes => setForm(current => ({ ...current, notes }))}
                    />
                  </div>
                </form>
              )}
            </Modal>
          </>
        )}
      </div>
    </TreasuryPageFrame>
  );
}
