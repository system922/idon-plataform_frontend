import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../../../context/SessionContext';
import { useAlert, useConfirm } from '../../../context/ConfirmContext';
import {
  FiChevronDown,
  FiChevronUp,
  FiEye,
  FiPlus,
  FiSlash,
  FiX,
} from 'react-icons/fi';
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
import TreasuryPeriodFilter from './TreasuryPeriodFilter';
import TreasuryTransfersPage from './TreasuryTransfersPage';
import './TreasuryMovementsPage.css';
import { formatCentsInput } from '../../../utils/amountInput';
import {
  formatTreasuryMoney,
  groupTreasuryMovements,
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
  const [selectedBox, setSelectedBox] = useState(null);
  const [expandedMovementId, setExpandedMovementId] = useState('');
  const [form, setForm] = useState(initialMovement);
  const [showModal, setShowModal] = useState(false);
  const [period, setPeriod] = useState({ period: 'all', from: null, to: null });
  const [filters, setFilters] = useState({
    method: '',
    type: '',
    direction: '',
  });
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequestId = useRef(0);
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
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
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
      setSelectedBox(current => current
        ? allBoxes.find(box => String(box.id) === String(current.id)) || null
        : null);
    } catch (loadError) {
      setError(treasuryErrorMessage(loadError));
      setBoxes([]);
    } finally {
      setLoading(false);
    }
  }, [access, activeTab, boxesAccess, branchId]);

  const loadMovements = useCallback(async () => {
    const requestId = ++detailRequestId.current;
    if (activeTab !== 'movements' || !selectedBox) {
      setMovements([]);
      setDetailLoading(false);
      setDetailError('');
      return;
    }
    if (!access.can('read')) return;
    setDetailLoading(true);
    setDetailError('');
    try {
      const allMovements = [];
      let offset = 0;
      while (true) {
        const params = treasuryQuery({
          boxId: selectedBox.id,
          method: filters.method,
          type: filters.type,
          from: period.from,
          to: period.to,
          limit: 500,
          offset,
        });
        const data = await treasuryRequest(`/movements${params}`);
        const page = Array.isArray(data.movements) ? data.movements : [];
        allMovements.push(...page);
        if (page.length < 500) break;
        offset += page.length;
      }
      if (requestId === detailRequestId.current) setMovements(allMovements);
    } catch (loadError) {
      if (requestId === detailRequestId.current) {
        setDetailError(treasuryErrorMessage(loadError));
        setMovements([]);
      }
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false);
    }
  }, [
    access,
    activeTab,
    filters.method,
    filters.type,
    period.from,
    period.to,
    selectedBox,
  ]);

  useEffect(() => {
    loadBoxes();
  }, [loadBoxes]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  const visibleMovements = useMemo(() => movements.filter(movement =>
    !filters.direction || movement.direction === filters.direction
  ), [filters.direction, movements]);
  const groupedMovements = useMemo(
    () => groupTreasuryMovements(visibleMovements),
    [visibleMovements]
  );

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
      await loadBoxes();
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
      await loadBoxes();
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

  const getBoxLocation = useCallback(box => {
    const branch = branches.find(item => String(item.id) === String(box.branch_id));
    return box.scope_type === 'business'
      ? 'Caja central BUSINESS'
      : `Sucursal ${branch?.name || box.branch_id}`;
  }, [branches]);

  const methodLabel = useCallback(value =>
    TREASURY_METHODS.find(method => method.value === value)?.label || value || '—', []);

  const boxColumns = [
    {
      accessor: 'name',
      label: 'Caja',
      render: box => <strong>{box.name}</strong>,
    },
    {
      accessor: 'description',
      label: 'Descripción',
      render: box => `${getBoxLocation(box)} · ${box.code}`,
    },
    {
      accessor: 'current_balance',
      label: 'Saldo acumulado total',
      align: 'right',
      render: box => formatTreasuryMoney(box.current_balance),
    },
    {
      accessor: 'id',
      label: 'Acciones',
      searchable: false,
      render: box => (
        <IconTextButton
          variant="blue"
          size="sm"
          icon={<FiEye size={14} />}
          onClick={() => {
            setExpandedMovementId('');
            setSelectedBox(box);
          }}
        >
          Ver detalle
        </IconTextButton>
      ),
    },
  ];

  const movementColumns = [
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: group => group.created_at
        ? new Date(group.created_at).toLocaleString('es-EC')
        : '—',
    },
    {
      accessor: 'box_name',
      label: 'Caja',
      render: group => selectedBox
        ? `${selectedBox.name} · ${getBoxLocation(selectedBox)}`
        : '—',
    },
    {
      accessor: 'user_name',
      label: 'Usuario',
      render: group => group.user_name || 'Usuario no disponible',
    },
    {
      accessor: 'amount',
      label: 'Monto',
      align: 'right',
      render: group => formatTreasuryMoney(group.amount),
    },
    {
      accessor: 'id',
      label: 'Detalle',
      searchable: false,
      render: group => {
        const expanded = expandedMovementId === group.id;
        return (
          <IconTextButton
            variant="blue"
            size="sm"
            icon={expanded
              ? <FiChevronUp size={14} />
              : <FiChevronDown size={14} />}
            aria-expanded={expanded}
            onClick={() => setExpandedMovementId(expanded ? '' : group.id)}
          >
            {expanded ? 'Ocultar detalle' : 'Ver detalle'}
          </IconTextButton>
        );
      },
    },
  ];

  const renderGroupedMovementRow = (group, _index, visibleColumns) => {
    const expanded = expandedMovementId === group.id;
    return (
      <React.Fragment key={group.id}>
        <tr className="table-row">
          {visibleColumns.map((column, columnIndex) => (
            <td
              key={column.accessor || columnIndex}
              className={`table-cell ${column.align ? `text-${column.align}` : ''}`}
              data-label={column.label}
            >
              {column.render ? column.render(group) : group[column.accessor]}
            </td>
          ))}
        </tr>
        {expanded && (
          <tr className="treasury-movement-expanded-row" key={`${group.id}-details`}>
            <td
              colSpan={visibleColumns.length}
              className="table-cell treasury-movement-expanded-cell"
              data-label="Detalle"
            >
              <div className="treasury-movement-accordion">
                <strong>
                  {group.isClosing ? 'Métodos incluidos en el cierre' : 'Detalle del movimiento'}
                </strong>
                <div className="treasury-movement-breakdown">
                  {group.items.map(movement => (
                    <div className="treasury-movement-breakdown-row" key={movement.id}>
                      <div className="treasury-movement-breakdown-cell" data-label="Método">
                        {methodLabel(movement.payment_method)}
                      </div>
                      <div className="treasury-movement-breakdown-cell" data-label="Tipo">
                        {movementTypeOptions.find(type =>
                          type.value === movement.movement_type
                        )?.label || movement.movement_type || '—'}
                      </div>
                      <div className="treasury-movement-breakdown-cell" data-label="Dirección">
                        {movement.direction === 'in' ? 'Ingreso' : 'Egreso'}
                      </div>
                      <div className="treasury-movement-breakdown-cell treasury-movement-breakdown-amount" data-label="Monto">
                        {formatTreasuryMoney(movement.amount)}
                      </div>
                      <div className="treasury-movement-breakdown-cell" data-label="Referencia">
                        {movement.reference_number || movement.notes || '—'}
                      </div>
                      <div className="treasury-movement-breakdown-actions" data-label="Acciones">
                        {movement.status === 'posted' && access.can('update') ? (
                          <IconTextButton
                            variant="danger"
                            size="sm"
                            icon={<FiSlash size={14} />}
                            onClick={() => voidMovement(movement)}
                          >
                            Anular
                          </IconTextButton>
                        ) : '—'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };

  const detailFilterToolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar treasury-movements-toolbar">
      <span className="filter-toolbar-intro">Filtrar por:</span>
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
        <TreasuryPeriodFilter
          value={period.period}
          onChange={nextPeriod => setPeriod(
            nextPeriod.period === 'all'
              ? { period: 'all', from: null, to: null }
              : nextPeriod
          )}
        />
      </div>
    </div>
  );

  const summaryToolbar = access.can('create') ? (
    <div className="compact-page-toolbar treasury-movements-summary-toolbar">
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
    </div>
  ) : null;

  if (!access.can('read') && !access.isLoading) {
    return <TreasuryAccessNotice title="Movimientos de Tesorería" loading={false} />;
  }

  return (
    <TreasuryPageFrame
      title={activeTab === 'transfers' ? 'Transferencias de Tesorería' : 'Movimientos de Tesorería'}
      subtitle={activeTab === 'transfers'
        ? 'Transferencias entre cajas centrales del mismo negocio.'
        : 'Saldo acumulado y registro cronológico de cada caja.'}
      loading={access.isLoading || (activeTab === 'movements' && loading)}
      loadingContent={(
        <TableSkeleton
          rows={6}
          columns={activeTab === 'movements' ? boxColumns.length : 7}
          title={activeTab === 'transfers' ? 'Transferencias' : 'Cajas de Tesorería'}
          subtitle={activeTab === 'transfers' ? 'Cargando transferencias' : 'Cargando cajas'}
          showSearch={activeTab === 'transfers'}
        />
      )}
      showLoadingContentOnRefresh
      error={activeTab === 'movements' ? error : ''}
      onRetry={() => {
        if (activeTab === 'transfers') {
          setTransferReloadKey(key => key + 1);
        } else {
          loadBoxes();
        }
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
          setSelectedBox(null);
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
              data={boxes}
              columns={boxColumns}
              keyField="id"
              className="compact-page-table treasury-movements-table treasury-box-summary-table"
              title="Cajas de Tesorería"
              subtitle={`${boxes.length} ${boxes.length === 1 ? 'caja registrada' : 'cajas registradas'}`}
              toolbar={summaryToolbar}
              loading={loading}
              searchable={false}
              pagination
              emptyMessage="No hay cajas accesibles para mostrar."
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

            <Modal
              isOpen={Boolean(selectedBox)}
              onClose={() => {
                setSelectedBox(null);
                setExpandedMovementId('');
              }}
              title={`Movimientos de ${selectedBox?.name || 'caja'}`}
              subtitle={selectedBox ? `${getBoxLocation(selectedBox)} · Saldo acumulado: ${formatTreasuryMoney(selectedBox.current_balance)}` : ''}
              size="lg"
              className="treasury-movement-detail-modal"
              footer={(
                <ButtonGroup>
                  <IconTextButton variant="" size="sm" onClick={() => setSelectedBox(null)}>
                    Cerrar
                  </IconTextButton>
                </ButtonGroup>
              )}
            >
              <Table
                data={groupedMovements}
                columns={movementColumns}
                keyField="id"
                renderRow={renderGroupedMovementRow}
                title="Registro de movimientos"
                subtitle={`${groupedMovements.length} ${groupedMovements.length === 1 ? 'registro' : 'registros'}`}
                toolbar={detailFilterToolbar}
                loading={detailLoading}
                error={detailError}
                onRetry={loadMovements}
                searchable={false}
                pagination
                emptyMessage="Esta caja no tiene movimientos para los filtros seleccionados."
                className="compact-page-table treasury-movements-table"
              />
            </Modal>
          </>
        )}
      </div>
    </TreasuryPageFrame>
  );
}
