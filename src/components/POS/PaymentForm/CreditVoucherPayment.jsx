import React, { useEffect, useRef, useState } from 'react';
import { Check, CreditCard, X } from 'react-feather';
import { fetchWithAuth } from '../../../config/api';
import Input from '../../General/Input';
import { IconTextButton, ButtonGroup } from '../../General/Button';
import '../../../styles/CreditVoucherPayment.css';

function createIdempotencyKey() {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

function getInvoiceCustomerIdentity(customerId, customerDocumentNumber, customerName) {
  return {
    customerId: customerId ? String(customerId) : '',
    documentNumber: String(customerDocumentNumber || '').replace(/\D/g, ''),
    name: String(customerName || '').trim()
  };
}

export default function CreditVoucherPayment({
  orderId,
  branchId,
  emissionPointId,
  saleTotal,
  discountAmount,
  customerId,
  customerDocumentNumber,
  customerName,
  printLoading,
  onPay,
  onCancel,
  fmt
}) {
  const currentCustomerRef = useRef(
    getInvoiceCustomerIdentity(customerId, customerDocumentNumber, customerName)
  );
  const [code, setCode] = useState('');
  const [voucher, setVoucher] = useState(null);
  const [remainderMethod, setRemainderMethod] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [cardReference, setCardReference] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');
  const idempotencyKey = useRef(null);
  const validatedCustomer = useRef(null);

  useEffect(() => {
    currentCustomerRef.current = getInvoiceCustomerIdentity(
      customerId,
      customerDocumentNumber,
      customerName
    );
    setVoucher(null);
    setRemainderMethod('');
    setCashReceived('');
    setCardReference('');
    setTransferReference('');
    idempotencyKey.current = null;
    validatedCustomer.current = null;
  }, [orderId, saleTotal, discountAmount, customerId, customerDocumentNumber, customerName]);

  const remainder = voucher
    ? Math.max(0, Number(voucher.remaining || 0))
    : 0;

  const handleValidate = async () => {
    setError('');
    const invoiceCustomer = currentCustomerRef.current;
    const customerNameIsFinal = invoiceCustomer.name.toLocaleUpperCase('es-EC') === 'CONSUMIDOR FINAL';
    if (
      !invoiceCustomer.documentNumber ||
      ![10, 13].includes(invoiceCustomer.documentNumber.length) ||
      invoiceCustomer.documentNumber === '9999999999' ||
      invoiceCustomer.documentNumber === '9999999999999' ||
      !invoiceCustomer.name ||
      customerNameIsFinal
    ) {
      setVoucher(null);
      idempotencyKey.current = null;
      validatedCustomer.current = null;
      setError('Ingrese la cédula/RUC y el nombre del cliente de la factura para usar el VOUCHER NC');
      return;
    }
    if (!code.trim()) {
      setError('Ingrese el código de seguridad del voucher');
      return;
    }
    setValidating(true);
    try {
      const scopeParams = new URLSearchParams();
      if (branchId) scopeParams.set('branch_id', String(branchId));
      if (emissionPointId) scopeParams.set('emission_point_id', String(emissionPointId));
      const scopeQuery = scopeParams.toString();
      const response = await fetchWithAuth(
        `/ordenes/credit-vouchers/validate${scopeQuery ? `?${scopeQuery}` : ''}`,
        {
        method: 'POST',
        body: JSON.stringify({
          code,
          order_id: orderId,
          sale_total: saleTotal,
          discount_amount: discountAmount,
          customer_id: invoiceCustomer.customerId || null,
          customer_document_number: invoiceCustomer.documentNumber
        })
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo validar el voucher');
      const currentCustomer = currentCustomerRef.current;
      if (
        currentCustomer.customerId !== invoiceCustomer.customerId ||
        currentCustomer.documentNumber !== invoiceCustomer.documentNumber ||
        currentCustomer.name !== invoiceCustomer.name
      ) {
        throw new Error('Los datos del cliente cambiaron durante la validación. Vuelva a validar el voucher.');
      }
      setVoucher(data);
      validatedCustomer.current = invoiceCustomer;
      idempotencyKey.current = createIdempotencyKey();
      setRemainderMethod('');
      setCashReceived('');
      setCardReference('');
      setTransferReference('');
    } catch (requestError) {
      setVoucher(null);
      idempotencyKey.current = null;
      validatedCustomer.current = null;
      setError(requestError.message);
    } finally {
      setValidating(false);
    }
  };

  const handlePay = async () => {
    if (!voucher || !idempotencyKey.current) return;
    const currentCustomer = currentCustomerRef.current;
    if (
      !validatedCustomer.current ||
      currentCustomer.customerId !== validatedCustomer.current.customerId ||
      currentCustomer.documentNumber !== validatedCustomer.current.documentNumber ||
      currentCustomer.name !== validatedCustomer.current.name
    ) {
      setVoucher(null);
      idempotencyKey.current = null;
      validatedCustomer.current = null;
      setError('Los datos del cliente cambiaron. Valide nuevamente el voucher para la factura actual.');
      return;
    }
    if (remainder > 0 && !remainderMethod) {
      setError('Seleccione cómo pagar el restante');
      return;
    }
    if (remainderMethod === 'cash' && Number(cashReceived) < remainder) {
      setError(`Monto insuficiente. Faltan ${fmt(remainder - Number(cashReceived || 0))}`);
      return;
    }
    if (remainderMethod === 'card' && !cardReference.trim()) {
      setError('Ingrese la referencia de la tarjeta');
      return;
    }
    if (remainderMethod === 'transfer' && !transferReference.trim()) {
      setError('Ingrese la referencia de la transferencia');
      return;
    }
    setError('');
    const succeeded = await onPay({
      code,
      voucherAmount: Number(voucher.amount),
      remainder,
      remainderMethod,
      cashReceived: Number(cashReceived || 0),
      cardReference,
      transferReference,
      idempotencyKey: idempotencyKey.current,
      voucherNumber: voucher.id,
      customerName: voucher.customer_name || customerName
    });
    if (succeeded) {
      setCode('');
      setVoucher(null);
      idempotencyKey.current = null;
      validatedCustomer.current = null;
    }
  };

  return (
    <section className="pos-credit-voucher-payment" aria-label="Pago con VOUCHER NC">
      <header className="pos-credit-voucher-heading">
        <span className="pos-credit-voucher-heading-icon"><CreditCard size={16} /></span>
        <h3>VOUCHER NC</h3>
      </header>
      <div className="pos-credit-voucher-controls">
        <label className="pos-credit-voucher-code-field">
          <span>Código de seguridad</span>
          <Input
            className="pos-credit-voucher-code-input"
            size="sm"
            aria-label="Código de seguridad del voucher"
            value={code}
            placeholder="Ej.: A1B2C3"
            maxLength={32}
            onChange={value => {
              setCode(value);
              setVoucher(null);
              setError('');
              idempotencyKey.current = null;
            }}
            autoComplete="off"
            disabled={validating || printLoading}
          />
        </label>
        <ButtonGroup className="pos-credit-voucher-actions">
          <IconTextButton
            variant="success"
            size="sm"
            icon={voucher ? <Check size={14} /> : null}
            onClick={voucher ? handlePay : handleValidate}
            disabled={validating || printLoading}
            loading={validating || Boolean(voucher && printLoading)}
          >
            {voucher ? 'COBRAR' : 'Validar'}
          </IconTextButton>
          <IconTextButton
            variant=""
            size="sm"
            icon={<X size={12} />}
            onClick={onCancel}
          >
            Cancelar
          </IconTextButton>
        </ButtonGroup>
      </div>

      {error && <div className="pos-credit-voucher-error" role="alert">{error}</div>}

      {voucher && (
        <div className="pos-credit-voucher-details">
          <div className="pos-credit-voucher-summary">
            <div>
              <span>Aplicado</span>
              <strong>{fmt(voucher.amount)}</strong>
            </div>
            <div>
              <span>Restante</span>
              <strong>{fmt(remainder)}</strong>
            </div>
          </div>

          {remainder > 0 && (
            <div className="pos-credit-voucher-remainder">
              <div className="pos-credit-voucher-remainder-heading">
                Saldo pendiente: <strong>{fmt(remainder)}</strong>
              </div>
              <div className="pos-credit-voucher-remainder-methods">
                {[
                  ['cash', 'Efectivo'],
                  ['card', 'Tarjeta'],
                  ['transfer', 'Transferencia']
                ].map(([method, label]) => (
                  <IconTextButton
                    key={method}
                    variant={remainderMethod === method ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setRemainderMethod(method)}
                    outline={remainderMethod !== method}
                  >
                    {label}
                  </IconTextButton>
                ))}
              </div>
              {remainderMethod === 'cash' && (
                <label className="pos-credit-voucher-remainder-field">
                  Efectivo recibido
                  <Input
                    aria-label="Efectivo recibido para el restante"
                    type="number"
                    min="0"
                    step="0.01"
                    size="sm"
                    value={cashReceived}
                    onChange={setCashReceived}
                  />
                  {Number(cashReceived) > remainder && (
                    <small>Cambio: {fmt(Number(cashReceived) - remainder)}</small>
                  )}
                </label>
              )}
              {(remainderMethod === 'card' || remainderMethod === 'transfer') && (
                <label className="pos-credit-voucher-remainder-field">
                  Referencia de {remainderMethod === 'card' ? 'tarjeta' : 'transferencia'}
                  <Input
                    aria-label={`Referencia de ${remainderMethod === 'card' ? 'tarjeta' : 'transferencia'}`}
                    value={remainderMethod === 'card' ? cardReference : transferReference}
                    onChange={remainderMethod === 'card' ? setCardReference : setTransferReference}
                    size="sm"
                  />
                </label>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
