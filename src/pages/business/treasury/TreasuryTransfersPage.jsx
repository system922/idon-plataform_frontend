import React, { useCallback, useEffect, useState } from 'react';
import { useAlert } from '../../../context/ConfirmContext';
import {
  FiChevronDown,
  FiChevronUp,
  FiPlus,
  FiX,
} from 'react-icons/fi';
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
  formatTreasuryTransferStatus,
  treasuryErrorMessage,
  treasuryQuery,
  treasuryRequest,
  TREASURY_METHODS,
} from './treasuryApi';

const initialTransferForm = {
  sourceBoxId: '',
  destinationBoxId: '',
  methods: [{ paymentMethod: 'cash', amount: '' }],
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
  const [sourceBalance, setSourceBalance] = useState(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError] = useState('');
  const [expandedTransferId, setExpandedTransferId] = useState('');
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

  useEffect(() => {
    let active = true;
    const sourceBox = boxes.find(box => String(box.id) === form.sourceBoxId);
    if (!showModal || !sourceBox) {
      setSourceBalance(null);
      setBalanceLoading(false);
      setBalanceError('');
      return () => { active = false; };
    }

    const loadSourceBalance = async () => {
      setBalanceLoading(true);
      setBalanceError('');
      try {
        const balance = await treasuryRequest(
          `/balance${treasuryQuery({ boxId: sourceBox.id })}`
        );
        if (active) setSourceBalance(balance);
      } catch (loadError) {
        if (active) {
          setSourceBalance(null);
          setBalanceError(treasuryErrorMessage(loadError));
        }
      } finally {
        if (active) setBalanceLoading(false);
      }
    };

    loadSourceBalance();
    return () => { active = false; };
  }, [boxes, form.sourceBoxId, showModal]);

  const submit = async event => {
    event.preventDefault();
    const methods = form.methods.map(line => ({
      paymentMethod: line.paymentMethod,
      amount: Number(line.amount),
    }));
    if (methods.some(method =>
      !Number.isFinite(method.amount) ||
      method.amount <= 0 ||
      Math.abs(method.amount * 100 - Math.round(method.amount * 100)) > 1e-8
    )) {
      await alert.error('Ingrese un monto válido mayor que cero para cada método.');
      return;
    }
    if (!sourceBalance) {
      await alert.error(balanceError || 'No se pudo consultar el saldo disponible de la caja de origen.');
      return;
    }
    for (const method of methods) {
      const available = Number(sourceBalance.byMethod?.[method.paymentMethod]?.balance) || 0;
      if (method.amount > available + 1e-8) {
        const label = TREASURY_METHODS.find(item =>
          item.value === method.paymentMethod
        )?.label || method.paymentMethod;
        await alert.error(
          `El monto de ${label} supera el saldo disponible (${formatTreasuryMoney(available)}).`
        );
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      const data = await treasuryRequest('/transfers', {
        method: 'POST',
        body: JSON.stringify({
          sourceBoxId: form.sourceBoxId,
          destinationBoxId: form.destinationBoxId,
          methods,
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
    setSourceBalance(null);
    setBalanceError('');
    setShowModal(true);
  };

  const addTransferMethod = () => {
    setForm(current => {
      const availableMethods = TREASURY_METHODS.filter(method =>
        !current.methods.some(line => line.paymentMethod === method.value)
      );
      const nextMethod = availableMethods.find(method =>
        Number(sourceBalance?.byMethod?.[method.value]?.balance) > 0
      ) || availableMethods[0];
      return nextMethod
        ? {
          ...current,
          methods: [
            ...current.methods,
            { paymentMethod: nextMethod.value, amount: '' },
          ],
        }
        : current;
    });
  };

  const removeTransferMethod = index => {
    setForm(current => current.methods.length <= 1
      ? current
      : {
        ...current,
        methods: current.methods.filter((_, methodIndex) => methodIndex !== index),
      });
  };

  const getBoxLabel = boxId => {
    const box = boxes.find(item => String(item.id) === String(boxId));
    const branch = branches.find(item => String(item.id) === String(box?.branch_id));
    return box
      ? `${box.scope_type === 'business' ? 'BUSINESS' : `Sucursal ${branch?.name || box.branch_id}`} · ${box.name}`
      : boxId || '—';
  };

  const getTransferMethods = transfer => (
    Array.isArray(transfer.methods) && transfer.methods.length
      ? transfer.methods
      : [{ payment_method: transfer.payment_method, amount: transfer.amount }]
  );
  const getMethodLabel = method =>
    TREASURY_METHODS.find(item =>
      item.value === (method.payment_method || method.paymentMethod)
    )?.label || method.payment_method || method.paymentMethod || '—';

  const transferTotal = Math.round(form.methods.reduce(
    (total, method) => total + Math.round((Number(method.amount) || 0) * 100),
    0
  )) / 100;

  const visibleTransfers = transfers.filter(transfer => {
    if (filters.boxId && ![transfer.source_box_id, transfer.destination_box_id]
      .some(boxId => String(boxId) === filters.boxId)) return false;
    const methods = getTransferMethods(transfer);
    if (filters.method && !methods.some(method =>
      (method.payment_method || method.paymentMethod) === filters.method
    )) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [
      transfer.id,
      transfer.created_at,
      getBoxLabel(transfer.source_box_id),
      getBoxLabel(transfer.destination_box_id),
      methods.map(getMethodLabel).join(' '),
      transfer.amount,
      transfer.status,
      formatTreasuryTransferStatus(transfer.status),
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
      accessor: 'methods',
      label: 'Métodos',
      render: transfer => getTransferMethods(transfer).map(getMethodLabel).join(' + '),
    },
    { accessor: 'amount', label: 'Monto', render: transfer => formatTreasuryMoney(transfer.amount) },
    {
      accessor: 'status',
      label: 'Estado',
      render: transfer => formatTreasuryTransferStatus(transfer.status),
    },
    {
      accessor: 'details',
      label: 'Detalle',
      searchable: false,
      render: transfer => {
        const expanded = expandedTransferId === transfer.id;
        return (
          <IconTextButton
            variant="blue"
            size="sm"
            icon={expanded
              ? <FiChevronUp size={14} />
              : <FiChevronDown size={14} />}
            aria-expanded={expanded}
            onClick={() => setExpandedTransferId(expanded ? '' : transfer.id)}
          >
            {expanded ? 'Ocultar' : 'Ver métodos'}
          </IconTextButton>
        );
      },
    },
  ];

  const renderTransferRow = (transfer, _index, visibleColumns) => {
    const expanded = expandedTransferId === transfer.id;
    return (
      <React.Fragment key={transfer.id}>
        <tr className="table-row">
          {visibleColumns.map((column, columnIndex) => (
            <td
              key={column.accessor || columnIndex}
              className={`table-cell ${column.align ? `text-${column.align}` : ''}`}
              data-label={column.label}
            >
              {column.render ? column.render(transfer) : transfer[column.accessor]}
            </td>
          ))}
        </tr>
        {expanded && (
          <tr className="treasury-movement-expanded-row" key={`${transfer.id}-methods`}>
            <td
              colSpan={visibleColumns.length}
              className="table-cell treasury-movement-expanded-cell"
              data-label="Detalle"
            >
              <div className="treasury-movement-accordion">
                <strong>Métodos e importes de la transferencia</strong>
                <div className="treasury-transfer-method-breakdown">
                  {getTransferMethods(transfer).map((method, methodIndex) => (
                    <div
                      className="treasury-transfer-method-breakdown-row"
                      key={`${method.payment_method || method.paymentMethod}-${methodIndex}`}
                    >
                      <span>{getMethodLabel(method)}</span>
                      <strong>{formatTreasuryMoney(method.amount)}</strong>
                    </div>
                  ))}
                </div>
                <div className="treasury-transfer-total">
                  <span>Total</span>
                  <strong>{formatTreasuryMoney(transfer.amount)}</strong>
                </div>
              </div>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };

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
            renderRow={renderTransferRow}
            title="Transferencias"
            subtitle={`${visibleTransfers.length} transferencias`}
            toolbar={filterToolbar}
            searchable={false}
            emptyMessage="No hay transferencias para el período."
            className="compact-page-table treasury-movements-table treasury-transfers-table"
          />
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
              disabled={saving || balanceLoading || boxes.length < 2 || !form.sourceBoxId || !form.destinationBoxId ||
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
                    onChange={sourceBoxId => {
                      setSourceBalance(null);
                      setBalanceError('');
                      setForm(current => ({
                        ...current,
                        sourceBoxId,
                        destinationBoxId: current.destinationBoxId === sourceBoxId
                          ? ''
                          : current.destinationBoxId,
                      }));
                    }}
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
              <div className="treasury-transfer-availability" aria-live="polite">
                <div className="treasury-transfer-availability-heading">
                  <strong>Saldo disponible en origen</strong>
                  {balanceLoading ? (
                    <span>Consultando saldo...</span>
                  ) : sourceBalance ? (
                    <span>
                      Total: {formatTreasuryMoney(sourceBalance.totalBalance ?? sourceBalance.total)}
                    </span>
                  ) : (
                    <span>{balanceError || 'Selecciona la caja de origen para consultar el saldo.'}</span>
                  )}
                </div>
                {sourceBalance && (
                  <div className="treasury-transfer-availability-methods">
                    {TREASURY_METHODS.map(method => (
                      <span key={method.value}>
                        {method.label}: {formatTreasuryMoney(
                          sourceBalance.byMethod?.[method.value]?.balance
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="treasury-transfer-methods">
                {form.methods.map((line, index) => {
                  const available = Number(
                    sourceBalance?.byMethod?.[line.paymentMethod]?.balance
                  ) || 0;
                  const options = TREASURY_METHODS.filter(method =>
                    !form.methods.some((otherLine, otherIndex) =>
                      otherIndex !== index &&
                      otherLine.paymentMethod === method.value
                    )
                  );
                  return (
                    <div className="treasury-transfer-method-row" key={line.paymentMethod}>
                      <div className="input-container input-sm">
                        <label className="input-label">Método</label>
                        <CustomCombobox
                          forceDropup={false}
                          size="sm"
                          options={options}
                          value={line.paymentMethod}
                          onChange={paymentMethod => setForm(current => ({
                            ...current,
                            methods: current.methods.map((item, methodIndex) =>
                              methodIndex === index ? { ...item, paymentMethod } : item
                            ),
                          }))}
                          filterable={false}
                          ariaLabel={`Método ${index + 1}`}
                        />
                      </div>
                      <Input
                        label="Monto"
                        type="money"
                        inputMode="numeric"
                        required
                        size="sm"
                        value={line.amount}
                        onChange={amount => setForm(current => ({
                          ...current,
                          methods: current.methods.map((item, methodIndex) =>
                            methodIndex === index
                              ? { ...item, amount: formatCentsInput(amount) }
                              : item
                          ),
                        }))}
                      />
                      <div className="treasury-transfer-method-available">
                        Disponible: {formatTreasuryMoney(available)}
                      </div>
                      {form.methods.length > 1 && (
                        <IconTextButton
                          variant=""
                          size="sm"
                          icon={<FiX size={14} />}
                          ariaLabel={`Quitar método ${index + 1}`}
                          onClick={() => removeTransferMethod(index)}
                        >
                          Quitar
                        </IconTextButton>
                      )}
                    </div>
                  );
                })}
                {form.methods.length < TREASURY_METHODS.length && (
                  <IconTextButton
                    variant="blue"
                    size="sm"
                    icon={<FiPlus size={14} />}
                    onClick={addTransferMethod}
                  >
                    Agregar método
                  </IconTextButton>
                )}
              </div>
              <div className="modal-grid-2 treasury-transfer-total-row">
                <div className="treasury-transfer-total-summary">
                  <span>Total de la transferencia</span>
                  <strong>{formatTreasuryMoney(transferTotal)}</strong>
                </div>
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
