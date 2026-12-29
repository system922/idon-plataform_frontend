import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSession } from '../../context/SessionContext'; // ✅ AGREGADO
import PageTemplate from '../../components/PageTemplate';
import {
  FiCheckCircle, FiXCircle,
  FiRefreshCw, FiPlus, FiAlertCircle,
  FiArrowRight, FiLogOut, FiLogIn, FiEdit2, FiEye
} from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api';
import { useAlert } from '../../components/ConfirmContext';
import Modal from '../../components/General/Modal';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import SearchInput from '../../components/General/SearchInput';
import TableSkeleton from '../../components/General/TableSkeleton';
import Table from '../../components/General/Table';
import CustomCombobox from '../../components/General/CustomCombobox';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import '../../styles/General/Components/FilterToolbarLabels.css';

// ─── Helper para formatear hora ─────────────────────────────────────────────
const formatTime = (val) => {
  if (!val) return '';
  const date = new Date(val);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatTimeInput = (val) => {
  if (!val) return '';
  const date = new Date(val);
  if (isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

function calculateWorkedMinutes(events, includeOpenInterval = false) {
  if (!Array.isArray(events) || events.length === 0) return null;

  let activeStart = null;
  let totalMilliseconds = 0;
  const orderedEvents = [...events].sort(
    (first, second) => new Date(first.event_time) - new Date(second.event_time)
  );

  orderedEvents.forEach(event => {
    const eventTime = new Date(event.event_time).getTime();
    if (!Number.isFinite(eventTime)) return;

    if (event.type === 'check_in' || event.type === 'lunch_in') {
      activeStart = eventTime;
    } else if (event.type === 'lunch_out' || event.type === 'check_out') {
      if (activeStart !== null) {
        totalMilliseconds += Math.max(0, eventTime - activeStart);
        activeStart = null;
      }
    }
  });

  if (includeOpenInterval && activeStart !== null) {
    totalMilliseconds += Math.max(0, Date.now() - activeStart);
  }

  return totalMilliseconds > 0 ? Math.round(totalMilliseconds / 60000) : null;
}

function formatWorkedMinutes(minutes) {
  if (!Number.isFinite(minutes)) return '—';
  const totalMinutes = Math.max(0, Math.round(minutes));
  return `${Math.floor(totalMinutes / 60)} h ${String(totalMinutes % 60).padStart(2, '0')} min`;
}

// ─── Helper para obtener estado ─────────────────────────────────────────────
const getStatus = (attendance) => {
  if (!attendance) return 'Sin registro';
  if (attendance.salida) return 'Completo';
  if (attendance.entrada) return 'En progreso';
  return 'Sin registro';
};

const DATE_OPTIONS = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'day', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Este trimestre' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
];

const HISTORY_STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'complete', label: 'Completo' },
  { value: 'progress', label: 'En progreso' },
  { value: 'none', label: 'Sin registro' },
];

function toDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function getDateRange(period, customStart, customEnd) {
  if (period === 'custom') return { from: customStart || null, to: customEnd || null };
  if (period === 'all') return { from: null, to: null };

  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const to = new Date(from);
  if (period === 'day') return { from: toDateKey(from), to: toDateKey(to) };
  if (period === 'week') {
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    to.setTime(from.getTime());
    to.setDate(from.getDate() + 6);
  } else if (period === 'month') {
    from.setDate(1);
    to.setMonth(to.getMonth() + 1, 0);
  } else if (period === 'quarter') {
    from.setMonth(Math.floor(from.getMonth() / 3) * 3, 1);
    to.setMonth(from.getMonth() + 3, 0);
  } else if (period === 'year') {
    from.setMonth(0, 1);
    to.setMonth(11, 31);
  }
  return { from: toDateKey(from), to: toDateKey(to) };
}

function formatAttendanceDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : '—';
}

// ─── Componente de reloj digital ───────────────────────────────────────────
function ClockDisplay({ time }) {
  const formatClockTime = (date) => {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('es-ES', { 
      weekday: 'long', 
      day: 'numeric', 
      month: 'long', 
      year: 'numeric' 
    });
  };

  return (
    <div className="att-clock-container">
      <div className="att-clock-digital">
        <span className="att-clock-time">{formatClockTime(time)}</span>
      </div>
      <div className="att-clock-date">
        {formatDate(time)}
      </div>
    </div>
  );
}

