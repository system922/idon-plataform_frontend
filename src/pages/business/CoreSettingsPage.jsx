// settings/SettingsPage.jsx
import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import { fetchWithAuth, getOwnerBusinessHeaders } from '../../config/api';
import {
  FiRefreshCw, FiEdit2, FiSave, FiX,
  FiMapPin, FiFileText, FiPrinter, FiDollarSign
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import { useAlert } from '../../components/ConfirmContext';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import { invalidatePrinterConfigCache } from '../../services/usePrinterService';


// ─── Constantes ───────────────────────────────────────────────────────────────

const EINV_SYNC = {
  company_name: 'razon_social',
  trade_name:   'nombre_comercial',
  ruc:          'ruc',
  address:      'direccion_matriz',
};

const SETTINGS_GROUPS = [
  {
    group: 'Identidad de la empresa',
    icon: <FiFileText size={14} />,
    className: 'identity',
    fields: [
      { key: 'company_name', label: 'Razón social' },
      { key: 'trade_name',   label: 'Nombre comercial' },
      { key: 'ruc',          label: 'RUC / NIT' },
    ],
  },
  {
    group: 'Contacto y ubicación',
    icon: <FiMapPin size={14} />,
    className: 'contact',
    fields: [
      { key: 'address', label: 'Dirección' },
      { key: 'city',    label: 'Ciudad' },
      { key: 'country', label: 'País' },
      { key: 'phone',   label: 'Teléfono' },
      { key: 'email',   label: 'Email' },
    ],
  },
  {
    group: 'Moneda',
    icon: <FiDollarSign size={14} />,
    className: 'currency',
    fields: [
      { key: 'currency_symbol', label: 'Símbolo de moneda' },
    ],
  },
];

const PRINTERS = [
  { key: 'printer_main',   label: 'Impresora principal (Caja)' },
  { key: 'printer_ticket', label: 'Impresora tickets' },
];

const parsePrinter = value => {
  try { return value ? JSON.parse(value) : {}; } catch { return {}; }
};

// ─── SKELETON COMPONENT ──────────────────────────────────────────────────────

const SettingsSkeleton = () => (
  <div className="cfg-settings cfg-skeleton" aria-hidden="true">
    <div className="cfg-settings-grid">
      {SETTINGS_GROUPS.map(({ group, icon, className, fields }) => (
        <section className={`cfg-panel ${className}`} key={group}>
          <header className="cfg-panel-header">
            <div className="cfg-panel-heading">
              <span className="cfg-panel-icon">{icon}</span>
              <span className="cfg-skeleton-title" />
            </div>
            <span className="cfg-skeleton-button" />
          </header>
          <dl className="cfg-details">
            {fields.map(({ key }) => (
              <div className="cfg-row" key={key}>
                <dt><span className="cfg-skeleton-label" /></dt>
                <dd><span className="cfg-skeleton-value" /></dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>

    <section className="cfg-panel cfg-printing-panel">
      <header className="cfg-panel-header">
        <div className="cfg-panel-heading">
          <span className="cfg-panel-icon"><FiPrinter size={14} /></span>
          <h2 className="cfg-panel-title">Impresión</h2>
        </div>
      </header>
      <div className="cfg-printer-grid">
        {PRINTERS.map(({ key }) => (
          <div className="cfg-printer-column" key={key}>
            <div className="cfg-printer-header">
              <span className="cfg-skeleton-subtitle" />
              <span className="cfg-skeleton-button" />
            </div>
            <div className="cfg-printer-fields">
              {[1, 2, 3].map(field => (
                <div className="cfg-printer-row" key={field}>
                  <span className="cfg-skeleton-label" />
                  <span className="cfg-skeleton-value" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  </div>
);

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────

export default function SettingsPage() {
  const { selectedBusiness } = useSession();
  const alert = useAlert();
  const { hasAccess } = useBusinessNavigation();
  const canConfigurePrinter = hasAccess('core', 'core.settings', 'update');
  const [searchParams] = useSearchParams();
  const businessId = searchParams.get('businessId') || selectedBusiness?.id;
  const ownerHeaders = useMemo(
    () => getOwnerBusinessHeaders(businessId),
    [businessId]
  );
  const [settings,    setSettings   ] = useState({});
  const [loading,     setLoading    ] = useState(true);
  const [saving,      setSaving     ] = useState({});
  const [error,       setError      ] = useState(null);
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupValues, setGroupValues] = useState({});
  const [printerEdit, setPrinterEdit] = useState(null);
  const [einvCfg, setEinvCfg] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // ── Carga ────────────────────────────────────────────────────────────────

  const load = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const [settingsRes, einvRes] = await Promise.all([
        fetchWithAuth('/settings', { headers: ownerHeaders }),
        fetchWithAuth('/einvoicing/config', { headers: ownerHeaders }).catch(() => null),
      ]);
      
      const data = await settingsRes.json();
      const s = data?.data ?? data ?? {};
      setSettings(s);
      
      if (einvRes?.ok) {
        const einvData = await einvRes.json();
        setEinvCfg(einvData);
      }
    } catch (e) {
      setError(e.message || 'No se pudo cargar la configuración');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [businessId]);

  // ── Edición de grupos ────────────────────────────────────────────────────

  const startGroupEdit = (groupName, fields) => {
    const values = {};
    fields.forEach(({ key }) => {
      values[key] = settings[key] ?? '';
    });
    setGroupValues(values);
    setEditingGroup(groupName);
  };

  const cancelGroupEdit = () => {
    setEditingGroup(null);
    setGroupValues({});
  };

  const handleGroupFieldChange = (key, value) => {
    setGroupValues(prev => ({ ...prev, [key]: value }));
  };

  const saveGroupEdit = async (groupName, fields) => {
    setSaving(s => ({ ...s, [groupName]: true }));
    const changedFieldLabels = fields
      .filter(({ key }) => String(settings[key] ?? '') !== String(groupValues[key] ?? ''))
      .map(({ label }) => label);
    
    try {
      const savePromises = fields.map(({ key }) => 
        fetchWithAuth(`/settings/${key}`, {
          method: 'PUT',
          body: JSON.stringify({ value: groupValues[key] }),
          headers: ownerHeaders,
        })
      );
      
      const saveResponses = await Promise.all(savePromises);
      const failedSave = saveResponses.find(response => !response.ok);
      if (failedSave) {
        const data = await failedSave.json();
        throw new Error(data.error || 'Error al guardar la configuración de la empresa');
      }

      const syncPromises = fields
        .filter(({ key }) => EINV_SYNC[key])
        .map(async ({ key }) => {
          const response = await fetchWithAuth('/einvoicing/config', {
            method: 'PUT',
            body: JSON.stringify({ [EINV_SYNC[key]]: groupValues[key] }),
            headers: ownerHeaders,
          });
          if (!response.ok) {
            const data = await response.json();
            throw new Error(data.error || `No se pudo sincronizar ${key} con facturación electrónica`);
          }
        });
      await Promise.all(syncPromises);
      
      const newSettings = { ...settings };
      fields.forEach(({ key }) => {
        newSettings[key] = groupValues[key];
      });
      setSettings(newSettings);
      setEditingGroup(null);
      setGroupValues({});
      const successMessage = changedFieldLabels.length
        ? `Cambios guardados en ${groupName.toLowerCase()}: ${changedFieldLabels.join(', ')}.`
        : `La configuración de ${groupName.toLowerCase()} se guardó correctamente.`;
      await alert.success(successMessage, `Configuración: ${groupName}`);
    } catch (e) {
      const changedFields = changedFieldLabels.length
        ? ` (${changedFieldLabels.join(', ')})`
        : '';
      await alert.error(
        `No se pudo guardar la configuración de ${groupName.toLowerCase()}${changedFields}.${e.message ? ` ${e.message}` : ''}`,
        `Error: ${groupName}`
      );
    } finally {
      setSaving(s => ({ ...s, [groupName]: false }));
    }
  };

  // ── Edición de impresoras ────────────────────────────────────────────────

  const startPrinterEdit = (key, label) => {
    if (!canConfigurePrinter) return;
    setPrinterEdit({ key, label, value: { ...parsePrinter(settings[key]) } });
  };

  const cancelPrinterEdit = () => setPrinterEdit(null);

  const onPrinterFieldChange = (field, newValue) =>
    setPrinterEdit(e => ({
      ...e,
      value: { ...e.value, [field]: field === 'width' ? Number(newValue) : newValue },
    }));

  const savePrinterEdit = async () => {
    if (!canConfigurePrinter || !printerEdit) return;
    const { key, label, value } = printerEdit;
    setSaving(s => ({ ...s, [key]: true }));
    
    try {
      const response = await fetchWithAuth(`/settings/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ value: JSON.stringify(value) }),
        headers: ownerHeaders,
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || data.message || `No se pudo guardar ${label.toLowerCase()}.`);
      }

      invalidatePrinterConfigCache(businessId, key);
      
      setSettings(s => ({ ...s, [key]: JSON.stringify(value) }));
      setPrinterEdit(null);
      await alert.success(
        `La configuración de ${label.toLowerCase()} se guardó correctamente.`,
        `Configuración: ${label}`
      );
    } catch (e) {
      await alert.error(
        `No se pudo guardar la configuración de ${label.toLowerCase()}.${e.message ? ` ${e.message}` : ''}`,
        `Error: ${label}`
      );
    } finally {
      setSaving(s => ({ ...s, [key]: false }));
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────

  async function handleRefresh() {
    setRefreshing(true);
    setError('');
    try {
      await load();
    } catch {
      setError('Error al actualizar los datos');
    } finally {
      setRefreshing(false);
    }
  }

  const refreshButton = (
    <button 
      onClick={handleRefresh} 
      className="dashboard-refresh-btn-header cfg-refresh-btn"
      disabled={refreshing}
      title="Actualizar datos"
    >
      <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} /> 
      <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
    </button>
  );

  // SI ESTÁ CARGANDO, MOSTRAR SKELETON
  if (loading) {
    return (
      <PageTemplate
        title="Configuración"
        subtitle="Datos generales y configuración de la empresa"
        className="cfg-settings-template compact-page-template"
        loading={false}
        headerAction={refreshButton}
      >
        <SettingsSkeleton />
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Configuración"
      subtitle="Datos generales y configuración de la empresa"
      className="cfg-settings-template compact-page-template"
      loading={loading}
      error={error}
      onRetry={load}
      headerAction={refreshButton}
    >
      <div className="cfg-settings">
        <div className="cfg-settings-grid">
          {SETTINGS_GROUPS.map(({ group, icon, className, fields }) => {
            const isEditing = editingGroup === group;

            return (
              <section key={group} className={`cfg-panel ${className}`}>
                <header className="cfg-panel-header">
                  <div className="cfg-panel-heading">
                    <span className="cfg-panel-icon">{icon}</span>
                    <h2 className="cfg-panel-title">{group}</h2>
                  </div>
                  <div className="cfg-panel-actions">
                    {isEditing ? (
                      <ButtonGroup>
                        <IconTextButton
                          variant=""
                          size="sm"
                          icon={<FiX size={13} />}
                          onClick={cancelGroupEdit}
                          disabled={!!saving[group]}
                        >
                          Cancelar
                        </IconTextButton>
                        <IconTextButton
                          variant="success"
                          size="sm"
                          icon={<FiSave size={13} />}
                          onClick={() => saveGroupEdit(group, fields)}
                          disabled={!!saving[group]}
                          loading={!!saving[group]}
                        >
                          Guardar
                        </IconTextButton>
                      </ButtonGroup>
                    ) : (
                      <IconTextButton
                        variant="secondary"
                        ghost
                        size="sm"
                        icon={<FiEdit2 size={13} />}
                        className="cfg-edit-btn"
                        onClick={() => startGroupEdit(group, fields)}
                        disabled={!!saving[group]}
                      >
                        Editar
                      </IconTextButton>
                    )}
                  </div>
                </header>

                <dl className="cfg-details">
                  {fields.map(({ key, label }) => (
                    <div className="cfg-row" key={key}>
                      <dt>{label}</dt>
                      <dd>
                        {isEditing ? (
                          <Input
                            value={groupValues[key] ?? ''}
                            onChange={value => handleGroupFieldChange(key, value)}
                            placeholder={`Ingrese ${label}`}
                            size="sm"
                            variant="bordered"
                            autoFocus={fields[0].key === key}
                            disabled={!!saving[group]}
                          />
                        ) : (
                          <span className={settings[key] ? 'cfg-value' : 'cfg-value cfg-value-empty'}>
                            {settings[key] || '— sin configurar —'}
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
        </div>

        {canConfigurePrinter && (
        <section className="cfg-panel cfg-printing-panel">
          <header className="cfg-panel-header">
            <div className="cfg-panel-heading">
              <span className="cfg-panel-icon"><FiPrinter size={14} /></span>
              <h2 className="cfg-panel-title">Impresión</h2>
            </div>
          </header>

          <div className="cfg-printer-grid">
            {PRINTERS.map(({ key, label }) => {
              const valueObj = parsePrinter(settings[key]);
              const editing = printerEdit?.key === key;

              return (
                <div className="cfg-printer-column" key={key}>
                  <div className="cfg-printer-header">
                    <h3 className="cfg-printer-title">{label}</h3>
                    <div className="cfg-printer-actions">
                      {editing ? (
                        <ButtonGroup>
                          <IconTextButton
                            variant=""
                            size="sm"
                            icon={<FiX size={13} />}
                            onClick={cancelPrinterEdit}
                            disabled={saving[key]}
                          >
                            Cancelar
                          </IconTextButton>
                          <IconTextButton
                            variant="success"
                            size="sm"
                            icon={<FiSave size={13} />}
                            onClick={savePrinterEdit}
                            disabled={saving[key]}
                            loading={saving[key]}
                          >
                            Guardar
                          </IconTextButton>
                        </ButtonGroup>
                      ) : (
                        <IconTextButton
                          variant="secondary"
                          ghost
                          size="sm"
                          icon={<FiEdit2 size={13} />}
                          className="cfg-edit-btn"
                          onClick={() => startPrinterEdit(key, label)}
                          disabled={saving[key]}
                        >
                          Editar
                        </IconTextButton>
                      )}
                    </div>
                  </div>

                  <div className="cfg-printer-fields">
                    {['name', 'width', 'footer'].map(field => (
                      <div key={field} className="cfg-printer-row">
                        <label className="cfg-printer-label">
                          {{ name: 'NOMBRE:', width: 'ANCHO DE PAPEL:', footer: 'PIE DE IMPRESIÓN:' }[field]}
                        </label>
                        {editing ? (
                          <Input
                            type={field === 'width' ? 'number' : 'text'}
                            value={printerEdit.value[field] ?? ''}
                            onChange={value => onPrinterFieldChange(field, value)}
                            placeholder={
                              field === 'name' ? 'Nombre de la impresora' :
                              field === 'width' ? 'Ancho en mm' :
                              'Texto del pie de impresión'
                            }
                            size="sm"
                            variant="bordered"
                            disabled={saving[key]}
                          />
                        ) : (
                          <span className={valueObj[field] ? 'cfg-value' : 'cfg-value cfg-value-empty'}>
                            {valueObj[field] || '— sin configurar —'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        )}
      </div>
    </PageTemplate>
  );
}