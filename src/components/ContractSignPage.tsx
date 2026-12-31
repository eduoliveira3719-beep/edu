import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  MessageCircle,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  Loader2,
  PenLine,
  Lock,
  FileEdit,
} from 'lucide-react';
import { ContractClauseSection, SignableContractRecord } from '../types';
import {
  formatAddressLine,
  formatCpf,
  formatCurrencyBrl,
  TNK_COMPANY_INFO,
} from '../utils/contractIntake';
import {
  buildContractSignedWhatsAppUrl,
  computeDemoContractHash,
  createExampleSignableContract,
  formatDateTimeBrasilia,
  formatVerificationCodeFromHash,
  resolveContractClauses,
} from '../utils/contractSign';
import { generateTnkContractPdf } from '../utils/contractPdf';
import {
  fetchSignableContractByToken,
  submitContractSignature,
} from '../services/contractSignApi';
import { SignaturePad, SignaturePadHandle } from './SignaturePad';
import { ContractClausesEditorModal } from './inventory/ContractClausesEditorModal';

interface ContractSignPageProps {
  publicToken: string;
  onGoHome: () => void;
}

export const ContractSignPage: React.FC<ContractSignPageProps> = ({
  publicToken,
  onGoHome,
}) => {
  const isDemo = publicToken.trim().toLowerCase() === 'exemplo';
  const [record, setRecord] = useState<SignableContractRecord | null>(() =>
    isDemo ? createExampleSignableContract() : null
  );
  const [loading, setLoading] = useState<boolean>(!isDemo);
  const [loadError, setLoadError] = useState<string>('');
  const [cpfInput, setCpfInput] = useState<string>('');
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [hasStroke, setHasStroke] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [isDemoEditorOpen, setIsDemoEditorOpen] = useState<boolean>(false);
  const [demoFeedback, setDemoFeedback] = useState<string>('');

  const signaturePadRef = useRef<SignaturePadHandle | null>(null);
  const confirmationRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isDemo) {
      setRecord(createExampleSignableContract());
      setLoading(false);
      setLoadError('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError('');
    void fetchSignableContractByToken(publicToken).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok || !res.record) {
        setLoadError(
          res.error || 'Não foi possível localizar este contrato para assinatura.'
        );
        return;
      }
      setRecord(res.record);
    });
    return () => {
      cancelled = true;
    };
  }, [publicToken, isDemo]);

  const clauses = useMemo(() => {
    if (!record) return [];
    return resolveContractClauses(record.intake, record.totalValue, record.customClauses);
  }, [record]);

  const effectiveNotes = useMemo(() => {
    if (!record) return '';
    return record.customNotes !== undefined && record.customNotes !== null
      ? record.customNotes.trim()
      : record.intake.generalNotes.trim();
  }, [record]);

  const residentialAddr = useMemo(() => {
    if (!record) return '';
    return record.intake.sameAddressAsCollection ||
      !record.intake.residentialAddress.trim()
      ? formatAddressLine(record.intake.collection)
      : record.intake.residentialAddress.trim();
  }, [record]);

  const handleDownloadPdf = async () => {
    if (!record) return;
    setDownloadingPdf(true);
    try {
      await generateTnkContractPdf(record.intake, {
        contractNumber: record.contractNumber,
        totalValue: record.totalValue,
        signature: record.evidence ?? null,
        customClauses: record.customClauses ?? null,
        customNotes: record.customNotes ?? null,
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record || record.status === 'assinado') return;
    setFormError('');

    const inputDigits = cpfInput.replace(/\D/g, '');
    if (inputDigits.length !== 11) {
      setFormError('Digite os 11 números do seu CPF para confirmar sua identidade.');
      return;
    }

    if (!signaturePadRef.current || signaturePadRef.current.isEmpty()) {
      setFormError('Desenhe sua assinatura no quadro branco antes de confirmar.');
      return;
    }

    if (!acceptedTerms) {
      setFormError(
        'Marque a caixa confirmando que leu e concorda com todas as cláusulas.'
      );
      return;
    }

    const signatureDataUrl = signaturePadRef.current.toDataUrl();
    if (!signatureDataUrl) {
      setFormError('Não foi possível capturar o traço da assinatura. Tente assinar novamente.');
      return;
    }

    if (isDemo) {
      const expectedDigits = record.intake.clientCpf.replace(/\D/g, '');
      if (inputDigits !== expectedDigits) {
        setFormError(
          `No modo demonstração, digite o CPF fictício do exemplo: ${record.intake.clientCpf}`
        );
        return;
      }
      setSubmitting(true);
      const signedAt = new Date().toISOString();
      const docHash = await computeDemoContractHash(
        JSON.stringify({
          contractNumber: record.contractNumber,
          protocol: record.protocol,
          totalValue: record.totalValue,
          intake: record.intake,
          customClauses: record.customClauses ?? null,
          customNotes: record.customNotes ?? null,
        })
      );
      const code = formatVerificationCodeFromHash(docHash + signedAt);
      const signedRecord: SignableContractRecord = {
        ...record,
        status: 'assinado',
        evidence: {
          signedAt,
          signerName: record.intake.clientName,
          signerCpf: record.intake.clientCpf,
          ip: 'Demonstração local',
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Demo',
          documentHash: docHash,
          verificationCode: code,
          signatureDataUrl,
        },
        updatedAt: signedAt,
      };
      setRecord(signedRecord);
      setSubmitting(false);
      window.setTimeout(() => {
        confirmationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
      return;
    }

    setSubmitting(true);
    const res = await submitContractSignature({
      token: publicToken,
      cpfConfirmation: cpfInput,
      acceptedTerms: true,
      signatureDataUrl,
    });
    setSubmitting(false);

    if (!res.ok || !res.record) {
      if (res.conflict && res.record) {
        setRecord(res.record);
      }
      setFormError(res.error || 'Não foi possível concluir a assinatura.');
      return;
    }

    setRecord(res.record);
    window.setTimeout(() => {
      confirmationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0c10] text-gray-200 flex flex-col items-center justify-center p-6 gap-3">
        <Loader2 className="w-8 h-8 text-[#ff6a00] animate-spin" />
        <p className="text-sm font-medium">Carregando contrato para assinatura...</p>
      </div>
    );
  }

  if (loadError || !record) {
    return (
      <div className="min-h-screen bg-[#0b0c10] text-gray-200 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-[#14161f] border border-[#262a3a] p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-white">Link não disponível</h1>
          <p className="text-xs text-gray-400 leading-relaxed">
            {loadError || 'Este link de assinatura não foi encontrado ou já expirou.'}
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[44px] px-5 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Ir para o site da TNK</span>
          </button>
        </div>
      </div>
    );
  }

  const isSigned = record.status === 'assinado' && Boolean(record.evidence);

  return (
    <div className="min-h-screen bg-[#0e1017] text-gray-100 pb-16">
      {/* Slim Demo Notice */}
      {isDemo && (
        <div className="bg-[#ff6a00] text-black text-xs font-bold text-center px-4 py-2">
          Modelo de demonstração com dados fictícios · Nada é gravado no servidor. CPF do exemplo:{' '}
          <span className="font-mono underline">{record.intake.clientCpf}</span>
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-[#0b0c10]/95 backdrop-blur border-b border-[#202433]">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo-tnk.png"
              alt="TNK Mudanças"
              className="w-9 h-9 rounded-full border border-[#ff6a00] object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-black text-white truncate">
                Assinatura de Contrato
              </p>
              <p className="text-[11px] text-gray-400 truncate">
                Contrato Nº <span className="font-mono text-[#ff6a00]">{record.contractNumber}</span>
              </p>
            </div>
          </div>

          <span
            className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
              isSigned
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
            }`}
          >
            {isSigned ? 'Assinado' : 'Aguardando'}
          </span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-4 pt-5 space-y-5">
        {/* Intro Strip */}
        <section className="rounded-2xl bg-[#14161f] border border-[#262a3a] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#ff6a00]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Sem certificado digital · Rápido pelo celular</span>
            </div>
            <h1 className="text-base sm:text-lg font-extrabold text-white">
              {record.intake.clientName}
            </h1>
            <p className="text-xs text-gray-400">
              {record.intake.collection.cityState} → {record.intake.delivery.cityState}
              {typeof record.totalValue === 'number' && record.totalValue > 0
                ? ` · ${formatCurrencyBrl(record.totalValue)}`
                : ''}
            </p>
          </div>

          {!isSigned && (
            <div className="flex flex-wrap gap-2 shrink-0">
              {isDemo && (
                <button
                  type="button"
                  onClick={() => setIsDemoEditorOpen(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#1c202c] hover:bg-[#262c3d] border border-[#343a50] text-gray-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileEdit className="w-4 h-4 text-[#ff6a00]" />
                  <span>Testar ajuste de cláusulas</span>
                </button>
              )}
              <a
                href="#assinatura-form"
                className="min-h-[40px] px-4 rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <PenLine className="w-4 h-4" />
                <span>Ir para assinar</span>
              </a>
            </div>
          )}
        </section>

        {isDemo && demoFeedback && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs font-semibold">
            {demoFeedback}
          </div>
        )}

        {/* Signed Confirmation Banner */}
        {isSigned && record.evidence && (
          <section
            ref={confirmationRef}
            className="scroll-mt-20 rounded-2xl bg-[#0d1f17] border border-emerald-500/40 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-black text-white">
                  Contrato assinado com sucesso!
                </h2>
                <p className="text-xs text-emerald-100/80 leading-relaxed">
                  Sua assinatura eletrônica foi registrada com data, hora, CPF confirmado e código verificador da íntegra do documento.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-black/25 rounded-xl p-3.5 border border-emerald-500/20">
              <div>
                <span className="text-emerald-200/70 block text-[10px] uppercase font-bold">
                  Código verificador
                </span>
                <span className="font-mono font-bold text-white">
                  {record.evidence.verificationCode}
                </span>
              </div>
              <div>
                <span className="text-emerald-200/70 block text-[10px] uppercase font-bold">
                  Data e hora
                </span>
                <span className="text-white font-medium">
                  {formatDateTimeBrasilia(record.evidence.signedAt)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={downloadingPdf}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-white hover:bg-gray-100 text-gray-900 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-4 h-4 text-[#ff6a00]" />
                <span>
                  {downloadingPdf
                    ? 'Gerando PDF...'
                    : 'Baixar Contrato Assinado (PDF)'}
                </span>
              </button>
              <a
                href={buildContractSignedWhatsAppUrl(record, record.evidence)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#25d366] hover:bg-[#1fb858] text-black text-xs font-extrabold flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Confirmar no WhatsApp da TNK</span>
              </a>
            </div>
          </section>
        )}

        {/* White Formal Contract Sheet */}
        <article className="bg-white text-gray-900 rounded-2xl shadow-2xl border border-gray-200 p-5 sm:p-10 space-y-5 leading-relaxed">
          <div className="flex items-start justify-between gap-4 border-b border-gray-200 pb-4">
            <img
              src="/logo-tnk.png"
              alt="Logo TNK Mudanças"
              className="w-14 h-14 sm:w-16 sm:h-16 object-contain"
            />
            <div className="text-right">
              <p className="font-serif font-bold text-xs sm:text-sm text-gray-900">
                CONTRATO Nº {record.contractNumber}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Protocolo: {record.protocol}
              </p>
            </div>
          </div>

          <h2 className="font-serif font-bold text-base sm:text-lg text-gray-950 tracking-tight">
            PRESTAÇÃO DE SERVIÇOS DE TRANSPORTE DE MUDANÇA
          </h2>

          <div className="space-y-3 text-[13px] sm:text-sm font-serif text-gray-800">
            <p>
              <strong>CONTRATANTE:</strong> {record.intake.clientName}, CPF nº{' '}
              <span className="font-mono">{record.intake.clientCpf}</span>, residente e domiciliado(a) na{' '}
              {residentialAddr}, doravante denominado(a) CONTRATANTE.
            </p>
            <p>
              <strong>CONTRATADA:</strong> {TNK_COMPANY_INFO.legalName}, inscrita no CNPJ nº{' '}
              {TNK_COMPANY_INFO.cnpj}, localizada na {TNK_COMPANY_INFO.address}, doravante denominada CONTRATADA.
            </p>
            <p>
              As partes acima identificadas firmam o presente Contrato de Prestação de Serviços de Transporte de Mudança, mediante as cláusulas e condições seguintes:
            </p>
          </div>

          <div className="space-y-5 pt-2">
            {clauses.map((clause) => (
              <section key={clause.heading} className="space-y-2">
                <h3 className="font-serif font-bold text-[13px] sm:text-sm text-gray-950">
                  {clause.heading}
                </h3>
                {clause.paragraphs.map((paragraph, pIdx) => (
                  <p
                    key={pIdx}
                    className="font-serif text-[13px] sm:text-sm text-gray-800 whitespace-pre-line"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}

            {effectiveNotes && (
              <section className="space-y-1 pt-2 border-t border-gray-200">
                <h3 className="font-serif font-bold text-[13px] text-gray-950">
                  OBSERVAÇÕES ADICIONAIS
                </h3>
                <p className="font-serif text-[13px] text-gray-800 whitespace-pre-line">
                  {effectiveNotes}
                </p>
              </section>
            )}
          </div>

          {/* Signature Block Inside Document */}
          <div className="pt-6 border-t border-gray-200 text-center font-serif space-y-6">
            <p className="text-[13px] text-gray-700">
              E, por estarem justas e contratadas, as partes assinam o presente instrumento em duas vias de igual teor.
            </p>

            <div className="max-w-xs mx-auto pt-4 border-t border-gray-700">
              <p className="text-xs font-bold uppercase text-gray-900">
                {TNK_COMPANY_INFO.legalName}
              </p>
              <p className="text-[11px] text-gray-600">CNPJ: {TNK_COMPANY_INFO.cnpj}</p>
            </div>

            <div className="max-w-xs mx-auto space-y-1">
              {isSigned && record.evidence?.signatureDataUrl ? (
                <div className="flex flex-col items-center">
                  <img
                    src={record.evidence.signatureDataUrl}
                    alt={`Assinatura de ${record.evidence.signerName}`}
                    className="max-h-20 w-auto object-contain -mb-1"
                  />
                </div>
              ) : (
                <div className="h-12 flex items-end justify-center text-[11px] italic text-gray-400 pb-1">
                  (Aguardando assinatura abaixo)
                </div>
              )}
              <div className="border-t border-gray-700 pt-1.5">
                <p className="text-xs font-bold text-gray-900">{record.intake.clientName}</p>
                <p className="text-[11px] text-gray-600">CPF: {record.intake.clientCpf}</p>
              </div>
              {isSigned && record.evidence && (
                <p className="text-[10px] italic text-emerald-700 pt-1">
                  Assinado eletronicamente em {formatDateTimeBrasilia(record.evidence.signedAt)}
                </p>
              )}
            </div>

            {isSigned && record.evidence && (
              <div className="text-left rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-[11px] font-sans text-gray-700 space-y-1">
                <p className="font-bold text-emerald-800 uppercase tracking-wide text-[10px]">
                  Registro de Assinatura Eletrônica
                </p>
                <p>
                  <strong>Código verificador:</strong>{' '}
                  <span className="font-mono">{record.evidence.verificationCode}</span>
                </p>
                <p>
                  <strong>Hash SHA-256:</strong>{' '}
                  <span className="font-mono break-all">
                    {record.evidence.documentHash.slice(0, 32)}…
                  </span>
                </p>
                <p>
                  <strong>IP:</strong> <span className="font-mono">{record.evidence.ip}</span>
                </p>
              </div>
            )}
          </div>
        </article>

        {/* Electronic Signature Form (Only when unsigned) */}
        {!isSigned && (
          <form
            id="assinatura-form"
            onSubmit={(e) => void handleSignSubmit(e)}
            className="scroll-mt-20 rounded-2xl bg-white text-gray-900 shadow-2xl border border-gray-200 p-5 sm:p-7 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-black text-gray-950 flex items-center gap-2">
                <PenLine className="w-5 h-5 text-[#ff6a00] shrink-0" />
                <span>Assinar contrato eletronicamente</span>
              </h2>
              <p className="text-xs text-gray-600 leading-relaxed">
                Confirme seu CPF, desenhe sua assinatura no quadro abaixo e aceite os termos. Registramos data, hora, IP e um código verificador único no PDF final.
              </p>
            </div>

            <div>
              <label
                htmlFor="signer-cpf"
                className="block text-xs font-bold text-gray-800 mb-1.5"
              >
                Confirme seu CPF (mesmo do contrato)
              </label>
              <input
                id="signer-cpf"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={cpfInput}
                onChange={(e) => setCpfInput(formatCpf(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full min-h-[46px] rounded-xl border border-gray-300 bg-gray-50 px-3.5 text-sm font-mono text-gray-900 focus:outline-none focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/20"
              />
            </div>

            <div>
              <span className="block text-xs font-bold text-gray-800 mb-1.5">
                Sua assinatura
              </span>
              <SignaturePad
                ref={signaturePadRef}
                disabled={submitting}
                onChange={setHasStroke}
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer p-3 rounded-xl bg-gray-50 border border-gray-200">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#ff6a00] shrink-0"
              />
              <span className="text-xs text-gray-700 leading-relaxed">
                Declaro que li e concordo integralmente com todas as cláusulas deste contrato de transporte de mudança Nº{' '}
                <strong className="font-mono">{record.contractNumber}</strong> e reconheço esta assinatura eletrônica como manifestação da minha vontade.
              </span>
            </label>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-xl bg-[#ff6a00] hover:bg-[#e55f00] text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-[#ff6a00]/25 transition cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Registrando assinatura...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Assinar Contrato Agora</span>
                </>
              )}
            </button>

            <p className="text-[11px] text-gray-500 text-center">
              {hasStroke && acceptedTerms
                ? 'Tudo pronto! Toque em "Assinar Contrato Agora" para finalizar.'
                : 'Não é necessário certificado digital gov.br.'}
            </p>
          </form>
        )}

        {/* Download Unsigned Copy Option */}
        {!isSigned && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={downloadingPdf}
              className="min-h-[40px] px-4 rounded-xl bg-[#181b26] hover:bg-[#222636] border border-[#2c3144] text-gray-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-[#ff6a00]" />
              <span>Baixar via em PDF para leitura offline</span>
            </button>
          </div>
        )}
      </main>

      {/* Demo-only Clause Editor Preview (never shown on real client links) */}
      {isDemo && isDemoEditorOpen && (
        <ContractClausesEditorModal
          intake={record.intake}
          contractNumber={record.contractNumber}
          totalValue={record.totalValue}
          initialCustomClauses={record.customClauses ?? null}
          initialCustomNotes={record.customNotes ?? null}
          isSigned={isSigned}
          onClose={() => setIsDemoEditorOpen(false)}
          onSave={async (payload: {
            customClauses: ContractClauseSection[] | null;
            customNotes: string | null;
          }) => {
            setRecord((prev) =>
              prev
                ? {
                    ...prev,
                    customClauses: payload.customClauses,
                    customNotes: payload.customNotes,
                  }
                : prev
            );
            setIsDemoEditorOpen(false);
            setDemoFeedback(
              payload.customClauses || payload.customNotes !== null
                ? 'Ajustes aplicados neste contrato de exemplo! Role abaixo para conferir, assinar e baixar o PDF atualizado.'
                : 'Contrato de exemplo restaurado para o texto padrão TNK.'
            );
            window.setTimeout(() => setDemoFeedback(''), 5000);
          }}
          onDownloadPdf={async (payload) => {
            await generateTnkContractPdf(record.intake, {
              contractNumber: record.contractNumber,
              totalValue: record.totalValue,
              signature: record.evidence ?? null,
              customClauses: payload.customClauses,
              customNotes: payload.customNotes,
            });
          }}
        />
      )}
    </div>
  );
};
