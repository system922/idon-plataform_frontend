// BusinessLayout.jsx - Modificado (MEJORADO PARA CIERRE + ICONOS POR PÁGINA)
import React, { Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { useSoundAlert } from '../../hooks/useSoundAlert';
import { api, fetchWithAuth, getOwnerBusinessHeaders } from '../../config/api';
import Logo from '../../components/Logo';
import SidebarModern, {
  resolveMappedSidebarIcon,
} from '../../components/SidebarModern';
import {
  FiAlertCircle, FiMenu, FiX,
} from 'react-icons/fi';
import Footer from '../../components/common/Footer';

import AperturaCajaPage from '../../pages/business/PosAperturaCajaPage';
import CierreDeCajaPage from '../../pages/business/PosCashRegisterPage';
import CashCloseSummaryModal from '../../pages/business/CashCloseSummaryModal';
import { usePrinterService } from '../../services/usePrinterService';
import { useQzTray } from '../../components/useQzTray';
import { useAutoPrint } from '../../hooks/useAutoPrint';
import Modal from '../../components/General/Modal';
import { ButtonGroup, IconTextButton } from '../../components/General/Button';
// BusinessLayout.jsx - Agregar al inicio del archivo
import LoadingOverlay from '../../components/General/LoadingOverlay';
import RouteContentFallback from '../../components/General/RouteContentFallback';
import ErrorBoundary from '../../components/ErrorBoundary';
import { subscribeToSocketEvent } from '../../services/socketManager';
import { PageMetaProvider } from '../../context/PageMetaContext';
import { InboxProvider } from '../../hooks/useInbox';
import TopHeader from '../../components/TopHeader';
import { resolveBusinessRoutePath } from '../../utils/roleNavigation';
import '../../styles/Inbox.css';

const pendingOwnerTreeRequests = new Map();
const pendingOwnerBusinessNavigationRequests = new Map();

function coalesceOwnerRequest(requests, key, requestFactory) {
  const pendingRequest = requests.get(key);
  if (pendingRequest) return pendingRequest;

  const request = requestFactory();
  requests.set(key, request);
  const clearPendingRequest = () => {
    if (requests.get(key) === request) requests.delete(key);
  };
  request.then(clearPendingRequest, clearPendingRequest);
  return request;
}

export function loadOwnerBusinessTree(requestScopeKey = '') {
  return coalesceOwnerRequest(
    pendingOwnerTreeRequests,
    requestScopeKey,
    () => api.get('/owner/tree')
  );
}

const PRINT_PERMISSION_CONTEXTS = [
  { path: '/app/pos/pos.cash_register', moduleCode: 'pos', pageCode: 'pos.cash_register', action: 'update' },
  { path: '/app/pos/pos.einvoicing', moduleCode: 'pos', pageCode: 'pos.einvoicing', action: 'create' },
  { path: '/app/pos/pos.receipt_print', moduleCode: 'pos', pageCode: 'pos.receipt_print', action: 'create' },
  { path: '/app/pos/pos.returns', moduleCode: 'pos', pageCode: 'pos.returns', action: 'create' },
  { path: '/app/pos/pos.sales', moduleCode: 'pos', pageCode: 'pos.sales', action: 'create' },
  { path: '/app/pos/pos.retail', moduleCode: 'pos', pageCode: 'pos.retail', action: 'create' },
  { path: '/app/pos/pos.general', moduleCode: 'pos', pageCode: 'pos.general', action: 'create' },
  { path: '/app/pos/pos.water_pos', moduleCode: 'activos_retornables', pageCode: 'activos_retornables.rutas', action: 'create' },
  { path: '/app/pos/water-pos', moduleCode: 'activos_retornables', pageCode: 'activos_retornables.rutas', action: 'create' },
  { path: '/app/orders/orders.create', moduleCode: 'orders', pageCode: 'orders.create', action: 'create', autoPrint: true },
  { path: '/app/orders/orders.table', moduleCode: 'orders', pageCode: 'orders.table', action: 'create', autoPrint: true },
  { path: '/app/orders/orders.tables', moduleCode: 'orders', pageCode: 'orders.tables', action: 'create', autoPrint: true },
  { path: '/app/orders/orders.history', moduleCode: 'orders', pageCode: 'orders.history', action: 'create', autoPrint: true },
  { path: '/app/orders/orders.kitchen_screen', moduleCode: 'orders', pageCode: 'orders.kitchen_screen', action: 'create', autoPrint: true },
  { path: '/app/kitchen/kitchen.kds', moduleCode: 'kitchen', pageCode: 'kitchen.kds', action: 'create', autoPrint: true },
  { path: '/app/suppliers/suppliers.receiving', moduleCode: 'suppliers', pageCode: 'suppliers.receiving', action: 'create' },
  { path: '/app/employees/employees.payroll', moduleCode: 'employees', pageCode: 'employees.payroll', action: 'create' },
  { path: '/app/einvoicing/einvoicing.credit_notes', moduleCode: 'einvoicing', pageCode: 'einvoicing.credit_notes', action: 'create' },
  { path: '/app/odontologia/atencion', moduleCode: 'odontologia', pageCode: 'odontologia.pacientes', action: 'create' },
  { path: '/app/odontologia/odontologia.pacientes', moduleCode: 'odontologia', pageCode: 'odontologia.pacientes', action: 'create' },
  { path: '/app/odontologia/odontologia.reportes', moduleCode: 'odontologia', pageCode: 'odontologia.reportes', action: 'create' },
];

const ACTION_PERMISSION_KEYS = {
  read: 'canView',
  create: 'canCreate',
  update: 'canEdit',
  delete: 'canDelete',
};

function getPrintPermissionContext(pathname) {
  return PRINT_PERMISSION_CONTEXTS.find(context =>
    pathname === context.path || pathname.startsWith(`${context.path}/`)
  ) || null;
}

function hasNavigationAction(navigation, { moduleCode, pageCode, action }) {
  const actionKey = ACTION_PERMISSION_KEYS[action];
  const page = navigation?.modules
    ?.find(module => module.code === moduleCode)
    ?.pages?.find(candidate => candidate.code === pageCode);
  return Boolean(actionKey && page?.permissions?.[actionKey] === true);
}

const resolvePageIcon = (pageIconCode, moduleIconCode, size = 15) =>
  resolveMappedSidebarIcon(pageIconCode) ||
  resolveMappedSidebarIcon(moduleIconCode) ||
  resolveMappedSidebarIcon('circle', size);

const toSlug = (str = '') =>
  str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

const TREASURY_MENU_PATHS = {
  'treasury.boxes': '/app/treasury/boxes',
  'treasury.movements': '/app/treasury/movements',
  'treasury.reconcile_branch': '/app/treasury/reconciliation/business?tab=branches',
  'treasury.reconcile_business': '/app/treasury/reconciliation/business',
};

export function buildSidebarMenu(navData, { isCashier = false } = {}) {
  if (!navData?.modules?.length) return [];

  const menu = navData.modules
    .map(mod => {
      const modIcon = resolvePageIcon(null, mod.icon_code, 17);
      
      const pages = (mod.pages || []).filter(page =>
        page &&
        page.name &&
        (!page.code?.startsWith('treasury.') || page.permissions?.canView === true) &&
        (mod.code !== 'notifications' ||
          (
            ['notifications.push', 'notifications.email', 'notifications.scheduled']
              .includes(page.code) &&
            page.permissions?.canView === true
          )) &&
        (mod.code !== 'inbox' ||
          (page.code === 'inbox.view' && page.permissions?.canView === true)) &&
        (mod.code !== 'einvoicing' || page.permissions?.canView === true)
      );

      // Si no tiene páginas, no mostrar el módulo
      if (pages.length === 0) {
        return null;
      }

      if (mod.code === 'notifications') {
        const items = pages.map(page => ({
          label: page.name,
          path: `/app/notifications/${page.code}`,
          icon: resolvePageIcon(page.icon_code, mod.icon_code),
        }));
        return {
          section: mod.name,
          icon: resolvePageIcon(pages[0]?.icon_code, mod.icon_code, 17),
          path: items[0]?.path || '/app/notifications',
          items,
        };
      }

      if (mod.code === 'inbox') {
        const inboxPage = pages.find(page => page.code === 'inbox.view');
        return {
          label: inboxPage?.name || 'Inbox',
          icon: resolvePageIcon(inboxPage?.icon_code, mod.icon_code, 17),
          path: '/app/alertas-notificaciones',
          items: [],
        };
      }

      // Si tiene una sola página
      if (pages.length === 1 &&
          mod.code !== 'inventory' &&
          mod.code !== 'notifications') {
        const single = pages[0];
        const singlePath = TREASURY_MENU_PATHS[single.code] ||
          resolveBusinessRoutePath(single.path, `/app/${mod.code}`);
        if (['treasury.reconcile_branch', 'treasury.reconcile_business'].includes(single.code)) {
          return {
            label: 'Conciliación',
            icon: resolvePageIcon(single.icon_code, mod.icon_code, 17),
            path: singlePath,
            items: [],
          };
        }
        if (mod.code === 'einvoicing') {
          const path = TREASURY_MENU_PATHS[single.code] ||
            resolveBusinessRoutePath(single.path, `/app/einvoicing/${single.code}`);
          return {
            section: mod.name,
            icon: modIcon,
            path,
            items: [{
              label: single.name,
              path,
              icon: resolvePageIcon(single.icon_code, mod.icon_code),
            }],
          };
        }
        return {
          label: single.code === 'treasury.movements'
            ? 'Movimientos y transferencias'
            : single.name || mod.name,
          icon: resolvePageIcon(single.icon_code, mod.icon_code, 17),
          path: singlePath,
          items: [],
        };
      }

      // Si tiene múltiples páginas, mostrar TODAS como subitems
      // La primera página será la principal (ruta de la sección)
      const mainPage = pages[0];
      const mainPath = resolveBusinessRoutePath(mainPage?.path, `/app/${mod.code}`);
      
      // TODAS las páginas van como subitems (incluyendo la primera)
      const reconciliationPages = pages.filter(page =>
        ['treasury.reconcile_branch', 'treasury.reconcile_business'].includes(page.code)
      );
      const allPages = pages.filter(page =>
        !['treasury.reconcile_branch', 'treasury.reconcile_business'].includes(page.code)
      ).flatMap(page => {
        const path = TREASURY_MENU_PATHS[page.code] || resolveBusinessRoutePath(page.path, page.code
          ? `/app/${mod.code}/${page.code}`
          : `/app/${mod.code}/${toSlug(page.name || '')}`);
        const pageItem = {
          label: page.code === 'inventory.composite_products'
            ? 'Productos compuestos'
            : page.code === 'treasury.movements'
              ? 'Movimientos y transferencias'
              : page.name || 'Sin nombre',
          path,
          icon: resolvePageIcon(page.icon_code, mod.icon_code),
        };
        return [pageItem];
      });
      if (reconciliationPages.length) {
        const businessReconciliation = reconciliationPages.find(page =>
          page.code === 'treasury.reconcile_business'
        );
        const page = businessReconciliation || reconciliationPages[0];
        allPages.push({
          label: 'Conciliación',
          path: businessReconciliation
            ? '/app/treasury/reconciliation/business'
            : '/app/treasury/reconciliation/business?tab=branches',
          icon: resolvePageIcon(page.icon_code, mod.icon_code),
        });
      }
      return {
        section: mod.name,
        icon: modIcon,
        path: mainPath,  // La primera página como ruta por defecto
        items: allPages, // TODAS las páginas como subitems
      };
    })
    .filter(Boolean);

  return menu;
}

export function loadOwnerBusinessNavigationForBusiness(
  business,
  requestScopeKey = ''
) {
  const businessId = String(business.id);
  const requestKey = `${requestScopeKey}:${businessId}`;
  return coalesceOwnerRequest(
    pendingOwnerBusinessNavigationRequests,
    requestKey,
    async () => {
      const headers = getOwnerBusinessHeaders(business.id);
      const navigationResponse = await api.get(
        '/business-status/navigation',
        { headers }
      );
      if (
        navigationResponse.data?.ok !== true ||
        !Array.isArray(navigationResponse.data?.data?.modules)
      ) {
        throw new Error('El servidor devolvió una navegación de empresa inválida');
      }

      return {
        businessId,
        navigation: navigationResponse.data.data,
      };
    }
  );
}

export async function loadBusinessNavigation() {
  const navigationResponse = await api.get('/business-status/navigation');
  const navigation = navigationResponse.data?.data;
  if (
    navigationResponse.data?.ok !== true ||
    !Array.isArray(navigation?.modules) ||
    navigation.modules.length === 0
  ) {
    return { modules: null };
  }

  return navigation;
}


const CASHIER_ROLES = ['cashier', 'cajero', 'cajera'];
const isCashierRole = (user) => {
  const role = (user?.roleCode || user?.role_code || user?.role || '').toLowerCase();
  return CASHIER_ROLES.some(r => role.includes(r));
};

const isOwnerRole = (user) => {
  if (typeof user?.isOwner === 'boolean') return user.isOwner;
  if (typeof user?.is_owner === 'boolean') return user.is_owner;
  if (typeof user?.business?.isOwner === 'boolean') return user.business.isOwner;
  if (typeof user?.business?.is_owner === 'boolean') return user.business.is_owner;

  const role = user?.roleCode || user?.role_code || user?.role || user?.userType;
  return typeof role === 'string' && role.toLowerCase() === 'owner';
};

/* ══════════════════════════════════════════════════════════
   MODAL DE ALERTA DE APERTURA
══════════════════════════════════════════════════════════ */
function AlertaAperturaModal({ onAceptar, abriendo }) {
  return (
    <Modal
      isOpen={true}
      onClose={() => {}}
      size="sm"
      title="Apertura de Caja Requerida"
      closeOnOverlayClick={false}
      closeOnEscape={false}
      footer={
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="md"
            onClick={onAceptar}
            disabled={abriendo}
            loading={abriendo}
            block
          >
            {abriendo ? 'Abriendo cajón...' : 'Aceptar y Abrir Caja'}
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="alerta-apertura-content">
        <p className="alerta-apertura-message">
          Debes registrar la apertura de caja antes de comenzar a operar.
          <br /><br />
          Al presionar <strong>"Aceptar y Abrir Caja"</strong>, se abrirá el cajón físico 
          y podrás ingresar los datos iniciales.
        </p>
      </div>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════
   MODAL DE CONFIRMACIÓN PARA CIERRE DE CAJA
══════════════════════════════════════════════════════════ */
function OrdenesPendientesModal({ ordenes, onClose }) {
  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      size="sm"
      title="Órdenes Pendientes de Pago"
      footer={
        <ButtonGroup>
          <IconTextButton
            variant="success"
            size="md"
            onClick={onClose}
          >
            Ir a cobrar
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <div className="ordenes-pendientes-content">
        <p className="ordenes-pendientes-message">
          <strong>No puedes cerrar la caja con órdenes pendientes de pago.</strong>
          <br /><br />
          Tienes <strong style={{ color: 'var(--danger)' }}>{ordenes.length} orden{ordenes.length !== 1 ? 'es' : ''}</strong> sin cobrar. 
          Debes cobrarlas o eliminarlas antes de cerrar.
        </p>
        
        <div className="ordenes-pendientes-lista">
          {ordenes.length > 10 && (
            <p className="ordenes-pendientes-mas">
              ...y {ordenes.length - 10} más
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

function ConfirmarCierreModal({ onConfirm, onCancel, cargando }) {
  return (
    <Modal
      isOpen={true}
      onClose={onCancel}
      size="sm"
      className="confirmar-cierre-modal"
      overlayClassName="confirmar-cierre-overlay"
      title='Confirmar Cierre de Caja'
      footer={
          <ButtonGroup>
            <IconTextButton
              variant=""
              size="md"
              icon={<FiX size={14} />}
              onClick={onCancel}
              disabled={cargando}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="success"
              size="md"
              onClick={onConfirm}
              disabled={cargando}
              loading={cargando}
            >
              {cargando ? 'Cerrando caja...' : 'Sí, Cerrar Caja'}
            </IconTextButton>
          </ButtonGroup>
      }
    >
      <div className="confirmar-cierre-content">
        <p className="confirmar-cierre-message">
          <strong>¿Estás seguro que deseas cerrar la caja?</strong>
          <br /><br />
          Una vez cerrada la caja:
          <br />
          • No podrás cobrar hasta la próxima apertura
          <br />
          • Se generará el reporte de cierre del día
          <br />
          • Se imprimirá el ticket de cierre
          <br /><br />
          <strong>El cajón se abrirá para que puedas contar el dinero.</strong>
        </p>
      </div>
    </Modal>
  );
}

/* ══════════════════════════════════════════════════════════
   BUSINESS LAYOUT
══════════════════════════════════════════════════════════ */
export default function BusinessLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const isClosedCashSummaryRoute =
    location.pathname === '/app/pos/pos.cash_register' &&
    new URLSearchParams(location.search).get('mode') === 'summary';
  const {
    user,
    logout,
    branches,
    activeBranchId,
    activeEmissionPointId,
    selectedBusiness,
    selectBusiness,
    activeCashSession,
    setCashContext
  } = useSession();
  const cashSessionCheckRef = useRef(0);
  const activeBusinessIdRef = useRef(selectedBusiness?.id || user?.businessId);
  activeBusinessIdRef.current = selectedBusiness?.id || user?.businessId;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const applyOverflow = (isMobile) => {
      if (isMobile) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
      } else {
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
      }
    };
    const handleChange = (e) => applyOverflow(e.matches);
    applyOverflow(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  const [navData, setNavData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const handleMobileClose = useCallback(() => setMobileOpen(false), []);
  const [ownerTree, setOwnerTree] = useState([]);
  const [ownerTreeLoading, setOwnerTreeLoading] = useState(true);
  const [ownerTreeError, setOwnerTreeError] = useState('');
  const [ownerBusinessNavigation, setOwnerBusinessNavigation] = useState({});
  const [ownerBusinessNavigationLoading, setOwnerBusinessNavigationLoading] = useState({});
  const [ownerBusinessNavigationError, setOwnerBusinessNavigationError] = useState('');
  const ownerTreeLoadIdRef = useRef(0);

  useEffect(() => {
    if (mobileOpen) setCollapsed(false);
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = event => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  
  const seenSocketEventIdsRef = useRef(new Set());

  const businessId = selectedBusiness?.id || user?.businessId;
  const socketBusinessId = businessId;
  const isOwner = isOwnerRole(user);
  const ownerRequestScopeKey = `${String(user?.id || user?.userId || '')}:${
    user?.roleCode || user?.role_code || user?.role || user?.userType || ''
  }`;
  const isCashier = isCashierRole(user);
  const activeBranch = branches.find(
    branch => String(branch.id) === String(activeBranchId)
  );
  const isTreasuryCashier = isCashierRole(user) ||
    isCashierRole({ role: user?.roleName || user?.role_name });
  const sidebarMenu = useMemo(() => (
    navData
      ? buildSidebarMenu(navData, { isCashier: isTreasuryCashier })
      : []
  ), [isTreasuryCashier, navData]);
  const activePrintBusinessId = businessId;
  const activePrintNavigation = isOwner
    ? ownerBusinessNavigation[String(activePrintBusinessId || '')]
    : navData;
  const printContext = getPrintPermissionContext(location.pathname);
  const canPrintInContext = Boolean(
    printContext && hasNavigationAction(activePrintNavigation, printContext)
  );
  const { openCashDrawer } = usePrinterService({
    enabled: canPrintInContext,
  });
  const { printerConnected, printerError, reportPrinterError } = useQzTray({
    enabled: canPrintInContext,
  });
  const canAutoPrint = canPrintInContext &&
    printContext?.autoPrint === true &&
    Boolean(activeCashSession);
  const ownerFeatureBusinessId = location.pathname.match(
    /^\/owner\/features\/([^/]+)/
  )?.[1];
  const inboxBusinessId = isOwner
    ? new URLSearchParams(location.search).get('businessId') ||
      ownerFeatureBusinessId ||
      selectedBusiness?.id ||
      user?.businessId
    : selectedBusiness?.id || user?.businessId;
  const inboxNavigation = isOwner
    ? ownerBusinessNavigation[String(inboxBusinessId || '')]
    : navData;
  const inboxCapabilityEnabled = inboxNavigation?.modules
    ?.find(module => module.code === 'inbox')
    ?.pages
    ?.some(page =>
      page.code === 'inbox.view' &&
      page.permissions?.canView === true
    ) === true;
  const inboxCapabilityLoading = isOwner && (
    ownerTreeLoading ||
    ownerBusinessNavigationLoading[String(inboxBusinessId || '')] === true
  );

  const refreshOwnerTree = useCallback(async () => {
    const loadId = ++ownerTreeLoadIdRef.current;
    const isCurrentLoad = () => ownerTreeLoadIdRef.current === loadId;

    if (!isOwner) {
      setOwnerTree([]);
      setOwnerTreeError('');
      setOwnerBusinessNavigation({});
      setOwnerBusinessNavigationLoading({});
      setOwnerBusinessNavigationError('');
      setOwnerTreeLoading(false);
      return false;
    }

    setOwnerTreeLoading(true);
    setOwnerTreeError('');
    setOwnerBusinessNavigation({});
    setOwnerBusinessNavigationLoading({});
    setOwnerBusinessNavigationError('');

    try {
      const response = await loadOwnerBusinessTree(ownerRequestScopeKey);
      if (!isCurrentLoad()) return false;
      if (response.data?.success !== true || !Array.isArray(response.data?.data)) {
        throw new Error('El servidor devolvió un árbol de empresas inválido');
      }
      const businesses = response.data.data;
      setOwnerTree(businesses);
      setOwnerTreeLoading(false);

      const navigableBusinesses = businesses.filter(business =>
        !business.isAccessBlocked &&
        !business.isSuspended &&
        business.businessStatus !== 'suspended'
      );
      setOwnerBusinessNavigationLoading(Object.fromEntries(
        navigableBusinesses.map(business => [String(business.id), true])
      ));
      const navigationResults = await Promise.all(navigableBusinesses.map(async business => {
        try {
          const result = await loadOwnerBusinessNavigationForBusiness(
            business,
            ownerRequestScopeKey
          );
          if (isCurrentLoad()) {
            setOwnerBusinessNavigation(current => ({
              ...current,
              [result.businessId]: result.navigation,
            }));
            setOwnerBusinessNavigationLoading(current => ({
              ...current,
              [result.businessId]: false,
            }));
          }
          return result;
        } catch (navigationError) {
          const businessId = String(business.id);
          if (isCurrentLoad()) {
            setOwnerBusinessNavigationLoading(current => ({
              ...current,
              [businessId]: false,
            }));
          }
          return {
            businessId,
            error: navigationError.response?.data?.message ||
              navigationError.response?.data?.error ||
              navigationError.message ||
              'No se pudo cargar la navegación de la empresa',
          };
        }
      }));

      if (!isCurrentLoad()) return false;

      const failedBusinesses = [];
      navigationResults.forEach(result => {
        if (!result.navigation) {
          const businessName = businesses.find(
            business => String(business.id) === result.businessId
          )?.name || result.businessId;
          failedBusinesses.push(`${businessName}: ${result.error}`);
        }
      });
      if (failedBusinesses.length > 0) {
        setOwnerBusinessNavigationError(
          `No se pudieron cargar los módulos asignados. ${failedBusinesses.join(' ')}`
        );
      }
      return true;
    } catch (error) {
      if (isCurrentLoad()) {
        setOwnerTreeError(
          error.response?.data?.message ||
          error.response?.data?.error ||
          error.message ||
          'No se pudo cargar la estructura de empresas'
        );
      }
      return false;
    } finally {
      if (isCurrentLoad()) setOwnerTreeLoading(false);
    }
  }, [isOwner, ownerRequestScopeKey]);

  useEffect(() => {
    refreshOwnerTree();
    return () => {
      ownerTreeLoadIdRef.current += 1;
    };
  }, [refreshOwnerTree]);

  useEffect(() => {
    if (!isOwner) return undefined;

    const refreshOwnerBusinessStatuses = async () => {
      try {
        const response = await api.get('/owner/tree');
        if (response.data?.success !== true || !Array.isArray(response.data?.data)) {
          throw new Error('El servidor devolvió un árbol de empresas inválido');
        }
        setOwnerTree(response.data.data);
        setOwnerTreeError('');
      } catch (refreshError) {
        setOwnerTreeError(
          refreshError.response?.data?.message ||
          refreshError.response?.data?.error ||
          refreshError.message ||
          'No se pudo actualizar el estado de las empresas'
        );
      }
    };

    const intervalId = window.setInterval(refreshOwnerBusinessStatuses, 60_000);
    return () => window.clearInterval(intervalId);
  }, [isOwner]);

  useAutoPrint({
    businessId: socketBusinessId,
    enabled: canAutoPrint,
    qzReady: printerConnected,
    onPrinterError: reportPrinterError,
  });

  const { playOrderReady } = useSoundAlert();

  useEffect(() => {
    if (!socketBusinessId) return;
    return subscribeToSocketEvent(
      'order_ready',
      ({ eventId }) => {
        if (eventId) {
          if (seenSocketEventIdsRef.current.has(eventId)) return;
          seenSocketEventIdsRef.current.add(eventId);
          if (seenSocketEventIdsRef.current.size > 256) {
            const oldestEventId = seenSocketEventIdsRef.current.values().next().value;
            seenSocketEventIdsRef.current.delete(oldestEventId);
          }
        }
        playOrderReady();
      },
      {
        businessId: socketBusinessId,
        branchId: activeBranchId,
        emissionPointId: activeEmissionPointId,
      }
    );
  }, [
    socketBusinessId,
    activeBranchId,
    activeEmissionPointId,
    playOrderReady,
  ]);

  // Apertura de caja
  const [aperturaChecked, setAperturaChecked] = useState(false);
  const [aperturaHecha, setAperturaHecha] = useState(true);
  const [mostrarAlerta, setMostrarAlerta] = useState(false);
  const [closedToday, setClosedToday] = useState(null);
  const [mostrarResumenCierre, setMostrarResumenCierre] = useState(false);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [abriendoCaja, setAbriendoCaja] = useState(false);
  const [aperturaIniciada, setAperturaIniciada] = useState(false);
  
  // Cierre de caja
  const [mostrarConfirmacionCierre, setMostrarConfirmacionCierre] = useState(false);
  const [mostrarCierreForm, setMostrarCierreForm] = useState(false);
  const [datosCierre, setDatosCierre] = useState(null);
  const [abriendoCajonCierre, setAbriendoCajonCierre] = useState(false);
  const [ordenesPendientes, setOrdenesPendientes] = useState([]);
  const [cargandoCierreInicial, setCargandoCierreInicial] = useState(false);

  const abrirCajon = useCallback(async () => {
    if (!canPrintInContext) return false;
    try {
      await openCashDrawer();
      return true;
    } catch (err) {
      return false;
    }
  }, [canPrintInContext, openCashDrawer]);

  const checkApertura = useCallback(async () => {
    const requestId = ++cashSessionCheckRef.current;
    const requestBusinessId = selectedBusiness?.id;
    if (!isCashier) {
      setAperturaChecked(true); 
      setAperturaHecha(true); 
      return; 
    }
    try {
      const res = await fetchWithAuth('/pos/cash-register/session/active');
      if (!res.ok) throw new Error('No se pudo consultar la sesión de caja activa');
      const response = await res.json();
      if (
        requestId !== cashSessionCheckRef.current ||
        String(requestBusinessId || '') !== String(activeBusinessIdRef.current || '')
      ) return;
      const cashSession = response?.data || null;
      setClosedToday(response?.closed_today || null);
      setCashContext(cashSession);

      if (cashSession) {
        setAperturaHecha(true);
        setMostrarAlerta(false);
      } else if (response?.closed_today) {
        setAperturaHecha(false);
        setMostrarAlerta(false);
        setCashContext(null);
      } else {
        setAperturaHecha(false);
        setMostrarAlerta(true);
      }
    } catch (err) {
      if (
        requestId === cashSessionCheckRef.current &&
        String(requestBusinessId || '') === String(activeBusinessIdRef.current || '')
      ) {
        console.error('Error consultando sesión activa de caja:', err);
        setAperturaHecha(true);
      }
    } finally {
      if (
        requestId === cashSessionCheckRef.current &&
        String(requestBusinessId || '') === String(activeBusinessIdRef.current || '')
      ) setAperturaChecked(true);
    }
  }, [isCashier, selectedBusiness?.id, setCashContext]);

  useEffect(() => { checkApertura(); }, [checkApertura]);

  const cargarDatosCierre = async () => {
    try {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
      const sessionRes = await fetchWithAuth('/pos/cash-register/session/active');
      const sessionData = sessionRes.ok ? await sessionRes.json() : {};
      const cashSession = sessionData?.data || null;
      const activeSessionId = cashSession?.session_id ??
        cashSession?.id ??
        cashSession?.cash_session_id;
      const sessionQuery = activeSessionId
        ? `&session_id=${encodeURIComponent(activeSessionId)}`
        : '';
      const [sumRes, openRes, incomesRes] = await Promise.all([
        fetchWithAuth(`/pos/cash-register/summary?date=${today}${sessionQuery}`),
        fetchWithAuth(`/pos/cash-register/opening?date=${today}${sessionQuery}`),
        fetchWithAuth(`/pos/cash-register/income-extra?date=${today}`)
      ]);

      let summary = {};
      let opening = {};
      let incomes = [];

      if (sumRes.ok) {
        summary = await sumRes.json();
      }
      
      if (openRes.ok) {
        opening = await openRes.json();
      }
      
      if (incomesRes.ok) {
        incomes = await incomesRes.json();
      }

      return {
        summary: summary,
        opening: opening,
        incomes: incomes,
        cashSession
      };
    } catch (err) {
      return null;
    }
  };

  function CargandoCierreModal() {
    return (<LoadingOverlay 
      message="Preparando cierre de caja..."
      backgroundColor="var(--bg-secondary)"
    />);
  }

  // ═══════════════════════════════════════════════════════
  // CIERRE DE CAJA - CON VERIFICACIÓN DE EXISTENCIA
  // ═══════════════════════════════════════════════════════
  const handleClickCerrarCaja = async () => {
    if (!aperturaHecha) {
      setError('No hay una apertura de caja activa. Debes abrir caja primero.');
      setTimeout(() => setError(null), 4000);
      return;
    }

    setCargandoCierreInicial(true);

    try {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
      
      const sessionRes = await fetchWithAuth('/pos/cash-register/session/active');
      const sessionData = sessionRes.ok ? await sessionRes.json() : {};
      const cashSession = sessionData?.data || null;
      const activeSessionId = cashSession?.session_id ??
        cashSession?.id ??
        cashSession?.cash_session_id;
      const sessionQuery = activeSessionId
        ? `&session_id=${encodeURIComponent(activeSessionId)}`
        : '';
      
      try {
        const res = await fetchWithAuth('/ordenes?status=pending');
        if (res.ok) {
          const pendientes = await res.json();
          const lista = Array.isArray(pendientes) ? pendientes : (pendientes.orders || pendientes.data || []);
          if (lista.length > 0) {
            setOrdenesPendientes(lista);
            setCargandoCierreInicial(false);
            return;
          }
        }
      } catch { /* continuar */ }

      const datos = await cargarDatosCierre();
      setCargandoCierreInicial(false);
      
      if (!datos) {
        setError('Error al cargar los datos para el cierre');
        setTimeout(() => setError(null), 4000);
        return;
      }
      
      setDatosCierre(datos);
      setMostrarConfirmacionCierre(true);
      
    } catch (err) {
      setCargandoCierreInicial(false);
      setError('Error al verificar cierre existente');
      setTimeout(() => setError(null), 4000);
    }
  };

  // CONFIRMAR CIERRE
  const handleConfirmarCierre = async () => {
    setMostrarConfirmacionCierre(false);
    setAbriendoCajonCierre(true);
    
    await abrirCajon();
    
    setAbriendoCajonCierre(false);
    setMostrarCierreForm(true);
  };

  // CANCELAR CIERRE
  const handleCancelarCierre = () => {
    setMostrarConfirmacionCierre(false);
  };

  // CIERRE COMPLETO
  const handleCierreCompleto = async () => {
    setAperturaHecha(false);
    await checkApertura();
    setMostrarCierreForm(false);
  };

  // ═══════════════════════════════════════════════════════
  // APERTURA DE CAJA
  // ═══════════════════════════════════════════════════════
  const handleAceptarAlerta = async () => {
    if (aperturaIniciada || abriendoCaja) return;
    
    setAperturaIniciada(true);
    setAbriendoCaja(true);

    await abrirCajon();

    setAbriendoCaja(false);
    setAperturaIniciada(false);
    setMostrarAlerta(false);
    setMostrarFormulario(true);
  };

  const handleClickAbrirCaja = useCallback(async () => {
    if (closedToday) {
      alert('Ya registraste el cierre de caja de hoy. No puedes abrir nuevamente hasta mañana.');
      return;
    }
    if (aperturaHecha) {
      if (window.alert) {
        alert('Ya hay una apertura de caja activa para hoy');
      }
      return;
    }
    
    setAbriendoCaja(true);
    await abrirCajon();
    setAbriendoCaja(false);
    setMostrarAlerta(false);
    setMostrarFormulario(true);
  }, [abrirCajon, aperturaHecha, closedToday]);

  const handleAperturaCompleta = async (opening) => {
    if (closedToday) {
      setCashContext(null);
      setAperturaHecha(false);
      setMostrarFormulario(false);
      setMostrarAlerta(false);
      setError('Ya registraste el cierre de caja de hoy. No puedes abrir nuevamente hasta mañana.');
      setTimeout(() => setError(null), 5000);
      return;
    }
    const requestId = ++cashSessionCheckRef.current;
    const requestBusinessId = selectedBusiness?.id;
    let activeSession = null;
    try {
      const response = await fetchWithAuth('/pos/cash-register/session/active');
      if (response.ok) {
        const result = await response.json();
        activeSession = result?.data || null;
      }
    } catch (err) {
      console.error('Error recuperando la caja aperturada:', err);
    }
    if (
      requestId !== cashSessionCheckRef.current ||
      String(requestBusinessId || '') !== String(activeBusinessIdRef.current || '')
    ) return;

    if (activeSession) {
      setCashContext(activeSession);
    } else if (
      opening?.id &&
      opening?.branch_id &&
      opening?.emission_point_id
    ) {
      setCashContext({
        branch_id: opening.branch_id,
        emission_point_id: opening.emission_point_id
      });
    } else {
      setCashContext(null);
      setAperturaHecha(false);
      setMostrarAlerta(true);
      setMostrarFormulario(false);
      return;
    }

    setAperturaHecha(true);
    setMostrarFormulario(false);
    setMostrarAlerta(false);
  };

  // ═══════════════════════════════════════════════════════
  // CARGA INICIAL
  // ═══════════════════════════════════════════════════════
  useEffect(() => {
    let active = true;
    if (isOwner) {
      setNavData({ modules: [] });
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const load = async () => {
      setLoading(true);
      try {
        const navigation = await loadBusinessNavigation();
        if (!active) return;
        setNavData(navigation);
      } catch {
        if (active) setNavData({ modules: null });
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [
    isOwner,
    selectedBusiness?.id,
    user?.userType,
    user?.roleCode,
    user?.role_code,
    user?.role
  ]);


  const handleLogout = useCallback(async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
    }
  }, [logout, navigate]);

  if (loading) {
    return (<LoadingOverlay 
      message=""
      backgroundColor="var(--bg-secondary)"
    />);
  }

  return (
    <PageMetaProvider>
      <InboxProvider
        businessId={inboxBusinessId}
        capabilityEnabled={inboxCapabilityEnabled}
        capabilityLoading={inboxCapabilityLoading}
      >
        <>
      {aperturaChecked && closedToday && !mostrarCierreForm && !isClosedCashSummaryRoute && !mostrarResumenCierre && (
        <Modal
          isOpen={true}
          onClose={() => {}}
          size="md"
          title="Caja cerrada"
          closeOnOverlayClick={false}
          closeOnEscape={false}
          footer={
            <ButtonGroup>
              <IconTextButton
                variant="primary"
                size="md"
                onClick={() => {
                  const sessionId = closedToday?.session_id;
                  const closingDate = String(closedToday?.closing_date || '');
                  const date = /^\d{4}-\d{2}-\d{2}/.test(closingDate)
                    ? closingDate.slice(0, 10)
                    : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
                  const params = new URLSearchParams({
                    date,
                    status: 'closed',
                    mode: 'summary',
                  });
                  if (sessionId) params.set('session_id', sessionId);
                  navigate(`/app/pos/pos.cash_register?${params.toString()}`);
                }}
              >
                Ver resumen de caja
              </IconTextButton>
              {canPrintInContext && (
                <IconTextButton
                  variant="success"
                  size="md"
                  onClick={() => setMostrarResumenCierre(true)}
                >
                  Imprimir cuadre de caja
                </IconTextButton>
              )}
            </ButtonGroup>
          }
        >
          <div className="alerta-apertura-content">
            <p className="alerta-apertura-message">
              Ya registraste el cierre de caja de hoy.
              <br />
              No puedes abrir nuevamente hasta mañana.
            </p>
          </div>
        </Modal>
      )}

      {mostrarResumenCierre && closedToday && (
        <CashCloseSummaryModal
          closedToday={closedToday}
          businessId={selectedBusiness?.id || user?.businessId}
          user={user}
          onClose={() => setMostrarResumenCierre(false)}
        />
      )}

      {aperturaChecked && mostrarAlerta && !closedToday && !mostrarFormulario && !mostrarCierreForm && (
        <AlertaAperturaModal 
          onAceptar={handleAceptarAlerta}
          abriendo={abriendoCaja}
        />
      )}

      {cargandoCierreInicial && <CargandoCierreModal />}

      {aperturaChecked && mostrarFormulario && (
        <AperturaCajaPage 
          onAperturaCompleta={handleAperturaCompleta}
          onCancel={() => {
            setMostrarFormulario(false);
            setMostrarAlerta(true);
            setAperturaIniciada(false);
          }}
        />
      )}

      {ordenesPendientes.length > 0 && (
        <OrdenesPendientesModal
          ordenes={ordenesPendientes}
          onClose={() => setOrdenesPendientes([])}
        />
      )}

      {mostrarConfirmacionCierre && (
        <ConfirmarCierreModal
          onConfirm={handleConfirmarCierre}
          onCancel={handleCancelarCierre}
          cargando={abriendoCajonCierre}
        />
      )}

      {mostrarCierreForm && datosCierre && (
        <CierreDeCajaPage
          cajaData={datosCierre}
          user={user}
          onClose={(exitoso, cierreData) => {
            setMostrarCierreForm(false);
            if (exitoso) {
              handleCierreCompleto(cierreData || datosCierre);
            }
          }}
        />
      )}

      <div className="business-layout">
        {mobileOpen && (
          <button
            type="button"
            className="sidebar-mobile-overlay"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
          />
        )}

        <div
          id="business-sidebar"
          className={`business-sidebar-wrapper ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        >
          <SidebarModern
            user={user}
            activeBranch={isOwner ? null : activeBranch}
            menu={sidebarMenu}
            onLogout={handleLogout}
            onAbrirCaja={isCashier ? handleClickAbrirCaja : undefined}
            aperturaHecha={aperturaHecha}
            cashClosedToday={Boolean(closedToday)}
            isOwner={isOwner}
            ownerBusinesses={ownerTree}
            ownerTreeLoading={ownerTreeLoading}
            ownerTreeError={ownerTreeError}
            ownerBusinessNavigation={ownerBusinessNavigation}
            ownerBusinessNavigationError={ownerBusinessNavigationError}
            selectedBusinessId={selectedBusiness?.id || user?.businessId}
            onSelectBusiness={selectBusiness}
            collapsed={collapsed}
            setCollapsed={setCollapsed}
            onMobileClose={handleMobileClose}
          />
        </div>

        <div className="business-content-area">
          <div className="mobile-topbar">
            <div className="mobile-topbar-brand" role="img" aria-label="IDON Control">
              <img
                src={`${process.env.PUBLIC_URL}/isotipo.png`}
                alt=""
                aria-hidden="true"
                className="mobile-topbar-logo-isotipo"
              />
              <img
                src={`${process.env.PUBLIC_URL}/logotipo.png`}
                alt=""
                aria-hidden="true"
                className="mobile-topbar-logo-logotipo"
              />
            </div>
            <button
              type="button"
              className="mobile-hamburger"
              onClick={() => setMobileOpen(v => !v)}
              aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={mobileOpen}
              aria-controls="business-sidebar"
            >
              <FiMenu size={20} />
            </button>
          </div>

          <TopHeader
            activeCashSession={activeCashSession}
            onCloseCash={
              isCashier &&
              aperturaChecked &&
              aperturaHecha &&
              !closedToday &&
              activeCashSession
                ? handleClickCerrarCaja
                : undefined
            }
          />

          <div
            key={`${location.pathname}${location.search}`}
            className="business-content-inner route-enter-transition"
          >
            {error && (
              <div className="business-error">
                <FiAlertCircle size={18}/>
                {error}
              </div>
            )}
            {printerError && !loading && (
              <div className="business-warning" style={{ backgroundColor: '#fce4e4', color: '#991b1b', padding: '8px', borderRadius: 'var(--radius-standard)', marginBottom: '10px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FiAlertCircle size={14} />
                Error de impresora: {printerError}
              </div>
            )}
            <ErrorBoundary>
              <Suspense fallback={<RouteContentFallback />}>
                <Outlet context={{
                  refreshOwnerTree,
                  ownerBusinesses: ownerTree,
                  ownerTreeLoading,
                  ownerTreeError,
                  ownerBusinessNavigation,
                  ownerBusinessNavigationLoading,
                  ownerBusinessNavigationError,
                }} />
              </Suspense>
            </ErrorBoundary>
          </div>
          <Footer />
        </div>
      </div>
        </>
      </InboxProvider>
    </PageMetaProvider>
  );
}