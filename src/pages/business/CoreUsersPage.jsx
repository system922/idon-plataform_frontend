import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import PageTemplate from '../../components/PageTemplate';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import { useSession } from '../../context/SessionContext';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import { useAudit } from '../../Helper/useAudit';
import {
  Plus, Edit2, CheckCircle, AlertCircle, X, Save, Trash2
} from 'react-feather';
import { FiMapPin, FiRefreshCw, FiSearch, FiX } from 'react-icons/fi';
import {
  fetchWithAuth,
  getApiErrorMessage,
  getOwnerBusinessHeaders
} from '../../config/api';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import TableSkeleton from '../../components/General/TableSkeleton';
import '../../styles/General/Components/FilterToolbarLabels.css';
import '../../styles/General/Pages/UsersPage.css';

const getAssignedBranchIds = (record = {}) => {
  const fromBranches = Array.isArray(record.branches)
    ? record.branches.map(branch =>
        typeof branch === 'object' ? branch.id : branch
      )
    : [];
  const fromBranchIds = Array.isArray(record.branch_ids)
    ? record.branch_ids
    : [];
  const fromAssignedIds = Array.isArray(record.assigned_branch_ids)
    ? record.assigned_branch_ids
    : [];

  return Array.from(new Set([
    ...fromBranches,
    ...fromBranchIds,
    ...fromAssignedIds,
  ].filter(value => value !== null && value !== undefined).map(String)));
};

const normalizeBranchIdsForApi = branchIds =>
  branchIds.map(branchId => {
    const stringId = String(branchId);
    return /^\d+$/.test(stringId) ? Number(stringId) : stringId;
  });


