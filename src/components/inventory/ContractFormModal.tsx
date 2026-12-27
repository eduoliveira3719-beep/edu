import React, { useState, useEffect } from 'react';
import { X, Save } from 'lucide-react';
import { InventoryContract } from '../../types';

export interface ContractFormValues {
  clientName: string;
  contractNumber: string;
  clientWhatsapp: string;
  originCity: string;
  originAddress: string;
  destinationCity: string;
  destinationAddress: string;
  collectionDate: string;
  expectedDeliveryDate: string;
  notes: string;
}

interface ContractFormModalProps {
  isOpen: boolean;
  initial?: InventoryContract | null;
  saving: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (values: ContractFormValues) => void;
}

const EMPTY_VALUES: ContractFormValues = {
  clientName: '',
  contractNumber: '',
  clientWhatsapp: '',
  originCity: '',
  originAddress: '',
  destinationCity: '',
  destinationAddress: '',
  collectionDate: new Date().toISOString().split('T')[0],
  expectedDeliveryDate: '',
  notes: '',
};

export const ContractFormModal: React.FC<ContractFormModalProps> = ({
  isOpen,
  initial,
  saving,
  error,
  onClose,
  onSubmit,
}) => {
  const [values, setValues] = useState<ContractFormValues>(EMPTY_VALUES);

  useEffect(() => {
    if (!isOpen) return;
    if (initial) {
      setValues({
        clientName: initial.clientName,
        contractNumber: initial.contractNumber,
        clientWhatsapp: initial.clientWhatsapp || '',
        originCity: initial.originCity,
        originAddress: initial.originAddress || '',
        destinationCity: initial.destinationCity,
        destinationAddress: initial.destinationAddress || '',
        collectionDate: initial.collectionDate || '',
        expectedDeliveryDate: initial.expectedDeliveryDate || '',
        notes: initial.notes || '',
      });
    } else {
      setValues({
        ...EMPTY_VALUES,
        contractNumber: `TNK-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`,
      });
    }
  }, [isOpen, initial]);

  if (!isOpen) return null;

  const setField = (key: keyof ContractFormValues, val: string) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contract-modal-title"
        className="w-full max-w-2xl max-h-[92vh] bg-[#12141c] border border-[#2a2f40] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-[#232736] flex items-center justify-between">
          <div>
            <h2 id="contract-modal-title" className="text-base sm:text-lg font-bold text-white">
              {initial ? 'Editar Dados do Contrato' : 'Novo Inventário Digital'}
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Preencha os dados do cliente e do trajeto da mudança
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário de contrato"
            className="w-10 h-10 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-gray-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(values);
          }}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4"
        >
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="cf-client-name" className="text-xs font-medium text-gray-300 block mb-1">
                Nome do cliente *
              </label>
              <input
                id="cf-client-name"
                type="text"
                required
                value={values.clientName}
                onChange={(e) => setField('clientName', e.target.value)}
                placeholder="Ex: Juliana Martins de Oliveira"
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-contract-number" className="text-xs font-medium text-gray-300 block mb-1">
                Número do contrato *
              </label>
              <input
                id="cf-contract-number"
                type="text"
                required
                value={values.contractNumber}
                onChange={(e) => setField('contractNumber', e.target.value)}
                placeholder="Ex: TNK-2026-104"
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-whatsapp" className="text-xs font-medium text-gray-300 block mb-1">
                WhatsApp do cliente
              </label>
              <input
                id="cf-whatsapp"
                type="tel"
                value={values.clientWhatsapp}
                onChange={(e) => setField('clientWhatsapp', e.target.value)}
                placeholder="Ex: (38) 99999-0000"
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-origin-city" className="text-xs font-medium text-gray-300 block mb-1">
                Cidade de origem *
              </label>
              <input
                id="cf-origin-city"
                type="text"
                required
                value={values.originCity}
                onChange={(e) => setField('originCity', e.target.value)}
                placeholder="Ex: Montes Claros - MG"
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-origin-address" className="text-xs font-medium text-gray-300 block mb-1">
                Endereço de origem
              </label>
              <input
                id="cf-origin-address"
                type="text"
                value={values.originAddress}
                onChange={(e) => setField('originAddress', e.target.value)}
                placeholder="Rua, número, bairro"
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-dest-city" className="text-xs font-medium text-gray-300 block mb-1">
                Cidade de destino *
              </label>
              <input
                id="cf-dest-city"
                type="text"
                required
                value={values.destinationCity}
                onChange={(e) => setField('destinationCity', e.target.value)}
                placeholder="Ex: Belo Horizonte - MG"
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-dest-address" className="text-xs font-medium text-gray-300 block mb-1">
                Endereço de destino
              </label>
              <input
                id="cf-dest-address"
                type="text"
                value={values.destinationAddress}
                onChange={(e) => setField('destinationAddress', e.target.value)}
                placeholder="Rua, número, bairro"
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-collection-date" className="text-xs font-medium text-gray-300 block mb-1">
                Data da coleta
              </label>
              <input
                id="cf-collection-date"
                type="date"
                value={values.collectionDate}
                onChange={(e) => setField('collectionDate', e.target.value)}
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div>
              <label htmlFor="cf-delivery-date" className="text-xs font-medium text-gray-300 block mb-1">
                Previsão de entrega
              </label>
              <input
                id="cf-delivery-date"
                type="date"
                value={values.expectedDeliveryDate}
                onChange={(e) => setField('expectedDeliveryDate', e.target.value)}
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cf-notes" className="text-xs font-medium text-gray-300 block mb-1">
                Observações do contrato
              </label>
              <textarea
                id="cf-notes"
                rows={3}
                value={values.notes}
                onChange={(e) => setField('notes', e.target.value)}
                placeholder="Horário de condomínio, acesso para caminhão, itens especiais..."
                className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#232736]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-gray-300 text-xs font-bold transition cursor-pointer min-h-[44px]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-60 min-h-[44px]"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Salvando...' : initial ? 'Salvar Alterações' : 'Criar Inventário'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
