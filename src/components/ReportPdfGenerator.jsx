// src/components/ReportPdfButton.jsx
import React, { useState } from 'react';
import { useSession } from '../context/SessionContext';
import { FiFileText, FiDownload, FiAlertCircle, FiCheckCircle } from 'react-icons/fi';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { fetchWithAuth } from '../config/api';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmtCurrency = (n) => `$${Number(n || 0).toFixed(2)}`;

function drawSectionHeader(doc, text, y, pageWidth, marginX = 15, r = 41, g = 128, b = 185) {
  doc.setFillColor(r, g, b);
  doc.rect(marginX, y, pageWidth - marginX * 2, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont(undefined, 'bold');
  doc.text(text, marginX + 3, y + 5);
  doc.setTextColor(0, 0, 0);
  return y + 10;
}

function drawDivider(doc, y, pageWidth, marginX = 15) {
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.2);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.1);
  return y + 4;
}

async function captureElement(el) {
  const canvas = await html2canvas(el, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
  });
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
  };
}

// ─── Función de tabla mejorada ──────────────────────────────────────────
function drawTable(doc, columns, rows, pageWidth, pageHeight, startY, marginX = 15, orientation = 'p', showTotals = false) {
  let y = startY;
  const totalWidth = pageWidth - marginX * 2;
  const colCount = columns.length;
  const fontSize = colCount > 18 ? 5.5 : colCount > 12 ? 6 : colCount > 8 ? 6.5 : colCount > 6 ? 7 : 7.5;
  const padding = colCount > 18 ? 1.2 : colCount > 12 ? 1.5 : colCount > 8 ? 2 : 2.5;
  const lineHeight = fontSize * 0.55;
  const MAX_COL = colCount > 18 ? 30 : colCount > 12 ? 40 : colCount > 8 ? 45 : 70;
  const MIN_COL = 8;

  doc.setFontSize(fontSize);
  doc.setFont(undefined, 'normal');
  const measureText = text => doc.getTextWidth
    ? doc.getTextWidth(String(text))
    : String(text).length * 1.8;
  const getCellText = (row, col) => {
    const value = row[col.key] ?? '';
    return String(col.formatter ? col.formatter(value) : value);
  };
  const wrapText = (text, maxWidth) => {
    const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const lines = [];
    let line = '';

    words.forEach(word => {
      const candidate = line ? `${line} ${word}` : word;
      if (measureText(candidate) <= maxWidth) {
        line = candidate;
        return;
      }

      if (line) {
        lines.push(line);
        line = '';
      }

      if (measureText(word) <= maxWidth) {
        line = word;
        return;
      }

      let fragment = '';
      Array.from(word).forEach(character => {
        const nextFragment = fragment + character;
        if (fragment && measureText(nextFragment) > maxWidth) {
          lines.push(fragment);
          fragment = character;
        } else {
          fragment = nextFragment;
        }
      });
      line = fragment;
    });

    if (line || lines.length === 0) lines.push(line);
    return lines;
  };
  const naturalWidths = columns.map(col => {
    let maxWidth = measureText(col.label || '');
    rows.forEach(row => {
      maxWidth = Math.max(maxWidth, measureText(getCellText(row, col)));
    });
    if (showTotals && col.total) {
      const total = rows.reduce((sum, row) => sum + (Number(row[col.key]) || 0), 0);
      const totalText = col.formatter ? col.formatter(total) : total;
      maxWidth = Math.max(maxWidth, measureText(totalText));
    }
    return Math.min(MAX_COL, Math.max(MIN_COL, maxWidth + padding * 2));
  });
  const naturalTotal = naturalWidths.reduce((sum, width) => sum + width, 0);
  const scale = totalWidth / naturalTotal;
  let assignedWidth = 0;
  const finalWidths = naturalWidths.map((width, idx) => {
    if (idx === naturalWidths.length - 1) return totalWidth - assignedWidth;
    const normalizedWidth = width * scale;
    assignedWidth += normalizedWidth;
    return normalizedWidth;
  });

  doc.setFont(undefined, 'bold');
  const headerLines = columns.map((col, idx) =>
    wrapText(col.label || '', Math.max(1, finalWidths[idx] - padding * 2))
  );
  doc.setFont(undefined, 'normal');
  const headerHeight = Math.max(1, ...headerLines.map(lines => lines.length)) * lineHeight + padding;

  const drawColumnDividers = (top, bottom) => {
    doc.setDrawColor(225, 225, 225);
    doc.setLineWidth(0.1);
    let x = marginX;
    for (let idx = 0; idx < finalWidths.length - 1; idx++) {
      x += finalWidths[idx];
      doc.line(x, top, x, bottom);
    }
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.1);
  };

  const drawHeader = yPos => {
    const headerTop = yPos - 1;
    doc.setFillColor(240, 240, 240);
    doc.rect(marginX, headerTop, totalWidth, headerHeight, 'F');
    doc.setFontSize(fontSize);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(60, 60, 60);
    let xAcc = marginX;
    headerLines.forEach((lines, idx) => {
      lines.forEach((line, lineIndex) => {
        doc.text(line, xAcc + finalWidths[idx] / 2, yPos + padding + lineIndex * lineHeight, { align: 'center' });
      });
      xAcc += finalWidths[idx];
    });
    doc.setTextColor(0, 0, 0);
    drawColumnDividers(headerTop, headerTop + headerHeight);
    return headerTop + headerHeight + 1;
  };

  y = drawHeader(y);

  for (let i = 0; i < rows.length; i++) {
    const cellLines = [];
    let maxLines = 1;

    columns.forEach((col, idx) => {
      const lines = wrapText(getCellText(rows[i], col), Math.max(1, finalWidths[idx] - padding * 2));
      cellLines.push(lines);
      if (lines.length > maxLines) maxLines = lines.length;
    });

    const rowHeight = maxLines * lineHeight + padding * 2;

    if (y + rowHeight > pageHeight - 28) {
      doc.addPage('a4', orientation);
      y = 20;
      y = drawHeader(y);
    }

    if (i % 2 === 0) {
      doc.setFillColor(248, 248, 248);
      doc.rect(marginX, y - 1, totalWidth, rowHeight, 'F');
    }

    doc.setFontSize(fontSize);
    doc.setFont(undefined, 'normal');
    let xAcc = marginX;
    columns.forEach((col, idx) => {
      const lines = cellLines[idx];
      const align = col.align || 'left';
      const cellWidth = finalWidths[idx];
      lines.forEach((line, li) => {
        const yLine = y + padding + li * lineHeight;
        if (align === 'right') {
          doc.text(line, xAcc + cellWidth - padding, yLine, { align: 'right' });
        } else if (align === 'center') {
          doc.text(line, xAcc + cellWidth / 2, yLine, { align: 'center' });
        } else {
          doc.text(line, xAcc + padding, yLine);
        }
      });
      xAcc += cellWidth;
    });

    drawColumnDividers(y - 1, y - 1 + rowHeight);
    y += rowHeight;
  }

  if (showTotals && columns.some(col => col.total)) {
    const totalValues = columns.map((col, idx) => {
      if (idx === 0) return 'TOTALES';
      if (!col.total) return '';
      const total = rows.reduce((sum, row) => sum + (Number(row[col.key]) || 0), 0);
      return col.formatter ? col.formatter(total) : String(total);
    });
    doc.setFont(undefined, 'bold');
    const totalLines = totalValues.map((value, idx) =>
      value === '' ? [] : wrapText(String(value), Math.max(1, finalWidths[idx] - padding * 2))
    );
    const totalRowHeight = Math.max(1, ...totalLines.map(lines => lines.length)) * lineHeight + padding * 2;

    if (y + totalRowHeight > pageHeight - 28) {
      doc.addPage('a4', orientation);
      y = 20;
      y = drawHeader(y);
    }

    doc.setFillColor(232, 232, 232);
    doc.rect(marginX, y - 1, totalWidth, totalRowHeight, 'F');
    doc.setFontSize(fontSize);
    doc.setFont(undefined, 'bold');
    let xAcc = marginX;
    columns.forEach((col, idx) => {
      const lines = totalLines[idx];
      const cellWidth = finalWidths[idx];
      const align = col.align || 'left';
      lines.forEach((line, lineIndex) => {
        const yLine = y + padding + lineIndex * lineHeight;
        if (align === 'right') {
          doc.text(line, xAcc + cellWidth - padding, yLine, { align: 'right' });
        } else if (align === 'center') {
          doc.text(line, xAcc + cellWidth / 2, yLine, { align: 'center' });
        } else {
          doc.text(line, xAcc + padding, yLine);
        }
      });
      xAcc += cellWidth;
    });
    drawColumnDividers(y - 1, y - 1 + totalRowHeight);
    y += totalRowHeight;
  }

  return y + 4;
}

