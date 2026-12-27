import React, { lazy, Suspense, useEffect } from 'react';
import { Navigate, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import RouteGuard from '../../components/RouteGuard';
import LoadingOverlay from '../../components/General/LoadingOverlay';
import CustomCombobox from '../../components/General/CustomCombobox';
import GenericFeaturePage from '../business/GenericFeaturePage';
import RouteContentFallback from '../../components/General/RouteContentFallback';
import './OwnerBusinessFeaturePage.css';

const ReportsAdvancedPage = lazy(() => import('../business/ReportsAdvancedPage'));
const ReportsCollaborators = lazy(() => import('../business/ReportsCollaborators'));
const ReportsCustomersPage = lazy(() => import('../business/ReportsCustomersPage'));
const ReportsInventoryPage = lazy(() => import('../business/ReportsInventoryPage'));
const ReportProducts = lazy(() => import('../business/ReportsProductsPage'));
const ReportProfitPage = lazy(() => import('../business/ReportsProfitPage'));
const ReportsSales = lazy(() => import('../business/ReportsSalesPage'));
const CashRegisterReportsPage = lazy(() => import('../business/CashRegisterReportsPage'));
const EinvoicingInvoicesPage = lazy(() => import('../business/EinvoicingInvoicesPage'));
const CreditNotes = lazy(() => import('../business/EinvoicingCreditNotesPage'));
const DebitNotes = lazy(() => import('../business/EinvoicingDebitNotesPage'));
const EinvoicingVoidPage = lazy(() => import('../business/EinvoicingVoidPage'));
const EinvoicingRemissionsPage = lazy(() => import('../business/EinvoicingRemissionsPage'));
const EinvoicingReportsPage = lazy(() => import('../business/EinvoicingReportsPage'));
const EinvoicingRetentionsPage = lazy(() => import('../business/EinvoicingRetentionsPage'));
const NotificationsPush = lazy(() => import('../business/NotificationsPush'));
const NotificationsEmailPage = lazy(() => import('../business/NotificationsEmailPage'));
const NotificationsScheduled = lazy(() => import('../business/NotificationsSchedulesPage'));

const REPORT_PAGES = {
  'reports.advanced': ReportsAdvancedPage,
  'ventas.colaborador': ReportsCollaborators,
  'reports.customers': ReportsCustomersPage,
  'reports.inventory': ReportsInventoryPage,
  'reports.products': ReportProducts,
  'reports.profit': ReportProfitPage,
  'reports.sales': ReportsSales,
  'reports.shifts': OwnerShiftsReport,
  'reports.cashiers': OwnerCashiersReport,
};

function OwnerShiftsReport({ ownerBusinessFilter }) {
  return (
    <CashRegisterReportsPage
      reportType="shifts"
      ownerBusinessFilter={ownerBusinessFilter}
    />
  );
}

function OwnerCashiersReport({ ownerBusinessFilter }) {
  return (
    <CashRegisterReportsPage
      reportType="cashiers"
      ownerBusinessFilter={ownerBusinessFilter}
    />
  );
}

const INLINE_BUSINESS_FILTER_REPORTS = new Set([
  'reports.advanced',
  'ventas.colaborador',
  'reports.customers',
  'reports.inventory',
  'reports.products',
  'reports.profit',
  'reports.sales',
  'reports.shifts',
  'reports.cashiers',
]);

const INLINE_BUSINESS_FILTER_EINVOICING = new Set([
  'einvoicing.void',
  'einvoicing.status',
  'einvoicing.credit_notes',
  'einvoicing.debit_notes',
  'einvoicing.remissions',
  'einvoicing.reports',
  'einvoicing.retentions',
]);

const EINVOICING_PAGES = {
  'einvoicing.status': EinvoicingInvoicesPage,
  'einvoicing.credit_notes': CreditNotes,
  'einvoicing.debit_notes': DebitNotes,
  'einvoicing.void': EinvoicingVoidPage,
  'einvoicing.remissions': EinvoicingRemissionsPage,
  'einvoicing.reports': EinvoicingReportsPage,
  'einvoicing.retentions': EinvoicingRetentionsPage,
};

const NOTIFICATION_PAGES = {
  'notifications.push': NotificationsPush,
  'notifications.email': NotificationsEmailPage,
  'notifications.scheduled': NotificationsScheduled,
};

function canViewFeature(navigation, moduleCode, pageCode) {
  const assignedPage = navigation?.modules
    ?.find(module => module.code === moduleCode)
    ?.pages
    ?.find(page => page.code === pageCode);
  return assignedPage?.permissions?.canView === true;
}

function GenericReportFeature() {
  const { businessId, pageCode } = useParams();
  const { ownerBusinessNavigation = {} } = useOutletContext() || {};
  const page = ownerBusinessNavigation[String(businessId)]
    ?.modules
    ?.find(module => module.code === 'reports')
    ?.pages
    ?.find(item => item.code === pageCode);

  return (
    <GenericFeaturePage
      moduleName="Reportes"
      featureName={page?.name || pageCode}
    />
  );
}

export default function OwnerBusinessFeaturePage({ moduleCode: moduleCodeOverride } = {}) {
  const {
    businessId: routeBusinessId,
    moduleCode: routeModuleCode,
    pageCode,
  } = useParams();
  const moduleCode = routeModuleCode || moduleCodeOverride || 'reports';
  const {
    ownerBusinesses = [],
    ownerTreeLoading,
    ownerBusinessNavigation = {},
    ownerBusinessNavigationLoading = {},
    ownerBusinessNavigationError,
    refreshOwnerTree,
  } = useOutletContext() || {};
  const { branches = [], selectedBusiness, selectBusiness } = useSession();
  const navigate = useNavigate();
  const accessibleBusinesses = ownerBusinesses.filter(ownerBusiness =>
    canViewFeature(
      ownerBusinessNavigation[String(ownerBusiness.id)],
      moduleCode,
      pageCode
    )
  );
  const selectedAccessibleBusiness = accessibleBusinesses.find(
    item => String(item.id) === String(selectedBusiness?.id)
  );
  const business = routeBusinessId
    ? ownerBusinesses.find(item => String(item.id) === String(routeBusinessId))
    : selectedAccessibleBusiness ||
      accessibleBusinesses[0] ||
      ownerBusinesses.find(item => String(item.id) === String(selectedBusiness?.id));
  const businessBranches = business?.branches || [];
  const currentBranchIds = branches.map(branch => String(branch.id));
  const branchContextMatches = currentBranchIds.length === businessBranches.length &&
    businessBranches.every(branch => currentBranchIds.includes(String(branch.id)));
  const navigation = ownerBusinessNavigation[String(business?.id || '')];
  const businessNavigationLoading = ownerBusinessNavigationLoading[
    String(business?.id || routeBusinessId || '')
  ] === true;
  const businessOptions = accessibleBusinesses.map(ownerBusiness => ({
    value: String(ownerBusiness.id),
    label: ownerBusiness.name,
  }));
  const page = moduleCode === 'reports'
    ? REPORT_PAGES[pageCode] || GenericReportFeature
    : moduleCode === 'einvoicing'
      ? EINVOICING_PAGES[pageCode]
      : moduleCode === 'notifications'
        ? NOTIFICATION_PAGES[pageCode]
        : null;

  useEffect(() => {
    if (!business || ownerTreeLoading) return;
    const selectedSchemaName = selectedBusiness?.schemaName ||
      selectedBusiness?.schema_name || '';
    const businessSchemaName = business.schemaName ||
      business.schema_name || '';
    if (
      String(selectedBusiness?.id) !== String(business.id) ||
      selectedSchemaName !== businessSchemaName ||
      !branchContextMatches
    ) {
      selectBusiness(business.id).then(result => {
        if (!result.success) {
          console.error('No se pudo cambiar el negocio activo:', result.error);
        }
      });
    }
  }, [
    business,
    branches,
    branchContextMatches,
    ownerTreeLoading,
    selectedBusiness?.id,
    selectedBusiness?.schemaName,
    selectedBusiness?.schema_name,
    selectBusiness,
  ]);

  if (ownerTreeLoading || (business && businessNavigationLoading)) {
    return <LoadingOverlay message="Cargando módulos de la empresa..." />;
  }
  if (!business || !page) {
    return <Navigate to="/owner/dashboard" replace />;
  }
  if (!navigation) {
    return (
      <div className="business-error" role="alert">
        <p>
          {ownerBusinessNavigationError ||
            'No se pudieron verificar los módulos asignados a esta empresa.'}
        </p>
        <button type="button" onClick={refreshOwnerTree}>
          Reintentar
        </button>
      </div>
    );
  }

  const selectedSchemaName = selectedBusiness?.schemaName ||
    selectedBusiness?.schema_name || '';
  const businessSchemaName = business.schemaName ||
    business.schema_name || '';
  if (
    String(selectedBusiness?.id) !== String(business.id) ||
    selectedSchemaName !== businessSchemaName ||
    !branchContextMatches
  ) {
    return <LoadingOverlay message="Cambiando a la empresa seleccionada..." />;
  }

  const PageComponent = page;
  const handleBusinessChange = async nextBusinessId => {
    const nextBusiness = accessibleBusinesses.find(
      item => String(item.id) === String(nextBusinessId)
    );
    if (!nextBusiness) return;
    const result = await selectBusiness(nextBusiness.id);
    if (!result.success) {
      console.error('No se pudo cambiar el negocio activo:', result.error);
      return;
    }
    navigate(moduleCode === 'reports' || moduleCode === 'einvoicing'
      ? `/${moduleCode}/${encodeURIComponent(pageCode)}`
      : `/owner/features/${encodeURIComponent(nextBusiness.id)}/${moduleCode}/${encodeURIComponent(pageCode)}`
    );
  };
  const hasInlineBusinessFilter =
    (moduleCode === 'reports' && INLINE_BUSINESS_FILTER_REPORTS.has(pageCode)) ||
    (moduleCode === 'einvoicing' && INLINE_BUSINESS_FILTER_EINVOICING.has(pageCode));
  const ownerBusinessFilter = {
    businessId: String(business.id),
    options: businessOptions,
    value: String(business.id),
    onChange: handleBusinessChange,
  };

  return (
    <div className="owner-business-feature-page">
      {!hasInlineBusinessFilter && (
        <div className="owner-business-feature-filters">
          <label>EMPRESA</label>
          <CustomCombobox
            options={businessOptions}
            value={String(business.id)}
            onChange={handleBusinessChange}
            filterable={businessOptions.length > 5}
            ariaLabel="Filtrar por empresa"
            size="sm"
            disabled={businessOptions.length <= 1}
          />
        </div>
      )}
      <Suspense fallback={<RouteContentFallback />}>
        <RouteGuard moduleCode={moduleCode} pageCode={pageCode}>
          {hasInlineBusinessFilter
            ? (
              <PageComponent
                key={String(business.id)}
                ownerBusinessFilter={ownerBusinessFilter}
              />
            )
            : <PageComponent />}
        </RouteGuard>
      </Suspense>
    </div>
  );
}
