import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  MovingProposal,
  ProposalAddonCategory,
  ProposalAddonItem,
  ProposalAddonMode,
  TnkUserProfile,
} from '../../types';
import {
  formatCurrencyBrl,
  formatShortDatePtBr,
  getMoveTypeLabel,
  parseBrlAmount,
} from '../../utils/contractIntake';
import {
  buildDraftAddons,
  buildInitialSelections,
  buildProposalShareUrl,
  buildProposalWhatsAppInviteUrl,
  calculateProposalTotals,
  createExampleProposal,
  DraftProposalAddon,
  formatBrlInputValue,
  getProposalStatusLabel,
  PROPOSAL_BASE_INCLUDED_DEFAULTS,
  PROPOSAL_CATEGORY_LABELS,
  ProposalAddonVisibility,
  serializeDraftAddons,
} from '../../utils/proposals';
import {
  deleteProposal,
  fetchAllProposals,
  ProposalPayload,
  saveProposal,
} from '../../services/proposalsApi';

interface ProposalsPanelProps {
  token: string;
  currentUser: TnkUserProfile;
  onUnauthorized: () => void;
  previewMode?: boolean;
  onPreviewClientProposal?: (proposal: MovingProposal) => void;
}

function emptyDraft(): Omit<ProposalPayload, 'addons'> {
  return {
    clientName: '',
    clientWhatsapp: '',
    originCity: '',
    destinationCity: '',
    moveType: 'Exclusiva',
    estimatedDate: '',
    estimatedDateTbd: false,
    validityDays: 7,
    basePrice: 0,
    baseSummary: PROPOSAL_BASE_INCLUDED_DEFAULTS.join('\n'),
    notes: '',
  };
}

