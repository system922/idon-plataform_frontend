import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiDatabase,
  FiHardDrive,
  FiInfo,
  FiRefreshCw,
  FiRotateCcw,
  FiSettings,
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import Modal from '../../components/General/Modal';
import Table from '../../components/General/Table';
import { adminApi } from '../../config/api';

const DEFAULT_SETTINGS = {
  auto_backup: false,
  frequency: 'daily',
  time: '02:00',
  retention_days: 30,
};

const STATUS_CONFIG = {
  completed: { label: 'Completado', className: 'completed', icon: FiCheckCircle },
  failed: { label: 'Fallido', className: 'failed', icon: FiAlertCircle },
  running: { label: 'En ejecución', className: 'running', icon: FiClock },
  pending: { label: 'Pendiente', className: 'pending', icon: FiClock },
};

const ACTION_LABELS = {
  create_snapshot: 'Crear snapshot',
  list: 'Consultar respaldos',
  restore: 'Restaurar a nueva rama',
  get_schedule: 'Consultar horario',
  set_schedule: 'Actualizar horario',
};

const formatDate = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('es-EC');
};

const formatFileSize = bytes => {
  if (bytes === null || bytes === undefined || !Number.isFinite(Number(bytes))) return '—';
  const size = Number(bytes);
  if (size < 1024) return `${size} B`;
  if (size < 1048576) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1073741824) return `${(size / 1048576).toFixed(1)} MB`;
  return `${(size / 1073741824).toFixed(1)} GB`;
};

const getErrorMessage = (error, fallback) =>
  error.response?.data?.message || error.message || fallback;

