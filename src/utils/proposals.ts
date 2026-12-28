import {
  MovingProposal,
  ProposalAddonCategory,
  ProposalAddonItem,
  ProposalSelectionEntry,
  ProposalStatus,
} from '../types';
import { TNK_WHATSAPP_NUMBER } from './calculator';
import {
  computePaymentSplit,
  formatCurrencyBrl,
  formatShortDatePtBr,
  getMoveTypeLabel,
  parseBrlAmount,
} from './contractIntake';

export const PROPOSAL_CATEGORY_LABELS: Record<ProposalAddonCategory, string> = {
  mao_de_obra: 'Mão de obra e equipe',
  desmontagem: 'Desmontagem e montagem',
  embalagem: 'Embalagem e materiais',
  seguranca: 'Proteção e seguro',
  acesso: 'Acesso e logística especial',
  outros: 'Outros adicionais',
};

export const PROPOSAL_CATEGORY_ORDER: ProposalAddonCategory[] = [
  'mao_de_obra',
  'desmontagem',
  'embalagem',
  'seguranca',
  'acesso',
  'outros',
];

export const PROPOSAL_BASE_INCLUDED_DEFAULTS: string[] = [
  'Caminhão baú fechado e higienizado para transporte',
  'Motorista profissional e transporte porta a porta',
  'Mantas térmicas e cintas de amarração durante a viagem',
  'Conferência de carga e Inventário Digital TNK',
  'Atendimento direto pelo WhatsApp da equipe TNK',
];

