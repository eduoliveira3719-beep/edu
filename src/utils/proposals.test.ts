import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDraftAddons,
  buildInitialSelections,
  buildProposalAcceptedWhatsAppUrl,
  buildProposalShareUrl,
  buildProposalWhatsAppInviteUrl,
  calculateProposalTotals,
  createDefaultProposalAddons,
  createExampleProposal,
  isProposalsAdminPath,
  parseProposalRoute,
  selectionsMapToEntries,
  serializeDraftAddons,
} from './proposals.ts';
import { parseBrlAmount } from './contractIntake.ts';

test('parseProposalRoute matches valid /proposta/:token paths safely', () => {
  assert.deepEqual(parseProposalRoute('/proposta/abc123XYZ'), { matched: true, token: 'abc123XYZ' });
  assert.deepEqual(parseProposalRoute('/proposta/exemplo/'), { matched: true, token: 'exemplo' });
  assert.deepEqual(parseProposalRoute('/proposta//tok_01-a'), { matched: true, token: 'tok_01-a' });
  assert.deepEqual(parseProposalRoute('/proposta'), { matched: false });
  assert.deepEqual(parseProposalRoute('/fechar'), { matched: false });
  assert.deepEqual(parseProposalRoute('/inventario/cliente/tok'), { matched: false });
  assert.equal(isProposalsAdminPath('/propostas'), true);
  assert.equal(isProposalsAdminPath('/propostas/'), true);
  assert.equal(isProposalsAdminPath('/proposta/abc'), false);
  assert.equal(isProposalsAdminPath('/inventario'), false);
});

test('buildProposalShareUrl avoids double slashes', () => {
  assert.equal(
    buildProposalShareUrl('https://tnktransporteselogistica.com.br/', 'tok123'),
    'https://tnktransporteselogistica.com.br/proposta/tok123'
  );
});

test('calculateProposalTotals sums base price, toggle add-ons, quantities, and 40/60 split precisely', () => {
  const addons = createDefaultProposalAddons();
  const baseProposal = { basePrice: 3800, addons };

  const selections = buildInitialSelections(addons);
  selections.carregamento = 1; // 450
  selections.ajudante_extra = 2; // 2 * 220 = 440
  selections.caixas_papelao = 10; // 10 * 18 = 180
  selections.plastico_bolha = 1; // 95
  selections.filme_stretch = 1; // 75

  const totals = calculateProposalTotals(baseProposal, selections);
  assert.equal(totals.basePrice, 3800);
  assert.equal(totals.addonsTotal, 1240);
  assert.equal(totals.total, 5040);
  assert.equal(totals.deposit40, 2016);
  assert.equal(totals.balance60, 3024);
  assert.equal(totals.selectedLines.length, 5);

  // Quantity clamping respects maxQty
  selections.caixas_papelao = 999;
  const clamped = calculateProposalTotals(baseProposal, selections);
  const boxLine = clamped.selectedLines.find((l) => l.item.id === 'caixas_papelao');
  assert.equal(boxLine?.quantity, 60);
});

test('includedInBase items are excluded from extra charges and selection entries', () => {
  const addons = createDefaultProposalAddons().map((item) =>
    item.id === 'carregamento' ? { ...item, includedInBase: true } : item
  );
  const sel = { carregamento: 1, desmontagem: 1 };
  const totals = calculateProposalTotals({ basePrice: 2000, addons }, sel);
  assert.equal(totals.addonsTotal, 350);
  assert.equal(totals.total, 2350);
  const entries = selectionsMapToEntries(addons, sel);
  assert.deepEqual(entries, [{ itemId: 'desmontagem', quantity: 1 }]);
});

test('buildProposalAcceptedWhatsAppUrl targets TNK WhatsApp 5538999692413 with itemized summary', () => {
  const proposal = createExampleProposal();
  const selections = { carregamento: 1, caixas_papelao: 5 };
  const totals = calculateProposalTotals(proposal, selections);
  const url = buildProposalAcceptedWhatsAppUrl(proposal, totals, 'Prédio tem elevador de serviço.');

  assert.ok(url.startsWith('https://wa.me/5538999692413?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(decoded.includes('Carregamento e descarregamento'));
  assert.ok(decoded.includes('Caixas de papelão reforçadas (5x)'));
  assert.ok(decoded.includes('3.800,00'));
  assert.ok(decoded.includes('4.340,00'));
  assert.ok(decoded.includes('40% sinal'));
  assert.ok(decoded.includes('60% antes da viagem'));
  assert.ok(decoded.includes('Prédio tem elevador de serviço.'));
});

test('buildProposalWhatsAppInviteUrl formats Brazilian phone prefix and embeds URL', () => {
  const proposal = createExampleProposal();
  const url = buildProposalWhatsAppInviteUrl(proposal, 'https://tnktransporteselogistica.com.br/proposta/abc');
  assert.ok(url.startsWith('https://wa.me/5538999990000?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(decoded.includes('Carlos'));
  assert.ok(decoded.includes('https://tnktransporteselogistica.com.br/proposta/abc'));
  assert.ok(decoded.includes('Preparamos'));
});

test('parseBrlAmount handles Brazilian thousands and decimal formats', () => {
  assert.equal(parseBrlAmount('3.000'), 3000);
  assert.equal(parseBrlAmount('15.000'), 15000);
  assert.equal(parseBrlAmount('15.000,50'), 15000.5);
  assert.equal(parseBrlAmount('R$ 3.800,00'), 3800);
  assert.equal(parseBrlAmount('250,75'), 250.75);
  assert.equal(parseBrlAmount(''), null);
});

test('buildDraftAddons starts blank/oculto on new proposals and strips hidden items on serialize', () => {
  const fresh = buildDraftAddons();
  assert.ok(fresh.length > 0);
  assert.ok(fresh.every((i) => i.visibility === 'oculto' && i.priceRaw === ''));

  // Enable only loading (incluso) and boxes (opcional @ R$ 22,50), leave stairs oculto
  const configured = fresh.map((item) => {
    if (item.id === 'carregamento') return { ...item, visibility: 'incluso' as const };
    if (item.id === 'caixas_papelao') return { ...item, visibility: 'opcional' as const, priceRaw: '22,50' };
    return item;
  });

  const saved = serializeDraftAddons(configured);
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.equal(saved.addons.length, 2);
  assert.equal(saved.addons.find((a) => a.id === 'taxa_acesso'), undefined);
  assert.equal(saved.addons.find((a) => a.id === 'carregamento')?.includedInBase, true);
  assert.equal(saved.addons.find((a) => a.id === 'caixas_papelao')?.unitPrice, 22.5);

  // Missing price on an opcional item fails cleanly
  const missingPrice = fresh.map((item) =>
    item.id === 'taxa_acesso' ? { ...item, visibility: 'opcional' as const, priceRaw: '' } : item
  );
  const failed = serializeDraftAddons(missingPrice);
  assert.equal(failed.ok, false);
  if (!failed.ok) {
    assert.ok(failed.error.includes('Escadas'));
  }

  // Re-opening saved proposal restores saved status/price and keeps unused templates oculto
  const edited = buildDraftAddons(saved.addons);
  assert.equal(edited.find((i) => i.id === 'carregamento')?.visibility, 'incluso');
  assert.equal(edited.find((i) => i.id === 'caixas_papelao')?.visibility, 'opcional');
  assert.equal(edited.find((i) => i.id === 'caixas_papelao')?.priceRaw, '22,50');
  assert.equal(edited.find((i) => i.id === 'taxa_acesso')?.visibility, 'oculto');
});
