import React, { useState, useEffect, useCallback } from 'react';
import {
  ClipboardCheck,
  Plus,
  Search,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  ArrowLeft,
  Save,
  Lock,
  Unlock,
  RefreshCw,
  MessageCircle,
  PackageCheck,
} from 'lucide-react';
import { DigitalInventory, InventoryItem } from '../types';
import {
  buildInventoryShareUrl,
  canAdminEditInventory,
  computeInventoryStats,
  formatCollectionDate,
  formatInventoryDateTime,
  getNextItemNumber,
} from '../utils/inventory';
import {
  createServerInventory,
  fetchServerInventories,
  reopenServerInventory,
  updateServerInventory,
} from '../services/api';

interface AdminInventoryManagerProps {
  adminToken: string | null;
  serverMode: boolean | null;
  onUnauthorized: () => void;
  onOpenClientPreview?: (code: string) => void;
}

const CONDITION_PRESETS = [
  'Bom estado de conservação.',
  'Pequeno risco na lateral direita.',
  'Avaria preexistente na parte superior.',
  'Embalado e protegido pela equipe TNK.',
];

export const AdminInventoryManager: React.FC<AdminInventoryManagerProps> = ({
  adminToken,
  serverMode,
  onUnauthorized,
  onOpenClientPreview,
}) => {
  const [inventories, setInventories] = useState<DigitalInventory[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'em_andamento' | 'finalizado'>('todos');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Mode: list | create | edit
  const [viewMode, setViewMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editingInventory, setEditingInventory] = useState<DigitalInventory | null>(null);

  // Form fields
  const [clientName, setClientName] = useState<string>('');
  const [originCity, setOriginCity] = useState<string>('');
  const [destinationCity, setDestinationCity] = useState<string>('');
  const [collectionDate, setCollectionDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [items, setItems] = useState<InventoryItem[]>([]);

  // Quick-add row state
  const [newItemDescription, setNewItemDescription] = useState<string>('');
  const [newItemCondition, setNewItemCondition] = useState<string>('Bom estado de conservação.');
  const [newItemCollected, setNewItemCollected] = useState<boolean>(false);

  const loadInventories = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    const res = await fetchServerInventories(serverMode ? adminToken : null);
    setIsLoading(false);
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível carregar os inventários.');
      return;
    }
    setInventories(res.inventories || []);
  }, [adminToken, serverMode, onUnauthorized]);

  useEffect(() => {
    void loadInventories();
  }, [loadInventories]);

  const startCreateNew = () => {
    setErrorMsg('');
    setFeedbackMsg('');
    setEditingInventory(null);
    setClientName('');
    setOriginCity('');
    setDestinationCity('');
    setCollectionDate(new Date().toISOString().split('T')[0]);
    setItems([]);
    setNewItemDescription('');
    setNewItemCondition('Bom estado de conservação.');
    setNewItemCollected(false);
    setViewMode('create');
  };

  const startEditInventory = (inv: DigitalInventory) => {
    setErrorMsg('');
    setFeedbackMsg('');
    setEditingInventory(inv);
    setClientName(inv.clientName);
    setOriginCity(inv.originCity);
    setDestinationCity(inv.destinationCity);
    setCollectionDate(inv.collectionDate);
    setItems(inv.items.map((it) => ({ ...it })));
    setNewItemDescription('');
    setNewItemCondition('Bom estado de conservação.');
    setNewItemCollected(false);
    setViewMode('edit');
  };

  const handleAddItem = () => {
    const desc = newItemDescription.trim();
    if (!desc) {
      setErrorMsg('Digite a descrição do item antes de adicionar.');
      return;
    }
    setErrorMsg('');
    const nextNum = getNextItemNumber(items);
    const now = new Date().toISOString();
    const added: InventoryItem = {
      id: `ITEM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      itemNumber: nextNum,
      description: desc,
      collected: newItemCollected,
      collectedAt: newItemCollected ? now : null,
      conditionNote: newItemCondition.trim(),
      received: false,
      receivedAt: null,
    };
    setItems((prev) => [...prev, added]);
    setNewItemDescription('');
    setNewItemCondition('Bom estado de conservação.');
    setNewItemCollected(false);
  };

  const handleUpdateItemField = <K extends keyof InventoryItem>(
    itemId: string,
    field: K,
    value: InventoryItem[K]
  ) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        if (field === 'collected') {
          const isCollected = Boolean(value);
          return {
            ...it,
            collected: isCollected,
            collectedAt: isCollected ? it.collectedAt || new Date().toISOString() : null,
          };
        }
        return { ...it, [field]: value };
      })
    );
  };

  const handleRemoveItem = (itemId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleSaveInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');

    if (!clientName.trim() || !originCity.trim() || !destinationCity.trim() || !collectionDate) {
      setErrorMsg('Preencha nome do cliente, cidade de origem, cidade de destino e data da coleta.');
      return;
    }

    // If admin typed an item description in the quick-add input without clicking "+", include it automatically
    let finalItems = [...items];
    if (newItemDescription.trim()) {
      const now = new Date().toISOString();
      finalItems.push({
        id: `ITEM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        itemNumber: getNextItemNumber(finalItems),
        description: newItemDescription.trim(),
        collected: newItemCollected,
        collectedAt: newItemCollected ? now : null,
        conditionNote: newItemCondition.trim(),
        received: false,
        receivedAt: null,
      });
    }

    if (finalItems.length === 0) {
      setErrorMsg('Cadastre pelo menos um item no inventário antes de salvar.');
      return;
    }

    setIsSaving(true);

    if (viewMode === 'create') {
      const res = await createServerInventory(serverMode ? adminToken : null, {
        clientName: clientName.trim(),
        originCity: originCity.trim(),
        destinationCity: destinationCity.trim(),
        collectionDate,
        items: finalItems.map((it) => ({
          id: it.id,
          itemNumber: it.itemNumber,
          description: it.description,
          collected: it.collected,
          conditionNote: it.conditionNote,
        })),
      });
      setIsSaving(false);

      if (res.unauthorized) {
        onUnauthorized();
        return;
      }
      if (!res.ok || !res.inventory) {
        setErrorMsg(res.error || 'Erro ao criar o inventário.');
        return;
      }

      setInventories((prev) => [res.inventory!, ...prev]);
      setEditingInventory(res.inventory);
      setItems(res.inventory.items);
      setNewItemDescription('');
      setNewItemCondition('Bom estado de conservação.');
      setNewItemCollected(false);
      setViewMode('edit');
      setFeedbackMsg(`Inventário criado! Link exclusivo gerado para ${res.inventory.clientName}.`);
      return;
    }

    if (viewMode === 'edit' && editingInventory) {
      const res = await updateServerInventory(serverMode ? adminToken : null, {
        id: editingInventory.id,
        clientName: clientName.trim(),
        originCity: originCity.trim(),
        destinationCity: destinationCity.trim(),
        collectionDate,
        items: finalItems,
      });
      setIsSaving(false);

      if (res.unauthorized) {
        onUnauthorized();
        return;
      }
      if (!res.ok || !res.inventory) {
        setErrorMsg(res.error || 'Erro ao salvar alterações do inventário.');
        return;
      }

      setInventories((prev) =>
        prev.map((inv) => (inv.id === res.inventory!.id ? res.inventory! : inv))
      );
      setEditingInventory(res.inventory);
      setItems(res.inventory.items);
      setNewItemDescription('');
      setNewItemCondition('Bom estado de conservação.');
      setNewItemCollected(false);
      setFeedbackMsg('Alterações salvas com sucesso.');
    }
  };

  const handleReopenInventory = async (inv: DigitalInventory) => {
    setIsSaving(true);
    setErrorMsg('');
    const res = await reopenServerInventory(serverMode ? adminToken : null, inv.id);
    setIsSaving(false);
    if (res.unauthorized) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.inventory) {
      setErrorMsg(res.error || 'Não foi possível reabrir o inventário.');
      return;
    }
    setInventories((prev) =>
      prev.map((item) => (item.id === res.inventory!.id ? res.inventory! : item))
    );
    if (editingInventory?.id === res.inventory.id) {
      setEditingInventory(res.inventory);
      setItems(res.inventory.items);
    }
    setFeedbackMsg('Inventário reaberto pela administração para novas edições ou confirmações.');
  };

  const handleCopyShareLink = async (code: string) => {
    const url = buildInventoryShareUrl(window.location.origin, code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleSendWhatsAppLink = (inv: DigitalInventory) => {
    const url = buildInventoryShareUrl(window.location.origin, inv.code);
    const msg = `Olá, ${inv.clientName}! Aqui está o link exclusivo do *Inventário Digital TNK* da sua mudança (${inv.originCity} ➔ ${inv.destinationCity}):\n\n${url}\n\nPor ele você acompanha a coleta e confirma o recebimento de cada item no destino.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const filteredInventories = inventories.filter((inv) => {
    if (statusFilter !== 'todos' && inv.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      inv.clientName.toLowerCase().includes(q) ||
      inv.originCity.toLowerCase().includes(q) ||
      inv.destinationCity.toLowerCase().includes(q) ||
      inv.code.toLowerCase().includes(q)
    );
  });

  if (viewMode === 'create' || viewMode === 'edit') {
    const isLocked = editingInventory ? !canAdminEditInventory(editingInventory) : false;
    const stats = computeInventoryStats(items);
    const shareUrl = editingInventory
      ? buildInventoryShareUrl(window.location.origin, editingInventory.code)
      : '';

    return (
      <div className="space-y-5">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#252938]">
          <button
            type="button"
            onClick={() => {
              setViewMode('list');
              void loadInventories();
            }}
            className="px-3.5 py-2 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-gray-200 text-xs font-bold flex items-center gap-2 border border-[#2c3144] transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para Inventários</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {editingInventory && (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink(editingInventory.code)}
                  className="px-3.5 py-2 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-white text-xs font-bold flex items-center gap-1.5 border border-[#ff6a00]/40 transition cursor-pointer whitespace-nowrap"
                >
                  {copiedCode === editingInventory.code ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-green-400" />
                      <span className="text-green-400">Link Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#ff6a00]" />
                      <span>Copiar Link do Cliente</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSendWhatsAppLink(editingInventory)}
                  className="px-3.5 py-2 rounded-xl bg-[#25d366]/15 hover:bg-[#25d366]/25 text-[#25d366] text-xs font-bold flex items-center gap-1.5 border border-[#25d366]/40 transition cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Enviar no WhatsApp</span>
                </button>
                <a
                  href={`/inventario/${editingInventory.code}`}
                  onClick={(e) => {
                    if (onOpenClientPreview) {
                      e.preventDefault();
                      onOpenClientPreview(editingInventory.code);
                    }
                  }}
                  target={onOpenClientPreview ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-gray-200 text-xs font-bold flex items-center gap-1.5 border border-[#2c3144] transition whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#ff6a00]" />
                  <span>Abrir Página do Cliente</span>
                </a>
              </>
            )}
          </div>
        </div>

        {/* Status & Exclusive Link Summary when editing */}
        {editingInventory && (
          <div className="p-4 rounded-2xl bg-[#161822] border border-[#282c3c] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                <span className="font-mono font-bold text-[#ff6a00]">{editingInventory.code}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-white">
                  {editingInventory.status === 'finalizado' ? 'Finalizado pelo cliente' : 'Em andamento'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {stats.totalItems} item(ns) · {stats.collectedCount} coletado(s) · {stats.receivedCount} recebido(s)
                </span>
              </div>
              <p className="text-xs text-gray-300 break-all font-mono">{shareUrl}</p>
              {editingInventory.status === 'finalizado' && editingInventory.finalizedAt && (
                <p className="text-xs text-green-400 font-semibold">
                  Concluído por {editingInventory.finalizedByName} em {formatInventoryDateTime(editingInventory.finalizedAt)}
                </p>
              )}
            </div>

            {isLocked && (
              <button
                type="button"
                onClick={() => void handleReopenInventory(editingInventory)}
                disabled={isSaving}
                className="px-4 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e05d00] text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Unlock className="w-4 h-4" />
                <span>Reabrir Inventário</span>
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold">
            {errorMsg}
          </div>
        )}
        {feedbackMsg && (
          <div className="p-3 rounded-xl bg-green-500/15 border border-green-500/40 text-green-300 text-xs font-semibold">
            {feedbackMsg}
          </div>
        )}

        <form onSubmit={handleSaveInventory} className="space-y-6">
          {/* Header fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-[#161822] p-4 rounded-2xl border border-[#282c3c]">
            <div>
              <label htmlFor="inv-client-name" className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                Nome do Cliente *
              </label>
              <input
                id="inv-client-name"
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                disabled={isLocked}
                placeholder="Ex: Maria Oliveira"
                required
                className="w-full bg-[#101218] border border-[#2c3144] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="inv-origin-city" className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                Cidade de Origem *
              </label>
              <input
                id="inv-origin-city"
                type="text"
                value={originCity}
                onChange={(e) => setOriginCity(e.target.value)}
                disabled={isLocked}
                placeholder="Ex: Montes Claros - MG"
                required
                className="w-full bg-[#101218] border border-[#2c3144] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="inv-destination-city" className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                Cidade de Destino *
              </label>
              <input
                id="inv-destination-city"
                type="text"
                value={destinationCity}
                onChange={(e) => setDestinationCity(e.target.value)}
                disabled={isLocked}
                placeholder="Ex: Belo Horizonte - MG"
                required
                className="w-full bg-[#101218] border border-[#2c3144] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="inv-collection-date" className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                Data da Coleta *
              </label>
              <input
                id="inv-collection-date"
                type="date"
                value={collectionDate}
                onChange={(e) => setCollectionDate(e.target.value)}
                disabled={isLocked}
                required
                className="w-full bg-[#101218] border border-[#2c3144] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
              />
            </div>
          </div>

          {/* Add New Item Box */}
          {!isLocked && (
            <div className="p-4 rounded-2xl bg-[#161822] border border-[#282c3c] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#ff6a00]" />
                  Cadastrar Novo Item (Item Nº {getNextItemNumber(items)})
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4">
                  <label htmlFor="inv-new-item-desc" className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                    Descrição do Item
                  </label>
                  <input
                    id="inv-new-item-desc"
                    type="text"
                    value={newItemDescription}
                    onChange={(e) => setNewItemDescription(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddItem();
                      }
                    }}
                    placeholder="Ex: Geladeira, Sofá 3 Lugares, Televisão..."
                    className="w-full bg-[#101218] border border-[#2c3144] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                  />
                </div>

                <div className="md:col-span-5">
                  <label htmlFor="inv-new-item-cond" className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
                    Estado de Conservação
                  </label>
                  <input
                    id="inv-new-item-cond"
                    type="text"
                    value={newItemCondition}
                    onChange={(e) => setNewItemCondition(e.target.value)}
                    placeholder="Ex: Bom estado de conservação."
                    className="w-full bg-[#101218] border border-[#2c3144] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#101218] border border-[#2c3144] text-xs font-semibold text-gray-200 cursor-pointer min-h-[42px] whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={newItemCollected}
                      onChange={(e) => setNewItemCollected(e.target.checked)}
                      className="w-4 h-4 accent-[#ff6a00]"
                    />
                    <span>Coletado</span>
                  </label>

                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#ff6a00] hover:bg-[#e05d00] text-white text-xs font-bold flex items-center justify-center gap-1.5 min-h-[42px] transition cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Item</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-gray-400 mr-1">Sugestões de conservação:</span>
                {CONDITION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewItemCondition(preset)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-[#101218] hover:bg-[#1e2230] border border-[#2c3144] text-gray-300 hover:text-white transition cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Items Table / Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">
                Itens Cadastrados ({items.length})
              </h4>
              {isLocked && (
                <span className="text-xs text-amber-400 flex items-center gap-1.5 font-semibold">
                  <Lock className="w-3.5 h-3.5" /> Inventário finalizado — reabra acima para editar
                </span>
              )}
            </div>

            {items.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#161822] border border-[#282c3c] text-center">
                <PackageCheck className="w-10 h-10 text-gray-500 mx-auto mb-2" />
                <p className="text-sm font-semibold text-white">Nenhum item adicionado ainda</p>
                <p className="text-xs text-gray-400 mt-1">
                  Use o formulário acima para cadastrar os móveis e caixas da mudança.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-[#161822] border border-[#282c3c] grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                  >
                    <div className="lg:col-span-1">
                      <label className="text-[10px] font-bold uppercase text-gray-400 block mb-1">
                        Nº Item
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={item.itemNumber}
                        disabled={isLocked}
                        onChange={(e) =>
                          handleUpdateItemField(item.id, 'itemNumber', Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full bg-[#101218] border border-[#2c3144] rounded-lg px-2.5 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="text-[10px] font-bold uppercase text-gray-400 block mb-1">
                        Descrição do Item
                      </label>
                      <input
                        type="text"
                        value={item.description}
                        disabled={isLocked}
                        onChange={(e) => handleUpdateItemField(item.id, 'description', e.target.value)}
                        className="w-full bg-[#101218] border border-[#2c3144] rounded-lg px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
                      />
                    </div>

                    <div className="lg:col-span-4">
                      <label className="text-[10px] font-bold uppercase text-gray-400 block mb-1">
                        Estado de Conservação
                      </label>
                      <input
                        type="text"
                        value={item.conditionNote}
                        disabled={isLocked}
                        onChange={(e) => handleUpdateItemField(item.id, 'conditionNote', e.target.value)}
                        placeholder="Ex: Bom estado de conservação."
                        className="w-full bg-[#101218] border border-[#2c3144] rounded-lg px-3 py-2 text-xs text-gray-200 focus:outline-none focus:border-[#ff6a00] disabled:opacity-60"
                      />
                    </div>

                    <div className="lg:col-span-3 flex flex-wrap sm:flex-nowrap items-center gap-3 pt-2 lg:pt-4">
                      <label className="flex items-center gap-2 text-xs font-semibold text-gray-200 cursor-pointer min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={item.collected}
                          disabled={isLocked}
                          onChange={(e) => handleUpdateItemField(item.id, 'collected', e.target.checked)}
                          className="w-4 h-4 accent-[#ff6a00]"
                        />
                        <span>Coletado</span>
                      </label>

                      <label
                        className="flex items-center gap-2 text-xs font-semibold text-gray-300 min-h-[36px]"
                        title="Confirmação exclusiva do cliente no link de entrega"
                      >
                        <input
                          type="checkbox"
                          checked={item.received}
                          readOnly
                          disabled
                          className="w-4 h-4 accent-green-500"
                        />
                        <span className={item.received ? 'text-green-400' : 'text-gray-400'}>
                          Recebido
                        </span>
                      </label>
                    </div>

                    <div className="lg:col-span-1 flex justify-end pt-2 lg:pt-4">
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          aria-label={`Remover item ${item.description}`}
                          className="p-2 rounded-lg bg-[#101218] hover:bg-red-500/20 text-gray-400 hover:text-red-400 border border-[#2c3144] transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {(item.collectedAt || item.receivedAt) && (
                      <div className="lg:col-span-12 flex flex-wrap gap-4 text-[11px] text-gray-400 pt-1 border-t border-[#222636]">
                        {item.collectedAt && (
                          <span>Coletado em: {formatInventoryDateTime(item.collectedAt)}</span>
                        )}
                        {item.receivedAt && (
                          <span className="text-green-400 font-medium">
                            Recebido pelo cliente em: {formatInventoryDateTime(item.receivedAt)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Save Button */}
          {!isLocked && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-3 rounded-xl bg-[#ff6a00] hover:bg-[#e05d00] text-white text-sm font-bold flex items-center gap-2 shadow-lg shadow-[#ff6a00]/25 transition cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSaving
                    ? 'Salvando...'
                    : viewMode === 'create'
                    ? 'Criar Inventário e Gerar Link Exclusivo'
                    : 'Salvar Alterações do Inventário'}
                </span>
              </button>
            </div>
          )}
        </form>
      </div>
    );
  }

  // LIST VIEW: Consultar inventários anteriores + criar novo
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#ff6a00]" />
            <span>INVENTÁRIO DIGITAL TNK</span>
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Controle de coleta, conservação e entrega com confirmação exclusiva pelo cliente
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadInventories()}
            disabled={isLoading}
            className="px-3.5 py-2.5 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-gray-200 text-xs font-bold flex items-center gap-1.5 border border-[#2c3144] transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#ff6a00] ${isLoading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            onClick={startCreateNew}
            className="px-4 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e05d00] text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#ff6a00]/25 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Inventário</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-gray-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por cliente, origem, destino ou código..."
            className="w-full bg-[#161822] border border-[#282c3c] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#161822] border border-[#282c3c] rounded-xl">
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'em_andamento', label: 'Em andamento' },
            { id: 'finalizado', label: 'Finalizados' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id as 'todos' | 'em_andamento' | 'finalizado')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-[#ff6a00] text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="p-10 rounded-2xl bg-[#161822] border border-[#282c3c] text-center text-xs text-gray-400">
          Carregando inventários...
        </div>
      ) : filteredInventories.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#161822] border border-[#282c3c] text-center space-y-3">
          <ClipboardCheck className="w-11 h-11 text-gray-600 mx-auto" />
          <div>
            <p className="text-sm font-bold text-white">Nenhum inventário encontrado</p>
            <p className="text-xs text-gray-400 mt-1">
              Crie o primeiro inventário digital da mudança para gerar o link exclusivo do cliente.
            </p>
          </div>
          <button
            type="button"
            onClick={startCreateNew}
            className="px-4 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e05d00] text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Criar Primeiro Inventário</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredInventories.map((inv) => {
            const stats = computeInventoryStats(inv.items);
            const isFinal = inv.status === 'finalizado';

            return (
              <div
                key={inv.id}
                className="p-4 rounded-2xl bg-[#161822] border border-[#282c3c] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#ff6a00]">{inv.code}</span>
                    <span aria-hidden="true" className="text-gray-600">·</span>
                    <span className={isFinal ? 'text-green-400 font-semibold' : 'text-amber-300 font-semibold'}>
                      {isFinal ? 'Entregue e Finalizado' : 'Em Andamento'}
                    </span>
                    <span aria-hidden="true" className="text-gray-600">·</span>
                    <span className="text-gray-400">Coleta: {formatCollectionDate(inv.collectionDate)}</span>
                  </div>

                  <h4 className="text-base font-bold text-white">{inv.clientName}</h4>
                  <p className="text-xs text-gray-300">
                    {inv.originCity} ➔ {inv.destinationCity}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 tabular-nums pt-1">
                    <span>Total: <strong className="text-white">{stats.totalItems}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Coletados: <strong className="text-white">{stats.collectedCount}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Recebidos: <strong className="text-green-400">{stats.receivedCount} ({stats.receivedPercent}%)</strong></span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink(inv.code)}
                    className="px-3 py-2 rounded-xl bg-[#101218] hover:bg-[#222636] text-gray-200 text-xs font-bold flex items-center gap-1.5 border border-[#2c3144] transition cursor-pointer whitespace-nowrap"
                  >
                    {copiedCode === inv.code ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-green-400" />
                        <span className="text-green-400">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#ff6a00]" />
                        <span>Copiar Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendWhatsAppLink(inv)}
                    className="px-3 py-2 rounded-xl bg-[#25d366]/15 hover:bg-[#25d366]/25 text-[#25d366] text-xs font-bold flex items-center gap-1.5 border border-[#25d366]/40 transition cursor-pointer whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <a
                    href={`/inventario/${inv.code}`}
                    onClick={(e) => {
                      if (onOpenClientPreview) {
                        e.preventDefault();
                        onOpenClientPreview(inv.code);
                      }
                    }}
                    target={onOpenClientPreview ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-[#101218] hover:bg-[#222636] text-gray-200 text-xs font-bold flex items-center gap-1.5 border border-[#2c3144] transition whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#ff6a00]" />
                    <span>Visão Cliente</span>
                  </a>

                  {isFinal && (
                    <button
                      type="button"
                      onClick={() => void handleReopenInventory(inv)}
                      className="px-3 py-2 rounded-xl bg-[#101218] hover:bg-[#222636] text-amber-300 text-xs font-bold flex items-center gap-1.5 border border-amber-500/40 transition cursor-pointer whitespace-nowrap"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Reabrir</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => startEditInventory(inv)}
                    className="px-4 py-2 rounded-xl bg-[#ff6a00] hover:bg-[#e05d00] text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    {isFinal ? 'Consultar' : 'Gerenciar Itens'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
