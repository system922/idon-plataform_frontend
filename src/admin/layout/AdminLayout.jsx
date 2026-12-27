/**
 * Layout principal del panel admin IDON.
 * Sidebar fijo a la izquierda, contenido ocupa el espacio restante.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { FiMenu } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../context/SessionContext'; 
import SidebarModern from '../../components/SidebarModern';
import Footer from '../../components/common/Footer';
import { ADMIN_MENU } from '../config/adminMenu';
import { getRoleDashboardPath } from '../../utils/roleNavigation';

export default function AdminLayout({ children }) { 
  const { user, logout } = useSession(); 
  const navigate = useNavigate();
  
  const [collapsed,   setCollapsed]   = useState(false);
  const [mobileOpen,  setMobileOpen]  = useState(false);
  const [isMobile,    setIsMobile]    = useState(false);

  // Redirigir si no es admin
  useEffect(() => {
    if (user && user.userType !== 'admin_idon') {
      navigate(getRoleDashboardPath(user), { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');

    const applyMode = (mobile) => {
      setIsMobile(mobile);
      if (mobile) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        setMobileOpen(false);
      } else {
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        setMobileOpen(false);
      }
    };

    const handleChange = (e) => applyMode(e.matches);
    applyMode(mq.matches);
    mq.addEventListener('change', handleChange);

    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = event => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  // Manejar logout
  const handleLogout = useCallback(async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  }, [logout, navigate]);

  return (
    <div className="admin-layout">
      {/* ── Barra superior móvil (hamburger + logo) ── */}
      {isMobile && (
        <div className="admin-mobile-topbar">
          <button
            type="button"
            className="admin-mobile-hamburger"
            onClick={() => setMobileOpen(v => !v)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileOpen}
            aria-controls="admin-sidebar"
          >
            <FiMenu size={20} />
          </button>
          <span className="admin-mobile-logo">
            <span style={{ color: '#ffffff' }}>ID</span>
            <span style={{ color: '#ff8c42' }}>ON</span>
          </span>
        </div>
      )}

      {/* ── Backdrop (cierra sidebar al tocar fuera) ── */}
      {mobileOpen && (
        <button
          type="button"
          className="admin-mobile-backdrop"
          onClick={closeMobile}
          aria-label="Cerrar menú"
        />
      )}

      {/* ── Sidebar ── */}
      <div
        id="admin-sidebar"
        className={`admin-sidebar-wrapper ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
      >
        <SidebarModern
          user={user}
          menu={ADMIN_MENU}
          onLogout={handleLogout}
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          onMobileClose={closeMobile}
        />
      </div>

      {/* ── Contenido principal ── */}
      <main className="admin-content-area">
        <div className="admin-content-inner">
          {children}
        </div>
        <Footer />
      </main>
    </div>
  );
}