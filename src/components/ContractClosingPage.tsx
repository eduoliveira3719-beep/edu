import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Home,
  MapPin,
  MessageCircle,
  Package,
  ShieldCheck,
  User,
  Wallet,
  ServerOff,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  ContractIntakeAddress,
  ContractIntakePropertyType,
} from '../types';
import {
  buildClosingSubmittedWhatsAppUrl,
  formatCep,
  formatCpf,
  formatCurrencyBrl,
  formatPhoneBr,
  getMoveTypeLabel,
  isValidCpf,
  parseBrlAmount,
  TNK_COMPANY_INFO,
} from '../utils/contractIntake';
import { submitContractIntake } from '../services/contractIntakeApi';

interface ContractClosingPageProps {
  onGoHome: () => void;
}

const EMPTY_ADDRESS: ContractIntakeAddress = {
  zip: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  cityState: '',
  propertyType: 'Apartamento',
  hasElevator: true,
  stairsFloors: 0,
  hasAccessRestriction: false,
  accessRestrictionNote: '',
};

export const ContractClosingPage: React.FC<ContractClosingPageProps> = ({ onGoHome }) => {
  // 1. Contratante
  const [clientName, setClientName] = useState<string>('');
  const [clientCpf, setClientCpf] = useState<string>('');
  const [clientWhatsapp, setClientWhatsapp] = useState<string>('');
  const [clientEmail, setClientEmail] = useState<string>('');
  const [sameAddressAsCollection, setSameAddressAsCollection] = useState<boolean>(true);
  const [residentialAddress, setResidentialAddress] = useState<string>('');
  const [witnessName, setWitnessName] = useState<string>('');
  const [witnessCpf, setWitnessCpf] = useState<string>('');

  // 2. Coleta
  const [collection, setCollection] = useState<ContractIntakeAddress>({ ...EMPTY_ADDRESS });
  const [collectionDate, setCollectionDate] = useState<string>('');

  // 3. Entrega
  const [delivery, setDelivery] = useState<ContractIntakeAddress>({ ...EMPTY_ADDRESS });
  const [deliveryDate, setDeliveryDate] = useState<string>('');
  const [deliveryDateTbd, setDeliveryDateTbd] = useState<boolean>(false);

  // 4. Modalidade & Itens
  const [moveType, setMoveType] = useState<'Exclusiva' | 'Compartilhada'>('Exclusiva');
  const [itemsList, setItemsList] = useState<string>('');
  const [disassemblyItems, setDisassemblyItems] = useState<string>('');

  // 5. Valor & Observações
  const [agreedTotalRaw, setAgreedTotalRaw] = useState<string>('');
  const [generalNotes, setGeneralNotes] = useState<string>('');
  const [lgpdAccepted, setLgpdAccepted] = useState<boolean>(false);

  // Submission state
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [apiUnavailable, setApiUnavailable] = useState<boolean>(false);
  const [submittedProtocol, setSubmittedProtocol] = useState<string | null>(null);

  const parsedTotal = useMemo(() => parseBrlAmount(agreedTotalRaw), [agreedTotalRaw]);

  const cpfDigits = clientCpf.replace(/\D/g, '');
  const cpfInvalid = cpfDigits.length === 11 && !isValidCpf(clientCpf);

  const updateAddr = (
    setter: React.Dispatch<React.SetStateAction<ContractIntakeAddress>>,
    key: keyof ContractIntakeAddress,
    val: ContractIntakeAddress[keyof ContractIntakeAddress]
  ) => {
    setter((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setApiUnavailable(false);

    if (clientName.trim().length < 3) {
      setError('Informe seu nome completo.');
      return;
    }
    if (!isValidCpf(clientCpf)) {
      setError('Verifique o número do CPF informado.');
      return;
    }
    if (witnessCpf.trim() && !isValidCpf(witnessCpf)) {
      setError('O CPF da testemunha informado não é válido.');
      return;
    }
    if (clientWhatsapp.replace(/\D/g, '').length < 10) {
      setError('Informe um WhatsApp válido com DDD.');
      return;
    }
    if (!collection.street.trim() || !collection.cityState.trim()) {
      setError('Preencha o endereço e a cidade de coleta.');
      return;
    }
    if (!delivery.street.trim() || !delivery.cityState.trim()) {
      setError('Preencha o endereço e a cidade de entrega.');
      return;
    }
    if (!collectionDate) {
      setError('Informe a data prevista da coleta.');
      return;
    }
    if (itemsList.trim().length < 3) {
      setError('Informe os principais itens que serão transportados.');
      return;
    }
    if (!lgpdAccepted) {
      setError('Marque a confirmação de uso dos dados para emissão do contrato.');
      return;
    }

    setSubmitting(true);
    const res = await submitContractIntake({
      clientName: clientName.trim(),
      clientCpf: formatCpf(clientCpf),
      clientWhatsapp: formatPhoneBr(clientWhatsapp),
      clientEmail: clientEmail.trim(),
      witnessName: witnessName.trim(),
      witnessCpf: witnessCpf.trim() ? formatCpf(witnessCpf) : '',
      sameAddressAsCollection,
      residentialAddress: sameAddressAsCollection ? '' : residentialAddress.trim(),
      collection: {
        ...collection,
        street: collection.street.trim(),
        number: collection.number.trim(),
        complement: collection.complement.trim(),
        neighborhood: collection.neighborhood.trim(),
        cityState: collection.cityState.trim(),
        accessRestrictionNote: collection.hasAccessRestriction
          ? collection.accessRestrictionNote.trim()
          : '',
      },
      collectionDate,
      delivery: {
        ...delivery,
        street: delivery.street.trim(),
        number: delivery.number.trim(),
        complement: delivery.complement.trim(),
        neighborhood: delivery.neighborhood.trim(),
        cityState: delivery.cityState.trim(),
        accessRestrictionNote: delivery.hasAccessRestriction
          ? delivery.accessRestrictionNote.trim()
          : '',
      },
      deliveryDate: deliveryDateTbd ? '' : deliveryDate,
      deliveryDateTbd,
      moveType,
      itemsList: itemsList.trim(),
      disassemblyItems: disassemblyItems.trim(),
      agreedTotalValue: parsedTotal,
      paymentMethod: 'pix_40_60',
      generalNotes: generalNotes.trim(),
      lgpdAccepted: true,
    });
    setSubmitting(false);

    if (!res.apiAvailable) {
      setApiUnavailable(true);
      setError('Este ambiente de prévia não possui servidor PHP ativo. Após publicar na Hostinger, os dados serão gravados diretamente no painel TNK.');
      return;
    }
    if (!res.ok || !res.protocol) {
      setError(res.error || 'Não foi possível enviar os dados. Tente novamente.');
      return;
    }
    setSubmittedProtocol(res.protocol);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderAddressFields = (
    prefix: string,
    addr: ContractIntakeAddress,
    setter: React.Dispatch<React.SetStateAction<ContractIntakeAddress>>
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
      <div className="sm:col-span-4">
        <label htmlFor={`${prefix}-zip`} className="text-xs font-medium text-gray-300 block mb-1">
          CEP (opcional)
        </label>
        <input
          id={`${prefix}-zip`}
          type="text"
          inputMode="numeric"
          value={addr.zip}
          onChange={(e) => updateAddr(setter, 'zip', formatCep(e.target.value))}
          placeholder="00000-000"
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
        />
      </div>

      <div className="sm:col-span-8">
        <label htmlFor={`${prefix}-city`} className="text-xs font-medium text-gray-300 block mb-1">
          Cidade e UF *
        </label>
        <input
          id={`${prefix}-city`}
          type="text"
          required
          value={addr.cityState}
          onChange={(e) => updateAddr(setter, 'cityState', e.target.value)}
          placeholder="Ex: Montes Claros - MG"
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
        />
      </div>

      <div className="sm:col-span-9">
        <label htmlFor={`${prefix}-street`} className="text-xs font-medium text-gray-300 block mb-1">
          Rua / Avenida *
        </label>
        <input
          id={`${prefix}-street`}
          type="text"
          required
          value={addr.street}
          onChange={(e) => updateAddr(setter, 'street', e.target.value)}
          placeholder="Ex: Av. Brasil"
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
        />
      </div>

      <div className="sm:col-span-3">
        <label htmlFor={`${prefix}-number`} className="text-xs font-medium text-gray-300 block mb-1">
          Número *
        </label>
        <input
          id={`${prefix}-number`}
          type="text"
          required
          value={addr.number}
          onChange={(e) => updateAddr(setter, 'number', e.target.value)}
          placeholder="Ex: 123"
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
        />
      </div>

      <div className="sm:col-span-6">
        <label htmlFor={`${prefix}-neighborhood`} className="text-xs font-medium text-gray-300 block mb-1">
          Bairro *
        </label>
        <input
          id={`${prefix}-neighborhood`}
          type="text"
          required
          value={addr.neighborhood}
          onChange={(e) => updateAddr(setter, 'neighborhood', e.target.value)}
          placeholder="Ex: Centro"
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
        />
      </div>

      <div className="sm:col-span-6">
        <label htmlFor={`${prefix}-comp`} className="text-xs font-medium text-gray-300 block mb-1">
          Complemento (bloco, apto, casa)
        </label>
        <input
          id={`${prefix}-comp`}
          type="text"
          value={addr.complement}
          onChange={(e) => updateAddr(setter, 'complement', e.target.value)}
          placeholder="Ex: Apto 302, Bloco B"
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
        />
      </div>

      <div className="sm:col-span-5">
        <label htmlFor={`${prefix}-prop`} className="text-xs font-medium text-gray-300 block mb-1">
          Tipo de imóvel *
        </label>
        <select
          id={`${prefix}-prop`}
          value={addr.propertyType}
          onChange={(e) =>
            updateAddr(setter, 'propertyType', e.target.value as ContractIntakePropertyType)
          }
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
        >
          <option value="Apartamento">Apartamento</option>
          <option value="Casa">Casa</option>
          <option value="Comercial / Outro">Comercial / Outro</option>
        </select>
      </div>

      <div className="sm:col-span-4">
        <label htmlFor={`${prefix}-elev`} className="text-xs font-medium text-gray-300 block mb-1">
          Possui elevador?
        </label>
        <select
          id={`${prefix}-elev`}
          value={addr.hasElevator ? 'sim' : 'nao'}
          onChange={(e) => updateAddr(setter, 'hasElevator', e.target.value === 'sim')}
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
        >
          <option value="sim">Sim, com elevador</option>
          <option value="nao">Não / sem elevador</option>
        </select>
      </div>

      <div className="sm:col-span-3">
        <label htmlFor={`${prefix}-stairs`} className="text-xs font-medium text-gray-300 block mb-1">
          Andares/escadas
        </label>
        <input
          id={`${prefix}-stairs`}
          type="number"
          min={0}
          max={40}
          disabled={addr.hasElevator}
          value={addr.hasElevator ? 0 : addr.stairsFloors}
          onChange={(e) => updateAddr(setter, 'stairsFloors', Math.max(0, Number(e.target.value) || 0))}
          className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white tabular-nums focus:outline-none focus:border-[#ff6a00] disabled:opacity-45"
        />
      </div>

      <div className="sm:col-span-12 space-y-2 pt-1">
        <label className="flex items-start gap-2.5 text-xs text-gray-300 cursor-pointer">
          <input
            type="checkbox"
            checked={addr.hasAccessRestriction}
            onChange={(e) => updateAddr(setter, 'hasAccessRestriction', e.target.checked)}
            className="w-4 h-4 accent-[#ff6a00] mt-0.5 shrink-0"
          />
          <span>
            Existe alguma restrição de condomínio, horário, vaga de caminhão ou distância longa até a porta?
          </span>
        </label>
        {addr.hasAccessRestriction && (
          <input
            type="text"
            value={addr.accessRestrictionNote}
            onChange={(e) => updateAddr(setter, 'accessRestrictionNote', e.target.value)}
            placeholder="Descreva rapidamente (ex: caminhão não entra no condomínio, só até 17h)"
            className="w-full min-h-[44px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f0f2f5] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#0d0f15]/95 backdrop-blur-md border-b border-[#202433]">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 cursor-pointer min-w-0"
          >
            <img
              src="/logo-tnk.png"
              alt="TNK Mudanças Transportes e Logística"
              className="w-9 h-9 rounded-full object-cover border-2 border-[#ff6a00] bg-black shrink-0"
            />
            <div className="text-left min-w-0">
              <span className="block text-sm font-black text-white leading-tight truncate">
                Fechamento de Orçamento
              </span>
              <span className="block text-[11px] text-gray-400 leading-tight">
                TNK Mudanças Transportes e Logística
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[40px] px-3 rounded-xl bg-[#161923] hover:bg-[#1f2433] border border-[#262b3d] text-xs font-semibold text-gray-300 hover:text-white flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Site TNK</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 sm:py-8 pb-16">
        {submittedProtocol ? (
          /* Success Screen */
          <div className="p-6 sm:p-8 rounded-2xl bg-[#14161f] border border-emerald-500/35 space-y-5 text-center mt-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-mono font-semibold text-[#ff6a00] block">
                Protocolo: {submittedProtocol}
              </span>
              <h1 className="text-2xl font-bold text-white">
                Dados enviados com sucesso!
              </h1>
              <p className="text-sm text-gray-300 max-w-lg mx-auto leading-relaxed">
                Recebemos suas informações para elaboração do contrato oficial de mudança. Nossa equipe já vai conferir os dados e enviar o contrato para assinatura digital.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#0e1016] border border-[#222636] text-xs text-gray-300 text-left space-y-1 max-w-md mx-auto">
              <p><strong className="text-gray-400">Cliente:</strong> {clientName}</p>
              <p><strong className="text-gray-400">Trajeto:</strong> {collection.cityState} → {delivery.cityState}</p>
              <p><strong className="text-gray-400">Modalidade:</strong> {getMoveTypeLabel(moveType)}</p>
              {parsedTotal && (
                <p><strong className="text-gray-400">Valor informado:</strong> {formatCurrencyBrl(parsedTotal)}</p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href={buildClosingSubmittedWhatsAppUrl({
                  protocol: submittedProtocol,
                  clientName,
                  collection,
                  delivery,
                  collectionDate,
                  deliveryDate,
                  deliveryDateTbd,
                  agreedTotalValue: parsedTotal,
                  moveType,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-black text-sm font-bold flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-5 h-5" />
                <span>Avisar a TNK no WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={onGoHome}
                className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] text-gray-200 text-sm font-semibold cursor-pointer"
              >
                Voltar ao início
              </button>
            </div>
          </div>
        ) : (
          /* Closing Form */
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#ff6a00]">
                <FileText className="w-4 h-4" />
                <span>Dados para emissão do contrato oficial</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Vamos finalizar sua mudança!
              </h1>
              <p className="text-sm text-gray-400 leading-relaxed">
                Preencha os dados abaixo para prepararmos o seu contrato de transporte com segurança. Não é necessário assinar agora — enviaremos o documento pronto para assinatura digital (ex.: gov.br).
              </p>
            </div>

            {apiUnavailable && (
              <div className="p-4 rounded-2xl bg-[#18161a] border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2.5 leading-relaxed">
                <ServerOff className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Este link está sendo exibido na pré-visualização sem servidor PHP. Após publicar na Hostinger, os envios ficam salvos diretamente no painel administrativo TNK.
                </span>
              </div>
            )}

            {error && !apiUnavailable && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-red-300 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* 1. Dados do Contratante */}
            <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <User className="w-4 h-4 text-[#ff6a00]" />
                <span>1. Dados do Contratante</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label htmlFor="cc-name" className="text-xs font-medium text-gray-300 block mb-1">
                    Nome completo (conforme documento) *
                  </label>
                  <input
                    id="cc-name"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex: João da Silva Souza"
                    className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                  />
                </div>

                <div>
                  <label htmlFor="cc-cpf" className="text-xs font-medium text-gray-300 block mb-1">
                    CPF *
                  </label>
                  <input
                    id="cc-cpf"
                    type="text"
                    inputMode="numeric"
                    required
                    value={clientCpf}
                    onChange={(e) => setClientCpf(formatCpf(e.target.value))}
                    placeholder="000.000.000-00"
                    className={`w-full min-h-[46px] bg-[#0c0e14] border rounded-xl px-3.5 text-sm font-mono text-white placeholder-gray-500 focus:outline-none ${
                      cpfInvalid ? 'border-red-500/70' : 'border-[#2a2f40] focus:border-[#ff6a00]'
                    }`}
                  />
                  {cpfInvalid && (
                    <span className="text-[11px] text-red-400 mt-1 block">
                      CPF inválido — confira os dígitos.
                    </span>
                  )}
                </div>

                <div>
                  <label htmlFor="cc-wa" className="text-xs font-medium text-gray-300 block mb-1">
                    WhatsApp com DDD *
                  </label>
                  <input
                    id="cc-wa"
                    type="tel"
                    inputMode="tel"
                    required
                    value={clientWhatsapp}
                    onChange={(e) => setClientWhatsapp(formatPhoneBr(e.target.value))}
                    placeholder="(38) 99999-0000"
                    className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cc-email" className="text-xs font-medium text-gray-300 block mb-1">
                    E-mail (opcional — para envio do contrato)
                  </label>
                  <input
                    id="cc-email"
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="seu@email.com.br"
                    className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                  />
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-[#222636] space-y-2">
                  <p className="text-xs font-medium text-gray-300">
                    Testemunha ou segundo responsável (opcional)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      id="cc-witness-name"
                      type="text"
                      value={witnessName}
                      onChange={(e) => setWitnessName(e.target.value)}
                      placeholder="Nome completo da testemunha"
                      className="w-full min-h-[44px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                    <input
                      id="cc-witness-cpf"
                      type="text"
                      inputMode="numeric"
                      value={witnessCpf}
                      onChange={(e) => setWitnessCpf(formatCpf(e.target.value))}
                      placeholder="CPF da testemunha (opcional)"
                      className="w-full min-h-[44px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm font-mono text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Endereço e Data de Coleta */}
            <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Home className="w-4 h-4 text-[#ff6a00]" />
                  <span>2. Local e Data da Coleta (Retirada)</span>
                </h2>
                <div>
                  <label htmlFor="cc-col-date" className="text-[11px] text-gray-400 block sm:text-right mb-0.5">
                    Data prevista da coleta *
                  </label>
                  <input
                    id="cc-col-date"
                    type="date"
                    required
                    value={collectionDate}
                    onChange={(e) => setCollectionDate(e.target.value)}
                    className="min-h-[42px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#ff6a00]"
                  />
                </div>
              </div>

              {renderAddressFields('col', collection, setCollection)}

              <div className="pt-2 border-t border-[#222636] space-y-2">
                <label className="flex items-center gap-2.5 text-xs text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sameAddressAsCollection}
                    onChange={(e) => setSameAddressAsCollection(e.target.checked)}
                    className="w-4 h-4 accent-[#ff6a00]"
                  />
                  <span>Meu endereço residencial no contrato é o mesmo da coleta</span>
                </label>
                {!sameAddressAsCollection && (
                  <input
                    type="text"
                    value={residentialAddress}
                    onChange={(e) => setResidentialAddress(e.target.value)}
                    placeholder="Informe o endereço residencial completo para constar no contrato"
                    className="w-full min-h-[44px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                  />
                )}
              </div>
            </section>

            {/* 3. Endereço e Data de Entrega */}
            <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#ff6a00]" />
                  <span>3. Local e Data da Entrega (Destino)</span>
                </h2>
                <div className="space-y-1">
                  <label htmlFor="cc-del-date" className="text-[11px] text-gray-400 block sm:text-right">
                    Previsão de entrega
                  </label>
                  <input
                    id="cc-del-date"
                    type="date"
                    disabled={deliveryDateTbd}
                    value={deliveryDateTbd ? '' : deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="min-h-[42px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#ff6a00] disabled:opacity-45"
                  />
                  <label className="flex items-center sm:justify-end gap-2 text-[11px] text-gray-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deliveryDateTbd}
                      onChange={(e) => setDeliveryDateTbd(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#ff6a00]"
                    />
                    <span>Data a combinar</span>
                  </label>
                </div>
              </div>

              {renderAddressFields('del', delivery, setDelivery)}
            </section>

            {/* 4. Modalidade, Itens e Desmontagem */}
            <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-[#ff6a00]" />
                <span>4. Modalidade e Lista de Itens</span>
              </h2>

              <div className="grid grid-cols-2 gap-2.5">
                {(['Exclusiva', 'Compartilhada'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setMoveType(type)}
                    className={`min-h-[46px] rounded-xl border text-sm font-bold transition cursor-pointer ${
                      moveType === type
                        ? 'bg-[#ff6a00] border-[#ff6a00] text-white'
                        : 'bg-[#0c0e14] border-[#2a2f40] text-gray-300 hover:border-[#3d445d]'
                    }`}
                  >
                    {getMoveTypeLabel(type)}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="cc-items" className="text-xs font-medium text-gray-300 block mb-1">
                  Itens que serão transportados *
                </label>
                <textarea
                  id="cc-items"
                  rows={4}
                  required
                  value={itemsList}
                  onChange={(e) => setItemsList(e.target.value)}
                  placeholder="Ex: 01 sofá retrátil, 01 mesa de jantar com 04 cadeiras, 01 geladeira, 01 fogão, 01 máquina de lavar, 01 cama casal com colchão, 01 guarda-roupas, 01 TV e caixas com miudezas."
                  className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl p-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Conforme a Cláusula 1.1 do contrato, itens não relacionados devem ser avisados previamente.
                </p>
              </div>

              <div>
                <label htmlFor="cc-disasm" className="text-xs font-medium text-gray-300 block mb-1">
                  Itens que precisarão de desmontagem e montagem (opcional)
                </label>
                <textarea
                  id="cc-disasm"
                  rows={2}
                  value={disassemblyItems}
                  onChange={(e) => setDisassemblyItems(e.target.value)}
                  placeholder="Ex: 01 guarda-roupas 6 portas, 01 mesa de jantar, 01 cama box."
                  className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl p-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                />
                <p className="text-[11px] text-gray-500 mt-1">
                  Apenas os móveis listados aqui entram no serviço de desmontagem/montagem (Cláusula 3.1). Não realizamos instalações elétricas ou hidráulicas.
                </p>
              </div>
            </section>

            {/* 5. Valor & Observações */}
            <section className="p-5 rounded-2xl bg-[#14161f] border border-[#262a3a] space-y-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#ff6a00]" />
                <span>5. Valor Combinado e Observações</span>
              </h2>

              <div>
                <label htmlFor="cc-value" className="text-xs font-medium text-gray-300 block mb-1">
                  Valor total combinado com a TNK (opcional)
                </label>
                <input
                  id="cc-value"
                  type="text"
                  inputMode="decimal"
                  value={agreedTotalRaw}
                  onChange={(e) => setAgreedTotalRaw(e.target.value)}
                  placeholder="Ex: 4500,00"
                  className="w-full min-h-[46px] bg-[#0c0e14] border border-[#2a2f40] rounded-xl px-3.5 text-sm font-mono text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                />
              </div>

              <div>
                <label htmlFor="cc-notes" className="text-xs font-medium text-gray-300 block mb-1">
                  Observações adicionais (opcional)
                </label>
                <textarea
                  id="cc-notes"
                  rows={2}
                  value={generalNotes}
                  onChange={(e) => setGeneralNotes(e.target.value)}
                  placeholder="Ex: Horário permitido pela portaria, contato de quem recebe no destino..."
                  className="w-full bg-[#0c0e14] border border-[#2a2f40] rounded-xl p-3.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#ff6a00]"
                />
              </div>

              <label className="flex items-start gap-3 text-xs text-gray-300 cursor-pointer pt-2 border-t border-[#222636] leading-relaxed">
                <input
                  type="checkbox"
                  required
                  checked={lgpdAccepted}
                  onChange={(e) => setLgpdAccepted(e.target.checked)}
                  className="w-4 h-4 accent-[#ff6a00] mt-0.5 shrink-0"
                />
                <span>
                  Declaro que os dados acima estão corretos e autorizo o uso exclusivo pela{' '}
                  <strong className="text-white">{TNK_COMPANY_INFO.legalName}</strong> (CNPJ {TNK_COMPANY_INFO.cnpj}) para elaboração do contrato de transporte da minha mudança.
                </span>
              </label>
            </section>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-2xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-base font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
              <span>{submitting ? 'Enviando seus dados...' : 'Enviar Dados para o Contrato'}</span>
            </button>

            <p className="text-[11px] text-gray-500 text-center flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Seus dados são protegidos e enviados diretamente ao painel da equipe TNK.</span>
            </p>
          </form>
        )}
      </main>
    </div>
  );
};
