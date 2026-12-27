import React, { useEffect, useState } from 'react';
import { FiAlertCircle } from 'react-icons/fi';
import Modal from '../../components/General/Modal';
import { IconTextButton } from '../../components/General/Button';
import PrintCashClosePdfButton from '../../components/PrintCashClosePdfButton';
import { fetchWithAuth } from '../../config/api';
import './CashCloseSummaryModal.css';

const money = (value) => {
  const amount = Number(value);
  return (Number.isFinite(amount) ? amount : 0).toLocaleString('es-EC', {
    style: 'currency',
    currency: 'USD',
  });
};

const cashCloseDate = (close) => {
  const date = String(close?.closing_date || close?.opened_at || '');
  if (/^\d{4}-\d{2}-\d{2}/.test(date)) return date.slice(0, 10);
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
};

const displayCashCloseDate = (close) => {
  const [year, month, day] = cashCloseDate(close).split('-');
  return `${day}/${month}/${year}`;
};

export default function CashCloseSummaryModal({
  closedToday,
  user,
  onClose,
}) {
  const sessionId = closedToday?.session_id;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);

  useEffect(() => {
    let active = true;

    const loadReport = async () => {
      if (!sessionId) {
        setError('No se encontró la sesión del cierre.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const date = cashCloseDate(closedToday);
        const sessionQuery = `session_id=${encodeURIComponent(sessionId)}`;
        const [closeResponse, summaryResponse, openingResponse, incomesResponse] = await Promise.all([
          fetchWithAuth(`/pos/cash-register/audit/closings?${sessionQuery}`),
          fetchWithAuth(`/pos/cash-register/summary?date=${date}&${sessionQuery}`),
          fetchWithAuth(`/pos/cash-register/opening?date=${date}&${sessionQuery}`),
          fetchWithAuth(`/pos/cash-register/income-extra?date=${date}&${sessionQuery}`),
        ]);
        const failedResponse = [closeResponse, summaryResponse, openingResponse, incomesResponse]
          .find((response) => !response.ok);
        if (failedResponse) {
          throw new Error('No se pudieron cargar los datos del cuadre de caja.');
        }

        const [closings, summary, opening, incomes] = await Promise.all([
          closeResponse.json(),
          summaryResponse.json(),
          openingResponse.json(),
          incomesResponse.json(),
        ]);
        const close = Array.isArray(closings)
          ? closings.find((item) => String(item.id) === String(closedToday?.closing_id)) || closings[0]
          : null;
        if (!close) {
          throw new Error('No se encontró el registro detallado del cierre.');
        }

        if (active) {
          setReport({
            close,
            summary: summary || {},
            opening: opening || {},
            incomes: Array.isArray(incomes) ? incomes : [],
          });
        }
      } catch (loadError) {
        if (active) setError(loadError.message || 'No se pudo cargar el cuadre de caja.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadReport();
    return () => {
      active = false;
    };
  }, [closedToday, sessionId]);

  const close = report?.close;
  const paymentRows = [
    ['Efectivo', close?.cash_system, close?.cash_counted, close?.diff_cash],
    ['Transferencia', close?.transfer_system, close?.transfer_counted, close?.diff_transfer],
    ['Tarjeta', close?.card_system, close?.card_counted, close?.diff_card],
  ];
  const openingTotal = Number(report?.opening?.total_efectivo || 0) +
    Number(report?.opening?.monto_banca || 0);
  const expensesTotal = (Array.isArray(report?.summary?.gastos) ? report.summary.gastos : []).reduce(
    (total, expense) => total + Number(expense.monto || 0),
    0
  );
  const extrasTotal = report?.incomes.reduce(
    (total, income) => total + Number(income.amount || 0),
    0
  ) || 0;
  const cashRegisterName = close?.emission_point_name || close?.emission_point_description || 'Caja';

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      className="cash-close-summary-modal"
      title={`RESUMEN DE: ${cashRegisterName.toLocaleUpperCase('es-EC')} DEL ${displayCashCloseDate(close || closedToday)}`}
      footer={
        <IconTextButton variant="" size="md" onClick={onClose}>
          Cerrar
        </IconTextButton>
      }
    >
      {loading ? (
        <div role="status" aria-live="polite" style={{ padding: '24px 8px', textAlign: 'center' }}>
          Cargando el cuadre guardado…
        </div>
      ) : error ? (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 12 }}>
          <FiAlertCircle aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="cash-close-summary">
          <div className="cash-close-summary__header">
            <div className="cash-close-summary__identity">
              <strong>USUARIO: {close?.closing_user_name || close?.user_name || 'Usuario no disponible'}</strong>
            </div>
            <PrintCashClosePdfButton
              close={close}
              opening={report.opening}
              summary={report.summary}
              incomeExtras={report.incomes}
              user={user}
              className="cash-close-summary-print"
            />
          </div>

          <div className="cash-close-summary__metrics">
            {[
              ['Total esperado', close?.total_system],
              ['Total contado', close?.total_counted],
              ['Diferencia', close?.diff_total],
              ['Apertura', openingTotal],
              ['Ingresos adicionales', extrasTotal],
              ['Gastos', expensesTotal],
            ].map(([label, value]) => (
              <div key={label} className="cash-close-summary__metric">
                <span>{label}</span>
                <strong>{money(value)}</strong>
              </div>
            ))}
          </div>

          <div className="cash-close-summary__table-wrap">
            <table className="cash-close-summary__table">
              <thead>
                <tr>
                  {['Medio', 'Sistema', 'Contado', 'Diferencia'].map((heading) => (
                    <th key={heading} className={heading === 'Medio' ? 'cash-close-summary__left' : ''}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paymentRows.map(([label, system, counted, difference]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    {[system, counted, difference].map((value, index) => (
                      <td key={`${label}-${index}`}>
                        {money(value)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {close?.remarks && (
            <p className="cash-close-summary__remarks">
              <strong>Observaciones:</strong> {close.remarks}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
