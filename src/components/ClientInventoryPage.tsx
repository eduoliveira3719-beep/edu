import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Truck,
  User,
  Calendar,
  Lock,
  AlertCircle,
  MessageCircle,
  ArrowLeft,
} from 'lucide-react';
import { DigitalInventory } from '../types';
import {
  canClientModifyInventory,
  computeInventoryStats,
  formatCollectionDate,
  formatInventoryDateTime,
} from '../utils/inventory';
import {
  confirmClientInventoryItem,
  fetchPublicInventoryByCode,
  finalizeClientInventory,
} from '../services/api';
import { getWhatsAppUrl } from '../utils/calculator';

interface ClientInventoryPageProps {
  code: string;
  onGoHome: () => void;
}

export const ClientInventoryPage: React.FC<ClientInventoryPageProps> = ({ code, onGoHome }) => {
  const [inventory, setInventory] = useState<DigitalInventory | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [actionError, setActionError] = useState<string>('');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const [confirmedByName, setConfirmedByName] = useState<string>('');
  const [isFinalizing, setIsFinalizing] = useState<boolean>(false);

  const loadInventory = useCallback(
    async (silent = false) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setErrorMsg('');

      const res = await fetchPublicInventoryByCode(code);
      setIsLoading(false);
      setIsRefreshing(false);

      if (!res.ok || !res.inventory) {
        setErrorMsg(res.error || 'Inventário não encontrado.');
        return;
      }

      setInventory(res.inventory);
    },
    [code]
  );

  useEffect(() => {
    void loadInventory(false);
  }, [loadInventory]);

  // Auto-sync every 20s while inventory is still in progress
  useEffect(() => {
    if (!inventory || inventory.status === 'finalizado') return;
    const timer = window.setInterval(() => {
      void loadInventory(true);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [inventory, loadInventory]);

  const handleToggleReceived = async (itemId: string, nextReceived: boolean) => {
    if (!inventory || !canClientModifyInventory(inventory)) return;
    setActionError('');

    const previousInventory = inventory;
    const optimisticTimestamp = nextReceived ? new Date().toISOString() : null;
    setInventory({
      ...inventory,
      items: inventory.items.map((it) =>
        it.id === itemId ? { ...it, received: nextReceived, receivedAt: optimisticTimestamp } : it
      ),
    });
    setBusyItemId(itemId);

    const res = await confirmClientInventoryItem(inventory.code, itemId, nextReceived);
    setBusyItemId(null);

    if (!res.ok || !res.inventory) {
      setInventory(previousInventory);
      setActionError(res.error || 'Não foi possível registrar sua confirmação. Tente novamente.');
      return;
    }

    setInventory(res.inventory);
  };

  const handleFinalizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inventory || !canClientModifyInventory(inventory)) return;
    setActionError('');

    const trimmedName = confirmedByName.trim();
    if (trimmedName.length < 3) {
      setActionError('Por favor, informe seu nome completo para concluir o recebimento.');
      return;
    }

    setIsFinalizing(true);
    const res = await finalizeClientInventory(inventory.code, trimmedName);
    setIsFinalizing(false);

    if (!res.ok || !res.inventory) {
      setActionError(res.error || 'Não foi possível concluir o inventário.');
      return;
    }

    setInventory(res.inventory);
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#ff6a00] p-0.5 bg-black mx-auto">
          <img src="/logo-tnk.png" alt="TNK Mudanças" className="w-full h-full object-cover rounded-full" />
        </div>
        <h1 className="text-xl font-bold text-white">Carregando Inventário da Mudança...</h1>
        <p className="text-sm text-gray-400">Buscando a lista de itens e status atualizado.</p>
      </div>
    );
  }

  if (errorMsg || !inventory) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="p-8 rounded-3xl bg-[#161822] border border-[#2a2e3f] text-center space-y-5">
          <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#ff6a00] p-0.5 bg-black mx-auto">
            <img src="/logo-tnk.png" alt="TNK Mudanças" className="w-full h-full object-cover rounded-full" />
          </div>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-red-400 text-xs font-bold uppercase tracking-wider">
              <AlertCircle className="w-4 h-4" />
              <span>Link Inválido ou Não Encontrado</span>
            </div>
            <h1 className="text-2xl font-black text-white">Inventário não localizado</h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              {errorMsg || 'Verifique se o link foi copiado completo ou solicite um novo link para a equipe TNK.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={onGoHome}
              className="px-5 py-3 rounded-xl bg-[#222634] hover:bg-[#2c3144] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Ir para Página Inicial</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const url = getWhatsAppUrl('Olá! Preciso de ajuda para acessar o link do meu Inventário Digital TNK.');
                window.open(url, '_blank');
              }}
              className="px-5 py-3 rounded-xl bg-[#25d366] hover:bg-[#20ba59] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 fill-current" />
              <span>Falar no WhatsApp</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stats = computeInventoryStats(inventory.items);
  const isFinalized = inventory.status === 'finalizado';
  const isLocked = !canClientModifyInventory(inventory);

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10 space-y-6">
      {/* Brand Header Card */}
      <section className="rounded-3xl bg-[#161822] border border-[#2a2e3f] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#252938] pb-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-[#ff6a00] p-0.5 bg-black shrink-0">
              <img
                src="/logo-tnk.png"
                alt="TNK Mudanças Transportes & Logística"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#ff6a00]">
                TNK Transportes e Logística
              </p>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                INVENTÁRIO DA MUDANÇA
              </h1>
              <p className="text-xs text-gray-400 font-mono mt-0.5">
                Código: {inventory.code}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadInventory(true)}
            disabled={isRefreshing}
            className="self-start sm:self-center px-4 py-2.5 rounded-xl bg-[#101218] hover:bg-[#202432] border border-[#2c3144] text-xs font-bold text-white flex items-center gap-2 transition cursor-pointer min-h-[44px]"
          >
            <RefreshCw className={`w-4 h-4 text-[#ff6a00] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Atualizando...' : 'Atualizar Lista'}</span>
          </button>
        </div>

        {/* Client & Route Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#ff6a00]" /> Cliente
            </span>
            <p className="font-bold text-white text-base">{inventory.clientName}</p>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#ff6a00]" /> Origem ➔ Destino
            </span>
            <p className="font-bold text-white text-base">
              {inventory.originCity} ➔ {inventory.destinationCity}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#ff6a00]" /> Data da Coleta
            </span>
            <p className="font-bold text-white text-base">
              {formatCollectionDate(inventory.collectionDate)}
            </p>
          </div>
        </div>
      </section>

      {/* Progress Indicators + Visual Progress Bar */}
      <section className="rounded-3xl bg-[#161822] border border-[#2a2e3f] p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="p-3 sm:p-4 rounded-2xl bg-[#101218] border border-[#252938]">
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 leading-tight">
              Total de Itens
            </p>
            <p className="text-2xl sm:text-3xl font-black text-white tabular-nums mt-1.5" data-testid="stat-total">
              {stats.totalItems}
            </p>
          </div>

          <div className="p-3 sm:p-4 rounded-2xl bg-[#101218] border border-[#252938]">
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 leading-tight">
              Itens Coletados
            </p>
            <p className="text-2xl sm:text-3xl font-black text-[#ff6a00] tabular-nums mt-1.5" data-testid="stat-collected">
              {stats.collectedCount}
            </p>
          </div>

          <div className="p-3 sm:p-4 rounded-2xl bg-[#101218] border border-[#252938]">
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-400 leading-tight">
              Itens Recebidos
            </p>
            <p className="text-2xl sm:text-3xl font-black text-green-400 tabular-nums mt-1.5" data-testid="stat-received">
              {stats.receivedCount}
            </p>
          </div>
        </div>

        {/* Visual Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-gray-300">Progresso de Recebimento no Destino</span>
            <span className="text-white tabular-nums" data-testid="stat-percent">
              {stats.receivedPercent}%
            </span>
          </div>
          <div
            className="w-full h-3.5 rounded-full bg-[#101218] border border-[#252938] overflow-hidden"
            role="progressbar"
            aria-valuenow={stats.receivedPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Percentual de itens recebidos"
          >
            <div
              className="h-full bg-gradient-to-r from-[#ff6a00] to-[#25d366] transition-all duration-300"
              style={{ width: `${stats.receivedPercent}%` }}
            />
          </div>
        </div>
      </section>

      {actionError && (
        <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs sm:text-sm font-semibold">
          {actionError}
        </div>
      )}

      {/* Completion / Finalization Section (shows whenever all items received OR already finalized) */}
      {(stats.allReceived || isFinalized) && (
        <section className="rounded-3xl bg-[#161822] border-2 border-[#25d366] p-6 sm:p-7 space-y-5 shadow-xl">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#25d366] text-black flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Mudança entregue com sucesso!
              </h2>
              <p className="text-sm sm:text-base text-gray-200 leading-relaxed">
                Obrigado por confiar na TNK Transportes e Logística. Foi um prazer fazer parte dessa mudança!
              </p>
            </div>
          </div>

          {!isFinalized ? (
            <form onSubmit={handleFinalizeSubmit} className="space-y-4 pt-2 border-t border-[#252938]">
              <div>
                <label
                  htmlFor="client-finalize-name"
                  className="text-xs font-bold uppercase tracking-wider text-gray-300 block mb-1.5"
                >
                  Informe seu nome completo para confirmar a conclusão do recebimento *
                </label>
                <input
                  id="client-finalize-name"
                  type="text"
                  value={confirmedByName}
                  onChange={(e) => setConfirmedByName(e.target.value)}
                  placeholder="Digite seu nome completo"
                  required
                  className="w-full bg-[#101218] border border-[#30364c] rounded-xl px-4 py-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#25d366]"
                />
              </div>

              <button
                type="submit"
                disabled={isFinalizing}
                className="w-full sm:w-auto px-6 py-4 rounded-xl bg-[#25d366] hover:bg-[#20ba59] text-black font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer min-h-[48px] disabled:opacity-60"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>{isFinalizing ? 'Registrando conclusão...' : 'Confirmar Conclusão do Recebimento'}</span>
              </button>
            </form>
          ) : (
            <div className="p-4 rounded-2xl bg-[#101218] border border-[#252938] space-y-1.5 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-green-400 font-bold">
                <Lock className="w-4 h-4" />
                <span>Recebimento Finalizado e Bloqueado</span>
              </div>
              <p className="text-gray-200">
                Confirmado por: <strong className="text-white">{inventory.finalizedByName}</strong>
              </p>
              {inventory.finalizedAt && (
                <p className="text-gray-400">
                  Data e hora da conclusão: {formatInventoryDateTime(inventory.finalizedAt)}
                </p>
              )}
              <p className="text-xs text-gray-400 pt-1">
                Para fazer qualquer alteração após a finalização, solicite a reabertura à administração da TNK.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Items Checklist */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-[#ff6a00]" />
            <span>Lista de Itens da Mudança</span>
          </h2>
          <span className="text-xs text-gray-400 tabular-nums">
            {stats.receivedCount} de {stats.totalItems} confirmados
          </span>
        </div>

        {inventory.items.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#161822] border border-[#282c3c] text-center text-sm text-gray-400">
            A equipe TNK ainda está cadastrando os itens deste inventário. Toque em Atualizar Lista em instantes.
          </div>
        ) : (
          <div className="space-y-3">
            {inventory.items.map((item) => {
              const isBusy = busyItemId === item.id;
              return (
                <article
                  key={item.id}
                  className={`p-4 sm:p-5 rounded-2xl bg-[#161822] border transition ${
                    item.received
                      ? 'border-green-500/50'
                      : 'border-[#282c3c]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2.5 flex-1">
                      {/* Item Number & Description (read-only) */}
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-sm font-mono font-black text-[#ff6a00] tabular-nums shrink-0">
                          #{String(item.itemNumber).padStart(2, '0')}
                        </span>
                        <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                          {item.description}
                        </h3>
                      </div>

                      {/* Collection status & Conservation notes (read-only) */}
                      <div className="space-y-1.5 text-xs sm:text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <Truck className={`w-4 h-4 shrink-0 ${item.collected ? 'text-[#ff6a00]' : 'text-gray-500'}`} />
                          <span className={item.collected ? 'text-white font-semibold' : 'text-gray-400'}>
                            Situação da coleta:{' '}
                            {item.collected ? 'Coletado pela equipe TNK' : 'Aguardando coleta'}
                          </span>
                          {item.collected && item.collectedAt && (
                            <span className="text-xs text-gray-400">
                              ({formatInventoryDateTime(item.collectedAt)})
                            </span>
                          )}
                        </div>

                        <p className="text-gray-300 leading-relaxed">
                          <span className="text-gray-400 font-semibold">Conservação: </span>
                          {item.conditionNote ? item.conditionNote : 'Sem observações registradas.'}
                        </p>
                      </div>
                    </div>

                    {/* Client Receipt Checkbox (Touch Target >= 44px) */}
                    <div className="sm:w-56 shrink-0 flex flex-col items-stretch sm:items-end justify-center gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#252938]">
                      <label
                        className={`flex items-center gap-3 px-4 py-3 rounded-xl border font-bold text-xs sm:text-sm min-h-[48px] transition select-none ${
                          item.received
                            ? 'bg-green-500/15 border-green-500/50 text-green-300'
                            : 'bg-[#101218] border-[#30364c] text-white hover:border-[#ff6a00]'
                        } ${isLocked || isBusy ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          checked={item.received}
                          disabled={isLocked || isBusy}
                          onChange={(e) => void handleToggleReceived(item.id, e.target.checked)}
                          className="w-5 h-5 accent-[#25d366] shrink-0"
                        />
                        <span>
                          {isBusy
                            ? 'Salvando...'
                            : item.received
                            ? 'Item Recebido'
                            : 'Confirmar Recebimento'}
                        </span>
                      </label>

                      {item.received && item.receivedAt && (
                        <span className="text-[11px] text-green-400 flex items-center gap-1 sm:justify-end">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>Confirmado em {formatInventoryDateTime(item.receivedAt)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
