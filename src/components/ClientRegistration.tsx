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
  Clock,
  ShieldCheck,
  Search,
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

const INTEREST_OPTIONS = [
  'Box para Banheiro',
  'Cortina de Vidro',
  'Espelho Sob Medida',
  'Porta de Vidro',
  'Janela de Vidro',
  'Guarda-Corpo',
  'Fechamento de Área',
  'Outro Projeto',
];

const VISIT_PERIOD_OPTIONS = [
  'Manhã (08h às 12h)',
  'Tarde (13h às 17h)',
  'Qualquer horário comercial',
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
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [document, setDocument] = useState('');
  const [cep, setCep] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [streetNumber, setStreetNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [propertyType, setPropertyType] = useState<'casa' | 'predio'>('casa');
  const [floorInput, setFloorInput] = useState('');
  const [interestedItems, setInterestedItems] = useState<string[]>([]);
  const [preferredVisitPeriod, setPreferredVisitPeriod] = useState(
    VISIT_PERIOD_OPTIONS[2]
  );
  const [notes, setNotes] = useState('');
  const [leadPhotos, setLeadPhotos] = useState<string[]>([]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = name.trim();
    const phoneDigits = phone.replace(/\D/g, '');
    const cepDigits = normalizeCepDigits(cep);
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
      setFormError('O CPF/CNPJ informado parece inválido. Confira os dígitos ou deixe em branco.');
      return;
    }
    if (cepDigits.length !== 8 && !streetAddress.trim()) {
      triggerHapticFeedback('danger');
      setFormError('Informe o CEP ou o endereço completo da obra.');
      return;
    }
    if (!streetNumber.trim()) {
      triggerHapticFeedback('danger');
      setFormError('Informe o número do imóvel.');
      return;
    }

    let parsedFloor: number | null = propertyType === 'casa' ? 0 : null;
    if (propertyType === 'predio' && floorInput.trim()) {
      const numericFloor = Number(floorInput.replace(/\D/g, ''));
      parsedFloor = Number.isFinite(numericFloor) ? numericFloor : null;
    }

    const addressParts = [
      streetAddress.trim() || `CEP ${formatCep(cep)}`,
      `nº ${streetNumber.trim()}`,
      complement.trim() ? complement.trim() : '',
      propertyType === 'predio'
        ? `Prédio / Apto${
            parsedFloor !== null ? ` (${formatFloorLevelLabel(parsedFloor)})` : ''
          }`
        : 'Casa / Térreo',
    ].filter(Boolean);
    const fullAddress = addressParts.join(' · ');

    const now = new Date();
    const validUntilDate = new Date(
      now.getTime() + (settings.defaultValidityDays || 10) * 86400000
    );
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const quoteNumber = `CAD-${now.getFullYear()}-${randomSuffix}`;
    const publicToken = `cad-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const structuredNotes = [
      'Pré-cadastro enviado pelo cliente.',
      interestedItems.length > 0
        ? `Interesse: ${interestedItems.join(', ')}.`
        : '',
      `Turno preferido: ${preferredVisitPeriod}.`,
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
      clientZipCode: formatCep(cep),
      clientAddress: fullAddress,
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
      preferredVisitPeriod,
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
      setFormError('Falha ao salvar seus dados. Tente novamente em instantes.');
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
      <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
        <div className="max-w-xl mx-auto space-y-6">
          <div className="bg-[#111827] text-white rounded-2xl p-6 flex items-center justify-between gap-4">
            <ForzaLogo
              logoUrl={settings.logoUrl}
              companyName={settings.companyName}
              slogan={settings.slogan}
              variant="dark"
              size="md"
            />
            <span className="font-mono text-xs text-[#00A8E8] font-bold">
              {submittedQuote.quoteNumber}
            </span>
          </div>

          <section
            data-registration-success="true"
            className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Cadastro enviado com sucesso!
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Obrigado, <strong>{submittedQuote.clientName}</strong>. Nossa equipe já recebeu suas informações para preparar sua cotação e agendar a visita técnica.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
              <div>
                <strong className="text-slate-900">Endereço da obra:</strong>{' '}
                {submittedQuote.clientZipCode ? `CEP ${submittedQuote.clientZipCode} · ` : ''}
                {submittedQuote.clientAddress}
              </div>
              {submittedQuote.interestedItems && submittedQuote.interestedItems.length > 0 && (
                <div>
                  <strong className="text-slate-900">Itens selecionados:</strong>{' '}
                  {submittedQuote.interestedItems.join(', ')}
                </div>
              )}
              {submittedQuote.preferredVisitPeriod && (
                <div>
                  <strong className="text-slate-900">Melhor turno para visita:</strong>{' '}
                  {submittedQuote.preferredVisitPeriod}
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
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Avisar a {settings.companyName} no WhatsApp ({companyPhoneDisplay})</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </a>
              <p className="text-[11px] text-slate-500 text-center">
                Toque acima para enviar o resumo direto para o WhatsApp oficial da empresa.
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
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-12">
      {/* Dark Brand Hero Header */}
      <header className="bg-[#111827] text-white border-b border-slate-800">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-4">
          <ForzaLogo
            logoUrl={settings.logoUrl}
            companyName={settings.companyName}
            slogan={settings.slogan}
            variant="dark"
            size="lg"
          />
          <div>
            <div className="text-xs font-mono text-[#00A8E8] uppercase tracking-wider font-semibold">
              Pré-Cadastro para Cotação & Visita Técnica
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Dados do Seu Projeto
            </h1>
            <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
              Preencha suas informações em menos de 1 minuto para agilizar seu orçamento sob medida com a equipe {settings.companyName}.
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <form
          onSubmit={handleSubmit}
          data-client-registration-form="true"
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-6 shadow-xs"
        >
          {formError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
            >
              {formError}
            </div>
          )}

          {/* 1. Dados Pessoais */}
          <section className="space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <User className="w-4 h-4 text-[#00A8E8]" />
              <span>1. Seus Dados de Contato</span>
            </h2>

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
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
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
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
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
                  className={`w-full px-3.5 py-2.5 text-sm font-mono border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8] ${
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
          </section>

          {/* 2. Endereço da Obra */}
          <section className="space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <MapPin className="w-4 h-4 text-[#00A8E8]" />
              <span>2. Endereço da Obra</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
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
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                  <button
                    type="button"
                    onClick={() => runCepLookup(cep)}
                    disabled={cepLoading}
                    aria-label="Buscar endereço pelo CEP"
                    className="px-3 py-2.5 min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 hover:border-[#00A8E8] text-xs font-semibold text-slate-700 cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    {cepLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#00A8E8]" />
                    ) : (
                      <Search className="w-4 h-4 text-[#00A8E8]" />
                    )}
                    <span className="hidden sm:inline">Buscar</span>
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
                  required
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="Preenchido pelo CEP ou digite aqui"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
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
                  required
                  value={streetNumber}
                  onChange={(e) => setStreetNumber(e.target.value)}
                  placeholder="Ex: 350"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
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
                  placeholder="Ex: Bloco B, Apto 502 / Casa 2"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>
            </div>

            {/* Tipo de Imóvel & Andar */}
            <div className="pt-1 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Tipo de Imóvel *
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
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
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
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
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
                    <div className="text-xs font-bold">Prédio / Apartamento</div>
                    <div className="text-[11px] text-slate-500">Condomínio / Edifício</div>
                  </div>
                </button>
              </div>

              {propertyType === 'predio' && (
                <div className="p-3.5 rounded-xl bg-cyan-50/50 border border-[#00A8E8]/30">
                  <label
                    htmlFor="reg-floor"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    Qual andar é a unidade?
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
                    className="w-full sm:w-56 px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                  <p className="text-[11px] text-slate-600 mt-1">
                    Importante para definir a espessura correta do vidro e logística de acesso no condomínio.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* 3. O que deseja cotar */}
          <section className="space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <ShieldCheck className="w-4 h-4 text-[#00A8E8]" />
              <span>3. O que você deseja cotar?</span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {INTEREST_OPTIONS.map((option) => {
                const selected = interestedItems.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    data-reg-interest={option}
                    aria-pressed={selected}
                    onClick={() => toggleInterest(option)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#00A8E8] bg-cyan-50 text-[#0077A8] shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#00A8E8]" />
                <span>Melhor turno para visita / medição</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {VISIT_PERIOD_OPTIONS.map((period) => {
                  const selected = preferredVisitPeriod === period;
                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={() => {
                        triggerHapticFeedback('light');
                        setPreferredVisitPeriod(period);
                      }}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        selected
                          ? 'border-[#00A8E8] bg-slate-900 text-white'
                          : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      {period}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-notes"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Observações ou medidas aproximadas (opcional)
              </label>
              <textarea
                id="reg-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: 2 banheiros com box preto fosco, varanda em L com cerca de 4 metros..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            {/* Fotos do Local (Opcional) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Fotos do local (opcional · até 3 fotos)
                </label>
                <span className="text-[11px] font-mono text-slate-400">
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
                        className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-slate-950/75 text-white hover:bg-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {leadPhotos.length < 3 && (
                <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 hover:border-[#00A8E8] bg-slate-50/70 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                  {uploadingPhoto ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#00A8E8]" />
                      <span>Enviando imagem...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4 text-[#00A8E8]" />
                      <span>Adicionar foto do espaço ou varanda</span>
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
          </section>

          <div className="pt-2">
            <button
              id="reg-submit-btn"
              type="submit"
              disabled={submitting || uploadingPhoto}
              className="w-full py-3.5 px-6 min-h-[50px] rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] active:scale-[0.99] text-white text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando Cadastro...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Enviar Cadastro para Cotação</span>
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
