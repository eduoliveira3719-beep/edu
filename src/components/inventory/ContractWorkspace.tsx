import React, { useEffect, useState, useRef } from 'react';
import {
  ArrowLeft,
  Link2,
  Copy,
  Check,
  MessageCircle,
  ExternalLink,
  Plus,
  Trash2,
  CopyPlus,
  Truck,
  PackageCheck,
  AlertTriangle,
  History,
  FileDown,
  Lock,
  Unlock,
  Camera,
  Loader2,
  RefreshCw,
  Edit3,
  ShieldCheck,
} from 'lucide-react';
import {
  ContractItemGroup,
  InventoryCategory,
  InventoryContract,
  OccurrenceStatus,
  OccurrenceType,
  TnkUserProfile,
} from '../../types';
import {
  CONDITION_OPTIONS,
  INVENTORY_CATALOG,
  INVENTORY_CATEGORIES,
  OCCURRENCE_TYPE_LABELS,
} from '../../data/inventoryCatalog';
import {
  buildClientContractUrl,
  buildClientWhatsAppShareUrl,
  computeContractUnitStats,
  formatCollectionDate,
  formatInventoryDateTime,
  getContractStatusLabel,
  getItemGroupProgress,
} from '../../utils/inventory';
import { generateInventoryPdfReceipt } from '../../utils/inventoryPdf';
import {
  addStaffOccurrence,
  deleteContractItem,
  fetchContractById,
  generateContractClientLink,
  releaseContractDelivery,
  reopenContract,
  setContractStatus,
  toggleUnitCollected,
  updateOccurrenceStatus,
  uploadInventoryPhoto,
  upsertContractItem,
} from '../../services/inventoryContractsApi';
import { ProtectedPhoto } from './ProtectedPhoto';
import { OccurrenceModal } from './OccurrenceModal';

interface ContractWorkspaceProps {
  contract: InventoryContract;
  token: string;
  currentUser: TnkUserProfile;
  onBack: () => void;
  onEditContract: (contract: InventoryContract) => void;
  onContractUpdated: (contract: InventoryContract) => void;
  onUnauthorized: () => void;
}

type WorkspaceTab = 'overview' | 'items' | 'collection' | 'delivery' | 'occurrences' | 'history' | 'pdf';

