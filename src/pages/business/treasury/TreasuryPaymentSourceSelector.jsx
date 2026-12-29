import React, { useEffect, useRef, useState } from 'react';
import CustomCombobox from '../../../components/General/CustomCombobox';
import { TreasuryFormField } from './TreasuryPageFrame';
import { treasuryRequest, formatTreasuryMoney } from './treasuryApi';
import './TreasuryPaymentSourceSelector.css';

export default function TreasuryPaymentSourceSelector({
  branches = [],
  value = {},
  paymentMethod,
  amount,
  disabled = false,
  onChange,
  onValidityChange,
  onBalanceChange,
  validatePaymentBalance = false,
  className = '',
}) {
  const scope = value.scope || 'business';
  const branchId = value.branchId == null ? '' : String(value.branchId);
  const boxId = value.boxId || '';
  const [boxes, setBoxes] = useState([]);
  const [emissionPoints, setEmissionPoints] = useState([]);
  const [loadingBoxes, setLoadingBoxes] = useState(false);
  const [error, setError] = useState('');
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  valueRef.current = value;
  onChangeRef.current = onChange;

  const selectedBox = boxes.find(item => String(item.id) === boxId);
  const balance = selectedBox?.balance || null;
  const methodBalance = Number(
    balance?.balanceByMethod?.[paymentMethod]?.balance ??
    balance?.byMethod?.[paymentMethod]?.balance
  );
  const normalizedAmount = Number(amount) || 0;
  const shouldValidateBalance = validatePaymentBalance || scope === 'branch';
  const insufficient = shouldValidateBalance &&
    Boolean(selectedBox) &&
    Number.isFinite(methodBalance) &&
    normalizedAmount > methodBalance + 1e-8;
  const selectedBoxIsActive = boxes.some(box => String(box.id) === boxId);
  const valid = scope === 'business'
    ? !loadingBoxes && !error &&
      (boxes.length === 0 || selectedBoxIsActive) &&
      !insufficient
    : Boolean(
      branchId &&
      selectedBoxIsActive &&
      !loadingBoxes &&
      balance &&
      !error &&
      !insufficient
    );

  useEffect(() => {
    if (scope === 'branch' && !branchId) {
      setBoxes([]);
      setEmissionPoints([]);
      setError('');
      setLoadingBoxes(false);
      return undefined;
    }

    let active = true;
    const loadBoxes = async () => {
      setLoadingBoxes(true);
      setEmissionPoints([]);
      setError('');
      try {
        const params = new URLSearchParams({ scope });
        if (scope === 'branch') params.set('branchId', branchId);
        const response = await treasuryRequest(`/payment-options?${params.toString()}`);
        const activeBoxes = (response.boxes || []).filter(box => box.is_active);
        if (!active) return;
        setBoxes(activeBoxes);
        setEmissionPoints(response.emissionPoints || []);
        if (!activeBoxes.some(box => String(box.id) === boxId)) {
          onChangeRef.current({
            ...valueRef.current,
            scope,
            branchId: scope === 'branch' ? branchId : '',
            boxId: activeBoxes[0]?.id || '',
          });
        }
      } catch (loadError) {
        if (active) {
          setBoxes([]);
          setEmissionPoints([]);
          setError(loadError.message || 'No se pudieron cargar las cajas centrales');
        }
      } finally {
        if (active) setLoadingBoxes(false);
      }
    };
    loadBoxes();
    return () => { active = false; };
  }, [scope, branchId]);

  useEffect(() => {
    onValidityChange?.(valid);
  }, [onValidityChange, valid]);

  useEffect(() => {
    onBalanceChange?.(Number.isFinite(methodBalance) ? methodBalance : null);
  }, [methodBalance, onBalanceChange]);

  const changeScope = nextScope => {
    onChange({
      scope: nextScope,
      branchId: '',
      boxId: '',
    });
  };

  const changeBranch = nextBranchId => {
    onChange({
      scope: 'branch',
      branchId: nextBranchId,
      boxId: '',
    });
  };

  const changeBox = nextBoxId => {
    onChange({ ...value, scope, branchId, boxId: nextBoxId });
  };

  return (
    <div className={`treasury-payment-source-selector ${className}`.trim()}>
      <div className="treasury-payment-source-fields-row">
        <TreasuryFormField label="Origen del pago">
          <CustomCombobox
            options={[
              { value: 'business', label: 'Caja central BUSINESS' },
              { value: 'branch', label: 'Caja central de sucursal' },
            ]}
            value={scope}
            onChange={changeScope}
            filterable={false}
            disabled={disabled}
            forceDropup={false}
            size="sm"
          />
        </TreasuryFormField>

        {scope === 'branch' ? (
          <TreasuryFormField label="Sucursal">
            <CustomCombobox
              options={[
                { value: '', label: 'Seleccionar sucursal' },
                ...branches
                  .filter(item => item.active !== false)
                  .map(item => ({ value: String(item.id), label: item.name })),
              ]}
              value={branchId}
              onChange={changeBranch}
              disabled={disabled}
              forceDropup={false}
              size="sm"
            />
          </TreasuryFormField>
        ) : (
          <TreasuryFormField label="Caja">
            <CustomCombobox
              options={[
                {
                  value: '',
                  label: loadingBoxes ? 'Cargando cajas...' : 'Seleccionar caja central',
                },
                ...boxes.map(box => ({
                  value: String(box.id),
                  label: `${box.code} - ${box.name}`,
                })),
              ]}
              value={boxId}
              onChange={changeBox}
              disabled={disabled || loadingBoxes || boxes.length === 0}
              forceDropup={false}
              size="sm"
            />
          </TreasuryFormField>
        )}
      </div>
      {scope === 'branch' && branchId && (
        <TreasuryFormField label="Caja">
          <CustomCombobox
            options={[
              {
                value: '',
                label: loadingBoxes ? 'Cargando cajas...' : 'Seleccionar caja central',
              },
              ...boxes.map(box => ({
                value: String(box.id),
                label: `${box.code} - ${box.name}`,
              })),
            ]}
            value={boxId}
            onChange={changeBox}
            disabled={disabled || loadingBoxes || boxes.length === 0}
            forceDropup={false}
            size="sm"
          />
        </TreasuryFormField>
      )}

      {scope === 'branch' && branchId && (
        <div className="treasury-payment-source-message treasury-payment-source-message--info" role="note">
          <strong>Puntos de emisión activos:</strong>
          <span>
            {emissionPoints.length
              ? emissionPoints.map(point =>
                `${point.code || `#${point.id}`} - ${point.description || point.name || 'Punto de emisión'}${point.available === false ? ' (en uso)' : ' (disponible)'}`
              ).join(', ')
              : 'No hay puntos de emisión activos para esta sucursal.'}
          </span>
        </div>
      )}

      {loadingBoxes && <small>Consultando cajas, puntos activos y saldos por método...</small>}
      {boxId && balance && (
        <div
          className={`treasury-payment-source-message ${insufficient
            ? 'treasury-payment-source-message--error'
            : 'treasury-payment-source-message--success'}`}
          role={insufficient ? 'alert' : 'status'}
        >
          Saldo disponible ({paymentMethod}): {formatTreasuryMoney(methodBalance)}
          {insufficient &&
            ` — insuficiente para ${formatTreasuryMoney(normalizedAmount)}.`}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="treasury-payment-source-message treasury-payment-source-message--error"
        >
          {error}
        </div>
      )}
      {scope === 'business' && !loadingBoxes && !error && boxes.length === 0 && (
        <div className="treasury-payment-source-message treasury-payment-source-message--warning" role="status">
          No hay caja central BUSINESS activa. El pago continuará sin movimiento central.
        </div>
      )}
      {scope === 'branch' && boxId && !loadingBoxes && !balance && !error && (
        <div
          role="alert"
          className="treasury-payment-source-message treasury-payment-source-message--error"
        >
          No se pudo determinar el saldo de la caja central seleccionada.
        </div>
      )}
      {scope === 'branch' && branchId && !loadingBoxes && boxes.length === 0 && !error && (
        <div
          role="alert"
          className="treasury-payment-source-message treasury-payment-source-message--error"
        >
          La sucursal no tiene una caja central activa; no se puede registrar el pago desde ella.
        </div>
      )}
    </div>
  );
}