export function createDefaultProposalAddons(): ProposalAddonItem[] {
  return [
    {
      id: 'carregamento',
      title: 'Carregamento e descarregamento',
      description: 'Equipe TNK realiza a retirada no imóvel de origem e a descarga no imóvel de destino.',
      category: 'mao_de_obra',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 450,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
    {
      id: 'ajudante_extra',
      title: 'Ajudante extra',
      description: 'Profissional adicional para agilizar mudanças maiores ou com escadas.',
      category: 'mao_de_obra',
      mode: 'quantity',
      unitLabel: 'ajudante',
      unitPrice: 220,
      defaultQty: 0,
      maxQty: 6,
      includedInBase: false,
    },
    {
      id: 'desmontagem',
      title: 'Desmontagem de móveis',
      description: 'Desmontagem técnica de guarda-roupas, camas, mesas e móveis convencionais na origem.',
      category: 'desmontagem',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 350,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
    {
      id: 'montagem',
      title: 'Montagem de móveis no destino',
      description: 'Remontagem dos mesmos móveis desmontados no novo endereço (não inclui elétrica/hidráulica).',
      category: 'desmontagem',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 350,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
    {
      id: 'embalagem_miudezas',
      title: 'Embalagem de miudezas em caixas',
      description: 'Nossa equipe embala louças, utensílios de cozinha, livros e itens pessoais com cuidado.',
      category: 'embalagem',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 520,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
    {
      id: 'embalagem_moveis',
      title: 'Embalagem reforçada de móveis',
      description: 'Proteção extra com papelão ondulado, plástico bolha e filme stretch nos móveis.',
      category: 'embalagem',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 400,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
    {
      id: 'caixas_papelao',
      title: 'Caixas de papelão reforçadas',
      description: 'Caixas resistentes ideais para louças, roupas dobradas e objetos pesados.',
      category: 'embalagem',
      mode: 'quantity',
      unitLabel: 'caixa',
      unitPrice: 18,
      defaultQty: 0,
      maxQty: 60,
      includedInBase: false,
    },
    {
      id: 'plastico_bolha',
      title: 'Rolo de plástico bolha',
      description: 'Proteção amortecedora para vidros, quadros, TVs e itens frágeis.',
      category: 'embalagem',
      mode: 'quantity',
      unitLabel: 'rolo',
      unitPrice: 95,
      defaultQty: 0,
      maxQty: 15,
      includedInBase: false,
    },
    {
      id: 'filme_stretch',
      title: 'Rolo de filme stretch',
      description: 'Envolve sofás, colchões e gaveteiros evitando poeira, riscos e umidade.',
      category: 'embalagem',
      mode: 'quantity',
      unitLabel: 'rolo',
      unitPrice: 75,
      defaultQty: 0,
      maxQty: 15,
      includedInBase: false,
    },
    {
      id: 'fita_adesiva',
      title: 'Fita adesiva reforçada',
      description: 'Rolo largo de alta aderência para fechamento seguro das caixas.',
      category: 'embalagem',
      mode: 'quantity',
      unitLabel: 'rolo',
      unitPrice: 12,
      defaultQty: 0,
      maxQty: 30,
      includedInBase: false,
    },
    {
      id: 'caixa_cabideiro',
      title: 'Caixa cabideiro (roupas em cabide)',
      description: 'Transporte de roupas sociais e vestidos direto no cabide, sem amassar.',
      category: 'embalagem',
      mode: 'quantity',
      unitLabel: 'unidade',
      unitPrice: 65,
      defaultQty: 0,
      maxQty: 12,
      includedInBase: false,
    },
    {
      id: 'protecao_eletronicos',
      title: 'Embalagem especial para TV e eletrônicos',
      description: 'Envelopamento reforçado com dupla camada protetora para telas e monitores.',
      category: 'seguranca',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 180,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
    {
      id: 'seguro_adicional',
      title: 'Seguro adicional de carga',
      description: 'Cobertura complementar para bens de maior valor durante todo o trajeto.',
      category: 'seguranca',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 280,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
    {
      id: 'taxa_acesso',
      title: 'Escadas / acesso especial',
      description: 'Atendimento adicional para imóveis sem elevador ou caminhada longa de estacionamento.',
      category: 'acesso',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 250,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
    },
  ];
}

export type ProposalAddonVisibility = 'oculto' | 'opcional' | 'incluso';

export interface DraftProposalAddon extends ProposalAddonItem {
  visibility: ProposalAddonVisibility;
  priceRaw: string;
  isCustom?: boolean;
}

export function formatBrlInputValue(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Builds the editable list for the proposal builder.
 * - New proposal (no savedAddons): all TNK template items start as 'oculto' with empty price,
 *   so the owner explicitly chooses what to offer and defines each price for that client.
 * - Existing/duplicated proposal: saved items keep their status & price, while unused template
 *   items appear below as 'oculto' so they can easily be turned on or off.
 */
export function buildDraftAddons(savedAddons?: ProposalAddonItem[]): DraftProposalAddon[] {
  const templates = createDefaultProposalAddons();
  if (!savedAddons) {
    return templates.map((item) => ({
      ...item,
      unitPrice: 0,
      defaultQty: 0,
      visibility: 'oculto',
      priceRaw: '',
      isCustom: false,
    }));
  }

  const savedIds = new Set<string>();
  const activeDrafts: DraftProposalAddon[] = savedAddons.map((item) => {
    savedIds.add(item.id);
    const isTemplate = templates.some((t) => t.id === item.id);
    return {
      ...item,
      visibility: item.includedInBase ? 'incluso' : 'opcional',
      priceRaw: item.includedInBase ? '' : formatBrlInputValue(item.unitPrice),
      isCustom: !isTemplate,
    };
  });

  const hiddenTemplates: DraftProposalAddon[] = templates
    .filter((t) => !savedIds.has(t.id))
    .map((item) => ({
      ...item,
      unitPrice: 0,
      defaultQty: 0,
      visibility: 'oculto',
      priceRaw: '',
      isCustom: false,
    }));

  return [...activeDrafts, ...hiddenTemplates];
}

/**
 * Converts builder items into the exact array sent to the server.
 * Items marked as 'oculto' are completely stripped so they never appear on the client link.
 */
export function serializeDraftAddons(
  draftAddons: DraftProposalAddon[]
): { ok: true; addons: ProposalAddonItem[] } | { ok: false; error: string } {
  const result: ProposalAddonItem[] = [];

  for (const item of draftAddons) {
    if (item.visibility === 'oculto') continue;
    const title = item.title.trim();
    if (!title) {
      return { ok: false, error: 'Preencha o nome de todos os itens ativados nesta proposta.' };
    }

    if (item.visibility === 'incluso') {
      result.push({
        id: item.id,
        title,
        description: item.description.trim(),
        category: item.category,
        mode: 'toggle',
        unitLabel: 'serviço',
        unitPrice: 0,
        defaultQty: 0,
        maxQty: 1,
        includedInBase: true,
      });
      continue;
    }

    const parsedPrice = parseBrlAmount(item.priceRaw);
    if (!parsedPrice || parsedPrice <= 0) {
      return {
        ok: false,
        error: `Informe o valor de "${title}" ou altere para "Não oferecer" / "Já incluso".`,
      };
    }

    const maxQty = item.mode === 'quantity' ? Math.max(1, Math.min(500, Math.floor(item.maxQty) || 20)) : 1;
    const unitLabel = item.unitLabel.trim() || (item.mode === 'quantity' ? 'unidade' : 'serviço');

    result.push({
      id: item.id,
      title,
      description: item.description.trim(),
      category: item.category,
      mode: item.mode,
      unitLabel,
      unitPrice: parsedPrice,
      defaultQty: 0,
      maxQty,
      includedInBase: false,
    });
  }

  return { ok: true, addons: result };
}

export function isProposalsAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+/g, '/').replace(/\/+$/, '');
  return /^\/propostas$/i.test(normalized);
}

export function parseProposalRoute(pathname: string): { matched: boolean; token?: string } {
  const normalized = pathname.replace(/\/+/g, '/').replace(/\/+$/, '');
  const match = normalized.match(/^\/proposta\/([A-Za-z0-9_-]+)$/i);
  if (!match) return { matched: false };
  return { matched: true, token: match[1] };
}

export function buildProposalShareUrl(origin: string, publicToken: string): string {
  return `${origin.replace(/\/+$/, '')}/proposta/${encodeURIComponent(publicToken)}`;
}

export function getProposalStatusLabel(status: ProposalStatus): string {
  switch (status) {
    case 'aceita':
      return 'Aceita pelo cliente';
    case 'visualizada':
      return 'Visualizada';
    default:
      return 'Aguardando resposta';
  }
}

export interface ComputedProposalLine {
  item: ProposalAddonItem;
  quantity: number;
  subtotal: number;
}

export interface ComputedProposalTotals {
  basePrice: number;
  addonsTotal: number;
  total: number;
  deposit40: number;
  balance60: number;
  selectedLines: ComputedProposalLine[];
}

export function buildInitialSelections(
  addons: ProposalAddonItem[],
  savedSelections?: ProposalSelectionEntry[]
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const item of addons) {
    if (item.includedInBase) continue;
    map[item.id] = item.mode === 'toggle'
      ? item.defaultQty > 0 ? 1 : 0
      : Math.max(0, Math.min(item.maxQty, item.defaultQty));
  }
  if (savedSelections) {
    for (const sel of savedSelections) {
      const item = addons.find((a) => a.id === sel.itemId && !a.includedInBase);
      if (!item) continue;
      map[item.id] = item.mode === 'toggle'
        ? sel.quantity > 0 ? 1 : 0
        : Math.max(0, Math.min(item.maxQty, Math.floor(sel.quantity)));
    }
  }
  return map;
}

export function calculateProposalTotals(
  proposal: Pick<MovingProposal, 'basePrice' | 'addons'>,
  selectionMap: Record<string, number>
): ComputedProposalTotals {
  const baseCents = Math.round(Math.max(0, proposal.basePrice) * 100);
  let addonsCents = 0;
  const selectedLines: ComputedProposalLine[] = [];

  for (const item of proposal.addons) {
    if (item.includedInBase) continue;
    const rawQty = selectionMap[item.id] ?? 0;
    const qty = item.mode === 'toggle'
      ? rawQty > 0 ? 1 : 0
      : Math.max(0, Math.min(item.maxQty, Math.floor(rawQty)));
    if (qty <= 0) continue;

    const unitCents = Math.round(Math.max(0, item.unitPrice) * 100);
    const lineCents = unitCents * qty;
    addonsCents += lineCents;
    selectedLines.push({
      item,
      quantity: qty,
      subtotal: lineCents / 100,
    });
  }

  const total = (baseCents + addonsCents) / 100;
  const split = computePaymentSplit(total);
  return {
    basePrice: baseCents / 100,
    addonsTotal: addonsCents / 100,
    total,
    deposit40: split.deposit40,
    balance60: split.balance60,
    selectedLines,
  };
}

export function selectionsMapToEntries(
  addons: ProposalAddonItem[],
  selectionMap: Record<string, number>
): ProposalSelectionEntry[] {
  const entries: ProposalSelectionEntry[] = [];
  for (const item of addons) {
    if (item.includedInBase) continue;
    const rawQty = selectionMap[item.id] ?? 0;
    const qty = item.mode === 'toggle'
      ? rawQty > 0 ? 1 : 0
      : Math.max(0, Math.min(item.maxQty, Math.floor(rawQty)));
    if (qty > 0) {
      entries.push({ itemId: item.id, quantity: qty });
    }
  }
  return entries;
}

export function buildProposalWhatsAppInviteUrl(
  proposal: Pick<MovingProposal, 'clientName' | 'clientWhatsapp' | 'originCity' | 'destinationCity' | 'code'>,
  proposalUrl: string
): string {
  const firstName = proposal.clientName.trim().split(/\s+/)[0] || 'Cliente';
  const message =
    `Olá, ${firstName}! Preparamos o seu orçamento personalizado e interativo da TNK Mudanças (${proposal.code}). 🚚\n\n` +
    `Trajeto: ${proposal.originCity} → ${proposal.destinationCity}\n\n` +
    `Neste link você confere o que já está incluso e pode escolher os serviços e materiais opcionais disponíveis para a sua mudança, vendo o total na hora:\n${proposalUrl}\n\n` +
    `Quando escolher o ideal, é só clicar em "Fechar Mudança no WhatsApp"!`;

  const digits = proposal.clientWhatsapp.replace(/\D/g, '');
  const phonePrefix =
    digits.length >= 10 ? (digits.startsWith('55') ? digits : `55${digits}`) : '';
  return phonePrefix
    ? `https://wa.me/${phonePrefix}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildProposalAcceptedWhatsAppUrl(
  proposal: Pick<MovingProposal, 'code' | 'clientName' | 'originCity' | 'destinationCity' | 'moveType' | 'estimatedDate' | 'estimatedDateTbd'>,
  totals: ComputedProposalTotals,
  clientNote = ''
): string {
  const dateText = proposal.estimatedDateTbd
    ? 'A combinar'
    : formatShortDatePtBr(proposal.estimatedDate);

  const lines: string[] = [
    `Olá, TNK! Quero fechar minha mudança com as opções que escolhi no orçamento interativo:`,
    ``,
    `Proposta: ${proposal.code}`,
    `Cliente: ${proposal.clientName}`,
    `Trajeto: ${proposal.originCity} → ${proposal.destinationCity}`,
    `Modalidade: ${getMoveTypeLabel(proposal.moveType)}`,
    `Data prevista: ${dateText}`,
    ``,
    `• Transporte base: ${formatCurrencyBrl(totals.basePrice)}`,
  ];

  if (totals.selectedLines.length > 0) {
    lines.push(``);
    lines.push(`Adicionais selecionados:`);
    for (const line of totals.selectedLines) {
      const qtyLabel = line.item.mode === 'quantity' ? ` (${line.quantity}x)` : '';
      lines.push(`✓ ${line.item.title}${qtyLabel}: ${formatCurrencyBrl(line.subtotal)}`);
    }
  } else {
    lines.push(`• Adicionais selecionados: Apenas transporte base`);
  }

  lines.push(``);
  lines.push(`TOTAL: ${formatCurrencyBrl(totals.total)}`);
  lines.push(`Condição: 40% sinal (${formatCurrencyBrl(totals.deposit40)}) + 60% antes da viagem (${formatCurrencyBrl(totals.balance60)})`);

  if (clientNote.trim()) {
    lines.push(``);
    lines.push(`Observação: ${clientNote.trim()}`);
  }

  lines.push(``);
  lines.push(`Pode me enviar o link para preencher os dados do contrato!`);

  return `https://wa.me/${TNK_WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildProposalSupportWhatsAppUrl(
  proposal: Pick<MovingProposal, 'code' | 'clientName' | 'originCity' | 'destinationCity'>
): string {
  const msg = `Olá, TNK! Estou analisando a proposta ${proposal.code} (${proposal.originCity} → ${proposal.destinationCity}) e fiquei com uma dúvida.`;
  return `https://wa.me/${TNK_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}

/**
 * Computes valid-until date string (dd/mm/yyyy) based on createdAt + validityDays.
 */
export function formatProposalValidUntil(createdAt: string, validityDays: number): string {
  const base = new Date(createdAt);
  if (Number.isNaN(base.getTime())) return `${validityDays} dias`;
  const expires = new Date(base.getTime() + Math.max(1, validityDays) * 86400000);
  const dd = String(expires.getDate()).padStart(2, '0');
  const mm = String(expires.getMonth() + 1).padStart(2, '0');
  const yyyy = expires.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Read-only showcase proposal shown exclusively on /proposta/exemplo so the
 * owner can test the interactive quote experience even without a PHP server.
 */
export function createExampleProposal(): MovingProposal {
  const now = new Date().toISOString();
  const addons = createDefaultProposalAddons().map((item) => {
    if (item.id === 'carregamento') return { ...item, defaultQty: 1 };
    return item;
  });
  return {
    id: 'EXAMPLE',
    code: 'EXEMPLO-2026',
    publicToken: 'exemplo',
    clientName: 'Carlos Eduardo Mendes',
    clientWhatsapp: '(38) 99999-0000',
    originCity: 'Montes Claros/MG',
    destinationCity: 'Belo Horizonte/MG',
    moveType: 'Exclusiva',
    estimatedDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
    estimatedDateTbd: false,
    validityDays: 7,
    basePrice: 3800,
    baseSummary: PROPOSAL_BASE_INCLUDED_DEFAULTS.join('\n'),
    notes: 'Proposta demonstrativa para visualizar como seu cliente escolhe os serviços e materiais opcionais antes de fechar pelo WhatsApp.',
    addons,
    status: 'enviada',
    createdAt: now,
    updatedAt: now,
  };
}
