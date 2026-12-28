import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Search,
  LogOut,
  RefreshCw,
  ArrowLeft,
  Shield,
  ClipboardList,
  Truck,
  PackageCheck,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ServerOff,
  ChevronRight,
  Calendar,
  MapPin,
  Users,
  FolderKanban,
  FileText,
  ReceiptText,
} from 'lucide-react';
import { ContractIntake, ContractStatus, InventoryContract, TnkUserProfile } from '../../types';
import {
  computeContractUnitStats,
  computeDashboardMetrics,
  formatCollectionDate,
  getContractStatusLabel,
} from '../../utils/inventory';
import {
  describePropertyAccess,
  formatAddressLine,
  getMoveTypeLabel,
  suggestContractNumber,
} from '../../utils/contractIntake';
import { updateContractIntake } from '../../services/contractIntakeApi';
import {
  checkInventoryServerStatus,
  createContract,
  fetchAllContracts,
  loginInventoryUser,
  setupPrimaryAdmin,
  updateContractDetails,
} from '../../services/inventoryContractsApi';
import { ContractFormModal, ContractFormValues } from './ContractFormModal';
import { ContractWorkspace } from './ContractWorkspace';
import { TeamManagerPanel } from './TeamManagerPanel';
import { ContractIntakesPanel } from './ContractIntakesPanel';
import { ProposalsPanel } from './ProposalsPanel';

interface InventoryAdminPortalProps {
  onGoHome: () => void;
}

type StatusFilter = 'all' | ContractStatus;

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'coleta_em_andamento', label: 'Coleta' },
  { value: 'em_transporte', label: 'Em transporte' },
  { value: 'entrega_em_andamento', label: 'Entrega' },
  { value: 'finalizado', label: 'Finalizados' },
];

