// InventoryRecipesPage.jsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, Edit2, Trash2, X, RefreshCw, BookOpen, Check, Package, Layers, Search, Eye } from 'react-feather';
import { fetchWithAuth } from '../../config/apiBase_';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Modal from '../../components/General/Modal';
import Input from '../../components/General/Input';
import CustomCombobox from '../../components/General/CustomCombobox';
import RawMaterialsManager from '../../components/RawMaterialsManager';
import RecipeTreeView from '../../components/RecipeTreeView';
import SectionTabs from '../../components/General/SectionTabs';
import { useRecipeWithSubrecipes } from '../../hooks/useRecipeWithSubrecipes';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import {
  formatDecimalInput,
  normalizeDecimalInput,
  parseDecimalInput,
} from '../../utils/decimalInput';
import '../../styles/General/Pages/InventoryRecipesPage.css';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── CONSTANTES ──────────────────────────────────────────────────────────
const EMPTY_RECIPE = {
  product_id: '',
  description: '',
  yield_qty: 1,
  yield_unit: 'unidad',
};
const EMPTY_INGREDIENT = { 
  raw_material_id: '', 
  quantity: 1, 
  unit: '', 
  unit_cost: '',
  conversion_factor: 1
};

const formatQuantity = (value) => {
  if (value === null || value === undefined || value === '') return '';
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? String(numericValue) : String(value);
};

const formatProductionCost = value => `$${formatDecimalInput(Number(value || 0))}`;
const formatProductionDate = value => value
  ? new Date(value).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' })
  : '—';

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

