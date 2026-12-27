import { DigitalInventory, InventoryItem, QuoteResult, SavedQuote, SimulationData } from '../types';
import { generateClientFallbackCode } from '../utils/inventory';

export interface ServerQuoteResult {
  apiAvailable: boolean;
  id?: string;
  editToken?: string;
  record?: SavedQuote;
  error?: string;
}

export interface AdminStatusResult {
  apiAvailable: boolean;
  configured: boolean;
}

export interface AdminAuthResult {
  ok: boolean;
  apiAvailable: boolean;
  token?: string;
  email?: string;
  error?: string;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function saveQuoteToServer(params: {
  id?: string;
  editToken?: string;
  simulation: SimulationData;
  quote: QuoteResult;
  status?: SavedQuote['status'];
  videoFile?: File | null;
}): Promise<ServerQuoteResult> {
  try {
    const payload = {
      id: params.id,
      editToken: params.editToken,
      simulation: params.simulation,
      quote: params.quote,
      status: params.status || (params.videoFile ? 'Vídeo Recebido' : 'Aguardando Vídeo'),
    };

    let res: Response;
    if (params.videoFile) {
      const formData = new FormData();
      formData.append('payload', JSON.stringify(payload));
      formData.append('video', params.videoFile, params.videoFile.name);
      res = await fetch('/api/quotes.php', {
        method: 'POST',
        body: formData,
      });
    } else {
      res = await fetch('/api/quotes.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }

    const data = await parseJsonSafe(res);
    if (!data) {
      return { apiAvailable: false };
    }
    if (!res.ok || !data.ok) {
      return {
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Erro ao enviar dados para o servidor.',
      };
    }

    return {
      apiAvailable: true,
      id: typeof data.id === 'string' ? data.id : undefined,
      editToken: typeof data.editToken === 'string' ? data.editToken : undefined,
      record: data.record as SavedQuote | undefined,
    };
  } catch {
    return { apiAvailable: false };
  }
}

export async function checkAdminStatus(): Promise<AdminStatusResult> {
  try {
    const res = await fetch('/api/admin.php?action=status', { cache: 'no-store' });
    const data = await parseJsonSafe(res);
    if (!data || !res.ok || !data.ok) {
      return { apiAvailable: false, configured: false };
    }
    return { apiAvailable: true, configured: !!data.configured };
  } catch {
    return { apiAvailable: false, configured: false };
  }
}

export async function setupServerAdmin(email: string, password: string): Promise<AdminAuthResult> {
  try {
    const res = await fetch('/api/admin.php?action=setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return { ok: false, apiAvailable: false };
    }
    if (!res.ok || !data.ok || typeof data.token !== 'string') {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Não foi possível salvar as credenciais.',
      };
    }
    return {
      ok: true,
      apiAvailable: true,
      token: data.token,
      email: typeof data.email === 'string' ? data.email : email,
    };
  } catch {
    return { ok: false, apiAvailable: false };
  }
}

export async function loginServerAdmin(email: string, password: string): Promise<AdminAuthResult> {
  try {
    const res = await fetch('/api/admin.php?action=login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return { ok: false, apiAvailable: false };
    }
    if (!res.ok || !data.ok || typeof data.token !== 'string') {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'E-mail ou senha incorretos.',
      };
    }
    return {
      ok: true,
      apiAvailable: true,
      token: data.token,
      email: typeof data.email === 'string' ? data.email : email,
    };
  } catch {
    return { ok: false, apiAvailable: false };
  }
}

export async function fetchServerQuotes(
  token: string
): Promise<{ ok: boolean; quotes?: SavedQuote[]; unauthorized?: boolean; error?: string }> {
  try {
    const res = await fetch('/api/quotes.php', {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Admin-Token': token,
      },
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return { ok: false, error: `Resposta inválida do servidor (HTTP ${res.status}).` };
    }
    if (res.status === 401) return { ok: false, unauthorized: true };
    if (!res.ok || !data.ok || !Array.isArray(data.quotes)) {
      return {
        ok: false,
        error: typeof data.error === 'string' ? data.error : 'Não foi possível carregar os orçamentos.',
      };
    }
    return { ok: true, quotes: data.quotes as SavedQuote[] };
  } catch {
    return { ok: false, error: 'Falha de conexão com o servidor ao buscar orçamentos.' };
  }
}

export async function updateServerQuoteStatus(
  token: string,
  id: string,
  status: SavedQuote['status']
): Promise<boolean> {
  try {
    const res = await fetch('/api/quotes.php?action=status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Admin-Token': token,
      },
      body: JSON.stringify({ id, status }),
    });
    const data = await parseJsonSafe(res);
    return !!(data && res.ok && data.ok);
  } catch {
    return false;
  }
}

