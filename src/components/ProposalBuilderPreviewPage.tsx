import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { MovingProposal, TnkUserProfile } from '../types';
import { ProposalsPanel } from './inventory/ProposalsPanel';
import { ProposalClientPage } from './ProposalClientPage';

interface ProposalBuilderPreviewPageProps {
  onGoHome: () => void;
}

const PREVIEW_USER: TnkUserProfile = {
  id: 'preview-admin',
  name: 'Prévia TNK',
  email: 'previa@tnk.local',
  role: 'admin',
  active: true,
  permissions: {
    canCreateContracts: true,
    canEditItems: true,
    canToggleCollection: true,
    canUncheckCollection: true,
    canReleaseDelivery: true,
    canManageOccurrences: true,
    canReopenContract: true,
  },
  createdAt: new Date().toISOString(),
};

export const ProposalBuilderPreviewPage: React.FC<ProposalBuilderPreviewPageProps> = ({
  onGoHome,
}) => {
  const [previewProposal, setPreviewProposal] = useState<MovingProposal | null>(null);

  if (previewProposal) {
    return (
      <ProposalClientPage
        publicToken="exemplo"
        previewProposal={previewProposal}
        onBackToBuilder={() => setPreviewProposal(null)}
        onGoHome={onGoHome}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f0f2f5] flex flex-col">
      <div className="bg-[#181b26] border-b border-[#2a2f42] text-gray-200 py-2 px-4 text-center text-xs">
        Prévia de demonstração (não salva no servidor) · Monte ou edite uma proposta e clique em{' '}
        <strong className="text-[#ff8533]">Abrir como Cliente</strong> para testar exatamente como ficará o link.
      </div>

      <header className="bg-[#0d0f15] border-b border-[#1f2330]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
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
                TNK Mudanças · Propostas
              </span>
              <span className="block text-[11px] text-gray-400 leading-tight">
                Prévia do painel de cadastro
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#181b26] hover:bg-[#222636] border border-[#2a2f42] text-xs font-semibold text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao Site
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <ProposalsPanel
          token="preview-only"
          currentUser={PREVIEW_USER}
          onUnauthorized={() => {}}
          previewMode
          onPreviewClientProposal={(proposal) => {
            setPreviewProposal(proposal);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </main>
    </div>
  );
};
