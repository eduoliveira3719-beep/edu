import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  AlertTriangle,
  FileDown,
  Lock,
  CheckCircle2,
  MapPin,
  Calendar,
  Truck,
  PackageCheck,
  ShieldCheck,
  ServerOff,
  Check,
  Clock,
} from 'lucide-react';
import { InventoryContract, OccurrenceType } from '../../types';
import { OCCURRENCE_TYPE_LABELS } from '../../data/inventoryCatalog';
import {
  canClientConfirmDelivery,
  computeContractUnitStats,
  formatCollectionDate,
  formatInventoryDateTime,
  getContractStatusLabel,
  getItemGroupProgress,
} from '../../utils/inventory';
import { generateInventoryPdfReceipt } from '../../utils/inventoryPdf';
import {
  clientConfirmUnitReceived,
  clientFinalizeContract,
  clientReportOccurrence,
  fetchClientContractByToken,
} from '../../services/inventoryContractsApi';
import { ProtectedPhoto } from './ProtectedPhoto';
import { OccurrenceModal } from './OccurrenceModal';

interface ClientContractPortalProps {
  clientToken: string;
  onGoHome: () => void;
}

export const ClientContractPortal: React.FC<ClientContractPortalProps> = ({
  clientToken,
  onGoHome,
}) => {
  const [contract, setContract] = useState<InventoryContract | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [apiAvailable, setApiAvailable] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [actionError, setActionError] = useState<string>('');
  const [actionFeedback, setActionFeedback] = useState<string>('');
  const [busyUnitId, setBusyUnitId] = useState<string | null>(null);

  // Occurrence reporting
  const [occOpen, setOccOpen] = useState<boolean>(false);
  const [occSaving, setOccSaving] = useState<boolean>(false);
  const [occError, setOccError] = useState<string>('');

  // Finalization form
  const [showFinalizeForm, setShowFinalizeForm] = useState<boolean>(false);
  const [confirmedByName, setConfirmedByName] = useState<string>('');
  const [nonWaiverChecked, setNonWaiverChecked] = useState<boolean>(false);
  const [finalizing, setFinalizing] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);

  const loadContract = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setLoadError('');
      const res = await fetchClientContractByToken(clientToken);
      setLoading(false);
      setRefreshing(false);
      if (!res.apiAvailable) {
        setApiAvailable(false);
        setLoadError('O servidor do inventário não está disponível neste ambiente.');
        return;
      }
      if (!res.ok || !res.contract) {
        setLoadError(
          res.status === 404
            ? 'Este link de inventário é inválido ou não foi encontrado. Solicite um novo link à equipe TNK.'
            : res.error || 'Não foi possível carregar seu inventário.'
        );
        return;
      }
      setContract(res.contract);
      setConfirmedByName((prev) => prev || res.contract!.clientName);
    },
    [clientToken]
  );

  useEffect(() => {
    void loadContract(false);
  }, [loadContract]);

  const stats = useMemo(
    () => (contract ? computeContractUnitStats(contract) : null),
    [contract]
  );

  const canConfirm = contract ? canClientConfirmDelivery(contract) : false;

  const handleToggleReceived = async (itemId: string, unitId: string, nextReceived: boolean) => {
    if (!contract || !canConfirm) return;
    setActionError('');
    setActionFeedback('');
    setBusyUnitId(unitId);

    const previousContract = contract;
    // Optimistic update for snappy mobile feel
    setContract({
      ...contract,
      items: contract.items.map((group) =>
        group.id !== itemId
          ? group
          : {
              ...group,
              units: group.units.map((u) =>
                u.id !== unitId
                  ? u
                  : {
                      ...u,
                      received: nextReceived,
                      receivedAt: nextReceived ? new Date().toISOString() : null,
                    }
              ),
            }
      ),
    });

    const res = await clientConfirmUnitReceived(clientToken, itemId, unitId, nextReceived);
    setBusyUnitId(null);

    if (!res.ok || !res.contract) {
      setContract(previousContract);
      setActionError(res.error || 'Não foi possível registrar a confirmação. Tente novamente.');
      return;
    }
    setContract(res.contract);
  };

  const handleOccurrenceSubmit = async (payload: {
    type: OccurrenceType;
    itemId?: string;
    unitId?: string;
    description: string;
    photoIds: string[];
  }) => {
    setOccSaving(true);
    setOccError('');
    const res = await clientReportOccurrence(clientToken, payload);
    setOccSaving(false);
    if (!res.ok || !res.contract) {
      setOccError(res.error || 'Não foi possível registrar a ocorrência.');
      return;
    }
    setContract(res.contract);
    setOccOpen(false);
    setActionFeedback('Ocorrência registrada. Nossa equipe TNK já foi notificada neste contrato.');
  };

  const handleFinalizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedByName.trim() || !nonWaiverChecked) return;
    setFinalizing(true);
    setActionError('');
    const res = await clientFinalizeContract(clientToken, confirmedByName.trim());
    setFinalizing(false);
    if (!res.ok || !res.contract) {
      setActionError(res.error || 'Não foi possível finalizar a conferência.');
      return;
    }
    setContract(res.contract);
    setShowFinalizeForm(false);
    setActionFeedback('Conferência concluída com sucesso. Seu comprovante em PDF já está disponível.');
  };

  const handleDownloadPdf = async () => {
    if (!contract) return;
    setExportingPdf(true);
    setActionError('');
    try {
      await generateInventoryPdfReceipt(contract);
    } catch {
      setActionError('Não foi possível gerar o PDF neste navegador.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f0f2f5] flex flex-col">
      {/* Focused Header */}
      <header className="sticky top-0 z-30 bg-[#0d0f15]/95 backdrop-blur-md border-b border-[#202433]">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <img
              src="/logo-tnk.png"
              alt="TNK Transportes e Logística"
              className="w-9 h-9 rounded-full object-cover border-2 border-[#ff6a00] bg-black shrink-0"
            />
            <div className="text-left min-w-0">
              <span className="block text-sm font-black text-white truncate leading-tight">
                Inventário da Mudança
              </span>
              <span className="block text-[11px] text-gray-400 leading-tight">
                TNK Transportes e Logística
              </span>
            </div>
          </button>

          {contract && (
            <button
              type="button"
              onClick={() => void loadContract(true)}
              disabled={refreshing}
              className="min-h-[40px] px-3 rounded-xl bg-[#161923] hover:bg-[#1f2433] border border-[#262b3d] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#ff6a00] ${refreshing ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 space-y-5 pb-16">
        {loading ? (
          <div className="py-24 text-center space-y-3">
            <RefreshCw className="w-6 h-6 text-[#ff6a00] animate-spin mx-auto" />
            <p className="text-sm text-gray-400">Carregando seu inventário digital...</p>
          </div>
        ) : !contract || !stats ? (
          <div className="p-6 sm:p-8 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center space-y-4 mt-6">
            {apiAvailable ? (
              <AlertTriangle className="w-10 h-10 text-[#ff6a00] mx-auto" />
            ) : (
              <ServerOff className="w-10 h-10 text-amber-400 mx-auto" />
            )}
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-white">
                {apiAvailable ? 'Link indisponível' : 'Servidor PHP indisponível'}
              </h1>
              <p className="text-sm text-gray-400 leading-relaxed max-w-md mx-auto">
                {loadError}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void loadContract(false)}
                className="min-h-[44px] px-4 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className="min-h-[44px] px-4 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] text-gray-200 text-xs font-bold cursor-pointer"
              >
                Ir para o site TNK
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Contract Header Card */}
            <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                    <span className="font-mono font-semibold text-[#ff6a00]">
                      {contract.contractNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-gray-200 font-medium">
                      {getContractStatusLabel(contract.status)}
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold text-white">
                    {contract.clientName}
                  </h1>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setOccError('');
                      setOccOpen(true);
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#1c202c] hover:bg-[#252b3b] border border-[#2e3448] text-xs font-bold text-gray-100 flex items-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-[#ff6a00]" />
                    <span>Registrar Ocorrência</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadPdf()}
                    disabled={exportingPdf}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#1c202c] hover:bg-[#252b3b] border border-[#2e3448] text-xs font-bold text-gray-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#ff6a00]" />
                    <span>{exportingPdf ? 'Gerando...' : 'Baixar PDF'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#222636] text-xs text-gray-300">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#ff6a00] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-gray-400 block">Trajeto da mudança</span>
                    <strong className="text-white">
                      {contract.originCity} → {contract.destinationCity}
                    </strong>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-[#ff6a00] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-gray-400 block">Coleta / Previsão de entrega</span>
                    <strong className="text-white">
                      {formatCollectionDate(contract.collectionDate)}
                      {contract.expectedDeliveryDate
                        ? ` · Prev. ${formatCollectionDate(contract.expectedDeliveryDate)}`
                        : ''}
                    </strong>
                  </div>
                </div>
              </div>
            </section>

            {actionError && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
                {actionError}
              </div>
            )}
            {actionFeedback && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                {actionFeedback}
              </div>
            )}

            {/* Finalized Banner */}
            {contract.status === 'finalizado' && (
              <section className="p-5 sm:p-6 rounded-2xl bg-[#11201a] border border-emerald-500/35 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-white">
                      Mudança entregue com sucesso!
                    </h2>
                    <p className="text-sm text-emerald-100/90 leading-relaxed">
                      Obrigado por confiar na TNK Transportes e Logística. Foi um prazer fazer parte dessa mudança!
                    </p>
                  </div>
                </div>
                <div className="text-xs text-emerald-100/80 space-y-1 pt-3 border-t border-emerald-500/20">
                  <p>
                    Confirmação eletrônica registrada por{' '}
                    <strong className="text-white">{contract.finalizedByName || contract.clientName}</strong>
                    {contract.finalizedAt ? ` em ${formatInventoryDateTime(contract.finalizedAt)}` : ''}.
                  </p>
                  <p className="text-[11px] text-emerald-200/75 leading-relaxed">
                    A confirmação de recebimento não implica renúncia automática a eventuais direitos ou reclamações posteriores relativas a avarias ocultas ou pendências registradas no prazo legal aplicável.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf()}
                  disabled={exportingPdf}
                  className="min-h-[46px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{exportingPdf ? 'Gerando comprovante...' : 'Baixar Comprovante PDF'}</span>
                </button>
              </section>
            )}

            {/* Delivery Status Banner */}
            {contract.deliveryReleased && contract.status !== 'finalizado' ? (
              <section className="p-4 sm:p-5 rounded-2xl bg-[#22160f] border border-[#ff6a00]/45 flex items-start gap-3">
                <PackageCheck className="w-6 h-6 text-[#ff6a00] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-white">
                    Sua mudança chegou! Agora você pode acompanhar e conferir os itens recebidos.
                  </h2>
                  <p className="text-xs text-orange-100/80">
                    Marque cada unidade individualmente abaixo conforme os pertences forem descarregados no destino.
                  </p>
                </div>
              </section>
            ) : !contract.deliveryReleased && contract.status !== 'finalizado' ? (
              <section className="p-4 sm:p-5 rounded-2xl bg-[#14161f] border border-[#2a2f40] flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-white">
                    Conferência de entrega aguardando liberação da TNK
                  </h2>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Enquanto sua mudança está em coleta ou em transporte, você pode acompanhar todos os itens já coletados e registrar observações ou ocorrências. Assim que o caminhão chegar ao destino, a equipe TNK liberará as caixas de confirmação.
                  </p>
                </div>
              </section>
            ) : null}

            {/* Collection Progress Summary (Always Read-Only) */}
            <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#ff6a00]" />
                  <span>Andamento da Coleta</span>
                </h2>
                <span className="text-xs font-semibold text-[#ff6a00] tabular-nums">
                  {stats.collectionPercent}%
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-[#0e1016] border border-[#222636]">
                  <span className="block text-[11px] text-gray-400">Cadastrados</span>
                  <span className="block text-xl font-bold text-white tabular-nums mt-0.5">
                    {stats.totalUnits}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0e1016] border border-[#222636]">
                  <span className="block text-[11px] text-gray-400">Coletados</span>
                  <span className="block text-xl font-bold text-[#ff6a00] tabular-nums mt-0.5">
                    {stats.collectedUnits}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0e1016] border border-[#222636]">
                  <span className="block text-[11px] text-gray-400">Pendentes</span>
                  <span className="block text-xl font-bold text-gray-200 tabular-nums mt-0.5">
                    {stats.pendingCollectionUnits}
                  </span>
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-[#242838] overflow-hidden">
                <div
                  className="h-full bg-[#ff6a00] transition-all duration-300"
                  style={{ width: `${stats.collectionPercent}%` }}
                />
              </div>

              {/* Delivery Progress Strip once released */}
              {contract.deliveryReleased && (
                <div className="pt-4 border-t border-[#222636] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <PackageCheck className="w-4 h-4 text-emerald-400" />
                      <span>Andamento da Entrega</span>
                    </h3>
                    <span className="text-xs font-semibold text-emerald-400 tabular-nums">
                      {stats.deliveryPercent}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-[#0e1016] border border-[#222636]">
                      <span className="block text-[11px] text-gray-400">A conferir</span>
                      <span className="block text-xl font-bold text-white tabular-nums mt-0.5">
                        {stats.collectedUnits}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0e1016] border border-[#222636]">
                      <span className="block text-[11px] text-gray-400">Recebidos</span>
                      <span className="block text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
                        {stats.receivedUnits}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0e1016] border border-[#222636]">
                      <span className="block text-[11px] text-gray-400">Faltam</span>
                      <span className="block text-xl font-bold text-amber-300 tabular-nums mt-0.5">
                        {stats.pendingDeliveryUnits}
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#242838] overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${stats.deliveryPercent}%` }}
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Item Groups & Per-Unit Checklist */}
            <section className="space-y-3">
              <h2 className="text-base font-bold text-white px-0.5">
                Itens do Inventário ({stats.totalGroups})
              </h2>

              {contract.items.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center text-sm text-gray-400">
                  A equipe TNK ainda está registrando os itens deste contrato.
                </div>
              ) : (
                contract.items.map((group) => {
                  const prog = getItemGroupProgress(group);
                  return (
                    <article
                      key={group.id}
                      className="p-4 sm:p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-3.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                            <span className="font-mono font-semibold text-[#ff6a00]">
                              #{String(group.itemNumber).padStart(2, '0')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{group.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {prog.total} {prog.total === 1 ? 'unidade' : 'unidades'}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-white">{group.description}</h3>
                          {group.conditionNote && (
                            <p className="text-xs text-gray-300">
                              <strong className="text-gray-400 font-medium">Conservação na coleta:</strong>{' '}
                              {group.conditionNote}
                            </p>
                          )}
                          {group.notes && (
                            <p className="text-xs text-gray-400">{group.notes}</p>
                          )}
                        </div>

                        <div className="text-xs text-left sm:text-right text-gray-300 tabular-nums shrink-0 space-y-0.5">
                          <div>
                            Coletados: <strong className="text-[#ff6a00]">{prog.collected} de {prog.total}</strong>
                          </div>
                          {contract.deliveryReleased && (
                            <div>
                              Recebidos: <strong className="text-emerald-400">{prog.received} de {prog.collected}</strong>
                            </div>
                          )}
                        </div>
                      </div>

                      {group.photoIds && group.photoIds.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {group.photoIds.map((pid) => (
                            <ProtectedPhoto
                              key={pid}
                              photoId={pid}
                              clientToken={clientToken}
                              alt={`Foto de ${group.description}`}
                              className="w-20 h-20 object-cover rounded-xl border border-[#2a2f40]"
                            />
                          ))}
                        </div>
                      )}

                      {/* Individual Units */}
                      <div className="space-y-2 pt-2 border-t border-[#222636]">
                        {group.units.map((unit) => {
                          const isBusy = busyUnitId === unit.id;
                          const canCheckThisUnit = canConfirm && unit.collected;
                          return (
                            <div
                              key={unit.id}
                              className={`p-3 rounded-xl border transition flex items-center justify-between gap-3 ${
                                unit.received
                                  ? 'bg-[#101e18] border-emerald-500/35'
                                  : 'bg-[#0e1016] border-[#222636]'
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-sm font-medium text-white truncate">
                                  {unit.label}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-400">
                                  <span className={unit.collected ? 'text-[#ff6a00]' : 'text-gray-500'}>
                                    {unit.collected
                                      ? `Coletado${unit.collectedAt ? ` em ${formatInventoryDateTime(unit.collectedAt)}` : ''}`
                                      : 'Aguardando coleta'}
                                  </span>
                                  {unit.received && unit.receivedAt && (
                                    <span className="text-emerald-400 inline-flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      Recebido em {formatInventoryDateTime(unit.receivedAt)}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {contract.deliveryReleased ? (
                                <button
                                  type="button"
                                  disabled={!canCheckThisUnit || isBusy}
                                  onClick={() =>
                                    void handleToggleReceived(group.id, unit.id, !unit.received)
                                  }
                                  aria-label={`Confirmar recebimento de ${unit.label}`}
                                  aria-pressed={unit.received}
                                  className={`min-h-[46px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 shrink-0 transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                                    unit.received
                                      ? 'bg-emerald-500 text-black border-emerald-400'
                                      : canCheckThisUnit
                                      ? 'bg-[#171a24] hover:bg-[#222738] text-white border-[#343a4f]'
                                      : 'bg-[#12141c] text-gray-500 border-[#242838]'
                                  }`}
                                >
                                  <span
                                    className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                                      unit.received
                                        ? 'bg-black/15 border-black/30'
                                        : 'border-gray-400'
                                    }`}
                                  >
                                    {unit.received && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                  </span>
                                  <span>
                                    {isBusy
                                      ? '...'
                                      : unit.received
                                      ? 'Recebido'
                                      : unit.collected
                                      ? 'Confirmar'
                                      : 'Não coletado'}
                                  </span>
                                </button>
                              ) : (
                                <span className="text-[11px] font-medium text-gray-400 shrink-0 flex items-center gap-1">
                                  <Lock className="w-3.5 h-3.5 text-gray-500" />
                                  {unit.collected ? 'No caminhão' : 'Pendente'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })
              )}
            </section>

            {/* Occurrences Section */}
            {contract.occurrences.length > 0 && (
              <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#ff6a00]" />
                  <span>Ocorrências Registradas ({contract.occurrences.length})</span>
                </h2>
                <div className="space-y-2.5">
                  {contract.occurrences.map((occ) => (
                    <div
                      key={occ.id}
                      className="p-3.5 rounded-xl bg-[#0e1016] border border-[#222636] space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-gray-400">
                        <span className="font-bold text-white">
                          {OCCURRENCE_TYPE_LABELS[occ.type] || occ.type}
                        </span>
                        <span className={occ.status === 'resolvida' ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                          {occ.status === 'resolvida'
                            ? 'Resolvida'
                            : occ.status === 'em_analise'
                            ? 'Em análise'
                            : 'Aberta'}
                        </span>
                      </div>
                      <p className="text-gray-200 leading-relaxed">{occ.description}</p>
                      <p className="text-[11px] text-gray-500">
                        Registrada por {occ.reportedByName} em {formatInventoryDateTime(occ.createdAt)}
                      </p>
                      {occ.photoIds.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {occ.photoIds.map((pid) => (
                            <ProtectedPhoto
                              key={pid}
                              photoId={pid}
                              clientToken={clientToken}
                              alt="Foto da ocorrência"
                              className="w-16 h-16 object-cover rounded-lg border border-[#2a2f40]"
                            />
                          ))}
                        </div>
                      )}
                      {occ.resolutionNote && (
                        <div className="p-2.5 rounded-lg bg-[#141923] border border-[#252b3d] text-[11px] text-gray-300">
                          <strong className="text-[#ff6a00]">Retorno da TNK:</strong> {occ.resolutionNote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Finalize Delivery Section */}
            {contract.deliveryReleased && contract.status !== 'finalizado' && (
              <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
                {!showFinalizeForm ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-white">
                        Concluir conferência da mudança
                      </h2>
                      <p className="text-xs text-gray-400">
                        {stats.allCollectedReceived
                          ? 'Todos os itens coletados foram confirmados! Você já pode registrar a conclusão eletrônica e baixar o comprovante em PDF.'
                          : `Você já confirmou ${stats.receivedUnits} de ${stats.collectedUnits} unidades. Pode finalizar agora se desejar registrar ressalvas ou ocorrências pendentes.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFinalizeForm(true)}
                      className="min-h-[48px] px-5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-bold shrink-0 cursor-pointer"
                    >
                      Finalizar Conferência
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleFinalizeSubmit(e)} className="space-y-4">
                    <h2 className="text-base font-bold text-white">
                      Confirmação eletrônica de conclusão
                    </h2>
                    <div>
                      <label htmlFor="cli-confirm-name" className="text-xs font-medium text-gray-300 block mb-1">
                        Nome completo de quem recebeu a mudança *
                      </label>
                      <input
                        id="cli-confirm-name"
                        type="text"
                        required
                        minLength={3}
                        value={confirmedByName}
                        onChange={(e) => setConfirmedByName(e.target.value)}
                        placeholder="Digite seu nome completo"
                        className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
                      />
                    </div>
                    <label className="flex items-start gap-3 text-xs text-gray-300 cursor-pointer leading-relaxed">
                      <input
                        type="checkbox"
                        required
                        checked={nonWaiverChecked}
                        onChange={(e) => setNonWaiverChecked(e.target.checked)}
                        className="w-4 h-4 accent-[#ff6a00] mt-0.5 shrink-0"
                      />
                      <span>
                        Confirmo as marcações registradas neste inventário, ciente de que esta confirmação eletrônica <strong>não implica renúncia automática</strong> a eventuais direitos ou reclamações posteriores relativas a avarias ocultas ou pendências.
                      </span>
                    </label>
                    <div className="flex flex-wrap justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setShowFinalizeForm(false)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1c202c] hover:bg-[#252b3b] text-gray-200 text-xs font-bold cursor-pointer"
                      >
                        Voltar
                      </button>
                      <button
                        type="submit"
                        disabled={finalizing || !nonWaiverChecked}
                        className="min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black text-xs font-bold cursor-pointer disabled:opacity-55"
                      >
                        {finalizing ? 'Registrando...' : 'Confirmar Conclusão'}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {/* Quiet LGPD Privacy Notice */}
            <footer className="pt-2 text-center text-[11px] text-gray-500 flex items-start justify-center gap-1.5 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-gray-500 shrink-0 mt-0.5" />
              <span>
                Privacidade e LGPD: os dados deste link são utilizados exclusivamente para o acompanhamento e comprovação da sua mudança pela TNK Transportes e Logística.
              </span>
            </footer>
          </>
        )}
      </main>

      {contract && (
        <OccurrenceModal
          isOpen={occOpen}
          items={contract.items}
          contractId={contract.id}
          clientToken={clientToken}
          saving={occSaving}
          error={occError}
          onClose={() => setOccOpen(false)}
          onSubmit={(payload) => void handleOccurrenceSubmit(payload)}
        />
      )}
    </div>
  );
};
