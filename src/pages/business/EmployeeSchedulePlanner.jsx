import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from 'react-feather';
import { fetchWithAuth } from '../../config/api';
import PageTemplate from '../../components/PageTemplate';
import Modal from '../../components/General/Modal';
import Input from '../../components/General/Input';
import SearchInput from '../../components/General/SearchInput';
import CustomCombobox from '../../components/General/CustomCombobox';
import { ButtonGroup, IconTextButton } from '../../components/General/Button';
import { useSession } from '../../context/SessionContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAlert } from '../../components/ConfirmContext';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import '../../styles/EmployeeSchedulePlanner.css';

const EMPTY_FORM = {
  employee_id: '',
  branch_id: '',
  schedule_date: '',
  shift_start: '',
  shift_end: '',
  type: '',
  notes: '',
};

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDate(value) {
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date, amount) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

function startOfWeek(date) {
  return addDays(date, -((date.getDay() + 6) % 7));
}

function formatTime(value) {
  return String(value || '').slice(0, 5);
}

function formatDate(value) {
  if (!value) return '—';
  return parseDate(value).toLocaleDateString('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getShiftHours(schedule) {
  const [startHour, startMinute] = formatTime(schedule.shift_start).split(':').map(Number);
  const [endHour, endMinute] = formatTime(schedule.shift_end).split(':').map(Number);
  const start = startHour * 60 + startMinute;
  let end = endHour * 60 + endMinute;
  if (end < start) end += 24 * 60;
  return (end - start) / 60;
}

function getInitials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0] || '')
    .join('')
    .toUpperCase();
}

function ScheduleModal({
  branch,
  employees,
  schedule,
  initialDate,
  onClose,
  onSave,
  saving,
}) {
  const [form, setForm] = useState(() => schedule ? {
    employee_id: String(schedule.employee_id),
    branch_id: String(schedule.branch_id),
    schedule_date: String(schedule.schedule_date || '').slice(0, 10),
    shift_start: formatTime(schedule.shift_start),
    shift_end: formatTime(schedule.shift_end),
    type: schedule.type || '',
    notes: schedule.notes || '',
  } : {
    ...EMPTY_FORM,
    branch_id: String(branch.id),
    schedule_date: initialDate,
  });

  const setField = (field, value) => setForm(current => ({ ...current, [field]: value }));
  const employeeOptions = employees.map(employee => ({
    value: String(employee.id),
    label: `${employee.full_name}${employee.position ? ` · ${employee.position}` : ''}`,
  }));

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnOverlayClick={false}
      title={schedule ? 'Editar turno' : 'Nuevo turno'}
      size="lg"
      footer={(
        <ButtonGroup>
          <IconTextButton variant="" size="md" onClick={onClose} disabled={saving}>
            Cancelar
          </IconTextButton>
          <IconTextButton
            variant="success"
            size="md"
            icon={<Plus size={14} />}
            onClick={() => onSave(form)}
            loading={saving}
            disabled={saving}
          >
            Guardar turno
          </IconTextButton>
        </ButtonGroup>
      )}
    >
      <div className="schedule-modal-branch">
        <span>Sucursal</span>
        <strong>{branch.code ? `${branch.code} · ` : ''}{branch.name}</strong>
      </div>
      <div className="form-grid">
        <div className="form-group">
          <label>Colaborador/a *</label>
          <CustomCombobox
            options={employeeOptions}
            value={form.employee_id}
            onChange={value => setField('employee_id', value)}
            placeholder="Seleccionar colaborador/a"
            filterable
          />
        </div>
        <Input
          label="Fecha *"
          type="date"
          value={form.schedule_date}
          onChange={value => setField('schedule_date', value)}
          required
        />
        <Input
          label="Hora de inicio *"
          type="time"
          value={form.shift_start}
          onChange={value => setField('shift_start', value)}
          required
        />
        <Input
          label="Hora de fin *"
          type="time"
          value={form.shift_end}
          onChange={value => setField('shift_end', value)}
          required
        />
        <Input
          label="Tipo de turno"
          value={form.type}
          onChange={value => setField('type', value)}
          placeholder="Ej. Mañana, tarde"
          maxLength={30}
        />
        <Input
          label="Notas"
          type="textarea"
          value={form.notes}
          onChange={value => setField('notes', value)}
          placeholder="Observaciones del turno"
          rows={3}
        />
      </div>
    </Modal>
  );
}

