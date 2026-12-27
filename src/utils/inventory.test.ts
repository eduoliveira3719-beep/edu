import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientContractUrl,
  buildClientWhatsAppShareUrl,
  buildInventoryShareUrl,
  canAdminEditInventory,
  canClientConfirmDelivery,
  canClientModifyInventory,
  computeContractUnitStats,
  computeDashboardMetrics,
  computeInventoryStats,
  formatCollectionDate,
  formatInventoryDateTime,
  generateClientFallbackCode,
  getItemGroupProgress,
  getNextItemNumber,
  parseInventoryCodeFromPath,
  parseInventoryRoute,
  syncUnitsForQuantity,
} from './inventory';
import { DigitalInventory, InventoryContract, InventoryItem } from '../types';

const SAMPLE_ITEMS: InventoryItem[] = [
  {
    id: 'item-1',
    itemNumber: 1,
    description: 'Geladeira Brastemp',
    collected: true,
    collectedAt: '2026-12-10T10:00:00.000Z',
    conditionNote: 'Bom estado de conservação.',
    received: true,
    receivedAt: '2026-12-10T18:00:00.000Z',
  },
  {
    id: 'item-2',
    itemNumber: 2,
    description: 'Sofá 3 Lugares',
    collected: true,
    collectedAt: '2026-12-10T10:15:00.000Z',
    conditionNote: 'Embalado e protegido pela equipe TNK.',
    received: false,
    receivedAt: null,
  },
  {
    id: 'item-3',
    itemNumber: 3,
    description: 'Televisão 55"',
    collected: false,
    collectedAt: null,
    conditionNote: 'Pequeno risco na lateral direita.',
    received: false,
    receivedAt: null,
  },
];

