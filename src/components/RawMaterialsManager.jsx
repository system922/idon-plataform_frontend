// components/RawMaterialsManager.jsx
import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, X, RefreshCw, Check, Layers } from 'react-feather';
import { fetchWithAuth } from '../config/apiBase_';
import Modal from './General/Modal';
import Table from './General/Table';
import { IconTextButton, ButtonGroup } from './General/Button';
import SearchInput from './General/SearchInput';
import Input from './General/Input';
import CustomCombobox from './General/CustomCombobox';
import { useConfirm } from '../context/ConfirmContext';
import { useAlert } from '../components/ConfirmContext';
import CompositeMaterialForm from '../components/CompositeMaterialForm';
import { normalizeDecimalInput, parseCentsInput, parseDecimalInput } from '../utils/decimalInput';

// ─── UNIDADES DE MEDIDA ──────────────────────────────────────────────
const UNIT_OPTIONS = [
  { value: 'unidad', label: 'Unidad' },
  { value: 'kg', label: 'Kilogramo (kg)' },
  { value: 'g', label: 'Gramo (g)' },
  { value: 'lb', label: 'Libra (lb)' },
  { value: 'litro', label: 'Litro (L)' },
  { value: 'ml', label: 'Mililitro (ml)' },
  { value: 'galon', label: 'Galón' },
  { value: 'docena', label: 'Docena' },
  { value: 'paquete', label: 'Paquete' },
  { value: 'caja', label: 'Caja' },
  { value: 'bolsa', label: 'Bolsa' },
  { value: 'frasco', label: 'Frasco' },
  { value: 'botella', label: 'Botella' },
  { value: 'lata', label: 'Lata' },
  { value: 'rollo', label: 'Rollo' },
  { value: 'metro', label: 'Metro (m)' },
  { value: 'cm', label: 'Centímetro (cm)' },
];

const EMPTY_MATERIAL = {
  code: '',
  name: '',
  description: '',
  unit: 'unidad',
  min_stock: 0,
  unit_cost: 0,
  barcode: '',
  sku: '',
};

