import React, { useMemo, useState } from 'react';
import {
  X,
  Plus,
  RotateCcw,
  Save,
  FileDown,
  Trash2,
  ChevronDown,
  ChevronUp,
  Lock,
} from 'lucide-react';
import { ContractClauseSection, ContractIntake } from '../../types';
import {
  buildContractClauseSections,
  editableTextToParagraphs,
  paragraphsToEditableText,
  resolveContractClauses,
} from '../../utils/contractSign';

interface ContractClausesEditorModalProps {
  intake: ContractIntake;
  contractNumber: string;
  totalValue: number | null;
  initialCustomClauses?: ContractClauseSection[] | null;
  initialCustomNotes?: string | null;
  isSigned: boolean;
  saving?: boolean;
  onClose: () => void;
  onSave: (payload: {
    customClauses: ContractClauseSection[] | null;
    customNotes: string | null;
  }) => Promise<void>;
  onDownloadPdf: (payload: {
    customClauses: ContractClauseSection[] | null;
    customNotes: string | null;
  }) => Promise<void>;
}

interface EditableClause {
  key: string;
  heading: string;
  bodyText: string;
}

export const ContractClausesEditorModal: React.FC<ContractClausesEditorModalProps> = ({
  intake,
  contractNumber,
  totalValue,
  initialCustomClauses,
  initialCustomNotes,
  isSigned,
  saving = false,
  onClose,
  onSave,
  onDownloadPdf,
}) => {
  const defaultClauses = useMemo(
    () => buildContractClauseSections(intake, totalValue),
    [intake, totalValue]
  );

  const [clauses, setClauses] = useState<EditableClause[]>(() => {
    const starting = resolveContractClauses(intake, totalValue, initialCustomClauses);
    return starting.map((c, idx) => ({
      key: `clause-${idx}-${c.heading.slice(0, 12)}`,
      heading: c.heading,
      bodyText: paragraphsToEditableText(c.paragraphs),
    }));
  });

  const [notes, setNotes] = useState<string>(() =>
    initialCustomNotes !== undefined && initialCustomNotes !== null
      ? initialCustomNotes
      : intake.generalNotes
  );

  const [openKey, setOpenKey] = useState<string | null>(
    () => clauses[4]?.key ?? clauses[0]?.key ?? null
  );
  const [pdfBusy, setPdfBusy] = useState<boolean>(false);

  const buildNormalizedPayload = () => {
    const normalizedClauses: ContractClauseSection[] = clauses
      .map((c) => ({
        heading: c.heading.trim(),
        paragraphs: editableTextToParagraphs(c.bodyText),
      }))
      .filter((c) => c.heading.length > 0 || c.paragraphs.length > 0);

    // If identical to standard 10-clause template, save null to keep record clean
    const isSameAsDefault =
      normalizedClauses.length === defaultClauses.length &&
      normalizedClauses.every((c, idx) => {
        const def = defaultClauses[idx];
        return (
          c.heading === def.heading.trim() &&
          c.paragraphs.length === def.paragraphs.length &&
          c.paragraphs.every((p, pIdx) => p === def.paragraphs[pIdx].trim())
        );
      });

    const trimmedNotes = notes.trim();
    const isNotesSameAsIntake = trimmedNotes === intake.generalNotes.trim();

    return {
      customClauses: isSameAsDefault ? null : normalizedClauses,
      customNotes: isNotesSameAsIntake ? null : trimmedNotes,
    };
  };

  const handleUpdateClause = (key: string, field: 'heading' | 'bodyText', value: string) => {
    setClauses((prev) =>
      prev.map((c) => (c.key === key ? { ...c, [field]: value } : c))
    );
  };

  const handleRestoreOne = (idx: number) => {
    const def = defaultClauses[idx];
    if (!def) return;
    setClauses((prev) =>
      prev.map((c, i) =>
        i === idx
          ? {
              ...c,
              heading: def.heading,
              bodyText: paragraphsToEditableText(def.paragraphs),
            }
          : c
      )
    );
  };

  const handleRestoreAll = () => {
    const restored = defaultClauses.map((c, idx) => ({
      key: `clause-restored-${idx}-${Date.now()}`,
      heading: c.heading,
      bodyText: paragraphsToEditableText(c.paragraphs),
    }));
    setClauses(restored);
    setNotes(intake.generalNotes);
    setOpenKey(restored[4]?.key ?? restored[0]?.key ?? null);
  };

  const handleAddExtraClause = () => {
    const newKey = `clause-extra-${Date.now()}`;
    const nextNum = clauses.length + 1;
    setClauses((prev) => [
      ...prev,
      {
        key: newKey,
        heading: `CLÁUSULA ${nextNum} – CONDIÇÃO ADICIONAL`,
        bodyText: '',
      },
    ]);
    setOpenKey(newKey);
    window.setTimeout(() => {
      document.getElementById(`clause-card-${newKey}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
  };

  const handleRemoveClause = (key: string) => {
    setClauses((prev) => prev.filter((c) => c.key !== key));
  };

  const isClauseModified = (c: EditableClause, idx: number): boolean => {
    const def = defaultClauses[idx];
    if (!def) return true;
    return (
      c.heading.trim() !== def.heading.trim() ||
      c.bodyText.trim() !== paragraphsToEditableText(def.paragraphs).trim()
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clauses-editor-title"
    >
      <div className="bg-[#11131b] border border-[#2a2f42] rounded-t-3xl sm:rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#222636] flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <h3
              id="clauses-editor-title"
              className="text-base sm:text-lg font-black text-white"
            >
              Ajustar cláusulas deste contrato
            </h3>
            <p className="text-xs text-gray-400 truncate">
              {intake.clientName} · Contrato Nº{' '}
              <span className="font-mono text-[#ff6a00]">{contractNumber}</span> · As alterações valem só para este cliente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor de cláusulas"
            className="w-9 h-9 rounded-lg bg-[#1c202c] hover:bg-[#272c3d] text-gray-300 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {isSigned && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-200 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Este contrato já foi assinado eletronicamente. As cláusulas estão bloqueadas para preservar o documento original.
              </span>
            </div>
          )}

          {/* Quick Agreement / Notes */}
          <div className="p-3.5 rounded-xl bg-[#161924] border border-[#262b3d] space-y-1.5">
            <label
              htmlFor="custom-contract-notes"
              className="block text-xs font-bold text-white"
            >
              Observações adicionais / combinado especial (opcional)
            </label>
            <p className="text-[11px] text-gray-400">
              Ideal para acordos rápidos sem precisar alterar as cláusulas (ex: prazo estendido para pagamento do sinal, item extra combinado no WhatsApp).
            </p>
            <textarea
              id="custom-contract-notes"
              rows={2}
              disabled={isSigned || saving}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Sinal autorizado até amanhã às 10h; inclui proteção extra para TV 65 polegadas."
              className="w-full rounded-lg bg-[#0c0e14] border border-[#2a2f40] px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
            />
          </div>

          {/* Clauses Accordion */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">
                Cláusulas do contrato ({clauses.length})
              </p>
              {!isSigned && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleRestoreAll}
                    disabled={saving}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restaurar padrão</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddExtraClause}
                    disabled={saving}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#ff6a00]/15 hover:bg-[#ff6a00]/25 border border-[#ff6a00]/40 text-[#ff8f40] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar cláusula extra</span>
                  </button>
                </div>
              )}
            </div>

            {clauses.map((clause, idx) => {
              const isOpen = openKey === clause.key;
              const modified = isClauseModified(clause, idx);
              const isExtra = idx >= defaultClauses.length;

              return (
                <div
                  key={clause.key}
                  id={`clause-card-${clause.key}`}
                  className={`rounded-xl border overflow-hidden ${
                    modified
                      ? 'bg-[#1a1815] border-amber-500/40'
                      : 'bg-[#161924] border-[#262b3d]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenKey(isOpen ? null : clause.key)}
                    className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-2 hover:bg-white/[0.03] cursor-pointer"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">
                        {clause.heading || `Cláusula ${idx + 1}`}
                      </span>
                      {modified && (
                        <span className="text-[10px] font-bold text-amber-300 shrink-0">
                          {isExtra ? 'Extra' : 'Ajustada'}
                        </span>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-gray-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="p-3.5 pt-2 border-t border-white/5 space-y-2.5 bg-[#0e1017]">
                      <div>
                        <label className="text-[11px] text-gray-400 block mb-1">
                          Título da cláusula
                        </label>
                        <input
                          type="text"
                          disabled={isSigned || saving}
                          value={clause.heading}
                          onChange={(e) =>
                            handleUpdateClause(clause.key, 'heading', e.target.value)
                          }
                          className="w-full min-h-[38px] rounded-lg bg-[#141722] border border-[#2b3044] px-3 text-xs font-semibold text-white focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-gray-400 block mb-1">
                          Texto da cláusula (deixe uma linha em branco para separar parágrafos)
                        </label>
                        <textarea
                          rows={Math.min(12, Math.max(4, Math.ceil(clause.bodyText.length / 80)))}
                          disabled={isSigned || saving}
                          value={clause.bodyText}
                          onChange={(e) =>
                            handleUpdateClause(clause.key, 'bodyText', e.target.value)
                          }
                          className="w-full rounded-lg bg-[#141722] border border-[#2b3044] px-3 py-2 text-xs text-gray-100 leading-relaxed focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
                        />
                      </div>

                      {!isSigned && (
                        <div className="flex flex-wrap justify-end gap-2 pt-1">
                          {!isExtra && modified && (
                            <button
                              type="button"
                              onClick={() => handleRestoreOne(idx)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-[#30364a] text-gray-300 hover:bg-[#1e2230] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restaurar esta cláusula</span>
                            </button>
                          )}
                          {isExtra && (
                            <button
                              type="button"
                              onClick={() => handleRemoveClause(clause.key)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-red-500/35 text-red-300 hover:bg-red-500/15 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remover</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#222636] bg-[#0d0f16] flex flex-col sm:flex-row gap-2.5 justify-end shrink-0">
          <button
            type="button"
            disabled={pdfBusy || saving}
            onClick={async () => {
              setPdfBusy(true);
              try {
                await onDownloadPdf(buildNormalizedPayload());
              } finally {
                setPdfBusy(false);
              }
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] border border-[#2f3548] text-gray-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4 text-[#ff6a00]" />
            <span>{pdfBusy ? 'Gerando PDF...' : 'Baixar PDF com ajustes'}</span>
          </button>

          {!isSigned && (
            <button
              type="button"
              disabled={saving || pdfBusy}
              onClick={() => void onSave(buildNormalizedPayload())}
              className="min-h-[42px] px-5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Salvando...' : 'Salvar ajustes no link'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