export default function EmployeeSchedulePlanner() {
  const { getPagePermissions } = useBusinessNavigation();
  const permissions = getPagePermissions('employees', 'employees.schedules');
  const { activeBranchId } = useSession();
  const { showConfirm } = useConfirm();
  const alert = useAlert();
  const [branches, setBranches] = useState([]);
  const [branchFilter, setBranchFilter] = useState('');
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [schedules, setSchedules] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [unassignedSchedules, setUnassignedSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [initialDate, setInitialDate] = useState(dateKey(new Date()));
  const [legacyBranchSelections, setLegacyBranchSelections] = useState({});

  const loadBranches = useCallback(async () => {
    setBranchesLoading(true);
    setError('');
    try {
      const response = await fetchWithAuth('/employee-schedules/branches');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudieron cargar las sucursales.');
      if (!Array.isArray(data)) throw new Error('La respuesta de sucursales no es válida.');

      setBranches(data);
      setBranchFilter(current => {
        if (data.some(branch => String(branch.id) === current)) return current;
        const activeBranch = data.find(branch => String(branch.id) === String(activeBranchId));
        return activeBranch ? String(activeBranch.id) : String(data[0]?.id || '');
      });
    } catch (loadError) {
      setError(loadError.message || 'No se pudieron cargar las sucursales.');
      setBranches([]);
      setBranchFilter('');
    } finally {
      setBranchesLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const loadData = useCallback(async () => {
    if (!branchFilter) {
      setSchedules([]);
      setEmployees([]);
      setUnassignedSchedules([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const from = dateKey(weekStart);
    const to = dateKey(addDays(weekStart, 6));
    try {
      const [schedulesResponse, employeesResponse, unassignedResponse] = await Promise.all([
        fetchWithAuth('/employee-schedules', {
          params: { branch_id: branchFilter, from, to },
        }),
        fetchWithAuth('/employee-schedules/employees', {
          params: { branch_id: branchFilter },
        }),
        fetchWithAuth('/employee-schedules/unassigned'),
      ]);
      const [schedulesData, employeesData, unassignedData] = await Promise.all([
        schedulesResponse.json(),
        employeesResponse.json(),
        unassignedResponse.json(),
      ]);
      if (!schedulesResponse.ok) throw new Error(schedulesData.error || 'No se pudieron cargar los horarios.');
      if (!employeesResponse.ok) throw new Error(employeesData.error || 'No se pudieron cargar los colaboradores.');
      if (!unassignedResponse.ok) throw new Error(unassignedData.error || 'No se pudieron cargar los horarios pendientes.');
      if (![schedulesData, employeesData, unassignedData].every(Array.isArray)) {
        throw new Error('La respuesta del servidor no tiene el formato esperado.');
      }

      setSchedules(schedulesData);
      setEmployees(employeesData);
      setUnassignedSchedules(unassignedData);
      setLegacyBranchSelections(current => {
        const next = { ...current };
        for (const schedule of unassignedData) {
          const options = (schedule.available_branch_ids || []).map(String);
          if (!options.includes(next[schedule.id])) {
            next[schedule.id] = options.length === 1 ? options[0] : '';
          }
        }
        return next;
      });
    } catch (loadError) {
      setError(loadError.message || 'No se pudieron cargar los horarios.');
      setSchedules([]);
      setEmployees([]);
      setUnassignedSchedules([]);
    } finally {
      setLoading(false);
    }
  }, [branchFilter, weekStart]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    return {
      date,
      key: dateKey(date),
      day: date.toLocaleDateString('es-EC', { weekday: 'short' }).replace('.', ''),
      dateLabel: date.toLocaleDateString('es-EC', { day: '2-digit', month: 'short' }),
    };
  }), [weekStart]);

  const rangeLabel = `${weekStart.toLocaleDateString('es-EC', { day: 'numeric', month: 'short' })} – ${
    addDays(weekStart, 6).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' })
  }`;

  const visibleEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return employees;
    return employees.filter(employee =>
      `${employee.full_name || ''} ${employee.position || ''}`.toLowerCase().includes(query)
    );
  }, [employees, search]);

  const scheduleMap = useMemo(() => {
    const result = new Map();
    for (const schedule of schedules) {
      const key = `${schedule.employee_id}:${String(schedule.schedule_date).slice(0, 10)}`;
      result.set(key, [...(result.get(key) || []), schedule]);
    }
    return result;
  }, [schedules]);

  const summary = useMemo(() => {
    const scheduledEmployeeIds = new Set(schedules.map(schedule => String(schedule.employee_id)));
    const totalHours = schedules.reduce((total, schedule) => total + getShiftHours(schedule), 0);
    return {
      employees: employees.length,
      shifts: schedules.length,
      unplanned: employees.filter(employee => !scheduledEmployeeIds.has(String(employee.id))).length,
      totalHours,
    };
  }, [employees, schedules]);

  const loadDataForCurrentView = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const openCreate = scheduleDate => {
    setEditing(null);
    setInitialDate(scheduleDate || dateKey(new Date()));
    setShowModal(true);
  };

  const openEdit = schedule => {
    setEditing(schedule);
    setInitialDate(String(schedule.schedule_date).slice(0, 10));
    setShowModal(true);
  };

  const saveSchedule = async form => {
    if (!form.employee_id || !form.schedule_date || !form.shift_start || !form.shift_end) {
      await alert.error('Completa el colaborador, fecha y horario.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetchWithAuth(
        editing
          ? `/employee-schedules/${editing.id}?branch_id=${encodeURIComponent(branchFilter)}`
          : '/employee-schedules',
        {
          method: editing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...form, branch_id: Number(branchFilter) }),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar el turno.');
      setSaving(false);
      await alert.success(editing ? 'Turno actualizado correctamente.' : 'Turno creado correctamente.');
      setShowModal(false);
      setEditing(null);
      await loadData();
    } catch (saveError) {
      await alert.error(saveError.message || 'No se pudo guardar el turno.');
    } finally {
      setSaving(false);
    }
  };

  const deleteSchedule = async schedule => {
    if (!await showConfirm({
      title: 'Eliminar turno',
      message: `¿Quieres eliminar el turno de ${schedule.full_name}?`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })) return;

    try {
      const response = await fetchWithAuth(
        `/employee-schedules/${schedule.id}?branch_id=${encodeURIComponent(branchFilter)}`,
        { method: 'DELETE' }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo eliminar el turno.');
      await alert.success('Turno eliminado correctamente.');
      await loadData();
    } catch (deleteError) {
      await alert.error(deleteError.message || 'No se pudo eliminar el turno.');
    }
  };

  const copyPreviousWeek = async () => {
    const sourceStart = addDays(weekStart, -7);
    const sourceEnd = addDays(weekStart, -1);
    if (!await showConfirm({
      title: 'Copiar semana anterior',
      message: `Se copiarán a ${rangeLabel} los turnos de ${sourceStart.toLocaleDateString('es-EC')} a ${sourceEnd.toLocaleDateString('es-EC')}. Los turnos ya existentes no se duplicarán.`,
      confirmText: 'Copiar semana',
      cancelText: 'Cancelar',
    })) return;

    setSaving(true);
    try {
      const response = await fetchWithAuth('/employee-schedules/copy-week', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branch_id: Number(branchFilter),
          source_from: dateKey(sourceStart),
          source_to: dateKey(sourceEnd),
          target_from: dateKey(weekStart),
          target_to: dateKey(addDays(weekStart, 6)),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo copiar la semana.');
      setSaving(false);
      await alert.success(`${result.copied || 0} turnos copiados a la semana seleccionada.`);
      await loadData();
    } catch (copyError) {
      await alert.error(copyError.message || 'No se pudo copiar la semana.');
    } finally {
      setSaving(false);
    }
  };

  const assignLegacySchedule = async schedule => {
    const branchId = legacyBranchSelections[schedule.id];
    if (!branchId) {
      await alert.error('Selecciona una sucursal asignada al colaborador.');
      return;
    }
    try {
      const response = await fetchWithAuth(`/employee-schedules/${schedule.id}/branch`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branch_id: Number(branchId) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo asignar la sucursal.');
      await alert.success('Sucursal asignada al horario anterior.');
      await loadData();
    } catch (assignError) {
      await alert.error(assignError.message || 'No se pudo asignar la sucursal.');
    }
  };

  const selectedBranch = branches.find(branch => String(branch.id) === branchFilter);
  const branchOptions = branches.map(branch => ({
    value: String(branch.id),
    label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
  }));
  const todayKey = dateKey(new Date());
  const firstScheduleDate = weekDays.some(day => day.key === todayKey) ? todayKey : weekDays[0]?.key;

  return (
    <PageTemplate
      title="Planificador de horarios"
      subtitle="Organiza los turnos semanales por sucursal y colaborador"
      theme="business"
      loading={branchesLoading || loading}
      loadingContent={(
        <div className="schedule-planner-loading" aria-label="Cargando planificación">
          <div className="schedule-loading-bar" />
          <div className="schedule-loading-grid">
            {Array.from({ length: 14 }, (_, index) => <div key={index} />)}
          </div>
        </div>
      )}
      error={error}
      onRetry={() => { loadBranches(); loadData(); }}
      className="compact-page-template"
      headerAction={(
        <button
          onClick={loadDataForCurrentView}
          className="dashboard-refresh-btn-header"
          disabled={refreshing || loading}
          title="Actualizar horarios"
        >
          <RefreshCw size={18} className={refreshing ? 'spinning' : ''} />
          <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      )}
    >
      <div className="employee-schedule-planner">
        {!branches.length ? (
          <div className="schedule-empty-state">
            <Calendar size={28} />
            <strong>No hay sucursales disponibles</strong>
            <span>Verifica que tengas una sucursal activa asignada para planificar horarios.</span>
          </div>
        ) : (
          <>
            <section className="schedule-planner-toolbar" aria-label="Controles del planificador">
              <div className="schedule-branch-picker">
                <span className="schedule-select-label">Sucursal</span>
                <CustomCombobox
                  options={branchOptions}
                  value={branchFilter}
                  onChange={setBranchFilter}
                  placeholder="Seleccionar sucursal"
                  filterable={branchOptions.length > 5}
                  size="sm"
                  ariaLabel="Sucursal del planificador"
                />
              </div>

              <div className="schedule-week-controls" aria-label="Semana seleccionada">
                <button
                  type="button"
                  className="schedule-icon-button"
                  onClick={() => setWeekStart(current => addDays(current, -7))}
                  aria-label="Semana anterior"
                >
                  <ChevronLeft size={17} />
                </button>
                <div className="schedule-week-range">
                  <span>Semana de planificación</span>
                  <strong>{rangeLabel}</strong>
                </div>
                <button
                  type="button"
                  className="schedule-icon-button"
                  onClick={() => setWeekStart(current => addDays(current, 7))}
                  aria-label="Semana siguiente"
                >
                  <ChevronRight size={17} />
                </button>
                <button
                  type="button"
                  className="schedule-today-button"
                  onClick={() => setWeekStart(startOfWeek(new Date()))}
                >
                  Hoy
                </button>
              </div>

              <div className="schedule-planner-actions">
                {permissions.canCreate && (
                  <>
                    <button
                      type="button"
                      className="schedule-copy-button"
                      onClick={copyPreviousWeek}
                      disabled={saving || loading}
                    >
                      <Copy size={15} />
                      Copiar semana anterior
                    </button>
                    <IconTextButton
                      variant="success"
                      size="sm"
                      icon={<Plus size={14} />}
                      onClick={() => openCreate(firstScheduleDate)}
                      disabled={!branchFilter || saving}
                    >
                      Nuevo turno
                    </IconTextButton>
                  </>
                )}
              </div>
            </section>

            <section className="schedule-planner-filter">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Buscar colaborador/a..."
                size="sm"
                variant="bordered"
                className="schedule-search"
                onClear={() => setSearch('')}
                autoFocus={false}
              />
              <span className="schedule-branch-context">
                {selectedBranch ? `Planificando: ${selectedBranch.name}` : 'Selecciona una sucursal'}
              </span>
            </section>

            <section className="rd-kpi-strip schedule-summary" aria-label="Resumen semanal">
              <div className="rd-kpi">
                <div className="rd-kpi-label">Total colaboradores</div>
                <div className="rd-kpi-value">{summary.employees}</div>
              </div>
              <div className="rd-kpi">
                <div className="rd-kpi-label">Turnos programados</div>
                <div className="rd-kpi-value">{summary.shifts}</div>
              </div>
              <div className="rd-kpi">
                <div className="rd-kpi-label">Horas de la semana</div>
                <div className="rd-kpi-value">{summary.totalHours.toFixed(1)} h</div>
              </div>
              <div className="rd-kpi">
                <div className="rd-kpi-label">Sin horario esta semana</div>
                <div className="rd-kpi-value">{summary.unplanned}</div>
              </div>
            </section>

            {!!unassignedSchedules.length && (
              <section className="schedule-legacy-panel" aria-labelledby="schedule-legacy-title">
                <header>
                  <div>
                    <h2 id="schedule-legacy-title">Horarios anteriores por asignar</h2>
                    <p>Estos registros no tenían sucursal guardada. Asígnalos solo a una sucursal del colaborador.</p>
                  </div>
                  <span>{unassignedSchedules.length}</span>
                </header>
                <div className="schedule-legacy-list">
                  {unassignedSchedules.map(schedule => {
                    const allowedIds = (schedule.available_branch_ids || []).map(String);
                    const allowedBranches = branches.filter(branch => allowedIds.includes(String(branch.id)));
                    return (
                      <div className="schedule-legacy-row" key={schedule.id}>
                        <div>
                          <strong>{schedule.full_name}</strong>
                          <span>{formatDate(schedule.schedule_date)} · {formatTime(schedule.shift_start)}–{formatTime(schedule.shift_end)}</span>
                        </div>
                        {allowedBranches.length ? (
                          <div className="schedule-legacy-action">
                            <CustomCombobox
                              options={allowedBranches.map(branch => ({
                                value: String(branch.id),
                                label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
                              }))}
                              value={legacyBranchSelections[schedule.id] || ''}
                              onChange={value => setLegacyBranchSelections(current => ({
                                ...current,
                                [schedule.id]: value,
                              }))}
                              placeholder="Asignar sucursal"
                              filterable={allowedBranches.length > 5}
                              size="sm"
                              ariaLabel={`Sucursal para el horario de ${schedule.full_name}`}
                            />
                            {permissions.canEdit && (
                              <IconTextButton
                                variant="blue"
                                size="sm"
                                onClick={() => assignLegacySchedule(schedule)}
                                disabled={!legacyBranchSelections[schedule.id]}
                              >
                                Asignar
                              </IconTextButton>
                            )}
                          </div>
                        ) : (
                          <span className="schedule-legacy-warning">Asigna primero al colaborador a una sucursal.</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {!branchFilter ? (
              <div className="schedule-empty-state">Selecciona una sucursal para ver su planificación.</div>
            ) : !visibleEmployees.length ? (
              <div className="schedule-empty-state">
                <Users size={26} />
                <strong>No hay colaboradores activos en esta sucursal</strong>
                <span>Asigna colaboradores a la sucursal para poder planificar sus turnos.</span>
              </div>
            ) : (
              <div className="schedule-week-scroll">
                <div className="schedule-week-grid">
                  <div className="schedule-grid-header schedule-employee-heading">Colaborador/a</div>
                  {weekDays.map(day => (
                    <div className="schedule-grid-header schedule-day-heading" key={day.key}>
                      <span>{day.day}</span>
                      <strong>{day.dateLabel}</strong>
                    </div>
                  ))}

                  {visibleEmployees.map(employee => (
                    <React.Fragment key={employee.id}>
                      <div className="schedule-employee-cell">
                        <span className="schedule-employee-avatar">{getInitials(employee.full_name)}</span>
                        <span className="schedule-employee-details">
                          <strong>{employee.full_name}</strong>
                          <small>{employee.position || 'Colaborador/a'}</small>
                        </span>
                      </div>
                      {weekDays.map(day => {
                        const cellSchedules = scheduleMap.get(`${employee.id}:${day.key}`) || [];
                        return (
                          <div className="schedule-day-cell" key={`${employee.id}:${day.key}`}>
                            {cellSchedules.map(schedule => (
                              <div className="schedule-shift" key={schedule.id}>
                                <button
                                  type="button"
                                  className="schedule-shift-content"
                                  onClick={() => openEdit(schedule)}
                                  disabled={!permissions.canEdit}
                                  title={permissions.canEdit ? 'Editar turno' : schedule.type || 'Turno'}
                                >
                                  <strong>{formatTime(schedule.shift_start)}–{formatTime(schedule.shift_end)}</strong>
                                  <span>{schedule.type || 'Turno'}</span>
                                </button>
                                {permissions.canDelete && (
                                  <button
                                    type="button"
                                    className="schedule-shift-delete"
                                    onClick={() => deleteSchedule(schedule)}
                                    aria-label={`Eliminar turno de ${employee.full_name}`}
                                    title="Eliminar turno"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </div>
                            ))}
                            {permissions.canCreate && (
                              <button
                                type="button"
                                className="schedule-add-shift"
                                onClick={() => openCreate(day.key)}
                                aria-label={`Agregar turno para ${employee.full_name} el ${day.dateLabel}`}
                                title="Agregar turno"
                              >
                                <Plus size={14} />
                              </button>
                            )}
                            {!cellSchedules.length && !permissions.canCreate && (
                              <span className="schedule-empty-cell">—</span>
                            )}
                          </div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {showModal && selectedBranch && (
        <ScheduleModal
          branch={selectedBranch}
          employees={employees}
          schedule={editing}
          initialDate={initialDate}
          onClose={() => { setShowModal(false); setEditing(null); }}
          onSave={saveSchedule}
          saving={saving}
        />
      )}
    </PageTemplate>
  );
}