export default function BackupsManager() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [error, setError] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [runs, setRuns] = useState([]);
  const [neonEnabled, setNeonEnabled] = useState(false);
  const [canSaveSettings, setCanSaveSettings] = useState(false);
  const [scheduleSupported, setScheduleSupported] = useState(null);
  const [settingsNotice, setSettingsNotice] = useState(null);
  const [operationMessage, setOperationMessage] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoreTimestamp, setRestoreTimestamp] = useState('');
  const [restoreError, setRestoreError] = useState(null);

  const fetchBackups = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      setError(null);
      const [backupsResponse, configResponse] = await Promise.all([
        adminApi.get('/admin/backups'),
        adminApi.get('/admin/backup-config'),
      ]);
      if (!Array.isArray(backupsResponse.data) || !Array.isArray(backupsResponse.runs)) {
        throw new Error('La respuesta del historial de respaldos no es válida.');
      }
      if (!configResponse.settings || typeof configResponse.settings !== 'object') {
        throw new Error('La respuesta de configuración de respaldos no es válida.');
      }

      setSnapshots(backupsResponse.data);
      setRuns(backupsResponse.runs);
      setNeonEnabled(backupsResponse.enabled === true);
      setCanSaveSettings(configResponse.targetConfigured === true);
      setScheduleSupported(configResponse.scheduleSupported);
      setSettings({ ...DEFAULT_SETTINGS, ...configResponse.settings });
      setSettingsNotice(configResponse.notice || backupsResponse.message || null);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Error al cargar respaldos de Neon.'));
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBackups();
  }, [fetchBackups]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchBackups(false);
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateBackup = async () => {
    setCreating(true);
    setError(null);
    setOperationMessage(null);
    try {
      const response = await adminApi.post('/admin/backups', {});
      setOperationMessage(`Snapshot creado: ${response.data?.name || response.data?.id || 'completado'}.`);
      await fetchBackups(false);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Error al crear el snapshot.'));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setError(null);
    setOperationMessage(null);
    try {
      const response = await adminApi.put('/admin/backup-config', { settings });
      setSettings({ ...DEFAULT_SETTINGS, ...response.settings });
      setScheduleSupported(response.scheduleSupported);
      await fetchBackups(false);
      setSettingsNotice(response.notice || null);
      setOperationMessage(
        response.scheduleSupported
          ? 'Configuración de respaldos guardada.'
          : 'Preferencia de respaldos guardada localmente.'
      );
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Error al guardar la configuración.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const openSnapshotRestore = snapshot => {
    setRestoreError(null);
    setRestoreTimestamp('');
    setRestoreTarget({ type: 'snapshot', snapshot });
  };

  const openTimestampRestore = () => {
    setRestoreError(null);
    setRestoreTimestamp('');
    setRestoreTarget({ type: 'timestamp' });
  };

  const closeRestoreModal = () => {
    if (restoring) return;
    setRestoreTarget(null);
    setRestoreError(null);
  };

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    setRestoreError(null);
    try {
      const isTimestampRestore = restoreTarget.type === 'timestamp';
      const endpoint = isTimestampRestore
        ? '/admin/backups/restore-timestamp'
        : `/admin/backups/${encodeURIComponent(restoreTarget.snapshot.id)}/restore`;
      const body = isTimestampRestore
        ? { confirmed: true, timestamp: new Date(restoreTimestamp).toISOString() }
        : { confirmed: true };
      const response = await adminApi.post(endpoint, body);
      const branch = response.data?.branch;
      setRestoreTarget(null);
      setOperationMessage(
        `Se creó la nueva rama ${branch?.name || branch?.id || ''}. La rama original no fue reemplazada.`
      );
      await fetchBackups(false);
    } catch (requestError) {
      setRestoreError(getErrorMessage(requestError, 'No se pudo crear la rama restaurada.'));
    } finally {
      setRestoring(false);
    }
  };

  const handleAutoBackupToggle = () => {
    setSettings(current => ({ ...current, auto_backup: !current.auto_backup }));
  };

  const snapshotColumns = useMemo(() => [
    {
      accessor: 'name',
      label: 'Snapshot',
      render: snapshot => (
        <div className="backup-snapshot-name">
          <FiDatabase size={15} />
          <div>
            <strong>{snapshot.name || 'Snapshot sin nombre'}</strong>
            <small>{snapshot.id}</small>
          </div>
        </div>
      ),
    },
    {
      accessor: 'manual',
      label: 'Tipo',
      render: snapshot => (
        <span className={`backup-snapshot-type ${snapshot.manual ? 'manual' : 'automatic'}`}>
          {snapshot.manual ? 'Manual' : 'Automático'}
        </span>
      ),
    },
    {
      accessor: 'size_bytes',
      label: 'Tamaño',
      render: snapshot => (
        <span className="backup-size">
          <FiHardDrive size={12} /> {formatFileSize(snapshot.size_bytes)}
        </span>
      ),
    },
    {
      accessor: 'created_at',
      label: 'Fecha',
      render: snapshot => <span className="backup-date">{formatDate(snapshot.created_at)}</span>,
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: snapshot => (
        <button
          type="button"
          className="backup-action-icon restore"
          onClick={() => openSnapshotRestore(snapshot)}
          disabled={!neonEnabled || restoring}
          title="Crear nueva rama desde snapshot"
          aria-label={`Restaurar ${snapshot.name || snapshot.id} en una nueva rama`}
        >
          <FiRotateCcw size={15} />
        </button>
      ),
    },
  ], [neonEnabled, restoring]);

  const runColumns = useMemo(() => [
    {
      accessor: 'started_at',
      label: 'Fecha',
      render: run => <span className="backup-date">{formatDate(run.started_at)}</span>,
    },
    {
      accessor: 'action',
      label: 'Operación',
      render: run => ACTION_LABELS[run.action] || run.action,
    },
    {
      accessor: 'name',
      label: 'Snapshot / Rama',
      render: run => (
        <span className="backup-run-name" title={run.snapshot_id || run.name || ''}>
          {run.name || run.snapshot_id || '—'}
        </span>
      ),
    },
    {
      accessor: 'status',
      label: 'Estado',
      render: run => {
        const status = STATUS_CONFIG[run.status] || STATUS_CONFIG.pending;
        const Icon = status.icon;
        return (
          <span className={`backup-run-status ${status.className}`}>
            <Icon size={12} /> {status.label}
          </span>
        );
      },
    },
    {
      accessor: 'duration_ms',
      label: 'Duración',
      render: run => run.duration_ms == null ? '—' : `${(Number(run.duration_ms) / 1000).toFixed(1)} s`,
    },
    {
      accessor: 'error',
      label: 'Detalle',
      render: run => (
        <span className="backup-run-name" title={run.error || run.metadata?.newBranchId || ''}>
          {run.error || run.metadata?.newBranchId || '—'}
        </span>
      ),
    },
  ], []);

  if (loading) {
    return (
      <PageTemplate
        title="Respaldos"
        subtitle="Snapshots, recuperación y configuración de Neon"
        theme="admin"
        loading
      />
    );
  }

  const restoreReady = restoreTarget?.type === 'snapshot' || Boolean(restoreTimestamp);
  const restoreTitle = restoreTarget?.type === 'timestamp'
    ? 'Restaurar desde una fecha'
    : 'Restaurar snapshot';

  return (
    <PageTemplate
      title="Respaldos"
      subtitle="Snapshots, recuperación y configuración de Neon"
      theme="admin"
      error={error}
      onRetry={() => fetchBackups()}
      headerAction={
        <div className="backups-page-actions">
          <button
            type="button"
            className="backup-action-btn secondary"
            onClick={openTimestampRestore}
            disabled={!neonEnabled || restoring}
            title={!neonEnabled ? 'Configura la conexión de Neon para restaurar' : 'Crear una rama desde un punto PITR'}
          >
            <FiCalendar size={15} /> Restaurar por fecha
          </button>
          <button
            type="button"
            className="backup-action-btn primary"
            onClick={handleCreateBackup}
            disabled={!neonEnabled || creating}
            title={!neonEnabled ? 'Configura la conexión de Neon para crear snapshots' : 'Crear snapshot manual en Neon'}
          >
            <FiDatabase size={15} className={creating ? 'spinning' : ''} />
            {creating ? 'Creando...' : 'Crear backup'}
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            className="dashboard-refresh-btn-header"
            disabled={refreshing}
            title="Actualizar respaldos"
            aria-label="Actualizar respaldos"
          >
            <FiRefreshCw size={16} className={refreshing ? 'spinning' : ''} />
          </button>
        </div>
      }
    >
      <div className="backups-container">
        {operationMessage && (
          <div className="backups-operation-message" role="status">{operationMessage}</div>
        )}

        <div className="backups-pitr-note">
          <FiInfo size={17} />
          <p>
            <strong>Recuperación PITR de Neon activa.</strong>
            {' '}El historial disponible depende del plan y la retención del proyecto. Los snapshots manuales
            {' '}se guardan en Neon y no se eliminan desde esta pantalla.
          </p>
        </div>

        {settingsNotice && (
          <div className="backups-plan-notice" role="status">{settingsNotice}</div>
        )}

        {snapshots.length === 0 ? (
          <div className="backups-empty-state">
            <FiDatabase size={30} />
            <strong>No hay respaldos disponibles</strong>
            <p>
              Neon mantiene un historial PITR automático según el plan. Puedes crear un snapshot manual
              cuando la conexión esté configurada.
            </p>
          </div>
        ) : (
          <Table
            data={snapshots}
            columns={snapshotColumns}
            keyField="id"
            className="compact-page-table backups-data-table"
            title="Snapshots de Neon"
            subtitle={`${snapshots.length} ${snapshots.length === 1 ? 'snapshot' : 'snapshots'}`}
            searchable={false}
            pagination
            itemsPerPage={10}
            itemsPerPageOptions={[10, 25, 50]}
            emptyMessage="No hay snapshots disponibles"
            striped
            hoverable
            bordered={false}
            compact
          />
        )}

        <Table
          data={runs}
          columns={runColumns}
          keyField="id"
          className="compact-page-table backups-runs-table"
          title="Actividad de respaldos"
          subtitle={`${runs.length} ${runs.length === 1 ? 'operación' : 'operaciones'} recientes`}
          searchable={false}
          pagination
          itemsPerPage={10}
          itemsPerPageOptions={[10, 25, 50]}
          emptyMessage="Aún no hay operaciones registradas"
          striped
          hoverable
          bordered={false}
          compact
        />

        <section className="backup-settings">
          <h3><FiSettings size={16} /> Configuración de respaldos automáticos</h3>
          <div className="backup-settings-grid">
            <div className="backup-setting-item">
              <label htmlFor="backup-frequency">Frecuencia</label>
              <select
                id="backup-frequency"
                value={settings.frequency}
                onChange={event => setSettings(current => ({ ...current, frequency: event.target.value }))}
              >
                <option value="daily">Diario</option>
                <option value="weekly">Semanal (lunes)</option>
                <option value="monthly">Mensual (día 1)</option>
              </select>
            </div>
            <div className="backup-setting-item">
              <label htmlFor="backup-time">Horario (UTC)</label>
              <input
                id="backup-time"
                type="time"
                step="3600"
                value={settings.time}
                onChange={event => setSettings(current => ({ ...current, time: event.target.value }))}
              />
            </div>
            <div className="backup-setting-item">
              <label htmlFor="backup-retention">Días de retención</label>
              <input
                id="backup-retention"
                type="number"
                min="1"
                max={settings.auto_backup ? 35 : 365}
                value={settings.retention_days}
                onChange={event => setSettings(current => ({
                  ...current,
                  retention_days: Math.max(1, Number(event.target.value) || 1),
                }))}
              />
            </div>
          </div>
          <div className="backup-toggle">
            <span className="toggle-label">Backups automáticos</span>
            <button
              type="button"
              className={`toggle-switch ${settings.auto_backup ? 'active' : ''}`}
              onClick={handleAutoBackupToggle}
              aria-pressed={settings.auto_backup}
              aria-label={settings.auto_backup ? 'Desactivar backups automáticos' : 'Activar backups automáticos'}
            >
              <span className="toggle-slider" />
            </button>
            <button
              type="button"
              className="backup-action-btn primary"
              onClick={handleSaveSettings}
              disabled={!canSaveSettings || savingSettings}
              title={!canSaveSettings ? 'Configura NEON_PROJECT_ID y NEON_BRANCH_ID' : ''}
            >
              <FiSettings size={14} className={savingSettings ? 'spinning' : ''} />
              {savingSettings ? 'Guardando...' : 'Guardar configuración'}
            </button>
          </div>
          {scheduleSupported === true && (
            <p className="backup-settings-help">Neon ejecuta los horarios en UTC. Semanal usa lunes y mensual usa el día 1.</p>
          )}
        </section>
      </div>

      <Modal
        isOpen={Boolean(restoreTarget)}
        onClose={closeRestoreModal}
        title={restoreTitle}
        size="sm"
        className="backups-restore-modal"
        closeOnOverlayClick={!restoring}
        closeOnEscape={!restoring}
        footer={
          <div className="backups-restore-actions">
            <button type="button" className="backup-action-btn secondary" onClick={closeRestoreModal} disabled={restoring}>
              Cancelar
            </button>
            <button
              type="button"
              className="backup-action-btn primary"
              onClick={handleRestore}
              disabled={!restoreReady || restoring}
            >
              <FiRotateCcw size={14} className={restoring ? 'spinning' : ''} />
              {restoring ? 'Creando rama...' : 'Crear nueva rama'}
            </button>
          </div>
        }
      >
        <div className="backups-restore-content">
          <p>
            Se creará una <strong>rama nueva</strong> con los datos del punto seleccionado.
            La rama actual no se reemplazará y no se ejecutará ningún swap.
          </p>
          {restoreTarget?.type === 'snapshot' ? (
            <div className="backups-restore-source">
              <span>Snapshot</span>
              <strong>{restoreTarget.snapshot.name || restoreTarget.snapshot.id}</strong>
              <small>{formatDate(restoreTarget.snapshot.created_at)}</small>
            </div>
          ) : (
            <div className="backup-setting-item">
              <label htmlFor="restore-timestamp">Fecha y hora local</label>
              <input
                id="restore-timestamp"
                type="datetime-local"
                value={restoreTimestamp}
                max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)}
                onChange={event => setRestoreTimestamp(event.target.value)}
              />
              <small>Se enviará a Neon en UTC; la fecha debe estar dentro de la ventana PITR del proyecto.</small>
            </div>
          )}
          {restoreError && <div className="backups-restore-error" role="alert">{restoreError}</div>}
        </div>
      </Modal>
    </PageTemplate>
  );
}
