import React, { useCallback, useEffect, useState } from 'react';
import { useAlert } from '../../../context/ConfirmContext';
import { FiPlus, FiX } from 'react-icons/fi';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import CustomCombobox from '../../../components/General/CustomCombobox';
import Input from '../../../components/General/Input';
import Modal from '../../../components/General/Modal';
import SearchInput from '../../../components/General/SearchInput';
import Table from '../../../components/General/Table';
import TableSkeleton from '../../../components/General/TableSkeleton';
import { useSession } from '../../../context/SessionContext';
import { useTreasuryPermissions } from '../../../hooks/useTreasuryPermissions';
import { formatCentsInput } from '../../../utils/amountInput';
import { createIdempotencyKey } from '../../../utils/idempotencyKey';
import {
  TreasuryAccessNotice,
  TreasuryFormField,
  TreasuryPageFrame,
} from './TreasuryPageFrame';
import TreasuryPeriodFilter, { getTreasuryDateRange } from './TreasuryPeriodFilter';
import {
  formatTreasuryMoney,
  treasuryErrorMessage,
  treasuryQuery,
  treasuryRequest,
  TREASURY_METHODS,
} from './treasuryApi';

const initialTransferForm = {
  sourceBoxId: '',
  destinationBoxId: '',
  paymentMethod: 'cash',
  amount: '',
  idempotencyKey: '',
};