export const InventoryAdminPortal: React.FC<InventoryAdminPortalProps> = ({ onGoHome }) => {
  const [serverChecked, setServerChecked] = useState<boolean>(false);
  const [apiAvailable, setApiAvailable] = useState<boolean>(false);
  const [configured, setConfigured] = useState<boolean>(false);

  // Auth token stays strictly in memory (never written to localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<TnkUserProfile | null>(null);

  // Login / setup form state
  const [setupName, setSetupName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  // Portal state
  const [activeSection, setActiveSection] = useState<'contracts' | 'proposals' | 'intakes' | 'team'>('contracts');
  const [contracts, setContracts] = useState<InventoryContract[]>([]);
  const [loadingContracts, setLoadingContracts] = useState<boolean>(false);
  const [listError, setListError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Selected contract workspace
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);

  // Create / edit contract modal
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingContract, setEditingContract] = useState<InventoryContract | null>(null);
  const [savingContract, setSavingContract] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string>('');

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setCurrentUser(null);
    setSelectedContractId(null);
    setAuthError('Sessão expirada. Faça login novamente.');
  }, []);

  const refreshStatus = useCallback(async () => {
    setServerChecked(false);
    const status = await checkInventoryServerStatus();
    setApiAvailable(status.apiAvailable);
    setConfigured(status.configured);
    setServerChecked(true);
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const loadContracts = useCallback(
    async (activeToken: string) => {
      setLoadingContracts(true);
      setListError('');
      const res = await fetchAllContracts(activeToken);
      setLoadingContracts(false);
      if (!res.apiAvailable) {
        setApiAvailable(false);
        setListError('Servidor PHP indisponível neste ambiente.');
        return;
      }
      if (res.unauthorized) {
        handleUnauthorized();
        return;
      }
      if (!res.ok || !res.contracts) {
        setListError(res.error || 'Não foi possível carregar os contratos.');
        return;
      }
      setContracts(res.contracts);
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    if (!token) return;
    void loadContracts(token);
  }, [token, loadContracts]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    const res = await loginInventoryUser(email.trim(), password);
    setAuthBusy(false);
    if (!res.apiAvailable) {
      setApiAvailable(false);
      setAuthError('Servidor PHP indisponível neste ambiente.');
      return;
    }
    if (!res.ok || !res.token || !res.user) {
      setAuthError(res.error || 'E-mail ou senha incorretos.');
      return;
    }
    setToken(res.token);
    setCurrentUser(res.user);
    setPassword('');
    setActiveSection('contracts');
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (password.length < 8) {
      setAuthError('A senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('As senhas não coincidem.');
      return;
    }
    setAuthBusy(true);
    const res = await setupPrimaryAdmin(setupName.trim(), email.trim(), password);
    setAuthBusy(false);
    if (!res.apiAvailable) {
      setApiAvailable(false);
      setAuthError('Servidor PHP indisponível neste ambiente.');
      return;
    }
    if (!res.ok || !res.token || !res.user) {
      setAuthError(res.error || 'Erro ao configurar o acesso administrativo.');
      return;
    }
    setConfigured(true);
    setToken(res.token);
    setCurrentUser(res.user);
    setPassword('');
    setConfirmPassword('');
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUser(null);
    setContracts([]);
    setSelectedContractId(null);
    setActiveSection('contracts');
    setAuthError('');
  };

  const handleContractSubmit = async (values: ContractFormValues) => {
    if (!token) return;
    setSavingContract(true);
    setModalError('');
    const res = editingContract
      ? await updateContractDetails(token, { id: editingContract.id, ...values })
      : await createContract(token, values);
    setSavingContract(false);
    if (res.unauthorized) {
      handleUnauthorized();
      setModalOpen(false);
      return;
    }
    if (!res.ok || !res.contract) {
      setModalError(res.error || 'Não foi possível salvar o contrato.');
      return;
    }
    const saved = res.contract;
    setContracts((prev) => {
      const idx = prev.findIndex((c) => c.id === saved.id);
      if (idx >= 0) return prev.map((c) => (c.id === saved.id ? saved : c));
      return [saved, ...prev];
    });
    setModalOpen(false);
    setEditingContract(null);
    setSelectedContractId(saved.id);
  };

  const handleContractUpdated = (updated: InventoryContract) => {
    setContracts((prev) => {
      const idx = prev.findIndex((c) => c.id === updated.id);
      if (idx >= 0) return prev.map((c) => (c.id === updated.id ? updated : c));
      return [updated, ...prev];
    });
  };

  const handleCreateInventoryFromIntake = async (intake: ContractIntake) => {
    if (!token) return;
    setListError('');
    const contractNumber =
      intake.contractNumber || suggestContractNumber(intake.protocol, intake.createdAt);
    const notesParts: string[] = [
      `Origem: ${describePropertyAccess(intake.collection)}`,
      `Destino: ${describePropertyAccess(intake.delivery)}`,
      `Modalidade: ${getMoveTypeLabel(intake.moveType)}`,
    ];
    if (intake.itemsList.trim()) {
      notesParts.push(`Itens informados no fechamento: ${intake.itemsList.trim()}`);
    }
    if (intake.disassemblyItems.trim()) {
      notesParts.push(`Desmontagem/montagem: ${intake.disassemblyItems.trim()}`);
    }
    if (intake.generalNotes.trim()) {
      notesParts.push(`Observações: ${intake.generalNotes.trim()}`);
    }

    const res = await createContract(token, {
      clientName: intake.clientName,
      contractNumber,
      clientWhatsapp: intake.clientWhatsapp,
      originCity: intake.collection.cityState,
      originAddress: formatAddressLine(intake.collection),
      destinationCity: intake.delivery.cityState,
      destinationAddress: formatAddressLine(intake.delivery),
      collectionDate: intake.collectionDate,
      expectedDeliveryDate: intake.deliveryDateTbd ? '' : intake.deliveryDate,
      notes: notesParts.join(' | '),
    });

    if (res.unauthorized) {
      handleUnauthorized();
      return;
    }
    if (!res.ok || !res.contract) {
      setListError(res.error || 'Não foi possível criar o inventário digital a partir deste fechamento.');
      return;
    }

    const createdContract = res.contract;
    setContracts((prev) => [createdContract, ...prev]);

    void updateContractIntake(token, {
      id: intake.id,
      status: 'convertido',
      contractNumber,
      linkedInventoryId: createdContract.id,
    });

    setActiveSection('contracts');
    setSelectedContractId(createdContract.id);
  };

  const metrics = useMemo(() => computeDashboardMetrics(contracts), [contracts]);

  const filteredContracts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contracts.filter((c) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'coleta_em_andamento') {
          if (c.status !== 'coleta_em_andamento' && c.status !== 'rascunho') return false;
        } else if (c.status !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        c.clientName.toLowerCase().includes(q) ||
        c.contractNumber.toLowerCase().includes(q) ||
        c.originCity.toLowerCase().includes(q) ||
        c.destinationCity.toLowerCase().includes(q)
      );
    });
  }, [contracts, searchQuery, statusFilter]);

  const selectedContract = useMemo(
    () => (selectedContractId ? contracts.find((c) => c.id === selectedContractId) || null : null),
    [contracts, selectedContractId]
  );

  const canCreateContracts =
    currentUser?.role === 'admin' || !!currentUser?.permissions?.canCreateContracts;

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f0f2f5] flex flex-col">
      {/* Clean Dedicated Header */}
      <header className="sticky top-0 z-40 bg-[#0d0f15]/95 backdrop-blur-md border-b border-[#202433]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              title="Voltar ao site da TNK"
              className="flex items-center gap-2.5 shrink-0 cursor-pointer group"
            >
              <img
                src="/logo-tnk.png"
                alt="TNK Transportes e Logística"
                className="w-9 h-9 rounded-full object-cover border-2 border-[#ff6a00] bg-black"
              />
              <div className="text-left hidden sm:block">
                <span className="block text-sm font-black text-white leading-tight group-hover:text-[#ff6a00] transition">
                  Inventário Digital TNK
                </span>
                <span className="block text-[11px] text-gray-400 leading-tight">
                  Painel Operacional
                </span>
              </div>
            </button>

            {token && currentUser && (
              <nav className="hidden md:flex items-center gap-1 ml-4 pl-4 border-l border-[#232838]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('contracts');
                    setSelectedContractId(null);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    activeSection === 'contracts'
                      ? 'bg-[#ff6a00] text-white'
                      : 'text-gray-300 hover:text-white hover:bg-[#181b26]'
                  }`}
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  Contratos
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('proposals');
                    setSelectedContractId(null);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    activeSection === 'proposals'
                      ? 'bg-[#ff6a00] text-white'
                      : 'text-gray-300 hover:text-white hover:bg-[#181b26]'
                  }`}
                >
                  <ReceiptText className="w-3.5 h-3.5" />
                  Propostas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('intakes');
                    setSelectedContractId(null);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    activeSection === 'intakes'
                      ? 'bg-[#ff6a00] text-white'
                      : 'text-gray-300 hover:text-white hover:bg-[#181b26]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Fechamentos
                </button>
                {currentUser.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('team');
                      setSelectedContractId(null);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      activeSection === 'team'
                        ? 'bg-[#ff6a00] text-white'
                        : 'text-gray-300 hover:text-white hover:bg-[#181b26]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    Equipe TNK
                  </button>
                )}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {token && currentUser && (
              <>
                <div className="hidden lg:flex flex-col items-end mr-2 text-right">
                  <span className="text-xs font-bold text-white leading-tight">{currentUser.name}</span>
                  <span className="text-[11px] text-gray-400 leading-tight">
                    {currentUser.role === 'admin' ? 'Administrador TNK' : 'Equipe TNK'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadContracts(token)}
                  disabled={loadingContracts}
                  title="Atualizar lista"
                  className="h-10 px-3 rounded-xl bg-[#161923] hover:bg-[#1f2433] border border-[#262b3d] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#ff6a00] ${loadingContracts ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Atualizar</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="h-10 px-3 rounded-xl bg-[#161923] hover:bg-[#1f2433] border border-[#262b3d] text-xs font-semibold text-gray-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onGoHome}
              className="h-10 px-3 rounded-xl bg-[#161923] hover:bg-[#1f2433] border border-[#262b3d] text-xs font-semibold text-gray-300 hover:text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Site</span>
            </button>
          </div>
        </div>

        {/* Mobile Section Switcher when logged in */}
        {token && currentUser && (
          <div className="md:hidden border-t border-[#202433] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setActiveSection('contracts');
                setSelectedContractId(null);
              }}
              className={`flex-1 min-w-fit px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeSection === 'contracts'
                  ? 'bg-[#ff6a00] text-white'
                  : 'bg-[#141721] text-gray-300'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              Contratos
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('proposals');
                setSelectedContractId(null);
              }}
              className={`flex-1 min-w-fit px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeSection === 'proposals'
                  ? 'bg-[#ff6a00] text-white'
                  : 'bg-[#141721] text-gray-300'
              }`}
            >
              <ReceiptText className="w-3.5 h-3.5" />
              Propostas
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('intakes');
                setSelectedContractId(null);
              }}
              className={`flex-1 min-w-fit px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeSection === 'intakes'
                  ? 'bg-[#ff6a00] text-white'
                  : 'bg-[#141721] text-gray-300'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Fechamentos
            </button>
            {currentUser.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setActiveSection('team');
                  setSelectedContractId(null);
                }}
                className={`flex-1 min-w-fit px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeSection === 'team'
                    ? 'bg-[#ff6a00] text-white'
                    : 'bg-[#141721] text-gray-300'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Equipe
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {!serverChecked ? (
          <div className="max-w-md mx-auto py-20 text-center space-y-3">
            <RefreshCw className="w-6 h-6 text-[#ff6a00] animate-spin mx-auto" />
            <p className="text-sm text-gray-400">Verificando conexão com o servidor TNK...</p>
          </div>
        ) : !token || !currentUser ? (
          /* Unauthenticated View: Honest Server Status + Login / First-Run Admin Setup */
          <div className="max-w-md mx-auto py-8 sm:py-14 space-y-5">
            {!apiAvailable && (
              <div className="p-4 rounded-2xl bg-[#18161a] border border-amber-500/35 text-xs text-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <ServerOff className="w-4 h-4 shrink-0" />
                  <span>Ambiente de pré-visualização sem servidor PHP</span>
                </div>
                <p className="leading-relaxed text-amber-100/85">
                  O Inventário Digital TNK usa banco de dados persistente, autenticação protegida e upload de fotos no servidor PHP da Hostinger (sem depender do navegador como banco de dados). Após publicar a pasta <strong className="text-white">dist/</strong> na Hostinger, o login e os contratos ficam ativos automaticamente.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void refreshStatus()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 font-semibold text-amber-200 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Testar conexão novamente
                  </button>
                  <a
                    href="/proposta/montar"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ff6a00] hover:bg-[#e55f00] font-bold text-white"
                  >
                    Testar cadastro de Propostas
                  </a>
                </div>
              </div>
            )}

            <div className="p-6 sm:p-8 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-6">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#ff6a00] p-0.5 bg-black mx-auto">
                  <img
                    src="/logo-tnk.png"
                    alt="TNK Transportes e Logística"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
                <h1 className="text-xl font-bold text-white">
                  {apiAvailable && !configured
                    ? 'Configurar Administrador TNK'
                    : 'Acesso da Equipe TNK'}
                </h1>
                <p className="text-xs text-gray-400">
                  {apiAvailable && !configured
                    ? 'Primeiro acesso: cadastre o administrador principal do inventário digital.'
                    : 'Entre com seu e-mail e senha autorizados para gerenciar coletas, entregas e links de clientes.'}
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
                  {authError}
                </div>
              )}

              {apiAvailable && !configured ? (
                <form onSubmit={(e) => void handleSetupSubmit(e)} className="space-y-4">
                  <div>
                    <label htmlFor="inv-setup-name" className="text-xs font-medium text-gray-300 block mb-1">
                      Nome completo *
                    </label>
                    <input
                      id="inv-setup-name"
                      type="text"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      placeholder="Ex: Administração TNK"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-setup-email" className="text-xs font-medium text-gray-300 block mb-1">
                      E-mail do administrador *
                    </label>
                    <input
                      id="inv-setup-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@tnktransporteselogistica.com.br"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-setup-password" className="text-xs font-medium text-gray-300 block mb-1">
                      Senha (mínimo 8 caracteres) *
                    </label>
                    <input
                      id="inv-setup-password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Crie uma senha forte"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-setup-confirm" className="text-xs font-medium text-gray-300 block mb-1">
                      Confirmar senha *
                    </label>
                    <input
                      id="inv-setup-confirm"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full min-h-[48px] rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                  >
                    <Shield className="w-4 h-4" />
                    <span>{authBusy ? 'Configurando...' : 'Criar Acesso Administrativo'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
                  <div>
                    <label htmlFor="inv-login-email" className="text-xs font-medium text-gray-300 block mb-1">
                      E-mail
                    </label>
                    <input
                      id="inv-login-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu@email.com.br"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-login-password" className="text-xs font-medium text-gray-300 block mb-1">
                      Senha
                    </label>
                    <input
                      id="inv-login-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy || !apiAvailable}
                    className="w-full min-h-[48px] rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{authBusy ? 'Entrando...' : 'Entrar no Inventário'}</span>
                  </button>
                </form>
              )}

              <p className="text-[11px] text-gray-500 text-center leading-relaxed">
                Acesso restrito à equipe TNK. Clientes utilizam o link individual enviado pelo WhatsApp sem precisar criar conta.
              </p>
            </div>
          </div>
        ) : activeSection === 'proposals' ? (
          <ProposalsPanel
            token={token}
            currentUser={currentUser}
            onUnauthorized={handleUnauthorized}
          />
        ) : activeSection === 'intakes' ? (
          <ContractIntakesPanel
            token={token}
            currentUser={currentUser}
            onUnauthorized={handleUnauthorized}
            onCreateInventoryFromIntake={(intake) => void handleCreateInventoryFromIntake(intake)}
          />
        ) : activeSection === 'team' && currentUser.role === 'admin' ? (
          <TeamManagerPanel token={token} />
        ) : selectedContract ? (
          <ContractWorkspace
            contract={selectedContract}
            token={token}
            currentUser={currentUser}
            onBack={() => setSelectedContractId(null)}
            onEditContract={(c) => {
              setEditingContract(c);
              setModalError('');
              setModalOpen(true);
            }}
            onContractUpdated={handleContractUpdated}
            onUnauthorized={handleUnauthorized}
          />
        ) : (
          /* Authenticated Dashboard View */
          <div className="space-y-6">
            {/* Title + Primary CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  Inventário Digital TNK
                </h1>
                <p className="text-xs sm:text-sm text-gray-400 mt-1">
                  Acompanhe coletas, itens individuais, links seguros de clientes e entregas em tempo real.
                </p>
              </div>
              {canCreateContracts && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingContract(null);
                    setModalError('');
                    setModalOpen(true);
                  }}
                  className="min-h-[48px] px-5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-5 h-5" />
                  <span>Novo Inventário</span>
                </button>
              )}
            </div>

            {listError && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
                {listError}
              </div>
            )}

            {/* 6 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
              {[
                { label: 'Total de contratos', value: metrics.totalContracts, icon: ClipboardList, tone: 'text-white' },
                { label: 'Coletas em andamento', value: metrics.collectingCount, icon: Truck, tone: 'text-[#ff6a00]' },
                { label: 'Em transporte', value: metrics.inTransitCount, icon: MapPin, tone: 'text-sky-400' },
                { label: 'Entregas em andamento', value: metrics.deliveringCount, icon: PackageCheck, tone: 'text-amber-300' },
                { label: 'Entregas finalizadas', value: metrics.finalizedCount, icon: CheckCircle2, tone: 'text-emerald-400' },
                { label: 'Ocorrências abertas', value: metrics.openOccurrencesCount, icon: AlertTriangle, tone: metrics.openOccurrencesCount > 0 ? 'text-red-400' : 'text-gray-300' },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium text-gray-400 leading-snug">
                        {kpi.label}
                      </span>
                      <Icon className="w-4 h-4 text-gray-500 shrink-0 mt-0.5" />
                    </div>
                    <span className={`text-2xl font-bold tabular-nums ${kpi.tone}`}>
                      {kpi.value}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Search & Status Filter Toolbar */}
            <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nome do cliente ou número do contrato..."
                  aria-label="Buscar contrato"
                  className="w-full min-h-[44px] bg-[#14161f] border border-[#262a3a] rounded-xl pl-10 pr-4 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
                {STATUS_FILTERS.map((f) => {
                  const active = statusFilter === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setStatusFilter(f.value)}
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                        active
                          ? 'bg-[#ff6a00] text-white'
                          : 'bg-[#14161f] text-gray-400 hover:text-white border border-[#262a3a]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Contracts List */}
            {loadingContracts && contracts.length === 0 ? (
              <div className="p-12 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center">
                <RefreshCw className="w-5 h-5 text-[#ff6a00] animate-spin mx-auto mb-2" />
                <p className="text-sm text-gray-400">Carregando contratos...</p>
              </div>
            ) : filteredContracts.length === 0 ? (
              <div className="p-12 rounded-2xl bg-[#14161f] border border-[#262a3a] text-center space-y-3">
                <ClipboardList className="w-10 h-10 text-gray-600 mx-auto" />
                <div>
                  <h2 className="text-base font-bold text-white">
                    {contracts.length === 0
                      ? 'Nenhum inventário cadastrado ainda'
                      : 'Nenhum contrato corresponde à busca'}
                  </h2>
                  <p className="text-xs text-gray-400 mt-1">
                    {contracts.length === 0
                      ? 'Clique em "Novo Inventário" para registrar o primeiro contrato e gerar o link exclusivo do cliente.'
                      : 'Ajuste o termo de busca ou o filtro de etapa acima.'}
                  </p>
                </div>
                {contracts.length === 0 && canCreateContracts && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingContract(null);
                      setModalError('');
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Criar primeiro inventário
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredContracts.map((contract) => {
                  const stats = computeContractUnitStats(contract);
                  return (
                    <button
                      key={contract.id}
                      type="button"
                      onClick={() => setSelectedContractId(contract.id)}
                      className="w-full text-left p-4 sm:p-5 rounded-2xl bg-[#14161f] hover:bg-[#191c28] border border-[#262a3a] hover:border-[#3b425c] transition cursor-pointer group"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                            <span className="font-mono font-semibold text-[#ff6a00]">
                              {contract.contractNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-gray-200">
                              {getContractStatusLabel(contract.status)}
                            </span>
                            {stats.openOccurrences > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-red-400 font-semibold">
                                  {stats.openOccurrences} ocorrência(s) aberta(s)
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="text-base sm:text-lg font-bold text-white truncate">
                            {contract.clientName}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-gray-500" />
                              {contract.originCity} → {contract.destinationCity}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-gray-500" />
                              Coleta: {formatCollectionDate(contract.collectionDate)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-5 shrink-0">
                          <div className="space-y-1 text-right">
                            <div className="text-xs text-gray-400 tabular-nums">
                              Coleta: <strong className="text-white">{stats.collectedUnits}/{stats.totalUnits}</strong> ({stats.collectionPercent}%)
                            </div>
                            <div className="text-xs text-gray-400 tabular-nums">
                              Entrega: <strong className="text-white">{stats.receivedUnits}/{stats.collectedUnits}</strong> ({stats.deliveryPercent}%)
                            </div>
                            <div className="w-36 h-1.5 rounded-full bg-[#242838] overflow-hidden">
                              <div
                                className="h-full bg-[#ff6a00] transition-all duration-300"
                                style={{
                                  width: `${contract.deliveryReleased ? stats.deliveryPercent : stats.collectionPercent}%`,
                                }}
                              />
                            </div>
                          </div>
                          <ChevronRight className="w-5 h-5 text-gray-500 group-hover:text-[#ff6a00] transition shrink-0" />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      <ContractFormModal
        isOpen={modalOpen}
        initial={editingContract}
        saving={savingContract}
        error={modalError}
        onClose={() => {
          setModalOpen(false);
          setEditingContract(null);
        }}
        onSubmit={(values) => void handleContractSubmit(values)}
      />
    </div>
  );
};
