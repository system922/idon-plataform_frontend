import React, { useEffect, useMemo, useState } from 'react';
import { FiPlus, FiTrash2, FiSave, FiSend } from 'react-icons/fi';
import Modal from '../General/Modal';
import Input from '../General/Input';
import CustomCombobox from '../General/CustomCombobox';
import { IconTextButton, ButtonGroup } from '../General/Button';

const IDENTIFICATION_TYPES = [
  { value: '04', label: 'RUC' },
  { value: '05', label: 'Cédula' },
  { value: '06', label: 'Pasaporte' },
  { value: '07', label: 'Consumidor final' },
];

const CARRIER_IDENTIFICATION_TYPES = [
  ...IDENTIFICATION_TYPES,
  { value: '08', label: 'Identificación del exterior' },
];

const today = () => new Date().toISOString().slice(0, 10);

function createIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function emptyItem() {
  return {
    code: '',
    additional_code: '',
    description: '',
    quantity: '1',
    additional_details: [],
  };
}

function emptyRecipient() {
  return {
    identification_type: '05',
    identification: '',
    name: '',
    destination_address: '',
    reason: '',
    route: '',
    destination_establishment: '',
    customs_document: '',
    support_document: {
      document_type: '',
      document_number: '',
      authorization_number: '',
      issue_date: '',
    },
    items: [emptyItem()],
  };
}

function initialForm(activeBranchId, activeEmissionPointId, initialData = null) {
  const date = today();
  const data = initialData?.data || {};
  return {
    idempotency_key: data.idempotency_key || createIdempotencyKey(),
    branch_id: data.branch_id ? String(data.branch_id) :
      activeBranchId ? String(activeBranchId) : '',
    emission_point_id: data.emission_point_id ? String(data.emission_point_id) :
      activeEmissionPointId ? String(activeEmissionPointId) : '',
    issue_date: data.issue_date || date,
    start_transport_date: data.start_transport_date || date,
    end_transport_date: data.end_transport_date || date,
    departure_address: data.departure_address || '',
    carrier: data.carrier || {
      identification_type: '04',
      identification: '',
      name: '',
      plate: '',
    },
    recipients: Array.isArray(data.recipients) && data.recipients.length
      ? data.recipients.map(recipient => ({
        ...emptyRecipient(),
        ...recipient,
        support_document: {
          ...emptyRecipient().support_document,
          ...(recipient.support_document || {}),
        },
        items: Array.isArray(recipient.items) && recipient.items.length
          ? recipient.items.map(item => ({
            ...emptyItem(),
            ...item,
            additional_details: Array.isArray(item.additional_details)
              ? item.additional_details
              : [],
          }))
          : [emptyItem()],
      }))
      : [emptyRecipient()],
    additional_info: Array.isArray(data.additional_info)
      ? data.additional_info
      : [],
  };
}

function updateRecipient(recipients, index, patch) {
  return recipients.map((recipient, currentIndex) =>
    currentIndex === index ? { ...recipient, ...patch } : recipient
  );
}

function updateItem(recipients, recipientIndex, itemIndex, patch) {
  return recipients.map((recipient, currentIndex) => {
    if (currentIndex !== recipientIndex) return recipient;
    return {
      ...recipient,
      items: recipient.items.map((item, currentItemIndex) =>
        currentItemIndex === itemIndex ? { ...item, ...patch } : item
      ),
    };
  });
}

