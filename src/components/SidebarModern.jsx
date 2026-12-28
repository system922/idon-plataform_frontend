import React, { useId, useState, useRef, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FiAlertCircle, FiBriefcase, FiChevronDown, FiChevronUp,
  FiLock, FiLogOut, FiMapPin, FiMenu, FiUnlock, FiUser,
} from 'react-icons/fi';
import {
  Activity, Award, BadgePercent, BarChart3, Bell, BellRing, Bike, BookOpen,
  Box, Boxes, Building, CalendarClock, CalendarDays, CalendarOff, CalendarX,
  CheckCircle, Circle, ClipboardCheck, ClipboardList, Clock, CreditCard,
  DollarSign, Droplet, Factory, FileCheck2, FileMinus, FilePlus, FileSpreadsheet,
  FileText, FileX2, Filter, Flag, Gift, GitBranch, Globe, HandCoins, History,
  LayoutDashboard, LayoutGrid, Layers, List, ListOrdered, Lock, Mail, Map as MapIcon,
  MapPin, Monitor, Package, PackageCheck, Percent, Plug, PlusCircle, Printer,
  QrCode, Receipt, RefreshCw, Repeat, RotateCcw, Scale, ScrollText, Search,
  Settings, Share2, ShieldCheck, ShoppingBag, ShoppingCart, SlidersHorizontal,
  Smartphone, Star, Store, Target, Ticket, Timer, TrendingUp, Truck, UserCheck,
  Users, Utensils, Wallet, ArrowUpRight,
} from 'lucide-react';
import {IconTextButton, ButtonGroup } from './General/Button';
import { getRoleLabel } from '../utils/roleLabels';
import SuspendedBusinessModal from './Owner/SuspendedBusinessModal';


const SIDEBAR_ICON_COMPONENTS = {
  scale: Scale,
  lock: Lock,
  'arrow-up-right': ArrowUpRight,
  'hand-coins': HandCoins,
  plug: Plug,
  receipt: Receipt,
  'file-spreadsheet': FileSpreadsheet,
  gift: Gift,
  boxes: Boxes,
  'clipboard-check': ClipboardCheck,
  'calendar-days': CalendarDays,
  'calendar-x': CalendarX,
  history: History,
  globe: Globe,
  'credit-card': CreditCard,
  repeat: Repeat,
  'bell-ring': BellRing,
  list: List,
  'scroll-text': ScrollText,
  'layout-dashboard': LayoutDashboard,
  truck: Truck,
  store: Store,
  'shield-check': ShieldCheck,
  settings: Settings,
  users: Users,
  'trending-up': TrendingUp,
  mail: Mail,
  filter: Filter,
  bike: Bike,
  'shopping-bag': ShoppingBag,
  'dollar-sign': DollarSign,
  'map-pin': MapPin,
  map: MapIcon,
  'shopping-cart': ShoppingCart,
  'layout-grid': LayoutGrid,
  ticket: Ticket,
  'clipboard-list': ClipboardList,
  search: Search,
  'share-2': Share2,
  'file-minus': FileMinus,
  'file-plus': FilePlus,
  'file-text': FileText,
  'file-percent': Percent,
  'file-check-2': FileCheck2,
  'file-x-2': FileX2,
  clock: Clock,
  'calendar-off': CalendarOff,
  wallet: Wallet,
  target: Target,
  'calendar-clock': CalendarClock,
  'sliders-horizontal': SlidersHorizontal,
  layers: Layers,
  package: Package,
  bell: Bell,
  monitor: Monitor,
  flag: Flag,
  'book-open': BookOpen,
  utensils: Utensils,
  timer: Timer,
  award: Award,
  star: Star,
  'plus-circle': PlusCircle,
  'qr-code': QrCode,
  activity: Activity,
  'badge-percent': BadgePercent,
  printer: Printer,
  'rotate-ccw': RotateCcw,
  droplet: Droplet,
  'check-circle': CheckCircle,
  smartphone: Smartphone,
  'list-ordered': ListOrdered,
  'bar-chart-3': BarChart3,
  box: Box,
  'git-branch': GitBranch,
  factory: Factory,
  'package-check': PackageCheck,
  'refresh-cw': RefreshCw,
  'user-check': UserCheck,
  circle: Circle,
  building: Building,
};