export default function TreasuryTransfersPage({ embedded = false }) {
  const access = useTreasuryPermissions('treasury.movements');
  const boxesAccess = useTreasuryPermissions('treasury.boxes');
  const { branches = [], activeBranchId, user } = useSession();
  const [boxes, setBoxes] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [period, setPeriod] = useState(() => ({
    period: 'month',
    ...getTreasuryDateRange('month'),
  }));
  const [filters, setFilters] = useState({ boxId: '', method: '' });
  const [form, setForm] = useState(initialTransferForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const alert = useAlert();
  const isOwnerOrAdmin = access.isOwner || access.isAdministrator;
  const branchId = String(activeBranchId || user?.branchId || '');

  const loadBoxes = useCallback(async () => {
    if (!boxesAccess.can('read') || access.isCashier) return;
    try {
      const data = await treasuryRequest(access.isBusinessWide
        ? '/boxes'
        : `/boxes?scope=branch${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ''}`);
      let available = data.boxes || [];
      if (!access.isBusinessWide && !access.isCashier) {
        try {
          const businessData = await treasuryRequest('/boxes?scope=business');
          available = [...available, ...(businessData.boxes || [])];
        } catch (boxError) {
          if (boxError.status !== 403) throw boxError;
        }
      }
      setBoxes(available.filter(box => box.is_active));
    } catch (loadError) {
      setError(treasuryErrorMessage(loadError));
    }
  }, [access, boxesAccess, branchId]);

  const loadTransfers = useCallback(async () => {
    if (!access.can('read') || access.isCashier) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const query = treasuryQuery({ from: period.from, to: period.to, limit: 200, offset: 0 });
      const data = await treasuryRequest(`/transfers${query}`);
      setTransfers(Array.isArray(data.transfers) ? data.transfers : []);
    } catch (loadError) {
      setError(treasuryErrorMessage(loadError));
      setTransfers([]);
    } finally {
      setLoading(false);
    }
  }, [access, period]);

  useEffect(() => { loadBoxes(); }, [loadBoxes]);
  useEffect(() => { loadTransfers(); }, [loadTransfers]);

  const submit = async event => {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      await alert.error('Ingrese un monto mayor que cero.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const data = await treasuryRequest('/transfers', {
        method: 'POST',
        body: JSON.stringify({
          sourceBoxId: form.sourceBoxId,
          destinationBoxId: form.destinationBoxId,
          paymentMethod: form.paymentMethod,
          amount,
          idempotencyKey: form.idempotencyKey,
        }),
      });
      setShowModal(false);
      setForm(initialTransferForm);
      await loadTransfers();
      await alert.success(`Transferencia ${data.transferId} registrada${data.idempotent ? ' (ya estaba registrada)' : ''}.`);
    } catch (saveError) {
      await alert.error(treasuryErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const openTransferModal = () => {
    setForm({ ...initialTransferForm, idempotencyKey: createIdempotencyKey() });
    setShowModal(true);
  };

  const getBoxLabel = boxId => {
    const box = boxes.find(item => String(item.id) === String(boxId));
    const branch = branches.find(item => String(item.id) === String(box?.branch_id));
    return box
      ? `${box.scope_type === 'business' ? 'BUSINESS' : `Sucursal ${branch?.name || box.branch_id}`} · ${box.name}`
      : boxId || '—';
  };

  const visibleTransfers = transfers.filter(transfer => {
    if (filters.boxId && ![transfer.source_box_id, transfer.destination_box_id]
      .some(boxId => String(boxId) === filters.boxId)) return false;
    if (filters.method && transfer.payment_method !== filters.method) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [
      transfer.id,
      transfer.created_at,
      getBoxLabel(transfer.source_box_id),
      getBoxLabel(transfer.destination_box_id),
      transfer.payment_method,
      transfer.amount,
      transfer.status,
    ].some(value => String(value || '').toLowerCase().includes(term));
  });

  const columns = [
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: transfer => transfer.created_at
        ? new Date(transfer.created_at).toLocaleString('es-EC')
        : '—',
    },
    { accessor: 'id', label: 'Transferencia' },
    { accessor: 'source_box_id', label: 'Origen', render: transfer => getBoxLabel(transfer.source_box_id) },
    { accessor: 'destination_box_id', label: 'Destino', render: transfer => getBoxLabel(transfer.destination_box_id) },
    {
      accessor: 'payment_method',
      label: 'Método',
      render: transfer => TREASURY_METHODS.find(method => method.value === transfer.payment_method)?.label || '—',
    },
    { accessor: 'amount', label: 'Monto', render: transfer => formatTreasuryMoney(transfer.amount) },
    { accessor: 'status', label: 'Estado', render: transfer => transfer.status || 'Completada' },
  ];

  const filterToolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control compact-page-search-control">
        <span className="filter-toolbar-control-label">Buscar transferencias</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          onClear={() => setSearch('')}
          placeholder="Buscar por caja, referencia o estado..."
          size="sm"
          className="compact-page-search"
          autoFocus={false}
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control compact-page-period">
        <span className="filter-toolbar-control-label">Período</span>
        <TreasuryPeriodFilter value={period.period} onChange={setPeriod} />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Caja</span>
        <CustomCombobox
          forceDropup={false}
          options={[
            { value: '', label: 'Todas' },
            ...boxes.map(box => ({ value: String(box.id), label: getBoxLabel(box.id) })),
          ]}
          value={filters.boxId}
          onChange={boxId => setFilters(current => ({ ...current, boxId }))}
          filterable
          size="sm"
          className="compact-page-filter"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Método</span>
        <CustomCombobox
          forceDropup={false}
          options={[{ value: '', label: 'Todos' }, ...TREASURY_METHODS]}
          value={filters.method}
          onChange={method => setFilters(current => ({ ...current, method }))}
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </div>
      {access.can('create') && isOwnerOrAdmin && (
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={14} />}
            onClick={openTransferModal}
          >
            Nueva transferencia
          </IconTextButton>
        </ButtonGroup>
      )}
    </div>
  );

  if (access.isCashier && !access.isLoading) {
    if (embedded) {
      return (
        <div className="alert alert-error" role="alert">
          El rol cajero no tiene acceso a transferencias.
        </div>
      );
    }
    return <TreasuryAccessNotice
      title="Transferencias de Tesorería"
      loading={false}
      message="El rol cajero no tiene acceso a transferencias."
    />;
  }
  if (!access.can('read') && !access.isLoading) {
    if (embedded) {
      return (
        <div className="alert alert-error" role="alert">
          No tiene permiso Ver para transferencias de Tesorería.
        </div>
      );
    }
    return <TreasuryAccessNotice title="Transferencias de Tesorería" loading={false} />;
  }

  const content = (
    <>
      {!loading && access.can('create') && !isOwnerOrAdmin && (
        <div className="alert alert-info" role="note">
          El API actual limita la creación de transferencias a owner/admin.
        </div>
      )}
      {!loading && !access.can('create') && (
        <div className="alert alert-info" role="note">
          La creación requiere treasury.movements:create.
        </div>
      )}
      {loading ? (
        <TableSkeleton
          rows={6}
          columns={columns.length}
          title="Transferencias"
          subtitle="Cargando transferencias"
          showSearch
        />
      ) : (
        <>
          <Table
            data={visibleTransfers}
            columns={columns}
            keyField="id"
            title="Transferencias"
            subtitle={`${visibleTransfers.length} transferencias`}
            toolbar={filterToolbar}
            searchable={false}
            emptyMessage="No hay transferencias para el período."
            className="compact-page-table treasury-transfers-table"
          />
          <p className="text-muted">
            La anulación del par completo de una transferencia está prevista para una fase posterior.
          </p>
        </>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Nueva transferencia"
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
              form="treasury-transfer-form"
              variant="success"
              loading={saving}
              disabled={saving || boxes.length < 2 || !form.sourceBoxId || !form.destinationBoxId ||
                form.sourceBoxId === form.destinationBoxId}
            >
              Transferir
            </IconTextButton>
          </ButtonGroup>
        )}
      >
        {!boxesAccess.can('read') || boxes.length < 2 ? (
          <div className="alert alert-warning" role="alert">
            Se requieren al menos dos cajas activas y permiso treasury.boxes:read.
          </div>
        ) : (
          <form
            id="treasury-transfer-form"
            onSubmit={submit}
            className="product-modal-form"
          >
            <div className="form-grid">
              <div className="modal-grid-2">
                <TreasuryFormField label="Caja de origen">
                  <CustomCombobox
                    forceDropup={false}
                    size="sm"
                    options={boxes.map(box => ({
                      value: String(box.id),
                      label: getBoxLabel(box.id),
                    }))}
                    value={form.sourceBoxId}
                    onChange={sourceBoxId => setForm(current => ({
                      ...current,
                      sourceBoxId,
                      destinationBoxId: current.destinationBoxId === sourceBoxId
                        ? ''
                        : current.destinationBoxId,
                    }))}
                    placeholder="Seleccionar caja"
                  />
                </TreasuryFormField>
                <TreasuryFormField label="Caja de destino">
                  <CustomCombobox
                    forceDropup={false}
                    size="sm"
                    options={boxes.filter(box => String(box.id) !== form.sourceBoxId).map(box => ({
                      value: String(box.id),
                      label: getBoxLabel(box.id),
                    }))}
                    value={form.destinationBoxId}
                    onChange={destinationBoxId => setForm(current => ({ ...current, destinationBoxId }))}
                    placeholder="Seleccionar caja"
                  />
                </TreasuryFormField>
              </div>
              <div className="product-modal-grid-3 treasury-transfer-amount-grid">
                <div className="input-container input-sm">
                  <label className="input-label">Método</label>
                  <CustomCombobox
                    forceDropup={false}
                    size="sm"
                    options={TREASURY_METHODS}
                    value={form.paymentMethod}
                    onChange={paymentMethod => setForm(current => ({ ...current, paymentMethod }))}
                    filterable={false}
                    ariaLabel="Método"
                  />
                </div>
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
                  label="Clave"
                  size="sm"
                  value={form.idempotencyKey}
                  readOnly
                />
              </div>
            </div>
          </form>
        )}
      </Modal>
    </>
  );

  if (embedded) {
    return (
      <>
        {error && (
          <div className="alert alert-error" role="alert">
            {error}{' '}
            <IconTextButton
              variant=""
              size="sm"
              onClick={loadTransfers}
              loading={loading}
            >
              Reintentar
            </IconTextButton>
          </div>
        )}
        {content}
      </>
    );
  }

  return (
    <TreasuryPageFrame
      title="Transferencias"
      subtitle="Movimientos entre dos cajas centrales del mismo negocio."
      loading={access.isLoading || loading}
      loadingContent={(
        <TableSkeleton
          rows={6}
          columns={columns.length}
          title="Transferencias"
          subtitle="Cargando transferencias"
          showSearch={true}
        />
      )}
      showLoadingContentOnRefresh
      error={error}
      onRetry={loadTransfers}
    >
      {content}
    </TreasuryPageFrame>
  );
}
