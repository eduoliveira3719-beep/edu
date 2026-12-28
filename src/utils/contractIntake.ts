import { ContractIntake, ContractIntakeAddress, ContractIntakePaymentMethod } from '../types';
import { TNK_WHATSAPP_NUMBER } from './calculator';

export const TNK_COMPANY_INFO = {
  legalName: 'TNK Mudanças Transportes e Logística',
  cnpj: '27.227.770/0001-28',
  address: 'Rua da Concórdia, nº 777, Bairro Maracanã, Montes Claros/MG',
  pixKey: '27.227.770/0001-28',
  pixHolder: 'Ademilson Ramos Oliveira',
  pixBank: 'Banco Inter',
  forumCity: 'Montes Claros/MG',
};

/**
 * Matches /fechar, /fechamento, or /contrato (trailing slash safe, no double slashes).
 */
export function isContractClosingPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+/g, '/').replace(/\/+$/, '').toLowerCase();
  return normalized === '/fechar' || normalized === '/fechamento' || normalized === '/contrato';
}

export function buildContractClosingUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/fechar`;
}

export function buildClosingWhatsAppInviteUrl(clientWhatsapp: string, closingUrl: string): string {
  const message =
    `Olá! Que ótimo fecharmos sua mudança com a TNK Transportes e Logística! 🚚\n\n` +
    `Para elaborarmos o seu contrato oficial, preencha seus dados neste link seguro (leva menos de 2 minutos):\n${closingUrl}\n\n` +
    `Assim que enviar, já preparamos o contrato para assinatura digital.`;
  const digits = clientWhatsapp.replace(/\D/g, '');
  const phonePrefix =
    digits.length >= 10 ? (digits.startsWith('55') ? digits : `55${digits}`) : '';
  return phonePrefix
    ? `https://wa.me/${phonePrefix}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildClosingSubmittedWhatsAppUrl(intake: Pick<
  ContractIntake,
  'protocol' | 'clientName' | 'collection' | 'delivery' | 'collectionDate' | 'deliveryDate' | 'deliveryDateTbd' | 'agreedTotalValue' | 'moveType'
>): string {
  const valueText =
    typeof intake.agreedTotalValue === 'number' && intake.agreedTotalValue > 0
      ? formatCurrencyBrl(intake.agreedTotalValue)
      : 'A confirmar no contrato';
  const deliveryDateText = intake.deliveryDateTbd
    ? 'A combinar'
    : formatShortDatePtBr(intake.deliveryDate);
  const message =
    `Olá, TNK! Acabei de enviar meus dados para emissão do contrato.\n\n` +
    `Protocolo: ${intake.protocol}\n` +
    `Cliente: ${intake.clientName}\n` +
    `Trajeto: ${intake.collection.cityState} → ${intake.delivery.cityState}\n` +
    `Coleta: ${formatShortDatePtBr(intake.collectionDate)}\n` +
    `Entrega: ${deliveryDateText}\n` +
    `Modalidade: ${getMoveTypeLabel(intake.moveType)}\n` +
    `Valor combinado: ${valueText}\n\n` +
    `Os dados completos (CPF, endereços e lista de itens) já estão salvos no painel TNK.`;
  return `https://wa.me/${TNK_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function formatCpf(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
}

/**
 * Validates Brazilian CPF using official mod-11 check digits.
 */
export function isValidCpf(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;

  let sum1 = 0;
  for (let i = 0; i < 9; i++) {
    sum1 += Number(d[i]) * (10 - i);
  }
  const rem1 = (sum1 * 10) % 11;
  const check1 = rem1 === 10 ? 0 : rem1;
  if (check1 !== Number(d[9])) return false;

  let sum2 = 0;
  for (let i = 0; i < 10; i++) {
    sum2 += Number(d[i]) * (11 - i);
  }
  const rem2 = (sum2 * 10) % 11;
  const check2 = rem2 === 10 ? 0 : rem2;
  return check2 === Number(d[10]);
}

export function formatPhoneBr(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}

export function formatCep(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5, 8)}`;
}

export function parseBrlAmount(raw: string): number | null {
  const cleaned = raw.trim().replace(/[R$\s]/gi, '');
  if (!cleaned) return null;
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0 || num > 1000000) return null;
  return Math.round(num * 100) / 100;
}

export function formatCurrencyBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function computePaymentSplit(total: number): {
  deposit40: number;
  balance60: number;
} {
  const safeTotal = Math.max(0, Math.round(total * 100) / 100);
  const deposit40 = Math.round(safeTotal * 0.4 * 100) / 100;
  const balance60 = Math.round((safeTotal - deposit40) * 100) / 100;
  return { deposit40, balance60 };
}

