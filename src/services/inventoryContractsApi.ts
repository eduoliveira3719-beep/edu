import {
  ContractItemGroup,
  ContractStatus,
  InventoryContract,
  OccurrenceStatus,
  OccurrenceType,
  StaffPermissions,
  TnkRole,
  TnkUserProfile,
} from '../types';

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

function authHeaders(token: string, json = true): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'X-Admin-Token': token,
  };
  if (json) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

export interface AuthSessionResult {
  ok: boolean;
  apiAvailable: boolean;
  token?: string;
  user?: TnkUserProfile;
  error?: string;
}

export interface ContractResult {
  ok: boolean;
  apiAvailable: boolean;
  contract?: InventoryContract;
  unauthorized?: boolean;
  status?: number;
  error?: string;
}

export interface ContractsListResult {
  ok: boolean;
  apiAvailable: boolean;
  contracts?: InventoryContract[];
  unauthorized?: boolean;
  error?: string;
}

export async function checkInventoryServerStatus(): Promise<{ apiAvailable: boolean; configured: boolean }> {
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

export async function setupPrimaryAdmin(name: string, email: string, password: string): Promise<AuthSessionResult> {
  try {
    const res = await fetch('/api/admin.php?action=setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
    if (!res.ok || !data.ok || typeof data.token !== 'string') {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Erro ao configurar administrador.',
      };
    }
    return {
      ok: true,
      apiAvailable: true,
      token: data.token,
      user: data.user as TnkUserProfile | undefined,
    };
  } catch {
    return { ok: false, apiAvailable: false, error: 'Falha de conexão com o servidor.' };
  }
}

export async function loginInventoryUser(email: string, password: string): Promise<AuthSessionResult> {
  try {
    const res = await fetch('/api/admin.php?action=login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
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
      user: data.user as TnkUserProfile | undefined,
    };
  } catch {
    return { ok: false, apiAvailable: false, error: 'Falha de conexão com o servidor.' };
  }
}

export async function fetchTeamUsers(token: string): Promise<{ ok: boolean; users?: TnkUserProfile[]; currentUserId?: string; error?: string }> {
  try {
    const res = await fetch('/api/admin.php?action=users', { headers: authHeaders(token, false), cache: 'no-store' });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor indisponível.' };
    if (!res.ok || !data.ok || !Array.isArray(data.users)) {
      return { ok: false, error: typeof data.error === 'string' ? data.error : 'Erro ao listar equipe.' };
    }
    return {
      ok: true,
      users: data.users as TnkUserProfile[],
      currentUserId: typeof data.currentUserId === 'string' ? data.currentUserId : undefined,
    };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}

export async function createTeamUser(
  token: string,
  payload: { name: string; email: string; password: string; role: TnkRole; permissions: StaffPermissions }
): Promise<{ ok: boolean; user?: TnkUserProfile; error?: string }> {
  try {
    const res = await fetch('/api/admin.php?action=create_user', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor indisponível.' };
    if (!res.ok || !data.ok) {
      return { ok: false, error: typeof data.error === 'string' ? data.error : 'Erro ao cadastrar usuário.' };
    }
    return { ok: true, user: data.user as TnkUserProfile };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}

export async function updateTeamUser(
  token: string,
  payload: { id: string; name?: string; role?: TnkRole; active?: boolean; permissions?: StaffPermissions; password?: string }
): Promise<{ ok: boolean; user?: TnkUserProfile; error?: string }> {
  try {
    const res = await fetch('/api/admin.php?action=update_user', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor indisponível.' };
    if (!res.ok || !data.ok) {
      return { ok: false, error: typeof data.error === 'string' ? data.error : 'Erro ao atualizar usuário.' };
    }
    return { ok: true, user: data.user as TnkUserProfile };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}

export async function deleteTeamUser(token: string, id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/admin.php?action=delete_user', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ id }),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor indisponível.' };
    if (!res.ok || !data.ok) {
      return { ok: false, error: typeof data.error === 'string' ? data.error : 'Erro ao remover usuário.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}

/* ========================= CONTRACTS ========================= */

export async function fetchAllContracts(token: string): Promise<ContractsListResult> {
  try {
    const res = await fetch('/api/inventory_contracts.php', {
      headers: authHeaders(token, false),
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
    if (res.status === 401) return { ok: false, apiAvailable: true, unauthorized: true, error: 'Sessão expirada.' };
    if (!res.ok || !data.ok || !Array.isArray(data.contracts)) {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Não foi possível carregar os contratos.',
      };
    }
    return { ok: true, apiAvailable: true, contracts: data.contracts as InventoryContract[] };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão com o servidor.' };
  }
}

export async function fetchContractById(token: string, id: string): Promise<ContractResult> {
  try {
    const res = await fetch(`/api/inventory_contracts.php?id=${encodeURIComponent(id)}`, {
      headers: authHeaders(token, false),
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor indisponível.' };
    if (res.status === 401) return { ok: false, apiAvailable: true, unauthorized: true };
    if (!res.ok || !data.ok || !data.contract) {
      return {
        ok: false,
        apiAvailable: true,
        status: res.status,
        error: typeof data.error === 'string' ? data.error : 'Contrato não encontrado.',
      };
    }
    return { ok: true, apiAvailable: true, contract: data.contract as InventoryContract };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão.' };
  }
}

async function postContractAction(
  token: string,
  action: string,
  body: Record<string, unknown>
): Promise<ContractResult> {
  try {
    const res = await fetch(`/api/inventory_contracts.php?action=${encodeURIComponent(action)}`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(body),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
    if (res.status === 401) return { ok: false, apiAvailable: true, unauthorized: true };
    if (!res.ok || !data.ok || !data.contract) {
      return {
        ok: false,
        apiAvailable: true,
        status: res.status,
        error: typeof data.error === 'string' ? data.error : 'Erro ao executar operação.',
      };
    }
    return { ok: true, apiAvailable: true, contract: data.contract as InventoryContract };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão com o servidor.' };
  }
}

export function createContract(
  token: string,
  payload: {
    clientName: string;
    contractNumber: string;
    clientWhatsapp: string;
    originCity: string;
    originAddress: string;
    destinationCity: string;
    destinationAddress: string;
    collectionDate: string;
    expectedDeliveryDate: string;
    notes: string;
  }
): Promise<ContractResult> {
  return postContractAction(token, 'create', payload);
}

export function updateContractDetails(
  token: string,
  payload: {
    id: string;
    clientName: string;
    contractNumber: string;
    clientWhatsapp: string;
    originCity: string;
    originAddress: string;
    destinationCity: string;
    destinationAddress: string;
    collectionDate: string;
    expectedDeliveryDate: string;
    notes: string;
  }
): Promise<ContractResult> {
  return postContractAction(token, 'update_contract', payload);
}

export function upsertContractItem(
  token: string,
  contractId: string,
  item: Pick<ContractItemGroup, 'description' | 'category' | 'quantity' | 'conditionNote' | 'notes' | 'photoIds'> & { id?: string }
): Promise<ContractResult> {
  return postContractAction(token, 'upsert_item', { contractId, item });
}

export function deleteContractItem(token: string, contractId: string, itemId: string): Promise<ContractResult> {
  return postContractAction(token, 'delete_item', { contractId, itemId });
}

export function toggleUnitCollected(
  token: string,
  contractId: string,
  itemId: string,
  unitId: string,
  collected: boolean
): Promise<ContractResult> {
  return postContractAction(token, 'toggle_unit_collected', { contractId, itemId, unitId, collected });
}

export function generateContractClientLink(token: string, contractId: string, regenerate = false): Promise<ContractResult> {
  return postContractAction(token, 'generate_link', { contractId, regenerate });
}

export function setContractStatus(token: string, contractId: string, status: ContractStatus): Promise<ContractResult> {
  return postContractAction(token, 'set_status', { contractId, status });
}

export function releaseContractDelivery(token: string, contractId: string): Promise<ContractResult> {
  return postContractAction(token, 'release_delivery', { contractId });
}

export function addStaffOccurrence(
  token: string,
  contractId: string,
  payload: { type: OccurrenceType; itemId?: string; unitId?: string; description: string; photoIds: string[] }
): Promise<ContractResult> {
  return postContractAction(token, 'staff_occurrence', { contractId, ...payload });
}

export function updateOccurrenceStatus(
  token: string,
  contractId: string,
  occurrenceId: string,
  status: OccurrenceStatus,
  resolutionNote: string
): Promise<ContractResult> {
  return postContractAction(token, 'update_occurrence', { contractId, occurrenceId, status, resolutionNote });
}

export function reopenContract(token: string, contractId: string): Promise<ContractResult> {
  return postContractAction(token, 'reopen', { contractId });
}

/* ========================= PUBLIC CLIENT (TOKEN-SCOPED) ========================= */

export async function fetchClientContractByToken(clientToken: string): Promise<ContractResult> {
  try {
    const res = await fetch(`/api/inventory_contracts.php?token=${encodeURIComponent(clientToken)}`, {
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
    if (!res.ok || !data.ok || !data.contract) {
      return {
        ok: false,
        apiAvailable: true,
        status: res.status,
        error: typeof data.error === 'string' ? data.error : 'Link inválido ou contrato não encontrado.',
      };
    }
    return { ok: true, apiAvailable: true, contract: data.contract as InventoryContract };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão ao buscar seu inventário.' };
  }
}

async function postClientAction(action: string, body: Record<string, unknown>): Promise<ContractResult> {
  try {
    const res = await fetch(`/api/inventory_contracts.php?action=${encodeURIComponent(action)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
    if (!res.ok || !data.ok || !data.contract) {
      return {
        ok: false,
        apiAvailable: true,
        status: res.status,
        error: typeof data.error === 'string' ? data.error : 'Operação não permitida.',
      };
    }
    return { ok: true, apiAvailable: true, contract: data.contract as InventoryContract };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão com o servidor.' };
  }
}

export function clientConfirmUnitReceived(
  clientToken: string,
  itemId: string,
  unitId: string,
  received: boolean
): Promise<ContractResult> {
  return postClientAction('confirm_unit', { token: clientToken, itemId, unitId, received });
}

export function clientReportOccurrence(
  clientToken: string,
  payload: { type: OccurrenceType; itemId?: string; unitId?: string; description: string; photoIds: string[] }
): Promise<ContractResult> {
  return postClientAction('client_occurrence', { token: clientToken, ...payload });
}

export function clientFinalizeContract(clientToken: string, confirmedByName: string): Promise<ContractResult> {
  return postClientAction('finalize_client', { token: clientToken, confirmedByName });
}

/* ========================= PHOTO STORAGE ========================= */

export async function uploadInventoryPhoto(
  file: File,
  auth: { bearerToken?: string; contractId?: string; clientToken?: string }
): Promise<{ ok: boolean; photoId?: string; error?: string }> {
  const form = new FormData();
  form.append('photo', file, file.name);
  if (auth.contractId) form.append('contractId', auth.contractId);
  if (auth.clientToken) form.append('clientToken', auth.clientToken);

  const headers: Record<string, string> = {};
  if (auth.bearerToken) {
    headers.Authorization = `Bearer ${auth.bearerToken}`;
    headers['X-Admin-Token'] = auth.bearerToken;
  }

  try {
    const res = await fetch('/api/inventory_photo.php', {
      method: 'POST',
      headers,
      body: form,
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Upload requer servidor PHP ativo na Hostinger.' };
    if (!res.ok || !data.ok || typeof data.photoId !== 'string') {
      return { ok: false, error: typeof data.error === 'string' ? data.error : 'Falha ao enviar fotografia.' };
    }
    return { ok: true, photoId: data.photoId };
  } catch {
    return { ok: false, error: 'Falha de conexão ao enviar fotografia.' };
  }
}

export async function fetchProtectedPhotoBlobUrl(
  photoId: string,
  auth: { bearerToken?: string; clientToken?: string }
): Promise<string | null> {
  const url = auth.clientToken
    ? `/api/inventory_photo.php?id=${encodeURIComponent(photoId)}&token=${encodeURIComponent(auth.clientToken)}`
    : `/api/inventory_photo.php?id=${encodeURIComponent(photoId)}`;
  const headers: Record<string, string> = {};
  if (auth.bearerToken) {
    headers.Authorization = `Bearer ${auth.bearerToken}`;
    headers['X-Admin-Token'] = auth.bearerToken;
  }
  try {
    const res = await fetch(url, { headers });
    if (!res.ok) return null;
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
