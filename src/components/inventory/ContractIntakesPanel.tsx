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
  PenLine,
  ShieldCheck,
  FileEdit,
} from 'lucide-react';
import {
  ContractClauseSection,
  ContractIntake,
  ContractIntakeStatus,
  SignableContractRecord,
  TnkUserProfile,
} from '../../types';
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
import {
  buildContractSignShareUrl,
  buildContractSignWhatsAppInviteUrl,
  formatDateTimeBrasilia,
} from '../../utils/contractSign';
import { generateTnkContractPdf } from '../../utils/contractPdf';
import {
  deleteContractIntake,
  fetchContractIntakes,
  updateContractIntake,
} from '../../services/contractIntakeApi';
import {
  createSignableContractLink,
  fetchAllSignableContracts,
  updateSignableContractClauses,
} from '../../services/contractSignApi';
import { ContractClausesEditorModal } from './ContractClausesEditorModal';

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
  const [signRecords, setSignRecords] = useState<SignableContractRecord[]>([]);
  const [signBusyId, setSignBusyId] = useState<string | null>(null);
  const [copiedSignId, setCopiedSignId] = useState<string | null>(null);
  const [editingClausesIntake, setEditingClausesIntake] = useState<ContractIntake | null>(null);
  const [savingClauses, setSavingClauses] = useState<boolean>(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://tnktransporteselogistica.com.br';

  const closingUrl = useMemo(
    () => buildContractClosingUrl(origin),
    [origin]
  );

  // Map latest signature record per intakeId (preferring signed over unsigned)
  const signByIntakeId = useMemo(() => {
    const map: Record<string, SignableContractRecord> = {};
    for (const rec of signRecords) {
      if (!rec.intakeId) continue;
      const existing = map[rec.intakeId];
      if (!existing) {
        map[rec.intakeId] = rec;
      } else if (existing.status !== 'assinado' && rec.status === 'assinado') {
        map[rec.intakeId] = rec;
      }
    }
    return map;
  }, [signRecords]);

  const loadIntakes = useCallback(async () => {
    setLoading(true);
    setError('');
    const [res, signRes] = await Promise.all([
      fetchContractIntakes(token),
      fetchAllSignableContracts(token),
    ]);
    setLoading(false);
    if (res.unauthorized || signRes.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.intakes) {
      setError(res.error || 'Erro ao carregar fechamentos.');
      return;
    }
    setIntakes(res.intakes);
    if (signRes.ok && signRes.records) {
      setSignRecords(signRes.records);
    }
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
    const linkedSign = signByIntakeId[intake.id];
    try {
      await generateTnkContractPdf(intake, {
        contractNumber: number,
        totalValue,
        customClauses: linkedSign?.customClauses ?? null,
        customNotes: linkedSign?.customNotes ?? null,
      });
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

  const handleCreateOrRefreshSignLink = async (intake: ContractIntake) => {
    const number = (
      draftNumbers[intake.id] ??
      intake.contractNumber ??
      suggestContractNumber(intake.protocol, intake.createdAt)
    ).trim();
    const rawVal = draftValues[intake.id];
    const totalValue = rawVal !== undefined ? parseBrlAmount(rawVal) : intake.agreedTotalValue;

    setSignBusyId(intake.id);
    setError('');
    const res = await createSignableContractLink(token, {
      intakeId: intake.id,
      contractNumber: number,
      totalValue,
    });
    setSignBusyId(null);

    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.record) {
      setError(res.error || 'Erro ao gerar link de assinatura.');
      return;
    }

    setSignRecords((prev) => {
      const rest = prev.filter((r) => r.id !== res.record!.id);
      return [res.record!, ...rest];
    });
    showTempFeedback(
      res.reused
        ? 'Link de assinatura atualizado com os dados atuais!'
        : 'Link de assinatura pronto! Copie ou envie no WhatsApp.'
    );
  };

  const handleCopySignLink = async (intakeId: string, signUrl: string) => {
    try {
      await navigator.clipboard.writeText(signUrl);
      setCopiedSignId(intakeId);
      showTempFeedback('Link de assinatura copiado!');
      window.setTimeout(() => setCopiedSignId(null), 2500);
    } catch {
      setError(`Copie manualmente: ${signUrl}`);
    }
  };

  const handleDownloadSignedPdf = async (record: SignableContractRecord) => {
    setSignBusyId(record.intakeId || record.id);
    try {
      await generateTnkContractPdf(record.intake, {
        contractNumber: record.contractNumber,
        totalValue: record.totalValue,
        signature: record.evidence ?? null,
        customClauses: record.customClauses ?? null,
        customNotes: record.customNotes ?? null,
      });
      showTempFeedback(`PDF assinado do Contrato Nº ${record.contractNumber} baixado!`);
    } catch {
      setError('Erro ao gerar o PDF assinado.');
    } finally {
      setSignBusyId(null);
    }
  };

  const handleSaveCustomClauses = async (
    intake: ContractIntake,
    payload: {
      customClauses: ContractClauseSection[] | null;
      customNotes: string | null;
    }
  ) => {
    const number = (
      draftNumbers[intake.id] ??
      intake.contractNumber ??
      suggestContractNumber(intake.protocol, intake.createdAt)
    ).trim();
    const rawVal = draftValues[intake.id];
    const totalValue = rawVal !== undefined ? parseBrlAmount(rawVal) : intake.agreedTotalValue;
    const existing = signByIntakeId[intake.id];

    setSavingClauses(true);
    setError('');

    const res = existing && existing.status !== 'assinado'
      ? await updateSignableContractClauses(token, {
          id: existing.id,
          customClauses: payload.customClauses,
          customNotes: payload.customNotes,
          contractNumber: number,
          totalValue,
        })
      : await createSignableContractLink(token, {
          intakeId: intake.id,
          contractNumber: number,
          totalValue,
          customClauses: payload.customClauses,
          customNotes: payload.customNotes,
        });

    setSavingClauses(false);

    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.record) {
      setError(res.error || 'Erro ao salvar ajustes das cláusulas.');
      return;
    }

    setSignRecords((prev) => {
      const rest = prev.filter((r) => r.id !== res.record!.id);
      return [res.record!, ...rest];
    });
    setEditingClausesIntake(null);
    showTempFeedback(
      payload.customClauses || payload.customNotes !== null
        ? 'Cláusulas personalizadas salvas no link de assinatura!'
        : 'Contrato restaurado para o texto padrão TNK.'
    );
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
          <a
            href="/assinar/exemplo"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-200 text-xs font-semibold flex items-center gap-1.5"
          >
            <PenLine className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ver Assinatura</span>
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
            const signRecord = signByIntakeId[intake.id];
            const signUrl = signRecord
              ? buildContractSignShareUrl(origin, signRecord.publicToken)
              : '';
            const isSigned = signRecord?.status === 'assinado' && Boolean(signRecord.evidence);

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
                      {isSigned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400 font-bold">Assinado eletronicamente</span>
                        </>
                      )}
                      {signRecord && !isSigned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300 font-semibold">Aguardando assinatura</span>
                        </>
                      )}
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

                    {/* Electronic Signature via WhatsApp */}
                    <div
                      className={`p-4 rounded-xl border space-y-3 ${
                        isSigned
                          ? 'bg-[#0e1f17] border-emerald-500/35'
                          : 'bg-[#14161f] border-[#262a3a]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <ShieldCheck
                            className={`w-4 h-4 ${
                              isSigned ? 'text-emerald-400' : 'text-[#ff6a00]'
                            }`}
                          />
                          <h4 className="font-bold text-white text-xs">
                            Assinatura pelo WhatsApp (sem certificado digital)
                          </h4>
                          {((signRecord?.customClauses && signRecord.customClauses.length > 0) ||
                            (signRecord?.customNotes && signRecord.customNotes.trim().length > 0)) && (
                            <span className="text-[10px] font-bold text-amber-300">
                              · Cláusulas ajustadas
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-bold ${
                            isSigned
                              ? 'text-emerald-300'
                              : signRecord
                              ? 'text-amber-300'
                              : 'text-gray-400'
                          }`}
                        >
                          {isSigned
                            ? 'Assinado eletronicamente'
                            : signRecord
                            ? 'Aguardando assinatura'
                            : 'Link ainda não gerado'}
                        </span>
                      </div>

                      {!signRecord && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <p className="text-[11px] text-gray-400 leading-relaxed">
                            Gere um link exclusivo para o cliente ler o contrato e assinar com o dedo na tela do celular. Confira o Nº do contrato e o valor total acima antes de gerar.
                          </p>
                          <div className="flex flex-wrap gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setEditingClausesIntake(intake)}
                              className="min-h-[40px] px-3.5 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <FileEdit className="w-3.5 h-3.5 text-[#ff6a00]" />
                              <span>Ajustar cláusulas</span>
                            </button>
                            <button
                              type="button"
                              disabled={signBusyId === intake.id}
                              onClick={() => void handleCreateOrRefreshSignLink(intake)}
                              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <PenLine className="w-3.5 h-3.5" />
                              <span>
                                {signBusyId === intake.id
                                  ? 'Gerando...'
                                  : 'Gerar Link para Assinatura'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}

                      {signRecord && !isSigned && (
                        <div className="space-y-2.5">
                          <p className="text-[11px] font-mono text-[#ff6a00] break-all">
                            {signUrl}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCopySignLink(intake.id, signUrl)}
                              className="min-h-[38px] px-3.5 rounded-lg bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              {copiedSignId === intake.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {copiedSignId === intake.id ? 'Copiado' : 'Copiar Link'}
                              </span>
                            </button>
                            <a
                              href={buildContractSignWhatsAppInviteUrl(signRecord, signUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3.5 rounded-lg bg-[#25d366] hover:bg-[#1fb858] text-black text-xs font-bold flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Enviar no WhatsApp</span>
                            </a>
                            <a
                              href={signUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3.5 rounded-lg bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-200 text-xs font-semibold flex items-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-[#ff6a00]" />
                              <span>Abrir como Cliente</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setEditingClausesIntake(intake)}
                              className="min-h-[38px] px-3 rounded-lg bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <FileEdit className="w-3.5 h-3.5 text-[#ff6a00]" />
                              <span>Ajustar cláusulas</span>
                            </button>
                            <button
                              type="button"
                              disabled={signBusyId === intake.id}
                              onClick={() => void handleCreateOrRefreshSignLink(intake)}
                              className="min-h-[38px] px-3 rounded-lg bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-300 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Atualizar valor/nº no link
                            </button>
                          </div>
                        </div>
                      )}

                      {isSigned && signRecord.evidence && (
                        <div className="space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            <div className="bg-white rounded-lg p-2 inline-flex items-center justify-center border border-emerald-200 shrink-0 self-start">
                              <img
                                src={signRecord.evidence.signatureDataUrl}
                                alt={`Assinatura de ${signRecord.evidence.signerName}`}
                                className="h-12 w-auto object-contain"
                              />
                            </div>
                            <div className="space-y-1 text-[11px] text-emerald-100/90">
                              <p>
                                <strong>Assinante:</strong> {signRecord.evidence.signerName} ({signRecord.evidence.signerCpf})
                              </p>
                              <p>
                                <strong>Data/hora:</strong> {formatDateTimeBrasilia(signRecord.evidence.signedAt)}
                              </p>
                              <p>
                                <strong>Código verificador:</strong>{' '}
                                <span className="font-mono font-bold text-white">
                                  {signRecord.evidence.verificationCode}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={signBusyId === intake.id}
                              onClick={() => void handleDownloadSignedPdf(signRecord)}
                              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              <FileDown className="w-4 h-4" />
                              <span>Baixar Contrato Assinado (PDF)</span>
                            </button>
                            <a
                              href={signUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[40px] px-3.5 rounded-xl bg-[#13291f] hover:bg-[#1a382b] border border-emerald-500/35 text-emerald-200 text-xs font-semibold flex items-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Ver Comprovante</span>
                            </a>
                          </div>
                        </div>
                      )}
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

      {editingClausesIntake && (() => {
        const linked = signByIntakeId[editingClausesIntake.id];
        const number = (
          draftNumbers[editingClausesIntake.id] ??
          editingClausesIntake.contractNumber ??
          suggestContractNumber(editingClausesIntake.protocol, editingClausesIntake.createdAt)
        ).trim();
        const rawVal = draftValues[editingClausesIntake.id];
        const totalValue =
          rawVal !== undefined ? parseBrlAmount(rawVal) : editingClausesIntake.agreedTotalValue;
        const isSignedModal = linked?.status === 'assinado' && Boolean(linked.evidence);

        return (
          <ContractClausesEditorModal
            intake={editingClausesIntake}
            contractNumber={number}
            totalValue={totalValue}
            initialCustomClauses={linked?.customClauses ?? null}
            initialCustomNotes={linked?.customNotes ?? null}
            isSigned={isSignedModal}
            saving={savingClauses}
            onClose={() => setEditingClausesIntake(null)}
            onSave={(payload) => handleSaveCustomClauses(editingClausesIntake, payload)}
            onDownloadPdf={async (payload) => {
              await generateTnkContractPdf(editingClausesIntake, {
                contractNumber: number,
                totalValue,
                signature: isSignedModal ? linked?.evidence ?? null : null,
                customClauses: payload.customClauses,
                customNotes: payload.customNotes,
              });
              showTempFeedback(`PDF do Contrato Nº ${number} gerado com os ajustes!`);
            }}
          />
        );
      })()}
    </div>
  );
};
