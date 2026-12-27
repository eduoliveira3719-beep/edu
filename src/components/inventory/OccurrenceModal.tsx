import React, { useState, useRef } from 'react';
import { X, Camera, AlertTriangle, Loader2 } from 'lucide-react';
import { ContractItemGroup, OccurrenceType } from '../../types';
import { OCCURRENCE_TYPE_LABELS } from '../../data/inventoryCatalog';
import { uploadInventoryPhoto } from '../../services/inventoryContractsApi';

interface OccurrenceModalProps {
  isOpen: boolean;
  items: ContractItemGroup[];
  contractId: string;
  bearerToken?: string;
  clientToken?: string;
  saving: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (payload: {
    type: OccurrenceType;
    itemId?: string;
    unitId?: string;
    description: string;
    photoIds: string[];
  }) => void;
}

export const OccurrenceModal: React.FC<OccurrenceModalProps> = ({
  isOpen,
  items,
  contractId,
  bearerToken,
  clientToken,
  saving,
  error,
  onClose,
  onSubmit,
}) => {
  const [type, setType] = useState<OccurrenceType>('avaria');
  const [selectedRef, setSelectedRef] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    setUploading(true);
    const res = await uploadInventoryPhoto(file, {
      bearerToken,
      contractId,
      clientToken,
    });
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!res.ok || !res.photoId) {
      setUploadError(res.error || 'Não foi possível enviar a fotografia.');
      return;
    }
    setPhotoIds((prev) => [...prev, res.photoId!]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const [itemId, unitId] = selectedRef ? selectedRef.split('::') : ['', ''];
    onSubmit({
      type,
      itemId: itemId || undefined,
      unitId: unitId || undefined,
      description: description.trim(),
      photoIds,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="occurrence-modal-title"
        className="w-full max-w-lg max-h-[92vh] bg-[#12141c] border border-[#2a2f40] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-[#232736] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#ff6a00]" />
            <h2 id="occurrence-modal-title" className="text-base font-bold text-white">
              Registrar Ocorrência
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar registro de ocorrência"
            className="w-10 h-10 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {(error || uploadError) && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
              {error || uploadError}
            </div>
          )}

          <div>
            <label htmlFor="occ-type" className="text-xs font-medium text-gray-300 block mb-1">
              Tipo de ocorrência *
            </label>
            <select
              id="occ-type"
              value={type}
              onChange={(e) => setType(e.target.value as OccurrenceType)}
              className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-3 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
            >
              {Object.entries(OCCURRENCE_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="occ-item" className="text-xs font-medium text-gray-300 block mb-1">
              Item ou unidade relacionada
            </label>
            <select
              id="occ-item"
              value={selectedRef}
              onChange={(e) => setSelectedRef(e.target.value)}
              className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-3 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
            >
              <option value="">Ocorrência geral da mudança</option>
              {items.map((group) => (
                <optgroup key={group.id} label={`#${String(group.itemNumber).padStart(2, '0')} ${group.description}`}>
                  <option value={`${group.id}::`}>{group.description} (grupo inteiro)</option>
                  {group.units.length > 1 &&
                    group.units.map((unit) => (
                      <option key={unit.id} value={`${group.id}::${unit.id}`}>
                        {unit.label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="occ-desc" className="text-xs font-medium text-gray-300 block mb-1">
              Descrição detalhada *
            </label>
            <textarea
              id="occ-desc"
              rows={4}
              required
              minLength={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explique o que ocorreu para que a equipe TNK analise e registre a tratativa..."
              className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-300">Fotografias (opcional, até 5 MB por foto)</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="w-full py-3 px-4 rounded-xl bg-[#0c0e14] hover:bg-[#191d28] border border-dashed border-[#343a4f] text-xs font-semibold text-gray-200 flex items-center justify-center gap-2 transition cursor-pointer min-h-[46px]"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin text-[#ff6a00]" /> : <Camera className="w-4 h-4 text-[#ff6a00]" />}
              <span>{uploading ? 'Enviando fotografia...' : 'Anexar Fotografia'}</span>
            </button>
            {photoIds.length > 0 && (
              <p className="text-xs text-green-400">
                {photoIds.length} foto(s) anexada(s) com sucesso.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#232736]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#1a1d28] hover:bg-[#252938] text-gray-300 text-xs font-bold cursor-pointer min-h-[44px]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-5 py-2.5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer disabled:opacity-60 min-h-[44px]"
            >
              {saving ? 'Registrando...' : 'Salvar Ocorrência'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
