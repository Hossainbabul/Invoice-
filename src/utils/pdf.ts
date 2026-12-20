import { jsPDF } from 'jspdf';
import {
  Currency,
  DiscountType,
  InvoiceDraft,
  InvoiceStatus,
  PaymentMethodId,
  SenderProfile,
  TemplateId,
} from '../types/invoice';
import {
  computeInvoiceTotals,
  computeLineTotal,
  formatDisplayDate,
  PAYMENT_METHOD_META,
  roundMoney,
} from './invoice';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6) return { r: 30, g: 58, b: 95 };
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return { r: 30, g: 58, b: 95 };
  return { r, g, b };
}

function mixWithWhite(rgb: RGB, alpha: number): RGB {
  return {
    r: Math.round(255 * (1 - alpha) + rgb.r * alpha),
    g: Math.round(255 * (1 - alpha) + rgb.g * alpha),
    b: Math.round(255 * (1 - alpha) + rgb.b * alpha),
  };
}

/**
 * Built-in PDF standard fonts (Helvetica/Times) cover Latin-1 cleanly ($, €, £)
 * but do not include the Bengali Taka glyph (৳). Use "BDT " so BDT amounts are
 * always crisp and legible in every PDF viewer.
 */
function formatPdfMoney(amount: number, currency: Currency): string {
  const safe = roundMoney(amount);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  const sign = safe < 0 ? '-' : '';
  const prefix =
    currency === Currency.BDT
      ? 'BDT '
      : currency === Currency.EUR
      ? '€'
      : currency === Currency.GBP
      ? '£'
      : '$';
  return `${sign}${prefix}${formatted}`;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim() || 'invoice';
}

interface NormalizedLogo {
  dataUrl: string;
  width: number;
  height: number;
}

async function normalizeLogoForPdf(dataUrl: string): Promise<NormalizedLogo | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 240;
        const h = img.naturalHeight || img.height || 120;
        const maxDim = 600;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: cw,
          height: ch,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function fitDimensions(
  naturalW: number,
  naturalH: number,
  maxW: number,
  maxH: number
): { w: number; h: number } {
  const ratio = Math.min(maxW / naturalW, maxH / naturalH);
  return {
    w: naturalW * ratio,
    h: naturalH * ratio,
  };
}

function getPaymentRows(draft: InvoiceDraft): {
  label: string;
  rows: Array<{ label: string; value: string }>;
} {
  const { payment } = draft;
  const method = payment.selected;
  const label = PAYMENT_METHOD_META[method].label;
  const rows: Array<{ label: string; value: string }> = [];

  if (method === PaymentMethodId.BANK) {
    if (payment.bank.bankName) rows.push({ label: 'Bank', value: payment.bank.bankName });
    if (payment.bank.accountName)
      rows.push({ label: 'Account Name', value: payment.bank.accountName });
    if (payment.bank.accountNumber)
      rows.push({ label: 'Account No.', value: payment.bank.accountNumber });
    if (payment.bank.routingOrSwift)
      rows.push({ label: 'Routing / SWIFT', value: payment.bank.routingOrSwift });
  } else if (method === PaymentMethodId.PAYONEER) {
    if (payment.payoneer.email) rows.push({ label: 'Email', value: payment.payoneer.email });
  } else if (method === PaymentMethodId.BKASH) {
    if (payment.bkash.number) rows.push({ label: 'Number', value: payment.bkash.number });
    if (payment.bkash.accountType)
      rows.push({ label: 'Type', value: payment.bkash.accountType });
  } else if (method === PaymentMethodId.PAYPAL) {
    if (payment.paypal.email) rows.push({ label: 'Email', value: payment.paypal.email });
  }

  return { label, rows };
}

function drawSpacedText(
  doc: jsPDF,
  text: string,
  anchorX: number,
  y: number,
  spacingMm: number,
  align: 'center' | 'right' = 'center'
) {
  const chars = text.split('');
  const widths = chars.map((ch) => doc.getTextWidth(ch));
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + spacingMm * Math.max(0, chars.length - 1);
  let cursorX =
    align === 'right' ? anchorX - totalWidth : anchorX - totalWidth / 2;
  chars.forEach((ch, idx) => {
    doc.text(ch, cursorX, y);
    cursorX += widths[idx] + spacingMm;
  });
}

