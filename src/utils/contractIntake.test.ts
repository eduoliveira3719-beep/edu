import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClosingSubmittedWhatsAppUrl,
  buildClosingWhatsAppInviteUrl,
  buildContractClosingUrl,
  buildContractDraftText,
  computePaymentSplit,
  formatCep,
  formatCpf,
  formatLongDatePtBr,
  formatPhoneBr,
  isContractClosingPath,
  isValidCpf,
  numberToPortugueseWordsBrl,
  parseBrlAmount,
} from './contractIntake';
import { ContractIntake } from '../types';

test('isContractClosingPath matches /fechar, /fechamento, and /contrato safely', () => {
  assert.equal(isContractClosingPath('/fechar'), true);
  assert.equal(isContractClosingPath('/fechar/'), true);
  assert.equal(isContractClosingPath('//fechamento//'), true);
  assert.equal(isContractClosingPath('/CONTRATO'), true);
  assert.equal(isContractClosingPath('/inventario'), false);
  assert.equal(isContractClosingPath('/'), false);
});

test('URL builders avoid double slashes and encode WhatsApp messages', () => {
  assert.equal(buildContractClosingUrl('https://tnktransporteselogistica.com.br/'), 'https://tnktransporteselogistica.com.br/fechar');
  const invite = buildClosingWhatsAppInviteUrl('(38) 99999-1234', 'https://tnktransporteselogistica.com.br/fechar');
  assert.ok(invite.startsWith('https://wa.me/5538999991234?text='));
  assert.ok(decodeURIComponent(invite).includes('/fechar'));
});

test('CPF formatting and mod-11 validation work accurately', () => {
  assert.equal(formatCpf('52998224725'), '529.982.247-25');
  assert.equal(isValidCpf('529.982.247-25'), true);
  assert.equal(isValidCpf('529.982.247-24'), false);
  assert.equal(isValidCpf('111.111.111-11'), false);
  assert.equal(isValidCpf('12345'), false);
});

test('Phone, CEP, and BRL parsing/formatting helpers handle Brazilian input', () => {
  assert.equal(formatPhoneBr('38999692413'), '(38) 99969-2413');
  assert.equal(formatCep('39400001'), '39400-001');
  assert.equal(parseBrlAmount('R$ 6.400,00'), 6400);
  assert.equal(parseBrlAmount('4500,50'), 4500.5);
  assert.equal(parseBrlAmount(''), null);
});

test('computePaymentSplit and numberToPortugueseWordsBrl match contract wording', () => {
  const split = computePaymentSplit(6400);
  assert.equal(split.deposit40, 2560);
  assert.equal(split.balance60, 3840);
  assert.equal(numberToPortugueseWordsBrl(6400), 'seis mil e quatrocentos reais');
  assert.equal(numberToPortugueseWordsBrl(2560), 'dois mil quinhentos e sessenta reais');
  assert.equal(numberToPortugueseWordsBrl(3840), 'três mil oitocentos e quarenta reais');
  assert.equal(numberToPortugueseWordsBrl(1), 'um real');
  assert.equal(numberToPortugueseWordsBrl(100.5), 'cem reais e cinquenta centavos');
});

test('formatLongDatePtBr and buildContractDraftText produce complete clause summary', () => {
  assert.equal(formatLongDatePtBr('2026-12-04'), '04 de dezembro de 2026');

  const sample: ContractIntake = {
    id: 'INT-1',
    protocol: 'FECHA-2026-0001',
    status: 'pendente',
    clientName: 'Marcos Pereira Teste',
    clientCpf: '529.982.247-25',
    clientWhatsapp: '(38) 99999-1234',
    clientEmail: 'marcos@example.com',
    witnessName: 'Ana Teste',
    witnessCpf: '',
    sameAddressAsCollection: true,
    residentialAddress: '',
    collection: {
      zip: '39400-001',
      street: 'Rua das Flores',
      number: '100',
      complement: 'Apto 202',
      neighborhood: 'Centro',
      cityState: 'Montes Claros - MG',
      propertyType: 'Apartamento',
      hasElevator: false,
      stairsFloors: 2,
      hasAccessRestriction: false,
      accessRestrictionNote: '',
    },
    collectionDate: '2026-12-04',
    delivery: {
      zip: '36010-000',
      street: 'Av. Central',
      number: '500',
      complement: '',
      neighborhood: 'Centro',
      cityState: 'Juiz de Fora - MG',
      propertyType: 'Apartamento',
      hasElevator: true,
      stairsFloors: 0,
      hasAccessRestriction: false,
      accessRestrictionNote: '',
    },
    deliveryDate: '2026-12-07',
    deliveryDateTbd: false,
    moveType: 'Exclusiva',
    itemsList: '01 sofá, 01 geladeira, 01 cama casal, caixas diversas',
    disassemblyItems: '01 guarda-roupas',
    agreedTotalValue: 6400,
    paymentMethod: 'pix_40_60',
    generalNotes: 'Portaria funciona até 18h.',
    lgpdAccepted: true,
    createdAt: '2026-12-27T12:00:00Z',
    updatedAt: '2026-12-27T12:00:00Z',
  };

  const draft = buildContractDraftText(sample, '00012026');
  assert.ok(draft.includes('CONTRATO Nº 00012026'));
  assert.ok(draft.includes('Marcos Pereira Teste'));
  assert.ok(draft.includes('27.227.770/0001-28'));
  assert.ok(draft.includes('seis mil e quatrocentos reais'));
  assert.ok(draft.includes('sem elevador (2 lances/andares de escada)'));

  const waUrl = buildClosingSubmittedWhatsAppUrl(sample);
  assert.ok(waUrl.startsWith('https://wa.me/5538999692413?text='));
  assert.ok(!decodeURIComponent(waUrl).includes('529.982.247-25'), 'Do not expose raw CPF in WhatsApp URL');
});
