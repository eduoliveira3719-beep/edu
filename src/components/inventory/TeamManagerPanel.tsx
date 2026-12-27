import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Trash2, Shield, RefreshCw, CheckCircle2, Ban } from 'lucide-react';
import { StaffPermissions, TnkRole, TnkUserProfile } from '../../types';
import {
  createTeamUser,
  deleteTeamUser,
  fetchTeamUsers,
  updateTeamUser,
} from '../../services/inventoryContractsApi';

interface TeamManagerPanelProps {
  token: string;
}

const DEFAULT_STAFF_PERMS: StaffPermissions = {
  canCreateContracts: false,
  canEditItems: true,
  canToggleCollection: true,
  canUncheckCollection: false,
  canReleaseDelivery: false,
  canManageOccurrences: true,
  canReopenContract: false,
};

const PERMISSION_LABELS: Array<{ key: keyof StaffPermissions; label: string }> = [
  { key: 'canCreateContracts', label: 'Criar/editar contratos e links' },
  { key: 'canEditItems', label: 'Cadastrar e editar itens' },
  { key: 'canToggleCollection', label: 'Marcar itens coletados' },
  { key: 'canUncheckCollection', label: 'Desmarcar item coletado' },
  { key: 'canReleaseDelivery', label: 'Liberar conferência de entrega' },
  { key: 'canManageOccurrences', label: 'Registrar e tratar ocorrências' },
  { key: 'canReopenContract', label: 'Reabrir contrato finalizado' },
];

