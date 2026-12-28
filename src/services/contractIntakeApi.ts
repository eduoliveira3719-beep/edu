import {
  ContractIntake,
  ContractIntakeAddress,
  ContractIntakePaymentMethod,
  ContractIntakeStatus,
} from '../types';

async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.toLowerCase().includes('application/json')) return null;
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function authHeaders(token: string, json = true): Record<string, string> {
  const h: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'X-Admin-Token': token,
  };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

export interface SubmitContractIntakePayload {
  clientName: string;
  clientCpf: string;
  clientWhatsapp: string;
  clientEmail: string;
  witnessName: string;
  witnessCpf: string;
  sameAddressAsCollection: boolean;
  residentialAddress: string;
  collection: ContractIntakeAddress;
  collectionDate: string;
  delivery: ContractIntakeAddress;
  deliveryDate: string;
  deliveryDateTbd: boolean;
  moveType: 'Exclusiva' | 'Compartilhada';
  itemsList: string;
  disassemblyItems: string;
  agreedTotalValue: number | null;
  paymentMethod: ContractIntakePaymentMethod;
  generalNotes: string;
  lgpdAccepted: boolean;
}

export async function submitContractIntake(
  payload: SubmitContractIntakePayload
): Promise<{
  ok: boolean;
  apiAvailable: boolean;
  id?: string;
  protocol?: string;
  createdAt?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/contract_intake.php?action=submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return {
        ok: false,
        apiAvailable: false,
        error: 'O servidor PHP da Hostinger não está disponível neste ambiente.',
      };
    }
    if (!res.ok || !data.ok || typeof data.protocol !== 'string') {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Não foi possível enviar os dados.',
      };
    }
    return {
      ok: true,
      apiAvailable: true,
      id: typeof data.id === 'string' ? data.id : undefined,
      protocol: data.protocol,
      createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
    };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão com o servidor.' };
  }
}

export async function fetchContractIntakes(
  token: string
): Promise<{
  ok: boolean;
  apiAvailable: boolean;
  unauthorized?: boolean;
  intakes?: ContractIntake[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/contract_intake.php', {
      headers: authHeaders(token, false),
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível.' };
    if (res.status === 401) return { ok: false, apiAvailable: true, unauthorized: true };
    if (!res.ok || !data.ok || !Array.isArray(data.intakes)) {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Erro ao carregar fechamentos.',
      };
    }
    return { ok: true, apiAvailable: true, intakes: data.intakes as ContractIntake[] };
  } catch {
    return { ok: false, apiAvailable: true, error: 'Falha de conexão com o servidor.' };
  }
}

export async function updateContractIntake(
  token: string,
  payload: {
    id: string;
    status?: ContractIntakeStatus;
    contractNumber?: string;
    agreedTotalValue?: number | null;
    itemsList?: string;
    disassemblyItems?: string;
    linkedInventoryId?: string;
  }
): Promise<{
  ok: boolean;
  unauthorized?: boolean;
  intake?: ContractIntake;
  error?: string;
}> {
  try {
    const res = await fetch('/api/contract_intake.php?action=update', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor indisponível.' };
    if (res.status === 401) return { ok: false, unauthorized: true };
    if (!res.ok || !data.ok || !data.intake) {
      return {
        ok: false,
        error: typeof data.error === 'string' ? data.error : 'Erro ao atualizar fechamento.',
      };
    }
    return { ok: true, intake: data.intake as ContractIntake };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}

export async function deleteContractIntake(
  token: string,
  id: string
): Promise<{ ok: boolean; unauthorized?: boolean; error?: string }> {
  try {
    const res = await fetch('/api/contract_intake.php?action=delete', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ id }),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor indisponível.' };
    if (res.status === 401) return { ok: false, unauthorized: true };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: typeof data.error === 'string' ? data.error : 'Erro ao remover registro.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}