export const resolveMappedSidebarIcon = (iconCode, size = 15) => {
  const normalizedCode = typeof iconCode === 'string'
    ? iconCode.trim().toLowerCase()
    : '';
  const Icon = SIDEBAR_ICON_COMPONENTS[normalizedCode];
  return Icon ? <Icon size={size} /> : null;
};

const resolveIcon = (icon) =>
  typeof icon === 'string'
    ? (resolveMappedSidebarIcon(icon, 17) || resolveMappedSidebarIcon('circle', 17))
    : (icon || null);

const OWNER_CONTROL_LINKS = [
  { label: 'Dashboard', path: '/owner/dashboard', icon: 'layout-dashboard' },
  { label: 'Auditoría', path: '/owner/audit', icon: 'file-text' }
];

const getReadablePages = (navigation, moduleCode) =>
  navigation?.modules
    ?.find(module => module.code === moduleCode)
    ?.pages
    ?.filter(page => page?.code && page.permissions?.canView === true) || [];

const getModuleIconCode = (navigation, moduleCode) =>
  navigation?.modules?.find(module => module.code === moduleCode)?.icon_code;

/* Obtiene el nombre real del usuario probando todos los campos posibles */
const getUserName = (user) => {
  const firstName = String(user?.firstName || user?.first_name || '').trim();
  const lastName = String(user?.lastName || user?.last_name || '').trim();
  const displayName = [
    firstName.split(/\s+/)[0],
    lastName.split(/\s+/)[0]
  ].filter(Boolean).join(' ');

  if (displayName) return displayName;

  const fullName = String(
    user?.name || user?.nombre || user?.fullName || user?.full_name || ''
  ).trim();
  if (fullName) return fullName.split(/\s+/).slice(0, 2).join(' ');

  return user?.username || 'Usuario';
};

/* Obtiene iniciales para el avatar de fallback */
const getInitials = (name = '') =>
  name.trim().split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'U';