function getScheduleDeviation(type, shifts, currentTime) {
  const scheduledShifts = shifts
    .map(shift => ({
      start: String(shift.shift_start || '').slice(0, 5),
      end: String(shift.shift_end || '').slice(0, 5),
    }))
    .filter(shift => /^\d{2}:\d{2}$/.test(shift.start) && /^\d{2}:\d{2}$/.test(shift.end))
    .sort((left, right) => left.start.localeCompare(right.start));
  if (scheduledShifts.length === 0) return null;
  if (['lunch_out', 'lunch_in'].includes(type) && scheduledShifts.length < 2) return null;

  const plannedByType = {
    check_in: scheduledShifts[0].start,
    lunch_out: scheduledShifts[0].end,
    lunch_in: scheduledShifts[1]?.start,
    check_out: scheduledShifts[scheduledShifts.length - 1].end,
  };
  const planned = plannedByType[type];
  if (!planned) return null;

  const actualSeconds = currentTime.getHours() * 3600 +
    currentTime.getMinutes() * 60 + currentTime.getSeconds();
  const plannedSeconds = Number(planned.slice(0, 2)) * 3600 +
    Number(planned.slice(3, 5)) * 60;
  const differenceSeconds = actualSeconds - plannedSeconds;
  const differenceMinutes = Math.round(Math.abs(differenceSeconds) / 60);
  if (differenceMinutes <= 10) return null;

  const labels = {
    check_in: 'Entrada',
    lunch_out: 'Salida a almuerzo',
    lunch_in: 'Regreso de almuerzo',
    check_out: 'Salida',
  };
  const label = labels[type];
  const duration = differenceMinutes >= 60
    ? `${Math.floor(differenceMinutes / 60)}:${String(differenceMinutes % 60).padStart(2, '0')}`
    : `${differenceMinutes} min`;
  const direction = differenceSeconds > 0 ? 'de retraso' : 'de anticipación';
  return `Novedad: ${label} con ${duration} ${direction} respecto al horario programado (${planned}).`;
}

