// pages/Inventory/PurchaseReceipts.jsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import {
  FiPlus,
  FiTrash2,
  FiRefreshCw,
  FiX,
  FiTruck,
  FiPackage,
  FiAlertCircle,
  FiEye,
  FiCheck,
  FiArrowLeft,
  FiDollarSign,
  FiPrinter,
  FiSearch
} from 'react-icons/fi';

import PageTemplate from '../../components/PageTemplate';
import Table from '../../components/General/Table';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import Modal from '../../components/General/Modal';
import CustomCombobox from '../../components/General/CustomCombobox';
import '../../styles/General/Components/FilterToolbarLabels.css';

import { fetchWithAuth } from '../../config/api';
import { useAlert } from '../../components/ConfirmContext';
import { useConfirm } from '../../context/ConfirmContext';
import { usePrinterService } from '../../services/usePrinterService';
import { usePrintPermission } from '../../hooks/usePrintPermission';
import TableSkeleton from '../../components/General/TableSkeleton';
import { formatCentsInput } from '../../utils/amountInput';
import { normalizeDecimalInput, parseDecimalInput } from '../../utils/decimalInput';
import TreasuryPaymentSourceSelector from './treasury/TreasuryPaymentSourceSelector';
import './SuppliersReceiving.css';


// ============================================================
// HELPERS
// ============================================================

const money = (value) => {
  const number = Number(value || 0);
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD'
  }).format(number);
};

const unitCostMoney = (value) => {
  const number = Number(value || 0);
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 5
  }).format(number);
};

function getOperatorUser() {
  try {
    return JSON.parse(localStorage.getItem('idonUser') || '{}');
  } catch {
    return {};
  }
}

// ─── Componente de selector de fechas personalizadas ─────────
function DateRangePicker({ startDate, endDate, onApply, onClose }) {
  const [localStart, setLocalStart] = useState(startDate || '');
  const [localEnd, setLocalEnd] = useState(endDate || '');

  const handleApply = () => {
    if (localStart && localEnd) {
      onApply(localStart, localEnd);
    }
  };

  return (
    <div className="report-date-range-picker">
      <div className="report-date-range-inputs">
        <input
          type="date"
          value={localStart}
          onChange={(e) => setLocalStart(e.target.value)}
          placeholder="Fecha inicial"
        />
        <span>a</span>
        <input
          type="date"
          value={localEnd}
          onChange={(e) => setLocalEnd(e.target.value)}
          placeholder="Fecha final"
        />
      </div>
      <div className="report-date-range-actions">
        <button onClick={onClose} className="report-btn-cancel">Cancelar</button>
        <button onClick={handleApply} className="report-btn-apply" disabled={!localStart || !localEnd}>
          Aplicar
        </button>
      </div>
    </div>
  );
}

// ============================================================
// MODAL DE PAGO DE RECEPCIÓN (PARA PAGAR DESDE EL LISTADO)
// ============================================================