export const TeamManagerPanel: React.FC<TeamManagerPanelProps> = ({ token }) => {
  const [users, setUsers] = useState<TnkUserProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');

  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [role, setRole] = useState<TnkRole>('staff');
  const [permissions, setPermissions] = useState<StaffPermissions>(DEFAULT_STAFF_PERMS);
  const [saving, setSaving] = useState<boolean>(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await fetchTeamUsers(token);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Erro ao carregar usuários.');
      return;
    }
    setUsers(res.users || []);
    setCurrentUserId(res.currentUserId || '');
  }, [token]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSaving(true);
    const res = await createTeamUser(token, { name: name.trim(), email: email.trim(), password, role, permissions });
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Não foi possível criar o usuário.');
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    setRole('staff');
    setPermissions(DEFAULT_STAFF_PERMS);
    setFeedback('Usuário cadastrado com sucesso.');
    await loadUsers();
  };

  const handleToggleActive = async (u: TnkUserProfile) => {
    if (u.id === 'root-admin' || u.id === currentUserId) return;
    setError('');
    const res = await updateTeamUser(token, { id: u.id, active: !u.active });
    if (!res.ok) {
      setError(res.error || 'Não foi possível atualizar o status.');
      return;
    }
    await loadUsers();
  };

  const handleTogglePermission = async (u: TnkUserProfile, key: keyof StaffPermissions) => {
    if (u.role === 'admin') return;
    const nextPerms: StaffPermissions = {
      ...u.permissions,
      [key]: !u.permissions[key],
    };
    const res = await updateTeamUser(token, { id: u.id, permissions: nextPerms });
    if (!res.ok) {
      setError(res.error || 'Erro ao atualizar permissão.');
      return;
    }
    setUsers((prev) => prev.map((item) => (item.id === u.id ? { ...item, permissions: nextPerms } : item)));
  };

  const handleDelete = async (u: TnkUserProfile) => {
    if (u.id === 'root-admin') return;
    setError('');
    const res = await deleteTeamUser(token, u.id);
    if (!res.ok) {
      setError(res.error || 'Erro ao remover usuário.');
      return;
    }
    setFeedback('Usuário removido.');
    await loadUsers();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#ff6a00]" />
            Equipe TNK e Permissões de Acesso
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Gerencie contas de Administrador TNK e Equipe operacional com permissões controladas pelo servidor.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          className="px-4 py-2 rounded-xl bg-[#181b25] hover:bg-[#232736] text-xs font-semibold text-gray-200 border border-[#2a2f40] flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#ff6a00] ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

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

      {/* Create Staff Member Form */}
      <form onSubmit={handleCreate} className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#ff6a00]" />
          Cadastrar Membro da Equipe
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="team-name" className="text-xs font-medium text-gray-400 block mb-1">
              Nome completo *
            </label>
            <input
              id="team-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Marcos Ribeiro"
              className="w-full bg-[#0e1016] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
            />
          </div>
          <div>
            <label htmlFor="team-email" className="text-xs font-medium text-gray-400 block mb-1">
              E-mail *
            </label>
            <input
              id="team-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="equipe@tnktransporteselogistica.com.br"
              className="w-full bg-[#0e1016] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
            />
          </div>
          <div>
            <label htmlFor="team-password" className="text-xs font-medium text-gray-400 block mb-1">
              Senha inicial (mín. 8) *
            </label>
            <input
              id="team-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres"
              className="w-full bg-[#0e1016] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
            />
          </div>
          <div>
            <label htmlFor="team-role" className="text-xs font-medium text-gray-400 block mb-1">
              Nível de acesso
            </label>
            <select
              id="team-role"
              value={role}
              onChange={(e) => setRole(e.target.value as TnkRole)}
              className="w-full bg-[#0e1016] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
            >
              <option value="staff">Equipe TNK</option>
              <option value="admin">Administrador TNK</option>
            </select>
          </div>
        </div>

        {role === 'staff' && (
          <div className="pt-2 border-t border-[#222636]">
            <p className="text-xs font-semibold text-gray-300 mb-2">Permissões da Equipe TNK</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {PERMISSION_LABELS.map((perm) => (
                <label
                  key={perm.key}
                  className="flex items-center gap-2.5 text-xs text-gray-200 cursor-pointer py-1.5"
                >
                  <input
                    type="checkbox"
                    checked={permissions[perm.key]}
                    onChange={(e) => setPermissions((p) => ({ ...p, [perm.key]: e.target.checked }))}
                    className="w-4 h-4 accent-[#ff6a00]"
                  />
                  <span>{perm.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60 min-h-[42px]"
          >
            {saving ? 'Cadastrando...' : 'Adicionar Usuário'}
          </button>
        </div>
      </form>

      {/* Users list */}
      <div className="space-y-3">
        {loading ? (
          <p className="text-xs text-gray-400">Carregando membros...</p>
        ) : (
          users.map((u) => (
            <div
              key={u.id}
              className="p-4 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                    <span className="font-bold text-white text-sm">{u.name}</span>
                    <span aria-hidden="true">·</span>
                    <span className={u.role === 'admin' ? 'text-[#ff6a00] font-semibold' : 'text-gray-300'}>
                      {u.role === 'admin' ? 'Administrador TNK' : 'Equipe TNK'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={u.active ? 'text-green-400' : 'text-red-400'}>
                      {u.active ? 'Ativo' : 'Desativado'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">{u.email}</p>
                </div>

                {u.id !== 'root-admin' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(u)}
                      className="px-3 py-1.5 rounded-lg bg-[#0e1016] hover:bg-[#1e2230] border border-[#2a2f40] text-xs font-medium text-gray-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      {u.active ? <Ban className="w-3.5 h-3.5 text-amber-400" /> : <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />}
                      {u.active ? 'Desativar' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(u)}
                      aria-label={`Remover ${u.name}`}
                      className="p-2 rounded-lg bg-[#0e1016] hover:bg-red-500/20 border border-[#2a2f40] text-gray-400 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {u.role === 'staff' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pt-2 border-t border-[#222636]">
                  {PERMISSION_LABELS.map((perm) => (
                    <label key={perm.key} className="flex items-center gap-2 text-[11px] text-gray-300 cursor-pointer py-1">
                      <input
                        type="checkbox"
                        checked={u.permissions[perm.key]}
                        onChange={() => void handleTogglePermission(u, perm.key)}
                        className="w-3.5 h-3.5 accent-[#ff6a00]"
                      />
                      <span>{perm.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
