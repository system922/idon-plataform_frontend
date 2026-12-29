import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '../../../context/SessionContext';
import { useAlert } from '../../../context/ConfirmContext';
import { FiEdit2, FiPlus, FiX } from 'react-icons/fi';
import { ButtonGroup, IconButton, IconTextButton } from '../../../components/General/Button';
import CustomCombobox from '../../../components/General/CustomCombobox';
import Input from '../../../components/General/Input';
import Modal from '../../../components/General/Modal';
import ReportLoadingSkeleton from '../../../components/General/ReportLoadingSkeleton';
import SearchInput from '../../../components/General/SearchInput';
import Table from '../../../components/General/Table';
import {
  TreasuryAccessNotice,
  TreasuryPageFrame,
} from './TreasuryPageFrame';
import { useTreasuryPermissions } from '../../../hooks/useTreasuryPermissions';
import {
  formatTreasuryMoney,
  treasuryErrorMessage,
  treasuryRequest,
} from './treasuryApi';
import { formatCentsInput } from '../../../utils/amountInput';
import './TreasuryBoxesPage.css';

const emptyForm = {
  scope: 'branch',
  branchId: '',
  code: '',
  name: '',
  openingDate: '',
  openingBalance: '0.00',
  isActive: true,
};

export default function TreasuryBoxesPage() {
  const access = useTreasuryPermissions('treasury.boxes');
  const { branches = [], activeBranchId, user } = useSession();
  const branchId = String(activeBranchId || user?.branchId || '');
  const [boxes, setBoxes] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ ...emptyForm, branchId });
  const [editingBox, setEditingBox] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const alert = useAlert();

  const branchOptions = useMemo(() => {
    if (!access.isBusinessWide) {
      const branch = branches.find(item => String(item.id) === branchId);
      return branch ? [branch] : [];
    }
    return branches;
  }, [access.isBusinessWide, branchId, branches]);

  const visibleBoxes = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return boxes;
    return boxes.filter(box => {
      const branchName = box.scope_type === 'business'
        ? 'business'
        : branches.find(branch => String(branch.id) === String(box.branch_id))?.name ||
          `Sucursal ${box.branch_id}`;
      return [
        branchName,
        box.code,
        box.name,
        box.is_active ? 'activa' : 'inactiva',
        box.opening_balance,
      ].some(value => String(value || '').toLowerCase().includes(term));
    });
  }, [boxes, branches, search]);

  const loadBoxes = useCallback(async () => {
    if (!access.can('read')) return;
    setLoading(true);
    setError('');
    try {
      let allBoxes;
      if (access.isBusinessWide) {
        const data = await treasuryRequest('/boxes');
        allBoxes = Array.isArray(data.boxes) ? data.boxes : [];
      } else {
        const branchData = await treasuryRequest(
          `/boxes?scope=branch${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ''}`
        );
        allBoxes = Array.isArray(branchData.boxes) ? branchData.boxes : [];
        if (!access.isCashier) {
          const businessData = await treasuryRequest('/boxes?scope=business');
          allBoxes = [...allBoxes, ...(businessData.boxes || [])];
        }
      }
      setBoxes(allBoxes);
    } catch (loadError) {
      setError(treasuryErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [access, branchId]);

  useEffect(() => {
    loadBoxes();
  }, [loadBoxes]);

  const resetForm = () => {
    setEditingBox(null);
    setForm({ ...emptyForm, branchId });
    setShowModal(false);
  };

  const beginEdit = box => {
    setEditingBox(box);
    setForm({
      ...emptyForm,
      scope: box.scope_type,
      branchId: box.branch_id == null ? '' : String(box.branch_id),
      code: box.code,
      name: box.name,
      openingDate: box.opening_date?.slice(0, 10) || '',
      openingBalance: Number(box.opening_balance || 0).toFixed(2),
      isActive: box.is_active === true,
    });
    setShowModal(true);
  };

  const submit = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingBox) {
        const data = await treasuryRequest(`/boxes/${editingBox.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: form.name, isActive: form.isActive }),
        });
        setBoxes(current => current.map(box =>
          String(box.id) === String(data.box.id) ? data.box : box
        ));
        resetForm();
        await alert.success('Caja actualizada.');
      } else {
        const payload = {
          scope: form.scope,
          code: form.code.trim(),
          name: form.name.trim(),
          openingDate: form.openingDate || null,
          openingBalance: Number(form.openingBalance),
          ...(form.scope === 'branch' ? { branchId: Number(form.branchId) } : {}),
        };
        await treasuryRequest('/boxes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        resetForm();
        await loadBoxes();
        await alert.success('Caja creada.');
      }
    } catch (saveError) {
      await alert.error(treasuryErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      accessor: 'branch_id',
      label: 'Sucursal',
      render: box => box.scope_type === 'business'
        ? 'BUSINESS'
        : branches.find(branch => String(branch.id) === String(box.branch_id))?.name ||
          `Sucursal ${box.branch_id}`,
    },
    { accessor: 'code', label: 'Código' },
    { accessor: 'name', label: 'Nombre' },
    {
      accessor: 'opening_balance',
      label: 'Saldo inicial',
      render: box => formatTreasuryMoney(box.opening_balance),
    },
    {
      accessor: 'is_active',
      label: 'Estado',
      render: box => box.is_active ? 'Activa' : 'Inactiva',
    },
    {
      accessor: 'id',
      label: 'Acciones',
      searchable: false,
      render: box => access.can('update') && (
        <IconButton
          icon={<FiEdit2 size={15} />}
          variant=""
          size="sm"
          onClick={() => beginEdit(box)}
          title="Editar caja"
          ariaLabel={`Editar caja ${box.name}`}
        />
      ),
    },
  ];

  const toolbar = (
    <div className="compact-page-toolbar reports-products-style-toolbar treasury-boxes-toolbar">
      <div className="filter-toolbar-control reports-products-style-search-control treasury-boxes-search-control">
        <span className="filter-toolbar-control-label">Buscar cajas centrales</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          onClear={() => setSearch('')}
          placeholder="Buscar caja..."
          size="sm"
          className="compact-page-search"
          autoFocus={false}
        />
      </div>
      {access.can('create') && (
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={14} />}
            onClick={() => {
              resetForm();
              setShowModal(true);
            }}
          >
            Nueva caja
          </IconTextButton>
        </ButtonGroup>
      )}
    </div>
  );

  if (!access.can('read') && !access.isLoading) {
    return <TreasuryAccessNotice title="Cajas centrales" loading={false} />;
  }

  return (
    <TreasuryPageFrame
      title="Cajas centrales"
      subtitle="Cajas centrales del negocio y de sus sucursales."
      loading={access.isLoading || loading}
      loadingContent={<ReportLoadingSkeleton kpiCount={0} variant="table" />}
      error={error}
      onRetry={loadBoxes}
    >
      <Table
        data={visibleBoxes}
        columns={columns}
        keyField="id"
        title="Cajas centrales"
        subtitle={`${visibleBoxes.length} ${visibleBoxes.length === 1 ? 'caja' : 'cajas'}`}
        toolbar={toolbar}
        loading={loading}
        searchable={false}
        emptyMessage="No hay cajas centrales en este alcance."
        className="compact-page-table treasury-boxes-table"
      />

      <Modal
        isOpen={showModal}
        onClose={resetForm}
        title={editingBox ? 'Editar caja central' : 'Crear caja central'}
        size="md"
        className="inventory-product-modal"
        closeOnOverlayClick={false}
        footer={(
          <ButtonGroup>
            <IconTextButton
              variant=""
              icon={<FiX size={14} />}
              onClick={resetForm}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              type="submit"
              form="treasury-box-form"
              variant="success"
              loading={saving}
              disabled={saving}
            >
              {editingBox ? 'Guardar cambios' : 'Crear caja'}
            </IconTextButton>
          </ButtonGroup>
        )}
      >
        <form id="treasury-box-form" onSubmit={submit} className="product-modal-form">
          <div className="form-grid">
            <div className={`product-modal-grid-3 treasury-box-grid-3 treasury-box-scope-grid${form.scope === 'business' ? ' treasury-box-scope-grid-business' : ''}`}>
              <div>
                <label className="field-label">Alcance</label>
                <CustomCombobox
                  size='sm'
                  options={[
                    { value: 'branch', label: 'Sucursal' },
                    ...(!access.isCashier ? [{ value: 'business', label: 'BUSINESS' }] : []),
                  ]}
                  value={form.scope}
                  onChange={scope => setForm(current => ({
                    ...current,
                    scope,
                    branchId: current.branchId || branchId,
                  }))}
                  filterable={false}
                  disabled={Boolean(editingBox) || access.isCashier}
                />
              </div>
              {form.scope === 'branch' && (
                <div>
                  <label className="field-label">Sucursal</label>
                  <CustomCombobox
                    size='sm'
                    options={branchOptions.map(branch => ({
                      value: String(branch.id),
                      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
                    }))}
                    value={String(form.branchId || (!editingBox ? branchId : ''))}
                    onChange={value => setForm(current => ({ ...current, branchId: value }))}
                    placeholder="Seleccionar sucursal"
                    disabled={Boolean(editingBox) || access.isCashier}
                  />
                </div>
              )}
              <div>
                <label className="field-label">
                  Código <span className="required">*</span>
                </label>
                <Input
                  required
                  maxLength={30}
                  value={form.code}
                  onChange={code => setForm(current => ({ ...current, code }))}
                  size="sm"
                  disabled={Boolean(editingBox)}
                />
              </div>
            </div>
            <div className="product-modal-grid-3 treasury-box-grid-3 treasury-box-details-grid">
              <div>
                <label className="field-label">
                  Nombre <span className="required">*</span>
                </label>
                <Input
                  required
                  maxLength={150}
                  value={form.name}
                  onChange={name => setForm(current => ({ ...current, name }))}
                  size="sm"
                />
              </div>
              <div>
                <label className="field-label">Fecha de apertura</label>
                <Input
                  type="date"
                  value={form.openingDate}
                  onChange={openingDate => setForm(current => ({ ...current, openingDate }))}
                  size="sm"
                  disabled={Boolean(editingBox)}
                />
              </div>
              <div>
                <label className="field-label">Saldo inicial</label>
                <Input
                  type="money"
                  inputMode="numeric"
                  value={form.openingBalance}
                  onChange={value => setForm(current => ({
                    ...current,
                    openingBalance: formatCentsInput(value),
                  }))}
                  size="sm"
                  placeholder="0.00"
                  disabled={Boolean(editingBox)}
                />
              </div>
            </div>
            {editingBox && (
              <div className="product-active-field">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={event => setForm(current => ({
                    ...current,
                    isActive: event.target.checked,
                  }))}
                />
                <label className="field-label">Activa</label>
              </div>
            )}
          </div>
        </form>
      </Modal>
    </TreasuryPageFrame>
  );
}