const UNITS = [
  '', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove',
];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS = [
  '', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos',
];

function chunkToWords(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h > 0) parts.push(HUNDREDS[h]);
  if (rest > 0) {
    if (rest < 20) parts.push(UNITS[rest]);
    else {
      const t = Math.floor(rest / 10);
      const u = rest % 10;
      parts.push(u > 0 ? `${TENS[t]} e ${UNITS[u]}` : TENS[t]);
    }
  }
  return parts.join(' e ');
}

function intToPortugueseWords(n: number): string {
  if (n === 0) return 'zero';
  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const remainder = n % 1000;
  const segments: string[] = [];

  if (millions > 0) {
    segments.push(millions === 1 ? 'um milhão' : `${chunkToWords(millions)} milhões`);
  }
  if (thousands > 0) {
    segments.push(thousands === 1 ? 'mil' : `${chunkToWords(thousands)} mil`);
  }
  if (remainder > 0) {
    segments.push(chunkToWords(remainder));
  }

  if (segments.length === 1) return segments[0];
  if (segments.length === 2) {
    const useAnd = remainder > 0 && (remainder < 100 || remainder % 100 === 0);
    return useAnd ? `${segments[0]} e ${segments[1]}` : `${segments[0]} ${segments[1]}`;
  }
  return `${segments[0]}, ${segments[1]} e ${segments[2]}`;
}

export function numberToPortugueseWordsBrl(amount: number): string {
  const safe = Math.max(0, Math.round(amount * 100));
  const reais = Math.floor(safe / 100);
  const cents = safe % 100;
  const parts: string[] = [];
  if (reais > 0) {
    parts.push(`${intToPortugueseWords(reais)} ${reais === 1 ? 'real' : 'reais'}`);
  }
  if (cents > 0) {
    parts.push(`${intToPortugueseWords(cents)} ${cents === 1 ? 'centavo' : 'centavos'}`);
  }
  return parts.length > 0 ? parts.join(' e ') : 'zero reais';
}

