import React, { useEffect, useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiCheck,
  FiDatabase,
  FiInfo,
  FiRefreshCw,
} from 'react-icons/fi';
import Modal from '../../components/General/Modal';
import { ButtonGroup, IconTextButton } from '../../components/General/Button';
import { adminApi } from '../../config/api';

const steps = [
  { id: 'analyzing', label: 'Analizando' },
  { id: 'manifest', label: 'Creando manifiesto' },
  { id: 'structure', label: 'Creando estructura y tablas de módulos' },
  { id: 'tenant_migrations', label: 'Aplicando migraciones tenant' },
  { id: 'seed', label: 'Creando datos base' },
  { id: 'validation', label: 'Validando' },
  { id: 'completed', label: 'Completado' },
];

const responseData = response => {
  const payload = response?.data ?? response;
  return payload?.data ?? payload;
};

const errorMessage = error =>
  error?.response?.data?.message ||
  error?.message ||
  'No se pudo completar la migración';

const listStyle = {
  margin: '6px 0 0',
  paddingLeft: '20px',
};

function PlanSection({ title, items, renderItem = item => item }) {
  const count = items?.length || 0;
  return (
    <details className="migration-plan-detail">
      <summary>
        <span>{title}</span>
        <span className="migration-detail-count">{count}</span>
      </summary>
      {count ? (
        <ul className="migration-plan-list" style={listStyle}>
          {items.map((item, index) => (
            <li key={`${title}-${index}`}>{renderItem(item)}</li>
          ))}
        </ul>
      ) : <p className="migration-plan-empty">No hay cambios pendientes.</p>}
    </details>
  );
}

