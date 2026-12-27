// src/pages/InactiveUserPage.jsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FiUserX, FiAlertCircle, FiLogOut } from 'react-icons/fi';
import PageTemplate from '../components/PageTemplate';

export default function InactiveUserPage({ onLogout }) {
  const navigate = useNavigate();

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    }
    navigate('/login', { replace: true });
  };

  return (
    <PageTemplate>
      <div className="inactive-user-container" style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 'calc(100vh - 14px)',
        padding: '12px'
      }}>
        <div style={{
          maxWidth: '420px',
          width: '100%',
          background: 'white',
          borderRadius: 'var(--radius-standard)',
          padding: '24px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
          border: '1px solid #e8edf3',
          textAlign: 'center'
        }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 12px'
          }}>
            <FiUserX size={28} color="#ef4444" />
          </div>
          
          <h2 style={{ margin: '0 0 6px', fontSize: '19px', color: '#1a2332' }}>
            Cuenta Inactiva
          </h2>
          
          <p style={{ color: '#8a9bb5', fontSize: '14px', margin: '0 0 16px', lineHeight: '1.5' }}>
            Tu usuario está inhabilitado por el momento y no podrás iniciar sesión.
            Contacta al administrador de la empresa para que reactive tu acceso.
          </p>

          <div style={{
            background: '#fff7ed',
            borderRadius: 'var(--radius-standard)',
            padding: '10px 12px',
            border: '1px solid #fed7aa',
            marginBottom: '16px',
            textAlign: 'left',
            color: '#9a3412',
            fontSize: '12px',
            lineHeight: 1.5
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <FiAlertCircle size={16} style={{ color: '#f59e0b', marginTop: '2px', flexShrink: 0 }} />
              <span>
                Tu sesión se cerró automáticamente para proteger el acceso a la empresa.
              </span>
            </div>
          </div>

          <button
            onClick={handleLogout}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '10px 16px',
              background: '#ef4444',
              color: 'white',
              border: 'none',
              borderRadius: 'var(--radius-standard)',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              width: '100%',
              transition: 'background 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.background = '#dc2626'}
            onMouseLeave={(e) => e.target.style.background = '#ef4444'}
          >
            <FiLogOut size={18} />
            Cerrar Sesión
          </button>
        </div>
      </div>
    </PageTemplate>
  );
}