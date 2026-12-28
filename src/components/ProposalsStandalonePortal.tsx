import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  FolderKanban,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ServerOff,
} from 'lucide-react';
import { TnkUserProfile } from '../types';
import {
  checkInventoryServerStatus,
  loginInventoryUser,
  setupPrimaryAdmin,
} from '../services/inventoryContractsApi';
import { ProposalsPanel } from './inventory/ProposalsPanel';

interface ProposalsStandalonePortalProps {
  onGoHome: () => void;
  onOpenInventory: () => void;
}

export const ProposalsStandalonePortal: React.FC<ProposalsStandalonePortalProps> = ({
  onGoHome,
  onOpenInventory,
}) => {
  const [serverChecked, setServerChecked] = useState<boolean>(false);
  const [apiAvailable, setApiAvailable] = useState<boolean>(false);
  const [configured, setConfigured] = useState<boolean>(false);

  // Auth token stays strictly in memory (never written to localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<TnkUserProfile | null>(null);

  // Login / first-run setup state
  const [setupName, setSetupName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setCurrentUser(null);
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
      setAuthError(res.error || 'Não foi possível criar o administrador.');
      return;
    }
    setConfigured(true);
    setToken(res.token);
    setCurrentUser(res.user);
    setPassword('');
    setConfirmPassword('');
  };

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
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUser(null);
    setAuthError('');
  };

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f0f2f5] flex flex-col">
      {/* Standalone Single-Row Top Bar */}
      <header className="bg-[#0d0f15] border-b border-[#1f2330] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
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
            <div className="text-left">
              <span className="block text-sm font-bold text-white leading-tight">
                Propostas TNK
              </span>
              <span className="hidden sm:block text-[11px] text-gray-400 leading-tight">
                Orçamentos interativos
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenInventory}
              className="min-h-[38px] px-3 rounded-xl bg-[#181b26] hover:bg-[#222636] border border-[#2a2f42] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FolderKanban className="w-3.5 h-3.5 text-[#ff6a00]" />
              <span className="hidden sm:inline">Inventário</span>
            </button>

            {token && currentUser && (
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[38px] px-3 rounded-xl bg-[#181b26] hover:bg-[#222636] border border-[#2a2f42] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            )}

            <button
              type="button"
              onClick={onGoHome}
              className="min-h-[38px] px-3 rounded-xl bg-[#181b26] hover:bg-[#222636] border border-[#2a2f42] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Site</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {!serverChecked ? (
          <div className="max-w-md mx-auto py-20 text-center space-y-3">
            <RefreshCw className="w-6 h-6 text-[#ff6a00] animate-spin mx-auto" />
            <p className="text-sm text-gray-400">Verificando conexão com o servidor TNK...</p>
          </div>
        ) : !token || !currentUser ? (
          <div className="max-w-md mx-auto py-8 sm:py-14 space-y-5">
            {!apiAvailable && (
              <div className="p-4 rounded-2xl bg-[#18161a] border border-amber-500/35 text-xs text-amber-200 space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <ServerOff className="w-4 h-4 shrink-0" />
                  <span>Ambiente de pré-visualização sem servidor PHP</span>
                </div>
                <p className="leading-relaxed text-amber-100/85">
                  Na Hostinger, esta página (<strong className="text-white">/propostas</strong>) abre direto com seu login protegido e salva todos os links no servidor. Aqui na prévia, você pode testar a montagem completa sem login.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href="/proposta/montar"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#ff6a00] hover:bg-[#e55f00] font-bold text-white"
                  >
                    Abrir prévia de cadastro
                  </a>
                  <button
                    type="button"
                    onClick={() => void refreshStatus()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 font-semibold text-amber-200 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Testar conexão
                  </button>
                </div>
              </div>
            )}

            <div className="p-6 sm:p-8 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-6">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#ff6a00] p-0.5 bg-black mx-auto">
                  <img
                    src="/logo-tnk.png"
                    alt="TNK Mudanças"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
                <h1 className="text-xl font-bold text-white">
                  {apiAvailable && !configured
                    ? 'Configurar Administrador TNK'
                    : 'Painel de Propostas TNK'}
                </h1>
                <p className="text-xs text-gray-400 leading-relaxed">
                  {apiAvailable && !configured
                    ? 'Crie o primeiro acesso da equipe TNK para gerenciar propostas e inventário.'
                    : 'Use o mesmo e-mail e senha da equipe TNK para montar e acompanhar orçamentos interativos.'}
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
                  {authError}
                </div>
              )}

              {apiAvailable && !configured ? (
                <form onSubmit={(e) => void handleSetupSubmit(e)} className="space-y-3.5">
                  <div>
                    <label htmlFor="prop-setup-name" className="text-xs font-semibold text-gray-300 block mb-1">
                      Seu nome *
                    </label>
                    <input
                      id="prop-setup-name"
                      type="text"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      placeholder="Nome completo"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="prop-setup-email" className="text-xs font-semibold text-gray-300 block mb-1">
                      E-mail *
                    </label>
                    <input
                      id="prop-setup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu@email.com.br"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="prop-setup-password" className="text-xs font-semibold text-gray-300 block mb-1">
                      Senha (mínimo 8 caracteres) *
                    </label>
                    <input
                      id="prop-setup-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Crie uma senha forte"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="prop-setup-confirm" className="text-xs font-semibold text-gray-300 block mb-1">
                      Confirmar senha *
                    </label>
                    <input
                      id="prop-setup-confirm"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full min-h-[46px] rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                    <span>Criar acesso e entrar</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-3.5">
                  <div>
                    <label htmlFor="prop-login-email" className="text-xs font-semibold text-gray-300 block mb-1">
                      E-mail
                    </label>
                    <input
                      id="prop-login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu@email.com.br"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <div>
                    <label htmlFor="prop-login-password" className="text-xs font-semibold text-gray-300 block mb-1">
                      Senha
                    </label>
                    <input
                      id="prop-login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy || !apiAvailable}
                    className="w-full min-h-[46px] rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                    <span>Entrar em Propostas</span>
                  </button>
                </form>
              )}

              <p className="text-[11px] text-gray-500 text-center leading-relaxed">
                Acesso restrito à equipe TNK. Cada cliente recebe apenas o link individual da própria proposta.
              </p>
            </div>
          </div>
        ) : (
          <ProposalsPanel
            token={token}
            currentUser={currentUser}
            onUnauthorized={handleUnauthorized}
          />
        )}
      </main>
    </div>
  );
};