function PlanMetric({ label, value }) {
  return (
    <div className="migration-plan-metric">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

export default function BusinessMigrationModal({ business, onClose, onFinished }) {
  const [plan, setPlan] = useState(null);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [pollError, setPollError] = useState('');

  useEffect(() => {
    let active = true;
    const loadPlan = async () => {
      setLoadingPlan(true);
      setError('');
      try {
        const response = await adminApi.post(
          `/admin/businesses/${business.id}/migrate?dryRun=true`,
          { dryRun: true }
        );
        if (active) setPlan(responseData(response));
      } catch (requestError) {
        if (active) setError(errorMessage(requestError));
      } finally {
        if (active) setLoadingPlan(false);
      }
    };
    loadPlan();
    return () => { active = false; };
  }, [business.id]);

  useEffect(() => {
    if (!running) return undefined;
    let active = true;
    const pollStatus = async () => {
      try {
        const response = await adminApi.get(
          `/admin/businesses/${business.id}/migration-status`
        );
        const status = responseData(response);
        const latestProgress = status?.latestRun?.summary?.progress;
        if (active && latestProgress) {
          setProgress(latestProgress);
          setPollError('');
        }
      } catch (requestError) {
        if (active) setPollError(errorMessage(requestError));
      }
    };
    pollStatus();
    const timer = setInterval(pollStatus, 1200);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [business.id, running]);

  const currentStepIndex = useMemo(() => {
    const index = steps.findIndex(step => step.id === progress?.phase);
    return index < 0 ? 0 : index;
  }, [progress?.phase]);

  const handleRun = async () => {
    if (!plan || !hasChanges || running) return;
    setRunning(true);
    setError('');
    setProgress({
      phase: 'analyzing',
      message: 'Iniciando reconciliación del esquema tenant',
      events: [],
    });
    try {
      const response = await adminApi.post(
        `/admin/businesses/${business.id}/migrate`,
        { dryRun: false, force: false, modules: plan.modules }
      );
      setResult(responseData(response));
      setProgress({
        phase: 'completed',
        message: 'Migración completada',
        events: [
          ...(progress?.events || []),
          { phase: 'completed', message: 'Migración completada', at: new Date().toISOString() },
        ],
      });
      if (onFinished) await onFinished();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setRunning(false);
    }
  };

  const handleClose = () => {
    if (!running) onClose();
  };

  const events = progress?.events || result?.summary?.progress?.events || [];
  const progressPercent = result
    ? 100
    : Math.round(((currentStepIndex + 1) / steps.length) * 100);
  const activeModules = Array.isArray(plan?.modules) ? plan.modules : [];
  const activeFeatures = Array.isArray(plan?.features) ? plan.features : [];
  const missingTables = Array.isArray(plan?.missingTables) ? plan.missingTables : [];
  const missingColumns = Array.isArray(plan?.missingColumns) ? plan.missingColumns : [];
  const missingConstraints = Array.isArray(plan?.missingConstraints) ? plan.missingConstraints : [];
  const missingIndexes = Array.isArray(plan?.missingIndexes) ? plan.missingIndexes : [];
  const missingSeedRows = Array.isArray(plan?.missingSeedRows) ? plan.missingSeedRows : [];
  const changeCount = missingTables.length + missingColumns.length
    + missingConstraints.length + missingIndexes.length + missingSeedRows.length;
  const hasChanges = changeCount > 0;

  return (
    <Modal
      closeOnOverlayClick={false}
      closeOnEscape={!running}
      isOpen
      onClose={handleClose}
      title={running ? 'Migración en progreso' : 'Migrar esquema tenant'}
      size="lg"
      className="clients-migration-modal"
      footer={(
        <>
          {error && (
            <div className="modal-error-text" role="alert">
              <FiAlertCircle size={16} /> {error}
            </div>
          )}
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="md"
              onClick={handleClose}
              disabled={running}
            >
              Cerrar
            </IconTextButton>
            {!result && (
              <IconTextButton
                variant="warning"
                size="md"
                icon={running ? <FiRefreshCw size={14} /> : <FiDatabase size={14} />}
                onClick={handleRun}
                disabled={loadingPlan || !plan || !hasChanges || running || Boolean(error)}
                title={plan && !loadingPlan && !error && !hasChanges
                  ? 'No hay cambios pendientes para aplicar'
                  : undefined}
                loading={running}
              >
                {running ? 'Migrando...' : 'Ejecutar migración'}
              </IconTextButton>
            )}
          </ButtonGroup>
        </>
      )}
    >
      <div className="clients-migration-body">
        <section className="migration-business-card" aria-label="Empresa y esquema">
          <div>
            <span className="migration-field-label">Empresa</span>
            <strong>{business.business_name}</strong>
          </div>
          <div className="migration-schema">
            <span className="migration-field-label">Esquema tenant</span>
            <code>{business.schema_name}</code>
          </div>
        </section>

        {loadingPlan && (
          <div className="migration-loading" role="status" aria-live="polite">
            <FiRefreshCw className="spinning" /> Analizando el estado actual y preparando el plan...
          </div>
        )}

        {plan && (
          <>
            <section className="migration-active-section" aria-label="Configuración activa">
              <div className="migration-section-heading">
                <h3>Módulos activos</h3>
                <span className="migration-section-count">{activeModules.length}</span>
              </div>
              {activeModules.length ? (
                <div className="migration-chip-list">
                  {activeModules.map((module, index) => {
                    const label = typeof module === 'string'
                      ? module
                      : module?.name || module?.code || 'Módulo';
                    return <span className="migration-chip" key={`${label}-${index}`}>{label}</span>;
                  })}
                </div>
              ) : <p className="migration-plan-empty">Sin módulos activos.</p>}

              {activeFeatures.length ? (
                <details className="migration-feature-detail">
                  <summary>
                    <span>Funcionalidades activas</span>
                    <span className="migration-detail-count">{activeFeatures.length}</span>
                  </summary>
                  <div className="migration-chip-list migration-feature-list">
                    {activeFeatures.map((feature, index) => {
                      const label = typeof feature === 'string'
                        ? feature
                        : feature?.name || feature?.code || 'Funcionalidad';
                      return <span className="migration-chip" key={`${feature?.id || label}-${index}`}>{label}</span>;
                    })}
                  </div>
                </details>
              ) : <p className="migration-plan-empty">Sin funcionalidades activas.</p>}
            </section>

            <section className="migration-plan-section" aria-label="Cambios detectados">
              <div className="migration-section-heading">
                <div>
                  <h3>Cambios detectados</h3>
                  <span className="migration-section-caption">
                    {changeCount ? `${changeCount} elementos por aplicar` : 'El esquema ya está al día'}
                  </span>
                </div>
              </div>
              <div className="migration-plan-metrics">
                <PlanMetric label="Tablas" value={missingTables.length} />
                <PlanMetric label="Columnas" value={missingColumns.length} />
                <PlanMetric label="Constraints" value={missingConstraints.length} />
                <PlanMetric label="Índices" value={missingIndexes.length} />
                <PlanMetric label="Datos base" value={missingSeedRows.length} />
              </div>
              <div className="migration-plan-details">
                <PlanSection title="Tablas por crear" items={missingTables} />
                <PlanSection title="Columnas por agregar" items={missingColumns} />
                <PlanSection title="Constraints por agregar" items={missingConstraints} />
                <PlanSection title="Índices por crear" items={missingIndexes} />
                <PlanSection
                  title="Datos base faltantes"
                  items={missingSeedRows}
                  renderItem={item => `${item.key}: ${item.missingBefore} faltante(s), ${item.added} por insertar`}
                />
              </div>
              <div className="migration-manifest-summary">
                <FiDatabase size={14} aria-hidden="true" />
                <span>Manifiesto: {plan.manifestPresent ? 'se actualizará' : 'se creará'}</span>
                <span className="migration-manifest-separator" aria-hidden="true">·</span>
                <span>Tablas previstas: {plan.manifest?.tableCount ?? plan.tableCountAfter ?? '—'}</span>
              </div>
            </section>

            {plan.warnings?.length > 0 && (
              <section className="migration-warnings" aria-label="Advertencias">
                {plan.warnings.map((warning, index) => (
                  <div key={`${warning}-${index}`}>
                    <FiInfo size={15} aria-hidden="true" />
                    <span>{warning}</span>
                  </div>
                ))}
              </section>
            )}

            {!result && !running && (
              <div className="migration-safety-note" role="note">
                Antes de continuar, confirma que existe un respaldo reciente. La migración es aditiva;
                no elimina tablas ni datos.
              </div>
            )}
          </>
        )}

        {(running || result) && (
          <section className="migration-progress-section" aria-label="Progreso de la migración">
            <div className="migration-progress-heading" role="status" aria-live="polite">
              {progress?.message || result?.status || 'Procesando'}
            </div>
            <div className="migration-progress-track"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={progressPercent}
            >
              <div className="migration-progress-value" style={{ width: `${progressPercent}%` }} />
            </div>
            <ol className="migration-steps">
              {steps.map((step, index) => (
                <li
                  key={step.id}
                  aria-current={index === currentStepIndex ? 'step' : undefined}
                  className={index < currentStepIndex || result
                    ? 'completed'
                    : index === currentStepIndex ? 'current' : ''}
                >
                  {index < currentStepIndex || result ? <FiCheck aria-hidden="true" /> : null}
                  {index >= currentStepIndex && !result && (
                    <span className="migration-step-number">{index + 1}</span>
                  )}
                  {' '}{step.label}
                </li>
              ))}
            </ol>
            {pollError && (
              <p className="migration-poll-error" role="status">
                No se pudo actualizar el progreso: {pollError}
              </p>
            )}
            {events.length > 0 && (
              <details className="migration-event-details">
                <summary>Registro de ejecución ({events.length})</summary>
                <ul style={listStyle}>
                  {events.map((event, index) => (
                    <li key={`${event.phase}-${event.at || index}`}>
                      {event.at ? `${new Date(event.at).toLocaleTimeString('es-EC')} · ` : ''}
                      {event.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}

        {result?.summary && (
          <div className="migration-result" role="status" aria-live="polite">
            <strong><FiCheck size={16} aria-hidden="true" /> Migración completada</strong>
            <span>
              {result.summary.tableCount} tablas · {result.summary.completedPhases} fases completadas
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}