export default function RemissionFormModal({
  isOpen,
  onClose,
  onSave,
  saving,
  branches = [],
  emissionPoints = [],
  activeBranchId,
  activeEmissionPointId,
  initialData = null,
}) {
  const [form, setForm] = useState(() =>
    initialForm(activeBranchId, activeEmissionPointId, initialData)
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setForm(initialForm(activeBranchId, activeEmissionPointId, initialData));
    setError('');
  }, [isOpen, activeBranchId, activeEmissionPointId, initialData]);

  const branchOptions = useMemo(() =>
    branches.map(branch => ({
      value: String(branch.id),
      label: `${branch.code ? `${branch.code} · ` : ''}${branch.name}`,
    })),
  [branches]);

  const emissionPointOptions = useMemo(() =>
    emissionPoints
      .filter(point =>
        !form.branch_id ||
        String(point.branch_id) === String(form.branch_id)
      )
      .map(point => ({
        value: String(point.id),
        label: `${point.code || point.name || `Punto ${point.id}`}`,
      })),
  [emissionPoints, form.branch_id]);

  const setField = (field, value) => {
    setForm(current => ({ ...current, [field]: value }));
  };

  const setCarrierField = (field, value) => {
    setForm(current => ({
      ...current,
      carrier: { ...current.carrier, [field]: value },
    }));
  };

  const setRecipientField = (index, field, value) => {
    setForm(current => ({
      ...current,
      recipients: updateRecipient(current.recipients, index, { [field]: value }),
    }));
  };

  const setSupportField = (index, field, value) => {
    setForm(current => ({
      ...current,
      recipients: updateRecipient(current.recipients, index, {
        support_document: {
          ...current.recipients[index].support_document,
          [field]: value,
        },
      }),
    }));
  };

  const setItemField = (recipientIndex, itemIndex, field, value) => {
    setForm(current => ({
      ...current,
      recipients: updateItem(
        current.recipients,
        recipientIndex,
        itemIndex,
        { [field]: value }
      ),
    }));
  };

  const setAdditionalDetail = (
    recipientIndex,
    itemIndex,
    detailIndex,
    field,
    value
  ) => {
    setForm(current => ({
      ...current,
      recipients: current.recipients.map((recipient, currentRecipientIndex) => {
        if (currentRecipientIndex !== recipientIndex) return recipient;
        return {
          ...recipient,
          items: recipient.items.map((item, currentItemIndex) => {
            if (currentItemIndex !== itemIndex) return item;
            return {
              ...item,
              additional_details: item.additional_details.map(
                (detail, currentDetailIndex) =>
                  currentDetailIndex === detailIndex
                    ? { ...detail, [field]: value }
                    : detail
              ),
            };
          }),
        };
      }),
    }));
  };

  const validate = () => {
    if (!form.branch_id || !form.emission_point_id) {
      return 'Selecciona sucursal y punto de emisión.';
    }
    if (!form.departure_address.trim()) return 'Ingresa la dirección de partida.';
    if (!form.carrier.identification.trim() ||
        !form.carrier.name.trim() ||
        !form.carrier.plate.trim()) {
      return 'Completa identificación, nombre y placa del transportista.';
    }
    for (const recipient of form.recipients) {
      if (!recipient.identification.trim() ||
          !recipient.name.trim() ||
          !recipient.destination_address.trim() ||
          !recipient.reason.trim()) {
        return 'Completa los datos obligatorios de cada destinatario.';
      }
      if (recipient.items.some(item =>
        !item.description.trim() ||
        !Number.isFinite(Number(item.quantity)) ||
        Number(item.quantity) <= 0
      )) {
        return 'Completa descripción y cantidad de cada producto.';
      }
    }
    return '';
  };

  const submit = async emit => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    await onSave({
      ...form,
      emission_point_id: Number(form.emission_point_id),
      recipients: form.recipients.map(recipient => ({
        ...recipient,
        items: recipient.items.map(item => ({
          ...item,
          quantity: Number(item.quantity),
        })),
      })),
    }, emit);
  };

  const footer = (
    <ButtonGroup>
      <IconTextButton variant="" size="sm" onClick={onClose} disabled={saving}>
        Cancelar
      </IconTextButton>
      <IconTextButton
        variant="primary"
        size="sm"
        icon={<FiSave size={14} />}
        onClick={() => submit(false)}
        disabled={saving}
        loading={saving}
      >
        {initialData ? 'Actualizar borrador' : 'Guardar borrador'}
      </IconTextButton>
      <IconTextButton
        variant="success"
        size="sm"
        icon={<FiSend size={14} />}
        onClick={() => submit(true)}
        disabled={saving}
        loading={saving}
      >
        {initialData ? 'Actualizar y emitir' : 'Crear y emitir'}
      </IconTextButton>
    </ButtonGroup>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? 'Editar guía de remisión' : 'Nueva guía de remisión'}
      size="full"
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      footer={footer}
    >
      {error && (
        <div className="alert alert-error" role="alert">{error}</div>
      )}

      <div className="remission-form-grid">
        <div>
          <label>Sucursal *</label>
          <CustomCombobox
            options={branchOptions}
            value={form.branch_id}
            onChange={value => {
              setForm(current => ({
                ...current,
                branch_id: value,
                emission_point_id: '',
              }));
            }}
            placeholder="Seleccionar sucursal"
            filterable={branches.length > 5}
            size="sm"
          />
        </div>
        <div>
          <label>Punto de emisión *</label>
          <CustomCombobox
            options={emissionPointOptions}
            value={form.emission_point_id}
            onChange={value => setField('emission_point_id', value)}
            placeholder="Seleccionar punto"
            filterable={emissionPointOptions.length > 5}
            size="sm"
          />
        </div>
        <Input label="Fecha de emisión *" type="date" value={form.issue_date} onChange={value => setField('issue_date', value)} size="sm" />
        <Input label="Inicio del transporte *" type="date" value={form.start_transport_date} onChange={value => setField('start_transport_date', value)} size="sm" />
        <Input label="Fin del transporte *" type="date" value={form.end_transport_date} onChange={value => setField('end_transport_date', value)} size="sm" />
        <Input label="Dirección de partida *" value={form.departure_address} onChange={value => setField('departure_address', value)} size="sm" />
      </div>

      <h3 style={{ marginTop: '20px' }}>Transportista</h3>
      <div className="remission-form-grid">
        <div>
          <label>Tipo de identificación *</label>
          <CustomCombobox
            options={CARRIER_IDENTIFICATION_TYPES}
            value={form.carrier.identification_type}
            onChange={value => setCarrierField('identification_type', value)}
            placeholder="Tipo"
            filterable={false}
            size="sm"
          />
        </div>
        <Input label="Identificación *" value={form.carrier.identification} onChange={value => setCarrierField('identification', value)} size="sm" />
        <Input label="Razón social / nombre *" value={form.carrier.name} onChange={value => setCarrierField('name', value)} size="sm" />
        <Input label="Placa *" value={form.carrier.plate} onChange={value => setCarrierField('plate', value)} size="sm" />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px' }}>
        <h3>Destinatarios</h3>
        <IconTextButton
          variant="success"
          size="sm"
          icon={<FiPlus size={13} />}
          onClick={() => setForm(current => ({
            ...current,
            recipients: [...current.recipients, emptyRecipient()],
          }))}
        >
          Agregar destinatario
        </IconTextButton>
      </div>

      {form.recipients.map((recipient, recipientIndex) => (
        <section key={recipientIndex} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '14px', marginTop: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Destinatario {recipientIndex + 1}</strong>
            {form.recipients.length > 1 && (
              <IconTextButton
                variant="danger"
                size="sm"
                icon={<FiTrash2 size={13} />}
                onClick={() => setForm(current => ({
                  ...current,
                  recipients: current.recipients.filter((_, index) => index !== recipientIndex),
                }))}
              >
                Eliminar
              </IconTextButton>
            )}
          </div>

          <div className="remission-form-grid" style={{ marginTop: '12px' }}>
            <div>
              <label>Tipo de identificación *</label>
              <CustomCombobox
                options={IDENTIFICATION_TYPES}
                value={recipient.identification_type}
                onChange={value => setRecipientField(recipientIndex, 'identification_type', value)}
                placeholder="Tipo"
                filterable={false}
                size="sm"
              />
            </div>
            <Input label="Identificación *" value={recipient.identification} onChange={value => setRecipientField(recipientIndex, 'identification', value)} size="sm" />
            <Input label="Razón social / nombre *" value={recipient.name} onChange={value => setRecipientField(recipientIndex, 'name', value)} size="sm" />
            <Input label="Dirección de destino *" value={recipient.destination_address} onChange={value => setRecipientField(recipientIndex, 'destination_address', value)} size="sm" />
            <Input label="Motivo del traslado *" value={recipient.reason} onChange={value => setRecipientField(recipientIndex, 'reason', value)} size="sm" />
            <Input label="Ruta" value={recipient.route} onChange={value => setRecipientField(recipientIndex, 'route', value)} size="sm" />
            <Input label="Establecimiento destino" value={recipient.destination_establishment} onChange={value => setRecipientField(recipientIndex, 'destination_establishment', value)} size="sm" />
            <Input label="Documento aduanero" value={recipient.customs_document} onChange={value => setRecipientField(recipientIndex, 'customs_document', value)} size="sm" />
          </div>

          <h4 style={{ marginTop: '16px' }}>Documento sustento</h4>
          <div className="remission-form-grid">
            <Input label="Código documento" value={recipient.support_document.document_type} onChange={value => setSupportField(recipientIndex, 'document_type', value)} size="sm" />
            <Input label="Número documento" value={recipient.support_document.document_number} onChange={value => setSupportField(recipientIndex, 'document_number', value)} size="sm" />
            <Input label="Clave de acceso" value={recipient.support_document.authorization_number} onChange={value => setSupportField(recipientIndex, 'authorization_number', value)} size="sm" />
            <Input label="Fecha documento" type="date" value={recipient.support_document.issue_date} onChange={value => setSupportField(recipientIndex, 'issue_date', value)} size="sm" />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
            <h4>Productos</h4>
            <IconTextButton
              variant="success"
              size="sm"
              icon={<FiPlus size={13} />}
              onClick={() => setForm(current => ({
                ...current,
                recipients: updateRecipient(current.recipients, recipientIndex, {
                  items: [...current.recipients[recipientIndex].items, emptyItem()],
                }),
              }))}
            >
              Agregar producto
            </IconTextButton>
          </div>

          {recipient.items.map((item, itemIndex) => (
            <div key={itemIndex} style={{ marginTop: '10px' }}>
              <div className="remission-item-grid" style={{ alignItems: 'end' }}>
                <Input label="Código" value={item.code} onChange={value => setItemField(recipientIndex, itemIndex, 'code', value)} size="sm" />
                <Input label="Código adicional" value={item.additional_code} onChange={value => setItemField(recipientIndex, itemIndex, 'additional_code', value)} size="sm" />
                <Input label="Descripción *" value={item.description} onChange={value => setItemField(recipientIndex, itemIndex, 'description', value)} size="sm" />
                <Input label="Cantidad *" type="number" value={item.quantity} onChange={value => setItemField(recipientIndex, itemIndex, 'quantity', value)} size="sm" />
                {recipient.items.length > 1 && (
                  <IconTextButton
                    variant="danger"
                    size="sm"
                    icon={<FiTrash2 size={13} />}
                    onClick={() => setForm(current => ({
                      ...current,
                      recipients: updateRecipient(current.recipients, recipientIndex, {
                        items: current.recipients[recipientIndex].items.filter((_, index) => index !== itemIndex),
                      }),
                    }))}
                  >
                    Eliminar
                  </IconTextButton>
                )}
              </div>

              {item.additional_details.map((detail, detailIndex) => (
                <div key={detailIndex} className="remission-additional-grid" style={{ alignItems: 'end', marginTop: '8px' }}>
                  <Input
                    label="Nombre adicional"
                    value={detail.name}
                    onChange={value => setAdditionalDetail(recipientIndex, itemIndex, detailIndex, 'name', value)}
                    size="sm"
                  />
                  <Input
                    label="Valor adicional"
                    value={detail.value}
                    onChange={value => setAdditionalDetail(recipientIndex, itemIndex, detailIndex, 'value', value)}
                    size="sm"
                  />
                  <IconTextButton
                    variant="danger"
                    size="sm"
                    icon={<FiTrash2 size={13} />}
                    onClick={() => setForm(current => ({
                      ...current,
                      recipients: current.recipients.map((recipient, currentRecipientIndex) => {
                        if (currentRecipientIndex !== recipientIndex) return recipient;
                        return {
                          ...recipient,
                          items: recipient.items.map((currentItem, currentItemIndex) =>
                            currentItemIndex === itemIndex
                              ? {
                                ...currentItem,
                                additional_details: currentItem.additional_details.filter(
                                  (_, index) => index !== detailIndex
                                ),
                              }
                              : currentItem
                          ),
                        };
                      }),
                    }))}
                  >
                    Eliminar
                  </IconTextButton>
                </div>
              ))}

              {item.additional_details.length < 3 && (
                <IconTextButton
                  variant=""
                  size="sm"
                  icon={<FiPlus size={13} />}
                  onClick={() => setForm(current => ({
                    ...current,
                    recipients: current.recipients.map((recipient, currentRecipientIndex) => {
                      if (currentRecipientIndex !== recipientIndex) return recipient;
                      return {
                        ...recipient,
                        items: recipient.items.map((currentItem, currentItemIndex) =>
                          currentItemIndex === itemIndex
                            ? {
                              ...currentItem,
                              additional_details: [
                                ...currentItem.additional_details,
                                { name: '', value: '' },
                              ],
                            }
                            : currentItem
                        ),
                      };
                    }),
                  }))}
                >
                  Agregar detalle adicional
                </IconTextButton>
              )}
            </div>
          ))}
        </section>
      ))}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px' }}>
        <h3>Información adicional</h3>
        <IconTextButton
          variant="success"
          size="sm"
          icon={<FiPlus size={13} />}
          onClick={() => setForm(current => ({
            ...current,
            additional_info: [...current.additional_info, { name: '', value: '' }],
          }))}
        >
          Agregar campo
        </IconTextButton>
      </div>

      {form.additional_info.map((field, fieldIndex) => (
        <div key={fieldIndex} className="remission-additional-grid" style={{ alignItems: 'end', marginTop: '10px' }}>
          <Input
            label="Nombre"
            value={field.name}
            onChange={value => setForm(current => ({
              ...current,
              additional_info: current.additional_info.map((item, index) =>
                index === fieldIndex ? { ...item, name: value } : item
              ),
            }))}
            size="sm"
          />
          <Input
            label="Valor"
            value={field.value}
            onChange={value => setForm(current => ({
              ...current,
              additional_info: current.additional_info.map((item, index) =>
                index === fieldIndex ? { ...item, value } : item
              ),
            }))}
            size="sm"
          />
          <IconTextButton
            variant="danger"
            size="sm"
            icon={<FiTrash2 size={13} />}
            onClick={() => setForm(current => ({
              ...current,
              additional_info: current.additional_info.filter((_, index) => index !== fieldIndex),
            }))}
          >
            Eliminar
          </IconTextButton>
        </div>
      ))}
    </Modal>
  );
}
