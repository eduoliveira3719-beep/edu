import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { InventoryContract } from '../types';
import { OCCURRENCE_TYPE_LABELS } from '../data/inventoryCatalog';
import {
  computeContractUnitStats,
  formatCollectionDate,
  formatInventoryDateTime,
  getContractStatusLabel,
} from './inventory';

async function loadLogoDataUrl(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 160;
        canvas.height = img.naturalHeight || 160;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = '/logo-tnk.png';
  });
}

/**
 * Generates and downloads a formal PDF receipt for a TNK Digital Inventory contract.
 */
export async function generateInventoryPdfReceipt(contract: InventoryContract): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const stats = computeContractUnitStats(contract);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const orange: [number, number, number] = [255, 106, 0];
  const dark: [number, number, number] = [17, 19, 26];
  const muted: [number, number, number] = [90, 96, 110];

  // Header band
  doc.setFillColor(dark[0], dark[1], dark[2]);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(orange[0], orange[1], orange[2]);
  doc.rect(0, 34, pageWidth, 1.5, 'F');

  const logoData = await loadLogoDataUrl();
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', 14, 7, 20, 20);
    } catch {
      // Continue cleanly without image if canvas failed
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('TNK TRANSPORTES E LOGÍSTICA', 38, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(220, 224, 232);
  doc.text('COMPROVANTE OFICIAL — INVENTÁRIO DIGITAL DA MUDANÇA', 38, 21.5);
  doc.setFontSize(8.5);
  doc.setTextColor(180, 188, 200);
  doc.text(`Emitido em: ${formatInventoryDateTime(new Date().toISOString())}`, 38, 27);

  // Contract Identification
  let cursorY = 44;
  doc.setTextColor(dark[0], dark[1], dark[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Contrato Nº ${contract.contractNumber}`, 14, cursorY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  doc.text(`Status: ${getContractStatusLabel(contract.status)}`, pageWidth - 14, cursorY, {
    align: 'right',
  });

  cursorY += 4;
  autoTable(doc, {
    startY: cursorY,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: dark, lineColor: [220, 224, 232] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [246, 247, 250], cellWidth: 38 },
      1: { cellWidth: 53 },
      2: { fontStyle: 'bold', fillColor: [246, 247, 250], cellWidth: 38 },
      3: { cellWidth: 53 },
    },
    body: [
      ['Cliente', contract.clientName, 'WhatsApp', contract.clientWhatsapp || 'Não informado'],
      ['Cidade de Origem', contract.originCity, 'Cidade de Destino', contract.destinationCity],
      ['Endereço Origem', contract.originAddress || '—', 'Endereço Destino', contract.destinationAddress || '—'],
      [
        'Data da Coleta',
        formatCollectionDate(contract.collectionDate),
        'Previsão Entrega',
        formatCollectionDate(contract.expectedDeliveryDate),
      ],
    ],
  });

  cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 32;
  cursorY += 6;

  // KPI strip
  const kpis = [
    { label: 'Unidades Cadastradas', value: String(stats.totalUnits) },
    { label: 'Unidades Coletadas', value: `${stats.collectedUnits} (${stats.collectionPercent}%)` },
    { label: 'Unidades Recebidas', value: `${stats.receivedUnits} (${stats.deliveryPercent}%)` },
    { label: 'Pendentes Entrega', value: String(stats.pendingDeliveryUnits) },
    { label: 'Ocorrências', value: String((contract.occurrences || []).length) },
  ];
  const boxW = (pageWidth - 28 - 12) / kpis.length;
  kpis.forEach((k, idx) => {
    const x = 14 + idx * (boxW + 3);
    doc.setFillColor(246, 247, 250);
    doc.setDrawColor(220, 224, 232);
    doc.roundedRect(x, cursorY, boxW, 15, 2, 2, 'FD');
    doc.setFontSize(6.8);
    doc.setTextColor(muted[0], muted[1], muted[2]);
    doc.setFont('helvetica', 'bold');
    doc.text(k.label.toUpperCase(), x + boxW / 2, cursorY + 5.2, { align: 'center' });
    doc.setFontSize(10.5);
    doc.setTextColor(dark[0], dark[1], dark[2]);
    doc.text(k.value, x + boxW / 2, cursorY + 11.4, { align: 'center' });
  });

  cursorY += 22;

  // Items / Units table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(dark[0], dark[1], dark[2]);
  doc.text('Relação de Itens e Conferência Individual', 14, cursorY);
  cursorY += 2.5;

  const itemRows: string[][] = [];
  const pendingRows: string[][] = [];

  for (const group of contract.items || []) {
    for (const unit of group.units || []) {
      const collectedStr = unit.collected
        ? `Sim${unit.collectedAt ? ` (${formatInventoryDateTime(unit.collectedAt)})` : ''}`
        : 'Não';
      const receivedStr = unit.received
        ? `Recebido${unit.receivedAt ? ` (${formatInventoryDateTime(unit.receivedAt)})` : ''}`
        : unit.collected
        ? 'Pendente'
        : '—';
      itemRows.push([
        `#${String(group.itemNumber).padStart(2, '0')}.${unit.unitNumber}`,
        unit.label,
        group.category,
        group.conditionNote || '—',
        collectedStr,
        receivedStr,
      ]);
      if (!unit.collected || !unit.received) {
        pendingRows.push([
          `#${String(group.itemNumber).padStart(2, '0')}.${unit.unitNumber}`,
          unit.label,
          !unit.collected ? 'Aguardando coleta' : 'Aguardando confirmação de entrega',
        ]);
      }
    }
  }

  autoTable(doc, {
    startY: cursorY,
    head: [['Ref.', 'Item / Unidade', 'Categoria', 'Conservação', 'Coletado', 'Recebido']],
    body: itemRows.length > 0 ? itemRows : [['—', 'Nenhum item cadastrado', '—', '—', '—', '—']],
    headStyles: { fillColor: dark, textColor: [255, 255, 255], fontSize: 7.5 },
    styles: { fontSize: 7.3, cellPadding: 2.2, textColor: dark, lineColor: [225, 229, 236] },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold' },
      1: { cellWidth: 42 },
      2: { cellWidth: 25 },
      3: { cellWidth: 37 },
      4: { cellWidth: 31 },
      5: { cellWidth: 31 },
    },
  });

  cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;

  // Pending items section if any
  if (pendingRows.length > 0) {
    cursorY += 7;
    if (cursorY > pageHeight - 50) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(180, 83, 9);
    doc.text(`Pendências Identificadas (${pendingRows.length})`, 14, cursorY);
    cursorY += 2.5;
    autoTable(doc, {
      startY: cursorY,
      head: [['Ref.', 'Item / Unidade', 'Situação']],
      body: pendingRows,
      headStyles: { fillColor: [180, 83, 9], textColor: [255, 255, 255], fontSize: 7.8 },
      styles: { fontSize: 7.6, cellPadding: 2.2 },
    });
    cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 18;
  }

  // Occurrences section
  cursorY += 7;
  if (cursorY > pageHeight - 55) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(dark[0], dark[1], dark[2]);
  doc.text(`Ocorrências Registradas (${(contract.occurrences || []).length})`, 14, cursorY);
  cursorY += 2.5;

  const occRows = (contract.occurrences || []).map((occ) => [
    OCCURRENCE_TYPE_LABELS[occ.type] || occ.type,
    occ.itemLabel || 'Geral',
    occ.description + (occ.resolutionNote ? ` | Tratativa TNK: ${occ.resolutionNote}` : ''),
    `${occ.reportedByName} (${occ.reportedByRole === 'client' ? 'Cliente' : 'Equipe TNK'})`,
    formatInventoryDateTime(occ.createdAt),
    occ.status === 'resolvida' ? 'Resolvida' : occ.status === 'em_analise' ? 'Em análise' : 'Aberta',
  ]);

  autoTable(doc, {
    startY: cursorY,
    head: [['Tipo', 'Item', 'Descrição', 'Registrado por', 'Data/Hora', 'Status']],
    body: occRows.length > 0 ? occRows : [['—', '—', 'Nenhuma ocorrência registrada até a emissão deste comprovante.', '—', '—', '—']],
    headStyles: { fillColor: orange, textColor: [255, 255, 255], fontSize: 7.5 },
    styles: { fontSize: 7.2, cellPadding: 2.2 },
  });

  cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;
  cursorY += 8;
  if (cursorY > pageHeight - 48) {
    doc.addPage();
    cursorY = 18;
  }

  // Electronic confirmation & non-waiver legal clause
  doc.setFillColor(246, 247, 250);
  doc.setDrawColor(210, 215, 226);
  doc.roundedRect(14, cursorY, pageWidth - 28, 34, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(dark[0], dark[1], dark[2]);
  doc.text('Confirmação Eletrônica da Conferência', 18, cursorY + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const confirmedLine = contract.finalizedByName
    ? `Conferência finalizada por: ${contract.finalizedByName} em ${formatInventoryDateTime(contract.finalizedAt)}.`
    : 'Conferência ainda em andamento — comprovante parcial gerado para acompanhamento.';
  doc.text(confirmedLine, 18, cursorY + 13);

  doc.setFontSize(7.6);
  doc.setTextColor(muted[0], muted[1], muted[2]);
  const disclaimer = doc.splitTextToSize(
    'AVISO LEGAL E LGPD: Este documento registra fielmente o estado da conferência realizada no momento da coleta e da entrega, e NÃO representa renúncia a direitos relativos a avarias, danos ocultos ou ocorrências registradas ou posteriormente identificadas. Os dados pessoais exibidos restringem-se exclusivamente à execução deste contrato de transporte.',
    pageWidth - 36
  );
  doc.text(disclaimer, 18, cursorY + 20);

  // Page footers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(130, 136, 148);
    doc.text(
      `TNK Transportes e Logística · www.tnktransporteselogistica.com.br · Página ${p} de ${pageCount}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const safeContract = contract.contractNumber.replace(/[^a-zA-Z0-9_-]/g, '-');
  doc.save(`TNK-Inventario-${safeContract}.pdf`);
}