export async function fetchProtectedVideoBlobUrl(token: string, videoPath: string): Promise<string | null> {
  try {
    const res = await fetch(videoPath, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Admin-Token': token,
      },
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

/* ============================================================================
 * INVENTÁRIO DIGITAL TNK — API CLIENT + LOCAL DEV PREVIEW FALLBACK
 * ==========================================================================*/

const LOCAL_INVENTORIES_KEY = 'tnk_digital_inventories_local_v1';

function readLocalInventories(): DigitalInventory[] {
  try {
    const raw = localStorage.getItem(LOCAL_INVENTORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DigitalInventory[]) : [];
  } catch {
    return [];
  }
}

function writeLocalInventories(inventories: DigitalInventory[]): void {
  try {
    localStorage.setItem(LOCAL_INVENTORIES_KEY, JSON.stringify(inventories));
  } catch {
    // Ignore storage errors
  }
}

export interface InventoryListResult {
  ok: boolean;
  apiAvailable: boolean;
  inventories?: DigitalInventory[];
  unauthorized?: boolean;
  error?: string;
}

export interface InventoryMutationResult {
  ok: boolean;
  apiAvailable: boolean;
  inventory?: DigitalInventory;
  unauthorized?: boolean;
  error?: string;
}

export async function fetchServerInventories(token: string | null): Promise<InventoryListResult> {
  if (!token) {
    return { ok: true, apiAvailable: false, inventories: readLocalInventories() };
  }
  try {
    const res = await fetch('/api/inventories.php', {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Admin-Token': token,
      },
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return { ok: true, apiAvailable: false, inventories: readLocalInventories() };
    }
    if (res.status === 401) {
      return { ok: false, apiAvailable: true, unauthorized: true, error: 'Sessão expirada.' };
    }
    if (!res.ok || !data.ok || !Array.isArray(data.inventories)) {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Não foi possível carregar os inventários.',
      };
    }
    return {
      ok: true,
      apiAvailable: true,
      inventories: data.inventories as DigitalInventory[],
    };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão com o servidor.' };
  }
}

export async function createServerInventory(
  token: string | null,
  payload: {
    clientName: string;
    originCity: string;
    destinationCity: string;
    collectionDate: string;
    items: Array<Pick<InventoryItem, 'id' | 'itemNumber' | 'description' | 'collected' | 'conditionNote'>>;
  }
): Promise<InventoryMutationResult> {
  if (token) {
    try {
      const res = await fetch('/api/inventories.php?action=create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Token': token,
        },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe(res);
      if (data) {
        if (res.status === 401) return { ok: false, apiAvailable: true, unauthorized: true };
        if (!res.ok || !data.ok || !data.inventory) {
          return {
            ok: false,
            apiAvailable: true,
            error: typeof data.error === 'string' ? data.error : 'Erro ao criar inventário no servidor.',
          };
        }
        return { ok: true, apiAvailable: true, inventory: data.inventory as DigitalInventory };
      }
    } catch {
      return { ok: false, apiAvailable: true, error: 'Erro de rede ao salvar no servidor.' };
    }
  }

  // Fallback for local Vite preview without PHP runtime
  const now = new Date().toISOString();
  const newInv: DigitalInventory = {
    id: `INV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
    code: generateClientFallbackCode(),
    clientName: payload.clientName.trim(),
    originCity: payload.originCity.trim(),
    destinationCity: payload.destinationCity.trim(),
    collectionDate: payload.collectionDate,
    status: 'em_andamento',
    items: payload.items.map((it, idx) => ({
      id: it.id || `ITEM-${idx + 1}-${Date.now()}`,
      itemNumber: it.itemNumber || idx + 1,
      description: it.description.trim(),
      collected: !!it.collected,
      collectedAt: it.collected ? now : null,
      conditionNote: (it.conditionNote || '').trim(),
      received: false,
      receivedAt: null,
    })),
    createdAt: now,
    updatedAt: now,
    finalizedAt: null,
    finalizedByName: null,
    reopenedAt: null,
  };
  const all = readLocalInventories();
  writeLocalInventories([newInv, ...all]);
  return { ok: true, apiAvailable: false, inventory: newInv };
}

export async function updateServerInventory(
  token: string | null,
  payload: {
    id: string;
    clientName: string;
    originCity: string;
    destinationCity: string;
    collectionDate: string;
    items: InventoryItem[];
  }
): Promise<InventoryMutationResult> {
  if (token) {
    try {
      const res = await fetch('/api/inventories.php?action=update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Token': token,
        },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe(res);
      if (data) {
        if (res.status === 401) return { ok: false, apiAvailable: true, unauthorized: true };
        if (!res.ok || !data.ok || !data.inventory) {
          return {
            ok: false,
            apiAvailable: true,
            error: typeof data.error === 'string' ? data.error : 'Erro ao atualizar inventário no servidor.',
          };
        }
        return { ok: true, apiAvailable: true, inventory: data.inventory as DigitalInventory };
      }
    } catch {
      return { ok: false, apiAvailable: true, error: 'Erro de rede ao atualizar inventário.' };
    }
  }

  const all = readLocalInventories();
  const idx = all.findIndex((inv) => inv.id === payload.id);
  if (idx < 0) return { ok: false, apiAvailable: false, error: 'Inventário não encontrado.' };
  if (all[idx].status === 'finalizado') {
    return { ok: false, apiAvailable: false, error: 'Inventário finalizado. Reabra antes de editar.' };
  }
  const now = new Date().toISOString();
  const existingMap = new Map(all[idx].items.map((it) => [it.id, it]));
  const updated: DigitalInventory = {
    ...all[idx],
    clientName: payload.clientName.trim(),
    originCity: payload.originCity.trim(),
    destinationCity: payload.destinationCity.trim(),
    collectionDate: payload.collectionDate,
    items: payload.items.map((it) => {
      const prev = existingMap.get(it.id);
      return {
        ...it,
        collectedAt: it.collected ? prev?.collectedAt || now : null,
        received: prev ? prev.received : false,
        receivedAt: prev ? prev.receivedAt : null,
      };
    }),
    updatedAt: now,
  };
  all[idx] = updated;
  writeLocalInventories(all);
  return { ok: true, apiAvailable: false, inventory: updated };
}

export async function reopenServerInventory(
  token: string | null,
  id: string
): Promise<InventoryMutationResult> {
  if (token) {
    try {
      const res = await fetch('/api/inventories.php?action=reopen', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Token': token,
        },
        body: JSON.stringify({ id }),
      });
      const data = await parseJsonSafe(res);
      if (data) {
        if (res.status === 401) return { ok: false, apiAvailable: true, unauthorized: true };
        if (!res.ok || !data.ok || !data.inventory) {
          return {
            ok: false,
            apiAvailable: true,
            error: typeof data.error === 'string' ? data.error : 'Não foi possível reabrir o inventário.',
          };
        }
        return { ok: true, apiAvailable: true, inventory: data.inventory as DigitalInventory };
      }
    } catch {
      return { ok: false, apiAvailable: true, error: 'Erro de rede ao reabrir inventário.' };
    }
  }

  const all = readLocalInventories();
  const idx = all.findIndex((inv) => inv.id === id);
  if (idx < 0) return { ok: false, apiAvailable: false, error: 'Inventário não encontrado.' };
  const now = new Date().toISOString();
  all[idx] = {
    ...all[idx],
    status: 'em_andamento',
    finalizedAt: null,
    reopenedAt: now,
    updatedAt: now,
  };
  writeLocalInventories(all);
  return { ok: true, apiAvailable: false, inventory: all[idx] };
}

export async function fetchPublicInventoryByCode(code: string): Promise<InventoryMutationResult> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const res = await fetch(`/api/inventories.php?code=${encodeURIComponent(cleanCode)}`, {
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (data) {
      if (!res.ok || !data.ok || !data.inventory) {
        return {
          ok: false,
          apiAvailable: true,
          error: typeof data.error === 'string' ? data.error : 'Inventário não encontrado.',
        };
      }
      return { ok: true, apiAvailable: true, inventory: data.inventory as DigitalInventory };
    }
  } catch {
    return { ok: false, apiAvailable: true, error: 'Erro de conexão ao carregar o inventário.' };
  }

  // Fallback for local Vite preview without PHP runtime
  const localMatch = readLocalInventories().find((inv) => inv.code.toUpperCase() === cleanCode);
  if (!localMatch) {
    return { ok: false, apiAvailable: false, error: 'Inventário não encontrado.' };
  }
  return { ok: true, apiAvailable: false, inventory: localMatch };
}

export async function confirmClientInventoryItem(
  code: string,
  itemId: string,
  received: boolean
): Promise<InventoryMutationResult> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const res = await fetch('/api/inventories.php?action=confirm_item', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cleanCode, itemId, received }),
    });
    const data = await parseJsonSafe(res);
    if (data) {
      if (!res.ok || !data.ok || !data.inventory) {
        return {
          ok: false,
          apiAvailable: true,
          error: typeof data.error === 'string' ? data.error : 'Não foi possível confirmar o recebimento.',
        };
      }
      return { ok: true, apiAvailable: true, inventory: data.inventory as DigitalInventory };
    }
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão ao salvar confirmação.' };
  }

  const all = readLocalInventories();
  const idx = all.findIndex((inv) => inv.code.toUpperCase() === cleanCode);
  if (idx < 0) return { ok: false, apiAvailable: false, error: 'Inventário não encontrado.' };
  if (all[idx].status === 'finalizado') {
    return { ok: false, apiAvailable: false, error: 'Inventário finalizado.' };
  }
  const now = new Date().toISOString();
  all[idx] = {
    ...all[idx],
    items: all[idx].items.map((it) =>
      it.id === itemId ? { ...it, received, receivedAt: received ? now : null } : it
    ),
    updatedAt: now,
  };
  writeLocalInventories(all);
  return { ok: true, apiAvailable: false, inventory: all[idx] };
}

export async function finalizeClientInventory(
  code: string,
  confirmedByName: string
): Promise<InventoryMutationResult> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const res = await fetch('/api/inventories.php?action=finalize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cleanCode, confirmedByName }),
    });
    const data = await parseJsonSafe(res);
    if (data) {
      if (!res.ok || !data.ok || !data.inventory) {
        return {
          ok: false,
          apiAvailable: true,
          error: typeof data.error === 'string' ? data.error : 'Não foi possível finalizar o inventário.',
        };
      }
      return { ok: true, apiAvailable: true, inventory: data.inventory as DigitalInventory };
    }
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão ao concluir o inventário.' };
  }

  const all = readLocalInventories();
  const idx = all.findIndex((inv) => inv.code.toUpperCase() === cleanCode);
  if (idx < 0) return { ok: false, apiAvailable: false, error: 'Inventário não encontrado.' };
  if (all[idx].items.some((it) => !it.received)) {
    return { ok: false, apiAvailable: false, error: 'Confirme todos os itens antes de finalizar.' };
  }
  const now = new Date().toISOString();
  all[idx] = {
    ...all[idx],
    status: 'finalizado',
    finalizedAt: now,
    finalizedByName: confirmedByName.trim(),
    updatedAt: now,
  };
  writeLocalInventories(all);
  return { ok: true, apiAvailable: false, inventory: all[idx] };
}

