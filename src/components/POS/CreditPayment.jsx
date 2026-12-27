// src/components/POS/CreditPayment.jsx
import React, { useState } from 'react';
import { IconTextButton, ButtonGroup } from '../General/Button';
import Input from '../General/Input';
import { BsCashCoin } from "react-icons/bs";
import { CiCreditCard1 } from "react-icons/ci";
import { SlScreenSmartphone } from "react-icons/sl";
import { FiCheck, FiX } from 'react-icons/fi';
import CustomCombobox from '../General/CustomCombobox';
import { useAlert } from '../../context/ConfirmContext';

const calculateDueDate = (days) => {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + Number(days));
  if (!Number.isFinite(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return {
    value: `${year}-${month}-${day}`,
    label: `${day}/${month}/${year}`,
  };
};

const CreditPayment = ({
  totalOrdenConDescuento,
  printLoading,
  onPagarParcial,
  onPagarCredito,
  onCancelar,
  fmt,
  // Datos del cliente desde el padre (ya están en la cabecera)
  clienteCedula,
  clienteNombre,
  enableDueDate = false,
  compact = false,
  exclusiveDueDateSelection = false,
}) => {
  const alert = useAlert();
  const [modoPago, setModoPago] = useState('credito');
  const [plazoDias, setPlazoDias] = useState('');
  const [plazoEntrada, setPlazoEntrada] = useState('preset');
  const [montoAbono, setMontoAbono] = useState('');
  const [montoAbonoRaw, setMontoAbonoRaw] = useState('');
  const [metodoAbono, setMetodoAbono] = useState('cash');
  const [refAbono, setRefAbono] = useState('');

  // Verificar si el cliente es CONSUMIDOR FINAL
  const esConsumidorFinal = !clienteCedula || 
    clienteCedula === '9999999999' || 
    clienteCedula === '9999999999999' ||
    !clienteNombre ||
    clienteNombre.trim() === '' ||
    clienteNombre.trim().toUpperCase() === 'CONSUMIDOR FINAL';

  // Verificar si el cliente tiene datos reales (válidos para cuenta por cobrar)
  const clienteValido = !esConsumidorFinal && 
    clienteCedula?.length >= 10 && 
    clienteNombre?.trim() !== '';
  const parsedPlazoDias = Number(plazoDias);
  const fechaLimite = Number.isSafeInteger(parsedPlazoDias) && parsedPlazoDias > 0
    ? calculateDueDate(parsedPlazoDias)
    : null;

  const handleMontoAbonoChange = (val) => {
    let digits = val.replace(/\D/g, '');
    if (!digits) digits = '0';
    if (digits.length > 8) digits = digits.slice(0, 8);
    setMontoAbonoRaw(digits);
    const value = parseInt(digits, 10) / 100;
    setMontoAbono(value.toString());
  };

  const handlePagar = () => {
    // Validar cliente REAL primero
    if (!clienteValido) {
      alert.warning(
        'Para registrar una cuenta por cobrar, debe tener un cliente real (no CONSUMIDOR FINAL).',
        'Cliente no válido'
      );
      return;
    }

    if (enableDueDate && !fechaLimite) return;

    if (modoPago === 'credito') {
      onPagarCredito(
        enableDueDate ? fechaLimite.value : undefined,
        enableDueDate ? parsedPlazoDias : undefined
      );
    } else {
      const abono = parseFloat(montoAbono) || 0;
      if (abono <= 0) {
        alert.warning('Ingrese un monto de abono válido.', 'Monto inválido');
        return;
      }
      if (abono > totalOrdenConDescuento) {
        alert.warning(
          `El abono no puede ser mayor al total (${fmt(totalOrdenConDescuento)}).`,
          'Monto inválido'
        );
        return;
      }
      onPagarParcial(
        abono,
        metodoAbono,
        refAbono,
        enableDueDate ? fechaLimite.value : undefined,
        enableDueDate ? parsedPlazoDias : undefined
      );
    }
  };

  const renderDueDateField = () => {
    const options = compact
      ? [
          { value: '', label: 'Seleccionar plazo' },
          { value: '1', label: '1 día' },
          { value: '3', label: '3 días' },
          { value: '7', label: '7 días' },
          { value: '10', label: '10 días' },
          { value: '15', label: '15 días' },
          { value: '20', label: '20 días' },
          { value: '30', label: '30 días' },
          { value: '45', label: '45 días' },
          { value: '60', label: '60 días' },
          { value: '90', label: '90 días' },
          { value: '120', label: '120 días' },
          { value: '180', label: '180 días' },
          { value: '270', label: '270 días' },
          { value: '360', label: '360 días' },
        ]
      : [
          { value: '', label: '— Seleccionar plazo —' },
          { value: '10', label: '10 días' },
          { value: '30', label: '30 días' },
          { value: '60', label: '60 días' },
          { value: '90', label: '90 días' },
        ];

    return (
      <div className={`credit-due-date-field${compact ? ' pos-general-credit-due-date-field' : ''}`}>
        <label>Plazo para pagar <span>*</span></label>
        {compact ? (
          <div className={`pos-general-due-date-controls${exclusiveDueDateSelection ? ' pos-retail-exclusive-due-date-controls' : ''}${exclusiveDueDateSelection && plazoEntrada === 'manual' ? ' pos-retail-manual-due-date-controls' : ''}`}>
            {exclusiveDueDateSelection ? (
              <>
                <div className="pos-retail-due-date-entry-mode" role="group" aria-label="Tipo de plazo">
                  <button
                    type="button"
                    className={plazoEntrada === 'preset' ? 'active' : ''}
                    aria-pressed={plazoEntrada === 'preset'}
                    onClick={() => {
                      setPlazoEntrada('preset');
                      setPlazoDias('');
                    }}
                  >
                    Plazo
                  </button>
                  <button
                    type="button"
                    className={plazoEntrada === 'manual' ? 'active' : ''}
                    aria-pressed={plazoEntrada === 'manual'}
                    onClick={() => {
                      setPlazoEntrada('manual');
                      setPlazoDias('');
                    }}
                  >
                    Días manuales
                  </button>
                </div>
                {plazoEntrada === 'manual' ? (
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={plazoDias}
                    onChange={setPlazoDias}
                    placeholder="Cantidad de días"
                    size="sm"
                    aria-label="Ingresar plazo en días"
                  />
                ) : (
                  <CustomCombobox forceDropup={false}
                    options={options}
                    value={plazoDias}
                    onChange={setPlazoDias}
                    placeholder="Seleccionar plazo"
                    filterable={false}
                    size="sm"
                  />
                )}
              </>
            ) : (
              <>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={plazoDias}
                  onChange={setPlazoDias}
                  placeholder="Días"
                  size="sm"
                  aria-label="Ingresar plazo en días"
                />
                <span className="pos-general-due-date-or">o</span>
                <CustomCombobox forceDropup={false}
                  options={options}
                  value={plazoDias}
                  onChange={setPlazoDias}
                  placeholder="Seleccionar plazo"
                  filterable={false}
                  size="sm"
                />
              </>
            )}
            {exclusiveDueDateSelection && fechaLimite && (
              <span className="credit-due-date-preview">
                Fecha límite: {fechaLimite.label}
              </span>
            )}
          </div>
        ) : (
          <CustomCombobox forceDropup={false}
            options={options}
            value={plazoDias}
            onChange={setPlazoDias}
            placeholder="Plazo para pagar"
            filterable={false}
          />
        )}
        {!exclusiveDueDateSelection && (
          <span className="credit-due-date-preview">
            {fechaLimite
              ? `Fecha límite: ${fechaLimite.label}`
              : compact
                ? plazoDias
                  ? 'Ingresa un número entero de días mayor a cero.'
                  : 'Ingresa los días o selecciona un plazo para calcular la fecha límite.'
                : 'Seleccione los días para calcular la fecha límite'}
          </span>
        )}
      </div>
    );
  };

  const renderAbonoMethodSelector = () => (
    <div className={`abono-metodo-selector${compact ? ' pos-general-abono-method' : ''}${exclusiveDueDateSelection ? ' pos-retail-abono-method' : ''}`}>
      {!exclusiveDueDateSelection && (
        <label style={compact ? undefined : { marginRight: '12px' }}>Método de pago del abono:</label>
      )}
      <ButtonGroup className={compact ? `pos-general-abono-method-options${exclusiveDueDateSelection ? ' pos-retail-abono-method-options' : ''}` : ''}>
        <IconTextButton
          variant={metodoAbono === 'cash' ? 'primary' : 'secondary'}
          size="sm"
          className={compact ? 'pos-general-abono-option' : ''}
          icon={<BsCashCoin size={compact ? 14 : 16} />}
          onClick={() => {
            setMetodoAbono('cash');
            setRefAbono('');
          }}
          outline={metodoAbono !== 'cash'}
        >
          Efectivo
        </IconTextButton>
        <IconTextButton
          variant={metodoAbono === 'card' ? 'primary' : 'secondary'}
          size="sm"
          className={compact ? 'pos-general-abono-option' : ''}
          icon={<CiCreditCard1 size={compact ? 14 : 16} />}
          onClick={() => {
            setMetodoAbono('card');
            setRefAbono('');
          }}
          outline={metodoAbono !== 'card'}
        >
          Tarjeta
        </IconTextButton>
        <IconTextButton
          variant={metodoAbono === 'transfer' ? 'primary' : 'secondary'}
          size="sm"
          className={compact ? 'pos-general-abono-option' : ''}
          icon={<SlScreenSmartphone size={compact ? 14 : 16} />}
          onClick={() => {
            setMetodoAbono('transfer');
            setRefAbono('');
          }}
          outline={metodoAbono !== 'transfer'}
        >
          Transferencia
        </IconTextButton>
      </ButtonGroup>
    </div>
  );

  return (
    <div className="credit-payment-container">
      {/* Selector de modo de pago */}
      <div className="credit-mode-selector">
        <ButtonGroup>
          <IconTextButton
            variant={modoPago === 'credito' ? 'primary' : 'secondary'}
            size="md"
            className={`credit-mode-option${modoPago === 'credito' ? ' active' : ''}`}
            onClick={() => setModoPago('credito')}
            outline={modoPago !== 'credito'}
          >
            Todo a Crédito
          </IconTextButton>
          <IconTextButton
            variant={modoPago === 'parcial' ? 'primary' : 'secondary'}
            size="md"
            className={`credit-mode-option${modoPago === 'parcial' ? ' active' : ''}`}
            onClick={() => setModoPago('parcial')}
            outline={modoPago !== 'parcial'}
          >
            Abono Parcial
          </IconTextButton>
        </ButtonGroup>
      </div>

      {/* Modo: Todo a Crédito */}
      {modoPago === 'credito' && (
        <div className="credit-full-mode">
          <div className="credit-full-summary-row">
            {!compact && (
              <div className="credit-info-box">
                <p><strong>Total a crédito:</strong> {fmt(totalOrdenConDescuento)}</p>
                <p style={{ fontSize: '14px', color: '#666', marginTop: '8px' }}>
                  El cliente pagará en una fecha posterior. Se generará una cuenta por cobrar.
                </p>
              </div>
            )}
            {enableDueDate && renderDueDateField()}
          </div>
          <div className="credit-actions">
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="md"
                icon={<FiX size={16} />}
                onClick={onCancelar}
                disabled={printLoading}
              >
                Cancelar
              </IconTextButton>
              <IconTextButton
                variant="primary"
                size="md"
                className="credit-register-button"
                icon={<BsCashCoin size={16} />}
                onClick={handlePagar}
                disabled={printLoading || (clienteValido && enableDueDate && !fechaLimite)}
              >
                {printLoading ? 'Procesando...' : 'Registrar Crédito'}
              </IconTextButton>
            </ButtonGroup>
          </div>
        </div>
      )}

      {/* Modo: Abono Parcial */}
      {modoPago === 'parcial' && (
        <div className="credit-partial-mode">
          {!compact && (
            <div className="credit-info-box">
              <p>
                <strong>Total de la orden:</strong> {fmt(totalOrdenConDescuento)}
              </p>
            </div>
          )}

          {/* Monto del abono */}
          <div className={compact && exclusiveDueDateSelection ? 'pos-retail-partial-payment-layout' : undefined}>
            <div className={`partial-payment-row${compact ? ' pos-general-partial-payment-row' : ''}`}>
              <div className={`partial-field${compact ? ' pos-general-abono-field' : ''}`}>
                <label>{exclusiveDueDateSelection ? 'ABONO' : 'Monto del Abono:'}</label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={montoAbonoRaw ? (parseInt(montoAbonoRaw, 10) / 100).toFixed(2) : ''}
                  onChange={handleMontoAbonoChange}
                  placeholder="0.00"
                  size="sm"
                  style={{ width: exclusiveDueDateSelection ? '105px' : '100%' }}
                />
              </div>
              <div className={`partial-field${compact ? ' pos-general-saldo-field' : ''}`}>
                <label>{exclusiveDueDateSelection ? 'SALDO' : 'Saldo Restante:'}</label>
                <span style={{ fontWeight: 'bold', fontSize: compact ? '13px' : '16px' }}>
                  {fmt(Math.max(0, totalOrdenConDescuento - (parseFloat(montoAbono) || 0)))}
                </span>
              </div>
              {enableDueDate && !compact && renderDueDateField()}
              {compact && renderAbonoMethodSelector()}
              {compact && exclusiveDueDateSelection && (metodoAbono === 'card' || metodoAbono === 'transfer') && (
                <div className="pos-retail-abono-reference">
                  <Input
                    type="text"
                    value={refAbono}
                    onChange={setRefAbono}
                    placeholder={`Referencia ${metodoAbono === 'card' ? 'de tarjeta' : 'de transferencia'}`}
                    aria-label={`Referencia de ${metodoAbono === 'card' ? 'tarjeta' : 'transferencia'}`}
                    size="sm"
                  />
                </div>
              )}
              {compact && enableDueDate && exclusiveDueDateSelection && renderDueDateField()}
            </div>
          </div>

          {!compact && renderAbonoMethodSelector()}

          {/* Referencia (si es tarjeta o transferencia) */}
          {(metodoAbono === 'card' || metodoAbono === 'transfer') && !(compact && exclusiveDueDateSelection) && (
            <div className="abono-reference">
              <label>Referencia:</label>
              <Input
                type="text"
                value={refAbono}
                onChange={(val) => setRefAbono(val)}
                placeholder={`Número de ${metodoAbono === 'card' ? 'tarjeta' : 'transferencia'}`}
                size="sm"
                style={{ width: '250px' }}
              />
            </div>
          )}

          {compact && enableDueDate && !exclusiveDueDateSelection && (
            <div className="pos-general-credit-due-date">
              {renderDueDateField()}
            </div>
          )}

          <div className="credit-actions">
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="md"
                icon={<FiX size={16} />}
                onClick={onCancelar}
                disabled={printLoading}
              >
                Cancelar
              </IconTextButton>
              <IconTextButton
                variant="primary"
                size="md"
                icon={<FiCheck size={16} />}
                onClick={handlePagar}
                disabled={
                  printLoading ||
                  (clienteValido && (
                    (enableDueDate && !fechaLimite) ||
                    (metodoAbono !== 'cash' && !refAbono) ||
                    (parseFloat(montoAbono) || 0) <= 0
                  ))
                }
              >
                {printLoading ? 'Procesando...' : 'Registrar Abono'}
              </IconTextButton>
            </ButtonGroup>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreditPayment;