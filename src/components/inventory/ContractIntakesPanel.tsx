import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Check,
  MessageCircle,
  RefreshCw,
  Search,
  FileDown,
  ClipboardCopy,
  Trash2,
  FolderPlus,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import { ContractIntake, ContractIntakeStatus, TnkUserProfile } from '../../types';
import {
  buildClosingWhatsAppInviteUrl,
  buildContractClosingUrl,
  buildContractDraftText,
  computePaymentSplit,
  describePropertyAccess,
  formatAddressLine,
  formatCurrencyBrl,
  formatShortDatePtBr,
  getIntakeStatusLabel,
  getMoveTypeLabel,
  parseBrlAmount,
  suggestContractNumber,
} from '../../utils/contractIntake';
import { generateTnkContractPdf } from '../../utils/contractPdf';
import {
  deleteContractIntake,
  fetchContractIntakes,
  updateContractIntake,
} from '../../services/contractIntakeApi';

interface ContractIntakesPanelProps {
  token: string;
  currentUser: TnkUserProfile;
  onUnauthorized: () => void;
  onCreateInventoryFromIntake: (intake: ContractIntake) => void;
}

export const ContractIntakesPanel: React.FC<ContractIntakesPanelProps> = ({
  token,
  currentUser,
  onUnauthorized,
  onCreateInventoryFromIntake,
}) => {
  const [intakes, setIntakes] = useState<ContractIntake[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedDraftId, setCopiedDraftId] = useState<string | null>(null);

  // Per-item editable contract number / agreed value
  const [draftNumbers, setDraftNumbers] = useState<Record<string, string>>({});
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const closingUrl = useMemo(
    () => buildContractClosingUrl(typeof window !== 'undefined' ? window.location.origin : 'https://tnktransporteselogistica.com.br'),
    []
  );

  const loadIntakes = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await fetchContractIntakes(token);
    setLoading(false);
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.intakes) {
      setError(res.error || 'Erro ao carregar fechamentos.');
      return;
    }
    setIntakes(res.intakes);
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadIntakes();
  }, [loadIntakes]);

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const handleCopyClosingLink = async () => {
    try {
      await navigator.clipboard.writeText(closingUrl);
      setCopiedLink(true);
      showTempFeedback('Link de fechamento copiado! Envie para o cliente.');
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setError(`Copie manualmente: ${closingUrl}`);
    }
  };

  const handleCopyDraft = async (intake: ContractIntake) => {
    const number = draftNumbers[intake.id] ?? intake.contractNumber ?? suggestContractNumber(intake.protocol, intake.createdAt);
    const valOverride = draftValues[intake.id] !== undefined ? parseBrlAmount(draftValues[intake.id]) : intake.agreedTotalValue;
    const text = buildContractDraftText({ ...intake, agreedTotalValue: valOverride }, number);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDraftId(intake.id);
      showTempFeedback('Texto pronto para o contrato copiado!');
      window.setTimeout(() => setCopiedDraftId(null), 2500);
    } catch {
      setError('Não foi possível copiar automaticamente neste navegador.');
    }
  };

  const handleGeneratePdf = async (intake: ContractIntake) => {
    const number = (draftNumbers[intake.id] ?? intake.contractNumber ?? suggestContractNumber(intake.protocol, intake.createdAt)).trim();
    const rawVal = draftValues[intake.id];
    const totalValue = rawVal !== undefined ? parseBrlAmount(rawVal) : intake.agreedTotalValue;

    setBusyId(intake.id);
    setError('');
    try {
      await generateTnkContractPdf(intake, { contractNumber: number, totalValue });
      const upd = await updateContractIntake(token, {
        id: intake.id,
        status: intake.status === 'pendente' ? 'contrato_gerado' : intake.status,
        contractNumber: number,
        agreedTotalValue: totalValue,
      });
      if (upd.ok && upd.intake) {
        setIntakes((prev) => prev.map((x) => (x.id === intake.id ? upd.intake! : x)));
      }
      showTempFeedback(`Contrato PDF Nº ${number} gerado!`);
    } catch {
      setError('Erro ao gerar o contrato em PDF.');
    } finally {
      setBusyId(null);
    }
  };

  const handleChangeStatus = async (intake: ContractIntake, nextStatus: ContractIntakeStatus) => {
    setBusyId(intake.id);
    const res = await updateContractIntake(token, { id: intake.id, status: nextStatus });
    setBusyId(null);
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.intake) {
      setError(res.error || 'Erro ao atualizar status.');
      return;
    }
    setIntakes((prev) => prev.map((x) => (x.id === intake.id ? res.intake! : x)));
  };

  const handleDelete = async (intake: ContractIntake) => {
    setBusyId(intake.id);
    const res = await deleteContractIntake(token, intake.id);
    setBusyId(null);
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok) {
      setError(res.error || 'Erro ao remover registro.');
      return;
    }
    setIntakes((prev) => prev.filter((x) => x.id !== intake.id));
    showTempFeedback('Fechamento removido.');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return intakes;
    return intakes.filter(
      (i) =>
        i.clientName.toLowerCase().includes(q) ||
        i.clientCpf.toLowerCase().includes(q) ||
        i.protocol.toLowerCase().includes(q) ||
        i.collection.cityState.toLowerCase().includes(q) ||
        i.delivery.cityState.toLowerCase().includes(q)
    );
  }, [intakes, search]);

  return (
    <div className="space-y-5">
      {/* Header & Share Link Bar */}
      <div className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-white">Fechamentos de Orçamento</h2>
          <p className="text-xs text-gray-400">
            Envie o link abaixo para o cliente preencher os dados do contrato. Tudo chega protegido aqui para gerar o PDF oficial.
          </p>
          <p className="text-xs font-mono text-[#ff6a00] break-all pt-1">{closingUrl}</p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyClosingLink()}
            className="min-h-[42px] px-4 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedLink ? 'Link Copiado' : 'Copiar Link'}</span>
          </button>
          <a
            href={buildClosingWhatsAppInviteUrl('', closingUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-4 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-black text-xs font-bold flex items-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Enviar no WhatsApp</span>
          </a>
          <a
            href="/fechar"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-200 text-xs font-semibold flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#ff6a00]" />
            <span>Abrir Página</span>
          </a>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
          {feedback}
        </div>
      )}

      {/* Search & Refresh */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, CPF, protocolo ou cidade..."
            className="w-full min-h-[42px] bg-[#14161f] border border-[#262a3a] rounded-xl pl-10 pr-4 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadIntakes()}
          disabled={loading}
          className="min-h-[42px] px-4 rounded-xl bg-[#14161f] hover:bg-[#1e2230] border border-[#262a3a] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#ff6a00] ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Intakes List */}
      {loading && intakes.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center text-sm text-gray-400">
          Carregando fechamentos...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center text-sm text-gray-400">
          {intakes.length === 0
            ? 'Nenhum cliente enviou os dados de fechamento ainda. Use o botão "Copiar Link" acima para enviar pelo WhatsApp.'
            : 'Nenhum registro encontrado para esta busca.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((intake) => {
            const expanded = expandedId === intake.id;
            const currentNumber =
              draftNumbers[intake.id] ??
              intake.contractNumber ??
              suggestContractNumber(intake.protocol, intake.createdAt);
            const currentValStr =
              draftValues[intake.id] !== undefined
                ? draftValues[intake.id]
                : intake.agreedTotalValue
                ? String(intake.agreedTotalValue.toFixed(2)).replace('.', ',')
                : '';
            const parsedVal = parseBrlAmount(currentValStr);
            const split = parsedVal ? computePaymentSplit(parsedVal) : null;

            return (
              <div
                key={intake.id}
                className="rounded-2xl bg-[#14161f] border border-[#262a3a] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : intake.id)}
                  className="w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#191c28] transition cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                      <span className="font-mono font-semibold text-[#ff6a00]">{intake.protocol}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-gray-200 font-medium">{getIntakeStatusLabel(intake.status)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getMoveTypeLabel(intake.moveType)}</span>
                    </div>
                    <h3 className="text-base font-bold text-white truncate">{intake.clientName}</h3>
                    <p className="text-xs text-gray-400">
                      {intake.collection.cityState} → {intake.delivery.cityState} · Coleta:{' '}
                      {formatShortDatePtBr(intake.collectionDate)}
                      {intake.agreedTotalValue ? ` · ${formatCurrencyBrl(intake.agreedTotalValue)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-gray-400 shrink-0">
                    <span className="text-xs font-semibold">{expanded ? 'Ocultar' : 'Ver dados'}</span>
                    {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {expanded && (
                  <div className="p-4 sm:p-5 border-t border-[#222636] bg-[#0f1118] space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5 text-gray-300">
                        <h4 className="font-bold text-white uppercase text-[11px] tracking-wide">Contratante</h4>
                        <p><strong className="text-gray-400">Nome:</strong> {intake.clientName}</p>
                        <p><strong className="text-gray-400">CPF:</strong> <span className="font-mono">{intake.clientCpf}</span></p>
                        <p><strong className="text-gray-400">WhatsApp:</strong> {intake.clientWhatsapp}</p>
                        {intake.clientEmail && <p><strong className="text-gray-400">E-mail:</strong> {intake.clientEmail}</p>}
                        {intake.witnessName && (
                          <p>
                            <strong className="text-gray-400">Testemunha:</strong> {intake.witnessName}
                            {intake.witnessCpf ? ` (${intake.witnessCpf})` : ''}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5 text-gray-300">
                        <h4 className="font-bold text-white uppercase text-[11px] tracking-wide">Coleta & Entrega</h4>
                        <p>
                          <strong className="text-gray-400">Coleta ({formatShortDatePtBr(intake.collectionDate)}):</strong>{' '}
                          {formatAddressLine(intake.collection)} — {describePropertyAccess(intake.collection)}
                        </p>
                        <p>
                          <strong className="text-gray-400">
                            Entrega ({intake.deliveryDateTbd ? 'a combinar' : formatShortDatePtBr(intake.deliveryDate)}):
                          </strong>{' '}
                          {formatAddressLine(intake.delivery)} — {describePropertyAccess(intake.delivery)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[#222636] text-gray-300">
                      <p><strong className="text-gray-400">Itens (Cláusula 1.1):</strong> {intake.itemsList}</p>
                      <p>
                        <strong className="text-gray-400">Desmontagem/Montagem (Cláusula 3.1):</strong>{' '}
                        {intake.disassemblyItems || 'Nenhum item informado.'}
                      </p>
                      {intake.generalNotes && (
                        <p><strong className="text-gray-400">Observações:</strong> {intake.generalNotes}</p>
                      )}
                    </div>

                    {/* Contract Generation Controls */}
                    <div className="p-4 rounded-xl bg-[#14161f] border border-[#262a3a] grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[11px] text-gray-400 block mb-1">Nº do Contrato</label>
                        <input
                          type="text"
                          value={currentNumber}
                          onChange={(e) => setDraftNumbers((p) => ({ ...p, [intake.id]: e.target.value }))}
                          className="w-full min-h-[40px] bg-[#0c0e14] border border-[#2a2f40] rounded-lg px-3 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-gray-400 block mb-1">Valor Total (R$)</label>
                        <input
                          type="text"
                          value={currentValStr}
                          onChange={(e) => setDraftValues((p) => ({ ...p, [intake.id]: e.target.value }))}
                          placeholder="Ex: 6400,00"
                          className="w-full min-h-[40px] bg-[#0c0e14] border border-[#2a2f40] rounded-lg px-3 text-xs font-mono text-white"
                        />
                        {split && (
                          <span className="text-[10px] text-gray-400 block mt-1 tabular-nums">
                            40%: {formatCurrencyBrl(split.deposit40)} · 60%: {formatCurrencyBrl(split.balance60)}
                          </span>
                        )}
                      </div>
                      <div>
                        <label className="text-[11px] text-gray-400 block mb-1">Status</label>
                        <select
                          value={intake.status}
                          disabled={busyId === intake.id}
                          onChange={(e) => void handleChangeStatus(intake, e.target.value as ContractIntakeStatus)}
                          className="w-full min-h-[40px] bg-[#0c0e14] border border-[#2a2f40] rounded-lg px-3 text-xs text-white"
                        >
                          <option value="pendente">Aguardando contrato</option>
                          <option value="contrato_gerado">Contrato gerado</option>
                          <option value="convertido">Convertido em inventário</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === intake.id}
                          onClick={() => void handleGeneratePdf(intake)}
                          className="min-h-[42px] px-4 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <FileDown className="w-4 h-4" />
                          <span>Gerar Contrato em PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyDraft(intake)}
                          className="min-h-[42px] px-4 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <ClipboardCopy className="w-4 h-4 text-[#ff6a00]" />
                          <span>{copiedDraftId === intake.id ? 'Texto Copiado' : 'Copiar Dados'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateInventoryFromIntake({
                            ...intake,
                            contractNumber: currentNumber,
                            agreedTotalValue: parsedVal,
                          })}
                          className="min-h-[42px] px-4 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <FolderPlus className="w-4 h-4 text-emerald-400" />
                          <span>Criar Inventário Digital</span>
                        </button>
                      </div>

                      {currentUser.role === 'admin' && (
                        <button
                          type="button"
                          disabled={busyId === intake.id}
                          onClick={() => void handleDelete(intake)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#1a1416] hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
