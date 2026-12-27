import {
  ContractItemGroup,
  ContractStatus,
  DigitalInventory,
  InventoryContract,
  InventoryItem,
  InventoryUnit,
} from '../types';

export interface InventoryProgressStats {
  totalItems: number;
  collectedCount: number;
  receivedCount: number;
  receivedPercent: number;
  allReceived: boolean;
}

export interface ContractDashboardMetrics {
  totalContracts: number;
  collectingCount: number;
  inTransitCount: number;
  deliveringCount: number;
  finalizedCount: number;
  openOccurrencesCount: number;
}

export interface ContractUnitStats {
  totalGroups: number;
  totalUnits: number;
  collectedUnits: number;
  pendingCollectionUnits: number;
  collectionPercent: number;
  receivedUnits: number;
  pendingDeliveryUnits: number;
  deliveryPercent: number;
  allCollectedReceived: boolean;
  openOccurrences: number;
}

export interface InventoryRouteMatch {
  mode: 'none' | 'admin' | 'client_token' | 'legacy_code';
  token?: string;
  code?: string;
}

/**
 * Parses URL pathname cleanly without duplicate slashes:
 * - /inventario or /inventario/ -> admin portal
 * - /inventario/cliente/TOKEN -> secure client contract portal
 * - /inventario/CODE -> legacy code lookup
 */
export function parseInventoryRoute(pathname: string): InventoryRouteMatch {
  const normalized = pathname.replace(/\/+/g, '/').replace(/\/+$/, '');
  if (normalized === '/inventario') {
    return { mode: 'admin' };
  }
  const clientMatch = normalized.match(/^\/inventario\/cliente\/([A-Za-z0-9_-]{16,128})$/);
  if (clientMatch) {
    return { mode: 'client_token', token: clientMatch[1] };
  }
  const legacyMatch = normalized.match(/^\/inventario\/([A-Za-z0-9-]{8,40})$/i);
  if (legacyMatch && legacyMatch[1].toLowerCase() !== 'cliente') {
    return { mode: 'legacy_code', code: legacyMatch[1].toUpperCase() };
  }
  return { mode: 'none' };
}

/**
 * Extracts exclusive inventory code from browser pathname (legacy helper).
 */
export function parseInventoryCodeFromPath(pathname: string): string | null {
  const match = parseInventoryRoute(pathname);
  return match.mode === 'legacy_code' && match.code ? match.code : null;
}

/**
 * Builds canonical share URL without duplicate slashes.
 */
export function buildInventoryShareUrl(origin: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanCode = code.trim().replace(/^\/+|\/+$/g, '').toUpperCase();
  return `${cleanOrigin}/inventario/${cleanCode}`;
}

/**
 * Builds canonical secure client link URL: /inventario/cliente/TOKEN
 */
export function buildClientContractUrl(origin: string, token: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanToken = token.trim().replace(/^\/+|\/+$/g, '');
  return `${cleanOrigin}/inventario/cliente/${cleanToken}`;
}

/**
 * Builds the exact WhatsApp message specified by TNK.
 */
export function buildClientWhatsAppShareUrl(clientWhatsapp: string, clientUrl: string): string {
  const message =
    `Olá! A TNK Transportes e Logística disponibilizou seu inventário digital.\n\n` +
    `Através deste link você poderá acompanhar os itens registrados na coleta e conferir o recebimento da sua mudança no destino.\n\n` +
    `Acesse seu inventário:\n${clientUrl}`;
  const digits = clientWhatsapp.replace(/\D/g, '');
  const phonePrefix =
    digits.length >= 10
      ? digits.startsWith('55')
        ? digits
        : `55${digits}`
      : '';
  return phonePrefix
    ? `https://wa.me/${phonePrefix}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * Builds/resizes individual trackable units for an item group while preserving existing unit states.
 */
export function syncUnitsForQuantity(
  itemDescription: string,
  quantity: number,
  existingUnits: InventoryUnit[] = []
): InventoryUnit[] {
  const targetQty = Math.max(1, Math.min(200, Math.floor(quantity) || 1));
  const units: InventoryUnit[] = [];
  for (let i = 1; i <= targetQty; i++) {
    const existing = existingUnits.find((u) => u.unitNumber === i);
    const label = targetQty === 1 ? itemDescription : `${itemDescription} — Unidade ${i}`;
    if (existing) {
      units.push({ ...existing, unitNumber: i, label });
    } else {
      units.push({
        id: `U-${i}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        unitNumber: i,
        label,
        collected: false,
        collectedAt: null,
        collectedByName: null,
        collectedByEmail: null,
        received: false,
        receivedAt: null,
      });
    }
  }
  return units;
}

/**
 * Computes unit-level collection and delivery metrics for a contract.
 */
