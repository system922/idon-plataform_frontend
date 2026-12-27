import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  FiAlertCircle,
  FiArchive,
  FiChevronDown,
  FiCreditCard,
  FiEdit2,
  FiHash,
  FiPlus,
  FiPower,
  FiTrash2,
  FiX
} from 'react-icons/fi';
import { api, getOwnerBusinessHeaders } from '../../config/api';
import { useSession } from '../../context/SessionContext';
import Table from '../../components/General/Table';
import TableSkeleton from '../../components/General/TableSkeleton';
import { ButtonGroup, IconTextButton } from '../../components/General/Button';
import './BranchesPage.css';
import './WarehousesPage.css';

const EMPTY_FORM = {
  code: '',
  name: '',
  address: '',
  phone: '',
  sri_establishment_code: ''
};

const EMPTY_POINT_FORM = {
  code: '',
  description: '',
  sri_environment: '1'
};

const EMPTY_WAREHOUSE_FORM = {
  code: '',
  name: '',
  type: 'SUCURSAL',
  description: ''
};

const getSriEnvironmentLabel = (environment) =>
  String(environment) === '2' ? 'Producción' : 'Pruebas';

const getSriDocumentLabel = (documentType) => ({
  '01': 'Factura',
  '04': 'Nota de crédito',
  '05': 'Nota de débito',
  '06': 'Guía de remisión',
  '07': 'Comprobante de retención'
}[String(documentType)] || `Comprobante ${documentType}`);

function getErrorMessage(error, fallback) {
  return error.response?.data?.message ||
    error.response?.data?.error ||
    error.message ||
    fallback;
}