export default function CoreUsersPage() {
  const { user } = useSession();
  const {
    ownerBusinesses: ownerTreeBusinesses = [],
    ownerTreeLoading = false,
    ownerTreeError,
  } = useOutletContext() || {};
  const { getPagePermissions } = useBusinessNavigation();
  const [searchParams] = useSearchParams();
  const isOwner = user?.isOwner === true ||
    user?.is_owner === true ||
    user?.userType === 'owner' ||
    user?.roleCode === 'owner';
  const ownerBusinesses = isOwner ? ownerTreeBusinesses : [];
  const selectedBusinessId = isOwner ? searchParams.get('businessId') || '' : '';
  const pagePermissions = getPagePermissions('core', 'core.users');
  const canCreateUsers = isOwner || pagePermissions.canCreate === true;
  const canEditUsers = isOwner || pagePermissions.canEdit === true;
  const canDeleteUsers = isOwner || pagePermissions.canDelete === true;
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  
  // Usar el hook useAudit
  const { logInsert, logUpdate, logDelete } = useAudit();
  
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [businessUsers, setBusinessUsers] = useState([]);
  const [branchOptions, setBranchOptions] = useState([]);
  const [assignmentUser, setAssignmentUser] = useState(null);
  const [selectedBranchIds, setSelectedBranchIds] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    role_id: '',
    business_id: '',
    is_active: true,
  });

  const formRoles = isOwner
    ? roles.filter(role => String(role.business_id) === String(form.business_id))
    : roles;
  const activeBusiness = ownerBusinesses.find(
    business => String(business.id) === String(selectedBusinessId)
  );
  const userBranchOptions = branchOptions;
  const branchFilterOptions = [
    { value: 'all', label: 'Todas las sucursales' },
    { value: 'unassigned', label: 'Sin sucursal asignada' },
    ...userBranchOptions
      .filter(branch => !selectedBusinessId ||
        String(branch.business_id) === String(selectedBusinessId))
      .map(branch => {
        const value = isOwner
          ? `${branch.business_id}:${branch.id}`
          : String(branch.id);
        return {
          value,
          label: [
            isOwner && !selectedBusinessId && branch.business_name,
            branch.code ? `${branch.code} — ${branch.name}` : branch.name,
          ].filter(Boolean).join(' · '),
        };
      }),
  ];
  const visibleUsers = selectedBusinessId
    ? users.filter(userRecord => String(userRecord.business_id) === String(selectedBusinessId))
    : users;
  const roleFilterOptions = [
    { value: 'all', label: 'Todos los roles' },
    ...Array.from(new Map(
      roles
        .filter(role => role?.id)
        .map(role => [String(role.id), {
          value: String(role.id),
          label: role.name,
        }])
    ).values()),
  ];
  const filteredUsers = visibleUsers.filter(userRecord => {
    const query = userSearch.trim().toLocaleLowerCase();
    const searchableText = [
      userRecord.first_name,
      userRecord.last_name,
      userRecord.email,
      userRecord.role_name || roles.find(role =>
        String(role.id) === String(userRecord.role_id) &&
        (!isOwner || String(role.business_id) === String(userRecord.business_id))
      )?.name,
      userRecord.business_name,
    ].filter(Boolean).join(' ').toLocaleLowerCase();
    const isActive = userRecord.is_active === true ||
      userRecord.is_active === 1 ||
      userRecord.is_active === '1';
    const membership = businessUsers.find(entry =>
      String(entry.id) === String(userRecord.id) &&
      String(entry.business_id) === String(userRecord.business_id)
    );
    const assignedBranchIds = getAssignedBranchIds({
      ...(membership || {}),
      ...(Array.isArray(userRecord.branch_ids) ? { branch_ids: userRecord.branch_ids } : {}),
      ...(Array.isArray(userRecord.assigned_branch_ids) ? { assigned_branch_ids: userRecord.assigned_branch_ids } : {}),
      ...(Array.isArray(userRecord.branches) ? { branches: userRecord.branches } : {}),
    });
    const branchKeys = assignedBranchIds.map(branchId =>
      isOwner
        ? `${userRecord.business_id}:${branchId}`
        : String(branchId)
    );
    const matchesBranch = branchFilter === 'all' ||
      (branchFilter === 'unassigned'
        ? branchKeys.length === 0
        : branchKeys.includes(branchFilter));

    return (!query || searchableText.includes(query)) &&
      (roleFilter === 'all' || String(userRecord.role_id) === roleFilter) &&
      (statusFilter === 'all' ||
        (statusFilter === 'active' ? isActive : !isActive)) &&
      matchesBranch;
  });
  const hasUserFilters = Boolean(
    userSearch.trim() ||
    roleFilter !== 'all' ||
    statusFilter !== 'all' ||
    branchFilter !== 'all'
  );
  const pageSubtitle = isOwner
    ? activeBusiness
      ? `Gestión de usuarios, roles y sucursales de ${activeBusiness.name}`
      : 'Gestión de usuarios, roles y sucursales de todos tus empresas'
    : 'Gestión de usuarios y roles de la empresa';

  useEffect(() => {
    if (showModal) {
      if (editingUser) {
        setForm({
          first_name: editingUser.first_name ?? '',
          last_name: editingUser.last_name ?? '',
          email: editingUser.email ?? '',
          password: '',
          role_id: editingUser.role_id ?? roles?.[0]?.id ?? '',
          business_id: editingUser.business_id ?? '',
          is_active: !!editingUser.is_active,
        });
      } else {
        const businessId = isOwner
          ? selectedBusinessId || ownerBusinesses[0]?.id || ''
          : '';
        const businessRoles = isOwner
          ? roles.filter(role => String(role.business_id) === String(businessId))
          : roles;
        setForm({
          first_name: '',
          last_name: '',
          email: '',
          password: '',
          role_id: businessRoles?.[0]?.id ?? '',
          business_id: businessId,
          is_active: true,
        });
      }
    }
  }, [showModal, editingUser, isOwner, ownerBusinesses, roles, selectedBusinessId]);

  useEffect(() => {
    if (showModal && !form.role_id && formRoles.length) {
      setForm(current => ({ ...current, role_id: formRoles[0].id }));
    }
  }, [form.business_id, form.role_id, formRoles, showModal]);

  useEffect(() => {
    setBranchFilter('all');
  }, [selectedBusinessId]);

  const setFormField = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const canSubmit = form.first_name && form.last_name && form.email &&
                    (form.password || editingUser) && form.role_id &&
                    (!isOwner || form.business_id);

  const hasChanges = useCallback(() => {
    if (!editingUser) return true;
    const fields = ['first_name', 'last_name', 'email', 'role_id', 'is_active'];
    return fields.some(key => {
      if (key === 'is_active') {
        return form.is_active !== !!editingUser.is_active;
      }
      return String(form[key]) !== String(editingUser[key] ?? '');
    });
  }, [editingUser, form]);

  const load = useCallback(async () => {
    if (isOwner && ownerTreeLoading) return;
    setLoading(true);
    setLoadError('');
    try {
      if (isOwner) {
        if (ownerTreeError) {
          throw new Error(ownerTreeError);
        }

        const businesses = ownerBusinesses;
        const businessesToLoad = selectedBusinessId
          ? businesses.filter(business => String(business.id) === String(selectedBusinessId))
          : businesses;
        if (selectedBusinessId && businessesToLoad.length === 0) {
          throw new Error('No tienes acceso a la empresa seleccionada');
        }

        const businessData = await Promise.all(businessesToLoad.map(async business => {
          const headers = getOwnerBusinessHeaders(business.id);
          const requests = await Promise.all([
            fetchWithAuth('/core/users', { headers }),
            fetchWithAuth('/core/roles', { headers }),
            fetchWithAuth('/users', { headers }),
            fetchWithAuth('/branches', { headers })
          ]);
          const responseData = await Promise.all(
            requests.map(response => response.json())
          );
          const failedIndex = requests.findIndex(response => !response.ok);
          if (failedIndex !== -1) {
            const failedData = responseData[failedIndex];
            const reason =
              failedData.message ||
              failedData.error ||
              'No se pudieron cargar los datos';
            throw new Error(`${business.name}: ${reason}`);
          }
          const [usersData, rolesData, membershipsData, branchesData] = responseData;
          if (
            !Array.isArray(usersData.users) ||
            !Array.isArray(rolesData.roles) ||
            !Array.isArray(membershipsData.data) ||
            !Array.isArray(branchesData.data)
          ) {
            throw new Error(`El servidor devolvió datos inválidos para ${business.name}`);
          }

          const businessRoles = rolesData.roles.map(role => ({
            ...role,
            business_id: business.id,
            business_name: business.name
          }));
          const roleNameById = new Map(
            businessRoles.map(role => [String(role.id), role.name])
          );

          return {
            users: usersData.users.map(userRecord => ({
              ...userRecord,
              first_name: userRecord.first_name ?? userRecord.name?.split(' ')[0] ?? '',
              last_name: userRecord.last_name ?? userRecord.name?.split(' ').slice(1).join(' ') ?? '',
              role_name: roleNameById.get(String(userRecord.role_id)) || null,
              business_id: business.id,
              business_name: business.name,
              tableKey: `${business.id}:${userRecord.id}`
            })),
            roles: businessRoles,
            businessUsers: membershipsData.data.map(membership => ({
              ...membership,
              business_id: business.id,
              business_name: business.name
            })),
            branches: branchesData.data
              .filter(branch => branch.active)
              .map(branch => ({
                ...branch,
                business_id: business.id,
                business_name: business.name
              }))
          };
        }));

        setUsers(businessData.flatMap(item => item.users));
        setRoles(businessData.flatMap(item => item.roles));
        setBusinessUsers(businessData.flatMap(item => item.businessUsers));
        setBranchOptions(businessData.flatMap(item => item.branches));
      } else {
        const response = await fetchWithAuth('/core/users');
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || data.error || 'Error al cargar usuarios');
        }
        setUsers(
          Array.isArray(data.users)
            ? data.users.map(userRecord => ({
                ...userRecord,
                first_name: userRecord.first_name ?? userRecord.name?.split(' ')[0] ?? '',
                last_name: userRecord.last_name ?? userRecord.name?.split(' ').slice(1).join(' ') ?? '',
              }))
            : []
        );
        setBusinessUsers(
          Array.isArray(data.users)
            ? data.users.map(userRecord => ({
                id: userRecord.id,
                business_id: '',
                branches: Array.isArray(userRecord.branches) ? userRecord.branches : []
              }))
            : []
        );
        setBranchOptions(
          Array.isArray(data.branches)
            ? data.branches.map(branch => ({
                ...branch,
                business_id: ''
              }))
            : []
        );
      }
    } catch (loadError) {
      console.error('Error al cargar usuarios y sucursales:', loadError);
      setLoadError(getApiErrorMessage(loadError, 'Error al cargar usuarios y sucursales'));
    } finally {
      setLoading(false);
    }
  }, [
    isOwner,
    ownerBusinesses,
    ownerTreeError,
    ownerTreeLoading,
    selectedBusinessId,
  ]);

  useEffect(() => {
    if (isOwner) return;
    const loadRoles = async () => {
      try {
        const response = await fetchWithAuth('/core/roles');
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || data.error || 'No se pudieron cargar los roles');
        }
        setRoles(Array.isArray(data.roles) ? data.roles : []);
      } catch (roleLoadError) {
        console.error('Error al cargar roles:', roleLoadError);
      }
    };

    loadRoles();
    window.addEventListener('idon:network-online', loadRoles);
    return () => window.removeEventListener('idon:network-online', loadRoles);
  }, [isOwner]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener('idon:network-online', load);
    return () => window.removeEventListener('idon:network-online', load);
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const openBranchAssignment = (targetUser) => {
    const businessUser = isOwner
      ? businessUsers.find(item =>
          String(item.id) === String(targetUser.id) &&
          String(item.business_id) === String(targetUser.business_id)
        )
      : {
          branches: Array.isArray(targetUser.branches) ? targetUser.branches : []
        };
    const assignedBranchIds = getAssignedBranchIds({
      ...targetUser,
      ...(businessUser || {}),
    });
    setAssignmentUser({
      ...targetUser,
      ...(businessUser || {}),
      branches: businessUser?.branches || []
    });
    setSelectedBranchIds(assignedBranchIds);
    setModalError('');
  };

  const saveBranchAssignment = async () => {
    if (!assignmentUser) return;
    setSaving(true);
    setModalError('');
    try {
      const normalizedBranchIds = normalizeBranchIdsForApi(selectedBranchIds);
      const response = await fetchWithAuth(`/users/${assignmentUser.id}/branches`, {
        method: 'PUT',
        headers: getOwnerBusinessHeaders(assignmentUser.business_id || null),
        body: JSON.stringify({
          businessId: assignmentUser.business_id,
          branchIds: normalizedBranchIds,
          branch_ids: normalizedBranchIds,
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || 'No se pudieron actualizar las sucursales');
      }

      const assignedBranches = branchOptions.filter(branch =>
        isOwner
          ? String(branch.business_id) === String(assignmentUser.business_id) &&
            selectedBranchIds.includes(String(branch.id))
          : selectedBranchIds.includes(String(branch.id))
      );
      if (isOwner) {
        setBusinessUsers(current => {
          const existing = current.some(item =>
            String(item.id) === String(assignmentUser.id) &&
            String(item.business_id) === String(assignmentUser.business_id)
          );
          return existing
            ? current.map(item =>
                String(item.id) === String(assignmentUser.id) &&
                String(item.business_id) === String(assignmentUser.business_id)
                ? { ...item, branches: assignedBranches }
                : item)
            : [...current, {
                ...assignmentUser,
                is_owner: false,
                branches: assignedBranches
              }];
        });
      } else {
        setUsers(current => current.map(item =>
          String(item.id) === String(assignmentUser.id)
            ? { ...item, branches: assignedBranches }
            : item
        ));
        setBusinessUsers(current => current.map(item =>
          String(item.id) === String(assignmentUser.id)
            ? { ...item, branches: assignedBranches }
            : item
        ));
      }
      setAssignmentUser(null);
    } catch (error) {
      setModalError(error.message);
    } finally {
      setSaving(false);
    }
  };

  // ─── GUARDAR (CREAR o MODIFICAR) con auditoría ──────────────────────────
  const handleSave = async (values) => {
    setSaving(true);
    setModalError('');
    
    try {
      const isEdit = !!editingUser;
      const businessId = isOwner
        ? editingUser?.business_id || values.business_id
        : null;
      const requestOptions = {
        headers: getOwnerBusinessHeaders(businessId)
      };

      // Si es edición, obtener el usuario actual antes de modificar
      let oldUser = null;
      if (isEdit) {
        const oldRes = await fetchWithAuth(
          `/core/users/${editingUser.id}`,
          requestOptions
        );
        if (oldRes.ok) {
          oldUser = await oldRes.json();
        }
      }

      const res = await fetchWithAuth(
        isEdit ? `/core/users/${editingUser.id}` : '/core/users',
        { 
          ...requestOptions,
          method: isEdit ? 'PUT' : 'POST', 
          body: JSON.stringify(values)
        }
      );
      
      const data = await res.json();
      
      if (!res.ok) {
        if (res.status === 409) {
          let errorMsg = data.message || data.error || 'Email ya registrado';
          if (data.details) {
            const { source, businessName } = data.details;
            if (source === 'public') {
              errorMsg = `El email "${values.email}" ya se encuentra registrado como usuario principal del sistema.`;
            } else if (source === 'schema' && businessName) {
              errorMsg = `El email "${values.email}" ya se encuentra registrado como colaborador/a en la empresa "${businessName}".`;
            }
          }
          throw new Error(errorMsg);
        }
        throw new Error(data.error || data.message || 'Error al guardar usuario');
      }
      
      // Registrar auditoría según el caso
      if (isEdit && oldUser) {
        // ─── AUDITORÍA DE MODIFICACIÓN ───
        // Asegurar que los datos tengan todos los campos necesarios
        const oldData = {
          id: oldUser.id,
          first_name: oldUser.first_name || '',
          last_name: oldUser.last_name || '',
          email: oldUser.email || '',
          role_id: oldUser.role_id || '',
          is_active: oldUser.is_active ?? true
        };

        const newData = {
          id: data.id || oldUser.id,
          first_name: data.first_name || values.first_name || '',
          last_name: data.last_name || values.last_name || '',
          email: data.email || values.email || '',
          role_id: data.role_id || values.role_id || '',
          is_active: data.is_active ?? values.is_active ?? true
        };

        await logUpdate(
          'users',
          oldData,
          newData,
          `Usuario actualizado: ${newData.first_name} ${newData.last_name} (${newData.email})`,
          { headers: getOwnerBusinessHeaders(businessId) }
        );

        setSaving(false);
        await alert.success(
          `Usuario "${values.first_name} ${values.last_name}" actualizado correctamente`,
          'Usuario Actualizado'
        );
        
      } else {
        // ─── AUDITORÍA DE CREACIÓN ───
        const newData = {
          id: data.id || '',
          first_name: data.first_name || values.first_name || '',
          last_name: data.last_name || values.last_name || '',
          email: data.email || values.email || '',
          role_id: data.role_id || values.role_id || '',
          is_active: data.is_active ?? values.is_active ?? true
        };

        await logInsert(
          'users',
          newData,
          `Usuario creado: ${newData.first_name} ${newData.last_name} (${newData.email})`,
          { headers: getOwnerBusinessHeaders(businessId) }
        );

        setSaving(false);
        await alert.success(
          `Usuario "${values.first_name} ${values.last_name}" creado correctamente`,
          'Usuario Creado'
        );
      }
      
      setShowModal(false);
      setEditingUser(null);
      load();
      
    } catch (e) {
      setModalError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // ─── ELIMINAR con auditoría ──────────────────────────────────────────────
  const handleDelete = async (userToDelete) => {
    if (!await showConfirm({
      title: 'Confirmar eliminación',
      message: `¿Eliminar permanentemente a "${userToDelete.first_name} ${userToDelete.last_name}"?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;

    setSaving(true);
    try {
      // ─── AUDITORÍA DE ELIMINACIÓN ───
      const deleteData = {
        id: userToDelete.id,
        first_name: userToDelete.first_name || '',
        last_name: userToDelete.last_name || '',
        email: userToDelete.email || '',
        role_id: userToDelete.role_id || '',
        is_active: userToDelete.is_active ?? true
      };

      await logDelete(
        'users',
        deleteData,
        `Usuario eliminado: ${userToDelete.first_name} ${userToDelete.last_name} (${userToDelete.email})`,
        { headers: getOwnerBusinessHeaders(userToDelete.business_id) }
      );

      // Eliminar el usuario
      const res = await fetchWithAuth(`/core/users/${userToDelete.id}?hard_delete=true`, { 
        headers: getOwnerBusinessHeaders(userToDelete.business_id),
        method: 'DELETE'
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error al eliminar usuario');
      
      setSaving(false);
      await alert.success(
        `Usuario "${userToDelete.first_name} ${userToDelete.last_name}" eliminado correctamente`,
        'Usuario Eliminado'
      );
      load();
      
    } catch (e) {
      await alert.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const openCreate = () => {
    setEditingUser(null);
    setModalError('');
    setShowModal(true);
  };
  
  const openEdit = (userToEdit) => {
    setEditingUser(userToEdit);
    setModalError('');
    setShowModal(true);
  };
  
  const closeModal = () => {
    setShowModal(false);
    setEditingUser(null);
    setModalError('');
  };

  const columns = [
    { accessor: 'first_name', label: 'Nombre', render: (item) => <span>{item.first_name}</span> },
    { accessor: 'last_name', label: 'Apellido' },
    { accessor: 'email', label: 'Email' },
    {
      accessor: 'role_id',
      label: 'Rol',
      render: (item) => (
        <span className="users-role-badge">
          {item.role_name ?? roles.find(r =>
            String(r.id) === String(item.role_id) &&
            (!isOwner || String(r.business_id) === String(item.business_id))
          )?.name ?? item.role_id}
        </span>
      ),
    },
    {
      accessor: 'is_active',
      label: 'Estado',
      render: (item) => (
        item.is_active ? (
          <div className="users-status-active">
            <CheckCircle size={16} />
            <span>Activo</span>
          </div>
        ) : (
          <div className="users-status-inactive">
            <AlertCircle size={16} />
            <span>Inactivo</span>
          </div>
        )
      ),
    },
    {
      accessor: 'branches',
      label: 'Sucursales',
      render: (item) => {
        if (!isOwner) {
          const assignedBranches = Array.isArray(item.branches)
            ? item.branches
            : [];
          return (
            <span>
              {assignedBranches.map(branch => branch.name).filter(Boolean).join(', ') || 'Sin asignación'}
            </span>
          );
        }
        const businessUser = businessUsers.find(entry =>
          String(entry.id) === String(item.id) &&
          String(entry.business_id) === String(item.business_id)
        );
        const assignedBranchIds = getAssignedBranchIds({
          ...(businessUser || {}),
          ...(Array.isArray(item.branch_ids) ? { branch_ids: item.branch_ids } : {}),
          ...(Array.isArray(item.assigned_branch_ids) ? { assigned_branch_ids: item.assigned_branch_ids } : {}),
          ...(Array.isArray(item.branches) ? { branches: item.branches } : {}),
        });
        const assignedBranches = branchOptions.filter(branch =>
          String(branch.business_id) === String(item.business_id) &&
          assignedBranchIds.includes(String(branch.id))
        );
        return (
          <span>
            {assignedBranches
              .map(branch => branch.name)
              .filter(Boolean)
              .join(', ') || 'Sin asignación'}
          </span>
        );
      }
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <ButtonGroup>
          {canEditUsers && (
              <IconTextButton
                variant="blue"
                size="sm"
                inline={true}
                icon={<Edit2 size={12} />}
                onClick={() => openEdit(item)}
                title="Editar usuario"
              >
                Editar
              </IconTextButton>
          )}
          {canEditUsers && (
            <IconTextButton
              variant="blue"
              size="sm"
              inline={true}
              icon={<FiMapPin size={12} />}
              onClick={() => openBranchAssignment(item)}
              title="Asignar sucursales"
            >
              Sucursales
            </IconTextButton>
          )}
          {canDeleteUsers && (
            <IconTextButton
              variant="danger"
              size="sm"
              inline={true}
              icon={<Trash2 size={12} />}
              onClick={() => handleDelete(item)}
              title="Eliminar usuario"
            >
              Eliminar
            </IconTextButton>
          )}
        </ButtonGroup>
      ),
    },
  ];

  const toolbar = (
    <div className="users-toolbar users-management-toolbar">
      <div className="filter-toolbar-control users-management-filter-control users-management-search-control">
        <span className="filter-toolbar-control-label">Buscar usuarios</span>
        <Input
          type="text"
          value={userSearch}
          onChange={setUserSearch}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="users-management-search-input"
          aria-label="Buscar usuarios por nombre, correo o rol"
          placeholder="Buscar por nombre o correo"
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="filter-toolbar-control users-management-filter-control">
        <span className="filter-toolbar-control-label">Sucursal</span>
        <CustomCombobox
          options={branchFilterOptions}
          value={branchFilter}
          onChange={setBranchFilter}
          placeholder="Todas las sucursales"
          ariaLabel="Filtrar usuarios por sucursal"
          filterable={branchFilterOptions.length > 6}
          size="sm"
          className="users-management-filter-combobox"
        />
      </div>
      <div className="filter-toolbar-control users-management-filter-control">
        <span className="filter-toolbar-control-label">Rol</span>
        <CustomCombobox
          options={roleFilterOptions}
          value={roleFilter}
          onChange={setRoleFilter}
          placeholder="Todos los roles"
          ariaLabel="Filtrar usuarios por rol"
          filterable={roleFilterOptions.length > 6}
          size="sm"
          className="users-management-filter-combobox"
        />
      </div>
      <div className="filter-toolbar-control users-management-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          options={[
            { value: 'all', label: 'Todos los estados' },
            { value: 'active', label: 'Activos' },
            { value: 'inactive', label: 'Inactivos' },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          ariaLabel="Filtrar usuarios por estado"
          filterable={false}
          size="sm"
          className="users-management-filter-combobox"
        />
      </div>
      {hasUserFilters && (
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={() => {
            setUserSearch('');
            setRoleFilter('all');
            setStatusFilter('all');
            setBranchFilter('all');
          }}
          className="users-management-clear-filters"
        >
          Limpiar filtros
        </IconTextButton>
      )}
      <ButtonGroup className="users-management-toolbar-actions">
        {canCreateUsers && (
          <IconTextButton
            variant="success"
            size="sm"
            icon={<Plus size={13} />}
            onClick={openCreate}
            disabled={!!saving || (isOwner && ownerBusinesses.length === 0)}
            loading={!!saving}
          >
            Nuevo Usuario
          </IconTextButton>
        )}
      </ButtonGroup>
    </div>
  );

  const refreshButton = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  if (loading) {
  return (
    <PageTemplate
      title="Usuarios"
      subtitle={pageSubtitle}
      loading={false}
      error={loadError}
      onRetry={handleRefresh}
      theme="business"
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <TableSkeleton 
        rows={5}
        columns={isOwner ? 7 : 7}
        title="Lista de usuarios"
        subtitle="Cargando usuarios..."
        columnWidths={isOwner
          ? ['1.2fr', '1.2fr', '1.6fr', '1fr', '0.8fr', '1.4fr', '1.4fr']
          : ['1.2fr', '1.2fr', '1.6fr', '1fr', '0.8fr', '1.4fr', '1.4fr']}
        toolbarWidth={140}
        showSearch={true}
      />
    </PageTemplate>
  );
}

  if (loadError && visibleUsers.length === 0) {
    return (
      <PageTemplate
        title="Usuarios"
        subtitle={pageSubtitle}
        error={loadError}
        onRetry={handleRefresh}
        theme="business"
        className="compact-page-template"
        headerAction={refreshButton}
      />
    );
  }

  // ✅ SI HAY DATOS, MOSTRAR TABLA NORMAL
  return (
    <PageTemplate
      title="Usuarios"
      subtitle={pageSubtitle}
      loading={loading}
      error={loadError}
      onRetry={handleRefresh}
      theme="business"
      className="compact-page-template"
      headerAction={refreshButton}
    >
      <div className="users-page-wrapper">
        <Table
          className="users-management-table"
          data={filteredUsers}
          columns={columns}
          keyField={isOwner ? 'tableKey' : 'id'}
          title="Lista de usuarios"
          subtitle={isOwner
            ? activeBusiness
              ? `${filteredUsers.length} ${filteredUsers.length === 1 ? 'usuario' : 'usuarios'} de ${activeBusiness.name}`
              : `${filteredUsers.length} ${filteredUsers.length === 1 ? 'usuario' : 'usuarios'} en ${ownerBusinesses.length} ${ownerBusinesses.length === 1 ? 'empresa' : 'empresas'}`
            : `${filteredUsers.length} ${filteredUsers.length === 1 ? 'usuario' : 'usuarios'} registrados`}
          toolbar={toolbar}
          searchable={false}
          pagination={true}
          itemsPerPage={10}
          itemsPerPageOptions={[10, 25, 50, 100]}
          loading={loading}
          emptyMessage="No hay usuarios registrados"
          striped={true}
          hoverable={true}
          bordered={false}
          compact={false}
        />

        <Modal
          closeOnOverlayClick={false}
          isOpen={showModal}
          onClose={closeModal}
          title={editingUser ? 'Editar usuario' : 'Nuevo usuario'}
          size="md"
          className="user-form-modal"
          footer={
            <>
              {modalError && (
                <div className="modal-error-text" style={{ 
                  color: '#dc2626', 
                  fontSize: '14px', 
                  marginBottom: '12px',
                  padding: '8px 12px',
                  backgroundColor: '#fef2f2',
                  borderRadius: 'var(--radius-standard)',
                  border: '1px solid #fca5a5',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px'
                }}>
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <IconTextButton
                  variant=""
                  size="sm"
                  icon={<X size={14} />}
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancelar
                </IconTextButton>
                <IconTextButton
                  variant="success"
                  size="sm"
                  icon={<Save size={14} />}
                  onClick={() => handleSave(form)}
                  disabled={saving || !canSubmit || (editingUser && !hasChanges())}
                  loading={saving}
                >
                  {editingUser ? 'Guardar cambios' : 'Crear usuario'}
                </IconTextButton>
              </div>
            </>
          }
        >
          <div className="user-form-fields">
            {isOwner && (
              <div className="form-group">
                <label>Empresa</label>
                {editingUser || selectedBusinessId ? (
                  <Input
                    value={editingUser?.business_name || activeBusiness?.name || ''}
                    disabled
                    size="sm"
                  />
                ) : (
                  <CustomCombobox forceDropup={false}
                    options={ownerBusinesses.map(business => ({
                      label: business.name,
                      value: business.id
                    }))}
                    value={form.business_id}
                    onChange={businessId => {
                      const nextRole = roles.find(role =>
                        String(role.business_id) === String(businessId)
                      );
                      setForm(current => ({
                        ...current,
                        business_id: businessId,
                        role_id: nextRole?.id || ''
                      }));
                    }}
                    placeholder="Selecciona una empresa"
                    filterable
                    size={isOwner ? 'sm' : 'md'}
                  />
                )}
              </div>
            )}
            <div className="form-row">
              <div className="form-group">
                <label>Nombre</label>
                <Input
                  value={form.first_name}
                  onChange={value => setFormField('first_name', value)}
                  placeholder="Nombre"
                  size="sm"
                  required
                />
              </div>
              <div className="form-group">
                <label>Apellido</label>
                <Input
                  value={form.last_name}
                  onChange={value => setFormField('last_name', value)}
                  placeholder="Apellido"
                  size="sm"
                  required
                />
              </div>
            </div>

            <div className="form-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
              <div className="form-group">
                <label>Email</label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={value => setFormField('email', value)}
                  placeholder="email@dominio.com"
                  size="sm"
                  required
                />
              </div>
              <div className="form-group">
                <label>Rol</label>
                <CustomCombobox forceDropup={false}
                  options={formRoles.map(role => ({ label: role.name, value: role.id }))}
                  value={form.role_id}
                  onChange={value => setFormField('role_id', value)}
                  placeholder="Sel. un rol"
                  filterable
                  size="sm"
                />
              </div>
            </div>

            <div className="form-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
              <div className="form-group">
                <label>
                  Contraseña {editingUser && <span className="hint">(opcional)</span>}
                </label>
                <Input
                  type="password"
                  value={form.password}
                  onChange={value => setFormField('password', value)}
                  placeholder={editingUser ? 'Nueva contraseña (opcional)' : 'Contraseña'}
                  size="sm"
                  autoComplete="new-password"
                  className="password-placeholder"
                />
              </div>
              {editingUser ? (
                <div className="form-group">
                  <label>Estado</label>
                  <CustomCombobox forceDropup={false}
                    options={[
                      { label: 'Activo', value: '1' },
                      { label: 'Inactivo', value: '0' }
                    ]}
                    value={form.is_active ? '1' : '0'}
                    onChange={value => setFormField('is_active', value === '1')}
                    placeholder="Selecciona estado"
                    filterable={false}
                    size="sm"
                  />
                </div>
              ) : (
                <div></div>
              )}
            </div>
          </div>
        </Modal>

        {isOwner && (
          <Modal
            closeOnOverlayClick={false}
            isOpen={!!assignmentUser}
            onClose={() => setAssignmentUser(null)}
            title="Asignar sucursales"
            size="sm"
            className="branch-assignment-modal"
            footer={
              <div className="branch-assignment-footer">
                {modalError && (
                  <div className="modal-error-text" role="alert">
                    <AlertCircle size={16} />
                    {modalError}
                  </div>
                )}
                <ButtonGroup className="branch-assignment-actions">
                  <IconTextButton
                    variant=""
                    size="md"
                    icon={<X size={14} />}
                    onClick={() => setAssignmentUser(null)}
                    disabled={saving}
                  >
                    Cancelar
                  </IconTextButton>
                  <IconTextButton
                    variant="success"
                    size="md"
                    icon={<Save size={14} />}
                    onClick={saveBranchAssignment}
                    disabled={saving}
                    loading={saving}
                  >
                    Guardar sucursales
                  </IconTextButton>
                </ButtonGroup>
              </div>
            }
          >
            <div className="branch-assignment-content">
              <div className="branch-assignment-summary">
                <span className="branch-assignment-summary-icon" aria-hidden="true">
                  <FiMapPin size={19} />
                </span>
                <div className="branch-assignment-summary-copy">
                  <span className="branch-assignment-eyebrow">Asignación para</span>
                  <strong>
                    {[assignmentUser?.first_name, assignmentUser?.last_name]
                      .filter(Boolean)
                      .join(' ') || 'Usuario'}
                  </strong>
                  {assignmentUser?.business_name && (
                    <span className="branch-assignment-business">
                      {assignmentUser.business_name}
                    </span>
                  )}
                </div>
              </div>

              <div className="branch-assignment-section-heading">
                <div>
                  <h3>Sucursales disponibles</h3>
                  <p>Selecciona dónde podrá operar este usuario.</p>
                </div>
                <span className="branch-assignment-count" aria-live="polite">
                  {selectedBranchIds.length} seleccionada{selectedBranchIds.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="user-branch-assignment-list">
                {branchOptions
                  .filter(branch =>
                    isOwner
                      ? String(branch.business_id) === String(assignmentUser?.business_id)
                      : true
                  )
                  .map(branch => (
                    <label
                      key={`${branch.business_id}:${branch.id}`}
                      className={`user-branch-assignment-option ${
                        selectedBranchIds.includes(String(branch.id)) ? 'is-selected' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Asignar sucursal ${branch.name}`}
                        checked={selectedBranchIds.includes(String(branch.id))}
                        onChange={event => {
                          setSelectedBranchIds(current => event.target.checked
                            ? [...current, String(branch.id)]
                            : current.filter(id => id !== String(branch.id))
                          );
                        }}
                      />
                      <span className="branch-assignment-option-copy">
                        <span className="branch-assignment-option-name">{branch.name}</span>
                        {branch.code && (
                          <span className="branch-assignment-code">{branch.code}</span>
                        )}
                      </span>
                      <span className="branch-assignment-option-state">
                        {selectedBranchIds.includes(String(branch.id)) ? 'Asignada' : 'Disponible'}
                      </span>
                    </label>
                  ))}
                {!branchOptions.some(branch =>
                  isOwner
                    ? String(branch.business_id) === String(assignmentUser?.business_id)
                    : true
                ) && (
                  <div className="branch-assignment-empty">
                    <AlertCircle size={18} />
                    <span>No hay sucursales activas disponibles para esta empresa.</span>
                  </div>
                )}
              </div>
            </div>
          </Modal>
        )}
      </div>
    </PageTemplate>
  );
}