function drawBottomSection(
  doc: jsPDF,
  draft: InvoiceDraft,
  accent: RGB,
  softTint: RGB,
  marginX: number,
  contentW: number,
  startY: number,
  pageH: number
): number {
  const totals = computeInvoiceTotals(draft);
  const { label: methodLabel, rows: payRows } = getPaymentRows(draft);
  const isModern = draft.template === TemplateId.MODERN;
  const isElegant = draft.template === TemplateId.ELEGANT;
  const isClassic = draft.template === TemplateId.CLASSIC;

  const neededH = Math.max(38, 16 + payRows.length * 5);
  let y = startY;
  if (y + neededH > pageH - 26) {
    doc.addPage();
    y = 22;
  }

  // Payment method block (left)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('PAYMENT METHOD', marginX, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(methodLabel, marginX, y + 5.5);

  let py = y + 10.5;
  doc.setFontSize(8.8);
  if (payRows.length > 0) {
    for (const row of payRows) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      const labelW = doc.getTextWidth(`${row.label} `);
      doc.text(`${row.label}`, marginX, py);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(51, 65, 85);
      const wrappedVal = doc.splitTextToSize(row.value, contentW * 0.48 - labelW);
      doc.text(wrappedVal, marginX + labelW + 1, py);
      py += Math.max(1, wrappedVal.length) * 4.5;
    }
  }

  // Totals block (right)
  const boxW = 72;
  const boxX = marginX + contentW - boxW;
  let ty = y;

  if (isModern) {
    const lineCount =
      1 + (totals.discountAmount > 0 ? 1 : 0) + (totals.taxAmount > 0 ? 1 : 0);
    const boxH = 19 + lineCount * 6;
    doc.setFillColor(softTint.r, softTint.g, softTint.b);
    doc.roundedRect(boxX - 4, ty - 5, boxW + 4, boxH, 2.5, 2.5, 'F');
    ty += 1;
  }

  const drawTotalRow = (
    label: string,
    value: string,
    opts?: { bold?: boolean; color?: RGB }
  ) => {
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.bold ? 9.5 : 9);
    const c = opts?.color ?? { r: 71, g: 85, b: 105 };
    doc.setTextColor(c.r, c.g, c.b);
    doc.text(label, boxX, ty);
    doc.text(value, boxX + boxW - (isModern ? 3 : 0), ty, { align: 'right' });
    ty += opts?.bold ? 6.5 : 5.5;
  };

  drawTotalRow('Subtotal', formatPdfMoney(totals.subtotal, draft.currency), {
    color: { r: 51, g: 65, b: 85 },
  });

  if (totals.discountAmount > 0) {
    const dLabel =
      draft.discountType === DiscountType.PERCENT
        ? `Discount (${draft.discountValue || 0}%)`
        : 'Discount';
    drawTotalRow(dLabel, `-${formatPdfMoney(totals.discountAmount, draft.currency)}`, {
      color: { r: 51, g: 65, b: 85 },
    });
  }

  if (totals.taxAmount > 0) {
    drawTotalRow(
      `Tax (${draft.taxPercent}%)`,
      formatPdfMoney(totals.taxAmount, draft.currency),
      { color: { r: 51, g: 65, b: 85 } }
    );
  }

  ty += 1;
  if (isElegant) {
    doc.setDrawColor(accent.r, accent.g, accent.b);
    doc.setLineWidth(0.55);
  } else {
    const lineRgb = isModern ? mixWithWhite(accent, 0.25) : { r: 226, g: 232, b: 240 };
    doc.setDrawColor(lineRgb.r, lineRgb.g, lineRgb.b);
    doc.setLineWidth(0.3);
  }
  doc.line(boxX, ty - 3.5, boxX + boxW - (isModern ? 3 : 0), ty - 3.5);
  ty += 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  if (isClassic) {
    doc.setTextColor(accent.r, accent.g, accent.b);
  } else {
    doc.setTextColor(15, 23, 42);
  }
  doc.text(`Total (${draft.currency})`, boxX, ty);

  doc.setFontSize(11);
  if (isModern) {
    doc.setTextColor(accent.r, accent.g, accent.b);
  } else {
    doc.setTextColor(15, 23, 42);
  }
  doc.text(
    formatPdfMoney(totals.total, draft.currency),
    boxX + boxW - (isModern ? 3 : 0),
    ty,
    { align: 'right' }
  );

  return Math.max(py, ty + 6);
}

