import {
  ContractClauseSection,
  ContractIntake,
  ContractSignatureEvidence,
  SignableContractRecord,
} from '../types';
import { TNK_WHATSAPP_NUMBER } from './calculator';
import {
  computePaymentSplit,
  describePropertyAccess,
  formatAddressLine,
  formatCurrencyBrl,
  formatLongDatePtBr,
  getMoveTypeLabel,
  numberToPortugueseWordsBrl,
  TNK_COMPANY_INFO,
} from './contractIntake';

export type { ContractClauseSection };

export interface ContractSignRouteMatch {
  matched: boolean;
  token?: string;
}

/**
 * Matches /assinar/:token (trailing-slash and double-slash safe).
 * Supports /assinar/exemplo for read-only / in-memory demonstration.
 */
export function parseContractSignRoute(pathname: string): ContractSignRouteMatch {
  const normalized = pathname.replace(/\/+/g, '/').replace(/\/+$/, '');
  const match = normalized.match(/^\/assinar\/([A-Za-z0-9_-]+)$/i);
  if (!match) {
    return { matched: false };
  }
  return { matched: true, token: match[1] };
}

export function buildContractSignShareUrl(origin: string, publicToken: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/assinar/${encodeURIComponent(publicToken)}`;
}

export function formatVerificationCodeFromHash(hashHex: string): string {
  const clean = hashHex.replace(/[^a-fA-F0-9]/g, '').toUpperCase().slice(0, 12);
  if (clean.length < 12) return clean || 'TNK-PENDENTE';
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}`;
}

export function formatDateTimeBrasilia(isoString: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date) + ' (Brasília)';
  } catch {
    return date.toISOString();
  }
}

export function maskCpfDisplay(cpf: string): string {
  const d = cpf.replace(/\D/g, '');
  if (d.length !== 11) return cpf;
  return `${d.slice(0, 3)}.***.***-${d.slice(9, 11)}`;
}

