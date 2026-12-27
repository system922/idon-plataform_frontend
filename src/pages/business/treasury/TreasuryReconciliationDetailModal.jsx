import React from 'react';
import Modal from '../../../components/General/Modal';
import { IconTextButton } from '../../../components/General/Button';
import { formatTreasuryMoney, TREASURY_METHODS } from './treasuryApi';
import './TreasuryReconciliationPage.css';

const methodDifferenceClass = difference => {
  if (difference > 0) return 'treasury-reconciliation-difference--positive';
  if (difference < 0) return 'treasury-reconciliation-difference--negative';
  return 'treasury-reconciliation-difference--balanced';
};

const displayDateTime = value => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Guayaquil',
  }).format(date);
};

const displayDate = value => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Guayaquil',
  }).format(date);
};

const displayStatus = status => ({
  draft: 'Borrador',
  confirmed: 'Confirmada',
  adjusted: 'Ajustada',
}[status] || status || '—');

export default function TreasuryReconciliationDetailModal({
  reconciliation,
  branches = [],
  box = null,
  onClose,
}) {
  if (!reconciliation) return null;

  const methodRows = TREASURY_METHODS.map(method => {
    const storedMethod = reconciliation.methods?.find(
      item => item.payment_method === method.value
    );
    return {
      ...method,
      opening: Number(storedMethod?.opening_amount) || 0,
      expected: Number(storedMethod?.expected_amount) || 0,
      counted: Number(storedMethod?.counted_amount) || 0,
      difference: Number(storedMethod?.difference) || 0,
    };
  });
  const branchLabel = reconciliation.branch_id == null
    ? 'General'
    : branches.find(branch =>
      String(branch.id) === String(reconciliation.branch_id)
    )?.name || `Sucursal ${reconciliation.branch_id}`;
  const boxLabel = String(box?.id) === String(reconciliation.box_id)
    ? box?.code || box?.name || 'Caja central'
    : `Caja ${reconciliation.box_id || '—'}`;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Detalle completo de conciliación"
      size="xl"
      className="treasury-reconciliation-detail-modal"
      footer={(
        <IconTextButton variant="" size="sm" onClick={onClose}>
          Cerrar
        </IconTextButton>
      )}
    >
      <div className="treasury-reconciliation-detail">
        <p className="treasury-reconciliation-detail-id">
          <span>ID:</span> {reconciliation.id}
        </p>
        <section className="treasury-reconciliation-detail-summary" aria-label="Resumen de conciliación">
          <div>
            <span>Alcance</span>
            <strong>{branchLabel}</strong>
          </div>
          <div>
            <span>Período</span>
            <strong className="treasury-reconciliation-detail-period">
              {displayDate(reconciliation.period_from)}–{displayDate(reconciliation.period_to)}
            </strong>
          </div>
          <div>
            <span>Caja central</span>
            <strong>{boxLabel}</strong>
          </div>
          <div>
            <span>Estado</span>
            <strong>{displayStatus(reconciliation.status)}</strong>
          </div>
          <div>
            <span>Creada</span>
            <strong>{displayDateTime(reconciliation.created_at)}</strong>
          </div>
          <div>
            <span>Fecha de confirmación</span>
            <strong>{displayDateTime(reconciliation.confirmed_at)}</strong>
          </div>
        </section>

        {reconciliation.adjustments?.length > 0 && (
          <details className="treasury-reconciliation-adjustment-history">
            <summary>
              Historial de ajustes ({reconciliation.adjustments.length})
            </summary>
            <ol>
              {reconciliation.adjustments.map(adjustment => (
                <li key={adjustment.id}>
                  <p>
                    <strong>Motivo:</strong> {adjustment.reason}
                  </p>
                  <p>
                    <strong>Quién y cuándo:</strong>{' '}
                    {adjustment.changed_by_label || adjustment.changed_by || 'Usuario no disponible'}
                    {' · '}
                    {displayDateTime(adjustment.changed_at)}
                  </p>
                  <div className="treasury-reconciliation-adjustment-versions">
                    {[
                      ['Valores anteriores', adjustment.previous_values],
                      ['Valores nuevos', adjustment.new_values],
                    ].map(([label, values]) => (
                      <section key={label}>
                        <h4>{label}</h4>
                        <dl>
                          <div>
                            <dt>Período</dt>
                            <dd>
                              {displayDate(values?.periodFrom)} – {displayDate(values?.periodTo)}
                            </dd>
                          </div>
                          <div><dt>Estado</dt><dd>{displayStatus(values?.status)}</dd></div>
                          <div><dt>Saldo inicial</dt><dd>{formatTreasuryMoney(values?.openingBalance)}</dd></div>
                          <div><dt>Esperado</dt><dd>{formatTreasuryMoney(values?.expectedBalance)}</dd></div>
                          <div><dt>Contado</dt><dd>{formatTreasuryMoney(values?.countedBalance)}</dd></div>
                          <div><dt>Diferencia</dt><dd>{formatTreasuryMoney(values?.difference)}</dd></div>
                          <div><dt>Notas</dt><dd>{values?.notes || '—'}</dd></div>
                        </dl>
                        <ul>
                          {(values?.methods || []).map(method => (
                            <li key={method.paymentMethod}>
                              {TREASURY_METHODS.find(item =>
                                item.value === method.paymentMethod
                              )?.label || method.paymentMethod}: contado{' '}
                              {formatTreasuryMoney(method.countedAmount)}
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                  {adjustment.closed_activity?.total > 0 && (
                    <div className="treasury-reconciliation-adjustment-impact">
                      {[
                        ['Período anterior', adjustment.closed_activity.previousPeriod],
                        ['Nuevo período', adjustment.closed_activity.proposedPeriod],
                      ].map(([label, activity]) => activity?.total > 0 && (
                        <p key={label}>
                          {label}: {activity.consolidatedClosings} cierre(s) consolidado(s) y{' '}
                          {activity.completedJourneys} jornada(s) completada(s).
                        </p>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </details>
        )}

        {reconciliation.notes && (
          <p className="treasury-reconciliation-detail-notes">
            <strong>Notas:</strong> {reconciliation.notes}
          </p>
        )}

        <section className="treasury-reconciliation-detail-totals" aria-label="Totales de conciliación">
          {[
            ['Saldo inicial', reconciliation.opening_balance],
            ['Esperado', reconciliation.expected_balance],
            ['Contado', reconciliation.counted_balance],
            ['Diferencia', reconciliation.difference],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{formatTreasuryMoney(value)}</strong>
            </div>
          ))}
        </section>

        <details className="treasury-reconciliation-detail-methods" open>
          <summary>Detalle por método</summary>
          <div className="treasury-reconciliation-method-table-wrap">
            <table className="treasury-reconciliation-method-table">
              <thead>
                <tr>
                  <th>Método</th>
                  <th>Saldo inicial</th>
                  <th>Esperado</th>
                  <th>Contado</th>
                  <th>Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {methodRows.map(method => (
                  <tr key={method.value}>
                    <th scope="row">{method.label}</th>
                    <td>{formatTreasuryMoney(method.opening)}</td>
                    <td>{formatTreasuryMoney(method.expected)}</td>
                    <td>{formatTreasuryMoney(method.counted)}</td>
                    <td>
                      <span className={`treasury-reconciliation-difference ${methodDifferenceClass(method.difference)}`}>
                        {method.difference > 0 ? '+' : ''}
                        {formatTreasuryMoney(method.difference)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </Modal>
  );
}
