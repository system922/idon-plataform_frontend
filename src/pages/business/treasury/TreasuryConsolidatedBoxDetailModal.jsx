import React from 'react';
import Modal from '../../../components/General/Modal';
import { IconTextButton } from '../../../components/General/Button';
import { formatTreasuryMoney, TREASURY_METHODS } from './treasuryApi';
import './TreasuryConsolidatedBoxDetailModal.css';

const dateRange = (from, to) => from && to ? `${from.slice(0, 10)} – ${to.slice(0, 10)}` : '—';

const reconciliationStatus = {
  confirmed: 'Confirmada',
  draft: 'Borrador',
  adjusted: 'Ajustada',
  unreconciled: 'Sin conciliar',
};

const methodMetrics = [
  ['Saldo inicial', 'opening'],
  ['Ingresos operativos', 'operatingIn'],
  ['Egresos operativos', 'operatingOut'],
  ['Transferencia entra', 'internalTransferIn'],
  ['Transferencia sale', 'internalTransferOut'],
  ['Transferencias netas', 'internalTransferNet'],
  ['Saldo esperado', 'expected'],
  ['Contado', 'counted'],
  ['Diferencia', 'difference'],
];

export default function TreasuryConsolidatedBoxDetailModal({
  box,
  period,
  onClose,
}) {
  if (!box) return null;

  const boxMethods = box.methods || [];
  const methods = TREASURY_METHODS.map(method => (
    boxMethods.find(item => item.paymentMethod === method.value) || {
      paymentMethod: method.value,
      paymentMethodLabel: method.label,
      opening: 0,
      operatingIn: 0,
      operatingOut: 0,
      internalTransferIn: 0,
      internalTransferOut: 0,
      internalTransferNet: 0,
      expected: 0,
      counted: null,
      difference: null,
    }
  ));

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Detalle · ${box.boxLabel}`}
      size="lg"
      className="treasury-consolidated-box-detail-modal"
      footer={(
        <IconTextButton variant="" size="sm" onClick={onClose}>
          Cerrar
        </IconTextButton>
      )}
    >
      <div className="treasury-consolidated-box-detail">
        <section className="treasury-consolidated-box-summary" aria-label="Resumen de caja">
          <div>
            <span>Período consultado</span>
            <strong>{dateRange(period.from, period.to)}</strong>
          </div>
          <div>
            <span>Período conciliado</span>
            <strong>{dateRange(box.periodFrom, box.periodTo)}</strong>
          </div>
          <div>
            <span>Estado</span>
            <strong>{reconciliationStatus[box.status] || 'Sin conciliar'}</strong>
          </div>
        </section>

        <section className="treasury-consolidated-methods" aria-label="Detalle por método">
          {methods.map(method => (
            <article
              className="treasury-consolidated-method-card"
              key={method.paymentMethod}
              aria-label={method.paymentMethodLabel}
            >
              <h3>{method.paymentMethodLabel}</h3>
              <dl>
                {methodMetrics.map(([label, field]) => (
                  <div key={field}>
                    <dt>{label}</dt>
                    <dd>{method[field] == null ? '—' : formatTreasuryMoney(method[field])}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </section>
      </div>
    </Modal>
  );
}