const RawMaterialsManager = ({ isOpen, onClose, onRefresh }) => {
  const { showConfirm } = useConfirm();
  const alert = useAlert();

  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [showFormModal, setShowFormModal] = useState(false);
  const [showCompositeForm, setShowCompositeForm] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [saving, setSaving] = useState(false);
  const [stockAdjustmentOpen, setStockAdjustmentOpen] = useState(false);
  const [stockAdjustmentSaving, setStockAdjustmentSaving] = useState(false);
  const [stockAdjustmentMaterial, setStockAdjustmentMaterial] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseStock, setWarehouseStock] = useState(null);
  const [lastStockMovement, setLastStockMovement] = useState(null);
  const [stockAdjustment, setStockAdjustment] = useState({
    warehouse_id: '',
    type: 'entrada',
    quantity: '',
    unit_cost: '',
    reason: '',
  });
  const [form, setForm] = useState({ ...EMPTY_MATERIAL });
  const [errors, setErrors] = useState({});
  const isMaterialFormDirty = Boolean(editingMaterial && (
    form.name !== (editingMaterial.name || '') ||
    form.description !== (editingMaterial.description || '') ||
    form.unit !== (editingMaterial.unit || 'unidad') ||
    (parseDecimalInput(form.unit_cost) ?? 0) !== (parseDecimalInput(editingMaterial.unit_cost) ?? 0) ||
    (parseDecimalInput(form.min_stock) ?? 0) !== (parseDecimalInput(editingMaterial.min_stock) ?? 0)
  ));

  // ── Cargar materias primas ──
  const loadMaterials = async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth('/raw-materials');
      if (!res.ok) throw new Error('Error al cargar materias primas');
      const data = await res.json();
      setMaterials(Array.isArray(data) ? data : []);
    } catch (err) {
      alert.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadMaterials();
    }
  }, [isOpen]);

  // ── Abrir formulario para nueva/edición ──
  const openForm = (material = null) => {
    setEditingMaterial(material);
    if (material) {
      setForm({
        code: material.code || '',
        name: material.name || '',
        description: material.description || '',
        unit: material.unit || 'unidad',
        min_stock: material.min_stock || 0,
        unit_cost: material.unit_cost || 0,
        barcode: material.barcode || '',
        sku: material.sku || '',
      });
    } else {
      const newCode = `MP${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
      setForm({ ...EMPTY_MATERIAL, code: newCode });
    }
    setErrors({});
    setShowFormModal(true);
  };

  const closeForm = () => {
    setShowFormModal(false);
    setEditingMaterial(null);
    setForm({ ...EMPTY_MATERIAL });
  };

  const openStockAdjustment = async (material) => {
    setStockAdjustmentMaterial(material);
    setWarehouseStock(null);
    setLastStockMovement(null);
    setStockAdjustment({
      warehouse_id: '',
      type: 'entrada',
      quantity: '',
      unit_cost: '',
      reason: '',
    });
    setStockAdjustmentOpen(true);
    try {
      const [warehouseResponse, stockResponse] = await Promise.all([
        fetchWithAuth('/inventory/warehouses'),
        fetchWithAuth(`/raw-materials/${material.id}/stock`),
      ]);
      if (!warehouseResponse.ok) throw new Error('No se pudieron cargar las bodegas activas');
      if (!stockResponse.ok) {
        const errorBody = await stockResponse.json();
        throw new Error(errorBody.error || 'No se pudo consultar el stock por bodega');
      }
      const [warehouseData, stockData] = await Promise.all([
        warehouseResponse.json(),
        stockResponse.json(),
      ]);
      const activeWarehouses = Array.isArray(warehouseData) ? warehouseData : [];
      setWarehouses(activeWarehouses);
      setWarehouseStock(stockData);
      setStockAdjustment(current => ({
        ...current,
        warehouse_id: activeWarehouses.length ? String(activeWarehouses[0].id) : '',
      }));
    } catch (error) {
      alert.error(error.message);
    }
  };

  const saveStockAdjustment = async () => {
    const quantity = Number(stockAdjustment.quantity);
    if (!stockAdjustment.warehouse_id || !Number.isFinite(quantity) || quantity <= 0 ||
        !stockAdjustment.reason.trim()) {
      alert.error('Selecciona una bodega, indica una cantidad positiva y escribe el motivo.');
      return;
    }

    setStockAdjustmentSaving(true);
    try {
      const response = await fetchWithAuth(
        `/raw-materials/${stockAdjustmentMaterial.id}/movements`,
        {
          method: 'POST',
          body: JSON.stringify({
            warehouse_id: Number(stockAdjustment.warehouse_id),
            type: stockAdjustment.type,
            quantity,
            unit_cost: stockAdjustment.type === 'entrada' && stockAdjustment.unit_cost !== ''
              ? Number(stockAdjustment.unit_cost)
              : undefined,
            reason: stockAdjustment.reason.trim(),
          }),
        }
      );
      const responseBody = await response.json();
      if (!response.ok) throw new Error(responseBody.error || 'No se pudo guardar el ajuste');
      setLastStockMovement(responseBody);
      await alert.success('Ajuste de materia prima registrado');
      await loadMaterials();
      const stockResponse = await fetchWithAuth(
        `/raw-materials/${stockAdjustmentMaterial.id}/stock`
      );
      if (!stockResponse.ok) throw new Error('El ajuste se guardó, pero no se pudo actualizar el resumen por bodega');
      setWarehouseStock(await stockResponse.json());
      if (onRefresh) onRefresh();
    } catch (error) {
      alert.error(error.message);
    } finally {
      setStockAdjustmentSaving(false);
    }
  };

  // ── Guardar materia prima simple ──
  const handleSave = async () => {
    if (editingMaterial && !isMaterialFormDirty) return;

    // Validar
    const newErrors = {};
    if (!form.code) newErrors.code = 'El código es requerido';
    if (!form.name) newErrors.name = 'El nombre es requerido';
    if (!form.unit) newErrors.unit = 'La unidad es requerida';
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSaving(true);
    try {
      const url = editingMaterial ? `/raw-materials/${editingMaterial.id}` : '/raw-materials';
      const method = editingMaterial ? 'PUT' : 'POST';
      const res = await fetchWithAuth(url, {
        method,
        body: JSON.stringify({
          ...form,
          min_stock: parseDecimalInput(form.min_stock) ?? 0,
          unit_cost: parseDecimalInput(form.unit_cost) ?? 0
        }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Error al guardar');
      }
      setSaving(false);
      await alert.success(editingMaterial ? 'Materia prima actualizada' : 'Materia prima creada');
      closeForm();
      loadMaterials();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  // ── Eliminar materia prima ──
  const handleDelete = async (material) => {
    if (!await showConfirm({
      title: 'Eliminar materia prima',
      message: `¿Eliminar "${material.name}"?`,
      confirmText: 'Eliminar',
      danger: true,
    })) return;

    try {
      const res = await fetchWithAuth(`/raw-materials/${material.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al eliminar');
      await alert.success('Materia prima eliminada');
      loadMaterials();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert.error(err.message);
    }
  };

  // ── Guardar materia prima compuesta ──
  const handleSaveComposite = async (data) => {
    try {
      const res = await fetchWithAuth('/raw-materials/composite', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Error al guardar materia prima compuesta');
      }
      await alert.success('Materia prima compuesta creada');
      setShowCompositeForm(false);
      loadMaterials();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert.error(err.message);
    }
  };

  // ── Filtrado ──
  const filteredMaterials = materials.filter(m => {
    const q = search.toLowerCase();
    return (m.name || '').toLowerCase().includes(q) ||
           (m.code || '').toLowerCase().includes(q) ||
           (m.sku || '').toLowerCase().includes(q);
  });

  // ── Columnas ──
  const columns = [
    {
      accessor: 'code',
      label: 'Código',
      render: (item) => (
        <span style={{ fontWeight: 600 }}>
          {item.code}
          {item.is_composite && (
            <span style={{ 
              fontSize: 10, 
              backgroundColor: 'var(--info)', 
              color: 'white',
              padding: '2px 6px',
              borderRadius: 'var(--radius-standard)',
              marginLeft: 8
            }}>
              Compuesta
            </span>
          )}
        </span>
      ),
    },
    {
      accessor: 'name',
      label: 'Nombre',
      render: (item) => (
        <div>
          <div>{item.name}</div>
          {item.description && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.description}</div>
          )}
        </div>
      ),
    },
    {
      accessor: 'unit',
      label: 'Unidad',
      render: (item) => {
        const unit = UNIT_OPTIONS.find(u => u.value === item.unit);
        return <span>{unit?.label || item.unit || '—'}</span>;
      },
    },
    {
      accessor: 'unit_cost',
      label: 'Costo unit.',
      render: (item) => <span>${Number(item.unit_cost || 0).toFixed(4)}</span>,
    },
    {
      accessor: 'stock',
      label: 'Stock',
      render: (item) => (
        <span style={{ 
          color: item.stock < item.min_stock ? 'var(--danger)' : 'var(--success)',
          fontWeight: 600 
        }}>
          {item.stock || 0}
        </span>
      ),
    },
    {
      accessor: 'is_active',
      label: 'Estado',
      render: (item) => (
        <span className={`${item.is_active ? 'active' : 'inactive'}`}>
          {item.is_active ? 'Activo' : 'Inactivo'}
        </span>
      ),
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      searchable: false,
      render: (item) => (
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="sm"
            inline={true}
            icon={<RefreshCw size={12} />}
            onClick={() => openStockAdjustment(item)}
            title="Ajustar stock por bodega"
          >
            Ajustar
          </IconTextButton>
          <IconTextButton
            variant="blue"
            size="sm"
            inline={true}
            icon={<Edit2 size={12} />}
            onClick={() => openForm(item)}
            title="Editar"
          >
            Editar
          </IconTextButton>
          <IconTextButton
            variant="danger"
            size="sm"
            inline={true}
            icon={<Trash2 size={12} />}
            onClick={() => handleDelete(item)}
            title="Eliminar"
          >
            Eliminar
          </IconTextButton>
        </ButtonGroup>
      ),
    },
  ];

  // ── Render de fila ──
  const renderRow = (item, index, visibleColumns = columns) => (
    <tr key={item.id || index} className={`table-row ${!item.is_active ? 'users-row-inactive' : ''}`}>
      {visibleColumns.map((col, idx) => (
        <td
          key={idx}
          className={`table-cell ${col.accessor === 'actions' ? 'table-actions-cell' : ''}`}
          data-label={col.label}
        >
          {col.render ? col.render(item) : item[col.accessor]}
        </td>
      ))}
    </tr>
  );

  // ── Toolbar ──
  const toolbar = (
    <div className="raw-materials-manager-toolbar">
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Buscar materia prima..."
        size="sm"
        variant="bordered"
        className="users-search-input"
        onClear={() => setSearch('')}
        autoFocus={false}
      />
      <ButtonGroup>
        <IconTextButton
          variant="success"
          size="sm"
          icon={<Plus size={13} />}
          onClick={() => openForm()}
          disabled={saving || loading}
        >
          Nueva Materia Prima
        </IconTextButton>
        <IconTextButton
          variant="info"
          size="sm"
          icon={<Layers size={13} />}
          onClick={() => setShowCompositeForm(true)}
          disabled={saving || loading}
        >
          Nueva Compuesta
        </IconTextButton>
      </ButtonGroup>
    </div>
  );

  const footer = (
    <ButtonGroup>
      <IconTextButton
        variant=""
        size="sm"
        icon={<X size={14} />}
        onClick={onClose}
      >
        Cerrar
      </IconTextButton>
    </ButtonGroup>
  );

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Materia Prima"
        size="xl"
        className="raw-materials-manager-modal"
        footer={footer}
        closeOnOverlayClick={false}
      >
        <Table
          data={filteredMaterials}
          columns={columns}
          keyField="id"
          renderRow={renderRow}
          title="Lista de materia prima"
          subtitle={`${filteredMaterials.length} ${filteredMaterials.length === 1 ? 'registro' : 'registros'}`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={10}
          itemsPerPageOptions={[10, 25, 50, 100]}
          loading={loading}
          emptyMessage="No hay materias primas registradas"
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
        />
      </Modal>

      {/* Modal de formulario simple */}
      <Modal
        isOpen={showFormModal}
        onClose={closeForm}
        title={editingMaterial ? 'Editar Materia Prima' : 'Nueva Materia Prima'}
        size="md"
        className="raw-material-form-modal"
        footer={
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="sm"
              icon={<X size={14} />}
              onClick={closeForm}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<Check size={14} />}
              onClick={handleSave}
              disabled={
                saving ||
                !form.code ||
                !form.name ||
                !form.unit ||
                (Boolean(editingMaterial) && !isMaterialFormDirty)
              }
              loading={saving}
            >
              {editingMaterial ? 'Actualizar' : 'Crear'}
            </IconTextButton>
          </ButtonGroup>
        }
      >
        <div className="raw-material-form-grid">
          <div className="form-group">
            <label>Código *</label>
            <Input
              value={form.code}
              onChange={(val) => setForm({ ...form, code: val })}
              placeholder="MP-001"
              size="sm"
              error={errors.code}
              disabled={!!editingMaterial}
            />
            {errors.code && <small style={{ color: 'var(--danger)' }}>{errors.code}</small>}
          </div>

          <div className="form-group">
            <label>Nombre *</label>
            <Input
              value={form.name}
              onChange={(val) => setForm({ ...form, name: val })}
              placeholder="Nombre de la materia prima"
              size="sm"
              error={errors.name}
            />
            {errors.name && <small style={{ color: 'var(--danger)' }}>{errors.name}</small>}
          </div>

          {/* Descripción + U. Medida en la misma fila */}
          <div className="form-group raw-material-description-unit" style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
            <div>
              <label>Descripción</label>
              <Input
                type="textarea"
                className="raw-material-description-input"
                rows={2}
                value={form.description}
                onChange={(val) => setForm({ ...form, description: val })}
                placeholder="Descripción de la materia prima"
                size="sm"
              />
            </div>
            <div>
              <label>U. Medida *</label>
              <CustomCombobox forceDropup={false}
                options={UNIT_OPTIONS}
                value={form.unit}
                onChange={(val) => setForm({ ...form, unit: val })}
                placeholder="Seleccionar unidad"
                filterable
                size="sm"
              />
              {errors.unit && <small style={{ color: 'var(--danger)' }}>{errors.unit}</small>}
            </div>
          </div>
          {/* Costo Unitario + Stock Mínimo */}
          <div className="form-group raw-material-cost-stock" style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label>Costo Unitario</label>
              <Input
                type="text"
                inputMode="numeric"
                value={form.unit_cost}
                onChange={(val) => {
                  let digits = val.replace(/\D/g, '') || '0';
                  if (digits.length > 8) digits = digits.slice(0, 8);
                  setForm(current => ({
                    ...current,
                    unit_cost: parseCentsInput(digits).toFixed(2)
                  }));
                }}
                placeholder="0.00"
                size="sm"
              />
            </div>
            <div>
              <label>Stock Mínimo</label>
              <Input
                type="text"
                inputMode="decimal"
                value={form.min_stock}
                onChange={(val) => setForm({
                  ...form,
                  min_stock: normalizeDecimalInput(val)
                })}
                placeholder="0"
                size="sm"
              />
            </div>
            <div style={{ gridColumn: '1 / -1', color: 'var(--text-muted)', fontSize: 11 }}>
              Las existencias se administran por bodega mediante recepciones y movimientos.
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={stockAdjustmentOpen}
        onClose={() => setStockAdjustmentOpen(false)}
        title={`Ajuste por bodega${stockAdjustmentMaterial ? ` · ${stockAdjustmentMaterial.name}` : ''}`}
        size="md"
        className="raw-material-adjustment-modal"
        footer={
          <ButtonGroup>
            <IconTextButton
              variant="danger"
              size="sm"
              icon={<X size={14} />}
              onClick={() => setStockAdjustmentOpen(false)}
              disabled={stockAdjustmentSaving}
            >
              Cerrar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<Check size={14} />}
              onClick={saveStockAdjustment}
              disabled={stockAdjustmentSaving || !stockAdjustment.warehouse_id ||
                !stockAdjustment.quantity || !stockAdjustment.reason.trim()}
              loading={stockAdjustmentSaving}
            >
              Registrar ajuste
            </IconTextButton>
          </ButtonGroup>
        }
      >
        <div className="raw-material-adjustment-form">
          <div className="form-row">
            <div className="form-group">
              <label>Bodega activa *</label>
              <CustomCombobox forceDropup={false}
                options={warehouses.map(warehouse => ({
                  value: String(warehouse.id),
                  label: `${warehouse.name} · ${warehouse.type}`,
                }))}
                value={stockAdjustment.warehouse_id}
                onChange={value => setStockAdjustment(current => ({ ...current, warehouse_id: value }))}
                placeholder="Seleccionar bodega"
                filterable
                size="sm"
                disabled={stockAdjustmentSaving}
              />
              {warehouseStock && (
                <small style={{ color: 'var(--text-muted)' }}>
                  Existencia en esta bodega: {warehouseStock.warehouses?.find(
                    row => String(row.warehouse_id) === stockAdjustment.warehouse_id
                  )?.quantity || 0}
                </small>
              )}
            </div>
            <div className="form-group">
              <label>Tipo de movimiento *</label>
              <CustomCombobox forceDropup={false}
                options={[
                  { value: 'entrada', label: 'Entrada' },
                  { value: 'salida', label: 'Salida' },
                ]}
                value={stockAdjustment.type}
                onChange={value => setStockAdjustment(current => ({ ...current, type: value }))}
                placeholder="Seleccionar tipo"
                filterable={false}
                size="sm"
                disabled={stockAdjustmentSaving}
              />
            </div>
          </div>
          <div className="form-row">
            <div className={`form-group${stockAdjustment.type === 'entrada' ? '' : ' raw-material-adjustment-full-row'}`}>
              <label>Cantidad *</label>
              <Input
                type="number"
                min="0.001"
                step="0.001"
                value={stockAdjustment.quantity}
                onChange={value => setStockAdjustment(current => ({ ...current, quantity: value }))}
                placeholder="0.000"
                size="sm"
                disabled={stockAdjustmentSaving}
              />
            </div>
            {stockAdjustment.type === 'entrada' && (
              <div className="form-group">
                <label>Costo unitario (opcional)</label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={stockAdjustment.unit_cost}
                  onChange={value => {
                    let digits = value.replace(/\D/g, '');
                    if (digits.length > 8) digits = digits.slice(0, 8);
                    setStockAdjustment(current => ({
                      ...current,
                      unit_cost: digits ? parseCentsInput(digits).toFixed(2) : ''
                    }));
                  }}
                  placeholder="Usar el costo promedio actual"
                  size="sm"
                  disabled={stockAdjustmentSaving}
                />
              </div>
            )}
          </div>
          <div className="form-group">
            <label>Motivo *</label>
            <Input
              type="textarea"
              className="raw-material-adjustment-reason"
              rows={3}
              value={stockAdjustment.reason}
              onChange={value => setStockAdjustment(current => ({ ...current, reason: value }))}
              placeholder="Describe por qué se realiza el ajuste"
              size="sm"
              disabled={stockAdjustmentSaving}
            />
          </div>
          {lastStockMovement && (
            <small style={{ color: 'var(--text-muted)' }}>
              Registrado {new Date(lastStockMovement.created_at).toLocaleString()} · responsable {lastStockMovement.created_by}
            </small>
          )}
          {warehouseStock && (
            <div className="form-group raw-material-warehouse-stock-summary">
              <strong>Existencias por bodega</strong>
              <div className="raw-material-warehouse-stock-list">
                {warehouseStock.warehouses?.map(row => (
                  <div key={row.warehouse_id} className="raw-material-warehouse-stock-row">
                    <span>{row.warehouse_name}</span>
                    <strong>{row.quantity}</strong>
                  </div>
                ))}
              </div>
              <small className="raw-material-historical-stock" style={{ color: 'var(--text-muted)' }}>
                Saldo histórico aún no asignado: {warehouseStock.historical_unassigned_stock}
              </small>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal de materia prima compuesta */}
      <CompositeMaterialForm
        isOpen={showCompositeForm}
        onClose={() => setShowCompositeForm(false)}
        onSave={handleSaveComposite}
        rawMaterials={materials}
      />
    </>
  );
};

export default RawMaterialsManager;