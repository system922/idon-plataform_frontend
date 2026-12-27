import React from 'react';
import jsPDF from "jspdf";
import { fetchWithAuth } from '../config/apiBase_';
import ReportPdfButton from './ReportPdfGenerator';

// Función para obtener el usuario operador del localStorage
function getOperatorUser() {
  try {
    return JSON.parse(localStorage.getItem('idonUser') || '{}');
  } catch {
    return {};
  }
}

const formatCurrency = value => `$${Number(value || 0).toFixed(2)}`;

const safeFilenamePart = (value) => String(value || '')
  .trim()
  .replace(/[^a-zA-Z0-9_-]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .toLowerCase();

const getClosingDateForFilename = (close) => {
  const date = String(close?.closing_date || close?.closed_at || '');
  const isoDate = date.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (isoDate) return isoDate;
  if (date) {
    const parsedDate = new Date(date);
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
    }
  }
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
};

const formatClosingDate = (value) => {
  const date = String(value || '');
  const isoDate = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDate) return `${isoDate[3]}/${isoDate[2]}/${isoDate[1]}`;
  if (date) {
    const parsedDate = new Date(date);
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' });
    }
  }
  return new Date().toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil' });
};

function getCashCloseReportConfig({ close, opening, summary, incomeExtras, user }) {
  const paymentMethods = Array.isArray(summary?.metodos) ? summary.metodos : [];
  const expenses = Array.isArray(summary?.gastos) ? summary.gastos : [];
  const extras = Array.isArray(incomeExtras) ? incomeExtras : [];
  const openingCash = Number(opening?.total_efectivo || 0);
  const openingBank = Number(opening?.monto_banca || 0);
  const totalOpening = openingCash + openingBank;
  const totalSales = paymentMethods.reduce(
    (total, method) => total + Number(method.total_cobrado || 0),
    0
  );
  const totalExpenses = expenses.reduce(
    (total, expense) => total + Number(expense.monto || 0),
    0
  );
  const totalExtras = extras.reduce(
    (total, extra) => total + Number(extra.amount || 0),
    0
  );
  const expectedTotal = totalOpening + totalSales - totalExpenses + totalExtras;
  const cashCounted = Number(close?.cash_counted || 0);
  const transferCounted = Number(close?.transfer_counted || 0);
  const cardCounted = Number(close?.card_counted || 0);
  const tipCounted = Number(close?.tip_counted || close?.propina || 0);
  const totalCounted = cashCounted + transferCounted + cardCounted;
  const difference = totalCounted - expectedTotal;
  const closingDate = formatClosingDate(close?.closing_date || close?.closed_at);
  const userName = user?.firstName || user?.first_name || user?.nombre ||
    user?.name || user?.username || user?.email || close?.closing_user_name || 'Usuario';
  const userRole = user?.roleName || user?.role_name || user?.role ||
    close?.closing_user_role || 'Cajero/a';
  const cashRegisterName = close?.emission_point_name ||
    close?.emission_point_description ||
    (close?.emission_point_code ? `Caja ${close.emission_point_code}` : null) ||
    (close?.emission_point_id ? `Caja ${close.emission_point_id}` : 'No disponible');
  const cashRegisterNumber = safeFilenamePart(
    close?.emission_point_code ||
    close?.emission_point_name ||
    close?.emission_point_description ||
    close?.emission_point_id ||
    'sin-numero'
  );
  const closingDateForFilename = getClosingDateForFilename(close);
  const currencyColumns = [
    { label: 'Concepto', key: 'concept' },
    { label: 'Monto', key: 'amount', formatter: formatCurrency },
  ];
  const paymentMethodNames = {
    cash: 'Efectivo',
    card: 'Tarjeta',
    transfer: 'Transferencia',
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta',
    transferencia: 'Transferencia',
  };

  return {
    title: 'Reporte de cierre de caja',
    filename: `cierre-caja_${cashRegisterNumber}_${closingDateForFilename}.pdf`,
    period: `Fecha de cierre: ${closingDate}`,
    kpis: [
      { label: 'Total esperado', value: expectedTotal, formatter: formatCurrency },
      { label: 'Total contado', value: totalCounted, formatter: formatCurrency },
      { label: 'Diferencia', value: difference, formatter: formatCurrency, bold: true },
      { label: 'Propinas', value: tipCounted, formatter: formatCurrency },
    ],
    sections: [
      {
        title: 'DATOS DEL CIERRE',
        columns: [
          { label: 'Dato', key: 'field' },
          { label: 'Detalle', key: 'value' },
        ],
        rows: [
          { field: 'Caja cerrada', value: cashRegisterName },
          { field: 'Usuario', value: userName },
          { field: 'Cargo', value: userRole },
          { field: 'ID de cierre', value: close?.id ? `#${close.id}` : '—' },
        ],
      },
      {
        title: 'APERTURA DE CAJA',
        columns: currencyColumns,
        rows: [
          { concept: 'Efectivo inicial', amount: openingCash },
          { concept: 'Banca inicial', amount: openingBank },
          { concept: 'Total apertura', amount: totalOpening },
        ],
      },
      {
        title: 'INGRESOS POR VENTAS',
        columns: currencyColumns,
        rows: paymentMethods.map(method => ({
          concept: paymentMethodNames[String(method.payment_method || '').toLowerCase()] ||
            method.payment_method || 'Venta',
          amount: Number(method.total_cobrado || 0),
        })),
      },
      {
        title: 'INGRESOS EXTRAS',
        columns: currencyColumns,
        rows: extras.map(extra => ({
          concept: `${extra.description || 'Extra'} (${paymentMethodNames[String(extra.payment_method || '').toLowerCase()] || extra.payment_method || 'Sin método'})`,
          amount: Number(extra.amount || 0),
        })),
      },
      {
        title: 'EGRESOS Y GASTOS',
        columns: currencyColumns,
        rows: expenses.map(expense => ({
          concept: expense.concepto || 'Gasto',
          amount: Number(expense.monto || 0),
        })),
      },
      {
        title: 'CONTEO FÍSICO DE CAJA',
        columns: currencyColumns,
        rows: [
          { concept: 'Efectivo contado', amount: cashCounted },
          { concept: 'Transferencias contadas', amount: transferCounted },
          { concept: 'Tarjetas contadas', amount: cardCounted },
          { concept: 'Propinas (sin cuadre)', amount: tipCounted },
        ],
      },
      {
        title: 'CONCILIACIÓN',
        columns: currencyColumns,
        rows: [
          { concept: 'Total esperado', amount: expectedTotal },
          { concept: 'Total contado', amount: totalCounted },
          { concept: 'Diferencia', amount: difference },
        ],
      },
      ...(close?.remarks ? [{
        title: 'OBSERVACIONES',
        columns: [{ label: 'Observación', key: 'remarks' }],
        rows: [{ remarks: close.remarks }],
      }] : []),
    ],
  };
}