test('parseInventoryRoute distinguishes admin, client token, legacy code, and unrelated paths', () => {
  assert.deepEqual(parseInventoryRoute('/inventario'), { mode: 'admin' });
  assert.deepEqual(parseInventoryRoute('/inventario/'), { mode: 'admin' });
  assert.deepEqual(parseInventoryRoute('//inventario//'), { mode: 'admin' });
  assert.deepEqual(
    parseInventoryRoute('/inventario/cliente/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6'),
    { mode: 'client_token', token: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6' }
  );
  assert.deepEqual(parseInventoryRoute('/inventario/cliente/short'), { mode: 'none' });
  assert.deepEqual(parseInventoryRoute('/inventario/k7m3-p9x2-r5w8'), {
    mode: 'legacy_code',
    code: 'K7M3-P9X2-R5W8',
  });
  assert.deepEqual(parseInventoryRoute('/'), { mode: 'none' });
});

test('parseInventoryCodeFromPath extracts valid exclusive codes and ignores invalid paths', () => {
  assert.equal(parseInventoryCodeFromPath('/inventario/k7m3-p9x2-r5w8'), 'K7M3-P9X2-R5W8');
  assert.equal(parseInventoryCodeFromPath('/inventario/K7M3-P9X2-R5W8/'), 'K7M3-P9X2-R5W8');
  assert.equal(parseInventoryCodeFromPath('/inventario/'), null);
  assert.equal(parseInventoryCodeFromPath('/inventario/abc'), null);
  assert.equal(parseInventoryCodeFromPath('/'), null);
  assert.equal(parseInventoryCodeFromPath('/outro/K7M3-P9X2-R5W8'), null);
});

test('buildInventoryShareUrl and buildClientContractUrl avoid double slashes', () => {
  assert.equal(
    buildInventoryShareUrl('https://tnktransporteselogistica.com.br/', 'k7m3-p9x2-r5w8'),
    'https://tnktransporteselogistica.com.br/inventario/K7M3-P9X2-R5W8'
  );
  assert.equal(
    buildClientContractUrl('https://www.tnktransporteselogistica.com.br/', '/TOKEN1234567890ABCDEF/'),
    'https://www.tnktransporteselogistica.com.br/inventario/cliente/TOKEN1234567890ABCDEF'
  );
});

test('buildClientWhatsAppShareUrl encodes TNK message and phone prefix', () => {
  const link = buildClientWhatsAppShareUrl(
    '(38) 99969-2413',
    'https://www.tnktransporteselogistica.com.br/inventario/cliente/ABCDEF1234567890'
  );
  assert.ok(link.startsWith('https://wa.me/5538999692413?text='));
  const decoded = decodeURIComponent(link.split('?text=')[1]);
  assert.ok(decoded.includes('TNK Transportes e Logística disponibilizou seu inventário digital'));
  assert.ok(decoded.includes('ABCDEF1234567890'));
});

test('syncUnitsForQuantity creates individual trackable units and preserves existing states', () => {
  const initial = syncUnitsForQuantity('Cadeira de madeira', 6);
  assert.equal(initial.length, 6);
  assert.equal(initial[0].label, 'Cadeira de madeira — Unidade 1');
  assert.equal(initial[5].label, 'Cadeira de madeira — Unidade 6');

  initial[0].collected = true;
  initial[0].received = true;
  const resized = syncUnitsForQuantity('Cadeira de madeira', 4, initial);
  assert.equal(resized.length, 4);
  assert.equal(resized[0].collected, true);
  assert.equal(resized[0].received, true);

  const single = syncUnitsForQuantity('Sofá de 3 lugares', 1);
  assert.equal(single[0].label, 'Sofá de 3 lugares');
});

test('computeContractUnitStats and dashboard KPIs calculate exact unit-level metrics', () => {
  const chairs = syncUnitsForQuantity('Cadeira de madeira', 6).map((u, idx) => ({
    ...u,
    collected: true,
    received: idx < 4,
  }));
  const sofa = syncUnitsForQuantity('Sofá de 3 lugares', 1).map((u) => ({
    ...u,
    collected: false,
    received: false,
  }));

  const contract: InventoryContract = {
    id: 'C1',
    contractNumber: 'TNK-2026-001',
    clientToken: 'TOKENTEST1234567890ABCDEF',
    hasClientLink: true,
    clientName: 'Ana Paula',
    clientWhatsapp: '38999990000',
    originCity: 'Montes Claros - MG',
    originAddress: 'Rua A, 100',
    destinationCity: 'Belo Horizonte - MG',
    destinationAddress: 'Av B, 200',
    collectionDate: '2026-12-20',
    expectedDeliveryDate: '2026-12-22',
    notes: '',
    status: 'entrega_em_andamento',
    deliveryReleased: true,
    items: [
      {
        id: 'G1',
        itemNumber: 1,
        description: 'Cadeira de madeira',
        category: 'Móveis',
        quantity: 6,
        conditionNote: 'Bom estado',
        notes: '',
        photoIds: [],
        units: chairs,
        createdAt: '2026-12-20T10:00:00Z',
        updatedAt: '2026-12-20T10:00:00Z',
      },
      {
        id: 'G2',
        itemNumber: 2,
        description: 'Sofá de 3 lugares',
        category: 'Móveis',
        quantity: 1,
        conditionNote: 'Embalado',
        notes: '',
        photoIds: [],
        units: sofa,
        createdAt: '2026-12-20T10:00:00Z',
        updatedAt: '2026-12-20T10:00:00Z',
      },
    ],
    occurrences: [
      {
        id: 'O1',
        type: 'avaria',
        description: 'Risco na perna da cadeira 5',
        photoIds: [],
        reportedByRole: 'client',
        reportedByName: 'Ana Paula',
        status: 'aberta',
        createdAt: '2026-12-22T12:00:00Z',
        updatedAt: '2026-12-22T12:00:00Z',
      },
    ],
    history: [],
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-22T12:00:00Z',
  };

  assert.deepEqual(getItemGroupProgress(contract.items[0]), {
    total: 6,
    collected: 6,
    received: 4,
  });

  const stats = computeContractUnitStats(contract);
  assert.deepEqual(stats, {
    totalGroups: 2,
    totalUnits: 7,
    collectedUnits: 6,
    pendingCollectionUnits: 1,
    collectionPercent: 86,
    receivedUnits: 4,
    pendingDeliveryUnits: 2,
    deliveryPercent: 67,
    allCollectedReceived: false,
    openOccurrences: 1,
  });

  const dash = computeDashboardMetrics([
    contract,
    { ...contract, id: 'C2', status: 'coleta_em_andamento', occurrences: [] },
    { ...contract, id: 'C3', status: 'em_transporte', occurrences: [] },
    { ...contract, id: 'C4', status: 'finalizado', occurrences: [] },
  ]);
  assert.deepEqual(dash, {
    totalContracts: 4,
    collectingCount: 1,
    inTransitCount: 1,
    deliveringCount: 1,
    finalizedCount: 1,
    openOccurrencesCount: 1,
  });

  assert.equal(canClientConfirmDelivery({ deliveryReleased: false, status: 'em_transporte' }), false);
  assert.equal(canClientConfirmDelivery({ deliveryReleased: true, status: 'entrega_em_andamento' }), true);
  assert.equal(canClientConfirmDelivery({ deliveryReleased: true, status: 'finalizado' }), false);
});

test('computeInventoryStats legacy helper still works accurately', () => {
  const partialStats = computeInventoryStats(SAMPLE_ITEMS);
  assert.deepEqual(partialStats, {
    totalItems: 3,
    collectedCount: 2,
    receivedCount: 1,
    receivedPercent: 33,
    allReceived: false,
  });
});

test('canClientModifyInventory and canAdminEditInventory lock changes when finalized', () => {
  const activeInv: DigitalInventory = {
    id: 'INV-1',
    code: 'K7M3-P9X2-R5W8',
    clientName: 'João Silva',
    originCity: 'Montes Claros - MG',
    destinationCity: 'Belo Horizonte - MG',
    collectionDate: '2026-12-15',
    status: 'em_andamento',
    items: SAMPLE_ITEMS,
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
  };

  assert.equal(canClientModifyInventory(activeInv), true);
  assert.equal(canAdminEditInventory(activeInv), true);

  const finalizedInv: DigitalInventory = {
    ...activeInv,
    status: 'finalizado',
    finalizedAt: '2026-12-11T15:00:00.000Z',
    finalizedByName: 'João Silva',
  };

  assert.equal(canClientModifyInventory(finalizedInv), false);
  assert.equal(canAdminEditInventory(finalizedInv), false);
});

test('formatting helpers, item numbering, and code generator behave consistently', () => {
  assert.equal(getNextItemNumber([]), 1);
  assert.equal(getNextItemNumber(SAMPLE_ITEMS), 4);
  assert.equal(formatCollectionDate('2026-12-15'), '15/12/2026');
  assert.ok(formatInventoryDateTime('2026-12-10T14:30:00.000Z').includes('às'));
  assert.equal(formatInventoryDateTime(null), '');

  const code1 = generateClientFallbackCode();
  const code2 = generateClientFallbackCode();
  assert.match(code1, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.notEqual(code1, code2);
});
