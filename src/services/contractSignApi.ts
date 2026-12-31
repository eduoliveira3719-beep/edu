import { ContractClauseSection, SignableContractRecord } from '../types';

const API_BASE = '/api/contract_sign.php';

export interface SignableFetchResult {
  ok: boolean;
  record?: SignableContractRecord;
  error?: string;
  notFound?: boolean;
  apiUnavailable?: boolean;
}

export interface SignableListResult {
  ok: boolean;
  records?: SignableContractRecord[];
  error?: string;
  unauthorized?: boolean;
  apiUnavailable?: boolean;
}

export interface CreateSignLinkResult {
  ok: boolean;
  record?: SignableContractRecord;
  reused?: boolean;
  error?: string;
  unauthorized?: boolean;
  apiUnavailable?: boolean;
}

export interface SubmitSignatureResult {
  ok: boolean;
  record?: SignableContractRecord;
  error?: string;
  conflict?: boolean;
  apiUnavailable?: boolean;
}

async function safeParseJson(res: Response): Promise<Record<string, unknown> | null> {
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

export async function fetchSignableContractByToken(
  publicToken: string
): Promise<SignableFetchResult> {
  try {
    const res = await fetch(`${API_BASE}?token=${encodeURIComponent(publicToken)}`, {
      cache: 'no-store',
    });
    const data = await safeParseJson(res);
    if (!data) {
      return { ok: false, apiUnavailable: true, error: 'Servidor PHP indisponível neste ambiente.' };
    }
    if (res.status === 404) {
      return {
        ok: false,
        notFound: true,
        error: String(data.error || 'Link de assinatura não encontrado.'),
      };
    }
    if (!res.ok || !data.ok || !data.record) {
      return { ok: false, error: String(data.error || 'Erro ao carregar contrato.') };
    }
    return { ok: true, record: data.record as SignableContractRecord };
  } catch {
    return { ok: false, apiUnavailable: true, error: 'Não foi possível conectar ao servidor.' };
  }
}

export async function submitContractSignature(payload: {
  token: string;
  cpfConfirmation: string;
  acceptedTerms: boolean;
  signatureDataUrl: string;
}): Promise<SubmitSignatureResult> {
  try {
    const res = await fetch(`${API_BASE}?action=sign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!data) {
      return { ok: false, apiUnavailable: true, error: 'Servidor PHP indisponível neste ambiente.' };
    }
    if (res.status === 409) {
      return {
        ok: false,
        conflict: true,
        record: data.record as SignableContractRecord | undefined,
        error: String(data.error || 'Este contrato já foi assinado.'),
      };
    }
    if (!res.ok || !data.ok || !data.record) {
      return { ok: false, error: String(data.error || 'Erro ao registrar assinatura.') };
    }
    return { ok: true, record: data.record as SignableContractRecord };
  } catch {
    return { ok: false, apiUnavailable: true, error: 'Erro de conexão ao registrar assinatura.' };
  }
}

export async function fetchAllSignableContracts(authToken: string): Promise<SignableListResult> {
  try {
    const res = await fetch(API_BASE, {
      headers: { Authorization: `Bearer ${authToken}` },
      cache: 'no-store',
    });
    const data = await safeParseJson(res);
    if (!data) {
      return { ok: false, apiUnavailable: true, error: 'Endpoint contract_sign.php indisponível.' };
    }
    if (res.status === 401) {
      return { ok: false, unauthorized: true, error: 'Sessão expirada.' };
    }
    if (!res.ok || !data.ok || !Array.isArray(data.records)) {
      return { ok: false, error: String(data.error || 'Erro ao buscar links de assinatura.') };
    }
    return { ok: true, records: data.records as SignableContractRecord[] };
  } catch {
    return { ok: false, apiUnavailable: true, error: 'Erro de conexão.' };
  }
}

export async function createSignableContractLink(
  authToken: string,
  payload: {
    intakeId: string;
    contractNumber?: string;
    totalValue?: number | null;
    customClauses?: ContractClauseSection[] | null;
    customNotes?: string | null;
    forceNew?: boolean;
  }
): Promise<CreateSignLinkResult> {
  try {
    const res = await fetch(`${API_BASE}?action=create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!data) {
      return {
        ok: false,
        apiUnavailable: true,
        error: 'Envie os arquivos _common.php e contract_sign.php para public_html/api/ na Hostinger.',
      };
    }
    if (res.status === 401) {
      return { ok: false, unauthorized: true, error: 'Sessão expirada.' };
    }
    if (!res.ok || !data.ok || !data.record) {
      return { ok: false, error: String(data.error || 'Erro ao gerar link de assinatura.') };
    }
    return {
      ok: true,
      record: data.record as SignableContractRecord,
      reused: Boolean(data.reused),
    };
  } catch {
    return { ok: false, apiUnavailable: true, error: 'Erro de conexão ao gerar link.' };
  }
}

export async function updateSignableContractClauses(
  authToken: string,
  payload: {
    id: string;
    customClauses: ContractClauseSection[] | null;
    customNotes: string | null;
    contractNumber?: string;
    totalValue?: number | null;
  }
): Promise<CreateSignLinkResult> {
  try {
    const res = await fetch(`${API_BASE}?action=update_clauses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await safeParseJson(res);
    if (!data) {
      return {
        ok: false,
        apiUnavailable: true,
        error: 'Envie o arquivo contract_sign.php atualizado para public_html/api/ na Hostinger.',
      };
    }
    if (res.status === 401) {
      return { ok: false, unauthorized: true, error: 'Sessão expirada.' };
    }
    if (!res.ok || !data.ok || !data.record) {
      return { ok: false, error: String(data.error || 'Erro ao salvar ajustes das cláusulas.') };
    }
    return { ok: true, record: data.record as SignableContractRecord };
  } catch {
    return { ok: false, apiUnavailable: true, error: 'Erro de conexão ao salvar ajustes.' };
  }
}

export async function deleteSignableContract(
  authToken: string,
  id: string
): Promise<{ ok: boolean; unauthorized?: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}?action=delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ id }),
    });
    const data = await safeParseJson(res);
    if (!data) {
      return { ok: false, error: 'Servidor PHP indisponível.' };
    }
    if (res.status === 401) {
      return { ok: false, unauthorized: true };
    }
    if (!res.ok || !data.ok) {
      return { ok: false, error: String(data.error || 'Erro ao excluir link.') };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Erro de conexão.' };
  }
}