export function computeContractUnitStats(contract: Pick<InventoryContract, 'items' | 'occurrences'>): ContractUnitStats {
  const items = contract.items || [];
  let totalUnits = 0;
  let collectedUnits = 0;
  let receivedUnits = 0;

  for (const item of items) {
    const units = item.units && item.units.length > 0 ? item.units : [];
    totalUnits += units.length;
    for (const unit of units) {
      if (unit.collected) collectedUnits++;
      if (unit.collected && unit.received) receivedUnits++;
    }
  }

  const pendingCollectionUnits = Math.max(0, totalUnits - collectedUnits);
  const collectionPercent = totalUnits > 0 ? Math.round((collectedUnits / totalUnits) * 100) : 0;
  const pendingDeliveryUnits = Math.max(0, collectedUnits - receivedUnits);
  const deliveryPercent = collectedUnits > 0 ? Math.round((receivedUnits / collectedUnits) * 100) : 0;
  const allCollectedReceived = collectedUnits > 0 && receivedUnits === collectedUnits;
  const openOccurrences = (contract.occurrences || []).filter((o) => o.status !== 'resolvida').length;

  return {
    totalGroups: items.length,
    totalUnits,
    collectedUnits,
    pendingCollectionUnits,
    collectionPercent,
    receivedUnits,
    pendingDeliveryUnits,
    deliveryPercent,
    allCollectedReceived,
    openOccurrences,
  };
}

/**
 * Computes dashboard KPI counts across all contracts.
 */
export function computeDashboardMetrics(contracts: InventoryContract[]): ContractDashboardMetrics {
  let collectingCount = 0;
  let inTransitCount = 0;
  let deliveringCount = 0;
  let finalizedCount = 0;
  let openOccurrencesCount = 0;

  for (const c of contracts) {
    if (c.status === 'coleta_em_andamento' || c.status === 'rascunho') collectingCount++;
    else if (c.status === 'em_transporte') inTransitCount++;
    else if (c.status === 'entrega_em_andamento') deliveringCount++;
    else if (c.status === 'finalizado') finalizedCount++;

    openOccurrencesCount += (c.occurrences || []).filter((o) => o.status !== 'resolvida').length;
  }

  return {
    totalContracts: contracts.length,
    collectingCount,
    inTransitCount,
    deliveringCount,
    finalizedCount,
    openOccurrencesCount,
  };
}

/**
 * Returns human-readable group progress text (e.g. "4 de 6 recebidas").
 */
export function getItemGroupProgress(item: ContractItemGroup): {
  total: number;
  collected: number;
  received: number;
} {
  const units = item.units || [];
  return {
    total: units.length,
    collected: units.filter((u) => u.collected).length,
    received: units.filter((u) => u.collected && u.received).length,
  };
}

/**
 * Human label for contract status.
 */
export function getContractStatusLabel(status: ContractStatus): string {
  switch (status) {
    case 'rascunho':
      return 'Cadastro iniciado';
    case 'coleta_em_andamento':
      return 'Coleta em andamento';
    case 'em_transporte':
      return 'Em transporte';
    case 'entrega_em_andamento':
      return 'Entrega em andamento';
    case 'finalizado':
      return 'Entrega finalizada';
    default:
      return status;
  }
}

/**
 * Checks whether client can toggle delivery receipt confirmations on a contract.
 */
export function canClientConfirmDelivery(contract: Pick<InventoryContract, 'deliveryReleased' | 'status'>): boolean {
  return contract.deliveryReleased && contract.status !== 'finalizado';
}

/* ============================================================================
 * Legacy helpers (preserved for existing unit tests & backward compatibility)
 * ==========================================================================*/

export function computeInventoryStats(items: InventoryItem[]): InventoryProgressStats {
  const totalItems = items.length;
  const collectedCount = items.filter((item) => item.collected).length;
  const receivedCount = items.filter((item) => item.received).length;
  const receivedPercent = totalItems > 0 ? Math.round((receivedCount / totalItems) * 100) : 0;
  const allReceived = totalItems > 0 && receivedCount === totalItems;

  return {
    totalItems,
    collectedCount,
    receivedCount,
    receivedPercent,
    allReceived,
  };
}

export function canClientModifyInventory(inventory: DigitalInventory): boolean {
  return inventory.status !== 'finalizado';
}

export function canAdminEditInventory(inventory: DigitalInventory): boolean {
  return inventory.status !== 'finalizado';
}

export function getNextItemNumber(items: Array<{ itemNumber?: number }>): number {
  if (items.length === 0) return 1;
  const maxNum = items.reduce((max, item) => Math.max(max, item.itemNumber || 0), 0);
  return maxNum + 1;
}

export function formatInventoryDateTime(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const dateStr = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeStr = date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${dateStr} às ${timeStr}`;
}

export function formatCollectionDate(dateStr?: string | null): string {
  if (!dateStr) return 'A definir';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return dateStr;
}

export function generateClientFallbackCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}
