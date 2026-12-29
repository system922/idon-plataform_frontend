// PosCashRegisterPage.jsx - Con useSession y api
import React, { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { useBusinessNavigation } from '../../hooks/useBusinessNavigation';
import { useConfirm } from '../../context/ConfirmContext';
import {
  FiBox,
  FiAlertCircle,
  FiCheckCircle,
  FiGrid,
  FiCreditCard,
  FiSmartphone,
  FiHeart,
  FiPrinter,
} from 'react-icons/fi';
import { fetchWithAuth } from '../../config/api';
import { useCashDrawer } from '../../hooks/useCashDrawer';
import { usePrinterService } from '../../services/usePrinterService';
import { usePrintPermission } from '../../hooks/usePrintPermission';
import PrintCashClosePdfButton, { generateCashClosePdfBase64 } from '../../components/PrintCashClosePdfButton';
import { getRoleLabel } from '../../utils/roleLabels';

// Componentes reutilizables
import Modal from '../../components/General/Modal';
import Button, { ButtonGroup, IconTextButton } from '../../components/General/Button';
import Input from '../../components/General/Input';

// Estilos específicos del componente
import '../../styles/CierreDeCajaPage.css';

// ===============================
// HELPERS
// ===============================
const toNum = (v) => Number(v) || 0;
const ecuadorDateKey = value => {
  const raw = String(value || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
};

const money = (val) =>
  `$${toNum(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getBusinessInfo() {
  try {
    return JSON.parse(localStorage.getItem('selectedBusiness') || '{}');
  } catch {
    return {};
  }
}

const DENOMINACIONES = {
  BILLETES: [100, 50, 20, 10, 5, 2, 1],
  MONEDAS: [1, 0.50, 0.25, 0.10, 0.05, 0.01]
};

// ===============================
// COMPONENTE PRINCIPAL
// ===============================
const CierreDeCajaPage = ({ 
  onClose, 
  cajaData: initialCajaData,
}) => {
  // USAR SESIÓN
  const {
    user,
    emissionPoints,
    activeEmissionPointId,
    activeCashSession
  } = useSession();
  const { hasAccess } = useBusinessNavigation();
  const canReadTreasuryMovements = hasAccess('accounting', 'treasury.movements', 'read');
  const canPrint = usePrintPermission('pos', 'pos.cash_register', 'update');
  const { openDrawer } = useCashDrawer();
  const { print } = usePrinterService({ enabled: canPrint });
  const { showConfirm } = useConfirm();
  
  const [loading, setLoading] = useState(true);
  const [cerrando, setCerrando] = useState(false);
  const closingRequestRef = useRef(false);
  // Estados separados para Billetes y Monedas
  const [conteoEfectivo, setConteoEfectivo] = useState({});
  const [conteoMonedas, setConteoMonedas] = useState({});
  
  // Datos reales desde la API o desde props
  const [summary, setSummary] = useState(null);
  const [opening, setOpening] = useState(null);
  const [closing, setClosing] = useState(null);
  const [resolvedCashSession, setResolvedCashSession] = useState(
    initialCajaData?.cashSession ?? activeCashSession ?? null
  );
  
  // CONTEO FISICO - TODOS INICIAN EN 0
  const [efectivoFisico, setEfectivoFisico] = useState(0);
  const [transferFisico, setTransferFisico] = useState(0);
  const [tarjetaFisico, setTarjetaFisico] = useState(0);
  const [propinaFisico, setPropinaFisico] = useState(0);
  const [remarks, setRemarks] = useState('');
  
  const [resultadoCierre, setResultadoCierre] = useState(null);
  const [error, setError] = useState('');
  
  const [incomeExtras, setIncomeExtras] = useState([]);

  const [transferRaw, setTransferRaw] = useState('');
  const [tarjetaRaw, setTarjetaRaw] = useState('');
  const [propinaRaw, setPropinaRaw] = useState('');
  
  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Guayaquil'
  });

  // OBTENER DATOS DEL USUARIO DESDE SESSION
  const firstName = user?.firstName || user?.first_name || user?.nombre || user?.name || '';
  const lastName = user?.lastName || user?.last_name || user?.apellido || '';
  const userName = [firstName, lastName].filter(Boolean).join(' ') || user?.username || user?.email || 'Usuario';
  const userRole = getRoleLabel(
    user?.roleName || user?.role_name || user?.roleCode || user?.role_code || user?.role || user?.userType,
    'Cajero'
  );
  const userEmail = user?.email || '';
  const modalCashSession = resolvedCashSession ??
    initialCajaData?.cashSession ??
    activeCashSession;
  const cashSessionDate = ecuadorDateKey(modalCashSession?.opened_at) || today;
  const fechaActual = new Date(`${cashSessionDate}T12:00:00Z`).toLocaleDateString('es-EC', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Guayaquil'
  });
  const selectedEmissionPointId =
    modalCashSession?.emission_point_id ??
    modalCashSession?.emissionPointId ??
    null;
  const activeEmissionPoint = emissionPoints.find(point =>
    String(point.id) === String(selectedEmissionPointId)
  ) || {
    id: selectedEmissionPointId,
    code: modalCashSession?.emission_point_code,
    description: modalCashSession?.emission_point_description
  };
  const cashRegisterCode = activeEmissionPoint?.code ||
    activeEmissionPoint?.emission_point_code ||
    modalCashSession?.emission_point_code ||
    selectedEmissionPointId;
  const cashRegisterLabel = activeEmissionPoint?.description ||
    (cashRegisterCode
      ? `Caja ${cashRegisterCode}`
      : 'Sin caja seleccionada');

  // ===============================
  // INICIALIZAR CONTEO DE DENOMINACIONES
  // ===============================
  const inicializarConteoEfectivo = () => {
    // Inicializar Billetes
    const initialBilletes = {};
    DENOMINACIONES.BILLETES.forEach(denom => {
      initialBilletes[denom] = 0;
    });
    setConteoEfectivo(initialBilletes);

    // Inicializar Monedas
    const initialMonedas = {};
    DENOMINACIONES.MONEDAS.forEach(denom => {
      initialMonedas[denom] = 0;
    });
    setConteoMonedas(initialMonedas);
  };

  const aplicarCierreExistente = (closeData) => {
    setClosing(closeData);
    setEfectivoFisico(toNum(closeData.cash_counted));
    setTransferFisico(toNum(closeData.transfer_counted));
    setTarjetaFisico(toNum(closeData.card_counted));
    setPropinaFisico(toNum(closeData.tip_counted));
    setRemarks(closeData.remarks || '');

    try {
      const extras = typeof closeData.extras === 'string'
        ? JSON.parse(closeData.extras)
        : closeData.extras || {};
      const initialBilletes = {};
      DENOMINACIONES.BILLETES.forEach(denom => {
        initialBilletes[denom] = toNum(extras.cash_denomination?.[denom]);
      });
      setConteoEfectivo(initialBilletes);

      const initialMonedas = {};
      DENOMINACIONES.MONEDAS.forEach(denom => {
        initialMonedas[denom] = toNum(extras.coins_denomination?.[denom.toString()]);
      });
      setConteoMonedas(initialMonedas);

      if (extras.propina !== undefined) {
        setPropinaFisico(toNum(extras.propina));
      }
    } catch (parseError) {
      console.error('Error parsing extras:', parseError);
      inicializarConteoEfectivo();
    }
  };

  // ===============================
  // CARGAR DATOS REALES DESDE LA API
  // ===============================
  const cargarDatosReales = async () => {
    setLoading(true);
    setError('');
    
    try {
      let cashSession = initialCajaData?.cashSession || null;
      if (!cashSession) {
        const sessionResponse = await fetchWithAuth('/pos/cash-register/session/active');
        const sessionPayload = sessionResponse.ok ? await sessionResponse.json() : {};
        cashSession = sessionPayload?.data || activeCashSession;
      }
      setResolvedCashSession(cashSession || null);
      const activeSessionId = cashSession?.session_id ??
        cashSession?.id ??
        cashSession?.cash_session_id;
      const sessionDate = ecuadorDateKey(cashSession?.opened_at) || today;
      const sessionQuery = activeSessionId
        ? `&session_id=${encodeURIComponent(activeSessionId)}`
        : '';
      const [sumRes, openRes, extrasRes] = await Promise.all([
        fetchWithAuth(`/pos/cash-register/summary?date=${sessionDate}${sessionQuery}`),
        fetchWithAuth(`/pos/cash-register/opening?date=${sessionDate}${sessionQuery}`),
        fetchWithAuth(`/pos/cash-register/income-extra?date=${sessionDate}${sessionQuery}`)
      ]);

      let sumData = {};
      let openData = {};
      let extrasData = [];

      if (sumRes.ok) sumData = await sumRes.json();
      if (openRes.ok) openData = await openRes.json();
      if (extrasRes.ok) extrasData = await extrasRes.json();

      setSummary(sumData);
      setOpening(openData);
      setIncomeExtras(Array.isArray(extrasData) ? extrasData : []);

    } catch (err) {
      console.error('Error cargando datos del cierre:', err);
      setError('Error cargando datos del cierre');
    } finally {
      setLoading(false);
    }
  };

  // ===============================
  // EFFECT PRINCIPAL
  // ===============================
  useEffect(() => {
    cargarDatosReales();
    inicializarConteoEfectivo();
  }, [initialCajaData?.cashSession?.session_id]);

  // Función para actualizar Billetes
  const actualizarConteo = (denominacion, value) => {
    const numValue = parseInt(value) || 0;
    setConteoEfectivo(prev => ({
      ...prev,
      [denominacion]: numValue
    }));
    const nuevoTotal = calcularTotalEfectivoDesdeDenominaciones({
      ...conteoEfectivo,
      ...conteoMonedas,
      [denominacion]: numValue
    });
    setEfectivoFisico(nuevoTotal);
  };

  // Función para actualizar Monedas
  const actualizarConteoMonedas = (denominacion, value) => {
    const numValue = parseInt(value) || 0;
    setConteoMonedas(prev => ({
      ...prev,
      [denominacion]: numValue
    }));
    const nuevoTotal = calcularTotalEfectivoDesdeDenominaciones({
      ...conteoEfectivo,
      ...conteoMonedas,
      [denominacion]: numValue
    });
    setEfectivoFisico(nuevoTotal);
  };

  const calcularTotalEfectivoDesdeDenominaciones = (conteo) => {
    let total = 0;
    Object.entries(conteo).forEach(([denominacion, cantidad]) => {
      total += parseFloat(denominacion) * cantidad;
    });
    return total;
  };

  // ===============================
  // DATOS DEL SISTEMA
  // ===============================
  const ventas = summary?.metodos || [];
  
  const ventasEfectivo      = Number(ventas.find(m => m.payment_method === 'cash')?.total_cobrado     || 0);
  const ventasTarjeta       = Number(ventas.find(m => m.payment_method === 'card')?.total_cobrado     || 0);
  const ventasTransferencia = Number(ventas.find(m => m.payment_method === 'transfer')?.total_cobrado || 0);
  const cobrosDeSesion = ventasEfectivo + ventasTarjeta + ventasTransferencia;
  const totalVentas = Number(summary?.total_sales || cobrosDeSesion);
  
  const gastos = (summary?.gastos || []).reduce((a, g) => a + toNum(g.monto), 0);

  const aperturaEfectivo = toNum(opening?.total_efectivo);
  const aperturaBanca = toNum(opening?.monto_banca);
  const aperturaTotal = aperturaEfectivo + aperturaBanca;

  const extrasCash     = incomeExtras.filter(e => e.payment_method === 'cash')    .reduce((s, e) => s + toNum(e.amount), 0);
  const extrasCard     = incomeExtras.filter(e => e.payment_method === 'card')    .reduce((s, e) => s + toNum(e.amount), 0);
  const extrasTransfer = incomeExtras.filter(e => e.payment_method === 'transfer').reduce((s, e) => s + toNum(e.amount), 0);
  const totalExtras    = extrasCash + extrasCard + extrasTransfer;

  const totalGeneralEsperado = aperturaTotal + cobrosDeSesion - gastos + totalExtras;
  const totalContadoGeneral = toNum(efectivoFisico) + toNum(transferFisico) + toNum(tarjetaFisico);
  const diferenciaGeneral = totalContadoGeneral - totalGeneralEsperado;

  // ===============================
  // GUARDAR CIERRE - CON USUARIO Y VERIFICACIÓN
  // ===============================
  const handleGuardarCierre = async () => {
    if (closingRequestRef.current) return;
    // Si ya existe cierre, no permitir guardar
    if (closing) {
      setError('Ya existe un cierre de caja para hoy para este usuario');
      return;
    }

    closingRequestRef.current = true;
    setCerrando(true);
    setError('');

    try {
      // CALCULAR TODOS LOS DATOS QUE SE MUESTRAN EN EL CIERRE
      const ventas = summary?.metodos || [];
      
      // Ventas por método de pago (sistema)
      const cashSystem = Number(ventas.find(m => m.payment_method === 'cash')?.total_cobrado || 0);
      const transferSystem = Number(ventas.find(m => m.payment_method === 'transfer')?.total_cobrado || 0);
      const cardSystem = Number(ventas.find(m => m.payment_method === 'card')?.total_cobrado || 0);
      const totalVentasSistema = cashSystem + transferSystem + cardSystem;
      
      // Calcular ordersSystem correctamente
      let ordersSystem = 0;
      if (summary?.total_orders) {
        ordersSystem = Number(summary.total_orders);
      } else if (summary?.metodos) {
        ordersSystem = summary.metodos.reduce((total, m) => total + (Number(m.ordenes_afectadas) || 0), 0);
      }
      
      // Gastos del día
      const expensesTotal = (summary?.gastos || []).reduce((a, g) => a + toNum(g.monto), 0);
      
      // Apertura
      const aperturaTotal = toNum(opening?.total_efectivo) + toNum(opening?.monto_banca);
      const aperturaEfectivo = toNum(opening?.total_efectivo);
      const aperturaBanca = toNum(opening?.monto_banca);
      
      // Ingresos extras
      const extrasCash = incomeExtras.filter(e => e.payment_method === 'cash').reduce((s, e) => s + toNum(e.amount), 0);
      const extrasCard = incomeExtras.filter(e => e.payment_method === 'card').reduce((s, e) => s + toNum(e.amount), 0);
      const extrasTransfer = incomeExtras.filter(e => e.payment_method === 'transfer').reduce((s, e) => s + toNum(e.amount), 0);
      const totalExtras = extrasCash + extrasCard + extrasTransfer;
      
      // TOTAL ESPERADO (el que se muestra en el cierre)
      const totalGeneralEsperado = aperturaTotal + totalVentasSistema - expensesTotal + totalExtras;
      
      const totalContadoGeneral = toNum(efectivoFisico) + toNum(transferFisico) + toNum(tarjetaFisico);
      const diferenciaGeneral = totalContadoGeneral - totalGeneralEsperado;

      // USAR fetchWithAuth SIN /api/
      const res = await fetchWithAuth('/pos/cash-register/closing', {
        method: 'POST',
        body: JSON.stringify({
          session_id: resolvedCashSession?.session_id ??
            resolvedCashSession?.id ??
            modalCashSession?.session_id ??
            modalCashSession?.id,
          admin_close: initialCajaData?.adminClose === true,
          // Datos contados físicamente
          efectivoFisico: efectivoFisico,
          transferenciaFisico: transferFisico,
          tarjetaFisico: tarjetaFisico,
          propinaFisico: propinaFisico,
          
          // Datos del sistema (ventas reales del sistema)
          cash_system: cashSystem,
          transfer_system: transferSystem,
          card_system: cardSystem,
          
          // total_system = TOTAL ESPERADO
          total_system: totalGeneralEsperado,
          
          orders_system: ordersSystem,
          expenses_total: expensesTotal,
          total_extras: totalExtras,
          apertura_total: aperturaTotal,
          total_esperado: totalGeneralEsperado,
          
          // Denominaciones contadas
          cashDenominationCount: conteoEfectivo,
          coinsDenominationCount: conteoMonedas,
          
          // Metadata
          date: cashSessionDate,
          remarks: remarks,
          process_inventory: true,
        }),
      });

      // MANEJAR ERROR 409 - CIERRE YA EXISTE
      if (res.status === 409) {
        const errorData = await res.json();
        console.log('Cierre ya existe:', errorData.existingClose);

        if (errorData.existingClose?.id) {
          aplicarCierreExistente(errorData.existingClose);
          setError('');
        } else {
          setError(errorData.error || 'Ya existe un cierre para hoy');
          setResultadoCierre({
            success: false,
            message: errorData.error || 'No se puede guardar: ya existe un cierre para hoy'
          });
        }
        return;
      }

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Error al guardar cierre');
      }

      const responseData = await res.json();
      const closeData = responseData.closing || responseData;
      const centralPost = responseData.centralPost || null;
      const inventory = responseData.inventory;
      const inventoryWarning = inventory?.source === 'failed';
      let closeMessage = 'Cierre de caja guardado exitosamente';
      if (inventory?.source === 'individual_close') {
        closeMessage = 'Caja cerrada. El inventario se descontará cuando cierre la última caja de la jornada.';
      } else if (inventoryWarning) {
        closeMessage = `Caja cerrada, pero no se pudo actualizar el inventario: ${inventory.error || 'se requiere revisar la consolidación.'}`;
      } else if (inventory?.processed) {
        const movementsCreated = Number(inventory.movements_created) || 0;
        closeMessage = movementsCreated > 0
          ? `Cierre guardado. Inventario actualizado (${movementsCreated} movimientos de salida).`
          : 'Cierre guardado. No había ventas pendientes de descontar del inventario.';
      }
      const closeDataConPropina = {
        ...closeData,
        central_post_status: centralPost?.status || closeData.central_post_status || null,
        central_consolidation_movement_ids:
          centralPost?.movementIds || closeData.central_consolidation_movement_ids || null,
        tip_counted: propinaFisico,
        propina: propinaFisico,
        closing_user_name: userName,
        closing_user_email: userEmail,
        closing_user_role: userRole,
      };
      setClosing(closeDataConPropina);

      // Generar PDF con datos del usuario
      generateCashClosePdfBase64(
        closeDataConPropina, 
        opening, 
        summary, 
        incomeExtras,
        { name: userName, email: userEmail, role: userRole }
      )
        .then(pdfBase64 => fetchWithAuth('/pos/cash-register/send-close-email', {
          method: 'POST',
          body: JSON.stringify({
            pdfBase64,
            closingDate: cashSessionDate,
            totalVentas: totalVentasSistema,
            totalContado: totalContadoGeneral,
            diferencia: diferenciaGeneral,
            closingUser: { name: userName, email: userEmail }
          }),
        }))
        .catch(() => {});

      setResultadoCierre({
        success: true,
        inventoryWarning,
        centralPostingStatus: centralPost?.status || null,
        centralMovementIds: centralPost?.movementIds || [],
        message: closeMessage,
        cierreId: closeData.id,
        user: { name: userName, email: userEmail, role: userRole }
      });

      // Imprimir ticket
      const bizInfo = getBusinessInfo();
      const printData = {
        bizInfo,
        close: closeDataConPropina,
        summary: closeDataConPropina,
        sales: {
          transaction_count: closeDataConPropina.orders_system,
          total: closeDataConPropina.total_system,
        },
        expenses: summary?.gastos || [],
        cashFlow: {
          opening_float: aperturaEfectivo + aperturaBanca,
          extra_income: totalExtras,
          expected_cash: totalGeneralEsperado,
          counted_cash: totalContadoGeneral,
          cash_diff: diferenciaGeneral,
        },
        totals: {
          system_total: closeDataConPropina.total_system,
          counted_total: closeDataConPropina.total_counted,
          total_diff: closeDataConPropina.diff_total,
        },
        closingUser: { name: userName, email: userEmail, role: userRole },
      };
      print('printer_main', 'cash-close', printData).catch(() => {});

    } catch (err) {
      console.error('❌ Error en handleGuardarCierre:', err);
      setError(err.message || 'Error al guardar cierre');
      setResultadoCierre({
        success: false,
        message: err.message || 'Error al cerrar la caja'
      });
    } finally {
      closingRequestRef.current = false;
      setCerrando(false);
    }
  };

  // ===============================
  // RENDER - CONTENIDO DEL MODAL
  // ===============================
  const renderContent = () => {
    if (loading) {
      return (
        <div className="cierre-loading">
          <div className="spinner"></div>
          <p>Cargando datos del cierre...</p>
        </div>
      );
    }

    if (resultadoCierre) {
      return (
        <div className="cierre-resultado">
          {resultadoCierre.inventoryWarning ?
            <FiAlertCircle size={48} color="var(--warning, #f59e0b)" /> :
            resultadoCierre.success ?
            <FiCheckCircle size={48} color="var(--success)" /> : 
            <FiAlertCircle size={48} color="var(--danger)" />
          }
          <h3>{resultadoCierre.inventoryWarning
            ? 'Caja cerrada; inventario pendiente'
            : resultadoCierre.success ? 'Cierre Exitoso!' : 'Error en Cierre'}</h3>
          <p>{resultadoCierre.message}</p>
          {resultadoCierre.success && resultadoCierre.user && (
            <small style={{ color: 'var(--text-muted)', marginTop: 8 }}>
              Realizado por: {resultadoCierre.user.name} ({resultadoCierre.user.email})
            </small>
          )}
          {resultadoCierre.success && resultadoCierre.centralPostingStatus && (
            <div role="status" style={{ marginTop: 12 }}>
              <strong>Posteo a Tesorería:</strong> {resultadoCierre.centralPostingStatus}
              {resultadoCierre.centralMovementIds &&
                Object.keys(resultadoCierre.centralMovementIds).length > 0 &&
                ` · ${Object.keys(resultadoCierre.centralMovementIds).length} movimiento(s)`}
              {canReadTreasuryMovements && (
                <div><Link to="/app/treasury/movements">Ver movimientos de Tesorería</Link></div>
              )}
            </div>
          )}
          {resultadoCierre.success && (
            <div className="cierre-result-actions">
              {canPrint && <div className="cierre-result-buttons">
                <Button
                  variant="success"
                  onClick={() => {
                    const bizInfo = getBusinessInfo();
                    print('printer_main', 'cash-close', {
                      bizInfo,
                      close: closing,
                      summary: closing,
                      sales: { transaction_count: closing?.orders_system, total: closing?.total_system },
                      expenses: summary?.gastos || [],
                      cashFlow: { opening_float: aperturaEfectivo + aperturaBanca, extra_income: totalExtras, expected_cash: totalGeneralEsperado, counted_cash: totalContadoGeneral },
                      totals: { system_total: closing?.total_system, counted_total: closing?.total_counted, total_diff: closing?.diff_total },
                      closingUser: { name: userName, email: userEmail, role: userRole },
                    }).catch(() => {});
                  }}
                >
                  <FiPrinter size={15} /> Reimprimir ticket
                </Button>
                <PrintCashClosePdfButton
                  close={closing}
                  opening={opening}
                  summary={summary}
                  incomeExtras={incomeExtras}
                  variant="danger"
                  user={{ name: userName, email: userEmail, role: userRole }}
                />
              </div>}
              {canPrint && <small className="cierre-result-note">Puedes descargar el PDF o reimprimir el ticket.</small>}
            </div>
          )}
        </div>
      );
    }

    return (
      <>
        {error && (
          <div className="alert-error">
            <FiAlertCircle size={14} /> {error}
          </div>
        )}
        
        {/* CIERRE EXISTENTE */}
        {closing && (
          <div style={{ marginBottom: '16px' }}>
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: '1fr 1fr 1fr', 
              gap: '12px', 
              marginBottom: '16px',
              padding: '12px 16px',
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
              borderRadius: 'var(--radius-standard)',
              border: '1px solid rgba(16, 185, 129, 0.2)'
            }}>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Fecha</span>
                <div style={{ fontWeight: 600 }}>{closing.closing_date}</div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Hora</span>
                <div style={{ fontWeight: 600 }}>{closing.closing_time}</div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Contado</span>
                <div style={{ fontWeight: 600, color: 'var(--success)' }}>{money(closing.total_counted)}</div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Sistema</span>
                <div style={{ fontWeight: 600 }}>{money(closing.total_system)}</div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Diferencia</span>
                <div style={{ fontWeight: 600, color: closing.diff_total === 0 ? 'var(--success)' : 'var(--warning)' }}>
                  {money(closing.diff_total)}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Observaciones</span>
                <div style={{ fontWeight: 600 }}>{closing.remarks || 'Sin observaciones'}</div>
              </div>
              {closing.central_post_status && (
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Posteo a Tesorería</span>
                  <div style={{ fontWeight: 600 }}>{closing.central_post_status}</div>
                  {canReadTreasuryMovements && <Link to="/app/treasury/movements">Ver movimientos</Link>}
                </div>
              )}
            </div>
            
            {canPrint && <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <IconTextButton
                variant=""
                size="sm"
                onClick={() => {
                  const bizInfo = getBusinessInfo();
                  print('printer_main', 'cash-close', {
                    bizInfo,
                    close: closing,
                    summary: closing,
                    sales: { transaction_count: closing?.orders_system, total: closing?.total_system },
                    expenses: summary?.gastos || [],
                    cashFlow: { 
                      opening_float: aperturaEfectivo + aperturaBanca, 
                      extra_income: totalExtras, 
                      expected_cash: totalGeneralEsperado, 
                      counted_cash: totalContadoGeneral 
                    },
                    totals: { 
                      system_total: closing?.total_system, 
                      counted_total: closing?.total_counted, 
                      total_diff: closing?.diff_total 
                    },
                    closingUser: { name: userName, email: userEmail, role: userRole },
                  }).catch(() => {});
                }}
              >
                <FiPrinter size={13} /> Reimprimir ticket
              </IconTextButton>
              <PrintCashClosePdfButton
                close={closing}
                opening={opening}
                summary={summary}
                incomeExtras={incomeExtras}
                variant="danger"
                size="sm"
                user={{ name: userName, email: userEmail, role: userRole }}
              />
            </div>}
          </div>
        )}

        <div className="apertura-user-info cierre-user-info">
          <div className="cierre-user-context-row">
            <div className="cierre-user-identity">
              <div className="apertura-user-name">
                <strong>Usuario:</strong> {userName}
                {userRole && <span className="apertura-user-role">({userRole})</span>}
              </div>
            </div>
            <div className="cierre-user-cash-register">
              <strong>Caja:</strong> {cashRegisterLabel}
            </div>
          </div>
        </div>
        <div className="cierre-summary-panel">
          <section className="cierre-summary-item">
            <div className="cierre-summary-heading">
              <h3 className="cierre-summary-title">APERTURA</h3>
              <div className="cierre-summary-value">{money(aperturaTotal)}</div>
            </div>
            <div className="cierre-summary-details">
              <div><span>Efectivo</span><strong>{money(aperturaEfectivo)}</strong></div>
              <div><span>Banca (Transferencia)</span><strong>{money(aperturaBanca)}</strong></div>
            </div>
          </section>

          <section className="cierre-summary-item">
            <div className="cierre-summary-heading">
              <h3 className="cierre-summary-title">VENTAS DEL DÍA</h3>
              <div className="cierre-summary-value">{money(totalVentas)}</div>
            </div>
            <div className="cierre-summary-details">
              <div><span>Efectivo</span><strong>{money(ventasEfectivo)}</strong></div>
              <div><span>Tarjeta</span><strong>{money(ventasTarjeta)}</strong></div>
              <div><span>Transferencia</span><strong>{money(ventasTransferencia)}</strong></div>
              <div><span>Órdenes de la sesión</span><strong>{Number(summary?.total_orders || 0)}</strong></div>
              {Number(summary?.total_invoices || 0) > 0 && (
                <div><span>Facturas de la sesión</span><strong>{Number(summary.total_invoices)}</strong></div>
              )}
              {Number(summary?.total_credit_orders || 0) > 0 && (
                <div><span>Venta a crédito</span><strong>{money(summary.total_credit_orders)}</strong></div>
              )}
            </div>
          </section>

          <section className="cierre-summary-item">
            <div className="cierre-summary-heading">
              <h3 className="cierre-summary-title">TOTAL GENERAL ESPERADO</h3>
              <div className="cierre-summary-value">{money(totalGeneralEsperado)}</div>
            </div>
            <div className="cierre-summary-details">
              <div><span>Total Apertura</span><strong>{money(aperturaTotal)}</strong></div>
              <div><span>+ Cobros de la Sesión</span><strong>{money(cobrosDeSesion)}</strong></div>
              {gastos > 0 && (
                <div><span>- Gastos</span><strong className="negative">-{money(gastos)}</strong></div>
              )}
              {totalExtras > 0 && (
                <div><span>+ Ingresos Extras</span><strong className="positive">{money(totalExtras)}</strong></div>
              )}
            </div>
          </section>
        </div>

        {/* 2 COLUMNAS */}
        {/* ─── CONTEO FISICO - OTROS MÉTODOS ─── */}
        <div className="two-columns-layout">
          <div className="left-column">
            <div className="card-info cierre-cash-card">
              <div className="card-header">
                <FiGrid size={14}/>
                <h4>CONTEO FISICO - EFECTIVO</h4>
              </div>

              <div className="cierre-cash-denominations">
                <div className="apertura-section">
                  <div className="apertura-section-header">
                    <FiCreditCard size={14} />
                    <span>Billetes</span>
                  </div>
                  <div className="apertura-denom-grid">
                    {DENOMINACIONES.BILLETES.map(denom => {
                      const count = Number(conteoEfectivo[denom] || 0);
                      return (
                        <div key={denom} className={`apertura-denom-card ${count > 0 ? 'has-value' : 'is-zero'}`}>
                          <span className="apertura-denom-label">${denom}</span>
                          <Input
                            min="0"
                            inputMode="numeric"
                            placeholder="0"
                            value={count}
                            onChange={(val) => actualizarConteo(denom, val)}
                            disabled={!!closing}
                            size="sm"
                            className="input-denom-xs cierre-denom-inline"
                          />
                          <span className="apertura-denom-subtotal">${(count * denom).toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="apertura-section">
                  <div className="apertura-section-header">
                    <FiBox size={14} />
                    <span>Monedas</span>
                  </div>
                  <div className="apertura-denom-grid">
                    {DENOMINACIONES.MONEDAS.map(denom => {
                      const count = Number(conteoMonedas[denom] || 0);
                      return (
                        <div key={denom} className={`apertura-denom-card ${count > 0 ? 'has-value' : 'is-zero'}`}>
                          <span className="apertura-denom-label">${denom.toFixed(2)}</span>
                          <Input
                            min="0"
                            inputMode="numeric"
                            placeholder="0"
                            value={count}
                            onChange={(val) => actualizarConteoMonedas(denom, val)}
                            disabled={!!closing}
                            size="sm"
                            className="input-denom-xs cierre-denom-inline"
                          />
                          <span className="apertura-denom-subtotal">${(count * denom).toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="card-header cierre-cash-total">
                <span>Total Efectivo Contado:</span>
                <strong>{money(efectivoFisico)}</strong>
              </div>
            </div>

            <div className="card-info">
              <div className="card-header">
                <FiCreditCard size={14} />
                <h3>CONTEO FISICO - OTROS MÉTODOS</h3>
              </div>
              <div className="card-body">
                {/* TRANSFERENCIA */}
                <div className="metodo-input">
                  <label>
                    <FiSmartphone size={12} /> Transferencia
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>
                      (Sistema: {money(ventasTransferencia)})
                    </span>
                  </label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    size="sm"
                    value={transferFisico === 0 ? '' : transferFisico.toFixed(2)}
                    onChange={(val) => {
                      // Solo dígitos
                      let digits = val.replace(/\D/g, '');
                      if (digits.length > 8) digits = digits.slice(0, 8);
                      setTransferRaw(digits);
                      const num = digits === '' ? 0 : parseInt(digits, 10) / 100;
                      setTransferFisico(num);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace') {
                        const raw = transferRaw || '';
                        if (raw.length === 0) {
                          e.preventDefault();
                          return;
                        }
                        if (raw.length === 1) {
                          setTransferRaw('');
                          setTransferFisico(0);
                          e.preventDefault();
                        }
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    disabled={!!closing}
                    placeholder="0.00"
                    className="metodo-input-field"
                  />
                </div>

                {/* TARJETA */}
                <div className="metodo-input">
                  <label>
                    <FiCreditCard size={12} /> Tarjeta
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>
                      (Sistema: {money(ventasTarjeta)})
                    </span>
                  </label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    size="sm"
                    value={tarjetaFisico === 0 ? '' : tarjetaFisico.toFixed(2)}
                    onChange={(val) => {
                      let digits = val.replace(/\D/g, '');
                      if (digits.length > 8) digits = digits.slice(0, 8);
                      setTarjetaRaw(digits);
                      const num = digits === '' ? 0 : parseInt(digits, 10) / 100;
                      setTarjetaFisico(num);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace') {
                        const raw = tarjetaRaw || '';
                        if (raw.length === 0) {
                          e.preventDefault();
                          return;
                        }
                        if (raw.length === 1) {
                          setTarjetaRaw('');
                          setTarjetaFisico(0);
                          e.preventDefault();
                        }
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    disabled={!!closing}
                    placeholder="0.00"
                    className="metodo-input-field"
                  />
                </div>
              </div>

              <div className="cierre-inline-section-header">
                <FiHeart size={14} />
                <span>INGRESOS EXTRAS & PROPINA</span>
              </div>

              <div className="extras-list-container">
                <div className="metodo-input cierre-extra-label">
                  <label>
                    <FiCreditCard size={12} /> Extras del día
                  </label>
                </div>
                {/* ... (sin cambios) ... */}
              </div>

              {/* PROPINA */}
              <div className="propina-section">
                <div className="metodo-input">
                  <label>
                    <FiHeart size={12} />
                    <span>Propina</span>
                    <span className="propina-label">(No afectan cuadre)</span>
                  </label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    size="sm"
                    value={propinaFisico === 0 ? '' : propinaFisico.toFixed(2)}
                    onChange={(val) => {
                      let digits = val.replace(/\D/g, '');
                      if (digits.length > 8) digits = digits.slice(0, 8);
                      setPropinaRaw(digits);
                      const num = digits === '' ? 0 : parseInt(digits, 10) / 100;
                      setPropinaFisico(num);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace') {
                        const raw = propinaRaw || '';
                        if (raw.length === 0) {
                          e.preventDefault();
                          return;
                        }
                        if (raw.length === 1) {
                          setPropinaRaw('');
                          setPropinaFisico(0);
                          e.preventDefault();
                        }
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    disabled={!!closing}
                    placeholder="0.00"
                    className="metodo-input-field"
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="card-info">
            <div className="card-header">
              <FiAlertCircle size={14} />
              <h3>COMPARATIVA DE CIERRE</h3>
            </div>
            <div className="card-body">
              <div className="comparativa-row">
                <span className="label">Efectivo Contado:</span>
                <span className="value">{money(efectivoFisico)}</span>
              </div>
              <div className="comparativa-row">
                <span className="label">Transferencia Contada:</span>
                <span className="value">{money(transferFisico)}</span>
              </div>
              <div className="comparativa-row">
                <span className="label">Tarjeta Contada:</span>
                <span className="value">{money(tarjetaFisico)}</span>
              </div>
              <div className="comparativa-row highlight">
                <span className="label">TOTAL CONTADO FISICO:</span>
                <span className="total-value">{money(totalContadoGeneral)}</span>
              </div>
              <div className="comparativa-row">
                <span className="label">TOTAL ESPERADO SISTEMA:</span>
                <span className="value">{money(totalGeneralEsperado)}</span>
              </div>
              <div className={`comparativa-row diferencia-row ${diferenciaGeneral > 0 ? 'positive' : diferenciaGeneral < 0 ? 'negative' : ''}`}>
                <span className="label">DIFERENCIA:</span>
                <span>{diferenciaGeneral < 0
                  ? `-$${Math.abs(diferenciaGeneral).toFixed(2)}`
                  : `$${diferenciaGeneral.toFixed(2)}`}</span>
              </div>
              {Math.abs(diferenciaGeneral) > 5 && (
                <div className="alerta-descuadre">
                  <FiAlertCircle size={12} />
                  <span>¡Atención! Descuadre mayor a $5. Verifica el conteo.</span>
                </div>
              )}
              <div className="propina-extra-row">
                <span className="label">Propina (sin cuadre):</span>
                <span>{money(propinaFisico)}</span>
              </div>
              {totalExtras > 0 && (
                <div className="propina-extra-row" style={{ color: 'var(--success)' }}>
                  <span className="label">+ Ingresos extras:</span>
                  <span>{money(totalExtras)}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* OBSERVACIONES */}
        <div className="card-info">
          <div className="card-header">
            <FiAlertCircle size={14} />
            <h3>OBSERVACIONES DEL CIERRE</h3>
          </div>
          <textarea
            className="apertura-obs"
            placeholder="Notas adicionales del cierre..."
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            disabled={!!closing}
            rows={2}
          />
        </div>
      </>
    );
  };

  // ===============================
  // RENDER - FOOTER DEL MODAL
  // ===============================
  const renderFooter = () => {
    if (loading || resultadoCierre) return null;
    
    if (closing) {
      return (
        <ButtonGroup className="cierre-modal-actions">
          <IconTextButton
            variant=""
            onClick={() => onClose?.(false)}
          >
            Cerrar
          </IconTextButton>
        </ButtonGroup>
      );
    }
    
    return (
      <ButtonGroup>
        <IconTextButton
          variant=""
          onClick={() => onClose?.(false)}
          disabled={cerrando}
        >
          Cancelar
        </IconTextButton>
        <IconTextButton
          variant="success"
          onClick={handleGuardarCierre}
          disabled={cerrando || !!closing}
          loading={cerrando}
        >
          Guardar Cierre
        </IconTextButton>
      </ButtonGroup>
    );
  };

  // ===============================
  // RENDER - MODAL COMPLETO
  // ===============================
  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      onClose={() => onClose?.(Boolean(resultadoCierre?.success), closing)}
      title={
        <div className="cierre-modal-title">
          <span>Cuadre de caja</span>
          <small>{fechaActual}</small>
        </div>
      }
      size="lg"
      className="cierre-modal-container"
      overlayClassName="cierre-modal-overlay"
      footer={renderFooter()}
    >
      {renderContent()}
    </Modal>
  );
};

export default CierreDeCajaPage;