// ─── Componente principal ────────────────────────────────────────────────────
export default function ReportPdfButton({ customConfig, dateRange, groupBy, title, data, chartRefs, className }) {
  const { user } = useSession();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const getNombreUsuario = () => {
    if (!user) return 'Usuario';
    const nombre = user.firstName || user.first_name || user.nombre || user.name || '';
    const apellido = user.lastName || user.last_name || user.apellido || '';
    if (nombre && apellido) return `${nombre} ${apellido}`.trim();
    if (nombre) return nombre;
    if (user.name) return user.name;
    if (user.username) return user.username;
    return 'Usuario';
  };

  const formatDateDisplay = (date) => {
    if (!date) return '';
    const parts = date.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return date;
  };

  const download = async () => {
    let config = customConfig;
    if (!config && data) {
      const totals = data.summary ?? data.totals ?? {};
      config = {
        title: title || 'Reporte',
        kpis: [
          { label: 'Ventas Totales', value: totals.total_sales, formatter: fmtCurrency },
          { label: 'Gastos Totales', value: totals.total_expenses, formatter: fmtCurrency },
          { label: 'Ganancia Neta', value: totals.net_profit, formatter: fmtCurrency, bold: true },
          { label: 'Margen de Ganancia', value: totals.total_sales ? ((totals.net_profit / totals.total_sales) * 100).toFixed(1) : '0.0', formatter: (v) => `${v}%`, bold: true }
        ],
        sections: data.sales && data.sales.length ? [{
          title: 'DETALLE POR PERÍODO',
          columns: [
            { label: 'Fecha / Categoria', key: 'date', width: 28 },
            { label: 'Ventas ($)', key: 'ventas', width: 16, formatter: fmtCurrency },
            { label: 'Gastos ($)', key: 'gastos', width: 16, formatter: fmtCurrency },
            { label: 'Margen ($)', key: 'margen', width: 16, formatter: fmtCurrency }
          ],
          rows: (data.sales || []).map(s => {
            const key = s.date ?? s.category;
            const gasto = data.expenses?.find(e => (e.date ?? e.category) === key)?.total_expenses || 0;
            const venta = s.total_sales ?? s.total ?? 0;
            return {
              date: key,
              ventas: venta,
              gastos: gasto,
              margen: venta - gasto
            };
          })
        }] : [],
        chartRefs: chartRefs || []
      };
    }
    if (!config) return;

    setGenerating(true);
    setError('');
    setSuccess('');

    try {
      const settingsRes = await fetchWithAuth('/settings');
      const settingsRaw = settingsRes.ok ? await settingsRes.json() : {};
      const settings = settingsRaw?.data ?? settingsRaw ?? {};

      const userDisplayName = getNombreUsuario();

      const chartImages = [];
      if (config.chartRefs) {
        for (const ref of config.chartRefs) {
          if (ref?.current) {
            try {
              const img = await captureElement(ref.current);
              chartImages.push(img);
            } catch {}
          }
        }
      }

      const isLandscape = config.landscape === true || config.landscape === 'landscape';
      let currentOrientation = isLandscape ? 'l' : 'p';
      const doc = new jsPDF(currentOrientation, 'mm', 'a4');
      let pageWidth = doc.internal.pageSize.width;
      let pageHeight = doc.internal.pageSize.height;
      const marginX = 15;
      let contentW = pageWidth - marginX * 2;

      // ─── ENCABEZADO ──────────────────────────────────────────────────────
      const HEADER_HEIGHT = 25;
      doc.setFillColor(30, 40, 60);
      doc.rect(0, 0, pageWidth, HEADER_HEIGHT, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      const businessName = settings.trade_name || settings.company_name || 'IDON GESTIÓN';
      doc.text(businessName, pageWidth / 2, 11, { align: 'center' });

      doc.setDrawColor(66, 133, 244);
      doc.setLineWidth(0.2);
      doc.line(50, 15, pageWidth - 50, 15);

      doc.setFontSize(6);
      doc.setFont(undefined, 'normal');
      let businessInfo = '';
      if (settings.address) businessInfo += settings.address;
      if (settings.phone) {
        if (businessInfo) businessInfo += '  |  ';
        businessInfo += `Tel: ${settings.phone}`;
      }
      if (settings.ruc) {
        if (businessInfo) businessInfo += '  |  ';
        businessInfo += `RUC: ${settings.ruc}`;
      }
      if (settings.email) {
        if (businessInfo) businessInfo += '  |  ';
        businessInfo += settings.email;
      }
      if (businessInfo) {
        doc.setTextColor(200, 210, 230);
        doc.text(businessInfo, pageWidth / 2, 20, { align: 'center' });
      }

      // ─── TÍTULO ──────────────────────────────────────────────────────────
      let y = HEADER_HEIGHT + 8;
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(14);
      doc.setFont(undefined, 'bold');
      doc.text(config.title.toUpperCase(), pageWidth / 2, y, { align: 'center' });
      y += 7;

      // ─── PERÍODO ──────────────────────────────────────────────────────────
      doc.setFontSize(9);
      doc.setFont(undefined, 'normal');
      doc.setTextColor(80, 80, 80);
      const periodText = config.period || (
        dateRange?.from && dateRange?.to
          ? `Período: ${formatDateDisplay(dateRange.from)} al ${formatDateDisplay(dateRange.to)}`
          : ''
      );
      if (periodText) {
        doc.text(String(periodText), pageWidth / 2, y, { align: 'center' });
        y += 5;
      }
      doc.setTextColor(0, 0, 0);
      y += 6;

      // ─── KPIs ────────────────────────────────────────────────────────────
      if (config.kpis && config.kpis.length) {
        y = drawSectionHeader(doc, 'RESUMEN EJECUTIVO', y, pageWidth, marginX);
        for (const k of config.kpis) {
          const value = k.formatter ? k.formatter(k.value) : (typeof k.value === 'number' ? fmtCurrency(k.value) : String(k.value));
          doc.setFontSize(9);
          doc.setFont(undefined, k.bold ? 'bold' : 'normal');
          doc.text(k.label, 18, y);
          doc.text(value, pageWidth - 18, y, { align: 'right' });
          y += 5;
        }
        y = drawDivider(doc, y + 1, pageWidth, marginX);
      }

      // ─── GRÁFICOS ──────────────────────────────────────────────────────
      if (chartImages.length) {
        y = drawSectionHeader(doc, 'GRÁFICOS', y, pageWidth, marginX);
        for (const img of chartImages) {
          const ratio = img.height / img.width;
          const imgW = contentW;
          const imgH = imgW * ratio;
          if (y + imgH > pageHeight - 30) {
            doc.addPage('a4', currentOrientation);
            y = 20;
          }
          doc.addImage(img.dataUrl, 'PNG', marginX, y, imgW, imgH);
          y += imgH + 8;
        }
        y = drawDivider(doc, y, pageWidth, marginX);
      }

      // ─── TABLAS ──────────────────────────────────────────────────────────
      if (config.sections) {
        for (const section of config.sections) {
          const isRouteDetailBlock = /^(RUTA(?:\s|$)|LIQUIDACIÓN|COBRO EN POS|FACTURA ELECTRÓNICA|ITEMS POS|PAGOS POS|DETALLE FACTURA|DESCUENTOS POS)/i
            .test(String(section.title || '').trim());
          if (isRouteDetailBlock) {
            doc.addPage('a4', 'landscape');
            const routePageWidth = doc.internal.pageSize.getWidth();
            const routePageHeight = doc.internal.pageSize.getHeight();
            const routeMarginX = 12;
            let routeY = drawSectionHeader(doc, section.title, 18, routePageWidth, routeMarginX);
            if (section.rows && section.rows.length) {
              routeY = drawTable(
                doc,
                section.columns,
                section.rows,
                routePageWidth,
                routePageHeight,
                routeY,
                routeMarginX,
                'l',
                section.showTotals === true
              );
              y = routeY + 4;
            } else {
              doc.setFontSize(8);
              doc.text('No hay datos disponibles', routeMarginX, routeY);
              y = routeY + 6;
            }
            continue;
          }
          if (/^JORNADA(?:\s|$)/i.test(String(section.title || '').trim())) {
            doc.addPage('a4', 'portrait');
            const pw = doc.internal.pageSize.getWidth();
            const ph = doc.internal.pageSize.getHeight();
            const mx = 15;
            let ly = drawSectionHeader(doc, section.title, 20, pw, mx);
            if (section.rows && section.rows.length) {
              ly = drawTable(
                doc,
                section.columns,
                section.rows,
                pw,
                ph,
                ly,
                mx,
                'p',
                section.showTotals === true
              );
              y = ly + 4;
            } else {
              doc.setFontSize(8);
              doc.text('No hay datos disponibles', mx, ly);
              y = ly + 6;
            }
            continue;
          }
          if (String(section.title || '').toUpperCase().includes('GANANCIAS POR PRODUCTO')) {
            doc.addPage('a4', 'landscape');
            const lPageWidth = doc.internal.pageSize.getWidth();
            const lPageHeight = doc.internal.pageSize.getHeight();
            const lMarginX = 12;
            let lY = drawSectionHeader(doc, section.title, 20, lPageWidth, lMarginX);
            if (section.rows && section.rows.length) {
              lY = drawTable(
                doc,
                section.columns,
                section.rows,
                lPageWidth,
                lPageHeight,
                lY,
                lMarginX,
                'l',
                section.showTotals === true
              );
              y = lY + 4;
            } else {
              doc.setFontSize(8);
              doc.text('No hay datos disponibles', lMarginX, lY);
              y = lY + 6;
            }
            continue;
          }
          if (y > pageHeight - 45) {
            doc.addPage('a4', currentOrientation);
            y = 20;
          }
          y = drawSectionHeader(doc, section.title, y, pageWidth, marginX);
          if (section.rows && section.rows.length) {
            y = drawTable(
              doc,
              section.columns,
              section.rows,
              pageWidth,
              pageHeight,
              y,
              marginX,
              currentOrientation,
              section.showTotals === true
            );
            y += 4;
          } else {
            doc.setFontSize(8);
            doc.text('No hay datos disponibles', marginX, y);
            y += 6;
          }
        }
      }

      // ─── PIE DE PÁGINA ──────────────────────────────────────────────────
      const totalPages = doc.internal.getNumberOfPages();
      const currentDate = new Date().toLocaleDateString('es-EC', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });

      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        const pw = doc.internal.pageSize.width;
        const ph = doc.internal.pageSize.height;
        const fy = ph - 12;
        doc.setFontSize(7);
        doc.setTextColor(160, 160, 160);
        doc.setFont(undefined, 'normal');
        doc.text('IDON | Simplemente eficiente', marginX, fy);
        doc.text(userDisplayName, pw / 2, fy, { align: 'center' });
        doc.text(
          `Página ${p} de ${totalPages} | ${currentDate}`,
          pw - marginX,
          fy,
          { align: 'right' }
        );
      }

      // ─── GUARDAR ──────────────────────────────────────────────────────────
      let fileName = config.filename || `${config.title.toLowerCase().replace(/\s+/g, '-')}_${dateRange?.from || 'sin-fecha'}`;
      if (!fileName.endsWith('.pdf')) fileName += '.pdf';
      doc.save(fileName);
      setSuccess('PDF generado correctamente');
      setTimeout(() => setSuccess(''), 3000);

    } catch (err) {
      console.error('Error:', err);
      setError(err.message || 'Error al generar el PDF');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <button
        type="button"
        onClick={download}
        disabled={generating || (!customConfig && !data)}
        className={className}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          gap: 'var(--space-2)', boxSizing: 'border-box', height: 28, minHeight: 28,
          padding: 'var(--space-1) var(--space-3)', fontFamily: 'var(--font-family)',
          fontWeight: 'var(--font-weight-medium)', fontSize: 'var(--font-size-xs)',
          lineHeight: 1.5, whiteSpace: 'nowrap',
          background: generating || (!customConfig && !data)
            ? 'rgba(104,66,254,0.35)'
            : 'linear-gradient(135deg,#6842fe,#4a1dcc)',
          color: '#fff', border: 'none', borderRadius: 'var(--radius-standard)',
          cursor: generating || (!customConfig && !data) ? 'not-allowed' : 'pointer',
          transition: 'opacity 0.2s',
          opacity: generating ? 0.7 : 1,
        }}
      >
        <FiFileText size={13} />
        {generating ? 'Generando PDF...' : 'PDF'}
        <FiDownload size={13} />
      </button>
      {error && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#ef4444' }}>
          <FiAlertCircle size={12} /> {error}
        </span>
      )}
      {success && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#10b981' }}>
          <FiCheckCircle size={12} /> {success}
        </span>
      )}
    </div>
  );
}