// ─── Modal de Registro de Asistencia por Cédula ──────────────────────────────
function AttendanceModal({ employees, attendanceData, onClose, onSave, saving, canCreate }) {
  const [cedula, setCedula] = useState('');
  const [employee, setEmployee] = useState(null);
  const [type, setType] = useState('');
  const [availableTypes, setAvailableTypes] = useState([]);
  const [error, setError] = useState('');
  const [loadingEmployee, setLoadingEmployee] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const employeeAttendance = attendanceData.find(record => record.id === employee?.id);
  const scheduledShifts = Array.isArray(employeeAttendance?.scheduledShifts)
    ? employeeAttendance.scheduledShifts
    : [];
  const scheduleDeviation = getScheduleDeviation(type, scheduledShifts, currentTime);

  // Buscar colaborador/a por cédula y determinar marcación disponible
  useEffect(() => {
    if (cedula.length !== 10) {
      setEmployee(null);
      setAvailableTypes([]);
      setType('');
      setError('');
      setLoadingEmployee(false);
      return;
    }

    setLoadingEmployee(true);
    setError('');

    // Buscar colaborador/a en la lista de colaboradores/as
    const normalizeDocumentNumber = value => String(value || '').replace(/\D/g, '');
    const foundInDirectory = employees.find(e =>
      normalizeDocumentNumber(e.document_number || e.cedula) === cedula
    );
    const existingAttendance = attendanceData.find(record =>
      normalizeDocumentNumber(record.cedula || record.document_number) === cedula &&
      [
        record.horaEntrada,
        record.horaSalidaAlmuerzo,
        record.horaEntradaAlmuerzo,
        record.horaSalida,
      ].some(Boolean)
    );
    const found = foundInDirectory || (existingAttendance && {
      id: existingAttendance.id,
      full_name: existingAttendance.name || existingAttendance.full_name,
      position: existingAttendance.position,
      document_number: existingAttendance.cedula || existingAttendance.document_number,
    });
    
    if (!found) {
      setEmployee(null);
      setAvailableTypes([]);
      setType('');
      setError('Colaborador/a no encontrado');
      setLoadingEmployee(false);
      return;
    }

    setEmployee(found);

    // Buscar asistencia del Colaborador/a en los datos de asistencia del día
    const empAttendance = attendanceData.find(a => a.id === found.id);
    
    // Determinar qué marcaciones están disponibles
    const missing = [];

    // Si no hay registro de asistencia o no tiene entrada
    if (!empAttendance || !empAttendance.horaEntrada) {
      missing.push({ value: 'check_in', label: 'Entrada', icon: <FiLogIn size={14} /> });
      setAvailableTypes(missing);
      setType('check_in');
      setError('');
      setLoadingEmployee(false);
      return;
    }

    // Si tiene entrada, verificar siguientes pasos
    const hasLunchOut = empAttendance.horaSalidaAlmuerzo;
    const hasLunchIn = empAttendance.horaEntradaAlmuerzo;
    const hasCheckOut = empAttendance.horaSalida;

    // Si no tiene salida de almuerzo ni salida final
    if (!hasLunchOut && !hasCheckOut) {
      const hasSplitSchedule = Array.isArray(empAttendance.scheduledShifts) &&
        empAttendance.scheduledShifts.length > 1;
      if (hasSplitSchedule) {
        missing.push({ value: 'lunch_out', label: 'Salida a almuerzo', icon: <FiArrowRight size={14} /> });
      } else {
        missing.push(
          { value: 'check_out', label: 'Salida (Cierre)', icon: <FiLogOut size={14} /> },
          { value: 'lunch_out', label: 'Salida a almuerzo', icon: <FiArrowRight size={14} /> }
        );
      }
      setAvailableTypes(missing);
      setType(hasSplitSchedule ? 'lunch_out' : 'check_out');
      setError('');
      setLoadingEmployee(false);
      return;
    }

    // Si ya salió a almuerzo pero no ha vuelto
    if (hasLunchOut && !hasLunchIn) {
      missing.push({ value: 'lunch_in', label: 'Regreso de almuerzo', icon: <FiLogIn size={14} /> });
      setAvailableTypes(missing);
      if (missing.length > 0) setType(missing[0].value);
      setError('');
      setLoadingEmployee(false);
      return;
    }

    // Si ya volvió de almuerzo pero no ha salido
    if (hasLunchIn && !hasCheckOut) {
      missing.push({ value: 'check_out', label: 'Salida (Cierre)', icon: <FiLogOut size={14} /> });
      setAvailableTypes(missing);
      if (missing.length > 0) setType(missing[0].value);
      setError('');
      setLoadingEmployee(false);
      return;
    }

    // Jornada completa
    setAvailableTypes([]);
    setType('');
    setError('Colaborador/a con Jornada completada – No hay más marcaciones pendientes');
    setLoadingEmployee(false);

  }, [cedula, employees, attendanceData]);

  const handleSubmit = () => {
    if (!employee) {
      setError('Colaborador/a no encontrado');
      return;
    }
    if (availableTypes.length === 0) {
      setError('No hay marcaciones disponibles');
      return;
    }
    if (!type) {
      setError('Seleccione un tipo de marcación');
      return;
    }

    onSave({ 
      employee_id: employee.id, 
      type: type,
      employee_name: employee.full_name 
    });
  };

  const handleCedulaChange = (value) => {
    const clean = value.replace(/\D/g, '');
    setCedula(clean);
    setError('');
  };

  const getTypeLabel = (typeValue) => {
    const found = availableTypes.find(t => t.value === typeValue);
    return found ? found.label : '';
  };

  const getTypeIcon = (typeValue) => {
    const found = availableTypes.find(t => t.value === typeValue);
    return found?.icon || null;
  };

  const getRegisterButtonLabel = () => {
    const labels = {
      check_in: 'Entrada',
      check_out: 'Salida',
      lunch_out: 'Salida a almuerzo',
      lunch_in: 'Regreso de almuerzo',
    };
    return labels[type] ? `Registrar ${labels[type]}` : 'Registrar';
  };

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Registrar Asistencia"
      size="sm"
      className="att-register-modal"
      footer={
        <>
          {error && (
            <div className={`att-modal-error ${error.includes('Jornada completada') ? 'success' : 'error'}`}>
              {error.includes('Jornada completada') ? <FiCheckCircle size={16} /> : <FiAlertCircle size={16} />}
              {error}
            </div>
          )}
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="sm"
              icon={<FiXCircle size={14} />}
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<FiPlus size={14} />}
              onClick={handleSubmit}
              disabled={!canCreate || !employee || availableTypes.length === 0 || saving || loadingEmployee}
              loading={saving}
            >
              {saving ? 'Guardando...' : getRegisterButtonLabel()}
            </IconTextButton>
          </ButtonGroup>
        </>
      }
    >
      <div className="att-modal-body">
        <div className={`att-register-identity-row${employee && !loadingEmployee ? ' has-employee' : ''}`}>
          <div className="att-form-group att-cedula-field">
            <label className="att-form-label">No. Cédula *</label>
            <Input
              type="text"
              value={cedula}
              onChange={handleCedulaChange}
              placeholder="Ej: 1234567890"
              size="sm"
              autoFocus
              maxLength={10}
              required
            />
          </div>

          {employee && !loadingEmployee && (
            <div className="att-form-group att-employee-field">
              <label className="att-form-label">Colaborador/a</label>
              <div className="att-employee-name">{employee.full_name}</div>
            </div>
          )}
        </div>

        {/* Loading */}
        {loadingEmployee && (
          <div className="att-loading">
            <FiRefreshCw size={20} className="spinning" />
            Buscando colaborador/a...
          </div>
        )}

        <div className={`att-register-time-type-row${employee && !loadingEmployee && availableTypes.length > 1 ? ' has-types' : ''}`}>
          <ClockDisplay time={currentTime} />

          {employee && !loadingEmployee && availableTypes.length > 1 && (
            <div className="att-form-group att-register-type-group">
              <label className="att-form-label">Tipo de marcación *</label>
              <div className="att-type-options">
                {availableTypes.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setType(opt.value)}
                    className={`att-type-option ${type === opt.value ? 'active' : ''}`}
                    aria-pressed={type === opt.value}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {employee && !loadingEmployee && scheduleDeviation && (
          <div className="att-schedule-novelty" role="status" aria-live="polite">
            <FiAlertCircle size={15} />
            <span>{scheduleDeviation}</span>
          </div>
        )}
        {employee && !loadingEmployee &&
          ['check_in', 'lunch_out', 'lunch_in', 'check_out'].includes(type) &&
          scheduledShifts.length === 0 && (
            <div className="att-schedule-info" role="status">
              No hay un horario programado para comparar esta marcación.
            </div>
          )}

        {/* Mensaje de jornada completa */}
        {employee && !loadingEmployee && availableTypes.length === 0 && (
          <div className="att-complete-message">
            <FiCheckCircle size={20} />
            Jornada completada – No hay más marcaciones pendientes
          </div>
        )}

        {/* Resumen de la marcación */}
        {employee && !loadingEmployee && type && (
          <div className="att-summary">
            <strong>Resumen:</strong>
            <span>{employee.full_name} •</span>
            <span className="att-summary-type">
              {getTypeIcon(type)}
              {getTypeLabel(type)}
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}

const ATTENDANCE_TIME_FIELDS = [
  { key: 'horaEntradaInput', type: 'check_in', label: 'Entrada' },
  { key: 'horaSalidaAlmuerzoInput', type: 'lunch_out', label: 'Salida a almuerzo' },
  { key: 'horaEntradaAlmuerzoInput', type: 'lunch_in', label: 'Regreso de almuerzo' },
  { key: 'horaSalidaInput', type: 'check_out', label: 'Salida' },
];

const ATTENDANCE_EVENT_LABELS = {
  check_in: 'Entrada',
  lunch_out: 'Salida a almuerzo',
  lunch_in: 'Regreso de almuerzo',
  check_out: 'Salida',
};

function AttendanceDetailsModal({ attendance, onClose }) {
  const events = Array.isArray(attendance.events) ? attendance.events : [];

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Detalle de marcaciones del día"
      size="sm"
      className="att-day-details-modal"
      footer={(
        <ButtonGroup>
          <IconTextButton variant="" size="sm" onClick={onClose}>Cerrar</IconTextButton>
        </ButtonGroup>
      )}
    >
      <div className="att-day-details">
        <div className="att-day-details-employee">
          <strong>{attendance.name || 'Colaborador/a'}</strong>
          <span>{formatAttendanceDate(attendance.date)}</span>
        </div>
        {events.length > 0 ? (
          <div className="att-day-details-list">
            {events.map((event, index) => (
              <article
                className="att-day-detail-item"
                key={`${event.type}-${event.event_time}-${index}`}
              >
                <div className="att-day-detail-heading">
                  <strong>{ATTENDANCE_EVENT_LABELS[event.type] || 'Marcación'}</strong>
                  <time>{formatTime(event.event_time) || '—'}</time>
                </div>
                {event.notes && (
                  <div className="att-day-detail-novelty">
                    <FiAlertCircle size={15} />
                    <span>{event.notes}</span>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="att-day-details-empty">No hay marcaciones registradas para este día.</p>
        )}
      </div>
    </Modal>
  );
}

function EditAttendanceModal({ attendance, onClose, onSave, saving }) {
  const [times, setTimes] = useState(() => Object.fromEntries(
    ATTENDANCE_TIME_FIELDS
      .filter(field => attendance[field.key])
      .map(field => [field.type, attendance[field.key]])
  ));
  const [error, setError] = useState('');

  const handleSubmit = async event => {
    event.preventDefault();
    if (!Object.values(times).some(Boolean)) {
      setError('Debe quedar al menos una marcación registrada.');
      return;
    }

    try {
      setError('');
      await onSave(attendance.id, times);
    } catch (saveError) {
      setError(saveError.message || 'No se pudieron actualizar las horas.');
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      title="Editar asistencia"
      size="sm"
      className="att-edit-attendance-modal"
      footer={(
        <ButtonGroup>
          <IconTextButton variant="" size="sm" onClick={onClose} disabled={saving}>
            Cancelar
          </IconTextButton>
          <IconTextButton
            variant="success"
            size="sm"
            type="submit"
            form="attendance-edit-form"
            disabled={saving}
            loading={saving}
          >
            Guardar horas
          </IconTextButton>
        </ButtonGroup>
      )}
    >
      <form id="attendance-edit-form" className="att-edit-form" onSubmit={handleSubmit}>
        <div className="att-edit-employee-name">
          <strong>Colaborador/a:</strong> {attendance.name}
        </div>
        {ATTENDANCE_TIME_FIELDS.filter(field => field.type in times).map(field => (
          <div className="att-form-group" key={field.type}>
            <label className="att-form-label" htmlFor={`attendance-${field.type}`}>
              {field.label}
            </label>
            <Input
              id={`attendance-${field.type}`}
              type="time"
              value={times[field.type]}
              onChange={value => setTimes(current => ({
                ...current,
                [field.type]: value
              }))}
              size="sm"
              required
              disabled={saving}
            />
          </div>
        ))}
        {error && <div className="att-modal-error error" role="alert">{error}</div>}
      </form>
    </Modal>
  );
}

function AttendanceDateRangeModal({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnOverlayClick={false}
      title="Seleccionar período"
      size="sm"
      footer={(
        <ButtonGroup>
          <IconTextButton variant="" size="sm" onClick={onClose}>Cancelar</IconTextButton>
          <IconTextButton
            variant="success"
            size="sm"
            disabled={!localStart || !localEnd || localStart > localEnd}
            onClick={() => onApply(localStart, localEnd)}
          >
            Aplicar
          </IconTextButton>
        </ButtonGroup>
      )}
    >
      <div className="att-date-range">
        <Input
          label="Desde"
          type="date"
          value={localStart}
          onChange={setLocalStart}
          required
        />
        <Input
          label="Hasta"
          type="date"
          value={localEnd}
          onChange={setLocalEnd}
          required
          min={localStart || undefined}
        />
      </div>
    </Modal>
  );
}

// ─── Página principal ────────────────────────────────────────────────────────
export default function AttendancePage() {
  const { branches = [] } = useSession();
  const { getPagePermissions } = useBusinessNavigation();
  const permissions = getPagePermissions('employees', 'employees.attendance');
  const [attendance, setAttendance] = useState([]);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyError, setHistoryError] = useState('');
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showDateRangeModal, setShowDateRangeModal] = useState(false);
  const [viewingAttendance, setViewingAttendance] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState(null);
  const [savingAttendanceEdit, setSavingAttendanceEdit] = useState(false);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateRange, setDateRange] = useState('day');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const alert = useAlert();
  const resolvedDateRange = useMemo(
    () => getDateRange(dateRange, customStartDate, customEndDate),
    [dateRange, customStartDate, customEndDate]
  );
  const branchOptions = useMemo(() => [
    { value: 'all', label: 'Todas las sucursales' },
    ...branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  ], [branches]);

  // ─── Cargar colaboradores/as ─────────────────────────────────────────────
  const fetchEmployees = useCallback(async () => {
    try {
      // ✅ SIN /api
      const res = await fetchWithAuth('/employees');
      const data = await res.json();
      const activeEmployees = (data || []).filter(e => e.status === 'active');
      setEmployees(activeEmployees);
    } catch {
      setEmployees([]);
    }
  }, []);

  // ─── Cargar asistencia del día ────────────────────────────────────────────
  const fetchAttendance = useCallback(async () => {
    try {
      setLoading(true);
      // ✅ SIN /api
      const res = await fetchWithAuth('/attendance/today');
      const data = await res.json();
      
      const formatted = data.map(e => ({
        id: e.employee_id,
        name: e.full_name,
        position: e.position,
        cedula: e.document_number || e.cedula,
        scheduledShifts: Array.isArray(e.scheduled_shifts) ? e.scheduled_shifts : [],
        novelty: e.notes || '',
        horaEntrada: formatTime(e.entrada),
        horaEntradaInput: formatTimeInput(e.entrada),
        horaSalidaAlmuerzo: formatTime(e.salida_almuerzo),
        horaSalidaAlmuerzoInput: formatTimeInput(e.salida_almuerzo),
        horaEntradaAlmuerzo: formatTime(e.entrada_almuerzo),
        horaEntradaAlmuerzoInput: formatTimeInput(e.entrada_almuerzo),
        horaSalida: formatTime(e.salida),
        horaSalidaInput: formatTimeInput(e.salida),
        status: getStatus(e)
      }));
      
      setAttendance(formatted);
    } catch (err) {
      console.error('Error cargando asistencia:', err);
      setAttendance([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    if (dateRange === 'custom' && (!resolvedDateRange.from || !resolvedDateRange.to)) {
      setHistoryRows([]);
      setHistoryError('');
      setHistoryLoading(false);
      return;
    }

    try {
      setHistoryLoading(true);
      setHistoryError('');
      const params = new URLSearchParams({ branch_id: branchFilter });
      if (resolvedDateRange.from) params.set('from', resolvedDateRange.from);
      if (resolvedDateRange.to) params.set('to', resolvedDateRange.to);
      const response = await fetchWithAuth(`/attendance/history?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo cargar el historial de asistencia.');
      if (!Array.isArray(data)) throw new Error('El historial de asistencia recibido no es válido.');

      setHistoryRows(data.map(row => {
        const status = getStatus({
          entrada: row.entrada,
          salida: row.salida,
        });
        const events = Array.isArray(row.events) ? row.events : [];
        const storedWorkedHours = row.worked_hours == null ? null : Number(row.worked_hours);
        const attendanceDate = String(row.attendance_date || '').slice(0, 10);
        return {
          ...row,
          id: row.employee_id,
          date: attendanceDate,
          name: row.full_name,
          novelty: row.notes || '',
          events,
          workedMinutes: Number.isFinite(storedWorkedHours)
            ? Math.round(storedWorkedHours * 60)
            : calculateWorkedMinutes(events, attendanceDate === toDateKey(new Date())),
          horaEntrada: formatTime(row.entrada),
          horaEntradaInput: formatTimeInput(row.entrada),
          horaSalidaAlmuerzo: formatTime(row.salida_almuerzo),
          horaSalidaAlmuerzoInput: formatTimeInput(row.salida_almuerzo),
          horaEntradaAlmuerzo: formatTime(row.entrada_almuerzo),
          horaEntradaAlmuerzoInput: formatTimeInput(row.entrada_almuerzo),
          horaSalida: formatTime(row.salida),
          horaSalidaInput: formatTimeInput(row.salida),
          status,
          statusKey: status === 'Completo' ? 'complete' : status === 'En progreso' ? 'progress' : 'none',
        };
      }));
    } catch (err) {
      console.error('Error cargando historial de asistencia:', err);
      setHistoryRows([]);
      setHistoryError(err.message || 'No se pudo cargar el historial de asistencia.');
    } finally {
      setHistoryLoading(false);
    }
  }, [branchFilter, dateRange, resolvedDateRange]);

  useEffect(() => {
    fetchAttendance();
    fetchEmployees();
  }, [fetchAttendance, fetchEmployees]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const filteredAttendance = useMemo(() => {
    const term = search.trim().toLowerCase();
    return historyRows.filter(row => {
      const matchesSearch = !term || [
        row.name,
        row.position,
        row.cedula,
        row.novelty,
      ].some(value => String(value || '').toLowerCase().includes(term));
      const matchesStatus = statusFilter === 'all' || row.statusKey === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [historyRows, search, statusFilter]);

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([fetchAttendance(), fetchEmployees(), fetchHistory()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSave = async (data) => {
    if (saving) return;
    try {
      setSaving(true);
      
      const payload = {
        employee_id: data.employee_id,
        type: data.type
      };
      
      // ✅ SIN /api
      const res = await fetchWithAuth('/attendance', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Error al registrar asistencia');
      }

      setShowModal(false);
      await Promise.all([fetchAttendance(), fetchHistory()]);
      setSaving(false);
      await alert.success(
        `${data.employee_name} Su asistencia fue registrada correctamente`,
        'Asistencia Registrada'
      );
    } catch (err) {
      console.error('Error guardando asistencia:', err);
      await alert.error(err.message || 'Error al registrar asistencia');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAttendanceEdit = async (employeeId, times) => {
    if (savingAttendanceEdit || !permissions.canEdit) return;
    setSavingAttendanceEdit(true);
    try {
      const response = await fetchWithAuth(`/attendance/${employeeId}/times`, {
        method: 'PATCH',
        body: JSON.stringify({ times }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'No se pudieron actualizar las horas');
      }

      setEditingAttendance(null);
      await Promise.all([fetchAttendance(), fetchHistory()]);
      await alert.success('Las horas de asistencia fueron actualizadas.');
    } finally {
      setSavingAttendanceEdit(false);
    }
  };

  const todayKey = toDateKey(new Date());
  const columns = [
    { accessor: 'date', label: 'FECHA', render: row => formatAttendanceDate(row.date) },
    {
      accessor: 'name',
      label: 'COLABORADOR/A',
      render: row => (
        <div className="att-history-employee">
          <strong>{row.name || '—'}</strong>
          <span>{row.position || 'Sin cargo'}{row.cedula ? ` · ${row.cedula}` : ''}</span>
        </div>
      ),
    },
    {
      accessor: 'workedMinutes',
      label: 'HORAS TRABAJADAS',
      render: row => formatWorkedMinutes(row.workedMinutes),
    },
    {
      accessor: 'statusKey',
      label: 'ESTADO',
      render: row => {
        const colors = {
          complete: ['#047857', 'rgba(16, 185, 129, 0.12)'],
          progress: ['#b45309', 'rgba(245, 158, 11, 0.12)'],
          none: ['#64748b', 'var(--bg-tertiary)'],
        };
        const [color, background] = colors[row.statusKey];
        return (
          <span className="att-history-status" style={{ color, background }}>
            {row.status}
          </span>
        );
      },
    },
  ];

  const renderHistoryRow = row => (
    <tr key={`${row.employee_id}-${row.date}`} className="table-row">
      {columns.map(column => (
        <td key={column.accessor} className="table-cell" data-label={column.label}>
          {column.render(row)}
        </td>
      ))}
      <td className="table-cell table-actions-cell">
        <ButtonGroup>
          <IconTextButton
            variant="blue"
            size="sm"
            inline
            icon={<FiEye size={12} />}
            onClick={() => setViewingAttendance(row)}
          >
            Ver detalle
          </IconTextButton>
          {permissions.canEdit && row.date === todayKey && row.statusKey !== 'none' && (
            <IconTextButton
              variant="blue"
              size="sm"
              inline
              icon={<FiEdit2 size={12} />}
              onClick={() => setEditingAttendance(row)}
            >
              Editar horas
            </IconTextButton>
          )}
        </ButtonGroup>
      </td>
    </tr>
  );

  const handlePeriodChange = value => {
    if (value === 'custom') {
      setShowDateRangeModal(true);
      return;
    }
    setDateRange(value);
  };

  const handleCustomRangeClose = () => {
    setShowDateRangeModal(false);
  };

  // ─── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = (
    <div className="compact-page-toolbar employees-attendance-toolbar">
      <div className="filter-toolbar-control compact-page-search-control">
        <span className="filter-toolbar-control-label">Buscar asistencia</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar colaborador o cédula..."
          size="sm"
          variant="bordered"
          className="compact-page-search"
          onClear={() => setSearch('')}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Sucursal</span>
        <CustomCombobox
          options={branchOptions}
          value={branchFilter}
          onChange={setBranchFilter}
          placeholder="Todas las sucursales"
          filterable={branches.length > 5}
          size="sm"
          className="compact-page-filter"
          ariaLabel="Sucursal"
        />
      </div>
      <div className="filter-toolbar-control reports-products-style-filter-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          options={HISTORY_STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Todos los estados"
          filterable={false}
          size="sm"
          className="compact-page-filter"
          ariaLabel="Estado"
        />
      </div>
      <div className="filter-toolbar-control compact-page-period">
        <span className="filter-toolbar-control-label">Período</span>
        <CustomCombobox
          options={DATE_OPTIONS}
          value={dateRange}
          onChange={handlePeriodChange}
          placeholder="Todas las fechas"
          filterable={false}
          size="sm"
          className="compact-page-filter"
          ariaLabel="Período"
        />
      </div>
      <div className="employees-attendance-toolbar-actions">
        <ButtonGroup>
          {permissions.canCreate && (
            <IconTextButton
            variant="success"
            size="sm"
            icon={<FiPlus size={13} />}
            onClick={() => setShowModal(true)}
            >
              Registrar asistencia
            </IconTextButton>
          )}
        </ButtonGroup>
      </div>
    </div>
  );

  const headerAction = (
    <button
      onClick={handleRefresh}
      className="dashboard-refresh-btn-header"
      disabled={refreshing}
      title="Actualizar historial"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <PageTemplate
      title="Control de asistencia"
      subtitle="Consulta y administra las marcaciones del personal"
      theme="business"
      loading={loading}
      loadingContent={
        <TableSkeleton
          rows={5}
          columns={5}
          title="Historial de asistencia"
          subtitle="Cargando registros..."
          toolbarWidth={180}
          columnWidths={['0.9fr', '1.7fr', '1fr', '0.9fr', '1.2fr']}
        />
      }
      className="compact-page-template"
      headerAction={headerAction}
    >
      <Table
        data={filteredAttendance}
        columns={columns}
        keyField="employee_id"
        renderRow={renderHistoryRow}
        actionsHeaderLabel="ACCIONES"
        title="Historial de asistencia"
        subtitle={`${filteredAttendance.length} ${filteredAttendance.length === 1 ? 'registro' : 'registros'}`}
        toolbar={toolbar}
        searchable={false}
        className="compact-page-table att-history-table"
        loading={historyLoading}
        error={historyError}
        onRetry={fetchHistory}
        pagination
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 15, 25, 50]}
        onItemsPerPageChange={setItemsPerPage}
        emptyMessage={search || statusFilter !== 'all'
          ? 'No hay registros para los filtros seleccionados.'
          : 'No hay marcaciones registradas para este período.'}
        striped
        hoverable
        bordered={false}
        compact
      />

      {/* Modal de registro */}
      {showModal && (
        <AttendanceModal
          employees={employees}
          attendanceData={attendance}
          onClose={() => setShowModal(false)}
          onSave={handleSave}
          saving={saving}
          canCreate={permissions.canCreate}
        />
      )}
      {viewingAttendance && (
        <AttendanceDetailsModal
          attendance={viewingAttendance}
          onClose={() => setViewingAttendance(null)}
        />
      )}
      {editingAttendance && (
        <EditAttendanceModal
          attendance={editingAttendance}
          onClose={() => {
            if (!savingAttendanceEdit) setEditingAttendance(null);
          }}
          onSave={handleSaveAttendanceEdit}
          saving={savingAttendanceEdit}
        />
      )}
      {showDateRangeModal && (
        <AttendanceDateRangeModal
          startDate={customStartDate}
          endDate={customEndDate}
          onClose={handleCustomRangeClose}
          onApply={(start, end) => {
            setCustomStartDate(start);
            setCustomEndDate(end);
            setDateRange('custom');
            setShowDateRangeModal(false);
          }}
        />
      )}
    </PageTemplate>
  );
}