export default function BranchesPage() {
  const { selectedBusiness, businesses, selectBusiness } = useSession();
  const { refreshOwnerTree, ownerBusinesses = [] } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const businessId = searchParams.get('businessId') || selectedBusiness?.id;
  const selectedOwnerBusiness =
    ownerBusinesses.find(business => String(business.id) === String(businessId)) ||
    businesses.find(business => String(business.id) === String(businessId));
  const selectedSchemaName = selectedOwnerBusiness?.schemaName ||
    selectedOwnerBusiness?.schema_name || null;
  const businessContextReady = Boolean(
    businessId && String(selectedBusiness?.id) === String(businessId)
  );
  const ownerHeaders = useMemo(
    () => getOwnerBusinessHeaders(businessId),
    [businessId]
  );
  const warehouseLoadRequestRef = useRef(0);
  const emissionPointLoadRequestRef = useRef(0);
  const sequenceRequestRef = useRef(0);
  const activeBusinessIdRef = useRef(businessId == null ? null : String(businessId));
  const previousBusinessIdRef = useRef(businessId == null ? null : String(businessId));
  activeBusinessIdRef.current = businessId == null ? null : String(businessId);
  const queryOpenKeyRef = useRef(null);
  const [branches, setBranches] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseLoadError, setWarehouseLoadError] = useState('');
  const [expandedBranchId, setExpandedBranchId] = useState(null);
  const [emissionPointsByBranch, setEmissionPointsByBranch] = useState({});
  const [loadingEmissionBranchId, setLoadingEmissionBranchId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deactivatingId, setDeactivatingId] = useState(null);
  const [pageError, setPageError] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [pointModalOpen, setPointModalOpen] = useState(false);
  const [pointBranch, setPointBranch] = useState(null);
  const [editingPoint, setEditingPoint] = useState(null);
  const [pointForm, setPointForm] = useState(EMPTY_POINT_FORM);
  const [pointSaving, setPointSaving] = useState(false);
  const [pointModalError, setPointModalError] = useState('');
  const [deactivatingPointId, setDeactivatingPointId] = useState(null);
  const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
  const [warehouseModalBranch, setWarehouseModalBranch] = useState(null);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [warehouseForm, setWarehouseForm] = useState(EMPTY_WAREHOUSE_FORM);
  const [warehouseSaving, setWarehouseSaving] = useState(false);
  const [warehouseModalError, setWarehouseModalError] = useState('');
  const [changingWarehouseStatusId, setChangingWarehouseStatusId] = useState(null);
  const [sequenceModalPoint, setSequenceModalPoint] = useState(null);
  const [sequences, setSequences] = useState([]);
  const [sequenceDrafts, setSequenceDrafts] = useState({});
  const [sequencesLoading, setSequencesLoading] = useState(false);
  const [sequencesLoaded, setSequencesLoaded] = useState(false);
  const [sequenceSavingId, setSequenceSavingId] = useState(null);
  const [sequencesError, setSequencesError] = useState('');
  const [sequencesSuccess, setSequencesSuccess] = useState('');

  useLayoutEffect(() => {
    if (!businessId) return;
    const currentSchemaName = selectedBusiness?.schemaName ||
      selectedBusiness?.schema_name || null;
    if (
      String(selectedBusiness?.id) === String(businessId) &&
      (!selectedSchemaName || currentSchemaName === selectedSchemaName)
    ) return;

    selectBusiness(businessId).then(result => {
      if (!result.success) {
        setPageError(getErrorMessage(
          { message: result.error },
          'No se pudo cambiar a la empresa seleccionada'
        ));
        setLoading(false);
      }
    });
  }, [
    businessId,
    selectedBusiness?.id,
    selectedBusiness?.schemaName,
    selectedBusiness?.schema_name,
    selectedOwnerBusiness,
    selectedSchemaName,
    selectBusiness
  ]);

  useLayoutEffect(() => {
    const nextBusinessId = businessId == null ? null : String(businessId);
    const previousBusinessId = previousBusinessIdRef.current;
    previousBusinessIdRef.current = nextBusinessId;
    if (previousBusinessId === nextBusinessId) return;

    warehouseLoadRequestRef.current += 1;
    emissionPointLoadRequestRef.current += 1;
    sequenceRequestRef.current += 1;
    queryOpenKeyRef.current = null;
    setBranches([]);
    setWarehouses([]);
    setWarehouseLoadError('');
    setPageError('');
    setLoading(Boolean(nextBusinessId));
    setExpandedBranchId(null);
    setEmissionPointsByBranch({});
    setLoadingEmissionBranchId(null);
    setModalOpen(false);
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setPointModalOpen(false);
    setPointBranch(null);
    setEditingPoint(null);
    setPointForm(EMPTY_POINT_FORM);
    setPointModalError('');
    setPointSaving(false);
    setDeactivatingPointId(null);
    setWarehouseModalOpen(false);
    setWarehouseModalBranch(null);
    setEditingWarehouse(null);
    setWarehouseForm({ ...EMPTY_WAREHOUSE_FORM });
    setWarehouseModalError('');
    setWarehouseSaving(false);
    setChangingWarehouseStatusId(null);
    setSaving(false);
    setDeactivatingId(null);
    setSequenceModalPoint(null);
    setSequences([]);
    setSequenceDrafts({});
    setSequencesLoaded(false);
    setSequencesLoading(false);
    setSequenceSavingId(null);
    setSequencesError('');
    setSequencesSuccess('');

    if (previousBusinessId && nextBusinessId) {
      setSearchParams(current => {
        const next = new URLSearchParams(current);
        next.delete('branchId');
        next.delete('emissionPointId');
        return next;
      }, { replace: true });
    }
  }, [businessId, setSearchParams]);

  const loadBranches = useCallback(async () => {
    const requestId = ++warehouseLoadRequestRef.current;
    const requestBusinessId = businessId == null ? null : String(businessId);
    setLoading(true);
    setPageError('');
    setWarehouseLoadError('');
    setWarehouses([]);

    if (!businessId) {
      setBranches([]);
      setPageError('Selecciona una empresa para consultar sus sucursales');
      if (requestId === warehouseLoadRequestRef.current) setLoading(false);
      return false;
    }
    if (!businessContextReady) return false;

    try {
      const [branchesResult, warehousesResult] = await Promise.allSettled([
        api.get('/branches', { headers: ownerHeaders }),
        api.get('/warehouses', { headers: ownerHeaders })
      ]);
      if (
        requestId !== warehouseLoadRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return false;
      if (warehousesResult.status === 'fulfilled') {
        const warehouseResponse = warehousesResult.value;
        if (
          warehouseResponse.data?.success === true &&
          Array.isArray(warehouseResponse.data?.data)
        ) {
          setWarehouses(warehouseResponse.data.data);
        } else {
          setWarehouseLoadError('El servidor devolvió una respuesta inválida al listar bodegas');
        }
      } else {
        setWarehouseLoadError(getErrorMessage(
          warehousesResult.reason,
          'No se pudieron cargar las bodegas'
        ));
      }

      if (branchesResult.status === 'rejected') throw branchesResult.reason;
      const response = branchesResult.value;
      if (response.data?.success !== true || !Array.isArray(response.data?.data)) {
        throw new Error('El servidor devolvió una respuesta inválida al listar sucursales');
      }
      setBranches(response.data.data);
      return true;
    } catch (error) {
      if (
        requestId !== warehouseLoadRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return false;
      setPageError(getErrorMessage(error, 'No se pudieron cargar las sucursales'));
      return false;
    } finally {
      if (
        requestId === warehouseLoadRequestRef.current &&
        requestBusinessId === activeBusinessIdRef.current
      ) setLoading(false);
    }
  }, [businessContextReady, businessId, ownerHeaders]);

  const loadEmissionPoints = useCallback(async (branchId) => {
    const key = String(branchId);
    const requestId = ++emissionPointLoadRequestRef.current;
    const requestBusinessId = businessId == null ? null : String(businessId);
    if (!businessId) {
      setPageError('Selecciona una empresa para consultar sus puntos de emisión');
      return false;
    }
    if (!businessContextReady) return false;

    setLoadingEmissionBranchId(key);
    setPageError('');

    try {
      const response = await api.get(
        `/branches/${encodeURIComponent(key)}/emission-points`,
        { headers: ownerHeaders }
      );
      if (
        requestId !== emissionPointLoadRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return false;
      if (response.data?.success !== true || !Array.isArray(response.data?.data)) {
        throw new Error('El servidor devolvió una respuesta inválida al listar cajas');
      }
      setEmissionPointsByBranch(current => ({
        ...current,
        [key]: response.data.data
      }));
      return true;
    } catch (error) {
      if (
        requestId !== emissionPointLoadRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return false;
      setPageError(getErrorMessage(error, 'No se pudieron cargar los puntos de emisión'));
      return false;
    } finally {
      if (
        requestId === emissionPointLoadRequestRef.current &&
        requestBusinessId === activeBusinessIdRef.current
      ) {
        setLoadingEmissionBranchId(current => current === key ? null : current);
      }
    }
  }, [businessContextReady, businessId, ownerHeaders]);

  useEffect(() => {
    loadBranches();
    return () => {
      warehouseLoadRequestRef.current += 1;
    };
  }, [loadBranches]);

  const queryBranchId = searchParams.get('branchId');
  useEffect(() => {
    if (!queryBranchId) {
      queryOpenKeyRef.current = null;
      return undefined;
    }

    const requestKey = `${businessId || ''}:${queryBranchId}`;
    if (
      queryOpenKeyRef.current === requestKey ||
      !branches.some(branch => String(branch.id) === queryBranchId)
    ) return undefined;

    queryOpenKeyRef.current = requestKey;
    const openBranch = async () => {
      setExpandedBranchId(queryBranchId);
      if (queryOpenKeyRef.current === requestKey) {
        await loadEmissionPoints(queryBranchId);
      }
    };

    openBranch();
    return undefined;
  }, [branches, businessId, loadEmissionPoints, queryBranchId]);

  const toggleBranchDetails = async (branch) => {
    const branchId = String(branch.id);
    if (expandedBranchId === branchId) {
      setExpandedBranchId(null);
      setSearchParams(current => {
        const next = new URLSearchParams(current);
        next.delete('branchId');
        next.delete('emissionPointId');
        return next;
      });
      return;
    }

    setPageError('');
    setExpandedBranchId(branchId);
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      if (businessId) next.set('businessId', String(businessId));
      next.set('branchId', branchId);
      next.delete('emissionPointId');
      return next;
    });
  };

  const openCreateModal = () => {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (branch) => {
    setEditingBranch(branch);
    setForm({
      code: branch.code || '',
      name: branch.name || '',
      address: branch.address || '',
      phone: branch.phone || '',
      sri_establishment_code: branch.sri_establishment_code || ''
    });
    setModalError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setModalError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const requestBusinessId = activeBusinessIdRef.current;
    setSaving(true);
    setModalError('');

    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      address: form.address.trim(),
      phone: form.phone.trim(),
      sri_establishment_code: form.sri_establishment_code.trim()
    };

    try {
      if (editingBranch) {
        await api.put(`/branches/${editingBranch.id}`, payload, { headers: ownerHeaders });
      } else {
        await api.post('/branches', payload, { headers: ownerHeaders });
      }

      if (requestBusinessId !== activeBusinessIdRef.current) return;
      setModalOpen(false);
      setEditingBranch(null);
      setForm(EMPTY_FORM);
      await loadBranches();
      await refreshOwnerTree();
    } catch (error) {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setModalError(getErrorMessage(error, 'No se pudo guardar la sucursal'));
      }
    } finally {
      if (requestBusinessId === activeBusinessIdRef.current) setSaving(false);
    }
  };

  const handleDeactivate = async (branch) => {
    if (!window.confirm(`¿Desactivar la sucursal "${branch.name}"?`)) return;

    const requestBusinessId = activeBusinessIdRef.current;
    setDeactivatingId(branch.id);
    setPageError('');
    try {
      await api.delete(`/branches/${branch.id}`, { headers: ownerHeaders });
      if (requestBusinessId !== activeBusinessIdRef.current) return;
      await loadBranches();
      await refreshOwnerTree();
    } catch (error) {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setPageError(getErrorMessage(error, 'No se pudo desactivar la sucursal'));
      }
    } finally {
      if (requestBusinessId === activeBusinessIdRef.current) setDeactivatingId(null);
    }
  };

  const openCreatePointModal = (branch) => {
    setPointBranch(branch);
    setEditingPoint(null);
    setPointForm(EMPTY_POINT_FORM);
    setPointModalError('');
    setPointModalOpen(true);
  };

  const openEditPointModal = (branch, point) => {
    setPointBranch(branch);
    setEditingPoint(point);
    setPointForm({
      code: point.code || '',
      description: point.description || '',
      sri_environment: String(point.sri_environment ?? '1')
    });
    setPointModalError('');
    setPointModalOpen(true);
  };

  const closePointModal = () => {
    if (pointSaving) return;
    setPointModalOpen(false);
    setPointBranch(null);
    setEditingPoint(null);
    setPointForm(EMPTY_POINT_FORM);
    setPointModalError('');
  };

  const openCreateWarehouseModal = (branch) => {
    setWarehouseModalBranch(branch);
    setEditingWarehouse(null);
    setWarehouseForm({ ...EMPTY_WAREHOUSE_FORM });
    setWarehouseModalError('');
    setWarehouseModalOpen(true);
  };

  const openEditWarehouseModal = (branch, warehouse) => {
    setWarehouseModalBranch(branch);
    setEditingWarehouse(warehouse);
    setWarehouseForm({
      code: warehouse.code || '',
      name: warehouse.name || '',
      type: warehouse.type || 'SUCURSAL',
      description: warehouse.description || ''
    });
    setWarehouseModalError('');
    setWarehouseModalOpen(true);
  };

  const openEditCentralWarehouseModal = (warehouse) => {
    setWarehouseModalBranch(null);
    setEditingWarehouse(warehouse);
    setWarehouseForm({
      code: warehouse.code || '',
      name: warehouse.name || '',
      type: 'CENTRAL',
      description: warehouse.description || ''
    });
    setWarehouseModalError('');
    setWarehouseModalOpen(true);
  };

  const closeWarehouseModal = () => {
    if (warehouseSaving) return;
    setWarehouseModalOpen(false);
    setWarehouseModalBranch(null);
    setEditingWarehouse(null);
    setWarehouseForm({ ...EMPTY_WAREHOUSE_FORM });
    setWarehouseModalError('');
  };

  const handleWarehouseSubmit = async (event) => {
    event.preventDefault();
    if (!editingWarehouse && !warehouseModalBranch) return;

    const isCentral = editingWarehouse?.type === 'CENTRAL';
    const branchId = isCentral ? null : Number(warehouseModalBranch?.id);
    if (!isCentral && (!Number.isSafeInteger(branchId) || branchId <= 0)) {
      setWarehouseModalError('No se pudo determinar la sucursal de esta bodega.');
      return;
    }

    setWarehouseSaving(true);
    setWarehouseModalError('');
    const payload = {
      code: warehouseForm.code.trim(),
      name: warehouseForm.name.trim(),
      type: isCentral ? 'CENTRAL' : warehouseForm.type,
      branch_id: branchId,
      description: warehouseForm.description.trim() || null
    };
    if (!editingWarehouse || isCentral) payload.active = true;
    const requestBusinessId = activeBusinessIdRef.current;

    try {
      if (editingWarehouse) {
        await api.put(
          `/warehouses/${encodeURIComponent(editingWarehouse.id)}`,
          payload,
          { headers: ownerHeaders }
        );
      } else {
        await api.post('/warehouses', payload, { headers: ownerHeaders });
      }

      if (requestBusinessId !== activeBusinessIdRef.current) return;
      setWarehouseModalOpen(false);
      setWarehouseModalBranch(null);
      setEditingWarehouse(null);
      setWarehouseForm({ ...EMPTY_WAREHOUSE_FORM });
      await loadBranches();
    } catch (error) {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setWarehouseModalError(getErrorMessage(error, 'No se pudo guardar la bodega'));
      }
    } finally {
      if (requestBusinessId === activeBusinessIdRef.current) setWarehouseSaving(false);
    }
  };

  const changeWarehouseStatus = async (warehouse) => {
    if (warehouse.type === 'CENTRAL') return;
    const nextActive = !warehouse.active;
    const action = nextActive ? 'activar' : 'desactivar';
    if (!window.confirm(`¿Confirmas ${action} la bodega "${warehouse.name}"?`)) return;

    const requestBusinessId = activeBusinessIdRef.current;
    setChangingWarehouseStatusId(String(warehouse.id));
    setPageError('');
    try {
      await api.patch(
        `/warehouses/${encodeURIComponent(warehouse.id)}/status`,
        { active: nextActive },
        { headers: ownerHeaders }
      );
      if (requestBusinessId !== activeBusinessIdRef.current) return;
      await loadBranches();
    } catch (error) {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setPageError(getErrorMessage(error, `No se pudo ${action} la bodega`));
      }
    } finally {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setChangingWarehouseStatusId(null);
      }
    }
  };

  const handlePointSubmit = async (event) => {
    event.preventDefault();
    if (!pointBranch) return;

    setPointSaving(true);
    setPointModalError('');
    const branchId = String(pointBranch.id);
    const payload = {
      code: pointForm.code.trim(),
      description: pointForm.description.trim(),
      sri_environment: pointForm.sri_environment
    };
    const requestBusinessId = activeBusinessIdRef.current;

    try {
      if (editingPoint) {
        await api.put(
          `/branches/${encodeURIComponent(branchId)}/emission-points/${encodeURIComponent(editingPoint.id)}`,
          {
            description: payload.description,
            sri_environment: payload.sri_environment
          },
          { headers: ownerHeaders }
        );
      } else {
        await api.post(
          `/branches/${encodeURIComponent(branchId)}/emission-points`,
          payload,
          { headers: ownerHeaders }
        );
      }

      if (requestBusinessId !== activeBusinessIdRef.current) return;
      setPointModalOpen(false);
      setPointBranch(null);
      setEditingPoint(null);
      setPointForm(EMPTY_POINT_FORM);
      await loadEmissionPoints(branchId);
      await refreshOwnerTree();
    } catch (error) {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setPointModalError(getErrorMessage(error, 'No se pudo guardar el punto de emisión'));
      }
    } finally {
      if (requestBusinessId === activeBusinessIdRef.current) setPointSaving(false);
    }
  };

  const handleDeactivatePoint = async (branch, point) => {
    const pointName = point.description || `Caja ${point.code}`;
    if (!window.confirm(`¿Inactivar "${pointName}"?`)) return;

    const branchId = String(branch.id);
    const requestBusinessId = activeBusinessIdRef.current;
    setDeactivatingPointId(String(point.id));
    setPageError('');
    try {
      await api.delete(
        `/branches/${encodeURIComponent(branchId)}/emission-points/${encodeURIComponent(point.id)}`,
        { headers: ownerHeaders }
      );
      if (requestBusinessId !== activeBusinessIdRef.current) return;
      await loadEmissionPoints(branchId);
      await refreshOwnerTree();
    } catch (error) {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setPageError(getErrorMessage(error, 'No se pudo inactivar el punto de emisión'));
      }
    } finally {
      if (requestBusinessId === activeBusinessIdRef.current) {
        setDeactivatingPointId(null);
      }
    }
  };

  const openSequencesModal = async (branch, point) => {
    const branchId = String(branch.id);
    const pointId = String(point.id);
    const requestBusinessId = businessId == null ? null : String(businessId);
    const requestId = ++sequenceRequestRef.current;
    if (
      !businessId ||
      !Number.isSafeInteger(Number(branchId)) ||
      Number(branchId) <= 0 ||
      !Number.isSafeInteger(Number(pointId)) ||
      Number(pointId) <= 0 ||
      String(point.branch_id) !== branchId
    ) {
      setSequenceModalPoint({ branch, point });
      setSequencesError('La caja no pertenece a la sucursal de la empresa seleccionada.');
      setSequences([]);
      setSequenceDrafts({});
      setSequencesLoaded(false);
      setSequencesLoading(false);
      return;
    }

    setSequenceModalPoint({ branch, point, businessId: requestBusinessId });
    setSequences([]);
    setSequenceDrafts({});
    setSequencesLoaded(false);
    setSequencesError('');
    setSequencesSuccess('');
    setSequencesLoading(true);

    try {
      const response = await api.get(
        `/branches/${encodeURIComponent(branchId)}/emission-points/${encodeURIComponent(pointId)}/sequences`,
        { headers: ownerHeaders }
      );
      if (
        requestId !== sequenceRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return;
      if (response.data?.success !== true || !Array.isArray(response.data?.data)) {
        throw new Error('El servidor devolvió una respuesta inválida al listar secuenciales');
      }
      setSequences(response.data.data);
      setSequencesLoaded(true);
      setSequenceDrafts(response.data.data.reduce((drafts, sequence) => ({
        ...drafts,
        [sequence.id]: String(sequence.current_sequence ?? 0)
      }), {}));
    } catch (error) {
      if (
        requestId !== sequenceRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return;
      setSequencesError(getErrorMessage(error, 'No se pudieron cargar los secuenciales'));
    } finally {
      if (
        requestId === sequenceRequestRef.current &&
        requestBusinessId === activeBusinessIdRef.current
      ) setSequencesLoading(false);
    }
  };

  const saveSequence = async (sequence) => {
    const sequenceValue = sequenceDrafts[sequence.id] ?? '';
    const currentSequence = /^\d+$/.test(sequenceValue) ? Number(sequenceValue) : NaN;
    if (!Number.isSafeInteger(currentSequence) || currentSequence < 0 || currentSequence > 999999999) {
      setSequencesError('Ingresa un secuencial entero entre 0 y 999999999.');
      setSequencesSuccess('');
      return;
    }

    setSequenceSavingId(String(sequence.id));
    setSequencesError('');
    setSequencesSuccess('');
    const requestId = sequenceRequestRef.current;
    const requestBusinessId = sequenceModalPoint?.businessId;
    try {
      const branchId = sequenceModalPoint.branch.id;
      const pointId = sequenceModalPoint.point.id;
      const response = await api.put(
        `/branches/${encodeURIComponent(branchId)}/emission-points/${encodeURIComponent(pointId)}/sequences/${encodeURIComponent(sequence.id)}`,
        { current_sequence: currentSequence },
        { headers: ownerHeaders }
      );
      if (
        requestId !== sequenceRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return;
      if (response.data?.success !== true || !response.data?.data) {
        throw new Error('El servidor devolvió una respuesta inválida al actualizar el secuencial');
      }

      const updatedSequence = response.data.data;
      setSequences(current => current.map(item =>
        String(item.id) === String(updatedSequence.id) ? updatedSequence : item
      ));
      setSequenceDrafts(current => ({
        ...current,
        [updatedSequence.id]: String(updatedSequence.current_sequence)
      }));
      setSequencesSuccess('Secuencial actualizado correctamente.');
    } catch (error) {
      if (
        requestId !== sequenceRequestRef.current ||
        requestBusinessId !== activeBusinessIdRef.current
      ) return;
      setSequencesError(getErrorMessage(error, 'No se pudo actualizar el secuencial'));
    } finally {
      if (
        requestId === sequenceRequestRef.current &&
        requestBusinessId === activeBusinessIdRef.current
      ) setSequenceSavingId(null);
    }
  };

  const closeSequencesModal = () => {
    sequenceRequestRef.current += 1;
    setSequenceModalPoint(null);
    setSequences([]);
    setSequenceDrafts({});
    setSequencesLoaded(false);
    setSequencesError('');
    setSequencesSuccess('');
  };

  const centralWarehouse = warehouses.find(warehouse => warehouse.type === 'CENTRAL');
  const branchColumns = useMemo(() => [
    { accessor: 'code', label: 'Código' },
    { accessor: 'name', label: 'Sucursal' },
    { accessor: 'address', label: 'Dirección' },
    { accessor: 'phone', label: 'Teléfono' },
    { accessor: 'sri_establishment_code', label: 'Establecimiento SRI' },
    { accessor: 'active', label: 'Estado' },
    { accessor: 'actions', label: 'Acciones', align: 'center', searchable: false }
  ], []);

  const renderBranchRow = (branch) => {
    const branchId = String(branch.id);
    const expanded = expandedBranchId === branchId;
    const emissionPoints = emissionPointsByBranch[branchId] || [];
    const branchWarehouses = warehouses.filter(warehouse =>
      String(warehouse.branch_id) === branchId &&
      ['SUCURSAL', 'ADICIONAL'].includes(String(warehouse.type).toUpperCase())
    );
    const selectedPointId = searchParams.get('emissionPointId');

    return (
      <React.Fragment key={branchId}>
        <tr className="table-row">
          <td className="table-cell" data-label="Código">{branch.code || '—'}</td>
          <td className="table-cell owner-branches-name" data-label="Sucursal">
            <button
              type="button"
              className="owner-branch-expand-button"
              onClick={() => toggleBranchDetails(branch)}
              aria-expanded={expanded}
            >
              <FiChevronDown className={expanded ? 'is-expanded' : ''} size={15} />
              <span>{branch.name || '—'}</span>
            </button>
          </td>
          <td className="table-cell" data-label="Dirección">{branch.address || '—'}</td>
          <td className="table-cell" data-label="Teléfono">{branch.phone || '—'}</td>
          <td className="table-cell" data-label="Establecimiento SRI">
            {branch.sri_establishment_code || '—'}
          </td>
          <td className="table-cell" data-label="Estado">
            <span className={`owner-branch-status ${branch.active ? 'is-active' : 'is-inactive'}`}>
              {branch.active ? 'Activa' : 'Inactiva'}
            </span>
          </td>
          <td className="table-cell table-actions-cell text-center" data-label="Acciones">
            <div className="owner-branch-actions">
              <button
                type="button"
                className="owner-branch-icon-button"
                onClick={() => openEditModal(branch)}
                aria-label={`Editar ${branch.name}`}
                title="Editar"
              >
                <FiEdit2 size={15} />
              </button>
              {branch.active && (
                <button
                  type="button"
                  className="owner-branch-icon-button is-danger"
                  onClick={() => handleDeactivate(branch)}
                  disabled={deactivatingId === branch.id}
                  aria-label={`Desactivar ${branch.name}`}
                  title="Desactivar"
                >
                  <FiTrash2 size={15} />
                </button>
              )}
            </div>
          </td>
        </tr>
        {expanded && (
          <tr className="owner-emission-points-row">
            <td colSpan={branchColumns.length}>
              <div className="owner-emission-points-panel">
                <div className="owner-emission-points-header">
                  <h4>Puntos de emisión — {branch.name}</h4>
                  {branch.active && (
                    <button
                      type="button"
                      className="owner-branches-button owner-branches-button-primary owner-emission-add-button"
                      onClick={() => openCreatePointModal(branch)}
                    >
                      <FiPlus size={14} />
                      Agregar Caja
                    </button>
                  )}
                </div>
                {loadingEmissionBranchId === branchId ? (
                  <p className="owner-emission-points-empty">Cargando cajas…</p>
                ) : emissionPoints.length === 0 ? (
                  <p className="owner-emission-points-empty">
                    No hay puntos de emisión. Usa “Agregar Caja” para crear uno.
                  </p>
                ) : (
                  <ul>
                    {emissionPoints.map(point => {
                      const pointId = String(point.id);
                      return (
                        <li
                          key={pointId}
                          className={selectedPointId === pointId ? 'is-selected' : ''}
                        >
                          <FiCreditCard size={15} />
                          <span className="owner-emission-point-name">
                            {point.description || `Caja ${point.code}`}
                          </span>
                          <span className="owner-emission-point-code">{point.code}</span>
                          <span className={`owner-emission-point-environment ${String(point.sri_environment) === '2' ? 'is-production' : ''}`}>
                            Modo: {getSriEnvironmentLabel(point.sri_environment)}
                          </span>
                          {!point.active && (
                            <span className="owner-emission-point-inactive">Inactiva</span>
                          )}
                          {point.is_default && (
                            <span className="owner-emission-point-default">Predeterminada</span>
                          )}
                          <span className="owner-emission-point-actions">
                            <button
                              type="button"
                              className="owner-branch-icon-button"
                              onClick={() => openSequencesModal(branch, point)}
                              aria-label={`Ver secuenciales de ${point.description || `Caja ${point.code}`}`}
                              title="Ver secuenciales"
                            >
                              <FiHash size={14} />
                            </button>
                            {point.active && (
                              <>
                                <button
                                  type="button"
                                  className="owner-branch-icon-button"
                                  onClick={() => openEditPointModal(branch, point)}
                                  aria-label={`Editar ${point.description || `Caja ${point.code}`}`}
                                  title="Editar caja"
                                >
                                  <FiEdit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="owner-branch-icon-button is-danger"
                                  onClick={() => handleDeactivatePoint(branch, point)}
                                  disabled={deactivatingPointId === pointId}
                                  aria-label={`Inactivar ${point.description || `Caja ${point.code}`}`}
                                  title="Inactivar caja"
                                >
                                  <FiTrash2 size={14} />
                                </button>
                              </>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <section className="owner-branch-warehouses">
                  <div className="owner-branch-warehouses-header">
                    <h4>Bodegas de la sucursal</h4>
                    <button
                      type="button"
                      className="owner-branches-button owner-branches-button-primary owner-emission-add-button"
                      onClick={() => openCreateWarehouseModal(branch)}
                      disabled={!branch.active || warehouseSaving}
                      title={!branch.active ? 'Activa la sucursal para agregar bodegas' : undefined}
                    >
                      <FiPlus size={14} />
                      Agregar Bodega
                    </button>
                  </div>
                  {warehouseLoadError && (
                    <p className="owner-branch-warehouses-error" role="status">
                      {warehouseLoadError}
                    </p>
                  )}
                  {branchWarehouses.length > 0 ? (
                    <ul className="owner-branch-warehouse-list">
                      {branchWarehouses.map(warehouse => (
                        <li className="owner-branch-warehouse" key={warehouse.id}>
                          <FiArchive size={15} />
                          <span className="owner-branch-warehouse-name">
                            {warehouse.name || 'Bodega sin nombre'}
                          </span>
                          <span className="owner-branch-warehouse-code">
                            {warehouse.code || '—'}
                          </span>
                          <span className="owner-branch-warehouse-type">
                            {warehouse.type}
                          </span>
                          <span className={`owner-branch-warehouse-status ${warehouse.active ? 'is-active' : 'is-inactive'}`}>
                            {warehouse.active ? 'Activa' : 'Inactiva'}
                          </span>
                          <span className="owner-branch-warehouse-actions">
                            <button
                              type="button"
                              className="owner-branch-icon-button"
                              onClick={() => openEditWarehouseModal(branch, warehouse)}
                              disabled={!branch.active || warehouseSaving}
                              aria-label={`Editar ${warehouse.name}`}
                              title={branch.active ? 'Editar bodega' : 'Activa la sucursal para editar bodegas'}
                            >
                              <FiEdit2 size={14} />
                            </button>
                            <button
                              type="button"
                              className={`owner-branch-icon-button ${warehouse.active ? 'is-danger' : ''}`}
                              onClick={() => changeWarehouseStatus(warehouse)}
                              disabled={
                                changingWarehouseStatusId === String(warehouse.id) ||
                                (!branch.active && !warehouse.active)
                              }
                              aria-label={`${warehouse.active ? 'Desactivar' : 'Activar'} ${warehouse.name}`}
                              title={
                                !branch.active && !warehouse.active
                                  ? 'Activa la sucursal para activar la bodega'
                                  : warehouse.active ? 'Desactivar bodega' : 'Activar bodega'
                              }
                            >
                              <FiPower size={14} />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : !warehouseLoadError ? (
                    <p className="owner-emission-points-empty">
                      Sin bodegas asignadas a esta sucursal. Usa “Agregar Bodega” para crear una.
                    </p>
                  ) : null}
                </section>
              </div>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };

  return (
    <section className="owner-branches-page">
      <div className="owner-branches-heading">
        <div>
          <h2>Administra las ubicaciones de tu empresa</h2>
          <p>Gestiona sucursales, bodegas y puntos de emisión.</p>
        </div>
      </div>

      {pageError && (
        <div className="owner-branches-alert" role="alert">
          <FiAlertCircle size={17} />
          <span>{pageError}</span>
        </div>
      )}

      <section
        className="owner-central-warehouse-section"
        aria-labelledby="owner-central-warehouse-title"
      >
        <div className="owner-central-warehouse-heading">
          <div>
            <h3 id="owner-central-warehouse-title">Bodega Central de la empresa</h3>
            <p>Destino obligatorio para las recepciones de compras.</p>
          </div>
          {centralWarehouse && (
            <button
              type="button"
              className="owner-branch-icon-button"
              onClick={() => openEditCentralWarehouseModal(centralWarehouse)}
              disabled={loading || warehouseSaving}
              aria-label="Editar Bodega Central"
              title="Editar Bodega Central"
            >
              <FiEdit2 size={15} />
            </button>
          )}
        </div>
        {!businessId ? (
          <p className="owner-emission-points-empty">
            Selecciona una empresa para consultar su Bodega Central.
          </p>
        ) : loading ? (
          <p className="owner-emission-points-empty">Cargando Bodega Central…</p>
        ) : warehouseLoadError && !centralWarehouse ? (
          <p className="owner-branch-warehouses-error" role="status">{warehouseLoadError}</p>
        ) : centralWarehouse ? (
          <div className="owner-central-warehouse-card">
            <FiArchive size={16} />
            <span className="owner-central-warehouse-code">{centralWarehouse.code || '—'}</span>
            <span className="owner-central-warehouse-name">{centralWarehouse.name}</span>
            <span className="owner-warehouse-type is-central">CENTRAL</span>
            <span className={`owner-branch-status ${centralWarehouse.active ? 'is-active' : 'is-inactive'}`}>
              {centralWarehouse.active ? 'Activa' : 'Inactiva'}
            </span>
          </div>
        ) : (
          <p className="owner-emission-points-empty">
            No se encontró una Bodega Central para esta empresa.
          </p>
        )}
      </section>

      {loading ? (
        <TableSkeleton
          rows={5}
          columns={branchColumns.length}
          title="Sucursales registradas"
          subtitle="Cargando sucursales..."
          columnWidths={['0.8fr', '1.2fr', '1.8fr', '1fr', '1.3fr', '0.8fr', '0.9fr']}
          toolbarWidth={150}
          showSearch
        />
      ) : (
        <Table
          data={branches}
          columns={branchColumns}
          keyField="id"
          renderRow={renderBranchRow}
          title="Sucursales registradas"
          subtitle={`${branches.length} sucursal${branches.length === 1 ? '' : 'es'}`}
          toolbar={(
            <ButtonGroup>
              <IconTextButton
                variant="success"
                size="md"
                icon={<FiPlus size={13} />}
                onClick={openCreateModal}
                disabled={!businessId}
              >
                Nueva sucursal
              </IconTextButton>
            </ButtonGroup>
          )}
          searchable
          searchPlaceholder="Buscar sucursales..."
          searchFields={['code', 'name', 'address', 'phone', 'sri_establishment_code']}
          pagination
          itemsPerPage={10}
          itemsPerPageOptions={[10, 25, 50]}
          emptyMessage={branches.length
            ? 'No hay sucursales que coincidan con la búsqueda.'
            : 'Aún no hay sucursales. Crea la primera para empezar.'}
          className="owner-branches-panel"
          tableClassName="owner-branches-table"
          striped
          hoverable
        />
      )}

      {modalOpen && (
        <div
          className="owner-branch-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            className="owner-branch-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-branch-modal-title"
          >
            <header className="owner-branch-modal-header">
              <div>
                <h2 id="owner-branch-modal-title">
                  {editingBranch ? 'Editar sucursal' : 'Nueva sucursal'}
                </h2>
                <p>Completa la información de la ubicación.</p>
              </div>
              <button
                type="button"
                className="owner-branch-modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Cerrar"
              >
                <FiX size={19} />
              </button>
            </header>

            <form onSubmit={handleSubmit}>
              {modalError && (
                <div className="owner-branches-alert owner-branch-modal-alert" role="alert">
                  <FiAlertCircle size={17} />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="owner-branch-form-grid">
                <label>
                  Código *
                  <input
                    required
                    value={form.code}
                    onChange={event => setForm(current => ({ ...current, code: event.target.value }))}
                    autoComplete="off"
                  />
                </label>
                <label>
                  Nombre *
                  <input
                    required
                    value={form.name}
                    onChange={event => setForm(current => ({ ...current, name: event.target.value }))}
                    autoComplete="organization"
                  />
                </label>
                <label className="owner-branch-form-full">
                  Dirección
                  <input
                    value={form.address}
                    onChange={event => setForm(current => ({ ...current, address: event.target.value }))}
                    autoComplete="street-address"
                  />
                </label>
                <label>
                  Teléfono
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={event => setForm(current => ({ ...current, phone: event.target.value }))}
                    autoComplete="tel"
                  />
                </label>
                <label>
                  Código de establecimiento SRI
                  <input
                    value={form.sri_establishment_code}
                    onChange={event => setForm(current => ({
                      ...current,
                      sri_establishment_code: event.target.value
                    }))}
                    maxLength={3}
                    inputMode="numeric"
                  />
                </label>
              </div>

              <footer className="owner-branch-modal-footer">
                <button
                  type="button"
                  className="owner-branches-button owner-branches-button-secondary"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="owner-branches-button owner-branches-button-primary"
                  disabled={saving}
                >
                  {saving ? 'Guardando…' : editingBranch ? 'Guardar cambios' : 'Crear sucursal'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {pointModalOpen && pointBranch && (
        <div
          className="owner-branch-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePointModal();
          }}
        >
          <section
            className="owner-branch-modal owner-emission-point-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-emission-point-modal-title"
          >
            <header className="owner-branch-modal-header">
              <div>
                <h2 id="owner-emission-point-modal-title">
                  {editingPoint ? 'Editar caja' : 'Agregar caja'}
                </h2>
                <p>Sucursal: {pointBranch.name}</p>
              </div>
              <button
                type="button"
                className="owner-branch-modal-close"
                onClick={closePointModal}
                disabled={pointSaving}
                aria-label="Cerrar"
              >
                <FiX size={19} />
              </button>
            </header>

            <form onSubmit={handlePointSubmit}>
              {pointModalError && (
                <div className="owner-branches-alert owner-branch-modal-alert" role="alert">
                  <FiAlertCircle size={17} />
                  <span>{pointModalError}</span>
                </div>
              )}

              <div className="owner-branch-form-grid">
                {!editingPoint && (
                  <label>
                    Código *
                    <input
                      required
                      maxLength={3}
                      autoComplete="off"
                      value={pointForm.code}
                      onChange={event => setPointForm(current => ({
                        ...current,
                        code: event.target.value
                      }))}
                    />
                  </label>
                )}
                <label className={editingPoint ? 'owner-branch-form-full' : ''}>
                  Descripción
                  <input
                    maxLength={150}
                    autoComplete="off"
                    value={pointForm.description}
                    onChange={event => setPointForm(current => ({
                      ...current,
                      description: event.target.value
                    }))}
                    placeholder="Ej. Caja 2 - Autoservicio"
                  />
                </label>
                <label className={editingPoint ? 'owner-branch-form-full' : ''}>
                  Ambiente SRI *
                  <select
                    required
                    value={pointForm.sri_environment}
                    onChange={event => setPointForm(current => ({
                      ...current,
                      sri_environment: event.target.value
                    }))}
                  >
                    <option value="1">1 - Pruebas</option>
                    <option value="2">2 - Producción</option>
                  </select>
                </label>
              </div>

              <footer className="owner-branch-modal-footer">
                <button
                  type="button"
                  className="owner-branches-button owner-branches-button-secondary"
                  onClick={closePointModal}
                  disabled={pointSaving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="owner-branches-button owner-branches-button-primary"
                  disabled={pointSaving}
                >
                  {pointSaving ? 'Guardando…' : editingPoint ? 'Guardar cambios' : 'Crear caja'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {warehouseModalOpen && (
        <div
          className="owner-branch-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeWarehouseModal();
          }}
        >
          <section
            className="owner-branch-modal owner-warehouse-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-warehouse-modal-title"
          >
            <header className="owner-branch-modal-header">
              <div>
                <h2 id="owner-warehouse-modal-title">
                  {editingWarehouse?.type === 'CENTRAL'
                    ? 'Editar Bodega Central'
                    : editingWarehouse
                      ? 'Editar bodega'
                      : 'Agregar bodega a la sucursal'}
                </h2>
                <p>
                  {editingWarehouse?.type === 'CENTRAL'
                    ? 'La Bodega Central es obligatoria y no se puede desactivar.'
                    : `Sucursal: ${warehouseModalBranch?.name || ''}`}
                </p>
              </div>
              <button
                type="button"
                className="owner-branch-modal-close"
                onClick={closeWarehouseModal}
                disabled={warehouseSaving}
                aria-label="Cerrar"
              >
                <FiX size={19} />
              </button>
            </header>

            <form onSubmit={handleWarehouseSubmit}>
              {warehouseModalError && (
                <div className="owner-branches-alert owner-branch-modal-alert" role="alert">
                  <FiAlertCircle size={17} />
                  <span>{warehouseModalError}</span>
                </div>
              )}

              <div className="owner-branch-form-grid">
                <label>
                  Código único *
                  <input
                    value={warehouseForm.code}
                    onChange={event => setWarehouseForm(current => ({
                      ...current,
                      code: event.target.value.toUpperCase()
                    }))}
                    maxLength={20}
                    required
                    autoComplete="off"
                  />
                </label>
                <label>
                  Nombre *
                  <input
                    value={warehouseForm.name}
                    onChange={event => setWarehouseForm(current => ({
                      ...current,
                      name: event.target.value
                    }))}
                    maxLength={150}
                    required
                    autoComplete="off"
                  />
                </label>
                <label>
                  Tipo de bodega
                  {editingWarehouse ? (
                    <input
                      value={editingWarehouse.type}
                      readOnly
                      aria-readonly="true"
                    />
                  ) : (
                    <select
                      value={warehouseForm.type}
                      onChange={event => setWarehouseForm(current => ({
                        ...current,
                        type: event.target.value
                      }))}
                    >
                      <option value="SUCURSAL">SUCURSAL</option>
                      <option value="ADICIONAL">ADICIONAL</option>
                    </select>
                  )}
                </label>
                <label className="owner-branch-form-full">
                  Ubicación o descripción
                  <textarea
                    value={warehouseForm.description}
                    onChange={event => setWarehouseForm(current => ({
                      ...current,
                      description: event.target.value
                    }))}
                    maxLength={1000}
                    rows={3}
                  />
                </label>
              </div>

              <footer className="owner-branch-modal-footer">
                <button
                  type="button"
                  className="owner-branches-button owner-branches-button-secondary"
                  onClick={closeWarehouseModal}
                  disabled={warehouseSaving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="owner-branches-button owner-branches-button-primary"
                  disabled={warehouseSaving}
                >
                  {warehouseSaving
                    ? 'Guardando…'
                    : editingWarehouse ? 'Guardar cambios' : 'Crear bodega'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {sequenceModalPoint && (
        <div
          className="owner-branch-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeSequencesModal();
          }}
        >
          <section
            className="owner-branch-modal owner-sequences-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-sequences-modal-title"
          >
            <header className="owner-branch-modal-header">
              <div>
                <h2 id="owner-sequences-modal-title">Secuenciales SRI</h2>
                <p>
                  {sequenceModalPoint.point.description || `Caja ${sequenceModalPoint.point.code}`}
                  {' · '}{sequenceModalPoint.branch.name}
                </p>
              </div>
              <button
                type="button"
                className="owner-branch-modal-close"
                onClick={closeSequencesModal}
                aria-label="Cerrar"
              >
                <FiX size={19} />
              </button>
            </header>

            <div className="owner-sequences-content">
              <span className={`owner-emission-point-environment ${String(sequenceModalPoint.point.sri_environment) === '2' ? 'is-production' : ''}`}>
                Modo: {getSriEnvironmentLabel(sequenceModalPoint.point.sri_environment)}
              </span>

              {sequencesError && (
                <div className="owner-branches-alert owner-branch-modal-alert" role="alert">
                  <FiAlertCircle size={17} />
                  <span>{sequencesError}</span>
                </div>
              )}
              {sequencesSuccess && (
                <div className="owner-sequences-success" role="status">
                  {sequencesSuccess}
                </div>
              )}

              {sequencesLoading ? (
                <p className="owner-emission-points-empty">Cargando secuenciales…</p>
              ) : sequencesError && !sequencesLoaded ? null : sequences.length === 0 ? (
                <p className="owner-emission-points-empty">Esta caja no tiene secuenciales configurados.</p>
              ) : (
                <div className="owner-sequences-table-wrap">
                  <table className="owner-sequences-table">
                    <thead>
                      <tr>
                        <th>Comprobante</th>
                        <th>Secuencial actual</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sequences.map(sequence => {
                        const sequenceValue = sequenceDrafts[sequence.id] ??
                          String(sequence.current_sequence ?? 0);
                        const sequenceNumber = /^\d+$/.test(sequenceValue)
                          ? Number(sequenceValue)
                          : NaN;
                        const validSequence = Number.isSafeInteger(sequenceNumber) &&
                          sequenceNumber >= 0 &&
                          sequenceNumber <= 999999999;
                        const unchanged = validSequence &&
                          sequenceNumber === Number(sequence.current_sequence);
                        const saving = sequenceSavingId === String(sequence.id);
                        return (
                          <tr key={sequence.id || sequence.document_type}>
                            <td>{getSriDocumentLabel(sequence.document_type)}</td>
                            <td>
                              <div className="owner-sequence-editor">
                                <input
                                  type="number"
                                  min="0"
                                  max="999999999"
                                  step="1"
                                  value={sequenceValue}
                                  aria-label={`Secuencial de ${getSriDocumentLabel(sequence.document_type)}`}
                                  disabled={sequenceSavingId !== null}
                                  onChange={event => {
                                    setSequenceDrafts(current => ({
                                      ...current,
                                      [sequence.id]: event.target.value
                                    }));
                                    setSequencesError('');
                                    setSequencesSuccess('');
                                  }}
                                />
                                <button
                                  type="button"
                                  className="owner-branches-button owner-branches-button-primary owner-sequence-save"
                                  disabled={sequenceSavingId !== null || !validSequence || unchanged}
                                  onClick={() => saveSequence(sequence)}
                                >
                                  {saving ? 'Guardando…' : 'Guardar'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