export const ProposalsPanel: React.FC<ProposalsPanelProps> = ({
  token,
  currentUser,
  onUnauthorized,
  previewMode = false,
  onPreviewClientProposal,
}) => {
  const [proposals, setProposals] = useState<MovingProposal[]>(() =>
    previewMode ? [createExampleProposal()] : []
  );
  const [loading, setLoading] = useState<boolean>(!previewMode);
  const [error, setError] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(() =>
    previewMode ? 'EXAMPLE' : null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Builder state
  const [builderOpen, setBuilderOpen] = useState<boolean>(false);
  const [draft, setDraft] = useState<Omit<ProposalPayload, 'addons'>>(() => emptyDraft());
  const [draftAddons, setDraftAddons] = useState<DraftProposalAddon[]>(() => buildDraftAddons());
  const [addonFilter, setAddonFilter] = useState<'all' | 'active'>('all');
  const [basePriceRaw, setBasePriceRaw] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [builderError, setBuilderError] = useState<string>('');

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://tnktransporteselogistica.com.br';
  const exampleUrl = buildProposalShareUrl(origin, 'exemplo');

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const loadProposals = useCallback(async () => {
    if (previewMode) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const res = await fetchAllProposals(token);
    setLoading(false);
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.proposals) {
      setError(res.error || 'Erro ao carregar propostas.');
      return;
    }
    setProposals(res.proposals);
  }, [token, onUnauthorized, previewMode]);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals]);

  const openNewBuilder = () => {
    setDraft(emptyDraft());
    setDraftAddons(buildDraftAddons());
    setAddonFilter('all');
    setBasePriceRaw('');
    setBuilderError('');
    setBuilderOpen(true);
  };

  const openEditBuilder = (p: MovingProposal) => {
    setDraft({
      id: p.id,
      clientName: p.clientName,
      clientWhatsapp: p.clientWhatsapp,
      originCity: p.originCity,
      destinationCity: p.destinationCity,
      moveType: p.moveType,
      estimatedDate: p.estimatedDate,
      estimatedDateTbd: p.estimatedDateTbd,
      validityDays: p.validityDays,
      basePrice: p.basePrice,
      baseSummary: p.baseSummary,
      notes: p.notes,
    });
    setDraftAddons(buildDraftAddons(p.addons));
    setAddonFilter('all');
    setBasePriceRaw(formatBrlInputValue(p.basePrice));
    setBuilderError('');
    setBuilderOpen(true);
  };

  const openDuplicateBuilder = (p: MovingProposal) => {
    setDraft({
      clientName: '',
      clientWhatsapp: '',
      originCity: p.originCity,
      destinationCity: p.destinationCity,
      moveType: p.moveType,
      estimatedDate: p.estimatedDate,
      estimatedDateTbd: p.estimatedDateTbd,
      validityDays: p.validityDays,
      basePrice: p.basePrice,
      baseSummary: p.baseSummary,
      notes: p.notes,
    });
    setDraftAddons(buildDraftAddons(p.addons));
    setAddonFilter('all');
    setBasePriceRaw(formatBrlInputValue(p.basePrice));
    setBuilderError('');
    setBuilderOpen(true);
  };

  const updateDraftAddon = (id: string, patch: Partial<DraftProposalAddon>) => {
    setDraftAddons((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeDraftAddon = (id: string) => {
    setDraftAddons((prev) => prev.filter((item) => item.id !== id));
  };

  const hideAllAddons = () => {
    setDraftAddons((prev) => prev.map((item) => ({ ...item, visibility: 'oculto' })));
  };

  const addCustomAddon = () => {
    const newItem: DraftProposalAddon = {
      id: `custom_${Date.now()}`,
      title: '',
      description: '',
      category: 'outros',
      mode: 'toggle',
      unitLabel: 'serviço',
      unitPrice: 0,
      defaultQty: 0,
      maxQty: 1,
      includedInBase: false,
      visibility: 'opcional',
      priceRaw: '',
      isCustom: true,
    };
    setDraftAddons((prev) => [newItem, ...prev]);
    setAddonFilter('all');
  };

  const activeOptionalCount = useMemo(
    () => draftAddons.filter((a) => a.visibility === 'opcional').length,
    [draftAddons]
  );
  const activeIncludedCount = useMemo(
    () => draftAddons.filter((a) => a.visibility === 'incluso').length,
    [draftAddons]
  );
  const activeTotalCount = activeOptionalCount + activeIncludedCount;
  const parsedBasePreview = parseBrlAmount(basePriceRaw);

  const visibleDraftAddons = useMemo(() => {
    if (addonFilter === 'active') {
      return draftAddons.filter((a) => a.visibility !== 'oculto');
    }
    return draftAddons;
  }, [draftAddons, addonFilter]);

  const handleSaveBuilder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuilderError('');
    const parsedBase = parseBrlAmount(basePriceRaw);
    if (draft.clientName.trim().length < 2) {
      setBuilderError('Informe o nome do cliente.');
      return;
    }
    if (!draft.originCity.trim() || !draft.destinationCity.trim()) {
      setBuilderError('Informe origem e destino.');
      return;
    }
    if (!parsedBase || parsedBase <= 0) {
      setBuilderError('Informe um valor base válido (ex: 3.000,00 ou 15.000,00).');
      return;
    }

    const serialized = serializeDraftAddons(draftAddons);
    if (!serialized.ok) {
      setBuilderError(serialized.error);
      return;
    }

    if (previewMode) {
      const now = new Date().toISOString();
      const existing = draft.id ? proposals.find((item) => item.id === draft.id) : undefined;
      const saved: MovingProposal = {
        id: existing ? existing.id : `DEMO-${Date.now()}`,
        code: existing ? existing.code : `DEMO-${String(proposals.length + 1).padStart(3, '0')}`,
        publicToken: existing ? existing.publicToken : `demo-${Date.now()}`,
        clientName: draft.clientName.trim(),
        clientWhatsapp: draft.clientWhatsapp.trim(),
        originCity: draft.originCity.trim(),
        destinationCity: draft.destinationCity.trim(),
        moveType: draft.moveType,
        estimatedDate: draft.estimatedDateTbd ? '' : draft.estimatedDate,
        estimatedDateTbd: draft.estimatedDateTbd,
        validityDays: draft.validityDays,
        basePrice: parsedBase,
        baseSummary: draft.baseSummary,
        notes: draft.notes,
        addons: serialized.addons,
        status: existing ? existing.status : 'enviada',
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      };
      setProposals((prev) => {
        const idx = prev.findIndex((item) => item.id === saved.id);
        if (idx >= 0) return prev.map((item) => (item.id === saved.id ? saved : item));
        return [saved, ...prev];
      });
      setBuilderOpen(false);
      setExpandedId(saved.id);
      showTempFeedback('Proposta montada na prévia! Clique em "Abrir como Cliente" para conferir como ficou o link.');
      return;
    }

    setSaving(true);
    const res = await saveProposal(token, {
      ...draft,
      clientName: draft.clientName.trim(),
      clientWhatsapp: draft.clientWhatsapp.trim(),
      originCity: draft.originCity.trim(),
      destinationCity: draft.destinationCity.trim(),
      basePrice: parsedBase,
      addons: serialized.addons,
    });
    setSaving(false);

    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.proposal) {
      setBuilderError(res.error || 'Erro ao salvar proposta.');
      return;
    }

    const saved = res.proposal;
    setProposals((prev) => {
      const idx = prev.findIndex((item) => item.id === saved.id);
      if (idx >= 0) return prev.map((item) => (item.id === saved.id ? saved : item));
      return [saved, ...prev];
    });
    setBuilderOpen(false);
    setExpandedId(saved.id);
    showTempFeedback('Proposta salva! Copie ou envie o link interativo pelo WhatsApp.');
  };

  const handleCopyLink = async (p: MovingProposal) => {
    if (previewMode) {
      showTempFeedback('Na Hostinger, este botão copia o link exclusivo do cliente. Aqui na prévia, use "Abrir como Cliente".');
      return;
    }
    const url = buildProposalShareUrl(origin, p.publicToken);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(p.id);
      showTempFeedback('Link da proposta copiado!');
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setError(`Copie manualmente: ${url}`);
    }
  };

  const handleDelete = async (p: MovingProposal) => {
    if (previewMode) {
      setProposals((prev) => prev.filter((item) => item.id !== p.id));
      showTempFeedback('Proposta removida da prévia.');
      return;
    }
    setBusyId(p.id);
    const res = await deleteProposal(token, p.id);
    setBusyId(null);
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok) {
      setError(res.error || 'Erro ao excluir proposta.');
      return;
    }
    setProposals((prev) => prev.filter((item) => item.id !== p.id));
    showTempFeedback('Proposta removida.');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return proposals;
    return proposals.filter(
      (p) =>
        p.clientName.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.originCity.toLowerCase().includes(q) ||
        p.destinationCity.toLowerCase().includes(q)
    );
  }, [proposals, search]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#14161f] border border-[#262a3a] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">
            Propostas Interativas
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            Defina o valor base de cada mudança e escolha exatamente quais serviços e materiais aparecem como opcionais (e com qual preço) em cada link.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={exampleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-4 rounded-xl bg-[#1c202e] hover:bg-[#252b3d] border border-[#2f354b] text-xs font-semibold text-gray-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Ver exemplo
          </a>
          <button
            type="button"
            onClick={openNewBuilder}
            className="min-h-[42px] px-4 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nova Proposta
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, código ou cidade..."
            aria-label="Buscar proposta"
            className="w-full min-h-[42px] bg-[#14161f] border border-[#262a3a] rounded-xl pl-10 pr-4 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadProposals()}
          disabled={loading}
          className="min-h-[42px] px-4 rounded-xl bg-[#14161f] hover:bg-[#1c202e] border border-[#262a3a] text-xs font-semibold text-gray-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#ff6a00] ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* List */}
      {loading && proposals.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center">
          <RefreshCw className="w-5 h-5 text-[#ff6a00] animate-spin mx-auto mb-2" />
          <p className="text-sm text-gray-400">Carregando propostas...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center space-y-3">
          <h2 className="text-base font-bold text-white">
            {proposals.length === 0 ? 'Nenhuma proposta criada ainda' : 'Nenhuma proposta corresponde à busca'}
          </h2>
          <p className="text-xs text-gray-400">
            {proposals.length === 0
              ? 'Clique em "Nova Proposta" para montar um orçamento interativo e enviar no WhatsApp do cliente.'
              : 'Tente outro nome ou cidade.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const expanded = expandedId === p.id;
            const url = buildProposalShareUrl(origin, p.publicToken);
            const waInvite = buildProposalWhatsAppInviteUrl(p, url);
            const acceptedTotals =
              p.status === 'aceita'
                ? calculateProposalTotals(p, buildInitialSelections(p.addons, p.acceptedSelections))
                : null;

            return (
              <div key={p.id} className="rounded-2xl bg-[#14161f] border border-[#262a3a] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : p.id)}
                  className="w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#191c28] transition cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                      <span className="font-mono font-semibold text-[#ff6a00]">{p.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className={p.status === 'aceita' ? 'text-emerald-400 font-semibold' : 'text-gray-200 font-medium'}>
                        {getProposalStatusLabel(p.status)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{getMoveTypeLabel(p.moveType)}</span>
                    </div>
                    <h3 className="text-base font-bold text-white truncate">{p.clientName}</h3>
                    <p className="text-xs text-gray-400 tabular-nums">
                      {p.originCity} → {p.destinationCity} · Base: {formatCurrencyBrl(p.basePrice)}
                      {p.acceptedTotal ? ` · Aceito: ${formatCurrencyBrl(p.acceptedTotal)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-gray-400 shrink-0">
                    <span className="text-xs font-semibold">{expanded ? 'Ocultar' : 'Detalhes'}</span>
                    {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {expanded && (
                  <div className="p-4 sm:p-5 border-t border-[#222636] bg-[#0f1118] space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-gray-300">
                      <div className="space-y-1">
                        <p><strong className="text-gray-400">Link do cliente:</strong> <span className="font-mono text-[#ff8533] break-all">{url}</span></p>
                        <p><strong className="text-gray-400">WhatsApp:</strong> {p.clientWhatsapp || 'Não informado'}</p>
                        <p><strong className="text-gray-400">Data prevista:</strong> {p.estimatedDateTbd ? 'A combinar' : formatShortDatePtBr(p.estimatedDate)}</p>
                      </div>
                      <div className="space-y-1">
                        <p><strong className="text-gray-400">Valor base:</strong> <span className="tabular-nums">{formatCurrencyBrl(p.basePrice)}</span></p>
                        <p><strong className="text-gray-400">Validade:</strong> {p.validityDays} dias</p>
                        <p>
                          <strong className="text-gray-400">Opcionais neste link:</strong>{' '}
                          {p.addons.filter((a) => !a.includedInBase).length > 0
                            ? p.addons
                                .filter((a) => !a.includedInBase)
                                .map((a) => a.title)
                                .join(', ')
                            : 'Nenhum (somente transporte base)'}
                        </p>
                      </div>
                    </div>

                    {acceptedTotals && (
                      <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1.5 text-emerald-100">
                        <p className="font-bold text-emerald-300">
                          Escolha aceita pelo cliente — Total {formatCurrencyBrl(acceptedTotals.total)}
                        </p>
                        {acceptedTotals.selectedLines.length > 0 ? (
                          <ul className="space-y-0.5 text-xs">
                            {acceptedTotals.selectedLines.map((line) => (
                              <li key={line.item.id}>
                                • {line.item.title}
                                {line.item.mode === 'quantity' ? ` (${line.quantity}x)` : ''}: {formatCurrencyBrl(line.subtotal)}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p>Apenas transporte base.</p>
                        )}
                        {p.acceptedNotes && (
                          <p className="pt-1 border-t border-emerald-500/20">Observação: {p.acceptedNotes}</p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyLink(p)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedId === p.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedId === p.id ? 'Link copiado' : 'Copiar Link'}
                        </button>
                        <a
                          href={waInvite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Enviar no WhatsApp
                        </a>
                        {previewMode && onPreviewClientProposal ? (
                          <button
                            type="button"
                            onClick={() => onPreviewClientProposal(p)}
                            className="min-h-[40px] px-3.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Abrir como Cliente
                          </button>
                        ) : (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] px-3.5 rounded-xl bg-[#1c202e] hover:bg-[#262c3f] border border-[#2f354b] text-gray-200 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Abrir como Cliente
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditBuilder(p)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#1c202e] hover:bg-[#262c3f] border border-[#2f354b] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => openDuplicateBuilder(p)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#1c202e] hover:bg-[#262c3f] border border-[#2f354b] text-gray-200 text-xs font-semibold cursor-pointer"
                        >
                          Duplicar
                        </button>
                      </div>

                      {currentUser.role === 'admin' && (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleDelete(p)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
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

      {/* Proposal Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6">
          <form
            onSubmit={(e) => void handleSaveBuilder(e)}
            className="w-full max-w-4xl bg-[#101218] border border-[#2b3042] rounded-2xl overflow-hidden my-4"
          >
            <div className="p-5 border-b border-[#222636] flex items-center justify-between bg-[#14161f]">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {draft.id ? 'Editar Proposta Interativa' : 'Nova Proposta Interativa'}
                </h2>
                <p className="text-xs text-gray-400">
                  Informe o valor base desta mudança e ative somente os itens que você quer oferecer neste link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                aria-label="Fechar"
                className="w-9 h-9 rounded-xl bg-[#1c202e] text-gray-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-6 max-h-[75vh] overflow-y-auto">
              {builderError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
                  {builderError}
                </div>
              )}

              {/* Basic Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="text-gray-300 block mb-1">Nome do cliente *</label>
                  <input
                    type="text"
                    required
                    value={draft.clientName}
                    onChange={(e) => setDraft((p) => ({ ...p, clientName: e.target.value }))}
                    placeholder="Ex: Carlos Eduardo Mendes"
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">WhatsApp do cliente</label>
                  <input
                    type="text"
                    value={draft.clientWhatsapp}
                    onChange={(e) => setDraft((p) => ({ ...p, clientWhatsapp: e.target.value }))}
                    placeholder="(38) 99999-0000"
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Cidade de origem *</label>
                  <input
                    type="text"
                    required
                    value={draft.originCity}
                    onChange={(e) => setDraft((p) => ({ ...p, originCity: e.target.value }))}
                    placeholder="Ex: Montes Claros/MG"
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Cidade de destino *</label>
                  <input
                    type="text"
                    required
                    value={draft.destinationCity}
                    onChange={(e) => setDraft((p) => ({ ...p, destinationCity: e.target.value }))}
                    placeholder="Ex: Belo Horizonte/MG"
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Valor do transporte base (R$) *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={basePriceRaw}
                    onChange={(e) => setBasePriceRaw(e.target.value)}
                    placeholder="Ex: 3.000,00 ou 15.000,00"
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Modalidade</label>
                  <select
                    value={draft.moveType}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        moveType: e.target.value === 'Compartilhada' ? 'Compartilhada' : 'Exclusiva',
                      }))
                    }
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm text-white"
                  >
                    <option value="Exclusiva">Frete exclusivo</option>
                    <option value="Compartilhada">Frete compartilhado</option>
                  </select>
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Data prevista</label>
                  <input
                    type="date"
                    disabled={draft.estimatedDateTbd}
                    value={draft.estimatedDate}
                    onChange={(e) => setDraft((p) => ({ ...p, estimatedDate: e.target.value }))}
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm text-white disabled:opacity-50"
                  />
                  <label className="inline-flex items-center gap-2 text-[11px] text-gray-400 mt-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.estimatedDateTbd}
                      onChange={(e) => setDraft((p) => ({ ...p, estimatedDateTbd: e.target.checked }))}
                      className="accent-[#ff6a00]"
                    />
                    Data a combinar
                  </label>
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Validade da proposta (dias)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={draft.validityDays}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, validityDays: Math.max(1, Number(e.target.value) || 7) }))
                    }
                    className="w-full min-h-[42px] bg-[#0b0d12] border border-[#2a2f40] rounded-xl px-3 text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-gray-300 block mb-1">
                    O que já está incluso no valor base (um item por linha)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.baseSummary}
                    onChange={(e) => setDraft((p) => ({ ...p, baseSummary: e.target.value }))}
                    className="w-full bg-[#0b0d12] border border-[#2a2f40] rounded-xl p-3 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Observações para o cliente (opcional)</label>
                  <textarea
                    rows={2}
                    value={draft.notes}
                    onChange={(e) => setDraft((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Ex: Valor calculado com base na lista/vídeo enviado."
                    className="w-full bg-[#0b0d12] border border-[#2a2f40] rounded-xl p-3 text-xs text-white"
                  />
                </div>
              </div>

              {/* Add-ons Catalog Configurator */}
              <div className="space-y-4 pt-4 border-t border-[#222636]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">O que vai aparecer neste link?</h3>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Tudo começa como <strong className="text-gray-200">Não oferecer</strong>. Ative apenas o que você avaliou para esta mudança e defina o preço de cada opcional.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCustomAddon}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#ff6a00]/15 hover:bg-[#ff6a00]/25 border border-[#ff6a00]/40 text-xs font-semibold text-[#ff8533] flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Cadastrar novo item
                  </button>
                </div>

                {/* Filter bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl bg-[#0b0d12] border border-[#262a3a] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => setAddonFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        addonFilter === 'all' ? 'bg-[#1f2433] text-white' : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      Todos ({draftAddons.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddonFilter('active')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        addonFilter === 'active' ? 'bg-[#ff6a00] text-white' : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      Ativos neste link ({activeTotalCount})
                    </button>
                  </div>

                  {activeTotalCount > 0 && (
                    <button
                      type="button"
                      onClick={hideAllAddons}
                      className="text-[11px] font-semibold text-gray-400 hover:text-red-300 cursor-pointer"
                    >
                      Ocultar todos
                    </button>
                  )}
                </div>

                {visibleDraftAddons.length === 0 ? (
                  <div className="p-6 rounded-xl bg-[#14161f] border border-dashed border-[#2b3145] text-center text-xs text-gray-400">
                    Nenhum item ativo ainda. Clique em <strong className="text-gray-200">Todos</strong> para escolher o que oferecer ou em <strong className="text-[#ff8533]">Cadastrar novo item</strong>.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleDraftAddons.map((addon) => {
                      const isOptional = addon.visibility === 'opcional';
                      const isIncluded = addon.visibility === 'incluso';
                      const borderTone = isOptional
                        ? 'border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]'
                        : isIncluded
                          ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                          : 'border-[#262a3a] bg-[#14161f]';

                      const setVis = (visibility: ProposalAddonVisibility) => {
                        updateDraftAddon(addon.id, { visibility });
                      };

                      return (
                        <div
                          key={addon.id}
                          className={`p-3 rounded-xl border transition-colors space-y-3 ${borderTone}`}
                        >
                          {/* Header row: Name + 3-state visibility selector */}
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              {isOptional || isIncluded || addon.isCustom ? (
                                <input
                                  type="text"
                                  value={addon.title}
                                  placeholder="Ex: Içamento de sofá, Caixas extras..."
                                  onChange={(e) => updateDraftAddon(addon.id, { title: e.target.value })}
                                  className="w-full min-h-[36px] bg-[#0b0d12] border border-[#2a2f40] rounded-lg px-2.5 text-xs font-semibold text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                                />
                              ) : (
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-xs font-semibold text-gray-200">{addon.title}</span>
                                  <span className="text-[11px] text-gray-500">
                                    · {PROPOSAL_CATEGORY_LABELS[addon.category]}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <div className="inline-flex rounded-lg bg-[#0b0d12] border border-[#262a3a] p-0.5">
                                <button
                                  type="button"
                                  onClick={() => setVis('oculto')}
                                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                                    addon.visibility === 'oculto'
                                      ? 'bg-[#232838] text-white'
                                      : 'text-gray-400 hover:text-gray-200'
                                  }`}
                                >
                                  Não oferecer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setVis('opcional')}
                                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                                    isOptional
                                      ? 'bg-[#ff6a00] text-white'
                                      : 'text-gray-400 hover:text-gray-200'
                                  }`}
                                >
                                  Opcional
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setVis('incluso')}
                                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                                    isIncluded
                                      ? 'bg-[#15803d] text-white'
                                      : 'text-gray-400 hover:text-gray-200'
                                  }`}
                                >
                                  Já incluso
                                </button>
                              </div>

                              {addon.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => removeDraftAddon(addon.id)}
                                  aria-label={`Remover ${addon.title || 'item'}`}
                                  className="w-8 h-8 rounded-lg bg-[#0b0d12] hover:bg-red-500/15 border border-[#2a2f40] text-gray-400 hover:text-red-300 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Included helper */}
                          {isIncluded && (
                            <p className="text-[11px] text-emerald-300">
                              Aparece para o cliente em &ldquo;Transporte Base Incluso&rdquo;, sem valor adicional.
                            </p>
                          )}

                          {/* Optional configuration strip */}
                          {isOptional && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#ff6a00]/20 text-xs">
                              <div>
                                <label className="text-[10px] text-gray-300 block mb-1">
                                  Valor neste link (R$) *
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={addon.priceRaw}
                                  placeholder="Ex: 250,00"
                                  onChange={(e) => updateDraftAddon(addon.id, { priceRaw: e.target.value })}
                                  className="w-full min-h-[36px] bg-[#0b0d12] border border-[#ff6a00]/40 rounded-lg px-2.5 text-xs font-mono text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                                />
                              </div>

                              <div>
                                <label className="text-[10px] text-gray-300 block mb-1">Cobrança</label>
                                <select
                                  value={addon.mode}
                                  onChange={(e) => {
                                    const nextMode = e.target.value as ProposalAddonMode;
                                    updateDraftAddon(addon.id, {
                                      mode: nextMode,
                                      maxQty: nextMode === 'quantity' ? Math.max(10, addon.maxQty) : 1,
                                      unitLabel:
                                        nextMode === 'quantity' && addon.unitLabel === 'serviço'
                                          ? 'unidade'
                                          : nextMode === 'toggle'
                                            ? 'serviço'
                                            : addon.unitLabel,
                                    });
                                  }}
                                  className="w-full min-h-[36px] bg-[#0b0d12] border border-[#2a2f40] rounded-lg px-2 text-xs text-white"
                                >
                                  <option value="toggle">Valor fixo</option>
                                  <option value="quantity">Por quantidade</option>
                                </select>
                              </div>

                              <div>
                                <label className="text-[10px] text-gray-300 block mb-1">Categoria</label>
                                <select
                                  value={addon.category}
                                  onChange={(e) =>
                                    updateDraftAddon(addon.id, {
                                      category: e.target.value as ProposalAddonCategory,
                                    })
                                  }
                                  className="w-full min-h-[36px] bg-[#0b0d12] border border-[#2a2f40] rounded-lg px-2 text-xs text-white"
                                >
                                  {Object.entries(PROPOSAL_CATEGORY_LABELS).map(([k, label]) => (
                                    <option key={k} value={k}>
                                      {label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {addon.mode === 'quantity' ? (
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[10px] text-gray-300 block mb-1">Unidade</label>
                                    <input
                                      type="text"
                                      value={addon.unitLabel}
                                      placeholder="caixa"
                                      onChange={(e) => updateDraftAddon(addon.id, { unitLabel: e.target.value })}
                                      className="w-full min-h-[36px] bg-[#0b0d12] border border-[#2a2f40] rounded-lg px-2 text-xs text-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-gray-300 block mb-1">Máx.</label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={500}
                                      value={addon.maxQty}
                                      onChange={(e) =>
                                        updateDraftAddon(addon.id, {
                                          maxQty: Math.max(1, Math.min(500, Number(e.target.value) || 1)),
                                        })
                                      }
                                      className="w-full min-h-[36px] bg-[#0b0d12] border border-[#2a2f40] rounded-lg px-2 text-xs text-white"
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="hidden lg:block" />
                              )}

                              <div className="sm:col-span-2 lg:col-span-4">
                                <label className="text-[10px] text-gray-300 block mb-1">
                                  Descrição para o cliente (opcional)
                                </label>
                                <input
                                  type="text"
                                  value={addon.description}
                                  placeholder="Explique rapidamente o que está incluído neste opcional..."
                                  onChange={(e) => updateDraftAddon(addon.id, { description: e.target.value })}
                                  className="w-full min-h-[36px] bg-[#0b0d12] border border-[#2a2f40] rounded-lg px-2.5 text-xs text-gray-200 placeholder-gray-500"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 border-t border-[#222636] bg-[#14161f] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-gray-300 tabular-nums">
                {parsedBasePreview ? (
                  <>
                    Base: <strong className="text-white">{formatCurrencyBrl(parsedBasePreview)}</strong>
                  </>
                ) : (
                  <span className="text-gray-500">Informe o valor base</span>
                )}
                <span aria-hidden="true"> · </span>
                <strong className="text-[#ff8533]">{activeOptionalCount}</strong>{' '}
                {activeOptionalCount === 1 ? 'opcional' : 'opcionais'}
                <span aria-hidden="true"> · </span>
                <strong className="text-emerald-400">{activeIncludedCount}</strong>{' '}
                {activeIncludedCount === 1 ? 'incluso' : 'inclusos'}
              </p>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBuilderOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl bg-[#1c202e] text-xs font-semibold text-gray-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : draft.id ? 'Salvar alterações' : 'Gerar Link da Proposta'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