/**
 * Genera el PDF del cierre de caja y retorna el base64 (sin descargar).
 * Se exporta para que PosCashRegisterPage lo use al enviar por email.
 */
export async function generateCashClosePdfBase64(close, opening, summary, incomeExtras = [], user = null) {
  const settingsRes = await fetchWithAuth('/settings');
  const settingsData = await settingsRes.json();
  const settings = settingsData?.data ?? settingsData ?? {};

  const einvRes = await fetchWithAuth('/einvoicing/config');
  const einvData = einvRes.ok ? await einvRes.json() : null;

  const operador = getOperatorUser();
  const userName = user?.firstName || user?.first_name || user?.nombre || user?.name ||
    user?.username || user?.email || close?.closing_user_name ||
    operador?.nombre || operador?.name || operador?.username ||
    operador?.email?.split('@')[0] || 'Usuario';
  const userRole = user?.roleName || user?.role_name || user?.role ||
    close?.closing_user_role || operador?.role || operador?.rol || operador?.cargo || 'Cajero/a';

  const doc = await buildCashClosePdf(close, opening, summary, incomeExtras, settings, einvData, userName, userRole);
  const dataUri = doc.output('datauristring');
  return dataUri.split(',')[1]; // return only base64 part
}

async function buildCashClosePdf(close, opening, summary, incomeExtras, settings, einvData, userName, userRole) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  let y = 20;

  doc.setFillColor(41, 128, 185);
  doc.rect(0, 0, pageWidth, 40, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont(undefined, 'bold');
  doc.text(settings.trade_name || settings.company_name || 'NOMBRE DE LA EMPRESA', pageWidth / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(8);
  doc.setFont(undefined, 'normal');
  if (settings.address) { doc.text(settings.address, pageWidth / 2, y, { align: 'center' }); y += 4; }
  doc.text(`Tel: ${settings.phone || 'N/A'} | RUC: ${settings.ruc || einvData?.ruc || 'N/A'}`, pageWidth / 2, y, { align: 'center' });

  y = 50;
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(14);
  doc.setFont(undefined, 'bold');
  doc.text('REPORTE DE CIERRE DE CAJA', pageWidth / 2, y, { align: 'center' });

  y += 8;
  doc.setFontSize(8);
  doc.setFont(undefined, 'normal');
  const fechaCierre = new Date().toLocaleString('es-EC', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  doc.text(`Fecha y Hora: ${fechaCierre}`, 15, y); y += 4;
  doc.text(`Usuario: ${userName}`, 15, y); y += 4;
  doc.text(`Cargo: ${userRole}`, 15, y); y += 4;
  doc.text(`ID Cierre: #${close?.id || Date.now()}`, 15, y);

  const totalExtras = incomeExtras.reduce((s, e) => s + Number(e.amount || 0), 0);

  // APERTURA
  y += 8;
  doc.setFillColor(245, 245, 245); doc.rect(15, y, pageWidth - 30, 6, 'F');
  doc.setFontSize(10); doc.setFont(undefined, 'bold'); doc.setTextColor(0, 0, 0);
  doc.text('APERTURA DE CAJA', 18, y + 4); y += 9;
  doc.setFontSize(9); doc.setFont(undefined, 'normal');
  const efectivoApertura = Number(opening?.total_efectivo || 0);
  const bancaApertura = Number(opening?.monto_banca || 0);
  const totalApertura = efectivoApertura + bancaApertura;
  doc.text('Efectivo inicial:', 18, y); doc.text(`$${efectivoApertura.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
  doc.text('Banca inicial:', 18, y); doc.text(`$${bancaApertura.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
  doc.setFont(undefined, 'bold');
  doc.text('Total apertura:', 18, y); doc.text(`$${totalApertura.toFixed(2)}`, pageWidth - 18, y, { align: 'right' });

  // VENTAS
  y += 8;
  doc.setFillColor(245, 245, 245); doc.rect(15, y, pageWidth - 30, 6, 'F');
  doc.setFontSize(10); doc.setFont(undefined, 'bold');
  doc.text('INGRESOS POR VENTAS', 18, y + 4); y += 9;
  doc.setFontSize(9); doc.setFont(undefined, 'normal');
  let totalVentas = 0;
  const METODO_ES = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
  if (summary?.metodos?.length > 0) {
    summary.metodos.forEach(m => {
      const monto = Number(m.total_cobrado || 0); totalVentas += monto;
      const label = METODO_ES[m.payment_method?.toLowerCase()] || m.payment_method;
      doc.text(`${label}:`, 18, y); doc.text(`$${monto.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
    });
  } else { doc.setTextColor(150, 150, 150); doc.text('Sin ventas registradas', 18, y); y += 5; doc.setTextColor(0, 0, 0); }
  doc.setFont(undefined, 'bold');
  doc.text('TOTAL VENTAS:', 18, y); doc.text(`$${totalVentas.toFixed(2)}`, pageWidth - 18, y, { align: 'right' });

  // EXTRAS
  if (incomeExtras.length > 0) {
    y += 8;
    doc.setFillColor(245, 245, 245); doc.rect(15, y, pageWidth - 30, 6, 'F');
    doc.setFontSize(10); doc.setFont(undefined, 'bold'); doc.setTextColor(0, 128, 80);
    doc.text('INGRESOS EXTRAS', 18, y + 4); y += 9;
    doc.setFontSize(9); doc.setFont(undefined, 'normal'); doc.setTextColor(0, 0, 0);
    const METODO_ES2 = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia' };
    incomeExtras.forEach(e => {
      const monto = Number(e.amount || 0);
      doc.text(`${e.description || 'Extra'} (${METODO_ES2[e.payment_method] || e.payment_method}):`, 18, y);
      doc.text(`$${monto.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
    });
    doc.setFont(undefined, 'bold');
    doc.text('TOTAL EXTRAS:', 18, y); doc.text(`$${totalExtras.toFixed(2)}`, pageWidth - 18, y, { align: 'right' });
  }

  // GASTOS
  y += 8;
  doc.setFillColor(245, 245, 245); doc.rect(15, y, pageWidth - 30, 6, 'F');
  doc.setFontSize(10); doc.setFont(undefined, 'bold');
  doc.text('EGRESOS Y GASTOS', 18, y + 4); y += 9;
  doc.setFontSize(9); doc.setFont(undefined, 'normal');
  let totalGastos = 0;
  if (summary?.gastos?.length > 0) {
    summary.gastos.forEach(g => {
      const monto = Number(g.monto || 0); totalGastos += monto;
      doc.text(`${g.concepto}:`, 18, y); doc.text(`$${monto.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
    });
  } else { doc.setTextColor(150, 150, 150); doc.text('Sin egresos registrados', 18, y); y += 5; doc.setTextColor(0, 0, 0); }
  doc.setFont(undefined, 'bold');
  doc.text('TOTAL EGRESOS:', 18, y); doc.text(`$${totalGastos.toFixed(2)}`, pageWidth - 18, y, { align: 'right' });

  // CONTEO FÍSICO
  const efectivoContado = Number(close?.cash_counted || 0);
  const transferenciaContada = Number(close?.transfer_counted || 0);
  const tarjetaContada = Number(close?.card_counted || 0);
  const propinaContada = Number(close?.tip_counted || 0);
  const totalContado = efectivoContado + transferenciaContada + tarjetaContada;
  const cajaEsperada = totalApertura + totalVentas - totalGastos + totalExtras;
  const diferencia = totalContado - cajaEsperada;
  const esCuadrado = Math.abs(diferencia) < 0.01;

  y += 10;
  doc.setFillColor(46, 204, 113); doc.rect(15, y, pageWidth - 30, 50, 'F');
  doc.setTextColor(255, 255, 255); doc.setFontSize(10); doc.setFont(undefined, 'bold');
  y += 5; doc.text('CONTEO FÍSICO DE CAJA', 18, y);
  y += 6; doc.setFontSize(9); doc.setFont(undefined, 'normal');
  doc.text('Efectivo contado:', 18, y); doc.text(`$${efectivoContado.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
  doc.text('Transferencias contadas:', 18, y); doc.text(`$${transferenciaContada.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
  doc.text('Tarjetas contadas:', 18, y); doc.text(`$${tarjetaContada.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
  if (totalExtras > 0) { doc.text('Ingresos extras:', 18, y); doc.text(`$${totalExtras.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5; }
  if (propinaContada > 0) { doc.text('Propinas (sin cuadre):', 18, y); doc.text(`$${propinaContada.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5; }
  y += 2; doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.3); doc.line(18, y, pageWidth - 18, y);
  y += 5; doc.setFontSize(9);
  doc.text('Total esperado:', 18, y); doc.text(`$${cajaEsperada.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 5;
  doc.text('Total contado:', 18, y); doc.text(`$${totalContado.toFixed(2)}`, pageWidth - 18, y, { align: 'right' }); y += 6;
  doc.setFontSize(11); doc.setFont(undefined, 'bold');
  const diferenciaTexto = esCuadrado ? 'CUADRADO OK' : diferencia > 0 ? 'SOBRANTE:' : 'FALTANTE:';
  doc.text(diferenciaTexto, 18, y); doc.text(`$${Math.abs(diferencia).toFixed(2)}`, pageWidth - 18, y, { align: 'right' });
  doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.1);

  // OBSERVACIONES
  y += 10;
  if (close?.remarks?.trim()) {
    doc.setFillColor(255, 243, 205); doc.rect(15, y, pageWidth - 30, 6, 'F');
    doc.setFontSize(9); doc.setFont(undefined, 'bold'); doc.setTextColor(0, 0, 0);
    doc.text('OBSERVACIONES', 18, y + 4); y += 9;
    doc.setFontSize(8); doc.setFont(undefined, 'normal');
    const maxWidth = pageWidth - 36;
    const lines = doc.splitTextToSize(close.remarks, maxWidth);
    lines.forEach(line => { if (y > pageHeight - 30) return; doc.text(line, 18, y); y += 4; });
  }

  // PIE
  const footerY = pageHeight - 20;
  doc.setDrawColor(200, 200, 200); doc.line(pageWidth / 2 - 30, footerY, pageWidth / 2 + 30, footerY);
  doc.setTextColor(100, 100, 100); doc.setFontSize(8); doc.setFont(undefined, 'normal');
  doc.text('Firma del responsable', pageWidth / 2, footerY + 5, { align: 'center' });
  doc.setFontSize(7);
  doc.text(`Generado el ${new Date().toLocaleDateString('es-EC')} a las ${new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}`, pageWidth / 2, footerY + 10, { align: 'center' });

  return doc;
}

export default function PrintCashClosePdfButton({
  close,
  opening,
  summary,
  incomeExtras = [],
  className,
  user,
}) {
  const customConfig = getCashCloseReportConfig({
    close,
    opening,
    summary,
    incomeExtras,
    user,
  });

  return <ReportPdfButton customConfig={customConfig} className={className} />;
}