/* ─────────────────────────────────────────────
   MenuItem individual
───────────────────────────────────────────── */
function MenuItem({ item, isActive, onClick, isCollapsed = false }) {
  const className = `menu-item ${isActive ? 'active' : ''}`;
  const content = (
    <>
      {item.icon && <span className="menu-icon">{resolveIcon(item.icon)}</span>}
      {!isCollapsed && <span className="menu-label">{item.label}</span>}
    </>
  );

  if (!item.path) {
    return (
      <button
        type="button"
        className={className}
        onClick={onClick}
        title={item.label}
        aria-label={isCollapsed ? item.label : undefined}
        aria-current={isActive ? 'page' : undefined}
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      to={item.path}
      className={className}
      onClick={onClick}
      title={item.label}
      aria-label={isCollapsed ? item.label : undefined}
      aria-current={isActive ? 'page' : undefined}
    >
      {content}
    </Link>
  );
}

/* ─────────────────────────────────────────────
   MenuSection expandible
───────────────────────────────────────────── */
function MenuSection({
  section,
  isCollapsed,
  currentPath,
  expanded,
  onToggle,
  onMobileClose,
}) {
  const sectionKey = section.section || section.label || '';
  const hasItems   = Array.isArray(section.items) && section.items.length > 0;
  const sectionId = `sidebar-section-${useId()}`;
  const isItemActive = item =>
    item?.isActive === true ||
    currentPath === item?.path ||
    (item?.path && currentPath === item.path.split('?')[0]);
  const hasActiveItem = hasItems &&
    section.items.some(isItemActive);

  const isSectionActive = hasItems
    ? section.items.some(i =>
        i.isActive === true ||
        currentPath === i.path ||
        (i.path && (currentPath === i.path.split('?')[0] ||
          currentPath.startsWith(i.path.split('?')[0] + '/')))
      )
    : currentPath === section.path;

  const sectionContent = (
    <>
      <span className="section-icon">{resolveIcon(section.icon)}</span>
      {!isCollapsed && (
        <>
          <span className="section-label">{sectionKey}</span>
          {hasItems && (
            <span className={`section-chevron ${expanded ? 'rotated' : ''}`}>
              <FiChevronDown size={14} />
            </span>
          )}
        </>
      )}
    </>
  );

  if (!hasItems && section.path) {
    return (
      <div className="menu-section">
        <Link
          to={section.path}
          className={`section-header ${isSectionActive ? 'active' : ''}`}
          onClick={onMobileClose}
          title={isCollapsed ? sectionKey : undefined}
          aria-label={isCollapsed ? sectionKey : undefined}
          aria-current={isSectionActive ? 'page' : undefined}
        >
          {sectionContent}
        </Link>
      </div>
    );
  }

  return (
    <div className="menu-section">
      <button
        type="button"
        className={`section-header ${isSectionActive ? 'active' : ''} ${expanded ? 'expanded' : ''}`}
        onClick={() => section.onClick ? section.onClick() : onToggle(sectionKey)}
        title={isCollapsed ? sectionKey : undefined}
        aria-label={isCollapsed ? sectionKey : undefined}
        aria-expanded={hasItems ? expanded : undefined}
        aria-controls={hasItems && expanded && !isCollapsed ? sectionId : undefined}
      >
        {sectionContent}
      </button>

      {hasItems && expanded && !isCollapsed && (
        <div
          className={`section-items ${hasActiveItem ? 'has-active-item' : ''}`}
          id={sectionId}
        >
          {section.items.map((item, idx) => (
            <MenuItem
              key={item.path || item.code || `${item.label || 'item'}-${idx}`}
              item={item}
              isActive={isItemActive(item)}
              onClick={item.onClick || onMobileClose}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const isOwnerBusinessBlocked = business => {
  const suspendedStatus = [
    business?.businessStatus,
    business?.status,
    business?.subscriptionStatus,
  ].some(value => String(value || '').toLowerCase() === 'suspended');

  return Boolean(
    business?.isAccessBlocked ||
    business?.isSuspended ||
    suspendedStatus
  );
};

function OwnerTreeMenu({
  businesses,
  businessNavigations,
  loading,
  error,
  navigationError,
  selectedBusinessId,
  onSelectBusiness,
  isCollapsed,
  currentPath,
  currentSearch,
  onMobileClose,
}) {
  const [expandedBusinesses, setExpandedBusinesses] = useState({});
  const [expandedSections, setExpandedSections] = useState({
    'owner:center': true,
  });
  const [selectedBlockedBusiness, setSelectedBlockedBusiness] = useState(null);
  const [businessSelectionError, setBusinessSelectionError] = useState('');
  const [businessSelectionPending, setBusinessSelectionPending] = useState(false);
  const navigate = useNavigate();
  const currentBusinessId = new URLSearchParams(currentSearch).get('businessId');
  const suspendedBusinessId = new URLSearchParams(currentSearch).get('businessSuspendedId');
  const navigableBusinesses = useMemo(() => businesses.filter(business =>
    !isOwnerBusinessBlocked(business)
  ), [businesses]);

  useEffect(() => {
    if (!suspendedBusinessId) return;
    const business = businesses.find(
      item => String(item.id) === String(suspendedBusinessId)
    );
    if (business) setSelectedBlockedBusiness(business);
  }, [businesses, suspendedBusinessId]);

  const toggleBusiness = async business => {
    const key = String(business.id);
    const isBlocked = isOwnerBusinessBlocked(business);
    if (isBlocked) {
      setSelectedBlockedBusiness(business);
      return;
    }
    setExpandedBusinesses(current => ({
      ...current,
      [key]: !current[key],
    }));

    const needsUrlChange = currentBusinessId !== key;
    if (businessSelectionPending) return;

    const result = await selectOwnerBusiness(key);
    if (!result?.success) return;
    if (!needsUrlChange) return;

    const params = new URLSearchParams(currentSearch);
    params.set('businessId', key);
    params.delete('businessSuspendedId');
    navigate({
      pathname: currentPath,
      search: `?${params.toString()}`,
    });
  };

  const closeBlockedBusiness = () => {
    setSelectedBlockedBusiness(null);
    const params = new URLSearchParams(currentSearch);
    params.delete('businessSuspendedId');
    const search = params.toString();
    navigate({
      pathname: currentPath,
      search: search ? `?${search}` : '',
    }, { replace: true });
  };

  const selectOwnerBusiness = async businessId => {
    const key = String(businessId);
    if (String(selectedBusinessId || '') === key || !onSelectBusiness) {
      return { success: true };
    }
    if (businessSelectionPending) {
      return { success: false };
    }

    setBusinessSelectionError('');
    setBusinessSelectionPending(true);
    let result;
    try {
      result = await onSelectBusiness(key);
    } catch (selectionError) {
      result = {
        success: false,
        error: selectionError.message,
      };
    } finally {
      setBusinessSelectionPending(false);
    }

    if (!result?.success) {
      setBusinessSelectionError(
        result?.error || 'No se pudo cambiar la empresa seleccionada.'
      );
    }
    return result;
  };

  const handleBusinessItemClick = (businessId, path) => async event => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    onMobileClose?.();
    if (businessSelectionPending) {
      event.preventDefault();
      return;
    }
    if (
      String(selectedBusinessId || '') === String(businessId) ||
      !onSelectBusiness
    ) {
      return;
    }

    event.preventDefault();
    const result = await selectOwnerBusiness(businessId);
    if (result?.success) navigate(path);
  };

  const ownerConfigPath = (business, path) =>
    `${path}?businessId=${encodeURIComponent(business.id)}`;

  const toggleSection = (sectionKey) => {
    setExpandedSections(current => ({
      ...current,
      [sectionKey]: !current[sectionKey],
    }));
  };

  const moduleSections = useMemo(() => {
    const reportItems = new Map();
    const sriItems = new Map();
    const moduleIconCodes = {};
    navigableBusinesses.forEach(business => {
      const businessKey = String(business.id);
      const navigation = businessNavigations[businessKey];
      const reportsIconCode = getModuleIconCode(navigation, 'reports');
      const einvoicingIconCode = getModuleIconCode(navigation, 'einvoicing');
      if (!moduleIconCodes.reports) {
        moduleIconCodes.reports = reportsIconCode;
      }
      if (!moduleIconCodes.einvoicing) {
        moduleIconCodes.einvoicing = einvoicingIconCode;
      }
      getReadablePages(navigation, 'reports').forEach(page => {
        if (!reportItems.has(page.code)) {
          reportItems.set(page.code, {
            ...page,
            businessId: businessKey,
            moduleIconCode: reportsIconCode,
          });
        }
      });

      getReadablePages(navigation, 'einvoicing').forEach(page => {
        if (!sriItems.has(page.code)) {
          sriItems.set(page.code, {
            ...page,
            businessId: businessKey,
            moduleIconCode: einvoicingIconCode,
          });
        }
      });
    });

    return [
      reportItems.size > 0 && {
        key: 'owner:reports',
        section: 'Reportes',
        icon: resolveMappedSidebarIcon(moduleIconCodes.reports, 17) ||
          resolveMappedSidebarIcon('circle', 17),
        iconCode: moduleIconCodes.reports,
        moduleCode: 'reports',
        pages: [...reportItems.values()],
      },
      sriItems.size > 0 && {
        key: 'owner:einvoicing',
        section: 'Tributación SRI',
        icon: resolveMappedSidebarIcon(moduleIconCodes.einvoicing, 17) ||
          resolveMappedSidebarIcon('circle', 17),
        iconCode: moduleIconCodes.einvoicing,
        moduleCode: 'einvoicing',
        pages: [...sriItems.values()],
      },
    ].filter(Boolean);
  }, [businessNavigations, navigableBusinesses]);

  return (
    <div className="owner-tree-menu" aria-busy={businessSelectionPending}>
      {loading && !isCollapsed && (
        <p className="owner-tree-status" role="status">Cargando empresas…</p>
      )}
      {error && !isCollapsed && (
        <p className="owner-tree-status is-error" role="alert">{error}</p>
      )}
      {navigationError && !isCollapsed && (
        <p className="owner-tree-status is-error" role="alert">{navigationError}</p>
      )}
      {businessSelectionError && !isCollapsed && (
        <p className="owner-tree-status is-error" role="alert">
          {businessSelectionError}
        </p>
      )}
      {!loading && !error && businesses.length === 0 && !isCollapsed && (
        <p className="owner-tree-status">No hay empresas para mostrar.</p>
      )}

      <MenuSection
        section={{
          section: 'Centro de Control',
          icon: 'settings',
          items: OWNER_CONTROL_LINKS,
        }}
        isCollapsed={isCollapsed}
        currentPath={currentPath}
        onMobileClose={onMobileClose}
        expanded={!!expandedSections['owner:center']}
        onToggle={() => toggleSection('owner:center')}
      />

      {!isCollapsed && (
        <div className="sidebar-divider-custom owner-tree-divider" />
      )}

      {businesses.map(business => {
        const businessKey = String(business.id);
        const isBlocked = isOwnerBusinessBlocked(business);
        const isSuspended = isBlocked;
        const businessExpanded = !isBlocked && !!expandedBusinesses[businessKey];
        const businessNavigation = businessNavigations[businessKey];
        const inboxPage = businessNavigation?.modules
          ?.find(module => module.code === 'inbox')
          ?.pages
          ?.find(page =>
            page.code === 'inbox.view' &&
            page.permissions?.canView === true
          );
        const notificationPages = businessNavigation?.modules
          ?.find(module => module.code === 'notifications')
          ?.pages
          ?.filter(page =>
            ['notifications.push', 'notifications.email', 'notifications.scheduled']
              .includes(page.code) &&
            page.permissions?.canView === true
          ) || [];
        const businessItems = [];
        if (inboxPage) {
          const path = `/owner/alertas-notificaciones?businessId=${encodeURIComponent(business.id)}`;
          businessItems.push({
            label: inboxPage.name || 'Inbox',
            icon: 'bell',
            path,
            isActive: currentPath === '/owner/alertas-notificaciones' && currentBusinessId === businessKey,
            onClick: handleBusinessItemClick(businessKey, path),
          });
        }
        const notificationLabels = {
          'notifications.push': 'Notificaciones Push',
          'notifications.email': 'Notificaciones por correo',
          'notifications.scheduled': 'Notificaciones programadas',
        };
        notificationPages.forEach(page => {
          const path = `/owner/features/${encodeURIComponent(business.id)}/notifications/${encodeURIComponent(page.code)}`;
          businessItems.push({
            label: notificationLabels[page.code] || page.name,
            icon: 'bell',
            path,
            isActive: currentPath === path,
            onClick: handleBusinessItemClick(businessKey, path),
          });
        });
        [
          ['Configuración General', 'settings', '/owner/settings/general'],
          ['Integración SRI', 'file-text', '/owner/settings/sri'],
          ['Administrar Sucursales', 'store', '/owner/branches'],
          ['Usuarios', 'users', '/owner/users'],
          ['Roles y permisos', 'lock', '/owner/roles'],
        ].forEach(([label, icon, basePath]) => {
          const path = ownerConfigPath(business, basePath);
          businessItems.push({
            label,
            icon,
            path,
            isActive: currentPath === basePath && currentBusinessId === businessKey,
            onClick: handleBusinessItemClick(businessKey, path),
          });
        });

        return (
          <MenuSection
            key={businessKey}
            section={{
              section: business.name,
              icon: isBlocked
                ? <FiLock size={17} />
                : <FiBriefcase size={17} />,
              items: isBlocked ? [] : businessItems,
              onClick: isBlocked
                ? () => setSelectedBlockedBusiness(business)
                : undefined,
            }}
            isCollapsed={isCollapsed}
            currentPath={currentPath}
            onMobileClose={onMobileClose}
            expanded={businessExpanded}
            onToggle={() => toggleBusiness(business)}
          />
        );
      })}

      <SuspendedBusinessModal
        business={selectedBlockedBusiness}
        onClose={closeBlockedBusiness}
      />

      {moduleSections.length > 0 && !isCollapsed && (
        <>
          <div className="sidebar-divider-custom owner-tree-divider" />
          {moduleSections.map(section => (
            <MenuSection
              key={section.key}
              section={{
                section: section.section,
                icon: section.icon,
                iconCode: section.iconCode,
                items: section.pages.map(page => ({
                  label: page.name || page.code,
                  icon: resolveMappedSidebarIcon(page.icon_code) ||
                    resolveMappedSidebarIcon(page.moduleIconCode) ||
                    resolveMappedSidebarIcon('circle'),
                  path: `/${section.moduleCode}/${encodeURIComponent(page.code)}`,
                })),
              }}
              isCollapsed={false}
              currentPath={currentPath}
              onMobileClose={onMobileClose}
              expanded={!!expandedSections[section.key]}
              onToggle={() => toggleSection(section.key)}
            />
          ))}
        </>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────
   UserCard con dropdown
───────────────────────────────────────────── */
function UserCard({ user, onLogout, isCollapsed, onMobileClose }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  const roleCode = String(user?.roleCode || user?.role || '').toLowerCase();
  const isPlatformAdmin = user?.userType === 'admin_idon';
  const isBusinessOwner = user?.userType === 'owner' ||
    user?.isOwner === true ||
    user?.is_owner === true ||
    roleCode === 'owner';
  const profilePath = isPlatformAdmin
    ? '/admin/profile'
    : isBusinessOwner
      ? '/owner/profile'
      : '/app/profile';

  const goTo = (path) => { setOpen(false); navigate(path); onMobileClose?.(); };

  useEffect(() => {
    const handle = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const name  = getUserName(user);
  const email = user?.email || '';
  const role = getRoleLabel(
    user?.roleName || user?.role_name || user?.roleCode || user?.role || user?.userType
  );

  return (
    <div className="sidebar-footer" ref={ref}>
      {/* Dropdown hacia arriba */}
      {open && (
        <div className="user-dropdown" id="sidebar-user-menu">
          <div className="user-dropdown-header">
            <p className="user-dropdown-name">{name}</p>
            {email && <p className="user-dropdown-email">{email}</p>}
          </div>

          <button type="button" className="user-dropdown-item" onClick={() => goTo(profilePath)}>
            <FiUser size={15} />
            {isBusinessOwner ? 'Mi cuenta' : 'Ver perfil'}
          </button>
          <button
            type="button"
            className="user-dropdown-item danger"
            onClick={() => { setOpen(false); onLogout(); }}
          >
            <FiLogOut size={15} />
            Cerrar sesión
          </button>
        </div>
      )}

      <button
        type="button"
        className={`user-card ${open ? 'open' : ''}`}
        onClick={() => setOpen(value => !value)}
        title={isCollapsed ? name : ''}
        aria-label={isCollapsed ? `Menú de usuario: ${name}` : undefined}
        aria-expanded={open}
        aria-controls={open ? 'sidebar-user-menu' : undefined}
      >
        <span className="user-avatar">{getInitials(name)}</span>
        {!isCollapsed && (
          <>
            <span className="user-info">
              <span className="user-name">{name}</span>
              <span className="user-role">{role}</span>
            </span>
            <span className={`user-chevron ${open ? 'open' : ''}`}>
              <FiChevronUp size={14} />
            </span>
          </>
        )}
      </button>
    </div>
  );
}

/* ─────────────────────────────────────────────
   SIDEBAR PRINCIPAL
───────────────────────────────────────────── */
function SidebarModern({
  user,
  activeBranch,
  branchBadgeText,
  menu,
  onLogout,
  collapsed,
  setCollapsed,
  onMobileClose,
  onAbrirCaja,
  aperturaHecha,
  cashClosedToday = false,
  isOwner = false,
  ownerBusinesses = [],
  ownerTreeLoading = false,
  ownerTreeError = '',
  ownerBusinessNavigation = {},
  ownerBusinessNavigationError = '',
  selectedBusinessId,
  onSelectBusiness,
}) {
  const location = useLocation();
  const [expandedSections, setExpandedSections] = useState({});

  const isCollapsed = collapsed;
  const fullBranchName = activeBranch?.name?.trim() || '';
  const shortBranchName = fullBranchName.split(/\s+-\s+/).pop() || fullBranchName;
  const branchLabel = branchBadgeText || (activeBranch
    ? `${shortBranchName}${activeBranch.code ? ` (${activeBranch.code})` : ''}`
    : '');

  // Filtrar el menú para no mostrar duplicados de apertura/cierre
  const sidebarMenu = useMemo(() => (
    Array.isArray(menu)
      ? menu
          .filter(section => {
            const label = section.label || section.section || '';
            return label !== 'Cerrar Caja' && label !== 'Abrir Caja' && label !== 'Cierre de Caja';
          })
          .map(section =>
            section.subitems
              ? { section: section.label, icon: section.icon, items: section.subitems }
              : section
          )
      : []
  ), [menu]);

  const handleToggle   = (key) => setExpandedSections(p => ({ ...p, [key]: !p[key] }));
  const currentPath    = location.pathname;
  // Manejadores para caja
  const handleAbrirCajaClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onAbrirCaja) onAbrirCaja();
  };

  return (
    <div className={`sidebar-modern ${isCollapsed ? 'collapsed' : ''}`}>

      {/* ── HEADER / LOGO ── */}
      <div className={`sidebar-header ${isCollapsed ? 'collapsed-header' : ''}`}>
        <div className="sidebar-logo-block">
          <div
            className={`sidebar-logo-split ${isCollapsed ? 'sidebar-logo-split--collapsed' : ''}`}
            role="img"
            aria-label="IDON Control"
          >
            <img
              src={`${process.env.PUBLIC_URL}/isotipo.png`}
              alt=""
              aria-hidden="true"
              className="sidebar-logo-split__isotipo"
              width={42}
              height={42}
            />
            {!isCollapsed && (
              <img
                src={`${process.env.PUBLIC_URL}/logotipo.png`}
                alt=""
                aria-hidden="true"
                className="sidebar-logo-split__logotipo"
                width={110}
                height={32}
              />
            )}
          </div>
        </div>

        <button
          type="button"
          className="collapse-btn"
          onClick={() => setCollapsed?.(!collapsed)}
          aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expandir' : 'Contraer'}
        >
          <FiMenu size={14} />
        </button>
      </div>

      {branchLabel && !isCollapsed && (
        <div
          className="sidebar-branch-badge"
          role="note"
          aria-label={`Sucursal: ${branchLabel}`}
          title={`Sucursal: ${branchLabel}`}
        >
          <FiMapPin
            className="sidebar-branch-badge__icon"
            size={14}
            aria-hidden="true"
          />
          <strong className="sidebar-branch-badge__name">
            {branchLabel}
          </strong>
        </div>
      )}

      {/* ── MENÚ ── */}
      <nav className="sidebar-menu" aria-label="Navegación principal">
        {isOwner ? (
          <OwnerTreeMenu
            businesses={ownerBusinesses}
            businessNavigations={ownerBusinessNavigation}
            loading={ownerTreeLoading}
            error={ownerTreeError}
            navigationError={ownerBusinessNavigationError}
            selectedBusinessId={selectedBusinessId}
            onSelectBusiness={onSelectBusiness}
            isCollapsed={isCollapsed}
            currentPath={currentPath}
            currentSearch={location.search}
            onMobileClose={onMobileClose}
          />
        ) : sidebarMenu.length > 0 ? (
          sidebarMenu.map((section, idx) => {
            const key = section.section || section.label || String(idx);
            return (
              <MenuSection
                key={idx}
                section={section}
                isCollapsed={isCollapsed}
                currentPath={currentPath}
                onMobileClose={onMobileClose}
                expanded={!!expandedSections[key]}
                onToggle={handleToggle}
              />
            );
          })
        ) : (
          <div className="sidebar-empty">
            <FiAlertCircle size={22} />
            {!isCollapsed && <p>Sin módulos configurados</p>}
          </div>
        )}

        {/* ── SEPARADOR ── */}
        <div className="sidebar-divider-custom"></div>

        {/* ── BOTÓN ABRIR CAJA (solo si no hay apertura) ── */}
        {!cashClosedToday && !aperturaHecha && onAbrirCaja && (
          <ButtonGroup>
            <IconTextButton
              variant="success"
              size="md"
              onClick={handleAbrirCajaClick}
              block
              title={isCollapsed ? 'Abrir Caja' : ''}
            >
              <FiUnlock size={17} />
              {!isCollapsed && <span>Cuadrar Caja</span>}
            </IconTextButton>
          </ButtonGroup>
        )}

      </nav>

      {/* ── FOOTER / USUARIO ── */}
      <UserCard
        user={user}
        onLogout={onLogout}
        isCollapsed={isCollapsed}
        onMobileClose={onMobileClose}
      />
    </div>
  );
}

export default React.memo(SidebarModern);