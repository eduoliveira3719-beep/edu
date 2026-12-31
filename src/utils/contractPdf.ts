import { jsPDF } from 'jspdf';
import {
  ContractClauseSection,
  ContractIntake,
  ContractSignatureEvidence,
} from '../types';
import {
  formatAddressLine,
  suggestContractNumber,
  TNK_COMPANY_INFO,
} from './contractIntake';
import {
  formatDateTimeBrasilia,
  resolveContractClauses,
} from './contractSign';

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
        if (!ctx) return resolve(null);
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
 * Generates a formal multi-page PDF contract following the exact structure and 10 clauses
 * of TNK Mudanças Transportes e Logística (ready for digital signature, e.g., gov.br).
 */
export async function generateTnkContractPdf(
  intake: ContractIntake,
  overrides?: {
    contractNumber?: string;
    totalValue?: number | null;
    signature?: ContractSignatureEvidence | null;
    customClauses?: ContractClauseSection[] | null;
    customNotes?: string | null;
  }
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoData = await loadLogoDataUrl();
  const signature = overrides?.signature ?? null;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const maxWidth = pageWidth - marginX * 2;
  const contractNumber =
    overrides?.contractNumber?.trim() ||
    intake.contractNumber?.trim() ||
    suggestContractNumber(intake.protocol, intake.createdAt);
  const totalValue =
    overrides?.totalValue !== undefined ? overrides.totalValue : intake.agreedTotalValue;

  const drawHeader = () => {
    if (logoData) {
      try {
        doc.addImage(logoData, 'PNG', marginX, 11, 22, 22);
      } catch {
        // Ignore logo decode issue
      }
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 15, 15);
    doc.text(`CONTRATO Nº ${contractNumber}`, pageWidth - marginX, 20, { align: 'right' });
  };

  let y = 44;
  drawHeader();

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 20) {
      doc.addPage();
      drawHeader();
      y = 42;
    }
  };

  const addHeading = (text: string, size = 11.5, gapAfter = 4) => {
    ensureSpace(12);
    doc.setFont('times', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(15, 15, 15);
    doc.text(text, marginX, y);
    y += gapAfter + 2;
  };

  const addParagraph = (text: string, gapAfter = 3.8, size = 10.5) => {
    const applyBodyFont = () => {
      doc.setFont('times', 'normal');
      doc.setFontSize(size);
      doc.setTextColor(25, 25, 25);
    };
    applyBodyFont();
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    const lineHeight = size * 0.45;
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      // Re-apply font after potential page break because drawHeader() sets bold 12pt
      applyBodyFont();
      doc.text(line, marginX, y);
      y += lineHeight;
    }
    y += gapAfter;
  };

  // Document title
  doc.setFont('times', 'bold');
  doc.setFontSize(13.5);
  doc.text('PRESTAÇÃO DE SERVIÇOS DE TRANSPORTE DE MUDANÇA', marginX, y);
  y += 9;

  const residentialAddr =
    intake.sameAddressAsCollection || !intake.residentialAddress.trim()
      ? formatAddressLine(intake.collection)
      : intake.residentialAddress.trim();

  addParagraph(
    `CONTRATANTE: ${intake.clientName}, CPF nº ${intake.clientCpf}, residente e domiciliado(a) na ${residentialAddr}, doravante denominado(a) CONTRATANTE.`
  );
  addParagraph(
    `CONTRATADA: ${TNK_COMPANY_INFO.legalName}, inscrita no CNPJ nº ${TNK_COMPANY_INFO.cnpj}, localizada na ${TNK_COMPANY_INFO.address}, doravante denominada CONTRATADA.`
  );
  addParagraph(
    'As partes acima identificadas firmam o presente Contrato de Prestação de Serviços de Transporte de Mudança, mediante as cláusulas e condições seguintes:',
    5
  );

  // Cláusulas do contrato (personalizadas quando definidas, ou padrão oficial de 10 cláusulas)
  const clauseSections = resolveContractClauses(
    intake,
    totalValue,
    overrides?.customClauses
  );
  clauseSections.forEach((section, idx) => {
    addHeading(section.heading);
    const isLastClause = idx === clauseSections.length - 1;
    section.paragraphs.forEach((paragraph, pIdx) => {
      const gap = isLastClause && pIdx === section.paragraphs.length - 1 ? 7 : 3.8;
      addParagraph(paragraph, gap);
    });
  });

  const effectiveNotes =
    overrides?.customNotes !== undefined && overrides.customNotes !== null
      ? overrides.customNotes.trim()
      : intake.generalNotes.trim();
  if (effectiveNotes) {
    addParagraph(`OBSERVAÇÕES ADICIONAIS: ${effectiveNotes}`, 6, 10);
  }

  // Closing & signature blocks
  ensureSpace(signature ? 125 : 95);
  addParagraph(
    'E, por estarem justas e contratadas, as partes assinam o presente instrumento em duas vias de igual teor.',
    14
  );

  const centerX = pageWidth / 2;
  doc.setDrawColor(60, 60, 60);
  doc.setFont('times', 'bold');
  doc.setFontSize(11);

  doc.line(centerX - 48, y, centerX + 48, y);
  y += 5;
  doc.text(TNK_COMPANY_INFO.legalName.toUpperCase(), centerX, y, { align: 'center' });
  y += 4.5;
  doc.text(`CNPJ: ${TNK_COMPANY_INFO.cnpj}`, centerX, y, { align: 'center' });
  y += signature ? 28 : 18;

  if (signature && signature.signatureDataUrl) {
    try {
      doc.addImage(signature.signatureDataUrl, 'PNG', centerX - 36, y - 21, 72, 19);
    } catch {
      // Ignore invalid image decode safely
    }
  }

  doc.setDrawColor(60, 60, 60);
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 15, 15);
  doc.line(centerX - 48, y, centerX + 48, y);
  y += 5;
  doc.text(intake.clientName, centerX, y, { align: 'center' });
  y += 4.5;
  doc.text(`CPF: ${intake.clientCpf}`, centerX, y, { align: 'center' });
  if (signature) {
    doc.setFont('times', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(22, 101, 52);
    y += 4;
    doc.text(
      `Assinado eletronicamente em ${formatDateTimeBrasilia(signature.signedAt)} · Código ${signature.verificationCode}`,
      centerX,
      y,
      { align: 'center' }
    );
    doc.setTextColor(15, 15, 15);
  }
  y += 14;

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.text('TESTEMUNHAS', centerX, y, { align: 'center' });
  y += 12;

  doc.line(centerX - 45, y, centerX + 45, y);
  y += 4.5;
  doc.text(
    intake.witnessName.trim()
      ? `TESTEMUNHA 01: ${intake.witnessName.trim()}${intake.witnessCpf.trim() ? ` (CPF: ${intake.witnessCpf.trim()})` : ''}`
      : 'TESTEMUNHA 01',
    centerX,
    y,
    { align: 'center' }
  );
  y += 13;

  doc.line(centerX - 45, y, centerX + 45, y);
  y += 4.5;
  doc.text('TESTEMUNHA 02', centerX, y, { align: 'center' });

  if (signature) {
    y += 12;
    const boxHeight = 36;
    ensureSpace(boxHeight + 6);

    doc.setFillColor(246, 249, 247);
    doc.setDrawColor(134, 189, 154);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, y, maxWidth, boxHeight, 2, 2, 'FD');

    let by = y + 6.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(21, 101, 52);
    doc.text('REGISTRO DE ASSINATURA ELETRÔNICA', marginX + 5, by);

    by += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(40, 40, 40);
    doc.text(`Assinante: ${signature.signerName}   |   CPF confirmado: ${signature.signerCpf}`, marginX + 5, by);
    by += 4.3;
    doc.text(`Data/hora do registro: ${formatDateTimeBrasilia(signature.signedAt)}   |   IP: ${signature.ip}`, marginX + 5, by);
    by += 4.3;
    doc.text(`Código verificador: ${signature.verificationCode}   |   Hash SHA-256: ${signature.documentHash.slice(0, 32)}...`, marginX + 5, by);
    by += 4.3;
    const uaText = signature.userAgent ? signature.userAgent.slice(0, 95) : 'Navegador não informado';
    doc.text(`Dispositivo: ${uaText}`, marginX + 5, by);
    by += 4.8;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.1);
    doc.setTextColor(90, 90, 90);
    const legalNoteLines = doc.splitTextToSize(
      'Assinatura eletrônica simples registrada com aceite expresso, confirmação de CPF, carimbo de data/hora, endereço IP e código verificador da íntegra do documento.',
      maxWidth - 10
    ) as string[];
    doc.text(legalNoteLines, marginX + 5, by);
  }

  const suffix = signature ? '-Assinado' : '';
  doc.save(`TNK-Contrato-${contractNumber.replace(/[^A-Za-z0-9_-]/g, '')}${suffix}.pdf`);
}
