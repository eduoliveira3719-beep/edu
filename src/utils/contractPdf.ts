import { jsPDF } from 'jspdf';
import { ContractIntake } from '../types';
import {
  computePaymentSplit,
  describePropertyAccess,
  formatAddressLine,
  formatCurrencyBrl,
  formatLongDatePtBr,
  getMoveTypeLabel,
  numberToPortugueseWordsBrl,
  suggestContractNumber,
  TNK_COMPANY_INFO,
} from './contractIntake';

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
  overrides?: { contractNumber?: string; totalValue?: number | null }
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoData = await loadLogoDataUrl();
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

  // Cláusula 1
  addHeading('CLÁUSULA PRIMEIRA – DO OBJETO');
  addParagraph(
    `1.1. Os bens objeto do transporte consistem em móveis, eletrodomésticos, utensílios e demais itens pertencentes à residência da CONTRATANTE, conforme informações fornecidas e vistoria realizada ou disponibilizada à CONTRATADA por vídeo ou lista antecipada, que servirão de referência para a execução dos serviços contratados. ${intake.itemsList.trim()}`
  );
  addParagraph(
    'A inclusão de bens não relacionados ou não identificados previamente deverá ser comunicada à CONTRATADA e estará sujeita à sua aprovação.'
  );

  // Cláusula 2
  addHeading('CLÁUSULA SEGUNDA – DA PRESTAÇÃO DOS SERVIÇOS');
  const deliveryDatePhrase = intake.deliveryDateTbd
    ? 'com data de entrega a combinar entre as partes'
    : `no dia ${formatLongDatePtBr(intake.deliveryDate)}`;
  addParagraph(
    `2.1. A CONTRATADA realizará a retirada dos bens no endereço situado à ${formatAddressLine(intake.collection)}, ${describePropertyAccess(intake.collection)}, com data prevista para o dia ${formatLongDatePtBr(intake.collectionDate)} e efetuará a entrega no endereço situado à ${formatAddressLine(intake.delivery)}, ${describePropertyAccess(intake.delivery)}, ${deliveryDatePhrase}.`
  );
  addParagraph(
    '2.2. A CONTRATANTE declara estar ciente e de acordo que os serviços de retirada e entrega serão realizados conforme as condições de acesso previamente informadas e acordadas entre as partes, incluindo a utilização de escadas, elevadores, rampas ou quaisquer outros meios de acesso necessários, de acordo com as características de cada imóvel. Qualquer alteração ou divergência em relação às condições previamente combinadas deverá ser comunicada à CONTRATADA antes da execução dos serviços, podendo implicar na revisão dos valores e das condições contratadas.'
  );

  // Cláusula 3
  addHeading('CLÁUSULA TERCEIRA – DAS RESPONSABILIDADES');
  const disasmText = intake.disassemblyItems.trim()
    ? intake.disassemblyItems.trim()
    : 'conforme relação expressa enviada e confirmada pela CONTRATADA.';
  addParagraph(
    `3.1. Os serviços de desmontagem e montagem de móveis serão realizados exclusivamente nos itens expressamente relacionados e acordados entre as partes, durante a vistoria ou por fotos ou lista: ${disasmText}`
  );
  addParagraph(
    '3.1.1. Qualquer móvel ou item que não esteja relacionado na lista enviada não estará incluído nos serviços de desmontagem e montagem, salvo mediante autorização prévia da CONTRATADA e eventual ajuste de valores.'
  );
  addParagraph(
    '3.2. A CONTRATADA não realizará instalações ou desinstalações hidráulicas e elétricas, tais como chuveiros, aparelhos de ar-condicionado, roteadores, torneiras, filtros, purificadores e equipamentos similares.'
  );
  addParagraph(
    '3.3. A CONTRATADA não se responsabiliza por danos em fundos, forros ou estruturas de guarda-roupas e demais móveis cuja fixação seja realizada por pregos, cola branca, cola de contato ou outros métodos que apresentem risco de avaria durante a desmontagem ou montagem.'
  );
  addParagraph(
    '3.4. A CONTRATADA não será responsável por danos decorrentes de fragilidade ou inadequação estrutural de paredes, forros e superfícies, incluindo gesso, drywall, reboco frágil, excesso de massa corrida ou condições semelhantes, especialmente durante a fixação ou retirada de cortinas, armários suspensos, suportes de TV, nichos, painéis e objetos similares.'
  );
  addParagraph(
    '3.5. A CONTRATADA não será responsável por danos ou avarias em objetos embalados exclusivamente pela CONTRATANTE, especialmente aqueles cuja proteção ou acondicionamento sejam inadequados para o transporte, ressalvadas as responsabilidades legais da CONTRATADA.'
  );
  addParagraph(
    '3.6. A CONTRATANTE declara estar ciente de que móveis planejados, colados, embutidos ou fixados permanentemente podem apresentar riscos de avarias durante os procedimentos de desmontagem, transporte e remontagem, em razão de suas características construtivas, sistemas de fixação, desgaste ou condições anteriores. A CONTRATADA deverá executar os serviços com os cuidados técnicos necessários, não respondendo por danos decorrentes de vícios preexistentes ou características construtivas que não possam ser identificadas previamente.'
  );

  // Cláusula 4
  addHeading('CLÁUSULA QUARTA – DO PRAZO');
  addParagraph(
    '4.1. Os prazos e horários previstos para a realização dos serviços de carga, transporte e descarga poderão sofrer alterações em razão de condições climáticas desfavoráveis, trânsito intenso, interdições ou más condições das vias, distância percorrida, acidentes, falhas mecânicas, problemas de saúde envolvendo integrantes da equipe, atrasos em serviços anteriores, dificuldades de acesso aos imóveis ou quaisquer outras circunstâncias imprevisíveis ou alheias à vontade da CONTRATADA. Nessas situações, a CONTRATADA deverá comunicar a CONTRATANTE tão logo tenha conhecimento do ocorrido, não sendo considerada responsável pelos atrasos decorrentes de tais circunstâncias.'
  );

  // Cláusula 5
  addHeading('CLÁUSULA QUINTA – DO VALOR E DA FORMA DE PAGAMENTO');
  if (typeof totalValue === 'number' && totalValue > 0) {
    const split = computePaymentSplit(totalValue);
    addParagraph(
      `5.1. O valor total da prestação dos serviços será de ${formatCurrencyBrl(totalValue)} (${numberToPortugueseWordsBrl(totalValue)}), a ser pago da seguinte forma:`
    );
    addParagraph(
      `5.1.1. A primeira parcela corresponderá a 40% (quarenta por cento) do valor total, equivalente a ${formatCurrencyBrl(split.deposit40)} (${numberToPortugueseWordsBrl(split.deposit40)}), a ser paga no ato da assinatura deste contrato, a título de sinal e reserva da data agendada.`
    );
    addParagraph(
      `5.1.2. A segunda parcela corresponderá aos 60% (sessenta por cento) restantes, equivalente a ${formatCurrencyBrl(split.balance60)} (${numberToPortugueseWordsBrl(split.balance60)}), devendo ser integralmente quitada após a conclusão do carregamento do veículo na cidade de origem e, obrigatoriamente, antes do início da viagem.`
    );
  } else {
    addParagraph(
      '5.1. O valor total da prestação dos serviços será de R$ ____________ (________________________), dividido em 40% (sinal) no ato da assinatura deste contrato e 60% após a conclusão do carregamento na origem e antes do início da viagem.'
    );
  }
  addParagraph(
    `5.1.3. Dados para pagamento:\nChave PIX CNPJ: ${TNK_COMPANY_INFO.pixKey}\nFavorecido: ${TNK_COMPANY_INFO.pixHolder}\n${TNK_COMPANY_INFO.pixBank}`
  );
  addParagraph(
    '5.2. A assinatura deste contrato não garante, por si só, a reserva definitiva da data agendada. A reserva da data somente será considerada efetivada após a confirmação do pagamento da primeira parcela (sinal), conforme previsto na cláusula 5.1.1.'
  );
  addParagraph(
    '5.2.1. Após o envio do contrato a CONTRATANTE deverá realizar o pagamento do sinal em até 02 horas. Enquanto o pagamento não for identificado, a data permanecerá sujeita à disponibilidade da CONTRATADA. Caso o pagamento do sinal não seja realizado no prazo previsto, a CONTRATADA poderá liberar o atendimento de outros clientes, sem necessidade de novo aviso, comunicação ou autorização da CONTRATANTE.'
  );
  addParagraph(
    '5.2.2. A CONTRATANTE declara estar ciente de que a reserva de uma data impede a CONTRATADA de disponibilizar aquele período para outros clientes. Por esse motivo, o pagamento do sinal é indispensável para confirmar e garantir a realização do serviço na data contratada.'
  );
  addParagraph(
    '5.2.3. O não pagamento da segunda parcela na forma e prazo previstos neste contrato acarretará a suspensão imediata do início da viagem e da continuidade da prestação dos serviços até a efetiva regularização do débito pela CONTRATANTE, sem que tal suspensão configure inadimplemento contratual por parte da CONTRATADA.'
  );
  addParagraph(
    'Além da multa moratória de 5% (cinco por cento) sobre o valor em aberto, incidirá cobrança de custo operacional de espera no importe de R$ 180,00 (cento e oitenta reais) por hora de atraso, contada a partir do horário previamente agendado para saída do veículo, considerando-se qualquer fração como hora integral.'
  );
  addParagraph(
    'Ultrapassado o período de 08 (oito) horas de atraso, será automaticamente acrescida diária operacional no valor de R$ 1.200,00 (mil e duzentos reais) por dia de retenção logística do caminhão, equipe e agenda operacional, sem prejuízo da cobrança das horas excedentes já acumuladas.'
  );
  addParagraph(
    'A CONTRATANTE declara ciência de que a retenção do veículo, paralisação da equipe, bloqueio da agenda de transporte e indisponibilidade comercial do frete geram prejuízos operacionais imediatos à CONTRATADA, motivo pelo qual os valores ora estipulados possuem natureza indenizatória e compensatória, nos termos dos artigos 389, 395, 402 e 408 do Código Civil.'
  );
  addParagraph(
    'Permanecendo o inadimplemento por período superior a 24 (vinte e quatro) horas, poderá a CONTRATADA rescindir o presente contrato por culpa exclusiva da CONTRATANTE, ficando autorizada a retenção dos valores já pagos para compensação parcial das despesas administrativas, operacionais e logísticas suportadas, sem prejuízo de eventual cobrança complementar, observados os princípios da razoabilidade, proporcionalidade e boa-fé objetiva previstos no Código Civil e no Código de Defesa do Consumidor.'
  );
  addParagraph(
    '5.3. O pagamento poderá ser parcelado em cartão de crédito em até 12 vezes, mediante incidência das taxas aplicáveis conforme a Lei Federal nº 13.455/2017.'
  );

  // Cláusula 6
  addHeading('CLÁUSULA SEXTA – DA MODALIDADE DE FRETAMENTO');
  addParagraph(`6.1. A modalidade de frete contratada é o ${getMoveTypeLabel(intake.moveType).toLowerCase()}.`);

  // Cláusula 7
  addHeading('CLÁUSULA SÉTIMA – DA RESCISÃO OU ALTERAÇÃO DAS DATAS');
  addParagraph(
    '7.1. Em caso de cancelamento pela CONTRATANTE antes do início da prestação do serviço, será devolvido o valor pago, descontando-se multa compensatória equivalente a 10% do valor total do contrato.'
  );
  addParagraph(
    '7.2. Caso o serviço já tenha sido iniciado, a multa será calculada proporcionalmente aos serviços executados e à quilometragem percorrida.'
  );
  addParagraph(
    '7.3. A CONTRATADA poderá rescindir o contrato por motivo de força maior, incluindo interdição de rodovias, problemas de saúde da equipe, acidentes ou eventos imprevisíveis.'
  );
  addParagraph(
    '7.4. Caso a CONTRATANTE necessite alterar a data do transporte, deverá comunicar a CONTRATADA com antecedência mínima de 48 horas, ficando a remarcação sujeita à disponibilidade de agenda.'
  );

  // Cláusula 8
  addHeading('CLÁUSULA OITAVA – DOS TERMOS GERAIS');
  addParagraph('8.1. Não haverá vínculo trabalhista entre as partes, inexistindo qualquer relação de subordinação.');
  addParagraph('8.2. A eventual tolerância de uma parte em relação ao descumprimento de cláusulas contratuais não implicará renúncia de direitos.');
  addParagraph('8.3. A CONTRATADA compromete-se a prestar os serviços observando as normas de trânsito e segurança aplicáveis.');
  addParagraph('8.4. As partes declaram ter lido, compreendido e aceitado integralmente os termos deste contrato.');
  addParagraph(
    `8.5. Fica eleito o foro da Comarca de ${TNK_COMPANY_INFO.forumCity} para dirimir quaisquer controvérsias oriundas deste contrato, com renúncia expressa a qualquer outro, por mais privilegiado que seja.`
  );

  // Cláusula 9
  addHeading('CLÁUSULA NONA – DA VISTORIA E CONFERÊNCIA');
  addParagraph(
    '9.1. A CONTRATANTE deverá realizar a conferência dos bens no ato da entrega, comunicando imediatamente qualquer divergência ou avaria identificada.'
  );
  addParagraph(
    '9.2. A ausência de ressalvas no momento da entrega presumirá a aceitação integral dos serviços prestados.'
  );

  // Cláusula 10
  addHeading('CLÁUSULA DÉCIMA – DO ACESSO AOS IMÓVEIS');
  addParagraph(
    'Caso o endereço de coleta ou de entrega esteja localizado em condomínio, conjunto habitacional, loteamento fechado ou qualquer outro local em que o caminhão da CONTRATADA não possa acessar diretamente a entrada do bloco, residência ou unidade em razão de restrições de circulação, distância excessiva entre o ponto de estacionamento permitido e o imóvel, limitações estruturais, normas do condomínio ou qualquer outro impedimento, e seja necessário realizar o transporte manual dos bens por percurso superior ao normalmente praticado, utilizar equipamentos adicionais ou disponibilizar maior quantidade de mão de obra, a CONTRATADA poderá revisar o valor contratado para recomposição dos custos operacionais.'
  );
  addParagraph(
    'A eventual cobrança complementar será previamente informada à CONTRATANTE, que deverá concordar expressamente antes da execução do serviço adicional. As partes negociarão o valor correspondente antes do prosseguimento das atividades.',
    7
  );

  if (intake.generalNotes.trim()) {
    addParagraph(`OBSERVAÇÕES ADICIONAIS: ${intake.generalNotes.trim()}`, 6, 10);
  }

  // Closing & signature blocks
  ensureSpace(95);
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
  y += 18;

  doc.line(centerX - 48, y, centerX + 48, y);
  y += 5;
  doc.text(intake.clientName, centerX, y, { align: 'center' });
  y += 4.5;
  doc.text(`CPF: ${intake.clientCpf}`, centerX, y, { align: 'center' });
  y += 18;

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

  doc.save(`TNK-Contrato-${contractNumber.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`);
}
