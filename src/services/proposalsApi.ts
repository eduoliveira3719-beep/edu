import { MovingProposal, ProposalAddonItem, ProposalSelectionEntry } from '../types';

async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return null;
  try {
    const data = await res.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function authHeaders(token: string, json = true): HeadersInit {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

export interface ProposalPayload {
  id?: string;
  clientName: string;
  clientWhatsapp: string;
  originCity: string;
  destinationCity: string;
  moveType: 'Exclusiva' | 'Compartilhada';
  estimatedDate: string;
  estimatedDateTbd: boolean;
  validityDays: number;
  basePrice: number;
  baseSummary: string;
  notes: string;
  addons: ProposalAddonItem[];
}

export async function fetchProposalByToken(
  publicToken: string
): Promise<{ ok: boolean; apiAvailable: boolean; proposal?: MovingProposal; error?: string }> {
  try {
    const res = await fetch(`/api/proposals.php?token=${encodeURIComponent(publicToken)}`, {
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
    }
    if (!res.ok || !data.ok || !data.proposal) {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Proposta não encontrada.',
      };
    }
    return { ok: true, apiAvailable: true, proposal: data.proposal as MovingProposal };
  } catch {
    return { ok: false, apiAvailable: false, error: 'Falha de conexão com o servidor.' };
  }
}

export async function acceptProposalByToken(
  publicToken: string,
  selections: ProposalSelectionEntry[],
  notes: string
): Promise<{ ok: boolean; apiAvailable: boolean; proposal?: MovingProposal; error?: string }> {
  try {
    const res = await fetch('/api/proposals.php?action=accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: publicToken, selections, notes }),
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return { ok: false, apiAvailable: false, error: 'Servidor indisponível.' };
    }
    if (!res.ok || !data.ok || !data.proposal) {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Não foi possível confirmar sua escolha.',
      };
    }
    return { ok: true, apiAvailable: true, proposal: data.proposal as MovingProposal };
  } catch {
    return { ok: false, apiAvailable: false, error: 'Falha de conexão.' };
  }
}

export async function fetchAllProposals(
  token: string
): Promise<{ ok: boolean; apiAvailable: boolean; unauthorized?: boolean; proposals?: MovingProposal[]; error?: string }> {
  try {
    const res = await fetch('/api/proposals.php', {
      headers: authHeaders(token, false),
      cache: 'no-store',
    });
    const data = await parseJsonSafe(res);
    if (!data) {
      return { ok: false, apiAvailable: false, error: 'Servidor PHP indisponível neste ambiente.' };
    }
    if (res.status === 401) {
      return { ok: false, apiAvailable: true, unauthorized: true, error: 'Sessão expirada.' };
    }
    if (!res.ok || !data.ok || !Array.isArray(data.proposals)) {
      return {
        ok: false,
        apiAvailable: true,
        error: typeof data.error === 'string' ? data.error : 'Erro ao carregar propostas.',
      };
    }
    return { ok: true, apiAvailable: true, proposals: data.proposals as MovingProposal[] };
  } catch {
    return { ok: false, apiAvailable: false, error: 'Falha de conexão com o servidor.' };
  }
}

export async function saveProposal(
  token: string,
  payload: ProposalPayload
): Promise<{ ok: boolean; unauthorized?: boolean; proposal?: MovingProposal; error?: string }> {
  const action = payload.id ? 'update' : 'create';
  try {
    const res = await fetch(`/api/proposals.php?action=${action}`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor PHP indisponível neste ambiente.' };
    if (res.status === 401) return { ok: false, unauthorized: true, error: 'Sessão expirada.' };
    if (!res.ok || !data.ok || !data.proposal) {
      return {
        ok: false,
        error: typeof data.error === 'string' ? data.error : 'Erro ao salvar proposta.',
      };
    }
    return { ok: true, proposal: data.proposal as MovingProposal };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}

export async function deleteProposal(
  token: string,
  id: string
): Promise<{ ok: boolean; unauthorized?: boolean; error?: string }> {
  try {
    const res = await fetch('/api/proposals.php?action=delete', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ id }),
    });
    const data = await parseJsonSafe(res);
    if (!data) return { ok: false, error: 'Servidor PHP indisponível.' };
    if (res.status === 401) return { ok: false, unauthorized: true, error: 'Sessão expirada.' };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: typeof data.error === 'string' ? data.error : 'Erro ao excluir proposta.',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Falha de conexão.' };
  }
}
