// src/admin/pages/commercial/PendingPayments.jsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiDollarSign, FiCheckCircle,
  FiRefreshCw, FiSend, FiEdit, FiSearch, FiFileText,
  FiExternalLink
} from 'react-icons/fi';
import PageTemplate from '../../components/PageTemplate';
import Modal from '../../components/General/Modal';
import { useAlert, useConfirm } from '../../context/ConfirmContext';
import { adminApi } from '../../config/api';

const parseDaysRemaining = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const days = Number(value);
  return Number.isFinite(days) ? days : null;
};

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDate = (value) => {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return date.toLocaleDateString('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export default function PendingPayments() {
  const navigate = useNavigate();
  const alert = useAlert();
  const { showConfirm } = useConfirm();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [payments, setPayments] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [actingId, setActingId] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [collectionHistory, setCollectionHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const historyRequestId = useRef(0);

  const fetchPayments = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      setError(null);
      const res = await adminApi.get('/admin/payments/pending');
      if (!Array.isArray(res.data)) {
        throw new Error('La respuesta de cobranza no tiene el formato esperado');
      }
      setPayments(res.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Error al cargar pagos pendientes'
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const loadCollectionHistory = useCallback(async (payment) => {
    const requestId = ++historyRequestId.current;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await adminApi.get(
        `/admin/payments/${encodeURIComponent(payment.sub_id)}/collection-history`
      );
      if (!Array.isArray(res.data)) {
        throw new Error('La respuesta del historial no tiene el formato esperado');
      }
      if (requestId === historyRequestId.current) {
        setCollectionHistory(res.data);
      }
    } catch (err) {
      if (requestId === historyRequestId.current) {
        setHistoryError(
          err.response?.data?.message ||
          err.response?.data?.error ||
          err.message ||
          'Error al cargar el historial de gestión'
        );
      }
    } finally {
      if (requestId === historyRequestId.current) setHistoryLoading(false);
    }
  }, []);

  const openCollectionHistory = (payment) => {
    setSelectedPayment(payment);
    setCollectionHistory([]);
    loadCollectionHistory(payment);
  };

  const closeCollectionHistory = () => {
    historyRequestId.current += 1;
    setSelectedPayment(null);
    setCollectionHistory([]);
    setHistoryError(null);
    setHistoryLoading(false);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchPayments(false);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSendPaymentLink = async (payment) => {
    if (!payment.client_email) {
      alert.error('No se puede enviar el enlace: el propietario no tiene un correo registrado.');
      return;
    }
    if (!await showConfirm({
      title: 'Enviar enlace de pago',
      message: `Se enviará al correo ${payment.client_email} un enlace por $${Number(payment.amount).toFixed(2)}.`,
      confirmText: 'Enviar enlace',
      cancelText: 'Cancelar',
      danger: false,
    })) return;

    setActingId(payment.id);
    try {
      await adminApi.post('/payphone/enviar-link-email', {
        amount: payment.amount,
        subscriptionId: payment.sub_id,
        businessId: payment.business_id,
        email: payment.client_email,
        businessName: payment.business_name,
      });
      await fetchPayments(false);
      if (selectedPayment?.sub_id === payment.sub_id) {
        await loadCollectionHistory(payment);
      }
      await alert.success('El enlace de pago fue enviado al correo del propietario.', 'Enlace de Pago Enviado');
    } catch (err) {
      alert.error(
        'No se pudo enviar el enlace: ' +
        (err.response?.data?.error || err.response?.data?.message || err.message)
      );
    } finally {
      setActingId(null);
    }
  };

  const handleRegisterPayment = (payment) => {
    navigate(`/admin/payments?businessId=${encodeURIComponent(payment.business_id)}`);
  };

  const filteredPayments = useMemo(() => {
    let filtered = payments;

    if (filterStatus !== 'all') {
      if (filterStatus === 'overdue') {
        filtered = filtered.filter(p => {
          const days = parseDaysRemaining(p.days_remaining);
          return days !== null && days < 0;
        });
      } else if (filterStatus === 'due_soon') {
        filtered = filtered.filter(p => {
          const days = parseDaysRemaining(p.days_remaining);
          return days !== null && days >= 0;
        });
      } else if (filterStatus === 'suspended') {
        filtered = filtered.filter(p => p.subscription_status === 'suspended');
      } else {
        filtered = filtered.filter(p => p.status === filterStatus);
      }
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(p => [
        p.client_name,
        p.client_email,
        p.business_name,
      ].some(value => value?.toLowerCase().includes(term)));
    }

    return filtered;
  }, [payments, filterStatus, searchTerm]);

  const summaryStats = useMemo(() => {
    const total = payments.length;
    const overduePayments = payments.filter(p => {
      const days = parseDaysRemaining(p.days_remaining);
      return days !== null && days < 0;
    });
    const dueSoonPayments = payments.filter(p => {
      const days = parseDaysRemaining(p.days_remaining);
      return days !== null && days >= 0 && days <= 7;
    });
    const totalAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const overdueAmount = overduePayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const dueSoonAmount = dueSoonPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const suspended = payments.filter(p => p.subscription_status === 'suspended').length;
    return {
      total,
      overdue: overduePayments.length,
      dueSoon: dueSoonPayments.length,
      totalAmount,
      overdueAmount,
      dueSoonAmount,
      suspended,
    };
  }, [payments]);

  const getStatusBadge = (status) => {
    const badges = {
      overdue: { color: '#ef4444', label: 'Vencido' },
      due_soon: { color: '#f59e0b', label: 'Por vencer' },
      pending: { color: '#3b82f6', label: 'Pago inicial pendiente' },
      suspended: { color: '#8b5cf6', label: 'Suspendido' },
    };
    const badge = badges[status] || badges.pending;
    return (
      <span className={`payment-status-badge ${status}`} style={{ background: `${badge.color}20`, color: badge.color }}>
        {badge.label}
      </span>
    );
  };

  const getDaysBadge = (days) => {
    const remaining = parseDaysRemaining(days);
    if (remaining === null) {
      return <span className="days-badge info">Sin fecha</span>;
    }
    if (remaining < 0) {
      return <span className="days-badge critical">{Math.abs(remaining)} días vencido</span>;
    } else if (remaining === 0) {
      return <span className="days-badge critical">Vence hoy</span>;
    } else if (remaining <= 3) {
      return <span className="days-badge warning">{remaining} días restantes</span>;
    } else {
      return <span className="days-badge info">{remaining} días restantes</span>;
    }
  };

  if (loading) {
    return (
      <PageTemplate
        title="Pagos pendientes"
        subtitle="Cobros vencidos y pagos con vencimiento durante los próximos 7 días"
        theme="admin"
        loading={true}
        loadingVariant="table"
      />
    );
  }

  if (error && payments.length === 0) {
    return (
      <PageTemplate
        title="Pagos pendientes"
        subtitle="Cobros vencidos y pagos con vencimiento durante los próximos 7 días"
        theme="admin"
        error={error}
        onRetry={() => fetchPayments()}
      />
    );
  }

  return (
    <PageTemplate
      title="Pagos pendientes"
      subtitle="Cobros vencidos y pagos con vencimiento durante los próximos 7 días"
      theme="admin"
      error={error}
      onRetry={() => fetchPayments()}
      headerAction={
        <button onClick={handleRefresh} className="dashboard-refresh-btn-header" disabled={refreshing}>
          <FiRefreshCw size={18} className={refreshing ? 'spinning' : ''} />
          <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      }
    >
      <div className="pending-payments-container">
        <section className="pending-payments-summary rd-kpi-strip" aria-label="Indicadores de cobranza">
          <div className="rd-kpi">
            <div className="rd-kpi-label">Vencidos</div>
            <div className="rd-kpi-value">{summaryStats.overdue}</div>
            <div className="rd-kpi-meta">{formatCurrency(summaryStats.overdueAmount)} por cobrar</div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Por vencer · 7 días</div>
            <div className="rd-kpi-value">{summaryStats.dueSoon}</div>
            <div className="rd-kpi-meta">{formatCurrency(summaryStats.dueSoonAmount)} próximos</div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Monto por cobrar</div>
            <div className="rd-kpi-value">{formatCurrency(summaryStats.totalAmount)}</div>
            <div className="rd-kpi-meta">Saldo en cobranza</div>
          </div>
          <div className="rd-kpi">
            <div className="rd-kpi-label">Cuentas en gestión</div>
            <div className="rd-kpi-value">{summaryStats.total}</div>
            <div className="rd-kpi-meta">{summaryStats.suspended} suspendidas</div>
          </div>
        </section>

        <section className="pending-payments-toolbar" aria-label="Filtros de cobranza">
          <label className="pending-search">
            <FiSearch size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder="Buscar cliente, negocio o correo"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </label>
          <label className="pending-status-filter">
            <span>Estado</span>
            <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}>
              <option value="all">Todos</option>
              <option value="overdue">Vencidos</option>
              <option value="due_soon">Por vencer</option>
              <option value="pending">Pago inicial pendiente</option>
              <option value="suspended">Suspendidos</option>
            </select>
          </label>
          {(searchTerm || filterStatus !== 'all') && (
            <button
              type="button"
              className="pending-clear-filters"
              onClick={() => {
                setSearchTerm('');
                setFilterStatus('all');
              }}
            >
              Limpiar filtros
            </button>
          )}
        </section>

        <section className="pending-payments-table-section" aria-label="Cuentas pendientes de cobro">
          <div className="pending-table-heading">
            <div>
              <h2>Cuentas pendientes de cobro</h2>
              <p>{filteredPayments.length} de {payments.length} cuentas</p>
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="pending-empty-state">
              <FiCheckCircle size={32} />
              <p>
                {payments.length === 0
                  ? 'No hay cuentas vencidas ni pagos próximos a vencer.'
                  : 'No hay cuentas que coincidan con los filtros.'}
              </p>
            </div>
          ) : (
            <div className="pending-payments-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Cliente / Negocio</th>
                    <th>Saldo</th>
                    <th>Fecha de vencimiento</th>
                    <th>Antigüedad</th>
                    <th>Último enlace</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        <button
                          type="button"
                          className="pending-client-link"
                          onClick={() => openCollectionHistory(payment)}
                          title="Ver historial de gestión"
                        >
                          <strong>{payment.client_name || 'Propietario no registrado'}</strong>
                          <span>{payment.business_name}</span>
                          <small>{payment.client_email || 'Sin correo registrado'}</small>
                        </button>
                      </td>
                      <td className="pending-amount">{formatCurrency(payment.amount)}</td>
                      <td>{formatDate(payment.due_date)}</td>
                      <td>{getDaysBadge(payment.days_remaining)}</td>
                      <td>{payment.last_link_at ? formatDateTime(payment.last_link_at) : 'Sin envíos'}</td>
                      <td>
                        {getStatusBadge(payment.status)}
                        {payment.subscription_status === 'suspended' && payment.status === 'overdue' && (
                          <span className="payment-status-badge suspended">Suspendida</span>
                        )}
                      </td>
                      <td>
                        <div className="pending-row-actions">
                          <button
                            type="button"
                            className="pending-action-link"
                            onClick={() => handleSendPaymentLink(payment)}
                            disabled={actingId === payment.id || !payment.client_email}
                            title={payment.client_email ? 'Enviar enlace de pago' : 'No hay correo registrado'}
                          >
                            <FiSend size={14} /> Enviar enlace
                          </button>
                          <button
                            type="button"
                            className="pending-action-record"
                            onClick={() => handleRegisterPayment(payment)}
                            disabled={payment.subscription_status === 'suspended'}
                            title={
                              payment.subscription_status === 'suspended'
                                ? 'Reactiva la suscripción antes de registrar un pago manual'
                                : 'Abrir el registro de pago y factura'
                            }
                          >
                            <FiEdit size={14} /> Registrar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      <Modal
        isOpen={Boolean(selectedPayment)}
        onClose={closeCollectionHistory}
        title="Bitácora de gestión"
        size="lg"
        className="pending-history-modal"
        overlayClassName="pending-history-overlay"
      >
        {selectedPayment && (
          <div className="pending-history-content">
            <div className="pending-history-customer">
              <div className="pending-history-customer-name">
                <h3>{selectedPayment.client_name || 'Propietario no registrado'}</h3>
                <p>{selectedPayment.business_name}</p>
                <span>{selectedPayment.client_email || 'Sin correo registrado'}</span>
              </div>
              <div className="pending-history-balance">
                <span>Saldo en gestión</span>
                <strong>{formatCurrency(selectedPayment.amount)}</strong>
                <small>
                  Vencimiento: {formatDate(selectedPayment.due_date)}
                </small>
              </div>
            </div>

            <div className="pending-history-heading">
              <div>
                <h3>Historial</h3>
                <p>Enlaces de pago y pagos registrados para esta suscripción</p>
              </div>
              <span>{collectionHistory.length} eventos</span>
            </div>

            {historyLoading && <div className="pending-history-message">Cargando historial...</div>}
            {historyError && (
              <div className="pending-history-error" role="alert">
                <span>{historyError}</span>
                <button type="button" onClick={() => loadCollectionHistory(selectedPayment)}>
                  Reintentar
                </button>
              </div>
            )}
            {!historyLoading && !historyError && collectionHistory.length === 0 && (
              <div className="pending-history-message">
                <FiFileText size={22} />
                <span>Aún no hay gestiones ni pagos registrados.</span>
              </div>
            )}
            {!historyLoading && !historyError && collectionHistory.length > 0 && (
              <ol className="pending-history-list">
                {collectionHistory.map((event) => (
                  <li className="pending-history-event" key={`${event.event_type}-${event.id}`}>
                    <span className={`pending-history-event-icon ${event.event_type}`}>
                      {event.event_type === 'payment_link' ? <FiSend size={15} /> : <FiDollarSign size={15} />}
                    </span>
                    <div className="pending-history-event-body">
                      <div className="pending-history-event-topline">
                        <strong>{event.title}</strong>
                        <span>{formatCurrency(event.amount)}</span>
                      </div>
                      <time>{formatDateTime(event.event_at)}</time>
                      {event.detail && <p>{event.detail}</p>}
                      {event.invoice_number && <p>Factura: {event.invoice_number}</p>}
                      {event.invoice_status && <p>Estado de factura: {event.invoice_status}</p>}
                      {event.payment_url && (
                        <a href={event.payment_url} target="_blank" rel="noopener noreferrer">
                          Abrir enlace <FiExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </Modal>
    </PageTemplate>
  );
}