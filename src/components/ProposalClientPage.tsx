import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  FileDown,
  Loader2,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  ServerOff,
  AlertCircle,
  Copy,
} from 'lucide-react';
import { MovingProposal, ProposalAddonItem } from '../types';
import { formatCurrencyBrl, formatShortDatePtBr, getMoveTypeLabel, TNK_COMPANY_INFO } from '../utils/contractIntake';
import {
  buildInitialSelections,
  buildProposalAcceptedWhatsAppUrl,
  buildProposalSupportWhatsAppUrl,
  calculateProposalTotals,
  createExampleProposal,
  formatProposalValidUntil,
  PROPOSAL_CATEGORY_LABELS,
  PROPOSAL_CATEGORY_ORDER,
  selectionsMapToEntries,
} from '../utils/proposals';
import { generateProposalPdf } from '../utils/proposalPdf';
import { acceptProposalByToken, fetchProposalByToken } from '../services/proposalsApi';

interface ProposalClientPageProps {
  publicToken: string;
  onGoHome: () => void;
  previewProposal?: MovingProposal;
  onBackToBuilder?: () => void;
}

export const ProposalClientPage: React.FC<ProposalClientPageProps> = ({
  publicToken,
  onGoHome,
  previewProposal,
  onBackToBuilder,
}) => {
  const isExample = !!previewProposal || publicToken.toLowerCase() === 'exemplo';

  const [proposal, setProposal] = useState<MovingProposal | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [apiUnavailable, setApiUnavailable] = useState<boolean>(false);

  const [selectionMap, setSelectionMap] = useState<Record<string, number>>({});
  const [clientNote, setClientNote] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [acceptedBanner, setAcceptedBanner] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [pdfBusy, setPdfBusy] = useState<boolean>(false);

  const loadProposal = async () => {
    setLoading(true);
    setError('');
    setApiUnavailable(false);

    if (previewProposal) {
      setProposal(previewProposal);
      setSelectionMap(buildInitialSelections(previewProposal.addons));
      setAcceptedBanner(false);
      setClientNote('');
      setLoading(false);
      return;
    }

    if (isExample) {
      const sample = createExampleProposal();
      setProposal(sample);
      setSelectionMap(buildInitialSelections(sample.addons));
      setLoading(false);
      return;
    }

    const res = await fetchProposalByToken(publicToken);
    setLoading(false);
    if (!res.apiAvailable) {
      setApiUnavailable(true);
      setError('Servidor PHP indisponível neste ambiente de pré-visualização.');
      return;
    }
    if (!res.ok || !res.proposal) {
      setError(res.error || 'Proposta não encontrada.');
      return;
    }

    setProposal(res.proposal);
    setSelectionMap(buildInitialSelections(res.proposal.addons, res.proposal.acceptedSelections));
    if (res.proposal.acceptedNotes) {
      setClientNote(res.proposal.acceptedNotes);
    }
    if (res.proposal.status === 'aceita') {
      setAcceptedBanner(true);
    }
  };

  useEffect(() => {
    void loadProposal();
  }, [publicToken, previewProposal]);

  const totals = useMemo(() => {
    if (!proposal) return null;
    return calculateProposalTotals(proposal, selectionMap);
  }, [proposal, selectionMap]);

  const groupedOptionalAddons = useMemo(() => {
    if (!proposal) return [];
    const optional = proposal.addons.filter((a) => !a.includedInBase);
    return PROPOSAL_CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: PROPOSAL_CATEGORY_LABELS[cat],
      items: optional.filter((a) => a.category === cat),
    })).filter((group) => group.items.length > 0);
  }, [proposal]);

  const includedLines = useMemo(() => {
    if (!proposal) return [];
    const summaryLines = proposal.baseSummary
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const addonLines = proposal.addons.filter((a) => a.includedInBase).map((a) => a.title);
    return [...summaryLines, ...addonLines];
  }, [proposal]);

  const toggleItem = (item: ProposalAddonItem) => {
    setSelectionMap((prev) => ({
      ...prev,
      [item.id]: prev[item.id] > 0 ? 0 : 1,
    }));
  };

  const changeQty = (item: ProposalAddonItem, delta: number) => {
    setSelectionMap((prev) => {
      const current = prev[item.id] ?? 0;
      const next = Math.max(0, Math.min(item.maxQty, current + delta));
      return { ...prev, [item.id]: next };
    });
  };

  const handleCloseViaWhatsApp = async () => {
    if (!proposal || !totals) return;
    const waUrl = buildProposalAcceptedWhatsAppUrl(proposal, totals, clientNote);

    if (!isExample) {
      setSubmitting(true);
      const entries = selectionsMapToEntries(proposal.addons, selectionMap);
      const res = await acceptProposalByToken(proposal.publicToken, entries, clientNote);
      setSubmitting(false);
      if (res.ok && res.proposal) {
        setProposal(res.proposal);
      }
    }

    setAcceptedBanner(true);

    // Open WhatsApp safely via synthetic link click (works reliably on mobile and avoids popup issues)
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPdf = async () => {
    if (!proposal || !totals) return;
    setPdfBusy(true);
    try {
      await generateProposalPdf(proposal, totals, clientNote);
    } finally {
      setPdfBusy(false);
    }
  };

  const handleCopyCurrentLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0c10] text-white flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-6 h-6 text-[#ff6a00] animate-spin mx-auto" />
          <p className="text-sm text-gray-400">Carregando sua proposta personalizada...</p>
        </div>
      </div>
    );
  }

  if (!proposal || !totals) {
    return (
      <div className="min-h-screen bg-[#0b0c10] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full p-6 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center space-y-4">
          {apiUnavailable ? (
            <ServerOff className="w-9 h-9 text-amber-400 mx-auto" />
          ) : (
            <AlertCircle className="w-9 h-9 text-[#ff6a00] mx-auto" />
          )}
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-white">
              {apiUnavailable ? 'Prévia sem servidor PHP' : 'Proposta não encontrada'}
            </h1>
            <p className="text-xs text-gray-400 leading-relaxed">{error}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <button
              type="button"
              onClick={() => void loadProposal()}
              className="min-h-[42px] px-4 rounded-xl bg-[#1e2230] hover:bg-[#282d40] text-xs font-semibold text-gray-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="min-h-[42px] px-4 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-xs font-bold text-white cursor-pointer"
            >
              Ir para o site TNK
            </button>
          </div>
        </div>
      </div>
    );
  }

  const validUntil = formatProposalValidUntil(proposal.createdAt, proposal.validityDays);
  const dateText = proposal.estimatedDateTbd ? 'A combinar' : formatShortDatePtBr(proposal.estimatedDate);
  const supportWaUrl = buildProposalSupportWhatsAppUrl(proposal);
  const acceptedWaUrl = buildProposalAcceptedWhatsAppUrl(proposal, totals, clientNote);

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f0f2f5] pb-24 lg:pb-14">
      {/* Acceptance / Demo Slim Banner */}
      {acceptedBanner && (
        <div className="bg-[#15803d] text-white py-2 px-4 text-center text-xs font-semibold flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Proposta confirmada! Se o WhatsApp não abriu automaticamente, toque em &ldquo;Fechar Mudança no WhatsApp&rdquo; abaixo.
          </span>
        </div>
      )}
      {isExample && !acceptedBanner && (
        <div className="bg-[#181b26] border-b border-[#2a2f42] text-gray-300 py-2 px-4 text-center text-xs flex flex-wrap items-center justify-center gap-3">
          <span>
            {previewProposal
              ? 'Prévia do link exatamente como seu cliente vai ver (não salvo no servidor).'
              : 'Prévia demonstrativa · Marque serviços ou ajuste quantidades para testar a soma automática.'}
          </span>
          {onBackToBuilder && (
            <button
              type="button"
              onClick={onBackToBuilder}
              className="px-3 py-1 rounded-lg bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              ← Voltar ao cadastro
            </button>
          )}
        </div>
      )}

      {/* Clean Single-Row Top Bar (3-zone compatible) */}
      <header className="bg-[#0d0f15] border-b border-[#1f2330]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <img
              src="/logo-tnk.png"
              alt="TNK Mudanças"
              className="w-9 h-9 rounded-full object-cover border border-[#ff6a00] bg-black"
            />
            <span className="text-base font-bold text-white tracking-tight">TNK Mudanças</span>
          </button>

          <a
            href={supportWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">WhatsApp (38) 99969-2413</span>
            <span className="sm:hidden">WhatsApp</span>
          </a>
        </div>
      </header>

      {/* Bold Orange Personalized Hero Band (inspired by reference checkout) */}
      <section className="bg-gradient-to-br from-[#ff7a1a] via-[#ff6a00] to-[#d95100] text-white pt-8 pb-20 sm:pt-11 sm:pb-24 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-2">
          <p className="text-sm sm:text-base text-white/95 font-medium">
            Olá, {proposal.clientName}. Esta é a proposta para sua mudança:
          </p>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
            {proposal.originCity} → {proposal.destinationCity}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-white/90 pt-1">
            <span>{getMoveTypeLabel(proposal.moveType)}</span>
            <span aria-hidden="true">·</span>
            <span>Coleta prevista: {dateText}</span>
            <span aria-hidden="true">·</span>
            <span>Válida até {validUntil}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{proposal.code}</span>
          </div>
        </div>
      </section>

      {/* Overlapping 2-Column Content Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 -mt-12 sm:-mt-14">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
          {/* LEFT COLUMN: Included + Interactive Add-ons */}
          <div className="space-y-6">
            {/* Base Included Card */}
            <section className="bg-[#14161f] border border-[#262a3a] rounded-2xl overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-[#222636] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    Transporte Base Incluso
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Tudo abaixo já faz parte do valor inicial da sua mudança.
                  </p>
                </div>
                <span className="text-base font-bold text-white tabular-nums whitespace-nowrap">
                  {formatCurrencyBrl(totals.basePrice)}
                </span>
              </div>

              <ul className="divide-y divide-[#1f2332]">
                {includedLines.map((line, idx) => (
                  <li key={idx} className="px-5 sm:px-6 py-3.5 flex items-start gap-3 text-sm text-gray-200">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Interactive Optional Services & Materials */}
            {groupedOptionalAddons.length > 0 && (
              <section className="bg-[#14161f] border border-[#262a3a] rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-[#222636]">
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    Personalize sua mudança
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-400 mt-1">
                    Selecione os serviços e materiais que deseja adicionar. O valor total atualiza automaticamente.
                  </p>
                </div>

                <div className="divide-y divide-[#222636]">
                  {groupedOptionalAddons.map((group) => (
                    <div key={group.category} className="p-5 sm:p-6 space-y-3">
                      <h3 className="text-xs font-semibold text-[#ff8533] tracking-wide">
                        {group.label}
                      </h3>

                      <div className="divide-y divide-[#1f2332]">
                        {group.items.map((item) => {
                          const qty = selectionMap[item.id] ?? 0;
                          const active = qty > 0;
                          const lineTotal = item.unitPrice * qty;

                          if (item.mode === 'toggle') {
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => toggleItem(item)}
                                aria-pressed={active}
                                className={`w-full text-left py-4 px-3 rounded-xl flex items-start justify-between gap-4 transition-colors cursor-pointer ${
                                  active ? 'bg-[#ff6a00]/10' : 'hover:bg-[#191c28]'
                                }`}
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <span
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                      active
                                        ? 'bg-[#ff6a00] border-[#ff6a00] text-white'
                                        : 'border-[#3a4056] bg-[#0c0e14]'
                                    }`}
                                  >
                                    {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                  </span>
                                  <div className="min-w-0">
                                    <span className="block text-sm font-semibold text-white">
                                      {item.title}
                                    </span>
                                    {item.description && (
                                      <span className="block text-xs text-gray-400 mt-0.5 leading-relaxed">
                                        {item.description}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <span
                                  className={`text-sm font-bold tabular-nums whitespace-nowrap shrink-0 mt-0.5 ${
                                    active ? 'text-[#ff8533]' : 'text-gray-200'
                                  }`}
                                >
                                  + {formatCurrencyBrl(item.unitPrice)}
                                </span>
                              </button>
                            );
                          }

                          return (
                            <div
                              key={item.id}
                              className={`py-4 px-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                                active ? 'bg-[#ff6a00]/10' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="block text-sm font-semibold text-white">
                                  {item.title}
                                </span>
                                {item.description && (
                                  <span className="block text-xs text-gray-400 mt-0.5 leading-relaxed">
                                    {item.description}
                                  </span>
                                )}
                                <span className="block text-xs text-gray-300 mt-1 tabular-nums">
                                  {formatCurrencyBrl(item.unitPrice)} / {item.unitLabel}
                                  {active && (
                                    <strong className="text-[#ff8533] ml-2">
                                      = {formatCurrencyBrl(lineTotal)}
                                    </strong>
                                  )}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => changeQty(item, -1)}
                                  disabled={qty <= 0}
                                  aria-label={`Remover ${item.title}`}
                                  className="w-10 h-10 rounded-lg bg-[#0d0f15] border border-[#2d3346] hover:border-[#ff6a00] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer transition-colors"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <span className="w-9 text-center text-sm font-bold text-white tabular-nums">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => changeQty(item, 1)}
                                  disabled={qty >= item.maxQty}
                                  aria-label={`Adicionar ${item.title}`}
                                  className="w-10 h-10 rounded-lg bg-[#ff6a00] hover:bg-[#e55f00] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer transition-colors"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Notes from TNK + Optional note from client */}
            <section className="bg-[#14161f] border border-[#262a3a] rounded-2xl p-5 sm:p-6 space-y-4">
              {proposal.notes.trim() && (
                <div className="pb-4 border-b border-[#222636]">
                  <h3 className="text-xs font-semibold text-gray-400 mb-1">Observações da TNK</h3>
                  <p className="text-sm text-gray-200 leading-relaxed">{proposal.notes}</p>
                </div>
              )}

              <div>
                <label htmlFor="prop-client-note" className="text-xs font-semibold text-gray-300 block mb-1.5">
                  Alguma observação ou pedido especial? (opcional)
                </label>
                <textarea
                  id="prop-client-note"
                  rows={2}
                  value={clientNote}
                  onChange={(e) => setClientNote(e.target.value)}
                  placeholder="Ex: Preciso sair antes das 10h, prédio tem restrição de horário..."
                  className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl p-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                />
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Sticky Summary Card */}
          <aside className="lg:sticky lg:top-6 bg-[#14161f] border border-[#262a3a] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="text-center pb-5 border-b border-[#222636]">
              <p className="text-xs text-gray-400">O valor total da sua mudança é:</p>
              <p className="text-3xl sm:text-4xl font-bold text-white tabular-nums mt-1">
                {formatCurrencyBrl(totals.total)}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {totals.selectedLines.length === 0
                  ? 'Somente transporte base'
                  : `Base + ${totals.selectedLines.length} ${totals.selectedLines.length === 1 ? 'adicional' : 'adicionais'}`}
              </p>
            </div>

            {/* Itemized Breakdown */}
            <div className="space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-3 text-gray-200">
                <span>Transporte base</span>
                <span className="font-semibold tabular-nums whitespace-nowrap">
                  {formatCurrencyBrl(totals.basePrice)}
                </span>
              </div>
              {totals.selectedLines.map((line) => (
                <div key={line.item.id} className="flex items-start justify-between gap-3 text-gray-300">
                  <span className="min-w-0">
                    {line.item.title}
                    {line.item.mode === 'quantity' && (
                      <span className="text-gray-400"> ({line.quantity}x)</span>
                    )}
                  </span>
                  <span className="font-semibold tabular-nums whitespace-nowrap text-[#ff8533]">
                    {formatCurrencyBrl(line.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            {/* Fixed 40/60 Rule */}
            <div className="pt-4 border-t border-[#222636] space-y-1.5 text-xs">
              <p className="text-gray-400 font-medium">Condição de pagamento TNK:</p>
              <div className="flex items-center justify-between text-gray-200">
                <span>1ª parcela (40% sinal)</span>
                <strong className="tabular-nums text-white">{formatCurrencyBrl(totals.deposit40)}</strong>
              </div>
              <div className="flex items-center justify-between text-gray-200">
                <span>2ª parcela (60% antes da viagem)</span>
                <strong className="tabular-nums text-white">{formatCurrencyBrl(totals.balance60)}</strong>
              </div>
            </div>

            {/* Primary CTA */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCloseViaWhatsApp()}
                className="w-full min-h-[50px] px-5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <MessageCircle className="w-5 h-5 shrink-0" />
                )}
                <span>Fechar Mudança no WhatsApp</span>
              </button>

              {acceptedBanner && (
                <a
                  href={acceptedWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[40px] px-4 rounded-xl bg-[#0e1016] border border-[#2a3145] hover:border-[#16a34a] text-xs font-semibold text-gray-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  Abrir mensagem no WhatsApp novamente
                </a>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void handleDownloadPdf()}
                  className="min-h-[42px] px-3 rounded-xl bg-[#0d0f15] hover:bg-[#191d29] border border-[#2a2f40] text-xs font-semibold text-gray-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <FileDown className="w-3.5 h-3.5 text-[#ff6a00]" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyCurrentLink()}
                  className="min-h-[42px] px-3 rounded-xl bg-[#0d0f15] hover:bg-[#191d29] border border-[#2a2f40] text-xs font-semibold text-gray-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-gray-400" />}
                  <span>{copiedLink ? 'Copiado' : 'Copiar link'}</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-gray-500 text-center leading-relaxed pt-2 border-t border-[#1f2332]">
              Ao clicar em fechar, sua escolha chega no WhatsApp da TNK Mudanças e enviamos o link para preenchimento do contrato.
            </p>
          </aside>
        </div>

        {/* Quiet Footer */}
        <footer className="mt-10 pt-6 border-t border-[#1c202d] text-center text-xs text-gray-500 space-y-1">
          <p>{TNK_COMPANY_INFO.legalName} · CNPJ {TNK_COMPANY_INFO.cnpj}</p>
          <p>Proposta {proposal.code} · Válida até {validUntil}</p>
        </footer>
      </main>

      {/* Mobile Compact Sticky Bottom Bar (< 10% of 844px viewport) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0d0f15]/95 backdrop-blur-md border-t border-[#262a3a] px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-[11px] text-gray-400 leading-tight">Total da mudança</span>
            <span className="block text-lg font-bold text-white tabular-nums leading-tight">
              {formatCurrencyBrl(totals.total)}
            </span>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleCloseViaWhatsApp()}
            className="min-h-[44px] px-4 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Fechar Mudança</span>
          </button>
        </div>
      </div>
    </div>
  );
};