function PaymentModal({ receipt, branches, onClose, onConfirm, saving }) {
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [reference, setReference] = useState('');
  const [paymentSource, setPaymentSource] = useState({
    scope: 'business',
    branchId: '',
    boxId: '',
  });
  const [sourceValid, setSourceValid] = useState(false);
  const [idempotencyKey] = useState(
    () => `receipt-${receipt?.id || 'payment'}-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (receipt) {
      setPaymentAmount(String(receipt.pending_balance ?? receipt.total ?? 0));
    }
  }, [receipt]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!paymentAmount || parseFloat(paymentAmount) <= 0) {
      setError('El monto debe ser mayor a 0');
      return;
    }
    if (parseFloat(paymentAmount) > Number(receipt?.pending_balance ?? receipt?.total ?? 0)) {
      setError('El monto no puede superar el saldo pendiente de la recepción');
      return;
    }
    if (!sourceValid) {
      setError('Seleccione una caja central válida y verifique el saldo del método');
      return;
    }
    if ((paymentMethod === 'card' || paymentMethod === 'transfer') && !reference) {
      setError('Ingrese el número de referencia');
      return;
    }
    onConfirm({
      paymentMethod,
      amount: parseFloat(paymentAmount),
      reference: reference || null,
      paymentSource,
      idempotencyKey
    });
  };

  const paymentOptions = [
    { value: 'cash', label: 'Efectivo' },
    { value: 'card', label: 'Tarjeta' },
    { value: 'transfer', label: 'Transferencia' },
    { value: 'other', label: 'Otro' },
  ];

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title="Pagar Recepción de Mercadería"
      size="sm"
      footer={
        <>
          {error && (
            <div className="modal-error-text">
              <FiAlertCircle size={16} /> {error}
            </div>
          )}
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="md"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="md"
              icon={<FiCheck size={14} />}
              onClick={handleSubmit}
              disabled={saving || !paymentAmount}
              loading={saving}
            >
              {saving ? 'Procesando...' : 'Pagar'}
            </IconTextButton>
          </ButtonGroup>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
            Saldo pendiente
          </label>
          <Input
            min="0"
            value={paymentAmount}
            onChange={setPaymentAmount}
            size="md"
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
            Método de pago *
          </label>
          <CustomCombobox forceDropup={false}
            options={paymentOptions}
            value={paymentMethod}
            onChange={setPaymentMethod}
            placeholder="Seleccionar método..."
            filterable={false}
            size="sm"
          />
        </div>

        {(paymentMethod === 'card' || paymentMethod === 'transfer') && (
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
              Número de referencia *
            </label>
            <Input
              type="text"
              value={reference}
              onChange={setReference}
              placeholder={paymentMethod === 'card' ? 'Número de autorización' : 'Número de transferencia'}
              size="md"
            />
          </div>
        )}

        <TreasuryPaymentSourceSelector
          branches={branches}
          value={paymentSource}
          onChange={setPaymentSource}
          onValidityChange={setSourceValid}
          paymentMethod={paymentMethod}
          amount={paymentAmount}
          disabled={saving}
        />

        <div style={{
          padding: '10px 14px',
          borderRadius: 'var(--radius-standard)',
          background: 'var(--info-bg, rgba(59, 130, 246, 0.08))',
          color: 'var(--info, #3b82f6)',
          fontSize: '12px',
          border: '1px solid rgba(59, 130, 246, 0.2)',
        }}>
          El pago se registra contra la cuenta por pagar vinculada a esta recepción.
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// MODAL DE OPCIONES DE PAGO - CON TABS POR PROVEEDOR
// ============================================================

function PaymentOptionsModal({ 
  isOpen, 
  onClose, 
  onComplete,
  onConfirm, 
  supplierGroups,
  receiptNumber,
  saving,
  branches = []
}) {
  const [activeSupplierIndex, setActiveSupplierIndex] = useState(0);
  const [supplierData, setSupplierData] = useState({});
  const [paymentSource, setPaymentSource] = useState({
    scope: 'business',
    branchId: '',
    boxId: '',
  });
  const [sourceValid, setSourceValid] = useState(false);
  const [error, setError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Obtener el proveedor activo
  const activeSupplier = supplierGroups && supplierGroups.length > 0 
    ? supplierGroups[activeSupplierIndex] 
    : null;
  
  const total = activeSupplier?.total || 0;
  const supplierName = activeSupplier?.supplier_name || '';
  const supplierId = activeSupplier?.supplier_id || '';

  const getPaymentState = (rawAbono, totalAmount) => {
    const rawValue = String(rawAbono ?? '').trim();
    const abono = rawValue === '' ? Number(totalAmount) || 0 : parseFloat(rawValue) || 0;
    const isFull = rawValue === '' || abono === Number(totalAmount);

    return { abono, isFull };
  };

  const formatAbonoInput = (value) => {
    const rawValue = String(value ?? '');
    const digits = rawValue.replace(/\D/g, '');
    if (rawValue.trim() && digits && /^0+$/.test(digits)) return '0.00';
    return formatCentsInput(value);
  };

  // Obtener los datos del proveedor activo
  const getSupplierFields = (id) => {
    if (!id) return { invoiceNumber: '', abonoAmount: '', dueDate: '', paymentMethod: 'cash', paymentReference: '' };
    return supplierData[id] || { 
      invoiceNumber: '', 
      abonoAmount: '', 
      dueDate: new Date().toISOString().split('T')[0],
      paymentMethod: 'cash',
      paymentReference: '',
    };
  };

  // Actualizar datos de un proveedor específico
  const updateSupplierField = (id, field, value) => {
    setSupplierData(prev => {
      const fields = {
        ...(prev[id] || {
          invoiceNumber: '', 
          abonoAmount: '', 
          dueDate: new Date().toISOString().split('T')[0],
          paymentMethod: 'cash',
          paymentReference: '',
        }),
        [field]: value
      };
      if (field === 'paymentMethod' && !['card', 'transfer'].includes(value)) {
        fields.paymentReference = '';
      }
      return { ...prev, [id]: fields };
    });
  };

  // Inicializar datos para todos los proveedores al abrir
  React.useEffect(() => {
    if (isOpen && supplierGroups?.length > 0) {
      const initialData = {};
      const today = new Date().toISOString().split('T')[0];
      
      supplierGroups.forEach(group => {
        initialData[group.supplier_id] = {
          invoiceNumber: '',
          abonoAmount: '',
          dueDate: today,
          paymentMethod: 'cash',
          paymentReference: '',
        };
      });
      
      setSupplierData(initialData);
      setActiveSupplierIndex(0);
      setPaymentSource({ scope: 'business', branchId: '', boxId: '' });
      setSourceValid(false);
      setError('');
      setIsProcessing(false);
    }
  }, [isOpen, supplierGroups]);

  // Manejar confirmación del proveedor actual
  const handleConfirm = () => {
    if (!activeSupplier) return;
    if (isProcessing) return;
    
    const supplierId = activeSupplier.supplier_id;
    const fields = getSupplierFields(supplierId);
    const paymentMethod = fields.paymentMethod || 'cash';
    
    const totalValue = Number(total) || 0;
    const { abono: abonoValue, isFull: isFullPayment } = getPaymentState(
      fields.abonoAmount,
      totalValue
    );
    const paymentReference = abonoValue > 0 && ['card', 'transfer'].includes(paymentMethod)
      ? fields.paymentReference || null
      : null;

    // Validar N° Factura (obligatorio)
    if (!fields.invoiceNumber.trim()) {
      setError('Ingresa el número de factura');
      return;
    }

    // Validar que el abono no sea mayor al total
    if (abonoValue < 0) {
      setError('El abono no puede ser negativo');
      return;
    }

    if (abonoValue > totalValue) {
      setError(`El abono no puede ser mayor al total (${money(totalValue)})`);
      return;
    }
    if (abonoValue > 0 && !sourceValid) {
      setError('Seleccione una caja central válida y verifique el saldo del método');
      return;
    }

    // Pago parcial - se requiere fecha de vencimiento
    if (!isFullPayment && !fields.dueDate) {
      setError('Selecciona la fecha de vencimiento');
      return;
    }

    // Marcar como procesando para evitar doble click
    setIsProcessing(true);

    const isLastSupplier = activeSupplierIndex === supplierGroups.length - 1;
    if (!isLastSupplier) {
      setActiveSupplierIndex(index => index + 1);
      setError('');
      setIsProcessing(false);
      return;
    }

    const confirmData = {
      supplierGroups: supplierGroups,
      activeSupplierIndex: activeSupplierIndex,
      paymentOption: isFullPayment ? 'pay_now' : 'pay_later',
      paymentMethod,
      paymentReference,
      amount: totalValue,
      invoiceNumber: fields.invoiceNumber.trim(),
      dueDate: isFullPayment ? null : (fields.dueDate || null),
      isPartial: !isFullPayment && abonoValue > 0 && abonoValue < totalValue,
      abonoAmount: isFullPayment ? totalValue : abonoValue,
      totalAmount: totalValue,
      supplier_id: supplierId,
      supplier_name: supplierName,
      isFullPayment: isFullPayment,
      allSupplierData: supplierData,
      paymentSource
    };

    // La recepción se guarda una sola vez, con la configuración de todos los proveedores.
    onConfirm(confirmData, (success) => {
      setIsProcessing(false);
      
      if (success) {
        onComplete();
      }
    });
  };

  // Obtener datos del proveedor activo para renderizar
  const activeFields = getSupplierFields(supplierId);
  const totalValue = Number(total) || 0;
  const { abono: abonoValue, isFull: isFullPayment } = getPaymentState(
    activeFields.abonoAmount,
    totalValue
  );
  const remainingBalance = totalValue - abonoValue;
  const showDueDate = !isFullPayment;
  const activePaymentMethod = activeFields.paymentMethod || 'cash';
  const showPaymentReference = abonoValue > 0 &&
    ['card', 'transfer'].includes(activePaymentMethod);
  const plannedPaymentsByMethod = (supplierGroups || []).reduce((totals, group) => {
    const fields = getSupplierFields(group.supplier_id);
    const planned = getPaymentState(fields.abonoAmount, group.total).abono;
    const method = fields.paymentMethod || 'cash';
    totals[method] = (totals[method] || 0) + planned;
    return totals;
  }, {});
  const paymentSourceLabel = paymentSource.scope === 'branch'
    ? branches.find(item => String(item.id) === String(paymentSource.branchId))?.name ||
      `Sucursal ${paymentSource.branchId}`
    : 'BUSINESS';

  // Si no hay proveedores, no renderizar
  if (!supplierGroups || supplierGroups.length === 0) {
    return null;
  }

  const isLast = activeSupplierIndex === supplierGroups.length - 1;
  const totalSuppliers = supplierGroups.length;

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={isOpen}
      onClose={onClose}
      title={receiptNumber
        ? `Finalizar recepción: ${receiptNumber}`
        : 'Finalizar recepción'}
      size="md"
      footer={
        <>
          {error && (
            <div className="modal-error-text">
              <FiAlertCircle size={16} /> {error}
            </div>
          )}
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            width: '100%'
          }}>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              {totalSuppliers > 1 && (
                <span>
                  Proveedor {activeSupplierIndex + 1} de {totalSuppliers}
                  {isProcessing && ' Procesando...'}
                </span>
              )}
            </div>
            <ButtonGroup>
              <IconTextButton
                variant=""
                size="sm"
                onClick={onClose}
                disabled={saving || isProcessing}
              >
                Cancelar
              </IconTextButton>
              <IconTextButton
                variant="success"
                size="sm"
                icon={<FiCheck size={14} />}
                onClick={handleConfirm}
                disabled={saving || isProcessing || !activeFields.invoiceNumber.trim()}
                loading={saving || isProcessing}
              >
                {saving || isProcessing 
                  ? 'Procesando...' 
                  : isLast
                    ? `Finalizar (${activeSupplierIndex + 1}/${totalSuppliers})`
                    : `Confirmar y continuar (${activeSupplierIndex + 1}/${totalSuppliers})`
                }
              </IconTextButton>
            </ButtonGroup>
          </div>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Tabs de proveedores */}
        {supplierGroups.length > 1 && (
          <div style={{ 
            display: 'flex', 
            gap: '8px', 
            borderBottom: '1px solid var(--border, #e9ecef)',
            paddingBottom: '8px',
            flexWrap: 'wrap'
          }}>
            {supplierGroups.map((group, index) => {
              const groupFields = getSupplierFields(group.supplier_id);
              const hasInvoice = groupFields.invoiceNumber?.trim()?.length > 0;
              const hasAbono = parseFloat(groupFields.abonoAmount) > 0;
              const isActive = activeSupplierIndex === index;
              const isCompleted = hasInvoice; // Ya tiene factura, está completado
              
              return (
                <button
                  key={group.supplier_id}
                  onClick={() => {
                    if (!isProcessing) {
                      setActiveSupplierIndex(index);
                      setError('');
                    }
                  }}
                  style={{
                    padding: '5px 10px',
                    borderRadius: 'var(--radius-standard)',
                    border: isActive 
                      ? '2px solid var(--primary, #2563eb)' 
                      : isCompleted
                        ? '2px solid var(--success, #28a745)'
                        : '1px solid var(--border, #e9ecef)',
                    background: isActive 
                      ? 'var(--primary-bg, rgba(37, 99, 235, 0.08))' 
                      : isCompleted
                        ? 'var(--success-bg, rgba(40, 167, 69, 0.08))'
                        : 'var(--bg-white, #fff)',
                    cursor: isProcessing ? 'default' : 'pointer',
                    fontSize: '11px',
                    fontWeight: isActive ? '600' : '400',
                    color: isActive 
                      ? 'var(--primary, #2563eb)' 
                      : isCompleted
                        ? 'var(--success, #28a745)'
                        : 'var(--text-secondary, #6c757d)',
                    transition: 'all 0.2s',
                    position: 'relative',
                    opacity: isProcessing && !isActive ? 0.5 : 1
                  }}
                  disabled={isProcessing && !isActive}
                >
                  {isCompleted && <span style={{ marginRight: '4px' }}>✅</span>}
                  {group.supplier_name}
                  <span style={{ 
                    marginLeft: '6px', 
                    fontSize: '11px',
                    color: isActive ? 'var(--primary, #2563eb)' : 'var(--text-secondary, #6c757d)'
                  }}>
                    ({money(group.total)})
                  </span>
                  
                  {/* Indicador visual de que el proveedor tiene datos configurados */}
                  {(hasInvoice || hasAbono) && !isActive && (
                    <span style={{
                      position: 'absolute',
                      top: '-4px',
                      right: '-4px',
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: hasInvoice ? 'var(--success, #28a745)' : 'var(--warning, #ffc107)',
                      border: '2px solid var(--bg-white, #fff)'
                    }} />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Información de la recepción */}
        <div style={{
          padding: '10px 12px',
          borderRadius: 'var(--radius-standard)',
          background: 'var(--bg-secondary, #f8f9fa)',
          border: '1px solid var(--border, #e9ecef)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4, fontSize: 12 }}>
            <span style={{ fontWeight: 600 }}>Proveedor:</span>
            <span style={{ fontWeight: 600, textAlign: 'right' }}>{supplierName}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', fontSize: 12 }}>
            <span style={{ fontWeight: 600 }}>Total a pagar:</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--success, #28a745)' }}>
              {money(totalValue)}
            </span>
          </div>
        </div>

        {/* Campos de ingreso - USANDO DATOS DEL PROVEEDOR ACTIVO */}
        <div style={{
          padding: '10px 12px',
          borderRadius: 'var(--radius-standard)',
          background: 'var(--bg-secondary, #f8f9fa)',
          border: '1px solid var(--border, #e9ecef)'
        }}>
          <div className="supplier-receiving-invoice-total-row">
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>
                N° Factura *
              </label>
              <Input
                type="text"
                value={activeFields.invoiceNumber}
                onChange={(value) => updateSupplierField(supplierId, 'invoiceNumber', value)}
                placeholder="Número de factura"
                size="sm"
                required
                disabled={isProcessing}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>
                Monto Total
              </label>
              <Input
                type="text"
                value={money(totalValue)}
                disabled
                size="sm"
              />
            </div>
          </div>

          <div className={`supplier-receiving-payment-row ${
            abonoValue > 0
              ? showPaymentReference
                ? 'supplier-receiving-payment-row--three-columns'
                : 'supplier-receiving-payment-row--two-columns'
              : 'supplier-receiving-payment-row--one-column'
          }`}>
            {abonoValue > 0 && (
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>
                  Método de pago *
                </label>
                <CustomCombobox
                  options={[
                    { value: 'cash', label: 'Efectivo' },
                    { value: 'card', label: 'Tarjeta' },
                    { value: 'transfer', label: 'Transferencia' },
                    { value: 'other', label: 'Otro' },
                  ]}
                  value={activePaymentMethod}
                  onChange={value => updateSupplierField(supplierId, 'paymentMethod', value)}
                  ariaLabel="Método de pago"
                  disabled={isProcessing}
                  forceDropup={false}
                  filterable={false}
                  size="sm"
                  className="compact-page-filter"
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>
                Abono (opcional)
              </label>
              <Input
                type="money"
                inputMode="numeric"
                value={formatAbonoInput(activeFields.abonoAmount)}
                onChange={(value) => {
                  updateSupplierField(supplierId, 'abonoAmount', formatAbonoInput(value));
                  setError('');
                }}
                placeholder="0.00"
                size="sm"
                disabled={isProcessing}
              />
              {!isFullPayment && (
                <div style={{ marginTop: 3, fontSize: 10, color: 'var(--text-secondary)' }}>
                  Saldo pendiente: <strong>{money(remainingBalance)}</strong>
                </div>
              )}
            </div>

            {showPaymentReference && (
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>
                  Referencia
                </label>
                <Input
                  value={activeFields.paymentReference || ''}
                  onChange={value => updateSupplierField(supplierId, 'paymentReference', value)}
                  placeholder="Referencia del pago"
                  size="sm"
                  disabled={isProcessing}
                />
              </div>
            )}
          </div>

          {showDueDate && (
            <div className="supplier-receiving-due-date">
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, marginBottom: 3 }}>
                Fecha de vencimiento *
              </label>
              <Input
                type="date"
                value={activeFields.dueDate}
                onChange={(value) => updateSupplierField(supplierId, 'dueDate', value)}
                size="sm"
                disabled={isProcessing}
              />
            </div>
          )}

          {abonoValue > 0 && (
            <TreasuryPaymentSourceSelector
              branches={branches}
              value={paymentSource}
              onChange={setPaymentSource}
              onValidityChange={setSourceValid}
              paymentMethod={activeFields.paymentMethod || 'cash'}
              amount={plannedPaymentsByMethod[activeFields.paymentMethod || 'cash'] || 0}
              disabled={isProcessing}
            />
          )}

          {/* Mensaje de confirmación */}
          <div style={{
            marginTop: '8px',
            padding: '8px 10px',
            borderRadius: '8px',
            background: isFullPayment
              ? 'var(--success-bg, rgba(40, 167, 69, 0.08))' 
              : 'var(--warning-bg, rgba(255, 193, 7, 0.08))',
            border: isFullPayment
              ? '1px solid rgba(5, 150, 105, 0.28)'
              : '1px solid rgba(217, 119, 6, 0.3)',
            fontSize: '12px',
            fontWeight: 500,
            lineHeight: 1.4,
            color: isFullPayment
              ? 'var(--success-dark, #047857)'
              : 'var(--warning-dark, #b45309)'
          }}>
            {isFullPayment ? (
              `Se registrará el pago total en la caja central ${paymentSourceLabel}.`
            ) : (
              `El abono se registrará en caja central ${paymentSourceLabel}; se creará cuenta por pagar con saldo pendiente de ${money(remainingBalance)}`
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// OPCIONES DE FILTRO
// ============================================================

const dateFilterOptions = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Este trimestre' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
];

const statusFilterOptions = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'completed', label: 'Completada' },
  { value: 'draft', label: 'Borrador' },
  { value: 'paid', label: 'Pagada' },
];

// ============================================================
// MODAL - NUEVA RECEPCIÓN CON FLUJO DE DOS PASOS
// ============================================================

function ReceiptModal({
  onClose,
  pendingOrders,
  suppliers: allSuppliers,
  branches = [],
  onSave,
  saving,
  initialOrderId
}) {
  const alert = useAlert();
  const confirm = useConfirm();

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderItems, setOrderItems] = useState([]);
  const [receiptItems, setReceiptItems] = useState([]);
  const [notes, setNotes] = useState('');
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState('');
  const [orderType, setOrderType] = useState(null);
  const [productSuppliers, setProductSuppliers] = useState({});
  const [showGroupedView, setShowGroupedView] = useState(false);
  const [groupedBySupplier, setGroupedBySupplier] = useState({});
  const [showPaymentOptions, setShowPaymentOptions] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [allSupplierGroups, setAllSupplierGroups] = useState([]);

  const orderOptions = useMemo(() => {
    return pendingOrders.map(order => ({
      value: order.id,
      label: `${order.order_number}`
    }));
  }, [pendingOrders]);

  const loadOrderItems = useCallback(async (orderId) => {
    if (!orderId) {
      setOrderItems([]);
      setReceiptItems([]);
      setProductSuppliers({});
      setOrderType(null);
      setShowGroupedView(false);
      setGroupedBySupplier({});
      return;
    }

    setLoadingItems(true);
    setError('');

    try {
      const response = await fetchWithAuth(`/purchase-orders/${orderId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Error al cargar la orden');
      }

      setSelectedOrder(data.order);
      setOrderType(data.order.order_type);
      setOrderItems(data.items || []);
      setShowGroupedView(false);
      setGroupedBySupplier({});

      const suppliersMap = {};
      const items = data.items || [];

      for (const item of items) {
        let productIdForSupplier = item.product_id;
        
        if (data.order.order_type === 'MANUFACTURED' && item.raw_material_id) {
          productIdForSupplier = item.raw_material_id;
        }

        if (productIdForSupplier) {
          try {
            let endpoint;
            if (data.order.order_type === 'MANUFACTURED') {
              endpoint = `/purchase-receipts/suppliers/raw-material/${productIdForSupplier}`;
            } else {
              endpoint = `/purchase-receipts/suppliers/${productIdForSupplier}`;
            }
            const supResponse = await fetchWithAuth(endpoint);
            const supData = await supResponse.json();
            
            if (supResponse.ok && Array.isArray(supData)) {
              suppliersMap[item.id] = supData.map(s => ({
                ...s,
                has_history: s.has_history !== undefined ? s.has_history : false
              }));
            } else {
              suppliersMap[item.id] = allSuppliers
                .filter(s => s.is_active !== false)
                .map(s => ({
                  ...s,
                  has_history: false,
                  last_unit_cost: null,
                  total_orders: 0
                }));
            }
          } catch (err) {
            suppliersMap[item.id] = allSuppliers
              .filter(s => s.is_active !== false)
              .map(s => ({
                ...s,
                has_history: false,
                last_unit_cost: null,
                total_orders: 0
              }));
          }
        } else {
          suppliersMap[item.id] = allSuppliers
            .filter(s => s.is_active !== false)
            .map(s => ({
              ...s,
              has_history: false,
              last_unit_cost: null,
              total_orders: 0
            }));
        }
      }

      setProductSuppliers(suppliersMap);

      const initialItems = items
        .filter(item => item.quantity > (item.received_qty || 0))
        .map(item => {
          const pendingQty = Number(item.quantity) - Number(item.received_qty || 0);
          
          return {
            tempId: crypto.randomUUID(),
            purchase_order_item_id: item.id,
            product_id: data.order.order_type === 'MANUFACTURED' ? item.raw_material_id : item.product_id,
            product_name: item.product_name,
            product_code: item.product_code || item.raw_material_code,
            barcode: item.barcode,
            quantity: pendingQty,
            unit_cost: 0,
            line_total: 0,
            supplier_id: '',
            notes: ''
          };
        });

      setReceiptItems(initialItems);

    } catch (error) {
      setError(error.message);
      await alert.error(error.message);
    } finally {
      setLoadingItems(false);
    }
  }, [allSuppliers, alert]);

  const loadOrderItemsRef = useRef(loadOrderItems);
  const initialOrderLoadedRef = useRef('');
  useEffect(() => {
    loadOrderItemsRef.current = loadOrderItems;
  }, [loadOrderItems]);

  useEffect(() => {
    if (initialOrderId && initialOrderLoadedRef.current !== initialOrderId) {
      initialOrderLoadedRef.current = initialOrderId;
      loadOrderItemsRef.current(initialOrderId);
    }
  }, [initialOrderId]);

  const handleOrderSelect = (value) => {
    setSelectedOrder(null);
    setOrderItems([]);
    setReceiptItems([]);
    setProductSuppliers({});
    setOrderType(null);
    setShowGroupedView(false);
    setGroupedBySupplier({});
    setError('');

    if (value) {
      loadOrderItems(value);
    }
  };

  const updateReceiptItem = (tempId, field, value) => {
    setReceiptItems(current =>
      current.map(item => {
        if (item.tempId !== tempId) return item;

        const updated = { ...item, [field]: value };

        if (field === 'quantity' || field === 'unit_cost') {
          const qty = Number(updated.quantity || 0);
          const cost = parseDecimalInput(updated.unit_cost) ?? 0;
          updated.line_total = Math.round((qty * cost + Number.EPSILON) * 100) / 100;
        }

        return updated;
      })
    );
  };

  const removeReceiptItem = (tempId) => {
    setReceiptItems(current =>
      current.filter(item => item.tempId !== tempId)
    );
  };

  const handleSupplierChange = (tempId, supplierId, purchaseOrderItemId) => {
    updateReceiptItem(tempId, 'supplier_id', supplierId);
    
    const suppliers = productSuppliers[purchaseOrderItemId] || [];
    const selected = suppliers.find(s => s.id === supplierId);
    
    if (selected && selected.last_unit_cost && selected.has_history === true) {
      updateReceiptItem(tempId, 'unit_cost', Number(selected.last_unit_cost));
    } else {
      updateReceiptItem(tempId, 'unit_cost', 0);
    }
  };

  const getSupplierOptions = (orderItemId) => {
    const suppliersList = productSuppliers[orderItemId] || [];
    
    let suppliers = suppliersList;
    if (suppliersList.length === 0) {
      suppliers = allSuppliers.filter(s => s.is_active !== false);
    }
    
    const options = [
      { value: '', label: 'Seleccionar proveedor...' }
    ];
    
    const sortedSuppliers = [...suppliers].sort((a, b) => {
      if (a.has_history && !b.has_history) return -1;
      if (!a.has_history && b.has_history) return 1;
      return 0;
    });
    
    sortedSuppliers.forEach(sup => {
      let label = sup.name;
      
      if (sup.has_history && sup.last_unit_cost) {
        label += ` (Último: ${unitCostMoney(sup.last_unit_cost)})`;
      } else if (sup.has_history === false) {
        label += ` (Nuevo)`;
      }
      
      options.push({
        value: sup.id,
        label: label,
        meta: {
          has_history: sup.has_history,
          last_unit_cost: sup.last_unit_cost,
          total_orders: sup.total_orders
        }
      });
    });
    
    return options;
  };

  const getSupplierName = (supplierId) => {
    for (const key of Object.keys(productSuppliers)) {
      const found = productSuppliers[key].find(s => s.id === supplierId);
      if (found) return found.name;
    }
    const found = allSuppliers.find(s => s.id === supplierId);
    return found?.name || 'Proveedor';
  };

  const totals = useMemo(() => {
    const subtotal = receiptItems.reduce((sum, item) => {
      return sum + Number(item.line_total || 0);
    }, 0);

    const itemsWithSupplier = receiptItems.filter(item => item.supplier_id && item.supplier_id !== '').length;
    const totalItems = receiptItems.length;
    const itemsWithPrice = receiptItems.filter(
      item => (parseDecimalInput(item.unit_cost) ?? 0) > 0
    ).length;

    return {
      subtotal,
      total: subtotal,
      items: totalItems,
      itemsWithSupplier,
      itemsWithPrice
    };
  }, [receiptItems]);

  const validateBeforeGroup = () => {
    const itemsWithoutSupplier = receiptItems.filter(item => !item.supplier_id || item.supplier_id === '');
    if (itemsWithoutSupplier.length > 0) {
      const productNames = itemsWithoutSupplier.map(i => i.product_name).join(', ');
      alert.info(
        `Los siguientes productos no tienen proveedor asignado: ${productNames}.`,
        'Asignar Proveedor'
      );
      return false;
    }

    const invalidItems = receiptItems.filter(item => !item.quantity || item.quantity <= 0);
    if (invalidItems.length > 0) {
      alert.info(
        `Todos los items deben de tener cantidad mayor a 0.`,
        'Asignar Cantidad'
      );
      return false;
    }

    const itemsWithoutPrice = receiptItems.filter(
      item => (parseDecimalInput(item.unit_cost) ?? 0) <= 0
    );
    if (itemsWithoutPrice.length > 0) {
      const productNames = itemsWithoutPrice.map(i => i.product_name).join(', ');
      alert.error(`Los siguientes productos no tienen precio asignado o el precio es 0: ${productNames}`);
      return false;
    }

    return true;
  };

  const handleGroupBySupplier = () => {
    if (!validateBeforeGroup()) return;

    const groups = {};

    receiptItems.forEach(item => {
      const supplierId = item.supplier_id;
      
      if (!groups[supplierId]) {
        const supplierName = getSupplierName(supplierId);
        
        groups[supplierId] = {
          supplier_id: supplierId,
          supplier_name: supplierName,
          items: []
        };
      }
      
      groups[supplierId].items.push({ ...item });
    });

    setGroupedBySupplier(groups);
    setShowGroupedView(true);
  };

  const handleBackToAssignment = () => {
    setShowGroupedView(false);
    setGroupedBySupplier({});
  };

  const handleSubmit = async () => {
    if (!selectedOrder) {
      await alert.info(
        `Seleccionar una orden de compra.`,
        'Seleccionar Orden'
      );
      return;
    }

    const allItems = [];
    Object.values(groupedBySupplier).forEach(group => {
      group.items.forEach(item => {
        allItems.push({
          purchase_order_item_id: item.purchase_order_item_id,
          quantity: Number(item.quantity),
          unit_cost: parseDecimalInput(item.unit_cost) ?? 0,
          line_total: Number(item.line_total || 0),
          notes: item.notes || null
        });
      });
    });

    if (allItems.length === 0) {
      await alert.error(
        `No hay items para recibir.`,
        'Asignar items'
      );
      return;
    }

    const confirmed = await confirm.showConfirm({
      title: 'Confirmar recepción',
      message: `¿Estás seguro de recibir ${allItems.length} items de la orden ${selectedOrder.order_number} en la Bodega Central de la empresa?`,
      confirmText: 'Recibir mercadería',
      cancelText: 'Cancelar',
      danger: false,
    });

    if (!confirmed) return;

    // Preparar datos de proveedores para el modal
    const supplierGroups = Object.values(groupedBySupplier).map(group => ({
      supplier_id: group.supplier_id,
      supplier_name: group.supplier_name,
      total: group.items.reduce((sum, item) => sum + Number(item.line_total || 0), 0),
      items: group.items.map(item => ({
        purchase_order_item_id: item.purchase_order_item_id,
        quantity: Number(item.quantity),
        unit_cost: parseDecimalInput(item.unit_cost) ?? 0,
        line_total: Number(item.line_total || 0),
        notes: item.notes || null
      }))
    }));

    setAllSupplierGroups(supplierGroups);
    setShowPaymentOptions(true);
  };

  // ============================================================
  // handleConfirmPayment - MODIFICADO CON CALLBACK
  // ============================================================
  const handleConfirmPayment = async (paymentData, callback) => {
    setPaymentSaving(true);
    
    try {
      const { 
        paymentOption: selectedOption, 
        invoiceNumber: invNumber,
        dueDate: due,
        abonoAmount: abono,
        isPartial,
        isFullPayment,
        supplierGroups,
        activeSupplierIndex,
        supplier_name,
        allSupplierData,
        paymentSource
      } = paymentData;
      
      const activeGroup = supplierGroups[activeSupplierIndex];
      const activeTotal = activeGroup?.total || 0;
      
      // Construir supplier_groups con configuración por proveedor
      const supplierGroupsWithPayment = supplierGroups.map((group, index) => {
        const isActiveSupplier = index === activeSupplierIndex;
        const supplierFields = allSupplierData?.[group.supplier_id] || {};
        
        let effectiveInvoiceNumber;
        if (isActiveSupplier) {
          effectiveInvoiceNumber = invNumber || null;
        } else {
          effectiveInvoiceNumber = supplierFields.invoiceNumber || null;
        }
        
        const effectiveAbono = isActiveSupplier
          ? (isFullPayment ? group.total : (abono || 0))
          : (String(supplierFields.abonoAmount ?? '').trim() === ''
              ? Number(group.total) || 0
              : parseFloat(supplierFields.abonoAmount) || 0);
        
        const effectiveDueDate = isActiveSupplier
          ? (isFullPayment ? null : (due || null))
          : (supplierFields.dueDate || null);
        
        const effectiveIsFullPayment = isActiveSupplier
          ? isFullPayment
          : (String(supplierFields.abonoAmount ?? '').trim() === ''
              || effectiveAbono === group.total);
        
        const effectivePaymentOption = effectiveIsFullPayment ? 'pay_now' : 'pay_later';
        const effectivePaymentMethod = supplierFields.paymentMethod ||
          paymentData.paymentMethod ||
          'cash';
        
        return {
          supplier_id: group.supplier_id,
          items: group.items.map(item => ({
            purchase_order_item_id: item.purchase_order_item_id,
            quantity: Number(item.quantity),
            unit_cost: parseDecimalInput(item.unit_cost) ?? 0,
            line_total: Number(item.line_total || 0),
            notes: item.notes || null
          })),
          payment_option: effectivePaymentOption,
          payment_method: effectiveAbono > 0 ? effectivePaymentMethod : null,
          payment_reference: effectiveAbono > 0
            ? supplierFields.paymentReference || paymentData.paymentReference || null
            : null,
          invoice_number: effectiveInvoiceNumber,
          due_date: effectiveDueDate,
          abono_amount: effectiveIsFullPayment ? group.total : effectiveAbono,
          is_partial: !effectiveIsFullPayment && effectiveAbono > 0 && effectiveAbono < group.total
        };
      });

      const payload = {
        purchase_order_id: selectedOrder.id,
        notes: notes || null,
        supplier_groups: supplierGroupsWithPayment,
        payment_option: isFullPayment ? 'pay_now' : 'pay_later',
        payment_method: paymentData.paymentMethod || 'cash',
        payment_reference: paymentData.paymentReference || null,
        cash_central_box_id: paymentSource?.boxId || null,
        cash_central_scope: paymentSource?.boxId ? paymentSource.scope : null,
        branch_id: paymentSource?.scope === 'branch' && paymentSource.branchId
          ? Number(paymentSource.branchId)
          : null,
        invoice_number: invNumber || null,
        due_date: isFullPayment ? null : (due || null),
        abono_amount: isFullPayment ? 0 : (abono || 0),
        is_partial: !isFullPayment
      };
      
      // Guardar y esperar resultado
      await onSave(payload);
      
      // Mostrar mensaje según el tipo de pago
      if (isFullPayment) {
        await alert.success(
          `Pago registrado exitosamente para proveedor ${supplier_name}`,
          'Pago completado'
        );
      } else {
        await alert.success(
          `Cuenta por pagar creada exitosamente para proveedor ${supplier_name} (Saldo pendiente: ${money(activeTotal - abono)})`,
          'Cuenta creada'
        );
      }
      
      // Llamar al callback con éxito
      if (callback) {
        callback(true);
      }
      
    } catch (error) {
      console.error('Error en handleConfirmPayment:', error);
      await alert.error(error.message);
      
      // Llamar al callback con error
      if (callback) {
        callback(false);
      }
    } finally {
      setPaymentSaving(false);
    }
  };

  const renderReceiptItemsSkeleton = () => {
    const columnWidths = ['8%', '23%', '38%', '10%', '12%', '9%'];
    const skeletonBlock = (width, height) => ({
      width,
      height,
      borderRadius: 4,
      background: 'linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%)',
      backgroundSize: '200% 100%',
      animation: 'receiptItemsShimmer 1.4s ease-in-out infinite',
    });

    return (
      <div
        className="receipt-items-table-wrapper"
        role="status"
        aria-label="Cargando items de la orden"
        aria-busy="true"
        style={{ overflowX: 'hidden', minWidth: 0 }}
      >
        <style>{`
          @keyframes receiptItemsShimmer {
            from { background-position: 100% 0; }
            to { background-position: -100% 0; }
          }
        `}</style>
        <table
          style={{
            width: '100%',
            minWidth: 0,
            tableLayout: 'fixed',
            borderCollapse: 'collapse',
          }}
        >
          <colgroup>
            {columnWidths.map((width, index) => <col key={index} style={{ width }} />)}
          </colgroup>
          <thead>
            <tr>
              {columnWidths.map((_, index) => (
                <th key={index} style={{ padding: '4px', borderBottom: '1px solid var(--border-color)' }}>
                  <div style={skeletonBlock(index === 2 ? '82%' : '58%', 8)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 4 }, (_, rowIndex) => (
              <tr key={rowIndex}>
                {columnWidths.map((_, columnIndex) => (
                  <td
                    key={columnIndex}
                    style={{
                      height: 26,
                      padding: '3px 4px',
                      borderBottom: '1px solid var(--border-color-light)',
                    }}
                  >
                    <div
                      style={skeletonBlock(
                        ['58%', '62%', '92%', '68%', '72%', '50%'][columnIndex],
                        columnIndex === 2 || columnIndex === 3 || columnIndex === 4 ? 18 : 9
                      )}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderAssignmentTable = () => {
    const tableHeaderStyle = {
      padding: '3px 4px',
      fontSize: 9,
      lineHeight: 1.1,
      verticalAlign: 'middle',
      whiteSpace: 'nowrap',
    };
    const tableCellStyle = {
      padding: '2px 4px',
      fontSize: 10,
      lineHeight: 1.2,
      verticalAlign: 'middle',
    };

    return (
      <div className="receipt-items">
        <div
          className="receipt-items-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: '6px 8px',
          }}
        >
          <div
            className="receipt-items-heading"
            style={{ display: 'flex', alignItems: 'baseline', gap: 5, whiteSpace: 'nowrap' }}
          >
            <strong style={{ fontSize: 11 }}>Items a recibir de</strong>
            {selectedOrder && (
              <span style={{ fontSize: 10, whiteSpace: 'nowrap' }}>
                Orden #{selectedOrder.order_number} - {receiptItems.length} items pendientes
                {orderType && (
                  <span style={{ marginLeft: 3 }}>
                    ({orderType === 'COMMERCIAL' ? 'Comercial' : 'Manufacturado'})
                  </span>
                )}
              </span>
            )}
          </div>
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              marginTop: 0,
              color: 'var(--text-secondary)',
              fontSize: 10,
              whiteSpace: 'nowrap',
            }}
          >
            <FiPackage size={12} />
            Destino: Bodega Central.
          </div>
        </div>

        <div
          className="receipt-items-table-wrapper"
          style={{ overflowX: 'hidden', minWidth: 0 }}
        >
          <table
            className="receipt-items-table"
            style={{
              width: '100%',
              minWidth: 0,
              tableLayout: 'fixed',
              borderCollapse: 'collapse',
              fontSize: 10,
            }}
          >
            <colgroup>
              <col style={{ width: '8%' }} />
              <col style={{ width: '23%' }} />
              <col style={{ width: '38%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '9%' }} />
            </colgroup>
            <thead>
              <tr>
                <th className="receipt-col-center" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Código</th>
                <th style={{ ...tableHeaderStyle, textAlign: 'left' }}>Producto</th>
                <th className="receipt-col-center" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Proveedor *</th>
                <th className="receipt-col-center" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Cantidad</th>
                <th className="receipt-col-center" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Precio unit. *</th>
                <th className="receipt-col-center" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {receiptItems.map((item) => {
                const supplierOpts = getSupplierOptions(item.purchase_order_item_id);
                const hasSupplier = item.supplier_id && item.supplier_id !== '';

                return (
                  <tr key={item.tempId} className={!hasSupplier ? 'receipt-row-warning' : ''}>
                    <td className="receipt-col-center" style={tableCellStyle}>{item.product_code || '—'}</td>
                    <td style={tableCellStyle}>
                      <strong style={{ fontSize: 10, fontWeight: 600 }}>{item.product_name}</strong>
                    </td>
                    <td className="receipt-col-center" style={tableCellStyle}>
                      <CustomCombobox forceDropup={false}
                        key={`supplier-${item.tempId}`}
                        options={supplierOpts}
                        value={item.supplier_id || ''}
                        onChange={(value) => {
                          handleSupplierChange(item.tempId, value, item.purchase_order_item_id);
                        }}
                        placeholder="Seleccionar proveedor..."
                        filterable={true}
                        size="sm"
                      />
                      {hasSupplier && (
                        <div style={{ marginTop: 1, fontSize: 9, lineHeight: 1.1 }}>
                          {(() => {
                            const suppliers = productSuppliers[item.purchase_order_item_id] || [];
                            const selected = suppliers.find(s => s.id === item.supplier_id);
                            return selected?.has_history === false && (
                              <span style={{ color: 'var(--warning)' }}>
                                Nuevo proveedor - Ingresa precio
                              </span>
                            );
                          })()}
                        </div>
                      )}
                    </td>
                    <td className="receipt-col-center" style={tableCellStyle}>
                      <div style={{ width: 56, margin: '0 auto' }}>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={item.quantity}
                          onChange={(value) => updateReceiptItem(item.tempId, 'quantity', value)}
                          size="xs"
                        />
                      </div>
                    </td>
                    <td className="receipt-col-center" style={tableCellStyle}>
                      <div style={{ width: 64, margin: '0 auto' }}>
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={String(item.unit_cost ?? '')}
                          onChange={(value) => updateReceiptItem(
                            item.tempId,
                            'unit_cost',
                            normalizeDecimalInput(value, 5)
                          )}
                          size="xs"
                          placeholder="0.00000"
                          disabled={!hasSupplier}
                        />
                      </div>
                    </td>
                    <td className="receipt-col-center" style={tableCellStyle}>
                      <IconTextButton
                        variant="danger"
                        size="xs"
                        inline={true}
                        icon={<FiTrash2 size={11} />}
                        onClick={() => removeReceiptItem(item.tempId)}
                        tooltip="Eliminar"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan="3" className="receipt-footer-label" style={{ ...tableCellStyle, fontSize: 10 }}>
                  Total items: {totals.items}
                  {totals.itemsWithSupplier < totals.items && (
                    <span className="receipt-footer-warning" style={{ marginLeft: 6, fontSize: 9 }}>
                      {totals.items - totals.itemsWithSupplier} sin proveedor
                    </span>
                  )}
                  {totals.itemsWithPrice < totals.items && totals.itemsWithSupplier === totals.items && (
                    <span className="receipt-footer-warning" style={{ marginLeft: 6, fontSize: 9 }}>
                      {totals.items - totals.itemsWithPrice} sin precio
                    </span>
                  )}
                </td>
                <td style={tableCellStyle}></td>
                <td className="receipt-footer-total" style={{ ...tableCellStyle, fontSize: 10 }}>
                  <strong style={{ fontSize: 11 }}>Total: {money(totals.subtotal)}</strong>
                </td>
                <td style={tableCellStyle}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    );
  };

  const renderGroupedView = () => {
    const tableHeaderStyle = {
      padding: '3px 4px',
      fontSize: 9,
      lineHeight: 1.1,
      verticalAlign: 'middle',
      whiteSpace: 'nowrap',
    };
    const tableCellStyle = {
      padding: '2px 4px',
      fontSize: 10,
      lineHeight: 1.2,
      verticalAlign: 'middle',
    };

    return (
      <div className="supplier-groups" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Object.values(groupedBySupplier).map((group) => {
          const groupTotal = group.items.reduce((sum, item) => sum + Number(item.line_total || 0), 0);

          return (
            <div key={group.supplier_id} className="supplier-receipt-card" style={{ marginBottom: 0 }}>
              <div
                className="supplier-receipt-header"
                style={{ padding: '6px 8px', minHeight: 0 }}
              >
                <div
                  className="supplier-receipt-header-left"
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <FiTruck size={14} style={{ color: 'var(--primary)' }} />
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <strong style={{ fontSize: 12, fontWeight: 600 }}>{group.supplier_name}</strong>
                    <span className="supplier-item-count" style={{ fontSize: 10 }}>
                      {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ overflowX: 'hidden', minWidth: 0 }}>
                <table
                  className="receipt-items-table"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    tableLayout: 'fixed',
                    borderCollapse: 'collapse',
                    fontSize: 10,
                  }}
                >
                  <colgroup>
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '34%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '20%' }} />
                    <col style={{ width: '24%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="receipt-col-center" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Código</th>
                      <th style={{ ...tableHeaderStyle, textAlign: 'left' }}>Producto</th>
                      <th className="receipt-col-center" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Cantidad</th>
                      <th className="receipt-col-right" style={{ ...tableHeaderStyle, textAlign: 'center' }}>Costo unit.</th>
                      <th className="receipt-col-right" style={{ ...tableHeaderStyle, textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((item) => (
                      <tr key={item.tempId}>
                        <td className="receipt-col-center" style={{ ...tableCellStyle, textAlign: 'center' }}>
                          {item.product_code || '—'}
                        </td>
                        <td style={{ ...tableCellStyle, textAlign: 'left' }}>
                          <strong style={{ fontSize: 10, fontWeight: 600 }}>{item.product_name}</strong>
                        </td>
                        <td className="receipt-col-center" style={{ ...tableCellStyle, textAlign: 'center' }}>
                          <div style={{ width: 56, margin: '0 auto' }}>
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={item.quantity}
                              onChange={(value) => updateReceiptItem(item.tempId, 'quantity', value)}
                              size="xs"
                            />
                          </div>
                        </td>
                        <td className="receipt-col-right" style={{ ...tableCellStyle, textAlign: 'center' }}>
                          <div style={{ width: 64, margin: '0 auto' }}>
                            <Input
                              type="text"
                              inputMode="decimal"
                              value={String(item.unit_cost ?? '')}
                              onChange={(value) => updateReceiptItem(
                                item.tempId,
                                'unit_cost',
                                normalizeDecimalInput(value, 5)
                              )}
                              size="xs"
                              placeholder="0.00000"
                            />
                          </div>
                        </td>
                        <td
                          className="receipt-col-right receipt-item-total"
                          style={{ ...tableCellStyle, textAlign: 'right' }}
                        >
                          {money(item.line_total || 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan="3" className="receipt-footer-label" style={{ ...tableCellStyle, fontSize: 10 }}>
                        Total proveedor
                      </td>
                      <td style={tableCellStyle}></td>
                      <td className="receipt-footer-total" style={tableCellStyle}>
                        <strong style={{ fontSize: 11 }}>{money(groupTotal)}</strong>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderFooter = () => {
    if (showGroupedView) {
      return (
        <ButtonGroup>
          <IconTextButton
            variant=""
            size="sm"
            icon={<FiArrowLeft size={14} />}
            onClick={handleBackToAssignment}
            disabled={saving}
          >
            Volver a asignación
          </IconTextButton>

          <IconTextButton
            variant="success"
            size="sm"
            icon={<FiTruck size={14} />}
            onClick={handleSubmit}
            loading={saving}
            disabled={saving}
          >
            {saving ? 'Guardando...' : 'Recibir mercadería'}
          </IconTextButton>
        </ButtonGroup>
      );
    }

    return (
      <ButtonGroup>
        <IconTextButton
          variant=""
          size="sm"
          icon={<FiX size={14} />}
          onClick={onClose}
          disabled={saving}
        >
          Cancelar
        </IconTextButton>

        <IconTextButton
          variant="success"
          size="sm"
          icon={<FiCheck size={14} />}
          onClick={handleGroupBySupplier}
          disabled={saving || receiptItems.length === 0}
        >
          Distribuir por proveedor
        </IconTextButton>
      </ButtonGroup>
    );
  };

  return (
    <>
      <Modal
        closeOnOverlayClick={false}
        isOpen={true}
        onClose={onClose}
        title={showGroupedView ? 'Revisar recepción de mercadería' : 'Nueva recepción de mercadería'}
        size="xl"
        footer={
          <>
            {error && (
              <div className="modal-error-text">
                <FiAlertCircle size={16} /> {error}
              </div>
            )}
            {renderFooter()}
          </>
        }
      >
        <div className="receipt-modal-content" style={{ gap: 8, padding: 0 }}>
          <div
            className="receipt-header"
            style={{
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
              alignItems: 'center',
              gap: 10,
              paddingBottom: 8,
            }}
          >
            <div
              className="form-group"
              style={{
                display: 'grid',
                gridTemplateColumns: 'max-content minmax(0, 1fr)',
                alignItems: 'center',
                gap: 8,
                minWidth: 0,
                marginBottom: 0,
              }}
            >
              <label style={{ margin: 0, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
                Orden de compra *
              </label>
              <CustomCombobox forceDropup={false}
                options={orderOptions}
                value={selectedOrder?.id || ''}
                onChange={handleOrderSelect}
                placeholder="Seleccionar orden pendiente..."
                filterable={true}
                size="sm"
                disabled={showGroupedView}
              />
            </div>

            <div
              className="form-group"
              style={{
                display: 'grid',
                gridTemplateColumns: 'max-content minmax(0, 1fr)',
                alignItems: 'center',
                gap: 8,
                minWidth: 0,
                marginBottom: 0,
              }}
            >
              <label style={{ margin: 0, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
                Proveedores asignados
              </label>
              <div
                className="receipt-supplier-summary"
                style={{
                  margin: 0,
                  padding: 0,
                  background: 'transparent',
                  fontSize: 10,
                  whiteSpace: 'nowrap',
                }}
              >
                {showGroupedView ? (
                  <span style={{ color: 'var(--success)' }}>
                    {Object.keys(groupedBySupplier).length} proveedor(es) - {receiptItems.length} items
                  </span>
                ) : totals.itemsWithSupplier > 0 ? (
                  <span style={{ color: 'var(--success)' }}>
                    {totals.itemsWithSupplier} / {totals.items} items tienen proveedor asignado
                    {totals.itemsWithPrice < totals.items && (
                      <span style={{ color: 'var(--warning)', marginLeft: '8px' }}>
                        {totals.items - totals.itemsWithPrice} - sin precio
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="receipt-supplier-warning">
                    Asigna proveedor
                  </span>
                )}
              </div>
            </div>
          </div>

          {loadingItems ? (
            renderReceiptItemsSkeleton()
          ) : receiptItems.length > 0 ? (
            showGroupedView ? renderGroupedView() : renderAssignmentTable()
          ) : selectedOrder ? (
            <div className="receipt-empty">
              <FiPackage size={32} />
              <div>No hay items pendientes para esta orden</div>
              <div className="receipt-empty-sub">Todos los items ya han sido recibidos</div>
            </div>
          ) : (
            <div className="receipt-empty">
              <FiTruck size={32} />
              <div>Selecciona una orden de compra para comenzar</div>
              <div className="receipt-empty-sub">Solo se muestran órdenes aprobadas con items pendientes</div>
            </div>
          )}

          <div className="form-group">
            <label>Observaciones</label>
            <Input
              type="text"
              value={notes}
              onChange={setNotes}
              placeholder="Observaciones de la recepción..."
              size="md"
              disabled={showGroupedView && saving}
            />
          </div>
        </div>
      </Modal>

      {/* Modal de opciones de pago - con supplierGroups */}
      <PaymentOptionsModal
        isOpen={showPaymentOptions}
        onClose={() => {
          setShowPaymentOptions(false);
          onClose();
        }}
        onComplete={() => {
          setShowPaymentOptions(false);
          onClose();
        }}
        onConfirm={handleConfirmPayment}
        supplierGroups={allSupplierGroups}
        receiptNumber={selectedOrder?.order_number || ''}
        saving={paymentSaving || saving}
        branches={branches}
      />
    </>
  );
}

// ============================================================
// MODAL - DETALLE DE RECEPCIÓN
// ============================================================

function ReceiptDetailModal({ receipt, items, onClose }) {
  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={onClose}
      title={`Detalle de recepción #${receipt?.receipt_number || ''}`}
      size="lg"
      className="receipt-detail-modal"
      footer={
        <ButtonGroup>
          <IconTextButton variant="" onClick={onClose}>
            Cerrar
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="receipt-detail-content">
        <div className="receipt-detail-info">
          <div className="receipt-detail-field">
            <label>Orden de compra</label>
            <p>{receipt?.order_number || '—'}</p>
          </div>
          <div className="receipt-detail-field">
            <label>Proveedor</label>
            <p>{receipt?.supplier_name || '—'}</p>
          </div>
          <div className="receipt-detail-field">
            <label>Total</label>
            <p className="receipt-detail-total">
              {money(items?.reduce((sum, item) => sum + Number(item.line_total || 0), 0) || 0)}
            </p>
          </div>
          <div className="receipt-detail-field">
            <label>Fecha</label>
            <p>{receipt?.receipt_date ? new Date(receipt.receipt_date).toLocaleString() : '—'}</p>
          </div>
          <div className="receipt-detail-field">
            <label>Estado</label>
            <p>
              <span className={`status-badge status-${receipt?.status?.toLowerCase() || 'draft'}`}>
                {receipt?.status === 'completed' ? 'Completada' : 
                 receipt?.status === 'paid' ? 'Pagada' : 'Borrador'}
              </span>
            </p>
          </div>
          <div className="receipt-detail-field">
            <label>Método de pago</label>
            <p>{receipt?.payment_method || '—'}</p>
          </div>
          <div className="receipt-detail-field">
            <label>Caja central</label>
            <p>{receipt?.cash_central_box_id
              ? [
                receipt.cash_central_box_code,
                receipt.cash_central_box_name,
                receipt.cash_central_scope === 'business'
                  ? 'BUSINESS'
                  : receipt.cash_central_branch_id
                    ? `Sucursal ${receipt.cash_central_branch_id}`
                    : null
              ].filter(Boolean).join(' · ') || receipt.cash_central_box_id
              : 'No informada'}</p>
          </div>
          <div className="receipt-detail-field">
            <label>Movimiento de Tesorería</label>
            <p>{receipt?.central_movement_id || 'No vinculado / no informado'}</p>
          </div>
          <div className="receipt-detail-field">
            <label>Referencia de pago</label>
            <p>{receipt?.payment_reference || '—'}</p>
          </div>
          <div className="receipt-detail-field">
            <label>Items</label>
            <p>{items?.length || 0}</p>
          </div>
        </div>

        {receipt?.payments?.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <h4>Historial de pagos</h4>
            <div style={{ display: 'grid', gap: 8 }}>
              {receipt.payments.map(payment => (
                <div key={payment.id} style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: 10,
                  border: '1px solid var(--border, #e9ecef)',
                  borderRadius: 6,
                  fontSize: 12,
                }}>
                  <span>
                    {payment.payment_method || 'Método no informado'} · {money(payment.amount)}
                    {payment.cash_central_box_id &&
                      ` · Caja ${payment.cash_central_box_code || payment.cash_central_box_id}${payment.cash_central_box_name ? ` - ${payment.cash_central_box_name}` : ''}`}
                  </span>
                  <span>{payment.central_movement_id
                    ? `Movimiento ${payment.central_movement_id}`
                    : 'Sin movimiento central'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {receipt?.notes && (
          <div className="receipt-detail-notes">
            <label>Notas</label>
            <p>{receipt.notes}</p>
          </div>
        )}

        <div className="receipt-detail-items">
          <h4>Items recibidos</h4>
          <div className="receipt-detail-table-wrapper">
            <table className="receipt-detail-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="receipt-col-center">Código</th>
                  <th className="receipt-col-center">Cantidad</th>
                  <th className="receipt-col-right">Costo unit.</th>
                  <th className="receipt-col-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {items?.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.product_name}</strong></td>
                    <td className="receipt-col-center">{item.product_code || '—'}</td>
                    <td className="receipt-col-center">{item.quantity}</td>
                    <td className="receipt-col-right">{unitCostMoney(item.unit_cost)}</td>
                    <td className="receipt-col-right receipt-item-total">{money(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================
// PÁGINA PRINCIPAL
// ============================================================

// ============================================================
// PÁGINA PRINCIPAL
// ============================================================

export default function PurchaseReceipts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, selectedBusiness, branches = [] } = useSession();
  const alert = useAlert();
  const confirm = useConfirm();
  const canPrint = usePrintPermission('suppliers', 'suppliers.receiving', 'create');
  const { openCashDrawer } = usePrinterService({ enabled: canPrint });

  const [receipts, setReceipts] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [initialOrderId, setInitialOrderId] = useState('');
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [receiptItems, setReceiptItems] = useState([]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentReceipt, setPaymentReceipt] = useState(null);
  const [paying, setPaying] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [receiptsRes, pendingRes, suppliersRes] = await Promise.all([
        fetchWithAuth('/purchase-receipts'),
        fetchWithAuth('/purchase-receipts/pending'),
        fetchWithAuth('/suppliers')
      ]);

      const receiptsData = await receiptsRes.json();
      const pendingData = await pendingRes.json();
      const suppliersData = await suppliersRes.json();

      if (!receiptsRes.ok) {
        throw new Error(receiptsData.error || 'Error al cargar recepciones');
      }

      if (!pendingRes.ok) {
        throw new Error(pendingData.error || 'Error al cargar órdenes pendientes');
      }

      if (!suppliersRes.ok) {
        throw new Error(suppliersData.error || 'Error al cargar proveedores');
      }

      setReceipts(Array.isArray(receiptsData) ? receiptsData : []);
      setPendingOrders(Array.isArray(pendingData) ? pendingData : []);
      setSuppliers(Array.isArray(suppliersData) ? suppliersData : []);

    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const requestedOrderId = searchParams.get('orderId');
    if (!requestedOrderId || loading) return;

    const pendingOrder = pendingOrders.find(
      order => String(order.id) === requestedOrderId
    );

    setSearchParams(currentParams => {
      const nextParams = new URLSearchParams(currentParams);
      nextParams.delete('orderId');
      return nextParams;
    }, { replace: true });

    if (!pendingOrder) {
      setError('La orden seleccionada no está pendiente de recepción.');
      return;
    }

    setError('');
    setInitialOrderId(String(pendingOrder.id));
    setShowModal(true);
  }, [loading, pendingOrders, searchParams, setSearchParams]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handlePayReceipt = async (paymentData) => {
    setPaying(true);
    setError('');

    const operador = getOperatorUser();
    const schemaLocal = selectedBusiness?.schemaName || user?.schemaName;

    try {
      const { paymentMethod, amount, reference, paymentSource, idempotencyKey } = paymentData;
      const paymentRes = await fetchWithAuth(`/purchase-receipts/${paymentReceipt.id}/payments`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          amount,
          payment_method: paymentMethod,
          payment_reference: reference || null,
          cash_central_box_id: paymentSource?.boxId || null,
          cash_central_scope: paymentSource?.boxId ? paymentSource.scope : null,
          branch_id: paymentSource?.scope === 'branch' && paymentSource.branchId
            ? Number(paymentSource.branchId)
            : null,
          idempotencyKey
        })
      });
      const paymentResult = await paymentRes.json();
      if (!paymentRes.ok) {
        throw new Error(paymentResult?.error || 'Error registrando el pago de la recepción');
      }

      let auditWarning = '';
      try {
        const auditRes = await fetchWithAuth('/audit-log', {
          method: 'POST',
          body: JSON.stringify({
            user_id: operador.id || user?.id,
            table_name: 'purchase_receipts',
            action: 'purchase_payment',
            description: `Pago de recepción #${paymentReceipt.receipt_number} por $${amount.toFixed(2)} - Método: ${paymentMethod}`,
            new_values: {
              receipt_id: paymentReceipt.id,
              receipt_number: paymentReceipt.receipt_number,
              amount,
              payment_method: paymentMethod,
              cash_central_box_id: paymentResult.data?.cashCentralBoxId || null,
              central_movement_id: paymentResult.data?.centralMovementId || null,
              reference,
              schema: schemaLocal
            },
            reason: 'Pago de compra'
          })
        });
        if (!auditRes.ok) {
          const auditResult = await auditRes.json();
          auditWarning = auditResult?.error || 'No se pudo registrar la auditoría del pago.';
        }
      } catch (auditError) {
        auditWarning = auditError.message || 'No se pudo registrar la auditoría del pago.';
      }

      if (canPrint && paymentMethod === 'cash') {
        await openCashDrawer().catch(() => {});
      }

      await loadData();
      setShowPaymentModal(false);
      setPaymentReceipt(null);
      const paymentLabel = Number(paymentResult.data?.pendingBalance) > 0
        ? 'Abono registrado'
        : 'Recepción pagada';
      const centralLabel = paymentResult.data?.centralMovementId
        ? `Movimiento central ${paymentResult.data.centralMovementId}.`
        : 'El pago quedó registrado sin movimiento central.';
      await alert.success(
        `${paymentLabel} por $${amount.toFixed(2)}. ${centralLabel}`,
        'Pago registrado'
      );
      if (auditWarning) await alert.warning(auditWarning);

    } catch (err) {
      setError(err.message || 'Error al procesar el pago');
      await alert.error(err.message || 'Error al procesar el pago');
    } finally {
      setPaying(false);
    }
  };

  const getDateFilter = useCallback((dateStr, filter, startDate, endDate) => {
    if (!dateStr) return false;

    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    switch (filter) {
      case 'today': {
        const todayStr = today.toISOString().split('T')[0];
        const dateStrNormalized = dateStr.split('T')[0];
        return dateStrNormalized === todayStr;
      }

      case 'week': {
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
        weekStart.setHours(0, 0, 0, 0);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 7);
        weekEnd.setMilliseconds(-1);
        const dateTimestamp = date.getTime();
        return dateTimestamp >= weekStart.getTime() &&
               dateTimestamp <= weekEnd.getTime();
      }

      case 'month': {
        return date.getMonth() === today.getMonth() && 
               date.getFullYear() === today.getFullYear();
      }

      case 'quarter': {
        return Math.floor(date.getMonth() / 3) === Math.floor(today.getMonth() / 3) &&
          date.getFullYear() === today.getFullYear();
      }

      case 'year': {
        return date.getFullYear() === today.getFullYear();
      }

      case 'custom': {
        if (startDate && endDate) {
          const start = new Date(startDate);
          const end = new Date(endDate);
          if (isNaN(start.getTime()) || isNaN(end.getTime())) return true;
          
          end.setHours(23, 59, 59, 999);
          const dateTimestamp = date.getTime();
          return dateTimestamp >= start.getTime() && 
                 dateTimestamp <= end.getTime();
        }
        return true;
      }

      default:
        return true;
    }
  }, []);

  const filteredReceipts = useMemo(() => {
    let result = receipts;

    if (searchTerm.trim()) {
      const search = searchTerm.toLowerCase();
      result = result.filter(receipt =>
        String(receipt.receipt_number || '').toLowerCase().includes(search) ||
        String(receipt.order_number || '').toLowerCase().includes(search) ||
        String(receipt.mesa_numero || '').toLowerCase().includes(search) ||
        String(receipt.id || '').toLowerCase().includes(search) ||
        String(receipt.supplier_name || '').toLowerCase().includes(search)
      );
    }

    if (dateFilter !== 'all') {
      result = result.filter(receipt =>
        getDateFilter(receipt.receipt_date, dateFilter, customStartDate, customEndDate)
      );
    }

    if (statusFilter !== 'all') {
      result = result.filter(receipt =>
        (receipt.status || 'draft').toLowerCase() === statusFilter
      );
    }

    return result;
  }, [receipts, searchTerm, dateFilter, statusFilter, customStartDate, customEndDate, getDateFilter]);

  // ============================================================
  // handleSaveReceipt - MODIFICADO PARA PROCESAR UN PROVEEDOR A LA VEZ
  // ============================================================
  const handleSaveReceipt = async (payload) => {
    
    // NO activar saving global aquí, se maneja en handleConfirmPayment
    // setSaving(true);

    try {
      const response = await fetchWithAuth('/purchase-receipts', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('❌ Error en respuesta:', data);
        throw new Error(data.error || data.message || 'No se pudo crear la recepción');
      }
      
      // Recargar datos después de cada proveedor
      await loadData();
      
      // NO cerrar el modal aquí, se maneja en el callback
      // setShowModal(false);
      // await alert.success('Recepción de mercadería creada correctamente');

    } catch (error) {
      console.error('❌ Error en handleSaveReceipt:', error);
      throw error; // Re-lanzar para que handleConfirmPayment lo capture
    } finally {
      // setSaving(false);
      console.log('🔍 ===== FIN handleSaveReceipt =====');
    }
  };

  const viewReceiptDetail = async (receipt) => {
    try {
      const response = await fetchWithAuth(`/purchase-receipts/${receipt.id}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Error al cargar el detalle');
      }

      setSelectedReceipt(data.receipt);
      setReceiptItems(data.items || []);
      setShowDetailModal(true);

    } catch (error) {
      await alert.error(error.message);
    }
  };

  const handleDelete = async (receipt) => {
    const confirmed = await confirm.showConfirm({
      title: 'Confirmar eliminación',
      message: `¿Eliminar la recepción #${receipt.receipt_number}? Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      danger: true,
    });

    if (!confirmed) return;

    try {
      const response = await fetchWithAuth(`/purchase-receipts/${receipt.id}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        throw new Error('Error al eliminar la recepción');
      }

      await loadData();
      await alert.success(`Recepción #${receipt.receipt_number} eliminada correctamente`);

    } catch (error) {
      await alert.error(error.message);
    }
  };

  const columns = [
    {
      accessor: 'receipt_number',
      label: 'Recepción',
      render: item => <strong>{item.receipt_number}</strong>
    },
    {
      accessor: 'order_number',
      label: 'Orden de compra',
      render: item => <span>{item.order_number || '—'}</span>
    },
    {
      accessor: 'supplier_name',
      label: 'Proveedor',
      render: item => <span>{item.supplier_name || '—'}</span>
    },
    {
      accessor: 'receipt_date',
      label: 'Fecha',
      render: item => {
        if (!item.receipt_date) return '—';
        return new Date(item.receipt_date).toLocaleDateString('es-EC');
      }
    },
    {
      accessor: 'item_count',
      label: 'Items',
      align: 'center',
      render: item => <span>{item.item_count || 0}</span>
    },
    {
      accessor: 'total',
      label: 'Total',
      align: 'right',
      render: item => <strong className="receipt-total">{money(item.total)}</strong>
    },
    {
      accessor: 'status',
      label: 'Estado',
      render: item => {
        const statusMap = {
          'completed': <span className="status-badge status-completed">Completada</span>,
          'paid': <span className="status-badge status-paid">Pagada</span>,
          'draft': <span className="status-badge status-draft">Borrador</span>
        };
        return statusMap[item.status?.toLowerCase()] || <span className="status-badge status-draft">📄 {item.status || 'Borrador'}</span>;
      }
    },
    {
      accessor: 'central_movement_id',
      label: 'Tesorería',
      render: item => (
        <div>
          <span>{item.payment_method || 'Método no informado'}</span>
          <small style={{ display: 'block' }}>
            {item.central_movement_id
              ? `Movimiento ${item.central_movement_id}`
              : item.status === 'paid'
                ? 'Sin movimiento central informado'
                : 'Sin pago central registrado'}
          </small>
          {item.payment_reference && <small style={{ display: 'block' }}>Ref. {item.payment_reference}</small>}
        </div>
      ),
    },
    {
      accessor: 'actions',
      label: 'Acciones',
      align: 'center',
      render: (item) => (
        <div className="receipt-actions" style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          <IconTextButton
            variant="info"
            size="sm"
            inline={true}
            icon={<FiEye size={14} />}
            onClick={() => viewReceiptDetail(item)}
            tooltip="Ver detalle"
          >
            Ver
          </IconTextButton>

          {item.status === 'completed' && (
            <IconTextButton
              variant="success"
              size="sm"
              inline={true}
              icon={<FiDollarSign size={14} />}
              onClick={() => {
                setPaymentReceipt(item);
                setShowPaymentModal(true);
              }}
              tooltip="Pagar recepción"
            >
              Pagar
            </IconTextButton>
          )}

          {item.status === 'draft' && (
            <IconTextButton
              variant="danger"
              size="sm"
              inline={true}
              icon={<FiTrash2 size={14} />}
              onClick={() => handleDelete(item)}
              tooltip="Eliminar"
            >
              Eliminar
            </IconTextButton>
          )}

          {item.status === 'paid' && (
            <IconTextButton
              variant="success"
              size="sm"
              inline={true}
              icon={<FiPrinter size={14} />}
              onClick={async () => {
                try {
                  await alert.success(`Recepción #${item.receipt_number} pagada por ${money(item.total)}`, 
                  ' Recepción de Mercadería Pagada');
                } catch {}
              }}
              tooltip="Imprimir comprobante"
            >
              Comprobante
            </IconTextButton>
          )}
        </div>
      )
    }
  ];

  const toolbar = (
    <div className="supplier-receiving-toolbar">
      <div className="supplier-receiving-filter-control supplier-receiving-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar recepciones</span>
        <Input
          type="text"
          value={searchTerm}
          onChange={setSearchTerm}
          size="sm"
          icon={<FiSearch size={16} />}
          clearable
          className="supplier-receiving-search"
          aria-label="Buscar recepciones"
          placeholder="Buscar recepción..."
        />
      </div>
      <span className="filter-toolbar-intro supplier-receiving-filter-intro">Filtrar por:</span>
      <div className="supplier-receiving-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Período</span>
        <CustomCombobox
          forceDropup={false}
          options={dateFilterOptions}
          value={dateFilter}
          onChange={(value) => {
            if (value === 'custom') {
              setShowCustomDate(true);
              return;
            }
            setDateFilter(value);
            setShowCustomDate(false);
            setCustomStartDate('');
            setCustomEndDate('');
          }}
          placeholder="Filtrar por fecha..."
          filterable={false}
          size="sm"
          className="supplier-receiving-filter-combobox"
        />
      </div>
      <div className="supplier-receiving-filter-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Estado</span>
        <CustomCombobox
          forceDropup={false}
          options={statusFilterOptions}
          value={statusFilter}
          onChange={setStatusFilter}
          placeholder="Filtrar por estado..."
          filterable={false}
          size="sm"
          className="supplier-receiving-filter-combobox"
        />
      </div>
      <div className="supplier-receiving-toolbar-actions">
        <ButtonGroup>
        {(searchTerm || dateFilter !== 'all' || statusFilter !== 'all' || customStartDate || customEndDate) && (
          <IconTextButton
            variant=""
            size="sm"
            icon={<FiX size={14} />}
            onClick={() => {
              setSearchTerm('');
              setDateFilter('all');
              setStatusFilter('all');
              setCustomStartDate('');
              setCustomEndDate('');
              setShowCustomDate(false);
            }}
          >
            Limpiar
          </IconTextButton>
        )}

        <IconTextButton
          variant="success"
          size="sm"
          icon={<FiPlus size={13} />}
          onClick={() => setShowModal(true)}
          disabled={pendingOrders.length === 0}
        >
          Nueva recepción
        </IconTextButton>
        </ButtonGroup>
      </div>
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

  const [itemsPerPage, setItemsPerPage] = useState(10);

  if (loading) {
    return (
      <PageTemplate
        title="Recepción de mercadería"
        subtitle="Gestión de recepciones de compras"
        theme="business"
        loading={false}
        className="compact-page-template"
        headerAction={refreshButton}
      >
        <TableSkeleton 
          rows={5}
          columns={7}
          title="Recepciones de mercadería"
          subtitle="Cargando recepciones..."
          columnWidths={['1.2fr', '1.2fr', '1.8fr', '1fr', '0.6fr', '0.8fr', '1fr']}
          toolbarWidth={200}
          showSearch={true}
        />
      </PageTemplate>
    );
  }

  return (
    <PageTemplate
      title="Recepción de mercadería"
      subtitle="Gestión de recepciones de compras"
      theme="business"
      loading={loading}
      className="compact-page-template"
      headerAction={refreshButton}
    >
      {error && (
        <div className="alert alert-error">
          <FiAlertCircle size={16} />
          {error}
        </div>
      )}

      <Table
        data={filteredReceipts}
        columns={columns}
        keyField="id"
        title="Recepciones de mercadería"
        subtitle={`${filteredReceipts.length} ${filteredReceipts.length === 1 ? 'recepción' : 'recepciones'}`}
        toolbar={toolbar}
        searchable={false}
        className="compact-page-table supplier-receiving-table"
        pagination={true}
        itemsPerPage={itemsPerPage}
        itemsPerPageOptions={[10, 15]}
        onItemsPerPageChange={(newPerPage) => setItemsPerPage(newPerPage)}
        loading={loading}
        emptyMessage={
          searchTerm || dateFilter !== 'all' || statusFilter !== 'all'
            ? 'No hay recepciones que coincidan con los filtros'
            : 'No hay recepciones de mercadería registradas'
        }
        striped={true}
        hoverable={true}
        bordered={false}
        compact={true}
      />

      {showModal && (
        <ReceiptModal
          onClose={() => {
            setShowModal(false);
            setInitialOrderId('');
          }}
          pendingOrders={pendingOrders}
          suppliers={suppliers}
          branches={branches}
          onSave={handleSaveReceipt}
          saving={saving}
          initialOrderId={initialOrderId}
        />
      )}

      {showDetailModal && (
        <ReceiptDetailModal
          receipt={selectedReceipt}
          items={receiptItems}
          onClose={() => {
            setShowDetailModal(false);
            setSelectedReceipt(null);
            setReceiptItems([]);
          }}
        />
      )}

      {showPaymentModal && paymentReceipt && (
        <PaymentModal
          receipt={paymentReceipt}
          branches={branches}
          onClose={() => {
            setShowPaymentModal(false);
            setPaymentReceipt(null);
            setError('');
          }}
          onConfirm={handlePayReceipt}
          saving={paying}
        />
      )}

      {showCustomDate && (
        <div className="report-modal-overlay" onClick={() => setShowCustomDate(false)}>
          <div className="report-modal-box" onClick={e => e.stopPropagation()}>
            <div className="report-modal-header">
              <h2>Seleccionar fechas</h2>
              <button 
                type="button" 
                onClick={() => setShowCustomDate(false)} 
                className="report-modal-close"
              >
                ×
              </button>
            </div>
            <div className="report-modal-body">
              <DateRangePicker
                startDate={customStartDate}
                endDate={customEndDate}
                onApply={(start, end) => {
                  setCustomStartDate(start);
                  setCustomEndDate(end);
                  setShowCustomDate(false);
                  setDateFilter('custom');
                }}
                onClose={() => setShowCustomDate(false)}
              />
            </div>
          </div>
        </div>
      )}
    </PageTemplate>
  );
}