export const ContractWorkspace: React.FC<ContractWorkspaceProps> = ({
  contract,
  token,
  currentUser,
  onBack,
  onEditContract,
  onContractUpdated,
  onUnauthorized,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Item creation / smart catalog state
  const [selectedCategory, setSelectedCategory] = useState<InventoryCategory>('Móveis');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemDesc, setItemDesc] = useState<string>('');
  const [itemCategory, setItemCategory] = useState<InventoryCategory>('Móveis');
  const [itemQty, setItemQty] = useState<number>(1);
  const [itemCondition, setItemCondition] = useState<string>(CONDITION_OPTIONS[0]);
  const [itemNotes, setItemNotes] = useState<string>('');
  const [itemPhotoIds, setItemPhotoIds] = useState<string[]>([]);
  const [photoUploading, setPhotoUploading] = useState<boolean>(false);
  const itemFileRef = useRef<HTMLInputElement>(null);

  // Collection filter
  const [collectionFilter, setCollectionFilter] = useState<'all' | 'collected' | 'pending'>('all');

  // Occurrence modal & resolution notes
  const [occModalOpen, setOccModalOpen] = useState<boolean>(false);
  const [resolutionDrafts, setResolutionDrafts] = useState<Record<string, string>>({});

  // Live polling for real-time delivery tracking
  useEffect(() => {
    if (contract.status !== 'entrega_em_andamento' && activeTab !== 'delivery') return;
    const timer = window.setInterval(() => {
      void fetchContractById(token, contract.id).then((res) => {
        if (res.unauthorized) {
          onUnauthorized();
          return;
        }
        if (res.ok && res.contract && res.contract.updatedAt !== contract.updatedAt) {
          onContractUpdated(res.contract);
        }
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [token, contract.id, contract.status, contract.updatedAt, activeTab, onContractUpdated, onUnauthorized]);

  const can = (perm: keyof TnkUserProfile['permissions']) =>
    currentUser.role === 'admin' || !!currentUser.permissions[perm];

  const isLocked = contract.status === 'finalizado';
  const stats = computeContractUnitStats(contract);
  const clientUrl = contract.clientToken
    ? buildClientContractUrl(window.location.origin, contract.clientToken)
    : '';

  const showSuccess = (msg: string) => {
    setError('');
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3500);
  };

  const handleApiError = (res: { unauthorized?: boolean; error?: string }) => {
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    setFeedback('');
    setError(res.error || 'Não foi possível concluir a operação.');
  };

  const handleManualRefresh = async () => {
    setBusy(true);
    const res = await fetchContractById(token, contract.id);
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess('Dados sincronizados com o servidor.');
    } else {
      handleApiError(res);
    }
  };

  const handleGenerateLink = async (regenerate = false) => {
    setBusy(true);
    const res = await generateContractClientLink(token, contract.id, regenerate);
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess(regenerate ? 'Novo link exclusivo gerado.' : 'Link exclusivo do cliente gerado.');
    } else {
      handleApiError(res);
    }
  };

  const handleCopyClientLink = async () => {
    if (!clientUrl) return;
    try {
      await navigator.clipboard.writeText(clientUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setError('Não foi possível copiar automaticamente. Copie o link exibido abaixo.');
    }
  };

  const handlePhotoUploadForItem = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    setError('');
    const res = await uploadInventoryPhoto(file, { bearerToken: token, contractId: contract.id });
    setPhotoUploading(false);
    if (itemFileRef.current) itemFileRef.current.value = '';
    if (!res.ok || !res.photoId) {
      setError(res.error || 'Erro ao enviar fotografia.');
      return;
    }
    setItemPhotoIds((prev) => [...prev, res.photoId!]);
  };

  const resetItemForm = () => {
    setEditingItemId(null);
    setItemDesc('');
    setItemQty(1);
    setItemCondition(CONDITION_OPTIONS[0]);
    setItemNotes('');
    setItemPhotoIds([]);
  };

  const handleQuickAddPreset = async (presetName: string, category: InventoryCategory, qty: number, condition?: string) => {
    if (isLocked || !can('canEditItems')) return;
    setBusy(true);
    const res = await upsertContractItem(token, contract.id, {
      description: presetName,
      category,
      quantity: qty,
      conditionNote: condition || CONDITION_OPTIONS[0],
      notes: '',
      photoIds: [],
    });
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess(`${presetName} (${qty} un.) adicionado.`);
    } else {
      handleApiError(res);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemDesc.trim()) return;
    setBusy(true);
    const res = await upsertContractItem(token, contract.id, {
      id: editingItemId || undefined,
      description: itemDesc.trim(),
      category: itemCategory,
      quantity: itemQty,
      conditionNote: itemCondition.trim() || CONDITION_OPTIONS[0],
      notes: itemNotes.trim(),
      photoIds: itemPhotoIds,
    });
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess(editingItemId ? 'Item atualizado.' : 'Item cadastrado.');
      resetItemForm();
    } else {
      handleApiError(res);
    }
  };

  const handleDuplicateItem = async (group: ContractItemGroup) => {
    setBusy(true);
    const res = await upsertContractItem(token, contract.id, {
      description: `${group.description} (cópia)`,
      category: group.category,
      quantity: group.quantity,
      conditionNote: group.conditionNote,
      notes: group.notes,
      photoIds: [],
    });
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess('Item duplicado com sucesso.');
    } else {
      handleApiError(res);
    }
  };

  const handleDeleteItem = async (group: ContractItemGroup) => {
    setBusy(true);
    const res = await deleteContractItem(token, contract.id, group.id);
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess('Item removido.');
    } else {
      handleApiError(res);
    }
  };

  const handleToggleCollected = async (itemId: string, unitId: string, nextCollected: boolean) => {
    setBusy(true);
    const res = await toggleUnitCollected(token, contract.id, itemId, unitId, nextCollected);
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
    } else {
      handleApiError(res);
    }
  };

  const handleSetInTransit = async () => {
    setBusy(true);
    const res = await setContractStatus(token, contract.id, 'em_transporte');
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess('Mudança marcada como Em Transporte.');
    } else {
      handleApiError(res);
    }
  };

  const handleReleaseDelivery = async () => {
    setBusy(true);
    const res = await releaseContractDelivery(token, contract.id);
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess('Conferência de entrega liberada para o cliente!');
    } else {
      handleApiError(res);
    }
  };

  const handleReopen = async () => {
    setBusy(true);
    const res = await reopenContract(token, contract.id);
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess('Contrato reaberto pela administração.');
    } else {
      handleApiError(res);
    }
  };

  const handleCreateStaffOccurrence = async (payload: {
    type: OccurrenceType;
    itemId?: string;
    unitId?: string;
    description: string;
    photoIds: string[];
  }) => {
    setBusy(true);
    const res = await addStaffOccurrence(token, contract.id, payload);
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      setOccModalOpen(false);
      showSuccess('Ocorrência registrada.');
    } else {
      handleApiError(res);
    }
  };

  const handleUpdateOccStatus = async (occId: string, status: OccurrenceStatus) => {
    setBusy(true);
    const res = await updateOccurrenceStatus(
      token,
      contract.id,
      occId,
      status,
      resolutionDrafts[occId] ?? ''
    );
    setBusy(false);
    if (res.ok && res.contract) {
      onContractUpdated(res.contract);
      showSuccess('Ocorrência atualizada.');
    } else {
      handleApiError(res);
    }
  };

  const filteredCollectionGroups = contract.items
    .map((group) => {
      const units = group.units.filter((u) => {
        if (collectionFilter === 'collected') return u.collected;
        if (collectionFilter === 'pending') return !u.collected;
        return true;
      });
      return { group, units };
    })
    .filter((entry) => entry.units.length > 0);

  return (
    <div className="space-y-6">
      {/* Top Contract Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#232736]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 rounded-lg bg-[#161923] hover:bg-[#222636] text-xs font-semibold text-gray-200 border border-[#2a2f40] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar
            </button>
            <span className="font-mono text-xs font-bold text-[#ff6a00]">{contract.contractNumber}</span>
            <span aria-hidden="true" className="text-gray-600">·</span>
            <span className="text-xs font-semibold text-gray-300">{getContractStatusLabel(contract.status)}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white">{contract.clientName}</h1>
          <p className="text-xs text-gray-400">
            {contract.originCity} ➔ {contract.destinationCity} · Coleta: {formatCollectionDate(contract.collectionDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={busy}
            className="px-3.5 py-2.5 rounded-xl bg-[#161923] hover:bg-[#222636] border border-[#2a2f40] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#ff6a00] ${busy ? 'animate-spin' : ''}`} />
            Atualizar
          </button>

          {!isLocked && can('canCreateContracts') && (
            <button
              type="button"
              onClick={() => onEditContract(contract)}
              className="px-3.5 py-2.5 rounded-xl bg-[#161923] hover:bg-[#222636] border border-[#2a2f40] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Editar Dados
            </button>
          )}

          {isLocked && can('canReopenContract') && (
            <button
              type="button"
              onClick={() => void handleReopen()}
              className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-bold text-amber-300 flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px]"
            >
              <Unlock className="w-3.5 h-3.5" />
              Reabrir Contrato
            </button>
          )}

          <button
            type="button"
            onClick={() => void generateInventoryPdfReceipt(contract)}
            className="px-4 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <FileDown className="w-4 h-4" />
            Baixar PDF
          </button>
        </div>
      </div>

      {/* Inline Feedback */}
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/30 text-green-300 text-xs font-semibold">
          {feedback}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#222634]">
        {(
          [
            { id: 'overview', label: 'Resumo & Link', icon: Link2 },
            { id: 'items', label: `Itens (${stats.totalUnits})`, icon: PackageCheck },
            { id: 'collection', label: `Coleta (${stats.collectionPercent}%)`, icon: Truck },
            { id: 'delivery', label: `Entrega ao Vivo (${stats.deliveryPercent}%)`, icon: ShieldCheck },
            { id: 'occurrences', label: `Ocorrências (${stats.openOccurrences})`, icon: AlertTriangle },
            { id: 'history', label: 'Histórico', icon: History },
            { id: 'pdf', label: 'Comprovante PDF', icon: FileDown },
          ] as Array<{ id: WorkspaceTab; label: string; icon: React.FC<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer min-h-[42px] ${
                active
                  ? 'bg-[#ff6a00] text-white'
                  : 'bg-[#14161f] text-gray-400 hover:text-white border border-[#232736]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: RESUMO & LINK DO CLIENTE */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Unidades cadastradas', value: stats.totalUnits, tone: 'text-white' },
              { label: 'Coletadas', value: `${stats.collectedUnits} (${stats.collectionPercent}%)`, tone: 'text-[#ff6a00]' },
              { label: 'Recebidas', value: `${stats.receivedUnits} (${stats.deliveryPercent}%)`, tone: 'text-green-400' },
              { label: 'Pendentes entrega', value: stats.pendingDeliveryUnits, tone: 'text-amber-300' },
              { label: 'Ocorrências abertas', value: stats.openOccurrences, tone: stats.openOccurrences > 0 ? 'text-red-400' : 'text-gray-300' },
            ].map((m) => (
              <div key={m.label} className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
                <p className="text-[11px] font-medium text-gray-400">{m.label}</p>
                <p className={`text-xl font-black mt-1 tabular-nums ${m.tone}`}>{m.value}</p>
              </div>
            ))}
          </div>

          {/* Client Link Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Link2 className="w-5 h-5 text-[#ff6a00]" />
                  Link Exclusivo do Cliente
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  Token aleatório de 192 bits. O cliente acessa sem senha e nunca visualiza outros contratos.
                </p>
              </div>

              {!contract.clientToken && can('canCreateContracts') && (
                <button
                  type="button"
                  onClick={() => void handleGenerateLink(false)}
                  disabled={busy}
                  className="px-5 py-3 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer whitespace-nowrap min-h-[44px]"
                >
                  Gerar Link do Cliente
                </button>
              )}
            </div>

            {clientUrl && (
              <div className="space-y-3 pt-2 border-t border-[#222636]">
                <p className="p-3 rounded-xl bg-[#0c0e14] border border-[#262a3a] font-mono text-xs text-gray-200 break-all">
                  {clientUrl}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyClientLink()}
                    className="px-4 py-2.5 rounded-xl bg-[#1e2230] hover:bg-[#2a3044] text-white text-xs font-bold flex items-center gap-2 cursor-pointer min-h-[44px]"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4 text-[#ff6a00]" />}
                    {copiedLink ? 'Link Copiado' : 'Copiar Link'}
                  </button>

                  <a
                    href={buildClientWhatsAppShareUrl(contract.clientWhatsapp, clientUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-[#25d366]/15 hover:bg-[#25d366]/25 text-[#25d366] border border-[#25d366]/40 text-xs font-bold flex items-center gap-2 min-h-[44px]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Enviar pelo WhatsApp
                  </a>

                  <a
                    href={clientUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-[#0c0e14] hover:bg-[#1a1d28] text-gray-200 border border-[#2a2f40] text-xs font-bold flex items-center gap-2 min-h-[44px]"
                  >
                    <ExternalLink className="w-4 h-4 text-[#ff6a00]" />
                    Abrir como Cliente
                  </a>

                  {can('canCreateContracts') && (
                    <button
                      type="button"
                      onClick={() => void handleGenerateLink(true)}
                      disabled={busy}
                      className="px-4 py-2.5 rounded-xl bg-[#0c0e14] hover:bg-[#1a1d28] text-gray-400 hover:text-amber-300 border border-[#2a2f40] text-xs font-semibold cursor-pointer min-h-[44px]"
                    >
                      Renovar Token
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Workflow Stage Controls */}
          <div className="p-5 sm:p-6 rounded-2xl bg-[#14161f] border border-[#262a3a] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                {contract.deliveryReleased ? (
                  <Unlock className="w-5 h-5 text-green-400" />
                ) : (
                  <Lock className="w-5 h-5 text-amber-400" />
                )}
                Liberação da Conferência de Entrega
              </h2>
              <p className="text-xs text-gray-400">
                {contract.deliveryReleased
                  ? `Liberada em ${formatInventoryDateTime(contract.deliveryReleasedAt)} por ${contract.deliveryReleasedBy || 'Equipe TNK'}.`
                  : 'Bloqueada para o cliente até a equipe TNK liberar após a chegada no destino.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isLocked && contract.status === 'coleta_em_andamento' && can('canToggleCollection') && (
                <button
                  type="button"
                  onClick={() => void handleSetInTransit()}
                  disabled={busy}
                  className="px-4 py-2.5 rounded-xl bg-[#1e2230] hover:bg-[#2a3044] text-white text-xs font-bold cursor-pointer min-h-[44px]"
                >
                  Marcar Em Transporte
                </button>
              )}

              {!contract.deliveryReleased && !isLocked && can('canReleaseDelivery') && (
                <button
                  type="button"
                  onClick={() => void handleReleaseDelivery()}
                  disabled={busy || stats.collectedUnits === 0}
                  className="px-5 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer disabled:opacity-50 min-h-[44px]"
                >
                  Liberar Conferência de Entrega
                </button>
              )}
            </div>
          </div>

          {/* Addresses & Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-1">
              <p className="text-gray-400 font-semibold">Origem</p>
              <p className="text-sm font-bold text-white">{contract.originCity}</p>
              <p className="text-gray-300">{contract.originAddress || 'Endereço não informado'}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-1">
              <p className="text-gray-400 font-semibold">Destino</p>
              <p className="text-sm font-bold text-white">{contract.destinationCity}</p>
              <p className="text-gray-300">{contract.destinationAddress || 'Endereço não informado'}</p>
            </div>
          </div>
          {contract.notes && (
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] text-xs text-gray-300">
              <span className="font-bold text-white">Observações do contrato: </span>
              {contract.notes}
            </div>
          )}
        </div>
      )}

      {/* TAB: ITENS & CATÁLOGO INTELIGENTE */}
      {activeTab === 'items' && (
        <div className="space-y-6">
          {!isLocked && can('canEditItems') && (
            <>
              {/* Quick Smart Catalog */}
              <div className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-3">
                <h2 className="text-sm font-bold text-white">Catálogo Rápido por Categoria</h2>
                <div className="flex flex-wrap gap-1.5">
                  {INVENTORY_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setItemCategory(cat);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                        selectedCategory === cat
                          ? 'bg-[#ff6a00] text-white'
                          : 'bg-[#0c0e14] text-gray-400 hover:text-white border border-[#262a3a]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-1">
                  {INVENTORY_CATALOG.filter((p) => p.category === selectedCategory).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleQuickAddPreset(preset.name, preset.category, preset.defaultQuantity, preset.defaultCondition)
                      }
                      className="p-2.5 rounded-xl bg-[#0c0e14] hover:bg-[#1c2030] border border-[#262a3a] text-left transition cursor-pointer min-h-[48px]"
                    >
                      <span className="text-xs font-semibold text-white block truncate">{preset.name}</span>
                      <span className="text-[11px] text-gray-400 tabular-nums">+{preset.defaultQuantity} un.</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom / Edit Item Form */}
              <form onSubmit={handleSaveItem} className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#ff6a00]" />
                    {editingItemId ? 'Editar Item Cadastrado' : 'Adicionar Item Personalizado'}
                  </h2>
                  {editingItemId && (
                    <button type="button" onClick={resetItemForm} className="text-xs text-gray-400 hover:text-white cursor-pointer">
                      Cancelar edição
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label htmlFor="it-desc" className="text-xs text-gray-400 block mb-1">Descrição *</label>
                    <input
                      id="it-desc"
                      type="text"
                      required
                      value={itemDesc}
                      onChange={(e) => setItemDesc(e.target.value)}
                      placeholder="Ex: Cadeira de madeira, Televisão 55..."
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="it-cat" className="text-xs text-gray-400 block mb-1">Categoria</label>
                    <select
                      id="it-cat"
                      value={itemCategory}
                      onChange={(e) => setItemCategory(e.target.value as InventoryCategory)}
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
                    >
                      {INVENTORY_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="it-qty" className="text-xs text-gray-400 block mb-1">Quantidade</label>
                    <input
                      id="it-qty"
                      type="number"
                      min={1}
                      max={200}
                      value={itemQty}
                      onChange={(e) => setItemQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-end">
                    <input
                      ref={itemFileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handlePhotoUploadForItem(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => itemFileRef.current?.click()}
                      disabled={photoUploading}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#0c0e14] hover:bg-[#1a1d28] border border-[#2a2f40] text-xs font-semibold text-gray-200 flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
                    >
                      {photoUploading ? <Loader2 className="w-4 h-4 animate-spin text-[#ff6a00]" /> : <Camera className="w-4 h-4 text-[#ff6a00]" />}
                      Foto ({itemPhotoIds.length})
                    </button>
                  </div>
                  <div className="sm:col-span-6">
                    <label htmlFor="it-cond" className="text-xs text-gray-400 block mb-1">Estado de conservação</label>
                    <input
                      id="it-cond"
                      type="text"
                      value={itemCondition}
                      onChange={(e) => setItemCondition(e.target.value)}
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label htmlFor="it-notes" className="text-xs text-gray-400 block mb-1">Observações</label>
                    <input
                      id="it-notes"
                      type="text"
                      value={itemNotes}
                      onChange={(e) => setItemNotes(e.target.value)}
                      placeholder="Ex: Embalado com plástico-bolha e manta..."
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {CONDITION_OPTIONS.slice(0, 4).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setItemCondition(opt)}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0c0e14] hover:bg-[#1e2230] border border-[#262a3a] text-gray-300 cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={busy || photoUploading}
                    className="px-5 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer min-h-[44px]"
                  >
                    {editingItemId ? 'Salvar Alterações' : 'Adicionar Item'}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* Items list */}
          <div className="space-y-3">
            {contract.items.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center text-sm text-gray-400">
                Nenhum item cadastrado ainda. Use o catálogo rápido ou o formulário acima.
              </div>
            ) : (
              contract.items.map((group) => {
                const prog = getItemGroupProgress(group);
                return (
                  <div key={group.id} className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                          <span className="font-mono font-bold text-[#ff6a00]">#{String(group.itemNumber).padStart(2, '0')}</span>
                          <span aria-hidden="true">·</span>
                          <span>{group.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-white font-semibold">{group.quantity} un.</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Coletadas: {prog.collected}/{prog.total}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-green-400">Recebidas: {prog.received}/{prog.collected || prog.total}</span>
                        </div>
                        <h3 className="text-base font-bold text-white">{group.description}</h3>
                        <p className="text-xs text-gray-300">{group.conditionNote}{group.notes ? ` · ${group.notes}` : ''}</p>
                      </div>

                      {!isLocked && can('canEditItems') && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItemId(group.id);
                              setItemDesc(group.description);
                              setItemCategory(group.category);
                              setItemQty(group.quantity);
                              setItemCondition(group.conditionNote);
                              setItemNotes(group.notes);
                              setItemPhotoIds(group.photoIds || []);
                            }}
                            className="p-2 rounded-lg bg-[#0c0e14] hover:bg-[#1e2230] border border-[#2a2f40] text-gray-300 cursor-pointer"
                            aria-label={`Editar ${group.description}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicateItem(group)}
                            className="p-2 rounded-lg bg-[#0c0e14] hover:bg-[#1e2230] border border-[#2a2f40] text-gray-300 cursor-pointer"
                            aria-label={`Duplicar ${group.description}`}
                          >
                            <CopyPlus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteItem(group)}
                            className="p-2 rounded-lg bg-[#0c0e14] hover:bg-red-500/20 border border-[#2a2f40] text-gray-400 hover:text-red-400 cursor-pointer"
                            aria-label={`Excluir ${group.description}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {group.photoIds?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {group.photoIds.map((pid) => (
                          <ProtectedPhoto key={pid} photoId={pid} bearerToken={token} alt={group.description} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB: CONTROLE DA COLETA (otimizado para celular no carregamento) */}
      {activeTab === 'collection' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Total cadastrados</p>
              <p className="text-2xl font-black text-white tabular-nums mt-0.5">{stats.totalUnits}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Total coletado</p>
              <p className="text-2xl font-black text-[#ff6a00] tabular-nums mt-0.5">{stats.collectedUnits}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Total pendente</p>
              <p className="text-2xl font-black text-amber-300 tabular-nums mt-0.5">{stats.pendingCollectionUnits}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Percentual da coleta</p>
              <p className="text-2xl font-black text-white tabular-nums mt-0.5">{stats.collectionPercent}%</p>
            </div>
          </div>

          <div className="h-3 rounded-full bg-[#14161f] border border-[#262a3a] overflow-hidden">
            <div className="h-full bg-[#ff6a00] transition-all duration-300" style={{ width: `${stats.collectionPercent}%` }} />
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-[#14161f] border border-[#262a3a] rounded-xl w-fit">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'collected', label: 'Coletados' },
              { id: 'pending', label: 'Pendentes' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCollectionFilter(f.id as 'all' | 'collected' | 'pending')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer min-h-[38px] ${
                  collectionFilter === f.id ? 'bg-[#ff6a00] text-white' : 'text-gray-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredCollectionGroups.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center text-sm text-gray-400">
              Nenhuma unidade encontrada neste filtro.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCollectionGroups.map(({ group, units }) => (
                <div key={group.id} className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span className="font-bold text-white text-sm">
                      #{String(group.itemNumber).padStart(2, '0')} {group.description}
                    </span>
                    <span className="tabular-nums">{group.category} · {units.length} exibida(s)</span>
                  </div>

                  <div className="space-y-2">
                    {units.map((unit) => {
                      const canToggle = !isLocked && (unit.collected ? can('canUncheckCollection') : can('canToggleCollection'));
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          disabled={!canToggle || busy}
                          onClick={() => void handleToggleCollected(group.id, unit.id, !unit.collected)}
                          className={`w-full p-3.5 rounded-xl border text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition min-h-[52px] ${
                            unit.collected
                              ? 'bg-[#ff6a00]/15 border-[#ff6a00]/60 text-white'
                              : 'bg-[#0c0e14] border-[#2a2f40] text-gray-200 hover:border-[#ff6a00]/60'
                          } ${canToggle ? 'cursor-pointer' : 'opacity-65 cursor-not-allowed'}`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
                                unit.collected
                                  ? 'bg-[#ff6a00] border-[#ff6a00] text-white'
                                  : 'border-gray-500 bg-transparent'
                              }`}
                            >
                              {unit.collected && <Check className="w-4 h-4 stroke-[3]" />}
                            </span>
                            <span className="text-sm font-semibold">{unit.label}</span>
                          </div>
                          <span className="text-xs text-gray-300 pl-9 sm:pl-0">
                            {unit.collected
                              ? `Coletado ${formatInventoryDateTime(unit.collectedAt)} · ${unit.collectedByName || 'TNK'}`
                              : 'Toque: Coletado e colocado no caminhão'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: ENTREGA EM TEMPO REAL */}
      {activeTab === 'delivery' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Total coletado</p>
              <p className="text-2xl font-black text-white tabular-nums mt-0.5">{stats.collectedUnits}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Total entregue</p>
              <p className="text-2xl font-black text-green-400 tabular-nums mt-0.5">{stats.receivedUnits}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Pendente</p>
              <p className="text-2xl font-black text-amber-300 tabular-nums mt-0.5">{stats.pendingDeliveryUnits}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Percentual de entrega</p>
              <p className="text-2xl font-black text-white tabular-nums mt-0.5">{stats.deliveryPercent}%</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a]">
              <p className="text-[11px] text-gray-400">Ocorrências</p>
              <p className="text-2xl font-black text-red-400 tabular-nums mt-0.5">{contract.occurrences.length}</p>
            </div>
          </div>

          {!contract.deliveryReleased && !isLocked && (
            <div className="p-6 rounded-2xl bg-[#14161f] border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white">Entrega ainda bloqueada para o cliente</h3>
                <p className="text-xs text-gray-400 mt-1">
                  Ao liberar, o cliente verá a confirmação de chegada no mesmo link e poderá dar baixa item por item em tempo real.
                </p>
              </div>
              {can('canReleaseDelivery') && (
                <button
                  type="button"
                  onClick={() => void handleReleaseDelivery()}
                  disabled={busy || stats.collectedUnits === 0}
                  className="px-5 py-3 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer whitespace-nowrap min-h-[46px]"
                >
                  Liberar Conferência de Entrega
                </button>
              )}
            </div>
          )}

          <div className="space-y-3">
            {contract.items.map((group) => {
              const collectedUnits = group.units.filter((u) => u.collected);
              if (collectedUnits.length === 0) return null;
              const recCount = collectedUnits.filter((u) => u.received).length;
              return (
                <div key={group.id} className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white text-sm">{group.description}</span>
                    <span className="tabular-nums font-semibold text-green-400">
                      {recCount} de {collectedUnits.length} recebida(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {collectedUnits.map((unit) => (
                      <div
                        key={unit.id}
                        className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                          unit.received
                            ? 'bg-green-500/10 border-green-500/40 text-green-200'
                            : 'bg-[#0c0e14] border-[#262a3a] text-gray-300'
                        }`}
                      >
                        <span className="font-semibold">{unit.label}</span>
                        <span>{unit.received ? formatInventoryDateTime(unit.receivedAt) : 'Pendente'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: OCORRÊNCIAS */}
      {activeTab === 'occurrences' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Registro e Tratativa de Ocorrências</h2>
            {can('canManageOccurrences') && (
              <button
                type="button"
                onClick={() => setOccModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer min-h-[42px]"
              >
                <Plus className="w-4 h-4" />
                Registrar Ocorrência
              </button>
            )}
          </div>

          {contract.occurrences.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center text-sm text-gray-400">
              Nenhuma ocorrência registrada neste contrato.
            </div>
          ) : (
            <div className="space-y-3">
              {contract.occurrences.map((occ) => (
                <div key={occ.id} className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#ff6a00]">{OCCURRENCE_TYPE_LABELS[occ.type] || occ.type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-white font-semibold">{occ.itemLabel || 'Geral'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{occ.reportedByName} ({occ.reportedByRole === 'client' ? 'Cliente' : 'TNK'})</span>
                    </div>
                    <span>{formatInventoryDateTime(occ.createdAt)}</span>
                  </div>

                  <p className="text-sm text-gray-200">{occ.description}</p>

                  {occ.photoIds?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {occ.photoIds.map((pid) => (
                        <ProtectedPhoto key={pid} photoId={pid} bearerToken={token} alt="Foto da ocorrência" />
                      ))}
                    </div>
                  )}

                  {occ.resolutionNote && (
                    <p className="text-xs text-green-300 bg-green-500/10 border border-green-500/25 rounded-xl p-2.5">
                      <strong>Tratativa TNK:</strong> {occ.resolutionNote}
                    </p>
                  )}

                  {can('canManageOccurrences') && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#222636]">
                      <input
                        type="text"
                        placeholder="Escrever tratativa / observação..."
                        value={resolutionDrafts[occ.id] ?? occ.resolutionNote ?? ''}
                        onChange={(e) => setResolutionDrafts((d) => ({ ...d, [occ.id]: e.target.value }))}
                        className="flex-1 bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#ff6a00]"
                      />
                      <div className="flex gap-1.5">
                        {(['aberta', 'em_analise', 'resolvida'] as OccurrenceStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateOccStatus(occ.id, st)}
                            className={`px-3 py-2 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                              occ.status === st
                                ? 'bg-[#ff6a00] text-white'
                                : 'bg-[#0c0e14] text-gray-300 border border-[#2a2f40] hover:text-white'
                            }`}
                          >
                            {st === 'aberta' ? 'Aberta' : st === 'em_analise' ? 'Em análise' : 'Resolvida'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: HISTÓRICO & AUDITORIA */}
      {activeTab === 'history' && (
        <div className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-3">
          <h2 className="text-base font-bold text-white">Histórico Completo de Operações</h2>
          <div className="divide-y divide-[#222636]">
            {(contract.history || []).map((h) => (
              <div key={h.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <div>
                  <span className="font-bold text-white">{h.action}</span>
                  <span aria-hidden="true" className="text-gray-600 mx-2">·</span>
                  <span className="text-gray-300">{h.detail}</span>
                </div>
                <div className="text-gray-400 whitespace-nowrap">
                  {h.actorName} ({h.actorRole === 'client' ? 'Cliente' : h.actorRole === 'admin' ? 'Admin' : 'Equipe'}) · {formatInventoryDateTime(h.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: COMPROVANTE PDF */}
      {activeTab === 'pdf' && (
        <div className="p-6 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
          <h2 className="text-base font-bold text-white">Comprovante Oficial em PDF</h2>
          <p className="text-xs text-gray-300 leading-relaxed max-w-2xl">
            Gera o documento oficial com a logo da TNK Transportes e Logística, dados do contrato, relação completa de itens coletados e recebidos unidade por unidade, pendências, ocorrências, data/hora, confirmação eletrônica e aviso legal de não renúncia a direitos sobre avarias ou ocorrências.
          </p>
          <button
            type="button"
            onClick={() => void generateInventoryPdfReceipt(contract)}
            className="px-6 py-3.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-bold flex items-center gap-2 cursor-pointer min-h-[48px]"
          >
            <FileDown className="w-5 h-5" />
            Gerar e Baixar Comprovante PDF
          </button>
        </div>
      )}

      <OccurrenceModal
        isOpen={occModalOpen}
        items={contract.items}
        contractId={contract.id}
        bearerToken={token}
        saving={busy}
        error={error}
        onClose={() => setOccModalOpen(false)}
        onSubmit={(payload) => void handleCreateStaffOccurrence(payload)}
      />
    </div>
  );
};
