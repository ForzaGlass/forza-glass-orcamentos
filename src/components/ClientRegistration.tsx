import React, { useState } from 'react';
import {
  MapPin,
  Phone,
  User,
  Building2,
  Home,
  CheckCircle2,
  Loader2,
  Camera,
  Trash2,
  MessageSquare,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Search,
  Ruler,
  Wrench,
  Pencil,
  Check,
} from 'lucide-react';
import type { ForzaSettings, Quote } from '../types/forza';
import {
  formatCep,
  formatCpfCnpj,
  formatFloorLevelLabel,
  normalizeCepDigits,
  validateCpfOrCnpj,
} from '../utils/calculations';
import { lookupAddressByCep } from '../utils/viacep';
import {
  COMPANY_WHATSAPP_FALLBACK,
  buildClientRegistrationTeamNotifyUrl,
  formatWhatsAppDisplayBR,
} from '../utils/whatsapp';
import { uploadImageAsset } from '../services/supabaseClient';
import { triggerHapticFeedback } from '../utils/haptics';
import { ForzaLogo } from './BrandVisuals';

interface ClientRegistrationProps {
  settings: ForzaSettings;
  onSubmitRegistration: (quote: Quote) => Promise<void>;
}

interface ServiceOption {
  label: string;
  hint: string;
}

const SERVICE_OPTIONS: ServiceOption[] = [
  { label: 'Box para Banheiro', hint: 'Roldana aparente, frontal ou canto' },
  { label: 'Cortina de Vidro', hint: 'Envidraçamento retrátil de varanda' },
  { label: 'Porta de Vidro / Alumínio', hint: 'Pivotante, correr ou dobradiças' },
  { label: 'Janela / Esquadria', hint: 'Correr, basculante ou maxim-ar' },
  { label: 'Espelho Sob Medida', hint: 'Lapidado, bisotê ou com LED' },
  { label: 'Guarda-Corpo', hint: 'Sacada, escada ou mezanino' },
  { label: 'Fechamento de Área', hint: 'Área gourmet, lavanderia ou divisória' },
  { label: 'Outro Projeto', hint: 'Descreva na próxima etapa' },
];

type RegistrationStep = 1 | 2 | 3;

const STEP_LABELS: { step: RegistrationStep; shortTitle: string; title: string }[] = [
  { step: 1, shortTitle: 'Serviço', title: 'Serviço desejado' },
  { step: 2, shortTitle: 'Obra', title: 'Detalhes da obra' },
  { step: 3, shortTitle: 'Contato & Revisão', title: 'Contato e revisão' },
];

function formatPhoneInputBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export const ClientRegistration: React.FC<ClientRegistrationProps> = ({
  settings,
  onSubmitRegistration,
}) => {
  const [step, setStep] = useState<RegistrationStep>(1);

  // Etapa 1 — Serviço desejado
  const [interestedItems, setInterestedItems] = useState<string[]>([]);

  // Etapa 2 — Detalhes da obra
  const [hasApproximateMeasures, setHasApproximateMeasures] = useState(false);
  const [approximateMeasuresText, setApproximateMeasuresText] = useState('');
  const [needsTechnicalVisit, setNeedsTechnicalVisit] = useState(false);
  const [neighborhoodOrCity, setNeighborhoodOrCity] = useState('');
  const [cep, setCep] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [streetNumber, setStreetNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [propertyType, setPropertyType] = useState<'casa' | 'predio'>('casa');
  const [floorInput, setFloorInput] = useState('');
  const [notes, setNotes] = useState('');
  const [leadPhotos, setLeadPhotos] = useState<string[]>([]);

  // Etapa 3 — Contato do cliente + Revisão
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [document, setDocument] = useState('');

  const [cepLoading, setCepLoading] = useState(false);
  const [cepFeedback, setCepFeedback] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedQuote, setSubmittedQuote] = useState<Quote | null>(null);

  const companyPhoneDisplay = formatWhatsAppDisplayBR(
    settings.whatsappTeam || COMPANY_WHATSAPP_FALLBACK
  );

  const runCepLookup = async (rawCep: string) => {
    const digits = normalizeCepDigits(rawCep);
    if (digits.length !== 8) {
      setCepFeedback('Informe um CEP válido com 8 dígitos.');
      return;
    }
    setCepLoading(true);
    setCepFeedback('Buscando endereço pelo CEP...');
    try {
      const result = await lookupAddressByCep(digits);
      if (!result) {
        setCepFeedback('CEP não localizado. Digite seu endereço abaixo.');
        return;
      }
      setStreetAddress(result.formattedAddress);
      setCepFeedback('Endereço preenchido automaticamente!');
      triggerHapticFeedback('light');
    } catch {
      setCepFeedback('Não foi possível consultar o CEP agora. Preencha abaixo.');
    } finally {
      setCepLoading(false);
    }
  };

  const handleCepChange = (raw: string) => {
    const formatted = formatCep(raw);
    setCep(formatted);
    setCepFeedback('');
    if (normalizeCepDigits(formatted).length === 8) {
      void runCepLookup(formatted);
    }
  };

  const toggleInterest = (label: string) => {
    triggerHapticFeedback('light');
    setFormError('');
    setInterestedItems((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 3 - leadPhotos.length);
    if (remainingSlots === 0) {
      setFormError('Você já anexou o limite de 3 fotos do local.');
      return;
    }

    setUploadingPhoto(true);
    setFormError('');
    try {
      const nextUrls: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        if (!file.type.startsWith('image/')) continue;
        const uploadedUrl = await uploadImageAsset(file, 'products');
        if (uploadedUrl) nextUrls.push(uploadedUrl);
      }
      if (nextUrls.length > 0) {
        triggerHapticFeedback('confirm');
        setLeadPhotos((prev) => [...prev, ...nextUrls].slice(0, 3));
      }
    } catch {
      setFormError('Não foi possível anexar a foto. Tente outra imagem.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const validateStep1 = (): boolean => {
    if (interestedItems.length === 0) {
      triggerHapticFeedback('danger');
      setFormError('Escolha pelo menos 1 serviço para continuar.');
      return false;
    }
    setFormError('');
    return true;
  };

  const validateStep2 = (): boolean => {
    if (needsTechnicalVisit) {
      const cepDigits = normalizeCepDigits(cep);
      if (cepDigits.length !== 8 && !streetAddress.trim()) {
        triggerHapticFeedback('danger');
        setFormError(
          'Para solicitar visita técnica, informe o CEP ou a rua/bairro do local.'
        );
        return false;
      }
      if (!streetNumber.trim()) {
        triggerHapticFeedback('danger');
        setFormError('Informe o número do imóvel para a visita técnica.');
        return false;
      }
    }
    setFormError('');
    return true;
  };

  const goToStep = (target: RegistrationStep) => {
    setFormError('');
    if (target === 2 && step === 1 && !validateStep1()) return;
    if (target === 3) {
      if (step === 1 && !validateStep1()) return;
      if (!validateStep2()) return;
    }
    triggerHapticFeedback('light');
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const parsedFloor: number | null =
    propertyType === 'casa'
      ? 0
      : floorInput.trim()
      ? Number.isFinite(Number(floorInput.replace(/\D/g, '')))
        ? Number(floorInput.replace(/\D/g, ''))
        : null
      : null;

  const builtAddressSummary = needsTechnicalVisit
    ? [
        streetAddress.trim() || (cep.trim() ? `CEP ${formatCep(cep)}` : ''),
        streetNumber.trim() ? `nº ${streetNumber.trim()}` : '',
        complement.trim(),
        propertyType === 'predio'
          ? `Prédio / Apto${
              parsedFloor !== null ? ` (${formatFloorLevelLabel(parsedFloor)})` : ''
            }`
          : 'Casa / Térreo',
      ]
        .filter(Boolean)
        .join(' · ')
    : [
        neighborhoodOrCity.trim(),
        propertyType === 'predio'
          ? `Prédio / Apto${
              parsedFloor !== null ? ` (${formatFloorLevelLabel(parsedFloor)})` : ''
            }`
          : 'Casa / Térreo',
      ]
        .filter(Boolean)
        .join(' · ');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }

    const cleanName = name.trim();
    const phoneDigits = phone.replace(/\D/g, '');
    const docDigits = document.replace(/\D/g, '');

    if (!cleanName) {
      triggerHapticFeedback('danger');
      setFormError('Informe seu nome completo.');
      return;
    }
    if (phoneDigits.length < 10) {
      triggerHapticFeedback('danger');
      setFormError('Informe seu WhatsApp com DDD (ex.: 21 99999-9999).');
      return;
    }
    if (docDigits.length > 0 && !validateCpfOrCnpj(document)) {
      triggerHapticFeedback('danger');
      setFormError(
        'O CPF/CNPJ informado parece inválido. Confira os dígitos ou deixe em branco.'
      );
      return;
    }

    const now = new Date();
    const validUntilDate = new Date(
      now.getTime() + (settings.defaultValidityDays || 10) * 86400000
    );
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const quoteNumber = `CAD-${now.getFullYear()}-${randomSuffix}`;
    const publicToken = `cad-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const structuredNotes = [
      'Solicitação enviada pelo cliente.',
      interestedItems.length > 0
        ? `Serviço: ${interestedItems.join(', ')}.`
        : '',
      hasApproximateMeasures
        ? `Medidas aproximadas: ${approximateMeasuresText.trim() || 'A confirmar'}.`
        : 'Solicitando orçamento sem medidas.',
      needsTechnicalVisit
        ? 'Visita técnica solicitada pelo cliente.'
        : 'Orçamento inicial sem visita técnica no momento.',
      notes.trim() ? `Obs. cliente: ${notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const newLeadQuote: Quote = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      publicToken,
      quoteNumber,
      status: 'Visita Agendada',
      clientName: cleanName,
      clientPhone: phone.trim(),
      clientZipCode: needsTechnicalVisit ? formatCep(cep) : '',
      clientAddress: builtAddressSummary,
      clientDocument: docDigits ? formatCpfCnpj(document) : '',
      visitDatetime: '',
      executionDeadline: '15 dias úteis',
      validityDays: settings.defaultValidityDays || 10,
      validUntil: validUntilDate.toISOString(),
      notes: structuredNotes,
      items: [],
      internalCosts: {
        glassTotalCost: 0,
        kitTotalCost: 0,
        totalBilledAreaM2: 0,
        itemsLaborCost: 0,
        itemsOutsourcedLaborCost: 0,
        generalLaborCost: 0,
        ownLaborTotalCost: 0,
        laborInstallationCost: 0,
        materialsCost: 0,
        insumosPercent: settings.insumosPercent || 5,
        insumosCost: 0,
        fuelCost: 0,
        helperDailyCount: 0,
        helperDailyRate: settings.helperDailyRate || 180,
        helperTotalCost: 0,
        includeArt: false,
        artCost: 0,
        outsourcedPaintingCost: 0,
        totalInternalCost: 0,
        profitMode: 'percent',
        profitMarginPercent: 30,
        profitFixedValue: 0,
      },
      pricing: {
        cashPricePix: 0,
        netProfitAtCashPrice: 0,
        debitPrice: 0,
        installments: [],
      },
      stockCommitted: false,
      approvedAt: null,
      showItemPricesToClient: false,
      groupIdenticalProductsInProposal: true,
      source: 'client_self_registration',
      propertyType,
      floorLevel: parsedFloor,
      interestedItems,
      needsTechnicalVisit,
      hasApproximateMeasures,
      approximateMeasuresText: hasApproximateMeasures
        ? approximateMeasuresText.trim()
        : '',
      nextActionLabel: needsTechnicalVisit
        ? 'Agendar visita'
        : 'Preparar e enviar orçamento',
      leadPhotos,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    setSubmitting(true);
    try {
      await onSubmitRegistration(newLeadQuote);
      triggerHapticFeedback('confirm');
      setSubmittedQuote(newLeadQuote);
    } catch {
      triggerHapticFeedback('danger');
      setFormError('Falha ao salvar sua solicitação. Tente novamente em instantes.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedQuote) {
    const teamNotifyHref = buildClientRegistrationTeamNotifyUrl(
      submittedQuote,
      settings
    );
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 py-6 px-4">
        <div className="max-w-xl mx-auto space-y-5">
          <div className="bg-[#111827] text-white rounded-2xl p-5 flex items-center justify-between gap-4">
            <ForzaLogo
              logoUrl={settings.logoUrl}
              companyName={settings.companyName}
              slogan={settings.slogan}
              variant="dark"
              size="md"
            />
            <span className="font-mono text-xs text-[#00A8E8] font-bold tabular-nums">
              {submittedQuote.quoteNumber}
            </span>
          </div>

          <section
            data-registration-success="true"
            className="bg-white border border-emerald-200 rounded-2xl p-5 sm:p-8 space-y-5 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                  Solicitação enviada com sucesso!
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Obrigado, <strong>{submittedQuote.clientName}</strong>. Nossa equipe já recebeu seu pedido e entrará em contato pelo WhatsApp.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
              {submittedQuote.interestedItems &&
                submittedQuote.interestedItems.length > 0 && (
                  <div>
                    <strong className="text-slate-900">Serviço desejado:</strong>{' '}
                    {submittedQuote.interestedItems.join(', ')}
                  </div>
                )}
              <div>
                <strong className="text-slate-900">Medidas:</strong>{' '}
                {submittedQuote.hasApproximateMeasures
                  ? submittedQuote.approximateMeasuresText ||
                    'Informadas nas observações'
                  : 'Ainda sem medidas (orçamento inicial)'}
              </div>
              <div>
                <strong className="text-slate-900">Visita técnica:</strong>{' '}
                {submittedQuote.needsTechnicalVisit
                  ? 'Solicitada (endereço informado)'
                  : 'Não solicitada no momento'}
              </div>
              {submittedQuote.clientAddress && (
                <div>
                  <strong className="text-slate-900">Local:</strong>{' '}
                  {submittedQuote.clientZipCode
                    ? `CEP ${submittedQuote.clientZipCode} · `
                    : ''}
                  {submittedQuote.clientAddress}
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-1">
              <a
                href={teamNotifyHref}
                target="_blank"
                rel="noopener noreferrer"
                data-reg-whatsapp-notify="true"
                onClick={() => triggerHapticFeedback('confirm')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[50px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors text-center"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>
                  Enviar resumo no WhatsApp ({companyPhoneDisplay})
                </span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </a>
              <p className="text-[11px] text-slate-500 text-center">
                Toque acima para agilizar seu atendimento diretamente com a {settings.companyName}.
              </p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const docDigits = document.replace(/\D/g, '');
  const hasDocWarning =
    (docDigits.length === 11 || docDigits.length === 14) &&
    !validateCpfOrCnpj(document);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-10">
      {/* Dark Brand Header */}
      <header className="bg-[#111827] text-white border-b border-slate-800">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-4">
          <ForzaLogo
            logoUrl={settings.logoUrl}
            companyName={settings.companyName}
            slogan={settings.slogan}
            variant="dark"
            size="lg"
          />
          <div>
            <div className="text-[11px] font-mono text-[#00A8E8] uppercase tracking-wider font-semibold tabular-nums">
              Orçamento Rápido · Etapa {step} de 3
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight mt-1">
              {step === 1
                ? 'O que você precisa para o seu espaço?'
                : step === 2
                ? 'Conte um pouco sobre a obra'
                : 'Seus contatos e revisão final'}
            </h1>
          </div>

          {/* 3-Step Mobile-Friendly Progress Bar */}
          <nav
            aria-label="Etapas da solicitação de orçamento"
            className="grid grid-cols-3 gap-2 pt-1"
          >
            {STEP_LABELS.map((item) => {
              const isCurrent = step === item.step;
              const isDone = step > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  data-reg-step-indicator={item.step}
                  onClick={() => {
                    if (item.step < step) goToStep(item.step);
                  }}
                  disabled={item.step > step}
                  className={`text-left px-2.5 py-2.5 min-h-[44px] rounded-xl border transition-colors ${
                    isCurrent
                      ? 'bg-[#00A8E8] border-[#00A8E8] text-white cursor-default'
                      : isDone
                      ? 'bg-slate-800 border-emerald-500/60 text-emerald-300 hover:bg-slate-700 cursor-pointer'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-mono font-bold tabular-nums">
                    <span>0{item.step}</span>
                    {isDone && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-xs font-semibold truncate mt-0.5">
                    {item.shortTitle}
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7">
        <form
          onSubmit={handleSubmit}
          data-client-registration-form="true"
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-7 space-y-6 shadow-xs"
        >
          {formError && (
            <div
              role="alert"
              data-reg-error="true"
              className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
            >
              {formError}
            </div>
          )}

          {/* ETAPA 1 — SERVIÇO DESEJADO */}
          {step === 1 && (
            <section data-reg-step-panel="1" className="space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#00A8E8] shrink-0" />
                  <span>1. Serviço Desejado</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Toque em um ou mais serviços que você gostaria de orçar. Não precisa de medidas agora.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SERVICE_OPTIONS.map((option) => {
                  const selected = interestedItems.includes(option.label);
                  return (
                    <button
                      key={option.label}
                      type="button"
                      data-reg-interest={option.label}
                      aria-pressed={selected}
                      onClick={() => toggleInterest(option.label)}
                      className={`p-3.5 min-h-[58px] rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'border-[#00A8E8] bg-cyan-50/80 ring-2 ring-[#00A8E8]/25 text-slate-900'
                          : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold leading-snug">
                          {option.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {option.hint}
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#00A8E8] border-[#00A8E8] text-white'
                            : 'bg-slate-50 border-slate-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  data-reg-next-step="2"
                  onClick={() => goToStep(2)}
                  className="w-full py-3.5 px-6 min-h-[50px] rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] active:scale-[0.99] text-white text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Continuar para Detalhes da Obra</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}

          {/* ETAPA 2 — DETALHES DA OBRA */}
          {step === 2 && (
            <section data-reg-step-panel="2" className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Ruler className="w-5 h-5 text-[#00A8E8] shrink-0" />
                  <span>2. Detalhes da Obra</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Você pode pedir seu orçamento mesmo sem saber as medidas exatas.
                </p>
              </div>

              {/* Medidas: Com ou Sem medidas */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Você já tem as medidas?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-reg-measures-mode="without"
                    aria-pressed={!hasApproximateMeasures}
                    onClick={() => {
                      triggerHapticFeedback('light');
                      setHasApproximateMeasures(false);
                    }}
                    className={`p-3.5 min-h-[54px] rounded-xl border text-left transition-all cursor-pointer ${
                      !hasApproximateMeasures
                        ? 'border-[#00A8E8] bg-cyan-50/75 ring-2 ring-[#00A8E8]/25 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      Ainda não tenho medidas
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Quero solicitar orçamento mesmo sem medidas
                    </div>
                  </button>

                  <button
                    type="button"
                    data-reg-measures-mode="with"
                    aria-pressed={hasApproximateMeasures}
                    onClick={() => {
                      triggerHapticFeedback('light');
                      setHasApproximateMeasures(true);
                    }}
                    className={`p-3.5 min-h-[54px] rounded-xl border text-left transition-all cursor-pointer ${
                      hasApproximateMeasures
                        ? 'border-[#00A8E8] bg-cyan-50/75 ring-2 ring-[#00A8E8]/25 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      Já tenho medidas aproximadas
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Informar largura, altura ou quantidade
                    </div>
                  </button>
                </div>

                {hasApproximateMeasures && (
                  <div className="pt-1">
                    <label
                      htmlFor="reg-approx-measures"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Informe as medidas aproximadas (opcional)
                    </label>
                    <textarea
                      id="reg-approx-measures"
                      rows={2}
                      value={approximateMeasuresText}
                      onChange={(e) => setApproximateMeasuresText(e.target.value)}
                      placeholder="Ex: Box 1,50m de largura · Varanda em L com 3,80m + 1,40m"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                  </div>
                )}
              </div>

              {/* Visita Técnica: Sim vs Não */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-[#00A8E8]" />
                  <span>Há necessidade de visita técnica para medição?</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-reg-visit-choice="no"
                    aria-pressed={!needsTechnicalVisit}
                    onClick={() => {
                      triggerHapticFeedback('light');
                      setFormError('');
                      setNeedsTechnicalVisit(false);
                    }}
                    className={`p-3.5 min-h-[54px] rounded-xl border text-left transition-all cursor-pointer ${
                      !needsTechnicalVisit
                        ? 'border-[#00A8E8] bg-cyan-50/75 ring-2 ring-[#00A8E8]/25 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      Não precisa agora
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Receber atendimento inicial sem preencher endereço completo
                    </div>
                  </button>

                  <button
                    type="button"
                    data-reg-visit-choice="yes"
                    aria-pressed={needsTechnicalVisit}
                    onClick={() => {
                      triggerHapticFeedback('light');
                      setFormError('');
                      setNeedsTechnicalVisit(true);
                    }}
                    className={`p-3.5 min-h-[54px] rounded-xl border text-left transition-all cursor-pointer ${
                      needsTechnicalVisit
                        ? 'border-[#00A8E8] bg-cyan-50/75 ring-2 ring-[#00A8E8]/25 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">
                      Sim, preciso de visita técnica
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Informar endereço completo para avaliação no local
                    </div>
                  </button>
                </div>
              </div>

              {/* Endereço Condicional */}
              {needsTechnicalVisit ? (
                <div
                  data-reg-full-address-section="true"
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <MapPin className="w-4 h-4 text-[#00A8E8]" />
                    <span>Endereço Completo para Visita Técnica</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label
                        htmlFor="reg-cep"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        CEP *
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="reg-cep"
                          type="text"
                          inputMode="numeric"
                          value={cep}
                          onChange={(e) => handleCepChange(e.target.value)}
                          placeholder="22790-000"
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                        />
                        <button
                          type="button"
                          onClick={() => runCepLookup(cep)}
                          disabled={cepLoading}
                          aria-label="Buscar endereço pelo CEP"
                          className="px-3 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:border-[#00A8E8] text-xs font-semibold text-slate-700 cursor-pointer shrink-0 inline-flex items-center gap-1"
                        >
                          {cepLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin text-[#00A8E8]" />
                          ) : (
                            <Search className="w-4 h-4 text-[#00A8E8]" />
                          )}
                          <span>Buscar</span>
                        </button>
                      </div>
                      {cepFeedback && (
                        <p className="text-[11px] text-[#0077A8] mt-1">{cepFeedback}</p>
                      )}
                    </div>

                    <div className="sm:col-span-7">
                      <label
                        htmlFor="reg-street"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Rua / Bairro / Cidade *
                      </label>
                      <input
                        id="reg-street"
                        type="text"
                        value={streetAddress}
                        onChange={(e) => setStreetAddress(e.target.value)}
                        placeholder="Preenchido pelo CEP ou digite aqui"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label
                        htmlFor="reg-number"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Número *
                      </label>
                      <input
                        id="reg-number"
                        type="text"
                        value={streetNumber}
                        onChange={(e) => setStreetNumber(e.target.value)}
                        placeholder="Ex: 350"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                      />
                    </div>

                    <div className="sm:col-span-8">
                      <label
                        htmlFor="reg-complement"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Complemento (opcional)
                      </label>
                      <input
                        id="reg-complement"
                        type="text"
                        value={complement}
                        onChange={(e) => setComplement(e.target.value)}
                        placeholder="Ex: Bloco B, Apto 502"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div data-reg-lightweight-location="true">
                  <label
                    htmlFor="reg-neighborhood"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Bairro ou Cidade (opcional)
                  </label>
                  <input
                    id="reg-neighborhood"
                    type="text"
                    value={neighborhoodOrCity}
                    onChange={(e) => setNeighborhoodOrCity(e.target.value)}
                    placeholder="Ex: Barra da Tijuca, Rio de Janeiro"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                </div>
              )}

              {/* Tipo de Imóvel & Andar */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Tipo de Imóvel
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    id="reg-type-casa"
                    onClick={() => {
                      triggerHapticFeedback('light');
                      setPropertyType('casa');
                    }}
                    aria-pressed={propertyType === 'casa'}
                    className={`p-3.5 min-h-[54px] rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      propertyType === 'casa'
                        ? 'border-[#00A8E8] bg-cyan-50/70 ring-2 ring-[#00A8E8]/25 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <Home
                      className={`w-5 h-5 shrink-0 ${
                        propertyType === 'casa' ? 'text-[#00A8E8]' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-bold">Casa / Térreo</div>
                      <div className="text-[11px] text-slate-500">Residência ou loja</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    id="reg-type-predio"
                    onClick={() => {
                      triggerHapticFeedback('light');
                      setPropertyType('predio');
                    }}
                    aria-pressed={propertyType === 'predio'}
                    className={`p-3.5 min-h-[54px] rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      propertyType === 'predio'
                        ? 'border-[#00A8E8] bg-cyan-50/70 ring-2 ring-[#00A8E8]/25 text-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <Building2
                      className={`w-5 h-5 shrink-0 ${
                        propertyType === 'predio' ? 'text-[#00A8E8]' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-bold">Prédio / Apto</div>
                      <div className="text-[11px] text-slate-500">Condomínio</div>
                    </div>
                  </button>
                </div>

                {propertyType === 'predio' && (
                  <div className="p-3.5 rounded-xl bg-cyan-50/50 border border-[#00A8E8]/30">
                    <label
                      htmlFor="reg-floor"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      Qual andar é a unidade? (opcional)
                    </label>
                    <input
                      id="reg-floor"
                      type="text"
                      inputMode="numeric"
                      value={floorInput}
                      onChange={(e) =>
                        setFloorInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))
                      }
                      placeholder="Ex: 6 (para 6º andar)"
                      className="w-full sm:w-56 px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                  </div>
                )}
              </div>

              {/* Observações e Fotos (opcionais) */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div>
                  <label
                    htmlFor="reg-notes"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Observações ou detalhes desejados (opcional)
                  </label>
                  <textarea
                    id="reg-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ex: Cor preto fosco, vidro incolor ou fumê..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Fotos do espaço (opcional · até 3 fotos)
                    </label>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {leadPhotos.length}/3
                    </span>
                  </div>

                  {leadPhotos.length > 0 && (
                    <div className="grid grid-cols-3 gap-2.5">
                      {leadPhotos.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-square"
                        >
                          <img
                            src={url}
                            alt={`Foto do local ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setLeadPhotos((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remover foto ${idx + 1}`}
                            className="absolute top-1.5 right-1.5 p-1.5 min-w-[32px] min-h-[32px] rounded-lg bg-slate-950/75 text-white hover:bg-rose-600 cursor-pointer flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {leadPhotos.length < 3 && (
                    <label className="flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl border border-dashed border-slate-300 hover:border-[#00A8E8] bg-slate-50/70 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                      {uploadingPhoto ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-[#00A8E8]" />
                          <span>Enviando imagem...</span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-4 h-4 text-[#00A8E8]" />
                          <span>Anexar foto do local</span>
                        </>
                      )}
                      <input
                        id="reg-photos-input"
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingPhoto}
                        onChange={handlePhotoUpload}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                <button
                  type="button"
                  data-reg-prev-step="1"
                  onClick={() => goToStep(1)}
                  className="px-4 py-3 min-h-[48px] rounded-xl border border-slate-300 bg-white hover:border-slate-400 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </button>
                <button
                  type="button"
                  data-reg-next-step="3"
                  onClick={() => goToStep(3)}
                  className="flex-1 py-3.5 px-6 min-h-[50px] rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] active:scale-[0.99] text-white text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Continuar para Contato e Revisão</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}

          {/* ETAPA 3 — CONTATO DO CLIENTE & REVISÃO */}
          {step === 3 && (
            <section data-reg-step-panel="3" className="space-y-6">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <User className="w-5 h-5 text-[#00A8E8] shrink-0" />
                  <span>3. Seu Contato & Revisão Final</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Informe onde podemos retornar seu orçamento e confira o resumo abaixo antes de enviar.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="reg-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nome Completo *
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Mariana Oliveira"
                    className="w-full px-3.5 py-2.5 min-h-[46px] text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    WhatsApp (com DDD) *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-phone"
                      type="tel"
                      inputMode="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(formatPhoneInputBR(e.target.value))}
                      placeholder="(21) 99999-9999"
                      className="w-full pl-9 pr-3.5 py-2.5 min-h-[46px] text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-doc"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    CPF ou CNPJ (opcional)
                  </label>
                  <input
                    id="reg-doc"
                    type="text"
                    inputMode="numeric"
                    value={document}
                    onChange={(e) => setDocument(formatCpfCnpj(e.target.value))}
                    placeholder="000.000.000-00"
                    className={`w-full px-3.5 py-2.5 min-h-[46px] text-sm font-mono border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8] ${
                      hasDocWarning ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
                    }`}
                  />
                  {hasDocWarning && (
                    <span className="text-[11px] text-amber-700 mt-0.5 block">
                      Confira os dígitos do CPF/CNPJ.
                    </span>
                  )}
                </div>
              </div>

              {/* Revisão completa antes do envio */}
              <div
                data-reg-review-card="true"
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Revise as informações antes de enviar
                </div>

                <div className="space-y-2.5 divide-y divide-slate-200/80 text-xs">
                  <div className="flex items-start justify-between gap-2 pt-1">
                    <div>
                      <span className="text-slate-500 block">Serviço desejado</span>
                      <strong className="text-slate-900">
                        {interestedItems.join(', ')}
                      </strong>
                    </div>
                    <button
                      type="button"
                      data-reg-edit-step="1"
                      onClick={() => goToStep(1)}
                      className="inline-flex items-center gap-1 text-[#0077A8] font-semibold hover:underline cursor-pointer shrink-0 py-1 px-2"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-2 pt-2.5">
                    <div className="space-y-1 min-w-0">
                      <span className="text-slate-500 block">Detalhes da obra</span>
                      <div className="text-slate-800">
                        <strong>Medidas:</strong>{' '}
                        {hasApproximateMeasures
                          ? approximateMeasuresText.trim() || 'A confirmar'
                          : 'Ainda sem medidas (solicita orçamento)'}
                      </div>
                      <div className="text-slate-800">
                        <strong>Visita técnica:</strong>{' '}
                        {needsTechnicalVisit
                          ? 'Sim, solicitada'
                          : 'Não solicitada no momento'}
                      </div>
                      {builtAddressSummary && (
                        <div className="text-slate-800">
                          <strong>Local:</strong>{' '}
                          {needsTechnicalVisit && cep.trim()
                            ? `CEP ${formatCep(cep)} · `
                            : ''}
                          {builtAddressSummary}
                        </div>
                      )}
                      {notes.trim() && (
                        <div className="text-slate-700">
                          <strong>Observações:</strong> {notes.trim()}
                        </div>
                      )}
                      {leadPhotos.length > 0 && (
                        <div className="text-slate-700 tabular-nums">
                          <strong>Fotos anexadas:</strong> {leadPhotos.length}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      data-reg-edit-step="2"
                      onClick={() => goToStep(2)}
                      className="inline-flex items-center gap-1 text-[#0077A8] font-semibold hover:underline cursor-pointer shrink-0 py-1 px-2"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                  </div>

                  <div className="pt-2.5 space-y-0.5">
                    <span className="text-slate-500 block">Seu contato</span>
                    <div className="text-slate-900 font-semibold">
                      {name.trim() || 'Informe seu nome acima'}
                    </div>
                    <div className="font-mono text-slate-700 tabular-nums">
                      {phone.trim() || 'Informe seu WhatsApp acima'}
                      {docDigits ? ` · CPF/CNPJ ${formatCpfCnpj(document)}` : ''}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-reg-prev-step="2"
                  onClick={() => goToStep(2)}
                  className="px-4 py-3 min-h-[48px] rounded-xl border border-slate-300 bg-white hover:border-slate-400 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </button>
                <button
                  id="reg-submit-btn"
                  type="submit"
                  disabled={submitting || uploadingPhoto}
                  className="flex-1 py-3.5 px-6 min-h-[52px] rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] active:scale-[0.99] text-white text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Enviando Solicitação...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Enviar Solicitação de Orçamento</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          )}
        </form>
      </main>
    </div>
  );
};
