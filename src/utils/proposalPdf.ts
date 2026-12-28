import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MovingProposal } from '../types';
import { formatCurrencyBrl, formatShortDatePtBr, getMoveTypeLabel, TNK_COMPANY_INFO } from './contractIntake';
import { ComputedProposalTotals, formatProposalValidUntil } from './proposals';

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch('/logo-tnk.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('logo read failed'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateProposalPdf(
  proposal: MovingProposal,
  totals: ComputedProposalTotals,
  clientNote = ''
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoData = await loadLogoDataUrl();
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;

  // Header band
  doc.setFillColor(18, 20, 28);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(255, 106, 0);
  doc.rect(0, 34, pageWidth, 2, 'F');

  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', marginX, 7, 20, 20);
    } catch {
      // Ignore logo decode issue
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PROPOSTA PERSONALIZADA DE MUDANÇA', marginX + 25, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(210, 214, 224);
  doc.text(`${TNK_COMPANY_INFO.legalName} · CNPJ ${TNK_COMPANY_INFO.cnpj}`, marginX + 25, 22);
  doc.text(`Proposta: ${proposal.code} · Validade: ${formatProposalValidUntil(proposal.createdAt, proposal.validityDays)}`, marginX + 25, 28);

  let y = 46;
  doc.setTextColor(20, 24, 34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Cliente: ${proposal.clientName}`, marginX, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(65, 72, 86);
  const dateText = proposal.estimatedDateTbd ? 'A combinar' : formatShortDatePtBr(proposal.estimatedDate);
  doc.text(`Trajeto: ${proposal.originCity} -> ${proposal.destinationCity}`, marginX, y);
  y += 5.5;
  doc.text(`Modalidade: ${getMoveTypeLabel(proposal.moveType)}   |   Data prevista: ${dateText}`, marginX, y);
  y += 8;

  // Included items list
  const includedLines = proposal.baseSummary
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const includedAddons = proposal.addons.filter((a) => a.includedInBase).map((a) => a.title);
  const allIncluded = [...includedLines, ...includedAddons];

  if (allIncluded.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(20, 24, 34);
    doc.text('Incluso no valor base:', marginX, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(55, 62, 75);
    for (const line of allIncluded) {
      const wrapped = doc.splitTextToSize(`• ${line}`, pageWidth - marginX * 2) as string[];
      doc.text(wrapped, marginX + 2, y);
      y += wrapped.length * 4.5;
    }
    y += 4;
  }

  // Price table
  const rows: string[][] = [
    ['Transporte base', '1', formatCurrencyBrl(totals.basePrice), formatCurrencyBrl(totals.basePrice)],
  ];
  for (const line of totals.selectedLines) {
    rows.push([
      line.item.title,
      line.item.mode === 'quantity' ? `${line.quantity} ${line.item.unitLabel}(s)` : 'Incluído',
      formatCurrencyBrl(line.item.unitPrice),
      formatCurrencyBrl(line.subtotal),
    ]);
  }

  autoTable(doc, {
    startY: y,
    head: [['Descrição', 'Qtd.', 'Unitário', 'Subtotal']],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [18, 20, 28], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 9.5, cellPadding: 3 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: marginX, right: marginX },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30) + 8;

  // Totals box
  doc.setFillColor(246, 247, 250);
  doc.setDrawColor(220, 224, 232);
  doc.roundedRect(marginX, finalY, pageWidth - marginX * 2, 26, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(20, 24, 34);
  doc.text(`Total da mudança: ${formatCurrencyBrl(totals.total)}`, marginX + 5, finalY + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(65, 72, 86);
  doc.text(
    `1ª parcela (40% sinal na assinatura): ${formatCurrencyBrl(totals.deposit40)}`,
    marginX + 5,
    finalY + 16
  );
  doc.text(
    `2ª parcela (60% antes do início da viagem): ${formatCurrencyBrl(totals.balance60)}`,
    marginX + 5,
    finalY + 21.5
  );

  let noteY = finalY + 34;
  if (proposal.notes.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(20, 24, 34);
    doc.text('Observações da TNK:', marginX, noteY);
    noteY += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(65, 72, 86);
    const wrapped = doc.splitTextToSize(proposal.notes.trim(), pageWidth - marginX * 2) as string[];
    doc.text(wrapped, marginX, noteY);
    noteY += wrapped.length * 4.5 + 3;
  }

  if (clientNote.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(20, 24, 34);
    doc.text('Observações do cliente:', marginX, noteY);
    noteY += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(65, 72, 86);
    const wrapped = doc.splitTextToSize(clientNote.trim(), pageWidth - marginX * 2) as string[];
    doc.text(wrapped, marginX, noteY);
  }

  doc.save(`TNK-Proposta-${proposal.code.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`);
}