export function buildContractSignWhatsAppInviteUrl(
  record: Pick<SignableContractRecord, 'contractNumber' | 'intake' | 'totalValue'>,
  signUrl: string
): string {
  const firstName = record.intake.clientName.trim().split(/\s+/)[0] || 'cliente';
  const totalLine =
    typeof record.totalValue === 'number' && record.totalValue > 0
      ? `\nValor total: ${formatCurrencyBrl(record.totalValue)}`
      : '';
  const message =
    `Olá, ${firstName}! Seu contrato da TNK Mudanças (Nº ${record.contractNumber}) está pronto para assinatura. 📄✍️` +
    totalLine +
    `\n\nVocê não precisa de certificado digital nem instalar aplicativo: basta abrir o link abaixo, ler as cláusulas e assinar com o dedo na tela do celular:\n${signUrl}\n\nQualquer dúvida, estamos à disposição!`;
  const digits = record.intake.clientWhatsapp.replace(/\D/g, '');
  const phonePrefix =
    digits.length >= 10 ? (digits.startsWith('55') ? digits : `55${digits}`) : '';
  return phonePrefix
    ? `https://wa.me/${phonePrefix}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildContractSignedWhatsAppUrl(
  record: Pick<SignableContractRecord, 'contractNumber' | 'intake' | 'totalValue'>,
  evidence: Pick<ContractSignatureEvidence, 'verificationCode' | 'signedAt'>
): string {
  const totalLine =
    typeof record.totalValue === 'number' && record.totalValue > 0
      ? `\nValor total: ${formatCurrencyBrl(record.totalValue)}`
      : '';
  const message =
    `Olá, TNK! Acabei de assinar eletronicamente o meu contrato pelo link. ✅\n\n` +
    `Contrato Nº: ${record.contractNumber}\n` +
    `Contratante: ${record.intake.clientName}` +
    totalLine +
    `\nData/hora: ${formatDateTimeBrasilia(evidence.signedAt)}\n` +
    `Código verificador: ${evidence.verificationCode}\n\n` +
    `Já posso confirmar o próximo passo para reserva da data!`;
  return `https://wa.me/${TNK_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/**
 * Single source of truth for the official 10-clause TNK moving contract.
 * Reused by both the client mobile reading view (/assinar/:token) and contractPdf.ts.
 */
export function buildContractClauseSections(
  intake: ContractIntake,
  totalValue: number | null
): ContractClauseSection[] {
  const deliveryDatePhrase = intake.deliveryDateTbd
    ? 'com data de entrega a combinar entre as partes'
    : `no dia ${formatLongDatePtBr(intake.deliveryDate)}`;

  const disasmText = intake.disassemblyItems.trim()
    ? intake.disassemblyItems.trim()
    : 'conforme relação expressa enviada e confirmada pela CONTRATADA.';

  const paymentParagraphs: string[] = [];
  if (typeof totalValue === 'number' && totalValue > 0) {
    const split = computePaymentSplit(totalValue);
    paymentParagraphs.push(
      `5.1. O valor total da prestação dos serviços será de ${formatCurrencyBrl(totalValue)} (${numberToPortugueseWordsBrl(totalValue)}), a ser pago da seguinte forma:`
    );
    paymentParagraphs.push(
      `5.1.1. A primeira parcela corresponderá a 40% (quarenta por cento) do valor total, equivalente a ${formatCurrencyBrl(split.deposit40)} (${numberToPortugueseWordsBrl(split.deposit40)}), a ser paga no ato da assinatura deste contrato, a título de sinal e reserva da data agendada.`
    );
    paymentParagraphs.push(
      `5.1.2. A segunda parcela corresponderá aos 60% (sessenta por cento) restantes, equivalente a ${formatCurrencyBrl(split.balance60)} (${numberToPortugueseWordsBrl(split.balance60)}), devendo ser integralmente quitada após a conclusão do carregamento do veículo na cidade de origem e, obrigatoriamente, antes do início da viagem.`
    );
  } else {
    paymentParagraphs.push(
      '5.1. O valor total da prestação dos serviços será de R$ ____________ (________________________), dividido em 40% (sinal) no ato da assinatura deste contrato e 60% após a conclusão do carregamento na origem e antes do início da viagem.'
    );
  }

  paymentParagraphs.push(
    `5.1.3. Dados para pagamento:\nChave PIX CNPJ: ${TNK_COMPANY_INFO.pixKey}\nFavorecido: ${TNK_COMPANY_INFO.pixHolder}\n${TNK_COMPANY_INFO.pixBank}`,
    '5.2. A assinatura deste contrato não garante, por si só, a reserva definitiva da data agendada. A reserva da data somente será considerada efetivada após a confirmação do pagamento da primeira parcela (sinal), conforme previsto na cláusula 5.1.1.',
    '5.2.1. Após o envio do contrato a CONTRATANTE deverá realizar o pagamento do sinal em até 02 horas. Enquanto o pagamento não for identificado, a data permanecerá sujeita à disponibilidade da CONTRATADA. Caso o pagamento do sinal não seja realizado no prazo previsto, a CONTRATADA poderá liberar o atendimento de outros clientes, sem necessidade de novo aviso, comunicação ou autorização da CONTRATANTE.',
    '5.2.2. A CONTRATANTE declara estar ciente de que a reserva de uma data impede a CONTRATADA de disponibilizar aquele período para outros clientes. Por esse motivo, o pagamento do sinal é indispensável para confirmar e garantir a realização do serviço na data contratada.',
    '5.2.3. O não pagamento da segunda parcela na forma e prazo previstos neste contrato acarretará a suspensão imediata do início da viagem e da continuidade da prestação dos serviços até a efetiva regularização do débito pela CONTRATANTE, sem que tal suspensão configure inadimplemento contratual por parte da CONTRATADA.',
    'Além da multa moratória de 5% (cinco por cento) sobre o valor em aberto, incidirá cobrança de custo operacional de espera no importe de R$ 180,00 (cento e oitenta reais) por hora de atraso, contada a partir do horário previamente agendado para saída do veículo, considerando-se qualquer fração como hora integral.',
    'Ultrapassado o período de 08 (oito) horas de atraso, será automaticamente acrescida diária operacional no valor de R$ 1.200,00 (mil e duzentos reais) por dia de retenção logística do caminhão, equipe e agenda operacional, sem prejuízo da cobrança das horas excedentes já acumuladas.',
    'A CONTRATANTE declara ciência de que a retenção do veículo, paralisação da equipe, bloqueio da agenda de transporte e indisponibilidade comercial do frete geram prejuízos operacionais imediatos à CONTRATADA, motivo pelo qual os valores ora estipulados possuem natureza indenizatória e compensatória, nos termos dos artigos 389, 395, 402 e 408 do Código Civil.',
    'Permanecendo o inadimplemento por período superior a 24 (vinte e quatro) horas, poderá a CONTRATADA rescindir o presente contrato por culpa exclusiva da CONTRATANTE, ficando autorizada a retenção dos valores já pagos para compensação parcial das despesas administrativas, operacionais e logísticas suportadas, sem prejuízo de eventual cobrança complementar, observados os princípios da razoabilidade, proporcionalidade e boa-fé objetiva previstos no Código Civil e no Código de Defesa do Consumidor.',
    '5.3. O pagamento poderá ser parcelado em cartão de crédito em até 12 vezes, mediante incidência das taxas aplicáveis conforme a Lei Federal nº 13.455/2017.'
  );

  return [
    {
      heading: 'CLÁUSULA PRIMEIRA – DO OBJETO',
      paragraphs: [
        `1.1. Os bens objeto do transporte consistem em móveis, eletrodomésticos, utensílios e demais itens pertencentes à residência da CONTRATANTE, conforme informações fornecidas e vistoria realizada ou disponibilizada à CONTRATADA por vídeo ou lista antecipada, que servirão de referência para a execução dos serviços contratados. ${intake.itemsList.trim()}`.trim(),
        'A inclusão de bens não relacionados ou não identificados previamente deverá ser comunicada à CONTRATADA e estará sujeita à sua aprovação.',
      ],
    },
    {
      heading: 'CLÁUSULA SEGUNDA – DA PRESTAÇÃO DOS SERVIÇOS',
      paragraphs: [
        `2.1. A CONTRATADA realizará a retirada dos bens no endereço situado à ${formatAddressLine(intake.collection)}, ${describePropertyAccess(intake.collection)}, com data prevista para o dia ${formatLongDatePtBr(intake.collectionDate)} e efetuará a entrega no endereço situado à ${formatAddressLine(intake.delivery)}, ${describePropertyAccess(intake.delivery)}, ${deliveryDatePhrase}.`,
        '2.2. A CONTRATANTE declara estar ciente e de acordo que os serviços de retirada e entrega serão realizados conforme as condições de acesso previamente informadas e acordadas entre as partes, incluindo a utilização de escadas, elevadores, rampas ou quaisquer outros meios de acesso necessários, de acordo com as características de cada imóvel. Qualquer alteração ou divergência em relação às condições previamente combinadas deverá ser comunicada à CONTRATADA antes da execução dos serviços, podendo implicar na revisão dos valores e das condições contratadas.',
      ],
    },
    {
      heading: 'CLÁUSULA TERCEIRA – DAS RESPONSABILIDADES',
      paragraphs: [
        `3.1. Os serviços de desmontagem e montagem de móveis serão realizados exclusivamente nos itens expressamente relacionados e acordados entre as partes, durante a vistoria ou por fotos ou lista: ${disasmText}`,
        '3.1.1. Qualquer móvel ou item que não esteja relacionado na lista enviada não estará incluído nos serviços de desmontagem e montagem, salvo mediante autorização prévia da CONTRATADA e eventual ajuste de valores.',
        '3.2. A CONTRATADA não realizará instalações ou desinstalações hidráulicas e elétricas, tais como chuveiros, aparelhos de ar-condicionado, roteadores, torneiras, filtros, purificadores e equipamentos similares.',
        '3.3. A CONTRATADA não se responsabiliza por danos em fundos, forros ou estruturas de guarda-roupas e demais móveis cuja fixação seja realizada por pregos, cola branca, cola de contato ou outros métodos que apresentem risco de avaria durante a desmontagem ou montagem.',
        '3.4. A CONTRATADA não será responsável por danos decorrentes de fragilidade ou inadequação estrutural de paredes, forros e superfícies, incluindo gesso, drywall, reboco frágil, excesso de massa corrida ou condições semelhantes, especialmente durante a fixação ou retirada de cortinas, armários suspensos, suportes de TV, nichos, painéis e objetos similares.',
        '3.5. A CONTRATADA não será responsável por danos ou avarias em objetos embalados exclusivamente pela CONTRATANTE, especialmente aqueles cuja proteção ou acondicionamento sejam inadequados para o transporte, ressalvadas as responsabilidades legais da CONTRATADA.',
        '3.6. A CONTRATANTE declara estar ciente de que móveis planejados, colados, embutidos ou fixados permanentemente podem apresentar riscos de avarias durante os procedimentos de desmontagem, transporte e remontagem, em razão de suas características construtivas, sistemas de fixação, desgaste ou condições anteriores. A CONTRATADA deverá executar os serviços com os cuidados técnicos necessários, não respondendo por danos decorrentes de vícios preexistentes ou características construtivas que não possam ser identificadas previamente.',
      ],
    },
    {
      heading: 'CLÁUSULA QUARTA – DO PRAZO',
      paragraphs: [
        '4.1. Os prazos e horários previstos para a realização dos serviços de carga, transporte e descarga poderão sofrer alterações em razão de condições climáticas desfavoráveis, trânsito intenso, interdições ou más condições das vias, distância percorrida, acidentes, falhas mecânicas, problemas de saúde envolvendo integrantes da equipe, atrasos em serviços anteriores, dificuldades de acesso aos imóveis ou quaisquer outras circunstâncias imprevisíveis ou alheias à vontade da CONTRATADA. Nessas situações, a CONTRATADA deverá comunicar a CONTRATANTE tão logo tenha conhecimento do ocorrido, não sendo considerada responsável pelos atrasos decorrentes de tais circunstâncias.',
      ],
    },
    {
      heading: 'CLÁUSULA QUINTA – DO VALOR E DA FORMA DE PAGAMENTO',
      paragraphs: paymentParagraphs,
    },
    {
      heading: 'CLÁUSULA SEXTA – DA MODALIDADE DE FRETAMENTO',
      paragraphs: [
        `6.1. A modalidade de frete contratada é o ${getMoveTypeLabel(intake.moveType).toLowerCase()}.`,
      ],
    },
    {
      heading: 'CLÁUSULA SÉTIMA – DA RESCISÃO OU ALTERAÇÃO DAS DATAS',
      paragraphs: [
        '7.1. Em caso de cancelamento pela CONTRATANTE antes do início da prestação do serviço, será devolvido o valor pago, descontando-se multa compensatória equivalente a 10% do valor total do contrato.',
        '7.2. Caso o serviço já tenha sido iniciado, a multa será calculada proporcionalmente aos serviços executados e à quilometragem percorrida.',
        '7.3. A CONTRATADA poderá rescindir o contrato por motivo de força maior, incluindo interdição de rodovias, problemas de saúde da equipe, acidentes ou eventos imprevisíveis.',
        '7.4. Caso a CONTRATANTE necessite alterar a data do transporte, deverá comunicar a CONTRATADA com antecedência mínima de 48 horas, ficando a remarcação sujeita à disponibilidade de agenda.',
      ],
    },
    {
      heading: 'CLÁUSULA OITAVA – DOS TERMOS GERAIS',
      paragraphs: [
        '8.1. Não haverá vínculo trabalhista entre as partes, inexistindo qualquer relação de subordinação.',
        '8.2. A eventual tolerância de uma parte em relação ao descumprimento de cláusulas contratuais não implicará renúncia de direitos.',
        '8.3. A CONTRATADA compromete-se a prestar os serviços observando as normas de trânsito e segurança aplicáveis.',
        '8.4. As partes declaram ter lido, compreendido e aceitado integralmente os termos deste contrato.',
        `8.5. Fica eleito o foro da Comarca de ${TNK_COMPANY_INFO.forumCity} para dirimir quaisquer controvérsias oriundas deste contrato, com renúncia expressa a qualquer outro, por mais privilegiado que seja.`,
      ],
    },
    {
      heading: 'CLÁUSULA NONA – DA VISTORIA E CONFERÊNCIA',
      paragraphs: [
        '9.1. A CONTRATANTE deverá realizar a conferência dos bens no ato da entrega, comunicando imediatamente qualquer divergência ou avaria identificada.',
        '9.2. A ausência de ressalvas no momento da entrega presumirá a aceitação integral dos serviços prestados.',
      ],
    },
    {
      heading: 'CLÁUSULA DÉCIMA – DO ACESSO AOS IMÓVEIS',
      paragraphs: [
        'Caso o endereço de coleta ou de entrega esteja localizado em condomínio, conjunto habitacional, loteamento fechado ou qualquer outro local em que o caminhão da CONTRATADA não possa acessar diretamente a entrada do bloco, residência ou unidade em razão de restrições de circulação, distância excessiva entre o ponto de estacionamento permitido e o imóvel, limitações estruturais, normas do condomínio ou qualquer outro impedimento, e seja necessário realizar o transporte manual dos bens por percurso superior ao normalmente praticado, utilizar equipamentos adicionais ou disponibilizar maior quantidade de mão de obra, a CONTRATADA poderá revisar o valor contratado para recomposição dos custos operacionais.',
        'A eventual cobrança complementar será previamente informada à CONTRATANTE, que deverá concordar expressamente antes da execução do serviço adicional. As partes negociarão o valor correspondente antes do prosseguimento das atividades.',
      ],
    },
  ];
}

/**
 * Resolves the effective contract clauses: uses per-contract overrides when valid,
 * otherwise falls back to the standard 10-clause TNK template.
 */
export function resolveContractClauses(
  intake: ContractIntake,
  totalValue: number | null,
  customClauses?: ContractClauseSection[] | null
): ContractClauseSection[] {
  if (Array.isArray(customClauses) && customClauses.length > 0) {
    const cleaned = customClauses
      .map((c) => ({
        heading: typeof c?.heading === 'string' ? c.heading.trim() : '',
        paragraphs: Array.isArray(c?.paragraphs)
          ? c.paragraphs.map((p) => String(p ?? '').trim()).filter(Boolean)
          : [],
      }))
      .filter((c) => c.heading.length > 0 || c.paragraphs.length > 0);
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  return buildContractClauseSections(intake, totalValue);
}

/**
 * Converts clause paragraphs to a single textarea string separated by blank lines,
 * preserving single line breaks inside paragraphs (such as PIX payment details).
 */
export function paragraphsToEditableText(paragraphs: string[]): string {
  return paragraphs.map((p) => p.trim()).filter(Boolean).join('\n\n');
}

/**
 * Parses textarea text back into paragraphs separated by one or more blank lines.
 */
export function editableTextToParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
}

/**
 * Generates a SHA-256 hex digest in the browser (used exclusively for /assinar/exemplo demo mode;
 * real contracts are ALWAYS hashed and sealed server-side in contract_sign.php).
 */
export async function computeDemoContractHash(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Simple fallback if SubtleCrypto is unavailable in non-secure demo context
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${part(h1)}${part(h2)}${part(h1 ^ h2)}${part(h1 + h2)}`.repeat(2).slice(0, 64);
}

/**
 * Strictly fictional example contract for previewing /assinar/exemplo without PHP.
 */
export function createExampleSignableContract(): SignableContractRecord {
  const now = '2026-12-30T15:00:00.000Z';
  const intake: ContractIntake = {
    id: 'DEMO-INT-001',
    protocol: 'FECHA-2026-0042',
    contractNumber: '00422026',
    status: 'contrato_gerado',
    clientName: 'Carlos Eduardo Mendes',
    clientCpf: '529.982.247-25',
    clientWhatsapp: '(38) 99999-0000',
    clientEmail: 'carlos.exemplo@email.com',
    witnessName: 'Rafael Souza Oliveira',
    witnessCpf: '111.444.777-35',
    sameAddressAsCollection: true,
    residentialAddress: '',
    collection: {
      zip: '39400-000',
      street: 'Rua Exemplo de Coleta',
      number: '120',
      complement: 'Apto 302',
      neighborhood: 'Centro',
      cityState: 'Montes Claros/MG',
      propertyType: 'Apartamento',
      hasElevator: true,
      stairsFloors: 0,
      hasAccessRestriction: false,
      accessRestrictionNote: '',
    },
    collectionDate: '2027-01-18',
    delivery: {
      zip: '30140-000',
      street: 'Avenida Demonstração',
      number: '850',
      complement: 'Casa',
      neighborhood: 'Savassi',
      cityState: 'Belo Horizonte/MG',
      propertyType: 'Casa',
      hasElevator: false,
      stairsFloors: 0,
      hasAccessRestriction: false,
      accessRestrictionNote: '',
    },
    deliveryDate: '2027-01-19',
    deliveryDateTbd: false,
    moveType: 'Exclusiva',
    itemsList:
      'Sofá 3 lugares, geladeira duplex, fogão 4 bocas, mesa de jantar com 6 cadeiras, cama box casal, 2 guarda-roupas e aproximadamente 25 caixas.',
    disassemblyItems: '2 guarda-roupas e 1 cama box casal.',
    agreedTotalValue: 4800,
    paymentMethod: 'pix_40_60',
    generalNotes: 'Contrato de demonstração com dados fictícios para visualização da assinatura eletrônica.',
    lgpdAccepted: true,
    linkedInventoryId: null,
    createdAt: now,
    updatedAt: now,
  };

  return {
    id: 'SIGN-DEMO-0042',
    intakeId: intake.id,
    protocol: intake.protocol,
    contractNumber: '00422026',
    totalValue: 4800,
    publicToken: 'exemplo',
    status: 'aguardando_assinatura',
    intake,
    evidence: null,
    createdAt: now,
    updatedAt: now,
  };
}
