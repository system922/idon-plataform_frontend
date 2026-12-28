import React, { useEffect, useState } from 'react';
import { FiAlertCircle, FiCreditCard, FiRefreshCw } from 'react-icons/fi';
import { api } from '../../config/api';
import { BANK_ACCOUNTS, OWNER_INFO } from '../../config/paymentInstructions';
import Modal from '../General/Modal';
import '../../styles/General/Components/SuspendedBusinessModal.css';

const formatDate = value => {
  if (!value) return 'No disponible';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'No disponible'
    : date.toLocaleDateString('es-EC', { day: '2-digit', month: 'long', year: 'numeric' });
};

const formatAmount = value => new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD',
}).format(Number(value) || 0);

const getDaysRemainingLabel = value => {
  if (value === null || value === undefined || value === '') return 'Sin fecha';
  const days = Number(value);
  if (!Number.isFinite(days)) return 'Sin fecha';
  if (days < 0) return `${Math.abs(days)} ${Math.abs(days) === 1 ? 'día vencido' : 'días vencidos'}`;
  if (days === 0) return 'Vence hoy';
  return `${days} ${days === 1 ? 'día restante' : 'días restantes'}`;
};

const collectionStatusLabels = {
  overdue: 'Vencido',
  due_soon: 'Por vencer',
  pending: 'Pago inicial pendiente',
  suspended: 'Suspendida',
};

export default function SuspendedBusinessModal({ business, onClose }) {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPaymentAccounts, setShowPaymentAccounts] = useState(false);

  useEffect(() => {
    if (!business) {
      document.body.classList.remove('suspended-business-modal-open');
      return undefined;
    }

    document.body.classList.add('suspended-business-modal-open');
    return () => {
      document.body.classList.remove('suspended-business-modal-open');
    };
  }, [business]);

  useEffect(() => {
    if (!business?.id) {
      setAccount(null);
      setError('');
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError('');
    setAccount(null);
    setShowPaymentAccounts(false);

    api.get(`/owner/businesses/${encodeURIComponent(business.id)}/account`)
      .then(response => {
        const data = response.data?.data;
        if (response.data?.success !== true || !data) {
          throw new Error('El servidor devolvió datos de facturación inválidos.');
        }
        if (active) setAccount(data);
      })
      .catch(requestError => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
            requestError.response?.data?.error ||
            requestError.message ||
            'No se pudieron cargar los detalles de pago.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [business?.id]);

  const subscription = account?.subscription;
  const collection = account?.collection_summary;
  const statusLabel = collectionStatusLabels[collection?.status] ||
    (subscription?.status === 'suspended' ? 'Suspendida' : 'No disponible');
  const blockedAsSuspended = business?.isSuspended ||
    business?.businessStatus === 'suspended';

  return (
    <Modal
      isOpen={Boolean(business)}
      onClose={onClose}
      title={blockedAsSuspended ? 'Empresa suspendida' : 'Empresa no disponible'}
      size="md"
      className="suspended-business-modal"
      overlayClassName="suspended-business-modal-overlay"
    >
      <div className="suspended-business-content">
        <div className="suspended-business-alert" role="alert">
          <FiAlertCircle size={17} aria-hidden="true" />
          <p>
            {blockedAsSuspended
              ? 'El acceso está suspendido. Tus otras empresas activas siguen disponibles.'
              : 'Esta empresa no está activa en este momento.'}
          </p>
        </div>

        {loading && (
          <p className="suspended-business-status" role="status">
            <FiRefreshCw aria-hidden="true" /> Cargando detalles de suscripción…
          </p>
        )}

        {error && <p className="suspended-business-error" role="alert">{error}</p>}

        {account && (collection || subscription) && (
          <section className="suspended-business-billing" aria-labelledby="suspended-business-billing-title">
            <div className="suspended-business-billing-heading">
              <h3 id="suspended-business-billing-title">
                <FiCreditCard size={16} aria-hidden="true" />
                Datos para reactivar
              </h3>
              <div className="suspended-business-badges">
                <span className={`suspended-business-badge ${collection?.status || 'suspended'}`}>
                  {statusLabel}
                </span>
                {collection?.subscription_status === 'suspended' && collection?.status === 'overdue' && (
                  <span className="suspended-business-badge suspended">Suspendida</span>
                )}
              </div>
            </div>

            <dl className="suspended-business-details">
              <div>
                <dt>Empresa</dt>
                <dd>{collection?.business_name || business?.name || 'No disponible'}</dd>
              </div>
              <div>
                <dt>Propietario</dt>
                <dd>{collection?.client_name || 'No registrado'}</dd>
              </div>
              <div>
                <dt>Correo</dt>
                <dd>{collection?.client_email || 'No registrado'}</dd>
              </div>
              <div>
                <dt>Monto</dt>
                <dd className="suspended-business-amount">
                  {formatAmount(collection?.amount ?? subscription?.total_amount)}
                </dd>
              </div>
              <div>
                <dt>Vencimiento</dt>
                <dd>{formatDate(collection?.due_date || subscription?.next_billing_at)}</dd>
              </div>
              <div>
                <dt>Antigüedad</dt>
                <dd>{getDaysRemainingLabel(collection?.days_remaining)}</dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>
                  {collection?.billing_period === 'annual'
                    ? 'Anual'
                    : collection?.billing_period === 'monthly'
                      ? 'Mensual'
                      : 'No disponible'}
                </dd>
              </div>
              {(business?.suspendedAt || subscription?.suspended_at) && (
                <div>
                  <dt>Fecha de suspensión</dt>
                  <dd>{formatDate(business?.suspendedAt || subscription?.suspended_at)}</dd>
                </div>
              )}
            </dl>

            <p className="suspended-business-next-step">
              Para recuperar el acceso,{' '}
              <button
                type="button"
                className="suspended-business-payment-link"
                aria-label="Mostrar cuentas bancarias para el pago"
                aria-expanded={showPaymentAccounts}
                aria-controls="suspended-payment-accounts"
                onClick={() => setShowPaymentAccounts(open => !open)}
              >
                haz clic aquí
              </button>
              , realiza el pago correspondiente y envía el comprobante.
            </p>

            <section
              id="suspended-payment-accounts"
              className="suspended-business-payment-accounts"
              aria-label="Cuentas para realizar el pago"
              hidden={!showPaymentAccounts}
            >
              <p>
                Transfiere {formatAmount(collection?.amount ?? subscription?.total_amount)} a esta cuenta:
              </p>
              <dl>
                {BANK_ACCOUNTS.slice(0, 1).map(bankAccount => (
                  <div key={bankAccount.id}>
                    <dt>{bankAccount.bankName} · {bankAccount.accountType}</dt>
                    <dd>{bankAccount.accountNumber}</dd>
                  </div>
                ))}
              </dl>
              <p className="suspended-business-payment-holder">
                Titular: <strong>{OWNER_INFO.fullName}</strong> · Cédula: <strong>{OWNER_INFO.cedula}</strong>
              </p>
              <p className="suspended-business-payment-contact">
                Envía el comprobante a{' '}
                <a href="mailto:soporte@idonplataform.site?subject=Comprobante%20de%20pago">
                  soporte@idonplataform.site
                </a>.
              </p>
            </section>
          </section>
        )}

        {account && !collection && !subscription && (
          <p className="suspended-business-status">
            No se encontró una suscripción para esta empresa. Contacta a soporte para revisar su estado.
          </p>
        )}

        <div className="suspended-business-actions">
          <button type="button" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </Modal>
  );
}