const MONTHS_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export function formatShortDatePtBr(dateStr?: string | null): string {
  if (!dateStr) return 'A definir';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatLongDatePtBr(dateStr?: string | null): string {
  if (!dateStr) return 'data a combinar';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return `${match[3]} de ${MONTHS_PT[monthIdx]} de ${match[1]}`;
}

export function formatAddressLine(addr: ContractIntakeAddress): string {
  const streetPart = [addr.street.trim(), addr.number.trim()].filter(Boolean).join(', ');
  const compPart = addr.complement.trim() ? ` (${addr.complement.trim()})` : '';
  const hoodPart = addr.neighborhood.trim();
  const cityPart = addr.cityState.trim();
  const zipPart = addr.zip.trim() ? ` - CEP ${formatCep(addr.zip)}` : '';
  return [
    `${streetPart}${compPart}`,
    hoodPart,
    cityPart,
  ]
    .filter((s) => s.trim().length > 0)
    .join(' – ') + zipPart;
}

export function describePropertyAccess(addr: ContractIntakeAddress): string {
  const base = addr.propertyType === 'Apartamento' ? 'em apartamento' : addr.propertyType === 'Casa' ? 'em casa' : 'em imóvel comercial';
  if (addr.propertyType === 'Casa' && addr.stairsFloors === 0) {
    return `${base} térrea${addr.hasAccessRestriction && addr.accessRestrictionNote ? ` (${addr.accessRestrictionNote})` : ''}`;
  }
  const elev = addr.hasElevator
    ? 'com elevador'
    : addr.stairsFloors > 0
    ? `sem elevador (${addr.stairsFloors} ${addr.stairsFloors === 1 ? 'lance/andar' : 'lances/andares'} de escada)`
    : 'sem elevador';
  const restr = addr.hasAccessRestriction && addr.accessRestrictionNote.trim()
    ? ` – atenção acesso: ${addr.accessRestrictionNote.trim()}`
    : '';
  return `${base} ${elev}${restr}`;
}

export function getMoveTypeLabel(moveType: 'Exclusiva' | 'Compartilhada'): string {
  return moveType === 'Compartilhada' ? 'Frete compartilhado' : 'Frete exclusivo';
}

export function getPaymentMethodLabel(method: ContractIntakePaymentMethod): string {
  switch (method) {
    case 'pix_40_60':
      return 'PIX (40% sinal + 60% antes da viagem)';
    case 'cartao_12x':
      return 'Cartão de crédito em até 12x (com taxas aplicáveis)';
    case 'outro_combinado':
      return 'Outra condição combinada com a TNK';
  }
}

export function getIntakeStatusLabel(status: ContractIntake['status']): string {
  switch (status) {
    case 'pendente':
      return 'Aguardando contrato';
    case 'contrato_gerado':
      return 'Contrato gerado';
    case 'convertido':
      return 'Convertido em inventário';
  }
}

export function suggestContractNumber(protocol: string, createdAt?: string): string {
  const year = (createdAt || new Date().toISOString()).slice(0, 4);
  const digits = protocol.replace(/\D/g, '').slice(-4).padStart(4, '0');
  return `${digits}${year}`;
}

/**
 * Generates clean ready-to-paste text matching TNK contract clauses.
 */
export function buildContractDraftText(intake: ContractIntake, contractNumber?: string): string {
  const number = contractNumber || intake.contractNumber || suggestContractNumber(intake.protocol, intake.createdAt);
  const residential = intake.sameAddressAsCollection || !intake.residentialAddress.trim()
    ? formatAddressLine(intake.collection)
    : intake.residentialAddress.trim();
  const collectionAddr = formatAddressLine(intake.collection);
  const deliveryAddr = formatAddressLine(intake.delivery);
  const deliveryDateText = intake.deliveryDateTbd
    ? 'data a combinar entre as partes'
    : `no dia ${formatLongDatePtBr(intake.deliveryDate)}`;
  const totalText =
    typeof intake.agreedTotalValue === 'number' && intake.agreedTotalValue > 0
      ? (() => {
          const split = computePaymentSplit(intake.agreedTotalValue);
          return `${formatCurrencyBrl(intake.agreedTotalValue)} (${numberToPortugueseWordsBrl(intake.agreedTotalValue)})\n` +
            `• 1ª parcela (40% - sinal): ${formatCurrencyBrl(split.deposit40)} (${numberToPortugueseWordsBrl(split.deposit40)})\n` +
            `• 2ª parcela (60% - antes da viagem): ${formatCurrencyBrl(split.balance60)} (${numberToPortugueseWordsBrl(split.balance60)})`;
        })()
      : 'A definir pela TNK antes do envio do contrato';

  return [
    `CONTRATO Nº ${number}`,
    `Protocolo de Fechamento: ${intake.protocol}`,
    ``,
    `CONTRATANTE: ${intake.clientName}, CPF nº ${intake.clientCpf}, residente e domiciliado(a) na ${residential}.`,
    `WhatsApp: ${intake.clientWhatsapp}${intake.clientEmail ? ` | E-mail: ${intake.clientEmail}` : ''}`,
    `CONTRATADA: ${TNK_COMPANY_INFO.legalName}, CNPJ nº ${TNK_COMPANY_INFO.cnpj}, ${TNK_COMPANY_INFO.address}.`,
    ``,
    `CLÁUSULA 1.1 (OBJETO / ITENS):`,
    intake.itemsList || '(Não informado)',
    ``,
    `CLÁUSULA 2.1 (RETIRADA E ENTREGA):`,
    `Retirada: ${collectionAddr}, ${describePropertyAccess(intake.collection)}, data prevista para ${formatLongDatePtBr(intake.collectionDate)}.`,
    `Entrega: ${deliveryAddr}, ${describePropertyAccess(intake.delivery)}, ${deliveryDateText}.`,
    ``,
    `CLÁUSULA 3.1 (DESMONTAGEM E MONTAGEM):`,
    intake.disassemblyItems.trim() || 'Nenhum item especificado para desmontagem/montagem.',
    ``,
    `CLÁUSULA 5.1 (VALOR E PAGAMENTO):`,
    totalText,
    `Chave PIX CNPJ: ${TNK_COMPANY_INFO.pixKey} | Favorecido: ${TNK_COMPANY_INFO.pixHolder} | ${TNK_COMPANY_INFO.pixBank}`,
    ``,
    `CLÁUSULA 6.1 (MODALIDADE):`,
    `${getMoveTypeLabel(intake.moveType)}.`,
    intake.witnessName.trim()
      ? `\nTESTEMUNHA INFORMADA: ${intake.witnessName.trim()}${intake.witnessCpf.trim() ? ` — CPF: ${intake.witnessCpf.trim()}` : ''}`
      : '',
    intake.generalNotes.trim() ? `\nOBSERVAÇÕES: ${intake.generalNotes.trim()}` : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .trim();
}
