// src/pages/business/PaymentPendingPage.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { api, getOwnerBusinessHeaders } from '../../config/api';
import { BANK_ACCOUNTS, OWNER_INFO } from '../../config/paymentInstructions';
import {
  FiCreditCard,
  FiClock,
  FiLogOut,
  FiRefreshCw,
  FiAlertCircle,
  FiMail,
  FiUser,
  FiBriefcase,
  FiCheckCircle,
  FiInfo
} from 'react-icons/fi';

export default function PaymentPendingPage({ onLogout }) {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  
  const [copiedId, setCopiedId] = useState(null);
  const [businessName, setBusinessName] = useState('');
  const [amount, setAmount] = useState(0);
  const [plan, setPlan] = useState('Mensual');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(false);
  const [showMessage, setShowMessage] = useState(true);
  const [statusData, setStatusData] = useState(null);
  const [suspendedBusinessPayments, setSuspendedBusinessPayments] = useState([]);

  useEffect(() => {
    fetchBusinessInfo();
  }, []);

  const fetchBusinessInfo = async () => {
    try {
      setLoading(true);
      setError(null);
      setSuspendedBusinessPayments([]);
      const ownerBusinessId = user?.isOwner === true || user?.userType === 'owner'
        ? user?.businessId
        : null;

      if (
        ownerBusinessId &&
        String(user?.businessStatus || '').toLowerCase() === 'suspended'
      ) {
        const businessesResponse = await api.get('/owner/businesses');
        const ownedBusinesses = businessesResponse.data?.data;
        if (businessesResponse.data?.success !== true || !Array.isArray(ownedBusinesses)) {
          throw new Error('No se pudo cargar la lista de empresas del propietario.');
        }

        const businessPayments = await Promise.all(ownedBusinesses.map(async business => {
          const accountResponse = await api.get(
            `/owner/businesses/${encodeURIComponent(business.id)}/account`
          );
          const account = accountResponse.data?.data;
          if (accountResponse.data?.success !== true || !account) {
            throw new Error(`No se pudieron cargar los datos de pago de ${business.name}.`);
          }

          const subscription = account.subscription;
          if (business.is_active !== false && subscription?.status !== 'suspended') {
            return null;
          }

          const collection = account.collection_summary;
          const rawAmount = Number(collection?.amount ?? subscription?.total_amount ?? 0);
          const amount = Number.isFinite(rawAmount) ? rawAmount : 0;
          const billingPeriod = collection?.billing_period || subscription?.billing_period;

          return {
            id: business.id,
            name: collection?.business_name || account.business?.name || business.name,
            plan: ['annual', 'yearly'].includes(billingPeriod) ? 'Anual' : 'Mensual',
            amount,
            dueDate: collection?.due_date || subscription?.next_billing_at,
          };
        }));

        const suspendedPayments = businessPayments.filter(Boolean);
        if (suspendedPayments.length > 1) {
          const totalAmount = suspendedPayments.reduce(
            (total, business) => total + business.amount,
            0
          );
          setSuspendedBusinessPayments(suspendedPayments);
          setAmount(totalAmount);
          setStatus('suspended');
          setLoading(false);
          return;
        }
      }

      const response = await api.get(
        '/business-status/my-status',
        ownerBusinessId
          ? { headers: getOwnerBusinessHeaders(ownerBusinessId) }
          : undefined
      );
      const result = response.data;


      if (!result.ok) {
        throw new Error(result.error || 'Error al cargar datos');
      }

      const data = result.data;
      setStatusData(data);


      // EXTRAER DATOS DIRECTAMENTE DE data
      const name = data.business_name || 'Sin nombre';
      const amountValue = parseFloat(data.total_amount || 0);
      const dueDateValue = data.next_billing_at || '';
      const subscriptionStatus = data.subscription_status || '';
      
      let planValue = 'Mensual';
      if (data.billing_period === 'annual' || data.billing_period === 'yearly') {
        planValue = 'Anual';
      } else if (data.billing_period === 'monthly') {
        planValue = 'Mensual';
      }

      setBusinessName(name);
      setAmount(amountValue);
      setPlan(planValue);
      setDueDate(dueDateValue);
      setStatus(data.status || 'provisioned');

      setLoading(false);
    } catch (error) {
      console.error('Error obteniendo información de la empresa:', error);
      setError(error.response?.data?.message || error.message);
      setLoading(false);
    }
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    await fetchBusinessInfo();
    setChecking(false);
  };

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCloseMessage = () => {
    setShowMessage(false);
  };

  const handleLogout = async () => {
    try {
      await logout();
      if (onLogout) onLogout();
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
      navigate('/login', { replace: true });
    }
  };

  const formatAmount = (amount) => {
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount || 0);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'No disponible';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('es-EC', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return 'No disponible';
    }
  };

  // Determinar el título y mensaje según el estado
  const getPageContent = () => {
    const isProvisioned = status === 'provisioned';
    const isSuspended = status === 'suspended';
    const isApproved = status === 'approved';

    if (isProvisioned) {
      return {
        title: '¡Suscripción Creada!',
        subtitle: 'Tu empresa ha sido aprobada. Realiza el pago para activarla.',
        badge: 'Pendiente de pago',
        buttonText: 'Verificar estado'
      };
    }

    if (isSuspended) {
      return {
        title: 'Suscripción Suspendida',
        subtitle: 'Tu acceso está bloqueado. Realiza el pago pendiente para reactivarlo.',
        badge: 'Acceso Bloqueado',
        buttonText: 'Verificar estado'
      };
    }

    if (isApproved) {
      return {
        title: '¡Empresa aprobada!',
        subtitle: 'Tu empresa ha sido aprobada. El equipo IDON te contactará para la suscripción.',
        badge: 'En proceso',
        message: 'Tu empresa está aprobada. En breve recibirás información sobre el plan de suscripción.',
        buttonText: 'Verificar estado'
      };
    }

    return {
      title: 'Pago Pendiente',
      subtitle: 'Completa el proceso de pago para activar tu empresa.',
      badge: 'Pendiente de pago',
      message: 'Realiza el pago para activar tu suscripción y comenzar a usar IDON.',
      buttonText: 'Verificar estado'
    };
  };

  const content = getPageContent();
  const hasMultipleSuspendedBusinesses = suspendedBusinessPayments.length > 1;

  if (loading) {
    return (
      <div className="payment-pending-container">
        <div className="payment-pending-card">
          <div className="payment-pending-loading">
            <div className="spinner"></div>
            <p>Cargando información...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="payment-pending-container">
        <div className="payment-pending-card">
          <div className="payment-pending-error">
            <FiAlertCircle size={48} />
            <h2>Error al cargar</h2>
            <p>{error}</p>
            <button onClick={fetchBusinessInfo} className="btn-retry">
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="payment-pending-container">
      <div className="payment-pending-card">
        <div className="payment-pending-actions">
          <button
            onClick={handleCheckStatus}
            disabled={checking}
            className="btn-check-status"
          >
            <FiRefreshCw size={15} className={checking ? 'spinning' : ''} />
            {checking ? 'Verificando...' : content.buttonText}
          </button>
          <button
            onClick={handleLogout}
            className="btn-logout"
          >
            <FiLogOut size={15} />
            Cerrar sesión
          </button>
        </div>

        {/* Icono */}
        <div className="payment-pending-icon-wrapper">
          <div className="payment-pending-icon-circle">
            {status === 'suspended' ? (
              <FiAlertCircle size={40} />
            ) : (
              <FiCreditCard size={40} />
            )}
          </div>
        </div>

        {/* Título */}
        <h1 className="payment-pending-title">{content.title}</h1>
        <p className="payment-pending-subtitle">{content.subtitle}</p>
        
        {/* Badge de estado */}
        {status !== 'suspended' && (
          <div className="payment-pending-status-badge">
            <FiClock size={12} /> {content.badge}
          </div>
        )}

        {/* Información del negocio */}
        {hasMultipleSuspendedBusinesses ? (
          <div className="business-payment-list">
            {suspendedBusinessPayments.map(business => (
              <div className="business-payment-card" key={business.id}>
                <div className="business-payment-header">
                  <FiBriefcase size={16} />
                  <span>Información de la empresa</span>
                </div>
                <div className="business-payment-grid">
                  <div className="business-payment-item">
                    <span className="business-payment-label">Empresa</span>
                    <strong className="business-payment-value">{business.name || 'Sin nombre'}</strong>
                  </div>
                  <div className="business-payment-item">
                    <span className="business-payment-label">Plan</span>
                    <strong className="business-payment-value">{business.plan}</strong>
                  </div>
                  <div className="business-payment-item">
                    <span className="business-payment-label">Monto a pagar</span>
                    <strong className="business-payment-value amount">
                      {formatAmount(business.amount)}
                    </strong>
                  </div>
                  {business.dueDate && (
                    <div className="business-payment-item">
                      <span className="business-payment-label">Fecha vencimiento</span>
                      <strong className="business-payment-value">{formatDate(business.dueDate)}</strong>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div className="business-payment-total">
              <span>Total a pagar por {suspendedBusinessPayments.length} empresas</span>
              <strong className="business-payment-value amount">{formatAmount(amount)}</strong>
            </div>
          </div>
        ) : (
          <div className="business-payment-card">
            <div className="business-payment-header">
              <FiBriefcase size={16} />
              <span>Información de la empresa</span>
            </div>
            <div className="business-payment-grid">
              <div className="business-payment-item">
                <span className="business-payment-label">Empresa</span>
                <strong className="business-payment-value">{businessName || 'Sin nombre'}</strong>
              </div>
              <div className="business-payment-item">
                <span className="business-payment-label">Plan</span>
                <strong className="business-payment-value">{plan}</strong>
              </div>
              <div className="business-payment-item">
                <span className="business-payment-label">Monto a pagar</span>
                <strong className="business-payment-value amount">
                  {formatAmount(amount)}
                </strong>
              </div>
              {dueDate && (
                <div className="business-payment-item">
                  <span className="business-payment-label">Fecha vencimiento</span>
                  <strong className="business-payment-value">{formatDate(dueDate)}</strong>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mensaje */}
        {status === 'suspended' ? (
          <div className="payment-pending-message-box">
            <FiInfo size={18} className="message-icon" />
            <span>
              Tu suscripción ha sido suspendida. Para continuar, realiza una transferencia por el monto total de{' '}
              <strong className="amount-highlight">{formatAmount(amount)}</strong> a una de las siguientes cuentas.
            </span>
          </div>
        ) : content.message ? (
          <div className="payment-pending-message-box">
            <FiInfo size={18} className="message-icon" />
            <span>{content.message}</span>
          </div>
        ) : null}

        {status !== 'suspended' && (
          <p className="payment-pending-message-text">
            Para continuar, realiza una transferencia por el monto{hasMultipleSuspendedBusinesses ? ' total' : ''} de{' '}
            <strong className="amount-highlight">{formatAmount(amount)}</strong> a una de las siguientes cuentas.
          </p>
        )}

        {/* Información del titular */}
        <div className="owner-info-card">
          <h3 className="owner-info-title">
            <FiUser size={14} /> Titular de las cuentas
          </h3>
          <div className="owner-info-grid">
            <div className="owner-info-item">
              <span className="owner-info-label">Nombre:</span>
              <strong className="owner-info-value">{OWNER_INFO.fullName}</strong>
            </div>
            <div className="owner-info-item">
              <span className="owner-info-label">Cédula:</span>
              <strong className="owner-info-value">{OWNER_INFO.cedula}</strong>
            </div>
            <div className="owner-info-item">
              <span className="owner-info-label">Correo:</span>
              <strong className="owner-info-value">{OWNER_INFO.email}</strong>
            </div>
          </div>
        </div>

        {/* Cuentas bancarias */}
        <div className="banks-section">
          <p className="banks-title">
            <FiCreditCard size={14} /> Cuentas para transferencia
          </p>
          
          <div className="banks-grid">
            {BANK_ACCOUNTS.map((account) => (
              <div key={account.id} className="bank-card">
                <div className="bank-header">
                  {account.bankImage ? (
                    <img 
                      src={account.bankImage} 
                      alt={account.bankName} 
                      className="bank-image"
                    />
                  ) : (
                    <div className="bank-initial">
                      {account.bankName.charAt(0)}
                    </div>
                  )}
                  <div className="bank-info">
                    <div className="bank-name">{account.bankName}</div>
                    <div className="bank-type">{account.accountType}</div>
                  </div>
                </div>
                
                <div className="bank-body">
                  <div className="bank-holder">
                    Titular: {account.accountHolder}
                  </div>
                  <div className="bank-number-wrapper">
                    <div className="bank-number">{account.accountNumber}</div>
                    <button
                      onClick={() => copyToClipboard(account.accountNumber, account.id)}
                      className={`copy-btn ${copiedId === account.id ? 'copied' : ''}`}
                    >
                      {copiedId === account.id ? (
                        <><FiCheckCircle size={14} /> Copiado</>
                      ) : (
                        <><FiRefreshCw size={14} /> Copiar</>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Nota importante */}
        <div className="payment-note-card">
          <FiMail size={16} />
          <span>
            Una vez realizado el pago, envía el comprobante a tu asesor IDON para activar tu cuenta 
            en un plazo de <strong>5 a 10 minutos</strong>.
          </span>
        </div>

      </div>
    </div>
  );
}