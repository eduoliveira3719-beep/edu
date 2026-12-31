import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContractClauseSections,
  buildContractSignedWhatsAppUrl,
  buildContractSignShareUrl,
  buildContractSignWhatsAppInviteUrl,
  createExampleSignableContract,
  editableTextToParagraphs,
  formatDateTimeBrasilia,
  formatVerificationCodeFromHash,
  maskCpfDisplay,
  paragraphsToEditableText,
  parseContractSignRoute,
  resolveContractClauses,
} from './contractSign';

test('parseContractSignRoute matches valid tokens and ignores unrelated paths', () => {
  assert.deepEqual(parseContractSignRoute('/assinar/exemplo'), {
    matched: true,
    token: 'exemplo',
  });
  assert.deepEqual(parseContractSignRoute('/assinar/abc123_XYZ-99/'), {
    matched: true,
    token: 'abc123_XYZ-99',
  });
  assert.deepEqual(parseContractSignRoute('//assinar//deadbeef1234//'), {
    matched: true,
    token: 'deadbeef1234',
  });
  assert.deepEqual(parseContractSignRoute('/assinar'), { matched: false });
  assert.deepEqual(parseContractSignRoute('/proposta/exemplo'), { matched: false });
  assert.deepEqual(parseContractSignRoute('/fechar'), { matched: false });
});

test('buildContractSignShareUrl trims trailing slashes safely', () => {
  assert.equal(
    buildContractSignShareUrl('https://tnktransporteselogistica.com.br/', 'tok_123'),
    'https://tnktransporteselogistica.com.br/assinar/tok_123'
  );
});

test('formatVerificationCodeFromHash formats uppercase 12-char grouped code', () => {
  assert.equal(
    formatVerificationCodeFromHash('abcdef0123456789ffff'),
    'ABCD-EF01-2345'
  );
});

test('maskCpfDisplay hides middle digits while keeping identification', () => {
  assert.equal(maskCpfDisplay('529.982.247-25'), '529.***.***-25');
});

test('WhatsApp invite and confirmation URLs include contract details and TNK target', () => {
  const demo = createExampleSignableContract();
  const invite = buildContractSignWhatsAppInviteUrl(
    demo,
    'https://tnktransporteselogistica.com.br/assinar/abc123'
  );
  assert.match(invite, /^https:\/\/wa\.me\/5538999990000\?text=/);
  const decodedInvite = decodeURIComponent(invite.split('text=')[1]);
  assert.match(decodedInvite, /Carlos/);
  assert.match(decodedInvite, /00422026/);
  assert.match(decodedInvite, /certificado digital/i);

  const confirm = buildContractSignedWhatsAppUrl(demo, {
    verificationCode: 'ABCD-EF01-2345',
    signedAt: '2026-12-31T15:00:00.000Z',
  });
  assert.match(confirm, /^https:\/\/wa\.me\/5538999692413\?text=/);
  const decodedConfirm = decodeURIComponent(confirm.split('text=')[1]);
  assert.match(decodedConfirm, /00422026/);
  assert.match(decodedConfirm, /ABCD-EF01-2345/);
  assert.match(decodedConfirm, /4\.800,00/);
});

test('buildContractClauseSections outputs all 10 clauses with exact 40/60 split and move type', () => {
  const demo = createExampleSignableContract();
  const sections = buildContractClauseSections(demo.intake, demo.totalValue);
  assert.equal(sections.length, 10);
  assert.equal(sections[0].heading, 'CLÁUSULA PRIMEIRA – DO OBJETO');
  assert.equal(sections[4].heading, 'CLÁUSULA QUINTA – DO VALOR E DA FORMA DE PAGAMENTO');
  assert.equal(sections[9].heading, 'CLÁUSULA DÉCIMA – DO ACESSO AOS IMÓVEIS');

  const paymentText = sections[4].paragraphs.join('\n');
  assert.match(paymentText, /R\$\s?4\.800,00/);
  assert.match(paymentText, /R\$\s?1\.920,00/);
  assert.match(paymentText, /R\$\s?2\.880,00/);
  assert.match(paymentText, /27\.227\.770\/0001-28/);

  assert.match(sections[5].paragraphs[0], /frete exclusivo/i);
});

test('buildContractClauseSections handles missing value and shared freight cleanly', () => {
  const demo = createExampleSignableContract();
  const sections = buildContractClauseSections(
    { ...demo.intake, moveType: 'Compartilhada', disassemblyItems: '' },
    null
  );
  assert.match(sections[4].paragraphs[0], /R\$ ____________/);
  assert.match(sections[5].paragraphs[0], /frete compartilhado/i);
  assert.match(sections[2].paragraphs[0], /conforme relação expressa/);
});

test('formatDateTimeBrasilia returns readable Brazilian date/time string', () => {
  const formatted = formatDateTimeBrasilia('2026-12-31T15:00:00.000Z');
  assert.match(formatted, /31\/12\/2026/);
  assert.match(formatted, /Brasília/);
});

test('resolveContractClauses prefers valid custom clauses and falls back safely', () => {
  const demo = createExampleSignableContract();
  const fallback = resolveContractClauses(demo.intake, demo.totalValue, null);
  assert.equal(fallback.length, 10);

  const emptyFallback = resolveContractClauses(demo.intake, demo.totalValue, []);
  assert.equal(emptyFallback.length, 10);

  const custom = resolveContractClauses(demo.intake, demo.totalValue, [
    { heading: 'CLÁUSULA EXTRA', paragraphs: ['Condição especial combinada com o cliente.'] },
  ]);
  assert.equal(custom.length, 1);
  assert.equal(custom[0].heading, 'CLÁUSULA EXTRA');
});

test('paragraph round-trip helpers preserve single line breaks inside paragraphs', () => {
  const original = [
    '5.1.3. Dados para pagamento:\nChave PIX CNPJ: 27.227.770/0001-28\nBanco Inter',
    '5.2. Reserva confirmada após pagamento do sinal.',
  ];
  const editable = paragraphsToEditableText(original);
  const parsed = editableTextToParagraphs(editable);
  assert.deepEqual(parsed, original);
});