// ─── COMPONENTE PRINCIPAL ──────────────────────────────────────────────
export default function InventoryRecipesPage() {
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const { getPagePermissions } = useBusinessNavigation();
  const compositePermissions = getPagePermissions(
    'inventory',
    'inventory.composite_products'
  );
  const canCreateCompositions = compositePermissions.canCreate === true;
  const canUpdateCompositions = compositePermissions.canEdit === true;
  const canDeleteCompositions = compositePermissions.canDelete === true;

  // ── Estados principales ──
  const [recipes, setRecipes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeSection, setActiveSection] = useState('recipes');
  const [productionHistory, setProductionHistory] = useState([]);
  const [productionHistoryLoading, setProductionHistoryLoading] = useState(false);
  const [productionHistoryError, setProductionHistoryError] = useState('');
  const [selectedProductionBatch, setSelectedProductionBatch] = useState(null);
  const [productionBatchDetails, setProductionBatchDetails] = useState(null);
  const [productionBatchDetailsLoading, setProductionBatchDetailsLoading] = useState(false);
  const [productionBatchDetailsError, setProductionBatchDetailsError] = useState('');
  const productionDetailRequestRef = useRef(0);

  // ── Estados para modales ──
  const [showRecipeModal, setShowRecipeModal] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState(null);
  const [productionRecipe, setProductionRecipe] = useState(null);
  const [productionForm, setProductionForm] = useState({
    raw_material_warehouse_id: '',
    product_warehouse_id: '',
    quantity: '1'
  });

  const [showIngredientsModal, setShowIngredientsModal] = useState(false);
  const [currentRecipe, setCurrentRecipe] = useState(null);
  const [ingredients, setIngredients] = useState([]);
  const [loadingIngredients, setLoadingIngredients] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState(null);

  // ── Estado para manager de materias primas ──
  const [showMaterialsManager, setShowMaterialsManager] = useState(false);

  // ── Estado para el modal de composición ──
  const [showTreeModal, setShowTreeModal] = useState(false); // ← ESTADO DEFINIDO

  // ── Formularios ──
  const [recipeForm, setRecipeForm] = useState({ ...EMPTY_RECIPE });
  const [ingredientForm, setIngredientForm] = useState({ ...EMPTY_INGREDIENT });
  const [selectedMaterialUnit, setSelectedMaterialUnit] = useState('');
  const isRecipeFormDirty = Boolean(editingRecipe && (
    String(recipeForm.product_id || '') !== String(editingRecipe.product_id || '') ||
    (recipeForm.description || '') !== (editingRecipe.description || '') ||
    Number(recipeForm.yield_qty) !== Number(editingRecipe.yield_qty || 1) ||
    (recipeForm.yield_unit || 'unidad') !== (editingRecipe.yield_unit || 'unidad')
  ));
  
  const { getRecipeTree, recipeTree, loading: treeLoading } = useRecipeWithSubrecipes();

  // ── Carga de datos ────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recipesRes, categoriesRes, productsRes, materialsRes, warehousesRes] = await Promise.all([
        fetchWithAuth('/recipes'),
        fetchWithAuth('/categories'),
        fetchWithAuth('/products?all=1'),
        fetchWithAuth('/raw-materials'),
        fetchWithAuth('/inventory/warehouses'),
      ]);
      
      if (!recipesRes.ok) {
        const errText = await recipesRes.text();
        console.error('❌ Error en recipes:', errText);
        throw new Error(`Error al cargar productos compuestos: ${recipesRes.status}`);
      }
      if (!categoriesRes.ok) {
        const errText = await categoriesRes.text();
        console.error('❌ Error en categories:', errText);
        throw new Error(`Error al cargar categorías: ${categoriesRes.status}`);
      }
      if (!productsRes.ok) {
        const errText = await productsRes.text();
        console.error('❌ Error en products:', errText);
        throw new Error(`Error al cargar productos: ${productsRes.status}`);
      }
      if (!materialsRes.ok) {
        const errText = await materialsRes.text();
        console.error('❌ Error en raw-materials:', errText);
        throw new Error(`Error al cargar materias primas: ${materialsRes.status}`);
      }
      if (!warehousesRes.ok) {
        throw new Error(`Error al cargar bodegas: ${warehousesRes.status}`);
      }
      
      const recipesData = await recipesRes.json();
      const categoriesData = await categoriesRes.json();
      const productsData = await productsRes.json();
      const materialsData = await materialsRes.json();
      const warehousesData = await warehousesRes.json();
      
      setRecipes(Array.isArray(recipesData) ? recipesData : []);
      setCategories(Array.isArray(categoriesData) ? categoriesData : []);
      setProducts(Array.isArray(productsData) ? productsData : []);
      setRawMaterials(Array.isArray(materialsData) ? materialsData : []);
      setWarehouses(Array.isArray(warehousesData) ? warehousesData : []);
    } catch (err) {
      console.error('❌ Error en loadData:', err);
      setError(err.message || 'Error al cargar datos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadProductionHistory = useCallback(async () => {
    setProductionHistoryLoading(true);
    setProductionHistoryError('');
    try {
      const response = await fetchWithAuth('/production/batches?limit=500');
      const responseData = await response.json();
      if (!response.ok) {
        throw new Error(responseData.error || responseData.message || 'No se pudo cargar el historial de producción');
      }
      setProductionHistory(Array.isArray(responseData) ? responseData : []);
    } catch (historyError) {
      setProductionHistoryError(historyError.message || 'No se pudo cargar el historial de producción');
    } finally {
      setProductionHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeSection === 'production') {
      void loadProductionHistory();
    }
  }, [activeSection, loadProductionHistory]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    if (activeSection === 'production') {
      await loadProductionHistory();
    }
    setRefreshing(false);
  };

  const viewProductionBatchDetails = async (batch) => {
    const requestId = productionDetailRequestRef.current + 1;
    productionDetailRequestRef.current = requestId;
    setSelectedProductionBatch(batch);
    setProductionBatchDetails(null);
    setProductionBatchDetailsError('');
    setProductionBatchDetailsLoading(true);

    try {
      const response = await fetchWithAuth(`/production/batches/${encodeURIComponent(batch.id)}`);
      const responseData = await response.json();
      if (!response.ok) {
        throw new Error(responseData.error || responseData.message || 'No se pudo cargar el detalle de producción');
      }
      if (requestId === productionDetailRequestRef.current) {
        setProductionBatchDetails(responseData);
      }
    } catch (detailsError) {
      if (requestId === productionDetailRequestRef.current) {
        setProductionBatchDetailsError(detailsError.message || 'No se pudo cargar el detalle de producción');
      }
    } finally {
      if (requestId === productionDetailRequestRef.current) {
        setProductionBatchDetailsLoading(false);
      }
    }
  };

  const closeProductionBatchDetails = () => {
    productionDetailRequestRef.current += 1;
    setSelectedProductionBatch(null);
    setProductionBatchDetails(null);
    setProductionBatchDetailsError('');
    setProductionBatchDetailsLoading(false);
  };

  // ── Composición de productos: Crear / Editar ─────────────────────────
  const openRecipeModal = (recipe = null) => {
    setEditingRecipe(recipe);
    if (recipe) {
      setRecipeForm({
        product_id: recipe.product_id || '',
        description: recipe.description || '',
        yield_qty: recipe.yield_qty || 1,
        yield_unit: recipe.yield_unit || 'unidad',
      });
    } else {
      setRecipeForm({ ...EMPTY_RECIPE });
    }
    setShowRecipeModal(true);
  };

  const closeRecipeModal = () => {
    setShowRecipeModal(false);
    setEditingRecipe(null);
    setRecipeForm({ ...EMPTY_RECIPE });
  };

  const handleProductSelect = (productId) => {
    setRecipeForm({
      ...recipeForm,
      product_id: productId,
    });
  };

  const handleSaveRecipe = async () => {
    if (editingRecipe && !isRecipeFormDirty) return;
    const { product_id, yield_qty, yield_unit, description } = recipeForm;
    if (!product_id) return alert.warning('Debes seleccionar un producto');

    setSaving(true);
    try {
      const url = editingRecipe ? `/recipes/${editingRecipe.id}` : '/recipes';
      const method = editingRecipe ? 'PUT' : 'POST';
      const res = await fetchWithAuth(url, {
        method,
        body: JSON.stringify({ product_id, description, yield_qty, yield_unit }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Error al guardar la composición');
      }
      setSaving(false);
      await alert.success(editingRecipe ? 'Composición actualizada' : 'Producto compuesto creado');
      closeRecipeModal();
      loadData();
    } catch (err) {
      alert.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openProductionModal = (recipe) => {
    setProductionRecipe(recipe);
    const rawMaterialWarehouse = warehouses.find(warehouse => warehouse.type === 'CENTRAL') ||
      warehouses[0];
    const productWarehouse = warehouses.find(warehouse => warehouse.type === 'SUCURSAL') ||
      rawMaterialWarehouse;
    setProductionForm({
      raw_material_warehouse_id: String(rawMaterialWarehouse?.id || ''),
      product_warehouse_id: String(productWarehouse?.id || ''),
      quantity: formatQuantity(recipe.yield_qty || 1)
    });
  };

  const showProductionStockWarning = async (result) => {
    if (!Array.isArray(result?.missing_components) || result.missing_components.length === 0) {
      return false;
    }

    const formatQuantity = value =>
      Number(value || 0).toLocaleString('es-EC', { maximumFractionDigits: 3 });
    const details = result.missing_components.map(component => {
      const unit = component.unit ? ` ${component.unit}` : '';
      const required = Number(component.required_quantity || 0);
      const warehouseAvailable = Number(component.warehouse_available_quantity || 0);
      const totalAvailable = Number(component.total_available_quantity || 0);
      const totalStockNote = totalAvailable < required
        ? ` (stock total: ${formatQuantity(totalAvailable)}${unit})`
        : '';
      return `${component.raw_material_name}: requiere ${formatQuantity(required)}${unit}, disponible en bodega ${formatQuantity(warehouseAvailable)}${unit}${totalStockNote}`;
    });

    await alert.warning(
      `Faltan componentes en ${result.warehouse_name || 'la bodega seleccionada'}: ${details.join('; ')}`,
      'Stock insuficiente'
    );
    return true;
  };

  const handleProduce = async () => {
    if (!productionRecipe || !productionForm.raw_material_warehouse_id ||
        !productionForm.product_warehouse_id) {
      return alert.warning('Selecciona la bodega de materias primas y la del producto terminado');
    }
    const quantity = Number(productionForm.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      return alert.warning('La cantidad a producir debe ser un número entero mayor que cero');
    }
    setSaving(true);
    try {
      const response = await fetchWithAuth('/production/batches', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productionRecipe.product_id,
          raw_material_warehouse_id: Number(productionForm.raw_material_warehouse_id),
          product_warehouse_id: Number(productionForm.product_warehouse_id),
          quantity
        })
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409 && await showProductionStockWarning(result)) {
          return;
        }
        throw new Error(result.error || 'No se pudo registrar la producción');
      }
      const rawMaterialWarehouseName = warehouses.find(
        warehouse => String(warehouse.id) === productionForm.raw_material_warehouse_id
      )?.name;
      const productWarehouseName = warehouses.find(
        warehouse => String(warehouse.id) === productionForm.product_warehouse_id
      )?.name;
      setSaving(false);
      await alert.success(
        `Producción registrada. Lote ${result.batch.batch_number}. Insumos descontados de ${
          rawMaterialWarehouseName || 'la bodega seleccionada'
        }; producto terminado agregado a ${productWarehouseName || 'la bodega seleccionada'}.`
      );
      setProductionRecipe(null);
      if (activeSection === 'production') {
        void loadProductionHistory();
      }
      await loadData();
    } catch (err) {
      if (err.response?.status === 409 && await showProductionStockWarning(err.response.data)) {
        return;
      }
      await alert.error(err.response?.data?.error || err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecipe = async (recipe) => {
    if (!await showConfirm({
      title: 'Desactivar composición',
      message: `¿Desactivar la composición de "${recipe.product_name}"?`,
      confirmText: 'Desactivar',
      danger: true,
    })) return;

    try {
      const res = await fetchWithAuth(`/recipes/${recipe.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Error al desactivar');
      }
      await alert.success('Composición desactivada');
      loadData();
    } catch (err) {
      alert.error(err.message);
    }
  };

  // ── Componentes: Cargar, Crear, Editar, Eliminar ─────────────────────
  const loadIngredients = useCallback(async (recipeId) => {
    setLoadingIngredients(true);
    try {
      const res = await fetchWithAuth(`/recipes/${recipeId}/ingredients`);
      if (!res.ok) throw new Error('Error al cargar componentes');
      const data = await res.json();
      setIngredients(Array.isArray(data) ? data : []);
    } catch (err) {
      alert.error(err.message);
    } finally {
      setLoadingIngredients(false);
    }
  }, [alert]);

  const openIngredientsModal = async (recipe) => {
    setCurrentRecipe(recipe);
    setShowIngredientsModal(true);
    await loadIngredients(recipe.id);
    setEditingIngredient(null);
    setIngredientForm({ ...EMPTY_INGREDIENT });
    setSelectedMaterialUnit('');
  };

  const closeIngredientsModal = () => {
    setShowIngredientsModal(false);
    setCurrentRecipe(null);
    setIngredients([]);
    setEditingIngredient(null);
  };

  // Cuando se selecciona una materia prima, auto-llenar unidad y costo
  const handleRawMaterialSelect = (materialId) => {
    const material = rawMaterials.find(m => String(m.id) === materialId);
    if (material) {
      setSelectedMaterialUnit(material.unit || 'unidad');
      setIngredientForm({ 
        ...ingredientForm, 
        raw_material_id: materialId,
        unit: material.unit || 'unidad',
        unit_cost: material.unit_cost ?? 0,
        conversion_factor: 1
      });
    } else {
      setIngredientForm({ 
        ...ingredientForm, 
        raw_material_id: materialId,
        unit: '',
        unit_cost: '',
        conversion_factor: 1
      });
      setSelectedMaterialUnit('');
    }
  };

  // Función para ver la estructura del producto compuesto
  const handleViewTree = async (recipe) => {
    try {
      await getRecipeTree(recipe.id);
      setShowTreeModal(true);
    } catch (err) {
      alert.error('Error al cargar la composición del producto');
    }
  };

  // Calcular costo total con conversión
  const calculateTotalCost = () => {
    const qty = Number(ingredientForm.quantity) || 0;
    const factor = Number(ingredientForm.conversion_factor) || 1;
    const cost = parseDecimalInput(ingredientForm.unit_cost) ?? 0;
    return factor > 0 ? (qty / factor) * cost : 0;
  };

  const handleSaveIngredient = async () => {
    const { raw_material_id, quantity, unit, unit_cost, conversion_factor } = ingredientForm;
    if (!raw_material_id) return alert.warning('Debes seleccionar una materia prima');

    setSaving(true);
    try {
      const factor = Number(conversion_factor || 1);
      if (factor <= 0) throw new Error('El factor de conversión debe ser mayor que cero');
      const parsedUnitCost = parseDecimalInput(unit_cost) ?? 0;
      const totalCost = (Number(quantity) / factor) * parsedUnitCost;
      
      const payload = { 
        raw_material_id, 
        quantity, 
        unit, 
        unit_cost: parsedUnitCost,
        conversion_factor: conversion_factor || 1,
        total_cost: totalCost
      };

      const url = editingIngredient
        ? `/recipes/${currentRecipe.id}/ingredients/${editingIngredient.id}`
        : `/recipes/${currentRecipe.id}/ingredients`;
      const method = editingIngredient ? 'PUT' : 'POST';
      
      const res = await fetchWithAuth(url, {
        method,
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Error al guardar el componente');
      }
      setSaving(false);
      await alert.success(editingIngredient ? 'Componente actualizado' : 'Componente agregado');
      setEditingIngredient(null);
      setIngredientForm({ ...EMPTY_INGREDIENT });
      setSelectedMaterialUnit('');
      loadIngredients(currentRecipe.id);
      loadData();
    } catch (err) {
      alert.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteIngredient = async (ingredient) => {
    if (!await showConfirm({
      title: 'Eliminar componente',
      message: `¿Eliminar "${ingredient.raw_material_name}"?`,
      confirmText: 'Eliminar',
      danger: true,
    })) return;

    try {
      const res = await fetchWithAuth(`/recipes/${currentRecipe.id}/ingredients/${ingredient.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Error al eliminar');
      }
      await alert.success('Componente eliminado');
      loadIngredients(currentRecipe.id);
      loadData();
    } catch (err) {
      alert.error(err.message);
    }
  };

  const startEditIngredient = (ingredient) => {
    setEditingIngredient(ingredient);
    setIngredientForm({
      raw_material_id: ingredient.raw_material_id || '',
      quantity: ingredient.quantity || 1,
      unit: ingredient.unit || '',
      unit_cost: ingredient.unit_cost || 0,
      conversion_factor: ingredient.conversion_factor || 1,
    });
    const material = rawMaterials.find(m => String(m.id) === String(ingredient.raw_material_id));
    setSelectedMaterialUnit(material?.unit || '');
  };

  // ── Filtrado ───────────────────────────────────────────────────────────
  const filteredRecipes = recipes.filter(r => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      (r.product_name || '').toLowerCase().includes(q) ||
      (r.category_name || '').toLowerCase().includes(q);
    const isActive = Boolean(r.is_active);
    const matchesStatus = statusFilter === 'all' ||
      (statusFilter === 'active' ? isActive : !isActive);

    return matchesSearch && matchesStatus;
  });
  const hasActiveFilters = Boolean(search.trim() || statusFilter !== 'all');

  // ── Columnas para productos compuestos ───────────────────────────────
  const recipeColumns = [
    {
      accessor: 'product_name',
      label: 'Producto',
      render: (item) => (
        <div>
          <div style={{ fontWeight: 600 }}>{item.product_name || '—'}</div>
          {item.description && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.description}</div>
          )}
        </div>
      ),
    },
    {
      accessor: 'yield',
      label: 'Producción base',
      render: (item) => `${formatQuantity(item.yield_qty)} ${item.yield_unit}`,
    },
    {
      accessor: 'total_cost',
      label: 'Costo total',
      render: item => (
        <span style={{ color: 'var(--success)', fontWeight: 700 }}>
          {formatProductionCost(item.total_cost)}
        </span>
      ),
    },
    {
      accessor: 'is_active',
      label: 'Estado',
      render: (item) => (
        <span className={`status-badge status-badge-${item.is_active ? 'active' : 'inactive'}`}>
          {item.is_active ? 'Activa' : 'Inactiva'}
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
          {(canCreateCompositions || canUpdateCompositions) && (
            <IconTextButton
              variant="success"
              size="sm"
              inline={true}
              icon={<Package size={12} />}
              onClick={() => openProductionModal(item)}
              disabled={!item.is_active || warehouses.length === 0}
              title="Registrar producción en una bodega"
            >
              Producir
            </IconTextButton>
          )}
          {(canCreateCompositions || canUpdateCompositions) && (
            <IconTextButton
              variant="info"
              size="sm"
              inline={true}
              icon={<BookOpen size={12} />}
              onClick={() => openIngredientsModal(item)}
              title="Gestionar componentes"
            >
              Componentes
            </IconTextButton>
          )}
          <IconTextButton
            variant="info"
            size="sm"
            inline={true}
            icon={<Layers size={12} />}
            onClick={() => handleViewTree(item)}
            title="Ver composición completa"
          >
            Composición
          </IconTextButton>
          {canUpdateCompositions && (
            <IconTextButton
              variant="blue"
              size="sm"
              inline={true}
              icon={<Edit2 size={12} />}
              onClick={() => openRecipeModal(item)}
              title="Editar composición"
            >
              Editar
            </IconTextButton>
          )}
          {canDeleteCompositions && (
            <IconTextButton
              variant="danger"
              size="sm"
              inline={true}
              icon={<Trash2 size={12} />}
              onClick={() => handleDeleteRecipe(item)}
              title={item.is_active ? 'Desactivar composición' : 'Eliminar composición'}
            >
              {item.is_active ? 'Desactivar' : 'Eliminar'}
            </IconTextButton>
          )}
        </ButtonGroup>
      ),
    },
  ];

  const productionHistoryColumns = [
    {
      accessor: 'batch_number',
      label: 'Lote',
      render: item => <strong>{item.batch_number}</strong>,
    },
    {
      accessor: 'product_name',
      label: 'Producto',
    },
    {
      accessor: 'quantity',
      label: 'Cantidad producida',
      render: item => `${formatQuantity(item.quantity)} ${item.yield_unit || ''}`.trim(),
    },
    {
      accessor: 'product_warehouse_name',
      label: 'Bodega destino',
      render: item => item.product_warehouse_name || '—',
    },
    {
      accessor: 'unit_cost',
      label: 'Costo unitario',
      render: item => formatProductionCost(item.unit_cost),
    },
    {
      accessor: 'total_cost',
      label: 'Costo total',
      render: item => formatProductionCost(item.total_cost),
    },
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: item => formatProductionDate(item.created_at),
    },
    {
      accessor: 'created_by_name',
      label: 'Registrado por',
      render: item => item.created_by_name || '—',
    },
    {
      accessor: 'actions',
      label: 'Detalle',
      align: 'center',
      searchable: false,
      render: item => (
        <IconTextButton
          variant="info"
          size="sm"
          inline={true}
          icon={<Eye size={13} />}
          onClick={() => void viewProductionBatchDetails(item)}
          title={`Ver detalle del lote ${item.batch_number}`}
        >
          Ver detalle
        </IconTextButton>
      ),
    },
  ];

  const productionMaterialColumns = [
    {
      accessor: 'raw_material_name',
      label: 'Materia prima',
      render: item => (
        <div>
          <strong>{item.raw_material_name}</strong>
          {item.raw_material_code && (
            <div className="production-history-muted">{item.raw_material_code}</div>
          )}
          {item.source_recipe_product_name && (
            <div className="production-history-muted">
              Receta: {item.source_recipe_product_name}
            </div>
          )}
        </div>
      ),
    },
    {
      accessor: 'quantity',
      label: 'Cantidad consumida',
      render: item => `${formatQuantity(item.quantity)} ${item.raw_material_unit || ''}`.trim(),
    },
    {
      accessor: 'unit_cost',
      label: 'Costo unitario',
      render: item => formatProductionCost(item.unit_cost),
    },
    {
      accessor: 'total_cost',
      label: 'Costo total',
      render: item => formatProductionCost(item.total_cost),
    },
    {
      accessor: 'fifo_allocations',
      label: 'Capas FIFO consumidas',
      render: item => Array.isArray(item.fifo_allocations) && item.fifo_allocations.length
        ? (
            <div className="production-history-allocation-list">
              {item.fifo_allocations.map(allocation => (
                <div key={allocation.fifo_lot_id}>
                  Lote {allocation.fifo_lot_id}: {formatQuantity(allocation.quantity)} × {formatProductionCost(allocation.unit_cost)}
                  {allocation.purchase_date ? ` · ${allocation.purchase_date}` : ''}
                </div>
              ))}
            </div>
          )
        : <span className="production-history-muted">Sin detalle FIFO registrado</span>,
    },
  ];

  const finishedLotColumns = [
    {
      accessor: 'id',
      label: 'Lote FIFO',
      render: item => <span className="production-history-id">{item.id}</span>,
    },
    {
      accessor: 'quantity',
      label: 'Cantidad inicial',
      render: item => formatQuantity(item.quantity),
    },
    {
      accessor: 'remaining_quantity',
      label: 'Cantidad restante',
      render: item => formatQuantity(item.remaining_quantity),
    },
    {
      accessor: 'unit_cost',
      label: 'Costo unitario',
      render: item => formatProductionCost(item.unit_cost),
    },
    {
      accessor: 'warehouse_name',
      label: 'Bodega',
      render: item => item.warehouse_name || '—',
    },
  ];

  // ── Render de fila con acciones ──────────────────────────────────────
  const renderRow = (item, index, visibleColumns = recipeColumns) => (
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

  // ── Toolbar con botón de Materias Primas ─────────────────────────────
  const toolbar = (
    <div className="inventory-recipes-toolbar">
      <div className="inventory-recipes-filter-control inventory-recipes-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar productos compuestos</span>
        <Input
          type="text"
          value={search}
          onChange={setSearch}
          size="sm"
          icon={<Search size={16} />}
          clearable
          className="inventory-recipes-search"
          aria-label="Buscar productos compuestos por nombre o categoría"
          placeholder="Buscar producto compuesto o categoría"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="inventory-recipes-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={[
            { value: 'all', label: 'Todos los estados' },
            { value: 'active', label: 'Activas' },
            { value: 'inactive', label: 'Inactivas' },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          ariaLabel="Estado"
          filterable={false}
          size="sm"
          className="inventory-recipes-status-filter"
        />
      </div>
      {hasActiveFilters && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<X size={14} />}
          onClick={() => {
            setSearch('');
            setStatusFilter('all');
          }}
          className="inventory-recipes-clear-filters"
        >
          Limpiar
        </IconTextButton>
      )}
      <div className="inventory-recipes-toolbar-actions">
        <ButtonGroup>
          {(canCreateCompositions || canUpdateCompositions || canDeleteCompositions) && (
            <IconTextButton
              variant="success"
              size="sm"
              icon={<Layers size={13} />}
              onClick={() => setShowMaterialsManager(true)}
              disabled={loading}
            >
              Materias primas
            </IconTextButton>
          )}
          {canCreateCompositions && (
            <IconTextButton
              variant="success"
              size="sm"
              icon={<Plus size={13} />}
              onClick={() => openRecipeModal()}
              disabled={saving || loading}
            >
              Nuevo producto compuesto
            </IconTextButton>
          )}
        </ButtonGroup>
      </div>
    </div>
  );

  // ── Botón de refrescar ────────────────────────────────────────────────
  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <RefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  if (loading) {
    return (
      <PageTemplate
        title="Productos compuestos"
        subtitle="Define componentes, calcula costos y fabrica productos con control de inventario"
        loading={false}
        error={error}
        onRetry={handleRefresh}
        theme="business"
        className="compact-page-template"
        headerAction={refreshButton}
      >
        <TableSkeleton
          rows={5}
          columns={5}
          title="Lista de productos compuestos"
          subtitle="Cargando productos compuestos..."
          columnWidths={['2fr', '1fr', '1fr', '1fr', '2fr']}
          toolbarWidth={180}
          showSearch={true}
        />
      </PageTemplate>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Productos compuestos"
      subtitle="Define componentes, calcula costos y fabrica productos con control de inventario"
      loading={loading}
      error={error}
      onRetry={handleRefresh}
      theme="business"
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <SectionTabs
        items={[
          { id: 'recipes', label: `Composiciones (${recipes.length})` },
          { id: 'production', label: `Producciones (${productionHistory.length})` },
        ]}
        activeKey={activeSection}
        onChange={setActiveSection}
        ariaLabel="Secciones de productos compuestos"
        idPrefix="inventory-recipes"
      />

      {activeSection === 'recipes' ? (
        <Table
          className="inventory-recipes-table"
          data={filteredRecipes}
          columns={recipeColumns}
          keyField="id"
          renderRow={renderRow}
          title="Lista de productos compuestos"
          subtitle={`${filteredRecipes.length} ${filteredRecipes.length === 1 ? 'producto compuesto' : 'productos compuestos'} registrados`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={10}
          itemsPerPageOptions={[10, 25, 50, 100]}
          loading={loading}
          emptyMessage={hasActiveFilters
            ? 'No hay productos compuestos que coincidan con los filtros'
            : 'No hay productos compuestos registrados'}
          striped={true}
          hoverable={true}
          bordered={false}
          compact={true}
        />
      ) : (
        <>
          {productionHistoryError && (
            <div className="production-history-error" role="alert">
              <span>{productionHistoryError}</span>
              <IconTextButton
                variant=""
                size="sm"
                icon={<RefreshCw size={13} />}
                onClick={() => void loadProductionHistory()}
                loading={productionHistoryLoading}
                disabled={productionHistoryLoading}
              >
                Reintentar
              </IconTextButton>
            </div>
          )}
          <Table
            className="inventory-production-history-table"
            data={productionHistory}
            columns={productionHistoryColumns}
            keyField="id"
            title="Historial de producción"
            subtitle={`${productionHistory.length} ${productionHistory.length === 1 ? 'producción registrada' : 'producciones registradas'}`}
            searchable={true}
            searchFields={['batch_number', 'product_name', 'created_by_name']}
            searchPlaceholder="Buscar por lote, producto o usuario"
            pagination={true}
            itemsPerPage={10}
            itemsPerPageOptions={[10, 25, 50, 100]}
            loading={productionHistoryLoading}
            emptyMessage={productionHistoryError
              ? 'No se pudo cargar el historial'
              : 'No hay producciones registradas'}
            striped={true}
            hoverable={true}
            bordered={false}
            compact={true}
          />
        </>
      )}

      <Modal
        isOpen={Boolean(selectedProductionBatch)}
        onClose={closeProductionBatchDetails}
        title={`Producción ${selectedProductionBatch?.batch_number || ''}`}
        size="full"
        className="production-history-modal"
      >
        {productionBatchDetailsLoading ? (
          <TableSkeleton rows={4} columns={4} title="Detalle de producción" />
        ) : productionBatchDetailsError ? (
          <div className="production-history-error" role="alert">
            {productionBatchDetailsError}
          </div>
        ) : productionBatchDetails ? (
          <>
            <div className="production-history-summary rd-kpi-strip">
              <div className="rd-kpi">
                <span className="rd-kpi-label">Producto terminado</span>
                <strong className="rd-kpi-value">{productionBatchDetails.batch.product_name || '—'}</strong>
              </div>
              <div className="rd-kpi">
                <span className="rd-kpi-label">Cantidad producida</span>
                <strong className="rd-kpi-value">
                  {formatQuantity(productionBatchDetails.batch.quantity)} {productionBatchDetails.batch.yield_unit || ''}
                </strong>
              </div>
              <div className="rd-kpi">
                <span className="rd-kpi-label">Costo unitario real</span>
                <strong className="rd-kpi-value">{formatProductionCost(productionBatchDetails.batch.unit_cost)}</strong>
              </div>
              <div className="rd-kpi">
                <span className="rd-kpi-label">Costo total</span>
                <strong className="rd-kpi-value">{formatProductionCost(productionBatchDetails.batch.total_cost)}</strong>
              </div>
              <div className="rd-kpi">
                <span className="rd-kpi-label">Bodega de insumos</span>
                <strong className="rd-kpi-value">{productionBatchDetails.batch.raw_material_warehouse_name || 'No disponible'}</strong>
              </div>
              <div className="rd-kpi">
                <span className="rd-kpi-label">Bodega de producto terminado</span>
                <strong className="rd-kpi-value">{productionBatchDetails.batch.product_warehouse_name || '—'}</strong>
              </div>
              <div className="rd-kpi">
                <span className="rd-kpi-label">Registrado por</span>
                <strong className="rd-kpi-value">{productionBatchDetails.batch.created_by_name || '—'}</strong>
              </div>
              <div className="rd-kpi">
                <span className="rd-kpi-label">Fecha</span>
                <strong className="rd-kpi-value">{formatProductionDate(productionBatchDetails.batch.created_at)}</strong>
              </div>
            </div>

            <section className="production-history-detail-section">
              <h3>Materias primas consumidas y costo FIFO</h3>
              <Table
                data={productionBatchDetails.consumed_materials || []}
                columns={productionMaterialColumns}
                keyField="id"
                searchable={false}
                pagination={false}
                emptyMessage="No hay detalle de consumo registrado"
                striped={true}
                hoverable={true}
                bordered={false}
                compact={true}
              />
            </section>

            <section className="production-history-detail-section">
              <h3>Lotes FIFO del producto terminado</h3>
              <Table
                data={productionBatchDetails.finished_lots || []}
                columns={finishedLotColumns}
                keyField="id"
                searchable={false}
                pagination={false}
                emptyMessage="No se encontraron lotes FIFO vinculados a esta producción"
                striped={true}
                hoverable={true}
                bordered={false}
                compact={true}
              />
            </section>
          </>
        ) : null}
      </Modal>

      {/* ── MODAL: CONFIGURAR COMPOSICIÓN ── */}
      <Modal
        isOpen={showRecipeModal}
        onClose={closeRecipeModal}
        title={editingRecipe ? 'Editar producto compuesto' : 'Nuevo producto compuesto'}
        size="sm"
        className="recipe-config-modal"
        footer={
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="sm"
              icon={<X size={14} />}
              onClick={closeRecipeModal}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            {(editingRecipe ? canUpdateCompositions : canCreateCompositions) && (
              <IconTextButton
                variant="success"
                size="sm"
                icon={<Check size={14} />}
                onClick={handleSaveRecipe}
                disabled={saving || !recipeForm.product_id ||
                  (Boolean(editingRecipe) && !isRecipeFormDirty)}
                loading={saving}
              >
                {editingRecipe ? 'Guardar composición' : 'Crear producto compuesto'}
              </IconTextButton>
            )}
          </ButtonGroup>
        }
      >
        <div className="user-form-fields">
          <div className="form-row">
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label>Producto compuesto *</label>
              <CustomCombobox forceDropup={false}
                options={products
                  .filter(p => p.product_type === 'MANUFACTURED' && p.is_active !== false)
                  .map(p => ({ label: p.name, value: String(p.id) }))}
                value={String(recipeForm.product_id || '')}
                onChange={handleProductSelect}
                placeholder="Seleccionar producto fabricado"
                filterable
                size="sm"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Producción base (cant.)</label>
              <Input
                type="number"
                value={recipeForm.yield_qty}
                onChange={(val) => setRecipeForm({ ...recipeForm, yield_qty: Number(val) })}
                size="sm"
              />
            </div>
            <div className="form-group">
              <label>Unidad producida</label>
              <Input
                value={recipeForm.yield_unit}
                onChange={(val) => setRecipeForm({ ...recipeForm, yield_unit: val })}
                placeholder="unidad, porción, litro..."
                size="sm"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label>Descripción de la composición</label>
              <Input
                type="textarea"
                className="recipe-config-description-input"
                rows={2}
                value={recipeForm.description}
                onChange={(val) => setRecipeForm({ ...recipeForm, description: val })}
                placeholder="Descripción o instrucciones..."
                size="sm"
              />
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(productionRecipe)}
        onClose={() => setProductionRecipe(null)}
        title={`Registrar producción: ${productionRecipe?.product_name || ''}`}
        size="md"
        className="production-modal"
        footer={
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="sm"
              onClick={() => setProductionRecipe(null)}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<Check size={14} />}
              onClick={handleProduce}
              disabled={saving || !productionForm.raw_material_warehouse_id ||
                !productionForm.product_warehouse_id ||
                !Number.isSafeInteger(Number(productionForm.quantity)) ||
                Number(productionForm.quantity) <= 0}
              loading={saving}
            >
              Registrar producción
            </IconTextButton>
          </ButtonGroup>
        }
      >
        <div className="production-entry-grid">
          <div className="form-group">
            <label>Bodega de insumos *</label>
            <CustomCombobox forceDropup={false}
              options={warehouses.map(warehouse => ({
                value: String(warehouse.id),
                label: `${warehouse.type === 'CENTRAL' ? 'Central' : warehouse.type === 'SUCURSAL' ? 'Sucursal' : 'Adicional'} · ${warehouse.name}`
              }))}
              value={productionForm.raw_material_warehouse_id}
              onChange={value => setProductionForm(current => ({
                ...current,
                raw_material_warehouse_id: value
              }))}
              placeholder="Seleccionar bodega de insumos"
              filterable
              size="sm"
            />
          </div>
          <div className="form-group">
            <label>Bodega de producto terminado *</label>
            <CustomCombobox forceDropup={false}
              options={warehouses.map(warehouse => ({
                value: String(warehouse.id),
                label: `${warehouse.type === 'CENTRAL' ? 'Central' : warehouse.type === 'SUCURSAL' ? 'Sucursal' : 'Adicional'} · ${warehouse.name}`
              }))}
              value={productionForm.product_warehouse_id}
              onChange={value => setProductionForm(current => ({
                ...current,
                product_warehouse_id: value
              }))}
              placeholder="Seleccionar bodega de destino"
              filterable
              size="sm"
            />
          </div>
          <div className="form-group">
            <label>Cant. a producir ({productionRecipe?.yield_unit || 'unidades'}) *</label>
            <Input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={productionForm.quantity}
              onChange={value => {
                if (/^\d*$/.test(value)) {
                  setProductionForm(current => ({ ...current, quantity: value }));
                }
              }}
              size="sm"
            />
            <small style={{ color: 'var(--text-muted)' }}>
              Ingresa una cantidad entera.
            </small>
            <small style={{ color: 'var(--text-muted)' }}>
              Producción base: {formatQuantity(productionRecipe?.yield_qty)} {productionRecipe?.yield_unit}
            </small>
          </div>
        </div>
        <small className="production-guidance" style={{ color: 'var(--text-muted)' }}>
          Los insumos se descuentan de la primera bodega y el producto terminado se suma a la segunda.
        </small>
      </Modal>

      {/* ── MODAL: GESTIÓN DE COMPONENTES ── */}
      <Modal
        isOpen={showIngredientsModal}
        onClose={closeIngredientsModal}
        title={`Componentes: ${currentRecipe?.product_name || ''}`}
        size="full"
        className="ingredients-management-modal"
        footer={
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="sm"
              icon={<X size={14} />}
              onClick={closeIngredientsModal}
            >
              Cerrar
            </IconTextButton>
          </ButtonGroup>
        }
      >
        <div className="ingredients-management">
          <div className="ingredient-form">
            <div className="component-entry-grid">
              <div className="form-group component-material-field">
                <label>Componente *</label>
                <CustomCombobox forceDropup={false}
                  options={rawMaterials
                    .filter(m => m.is_active !== false)
                    .map(m => ({ label: `${m.name} (${m.code})`, value: String(m.id) }))}
                  value={String(ingredientForm.raw_material_id || '')}
                  onChange={handleRawMaterialSelect}
                  placeholder="Seleccionar componente"
                  filterable
                  size="sm"
                />
              </div>
              <div className="form-group">
                <label>Cantidad</label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={ingredientForm.quantity}
                  onChange={(val) => setIngredientForm({ ...ingredientForm, quantity: Number(val) })}
                  size="sm"
                />
              </div>
              <div className="form-group">
                <label>Unidad de uso</label>
                <CustomCombobox forceDropup={false}
                  options={UNIT_OPTIONS}
                  value={ingredientForm.unit || selectedMaterialUnit}
                  onChange={(val) => setIngredientForm({ ...ingredientForm, unit: val })}
                  placeholder="Unidad"
                  filterable
                  size="sm"
                />
              </div>
              <div className="form-group">
                <label>Factor de conversión</label>
                <Input
                  type="number"
                  min="0"
                  step="0.001"
                  value={ingredientForm.conversion_factor || 1}
                  onChange={(val) => setIngredientForm({ ...ingredientForm, conversion_factor: Number(val) })}
                  placeholder="1"
                  size="sm"
                />
                <small className="component-conversion-hint">
                  1 {selectedMaterialUnit || 'unidad'} = {ingredientForm.conversion_factor || 1} {ingredientForm.unit || 'unidad'}
                </small>
              </div>
              <div className="form-group">
                <label>Costo unitario</label>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={ingredientForm.unit_cost === ''
                    ? ''
                    : String(ingredientForm.unit_cost)}
                  onChange={(val) => setIngredientForm(current => ({
                    ...current,
                    unit_cost: normalizeDecimalInput(val, 5)
                  }))}
                  placeholder="0.00000"
                  size="sm"
                />
              </div>
              <div className="component-entry-actions">
                {(editingIngredient ? canUpdateCompositions : (canCreateCompositions || canUpdateCompositions)) && (
                  <IconTextButton
                    variant="success"
                    size="sm"
                    icon={editingIngredient ? <Check size={14} /> : <Plus size={14} />}
                    onClick={handleSaveIngredient}
                    disabled={saving || !ingredientForm.raw_material_id}
                    loading={saving}
                  >
                    {editingIngredient ? 'Actualizar' : 'Agregar'}
                  </IconTextButton>
                )}
                {editingIngredient && (
                  <IconTextButton
                    variant=""
                    size="sm"
                    onClick={() => {
                      setEditingIngredient(null);
                      setIngredientForm({ ...EMPTY_INGREDIENT });
                      setSelectedMaterialUnit('');
                    }}
                  >
                    Cancelar
                  </IconTextButton>
                )}
              </div>
            </div>
            {ingredientForm.raw_material_id && (
              <div className="ingredient-form-summary" style={{ color: 'var(--text-muted)' }}>
                <span>Unidad base: <strong>{selectedMaterialUnit || '—'}</strong></span>
                <span>
                  Costo total: <strong style={{ color: 'var(--success)' }}>
                    ${formatDecimalInput(calculateTotalCost())}
                  </strong>
                </span>
                {ingredientForm.conversion_factor > 1 && (
                  <span className="ingredient-conversion-warning" style={{ color: 'var(--warning)' }}>
                    ⚠️ Conversión: 1 {selectedMaterialUnit} = {ingredientForm.conversion_factor} {ingredientForm.unit}
                  </span>
                )}
              </div>
            )}
          </div>

          {loadingIngredients ? (
            <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>Cargando componentes...</div>
          ) : ingredients.length === 0 ? (
            <div className="ingredients-empty-state" style={{ color: 'var(--text-muted)' }}>
              <Package size={24} style={{ opacity: 0.3 }} />
              Este producto compuesto todavía no tiene componentes
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="table table-striped table-hover ingredients-table">
                <thead>
                  <tr>
                    <th>Componente (materia prima)</th>
                    <th>Código</th>
                    <th>Cantidad</th>
                    <th>Unidad</th>
                    <th>Factor conv.</th>
                    <th>Costo unit.</th>
                    <th>Costo total</th>
                    <th style={{ width: 190 }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {ingredients.map((ing, idx) => (
                    <tr key={ing.id} style={{ background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                      <td style={{ fontWeight: 500 }}>{ing.raw_material_name}</td>
                      <td>{ing.code || '—'}</td>
                      <td>{ing.quantity}</td>
                      <td>{ing.unit || '—'}</td>
                      <td>{ing.conversion_factor || 1}</td>
                      <td>${formatDecimalInput(ing.unit_cost)}</td>
                      <td style={{ fontWeight: 700, color: 'var(--success)' }}>
                        ${formatDecimalInput(ing.total_cost)}
                      </td>
                      <td>
                        <ButtonGroup className="ingredients-row-actions">
                          {canUpdateCompositions && (
                            <IconTextButton
                              variant="blue"
                              size="xs"
                              icon={<Edit2 size={12} />}
                              onClick={() => startEditIngredient(ing)}
                              title="Editar componente"
                            >
                              Editar
                            </IconTextButton>
                          )}
                          {canDeleteCompositions && (
                            <IconTextButton
                              variant="danger"
                              size="xs"
                              icon={<Trash2 size={12} />}
                              onClick={() => handleDeleteIngredient(ing)}
                              title="Eliminar componente"
                            >
                              Eliminar
                            </IconTextButton>
                          )}
                        </ButtonGroup>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="ingredients-total-summary" style={{ color: 'var(--text-muted)' }}>
            {ingredients.length} componente(s) · Costo total: ${formatDecimalInput(
              ingredients.reduce((sum, i) => sum + Number(i.total_cost || 0), 0)
            )}
          </div>
        </div>
      </Modal>

      {/* ── MODAL: ESTRUCTURA DEL PRODUCTO ── */}
      <Modal
        isOpen={showTreeModal}
        onClose={() => setShowTreeModal(false)}
        title="Composición del producto"
        size="lg"
        className="recipe-tree-modal"
        footer={
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="sm"
              icon={<X size={14} />}
              onClick={() => setShowTreeModal(false)}
            >
              Cerrar
            </IconTextButton>
          </ButtonGroup>
        }
      >
        {treeLoading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>Cargando composición del producto...</div>
        ) : recipeTree ? (
          <RecipeTreeView recipe={recipeTree} />
        ) : (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
            No se pudo cargar la composición del producto
          </div>
        )}
      </Modal>

      {/* ── MODAL: GESTIÓN DE MATERIAS PRIMAS ── */}
      <RawMaterialsManager
        isOpen={showMaterialsManager}
        onClose={() => setShowMaterialsManager(false)}
        onRefresh={loadData}
      />
    </PageTemplate>
  );
}