function drawItemsTable(
  doc: jsPDF,
  draft: InvoiceDraft,
  accent: RGB,
  marginX: number,
  contentW: number,
  startY: number,
  pageH: number
): number {
  const isClassic = draft.template === TemplateId.CLASSIC;
  const isModern = draft.template === TemplateId.MODERN;

  const colDescW = contentW - 78;
  const colQtyX = marginX + colDescW + 18;
  const colRateX = marginX + colDescW + 46;
  const colAmtX = marginX + contentW;

  const drawHeader = (yPos: number) => {
    if (isClassic) {
      doc.setFillColor(accent.r, accent.g, accent.b);
      doc.rect(marginX, yPos - 4.8, contentW, 8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text('DESCRIPTION', marginX + 3, yPos + 0.3);
      doc.text('QTY / HRS', colQtyX, yPos + 0.3, { align: 'right' });
      doc.text('RATE', colRateX, yPos + 0.3, { align: 'right' });
      doc.text('AMOUNT', colAmtX - 3, yPos + 0.3, { align: 'right' });
      return yPos + 8.5;
    }

    if (isModern) {
      doc.setTextColor(accent.r, accent.g, accent.b);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text('DESCRIPTION', marginX, yPos);
      doc.text('QTY / HRS', colQtyX, yPos, { align: 'right' });
      doc.text('RATE', colRateX, yPos, { align: 'right' });
      doc.text('AMOUNT', colAmtX, yPos, { align: 'right' });
      doc.setDrawColor(accent.r, accent.g, accent.b);
      doc.setLineWidth(0.5);
      doc.line(marginX, yPos + 2.5, marginX + contentW, yPos + 2.5);
      return yPos + 8.5;
    }

    // Elegant
    const borderRgb = mixWithWhite(accent, 0.45);
    doc.setDrawColor(borderRgb.r, borderRgb.g, borderRgb.b);
    doc.setLineWidth(0.28);
    doc.line(marginX, yPos - 4.8, marginX + contentW, yPos - 4.8);
    doc.line(marginX, yPos + 2.8, marginX + contentW, yPos + 2.8);

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('DESCRIPTION', marginX, yPos);
    doc.text('QTY / HRS', colQtyX, yPos, { align: 'right' });
    doc.text('RATE', colRateX, yPos, { align: 'right' });
    doc.text('AMOUNT', colAmtX, yPos, { align: 'right' });
    return yPos + 8.5;
  };

  let y = drawHeader(startY);
  const validItems = draft.items.filter(
    (item) => item.description.trim() !== '' || item.rate > 0
  );

  if (validItems.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text('No line items added', marginX + (isClassic ? 3 : 0), y);
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.25);
    doc.line(marginX, y + 3.5, marginX + contentW, y + 3.5);
    return y + 10;
  }

  validItems.forEach((item, idx) => {
    const desc = item.description.trim() || 'Untitled item';
    const descLines = doc.splitTextToSize(desc, colDescW - 4);
    const rowH = Math.max(8.5, descLines.length * 4.6 + 4);

    if (y + rowH > pageH - 28) {
      doc.addPage();
      y = drawHeader(22);
    }

    if (isModern && idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 4.4, contentW, rowH - 1, 'F');
    }

    doc.setFont('helvetica', isModern ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(30, 41, 59);
    doc.text(descLines, marginX + (isClassic ? 3 : 0), y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(String(item.quantity), colQtyX, y, { align: 'right' });
    doc.text(formatPdfMoney(item.rate, draft.currency), colRateX, y, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(
      formatPdfMoney(computeLineTotal(item), draft.currency),
      colAmtX - (isClassic ? 3 : 0),
      y,
      { align: 'right' }
    );

    y += rowH - 2;

    if (!isModern) {
      doc.setDrawColor(isClassic ? 226 : 241, isClassic ? 232 : 245, isClassic ? 240 : 249);
      doc.setLineWidth(0.22);
      doc.line(marginX, y - 1, marginX + contentW, y - 1);
      y += 2;
    } else {
      y += 1;
    }
  });

  return y + 6;
}

function drawFooterNotes(
  doc: jsPDF,
  draft: InvoiceDraft,
  accent: RGB,
  pageW: number,
  pageH: number,
  marginX: number,
  contentW: number
) {
  const notes = draft.notes.trim();
  if (!notes) return;

  const isElegant = draft.template === TemplateId.ELEGANT;
  const isModern = draft.template === TemplateId.MODERN;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const lines = doc.splitTextToSize(notes, isElegant ? contentW - 12 : contentW);
  const blockH = lines.length * 4.2 + 12;
  const footerTop = pageH - Math.max(24, blockH + 8);

  if (isModern) {
    doc.setFillColor(250, 250, 250);
    doc.rect(0, footerTop, pageW, pageH - footerTop, 'F');
    const lineRgb = mixWithWhite(accent, 0.2);
    doc.setDrawColor(lineRgb.r, lineRgb.g, lineRgb.b);
    doc.setLineWidth(0.25);
    doc.line(0, footerTop, pageW, footerTop);
    doc.setTextColor(71, 85, 105);
    doc.text(lines, marginX, footerTop + 9);
    return;
  }

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(marginX, footerTop, marginX + contentW, footerTop);

  if (isElegant) {
    doc.setTextColor(100, 116, 139);
    doc.text(lines, pageW / 2, footerTop + 8, { align: 'center' });
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text('NOTES', marginX, footerTop + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(71, 85, 105);
    doc.text(lines, marginX, footerTop + 11.5);
  }
}

export async function downloadInvoicePdf(
  draft: InvoiceDraft,
  sender: SenderProfile,
  status?: InvoiceStatus
): Promise<string> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const marginX = 20;
  const contentW = pageW - marginX * 2;
  const accent = hexToRgb(draft.accentColor || '#1e3a5f');
  const softTint = mixWithWhite(accent, 0.08);
  const totals = computeInvoiceTotals(draft);

  const senderName = sender.name.trim() || 'Your Name / Business';
  const senderAddrLines = sender.address
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const clientName = draft.client.name.trim() || 'Client name';
  const clientAddrLines = draft.client.address
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const logo = sender.logoDataUrl
    ? await normalizeLogoForPdf(sender.logoDataUrl)
    : null;

  let cursorY = 22;

  /* ============================= ELEGANT TEMPLATE ============================= */
  if (draft.template === TemplateId.ELEGANT) {
    if (status === InvoiceStatus.PAID) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(4, 120, 87);
      drawSpacedText(doc, 'PAID IN FULL', pageW / 2, cursorY - 5, 1.1);
      cursorY += 3;
    }

    if (logo) {
      const size = fitDimensions(logo.width, logo.height, 42, 16);
      doc.addImage(logo.dataUrl, 'PNG', (pageW - size.w) / 2, cursorY - 4, size.w, size.h);
      cursorY += size.h + 4;
    }

    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(
      sender.name.trim() ? accent.r : 148,
      sender.name.trim() ? accent.g : 163,
      sender.name.trim() ? accent.b : 184
    );
    doc.text(senderName, pageW / 2, cursorY + 4, { align: 'center' });
    cursorY += 9.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(100, 116, 139);
    const contactLines = [
      ...senderAddrLines,
      sender.email.trim(),
      sender.phone.trim(),
    ].filter(Boolean);
    for (const line of contactLines) {
      doc.text(line, pageW / 2, cursorY, { align: 'center' });
      cursorY += 4.3;
    }

    cursorY += 9;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(accent.r, accent.g, accent.b);
    drawSpacedText(doc, 'INVOICE', pageW / 2, cursorY, 2.4);
    cursorY += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(draft.invoiceNumber || 'INV-0001', pageW / 2, cursorY, { align: 'center' });
    cursorY += 9;

    // Fine double hairline divider
    const ruleColor = mixWithWhite(accent, 0.35);
    doc.setDrawColor(ruleColor.r, ruleColor.g, ruleColor.b);
    doc.setLineWidth(0.25);
    doc.line(marginX, cursorY, marginX + contentW, cursorY);
    doc.line(marginX, cursorY + 1.1, marginX + contentW, cursorY + 1.1);
    cursorY += 10;

    // Bill To (left) + Dates (right)
    const billStartY = cursorY;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('BILL TO', marginX, cursorY);
    cursorY += 5.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(
      draft.client.name.trim() ? 15 : 148,
      draft.client.name.trim() ? 23 : 163,
      draft.client.name.trim() ? 42 : 184
    );
    doc.text(clientName, marginX, cursorY);
    cursorY += 4.8;

    if (draft.client.company.trim()) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      doc.text(draft.client.company.trim(), marginX, cursorY);
      cursorY += 4.4;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(100, 116, 139);
    for (const line of [...clientAddrLines, draft.client.email.trim()].filter(Boolean)) {
      const wrapped = doc.splitTextToSize(line, contentW * 0.55);
      doc.text(wrapped, marginX, cursorY);
      cursorY += wrapped.length * 4.2;
    }

    // Dates right column
    const rightLabelX = marginX + contentW - 58;
    const rightValX = marginX + contentW;
    let dy = billStartY + 1;
    const drawMeta = (label: string, value: string, highlight = false) => {
      doc.setFont('helvetica', highlight ? 'bold' : 'normal');
      doc.setFontSize(highlight ? 9.5 : 8.8);
      doc.setTextColor(highlight ? 51 : 100, highlight ? 65 : 116, highlight ? 85 : 139);
      doc.text(label, rightLabelX, dy);
      doc.setFont('helvetica', 'bold');
      if (highlight) {
        doc.setTextColor(accent.r, accent.g, accent.b);
      } else {
        doc.setTextColor(30, 41, 59);
      }
      doc.text(value, rightValX, dy, { align: 'right' });
      dy += 5.5;
    };
    drawMeta('Issue date', formatDisplayDate(draft.issueDate));
    drawMeta('Due date', formatDisplayDate(draft.dueDate));
    dy += 1;
    drawMeta('Amount due', formatPdfMoney(totals.total, draft.currency), true);

    cursorY = Math.max(cursorY, dy) + 10;

    /* ============================= MODERN TEMPLATE ============================== */
  } else if (draft.template === TemplateId.MODERN) {
    // Full-bleed accent top banner
    const headerH = 44;
    doc.setFillColor(accent.r, accent.g, accent.b);
    doc.rect(0, 0, pageW, headerH, 'F');

    let leftTextX = marginX;
    if (logo) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(marginX, 11, 20, 20, 2, 2, 'F');
      const size = fitDimensions(logo.width, logo.height, 16, 16);
      doc.addImage(
        logo.dataUrl,
        'PNG',
        marginX + (20 - size.w) / 2,
        11 + (20 - size.h) / 2,
        size.w,
        size.h
      );
      leftTextX = marginX + 25;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.text(senderName, leftTextX, 17);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(235, 240, 248);
    let sy = 22.5;
    for (const line of [...senderAddrLines, sender.email.trim(), sender.phone.trim()]
      .filter(Boolean)
      .slice(0, 3)) {
      doc.text(line, leftTextX, sy);
      sy += 4.2;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(220, 228, 240);
    drawSpacedText(doc, 'INVOICE', pageW - marginX, 15, 0.9, 'right');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text(draft.invoiceNumber || 'INV-0001', pageW - marginX, 22.5, {
      align: 'right',
    });

    if (status === InvoiceStatus.PAID) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(167, 243, 208);
      doc.text('PAID', pageW - marginX, 28, { align: 'right' });
    }

    cursorY = headerH + 14;
    const billStartY = cursorY;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('BILLED TO', marginX, cursorY);
    cursorY += 5.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(
      draft.client.name.trim() ? 15 : 148,
      draft.client.name.trim() ? 23 : 163,
      draft.client.name.trim() ? 42 : 184
    );
    doc.text(clientName, marginX, cursorY);
    cursorY += 5;

    if (draft.client.company.trim()) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      doc.text(draft.client.company.trim(), marginX, cursorY);
      cursorY += 4.5;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(100, 116, 139);
    for (const line of [...clientAddrLines, draft.client.email.trim()].filter(Boolean)) {
      const wrapped = doc.splitTextToSize(line, contentW * 0.52);
      doc.text(wrapped, marginX, cursorY);
      cursorY += wrapped.length * 4.2;
    }

    // Soft tinted summary box right
    const sumW = 68;
    const sumX = marginX + contentW - sumW;
    doc.setFillColor(softTint.r, softTint.g, softTint.b);
    doc.roundedRect(sumX, billStartY - 5, sumW, 30, 2.5, 2.5, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(100, 116, 139);
    doc.text('Issued', sumX + 5, billStartY + 1.5);
    doc.text('Due', sumX + 5, billStartY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(formatDisplayDate(draft.issueDate), sumX + sumW - 5, billStartY + 1.5, {
      align: 'right',
    });
    doc.text(formatDisplayDate(draft.dueDate), sumX + sumW - 5, billStartY + 6.5, {
      align: 'right',
    });

    const dividerRgb = mixWithWhite(accent, 0.2);
    doc.setDrawColor(dividerRgb.r, dividerRgb.g, dividerRgb.b);
    doc.setLineWidth(0.25);
    doc.line(sumX + 5, billStartY + 10.5, sumX + sumW - 5, billStartY + 10.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text('AMOUNT DUE', sumX + 5, billStartY + 15.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(accent.r, accent.g, accent.b);
    doc.text(formatPdfMoney(totals.total, draft.currency), sumX + 5, billStartY + 21.5);

    cursorY = Math.max(cursorY, billStartY + 28) + 10;

    /* ============================= CLASSIC TEMPLATE ============================= */
  } else {
    let leftTextX = marginX;
    const headerStartY = cursorY;

    if (logo) {
      const size = fitDimensions(logo.width, logo.height, 30, 16);
      doc.addImage(logo.dataUrl, 'PNG', marginX, cursorY - 4, size.w, size.h);
      leftTextX = marginX + size.w + 5;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(
      sender.name.trim() ? 15 : 148,
      sender.name.trim() ? 23 : 163,
      sender.name.trim() ? 42 : 184
    );
    doc.text(senderName, leftTextX, cursorY);
    cursorY += 5.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(100, 116, 139);
    for (const line of [...senderAddrLines, sender.email.trim(), sender.phone.trim()].filter(
      Boolean
    )) {
      doc.text(line, leftTextX, cursorY);
      cursorY += 4.2;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(accent.r, accent.g, accent.b);
    doc.text('INVOICE', marginX + contentW, headerStartY + 2, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    doc.text(draft.invoiceNumber || 'INV-0001', marginX + contentW, headerStartY + 8.5, {
      align: 'right',
    });

    if (status === InvoiceStatus.PAID) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(4, 120, 87);
      doc.text('PAID', marginX + contentW, headerStartY + 13.5, { align: 'right' });
    }

    cursorY = Math.max(cursorY, headerStartY + 18) + 4;
    doc.setDrawColor(accent.r, accent.g, accent.b);
    doc.setLineWidth(0.7);
    doc.line(marginX, cursorY, marginX + contentW, cursorY);
    cursorY += 10;

    const billStartY = cursorY;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(accent.r, accent.g, accent.b);
    doc.text('BILL TO', marginX, cursorY);
    cursorY += 5.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(
      draft.client.name.trim() ? 15 : 148,
      draft.client.name.trim() ? 23 : 163,
      draft.client.name.trim() ? 42 : 184
    );
    doc.text(clientName, marginX, cursorY);
    cursorY += 5;

    if (draft.client.company.trim()) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      doc.text(draft.client.company.trim(), marginX, cursorY);
      cursorY += 4.5;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(100, 116, 139);
    for (const line of [...clientAddrLines, draft.client.email.trim()].filter(Boolean)) {
      const wrapped = doc.splitTextToSize(line, contentW * 0.52);
      doc.text(wrapped, marginX, cursorY);
      cursorY += wrapped.length * 4.2;
    }

    const rX = marginX + contentW - 62;
    const rEnd = marginX + contentW;
    let dy = billStartY + 1;
    const drawClassicMeta = (label: string, value: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 9.2 : 8.8);
      doc.setTextColor(bold ? 51 : 100, bold ? 65 : 116, bold ? 85 : 139);
      doc.text(label, rX, dy);
      doc.setFont('helvetica', 'bold');
      if (bold) {
        doc.setTextColor(accent.r, accent.g, accent.b);
      } else {
        doc.setTextColor(30, 41, 59);
      }
      doc.text(value, rEnd, dy, { align: 'right' });
      if (!bold) {
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.25);
        doc.line(rX, dy + 2, rEnd, dy + 2);
      }
      dy += 7;
    };
    drawClassicMeta('Issue Date', formatDisplayDate(draft.issueDate));
    drawClassicMeta('Due Date', formatDisplayDate(draft.dueDate));
    drawClassicMeta('Balance Due', formatPdfMoney(totals.total, draft.currency), true);

    cursorY = Math.max(cursorY, dy) + 9;
  }

  // Shared Table + Bottom Summary + Footer Notes
  const afterTableY = drawItemsTable(doc, draft, accent, marginX, contentW, cursorY, pageH);
  drawBottomSection(doc, draft, accent, softTint, marginX, contentW, afterTableY + 2, pageH);
  drawFooterNotes(doc, draft, accent, pageW, pageH, marginX, contentW);

  const fileName = `${sanitizeFileName(
    `${draft.invoiceNumber || 'Invoice'}${
      draft.client.name.trim() ? ` - ${draft.client.name.trim()}` : ''
    }`
  )}.pdf`;

  doc.save(fileName);
  return fileName;
}
