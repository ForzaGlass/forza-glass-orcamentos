import React, { useState } from 'react';
import {
  Printer,
  CheckCircle2,
  ShieldCheck,
  Award,
  Phone,
  MapPin,
  Calendar,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Images,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CreditCard,
  Clock,
  Wallet,
  Copy,
  MessageSquare,
  Star,
  Heart,
  Lightbulb,
  Send,
  Video,
  Play,
} from 'lucide-react';
import {
  PROJECT_EXECUTION_STAGES,
  type CatalogProduct,
  type ClientFeedback,
  type ClientFeedbackCategory,
  type ForzaSettings,
  type GlassType,
  type PartnerBrand,
  type Quote,
  type QuoteItem,
} from '../types/forza';
import {
  buildGlassCurtainConfigFromItem,
  computeCommercialItemPrices,
  evaluateCurtainGlassRecommendation,
  formatCpfCnpj,
  formatCurrencyBRL,
  formatDoorSpecSummary,
  formatEstimatedSheetDimensions,
  formatFloorLevelLabel,
  formatMeters,
  formatWarrantyDuration,
  generateApprovalProtocolCode,
  groupProposalItems,
  isItemWithoutGlass,
  isPremiumPartnerBrand,
  parseTechnicalBullets,
  parseVideoSource,
  resolveApprovalTimelineSteps,
  resolveEffectiveExecutionStage,
  resolveGlassCurtainSummary,
  resolveItemGalleryPhotos,
  resolveItemGlassBrand,
  resolveItemVideoUrl,
  roundCurrency,
  validateCpfOrCnpj,
} from '../utils/calculations';
import { createDefaultWarranties } from '../data/seedData';
import {
  buildApprovalTeamWhatsAppUrl,
  buildClientFeedbackWhatsAppUrl,
  formatDateBR,
} from '../utils/whatsapp';
import { triggerHapticFeedback, useActionFeedback } from '../utils/haptics';
import { BrandMark, ForzaLogo, ProductImage } from './BrandVisuals';
import { Cortina3DPreview } from './Cortina3DPreview';
import { CurtainGlassAlertBadge } from './CurtainGlassAlertBadge';

interface PublicProposalProps {
  quote: Quote;
  settings: ForzaSettings;
  brands: PartnerBrand[];
  glassTypes?: GlassType[];
  products?: CatalogProduct[];
  isAdminPreview?: boolean;
  onExitPreview?: () => void;
  onApproveQuote: (documentNumber: string) => Promise<void>;
  onSubmitFeedback?: (feedback: ClientFeedback) => Promise<void>;
}

const FEEDBACK_PROMPTS: Record<ClientFeedbackCategory, string[]> = {
  elogio: [
    'O atendimento foi muito atencioso e rápido.',
    'Gostei muito da apresentação clara e detalhada da proposta.',
    'A equipe técnica passou muita confiança nas explicações.',
  ],
  sugestao: [
    'Gostaria de sugerir um ajuste de horário ou prazo para a visita/instalação: ',
    'Tenho uma ideia para o acabamento ou configuração do projeto: ',
    'Seria ótimo incluir também cotação para outro ambiente da casa: ',
  ],
  duvida: [
    'Qual o prazo exato de instalação após a aprovação da proposta?',
    'Como funciona a limpeza e manutenção preventiva dos vidros e perfis?',
    'Preciso confirmar um detalhe sobre o local antes da medição fina: ',
  ],
};

const FEEDBACK_RATING_LABELS: Record<number, string> = {
  5: 'Excelente · Experiência nota 10!',
  4: 'Muito bom · Atendimento aprovado',
  3: 'Bom · Podemos melhorar ainda mais',
  2: 'Regular · Conte o que faltou',
  1: 'Precisa de atenção · Fale conosco',
};

const FEEDBACK_CATEGORY_LABELS: Record<ClientFeedbackCategory, string> = {
  elogio: 'Elogio',
  sugestao: 'Sugestão',
  duvida: 'Dúvida',
};

const InstagramColorIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="igGrad" cx="30%" cy="107%" r="150%">
        <stop offset="0%" stopColor="#fdf497" />
        <stop offset="5%" stopColor="#fdf497" />
        <stop offset="45%" stopColor="#fd5949" />
        <stop offset="60%" stopColor="#d6249f" />
        <stop offset="90%" stopColor="#285AEB" />
      </radialGradient>
    </defs>
    <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#igGrad)" />
    <rect
      x="5.75"
      y="5.75"
      width="12.5"
      height="12.5"
      rx="3.75"
      stroke="#FFFFFF"
      strokeWidth="1.7"
    />
    <circle cx="12" cy="12" r="3.1" stroke="#FFFFFF" strokeWidth="1.7" />
    <circle cx="15.95" cy="8.05" r="1.05" fill="#FFFFFF" />
  </svg>
);

function extractInstagramHandle(url: string): string {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    return seg ? `@${seg.replace(/^@/, '')}` : '@forzaglass';
  } catch {
    return '@forzaglass';
  }
}

interface ProposalItemGalleryProps {
  item: QuoteItem;
  products: CatalogProduct[];
  isPremium: boolean;
}

const ProposalItemGallery: React.FC<ProposalItemGalleryProps> = ({
  item,
  products,
  isPremium,
}) => {
  const photos = resolveItemGalleryPhotos(item, products);
  const videoUrl = resolveItemVideoUrl(item, products);
  const videoSource = parseVideoSource(videoUrl);
  const hasVideo = videoSource.kind !== 'none';

  const [activeIdx, setActiveIdx] = useState(0);
  const [showingVideo, setShowingVideo] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const safeIdx = activeIdx < photos.length ? activeIdx : 0;
  const activePhoto = photos[safeIdx];
  const isVideoActive = hasVideo && (photos.length === 0 || showingVideo);

  React.useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && photos.length > 1) {
        setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % photos.length));
      }
      if (e.key === 'ArrowLeft' && photos.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev - 1 + photos.length) % photos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, photos.length]);

  if (photos.length === 0 && !hasVideo) {
    return (
      <ProductImage
        src=""
        alt={item.productName}
        className={
          isPremium
            ? 'w-full h-64 sm:h-72 md:h-full min-h-[290px]'
            : 'w-full h-44 md:h-full min-h-[175px]'
        }
      />
    );
  }

  return (
    <div
      className={`flex flex-col h-full ${
        isPremium
          ? 'bg-slate-50/70 border-b md:border-b-0 md:border-r border-cyan-100'
          : 'bg-slate-50/70 border-b md:border-b-0 md:border-r border-slate-100'
      }`}
    >
      <div className="relative flex-1 min-h-[210px] overflow-hidden group">
        {isVideoActive ? (
          <div
            data-proposal-video-player="true"
            className={`w-full bg-slate-950 flex items-center justify-center ${
              isPremium
                ? 'h-64 sm:h-72 md:h-full min-h-[250px]'
                : 'h-48 md:h-full min-h-[210px]'
            }`}
          >
            {videoSource.kind === 'direct' ? (
              <video
                src={videoSource.url}
                controls
                playsInline
                preload="metadata"
                aria-label={`Vídeo demonstrativo — ${item.productName}`}
                className="w-full h-full max-h-[340px] object-contain bg-slate-950"
              />
            ) : (
              <iframe
                src={videoSource.embedUrl}
                title={`Vídeo demonstrativo — ${item.productName}`}
                className="w-full h-full min-h-[210px] border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            )}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setLightboxIdx(safeIdx)}
              aria-label={`Ampliar ${activePhoto.label} de ${item.productName}`}
              className="block w-full h-full text-left cursor-zoom-in focus:outline-none"
            >
              <ProductImage
                key={activePhoto.url}
                src={activePhoto.url}
                alt={`${item.productName} — ${activePhoto.label}`}
                className={
                  isPremium
                    ? 'w-full h-64 sm:h-72 md:h-full min-h-[250px]'
                    : 'w-full h-48 md:h-full min-h-[175px]'
                }
              />
            </button>

            {(photos.length > 1 || hasVideo) && (
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-md bg-slate-900/80 text-white text-[11px] font-medium">
                {activePhoto.label}
              </div>
            )}

            <button
              type="button"
              onClick={() => setLightboxIdx(safeIdx)}
              aria-label={`Abrir foto ampliada de ${item.productName}`}
              className="no-print absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/95 hover:bg-white text-slate-900 text-[11px] font-semibold border border-slate-200 shadow-xs cursor-pointer"
            >
              <ZoomIn className="w-3 h-3 text-[#00A8E8]" />
              <span>Ampliar</span>
            </button>
          </>
        )}
      </div>

      {(photos.length > 1 || hasVideo) && (
        <div
          data-detail-gallery="true"
          className={`p-3 bg-white border-t ${
            isPremium ? 'border-cyan-100' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Images className="w-3.5 h-3.5 text-[#00A8E8]" />
              <span>
                Galeria Técnica (
                {photos.length > 0
                  ? `${photos.length} ${photos.length === 1 ? 'foto' : 'fotos'}`
                  : ''}
                {photos.length > 0 && hasVideo ? ' + ' : ''}
                {hasVideo ? '1 vídeo' : ''})
              </span>
            </span>
            <span className="text-[10px] text-slate-500">
              Clique para alternar
            </span>
          </div>

          <div
            className={`grid gap-2 ${
              hasVideo && photos.length >= 3
                ? 'grid-cols-2 sm:grid-cols-4'
                : 'grid-cols-3'
            }`}
          >
            {photos.map((photo, pIdx) => {
              const isSelected = !isVideoActive && pIdx === safeIdx;
              const shortLabel = pIdx === 0 ? 'Principal' : `Detalhe ${pIdx}`;
              return (
                <button
                  key={`${photo.url}-${pIdx}`}
                  type="button"
                  onClick={() => {
                    setShowingVideo(false);
                    setActiveIdx(pIdx);
                  }}
                  aria-label={`Selecionar ${photo.label}`}
                  aria-pressed={isSelected}
                  className={`rounded-lg overflow-hidden border text-left transition-all cursor-pointer bg-white ${
                    isSelected
                      ? 'border-[#00A8E8] ring-2 ring-[#00A8E8]/40'
                      : 'border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="h-14 w-full bg-slate-100 overflow-hidden">
                    <ProductImage
                      src={photo.url}
                      alt={`${item.productName} — ${photo.label}`}
                      className="w-full h-full"
                      compact
                    />
                  </div>
                  <div
                    className={`px-1.5 py-1 text-[10px] font-medium truncate text-center ${
                      isSelected
                        ? 'bg-cyan-50 text-[#0077A8] font-semibold'
                        : 'text-slate-600'
                    }`}
                  >
                    {shortLabel}
                  </div>
                </button>
              );
            })}

            {hasVideo && (
              <button
                type="button"
                data-proposal-video-tab="true"
                onClick={() => setShowingVideo(true)}
                aria-label={`Assistir vídeo demonstrativo de ${item.productName}`}
                aria-pressed={isVideoActive}
                className={`no-print rounded-lg overflow-hidden border text-left transition-all cursor-pointer bg-white ${
                  isVideoActive
                    ? 'border-[#00A8E8] ring-2 ring-[#00A8E8]/40'
                    : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <div className="h-14 w-full bg-slate-900 flex items-center justify-center text-[#00A8E8]">
                  <Play className="w-5 h-5 fill-current" />
                </div>
                <div
                  className={`px-1.5 py-1 text-[10px] font-medium truncate text-center inline-flex items-center justify-center gap-1 w-full ${
                    isVideoActive
                      ? 'bg-cyan-50 text-[#0077A8] font-semibold'
                      : 'text-slate-700'
                  }`}
                >
                  <Video className="w-3 h-3 shrink-0" />
                  <span>Vídeo</span>
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {lightboxIdx !== null && photos[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Galeria de fotos — ${item.productName}`}
          onClick={() => setLightboxIdx(null)}
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-slate-900 truncate">
                  {item.productName}
                </div>
                <div className="text-xs text-[#0077A8] font-medium">
                  {photos[lightboxIdx].label} ({lightboxIdx + 1} de {photos.length})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Fechar visualização"
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative bg-slate-950 flex items-center justify-center h-[360px] sm:h-[460px]">
              <img
                src={photos[lightboxIdx].url}
                alt={`${item.productName} — ${photos[lightboxIdx].label}`}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain"
              />
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length)
                    }
                    aria-label="Foto anterior"
                    className="absolute left-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx + 1) % photos.length)
                    }
                    aria-label="Próxima foto"
                    className="absolute right-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {photos.length > 1 && (
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-center gap-2.5 overflow-x-auto">
                {photos.map((photo, idx) => (
                  <button
                    key={`${photo.url}-modal-${idx}`}
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    className={`rounded-lg overflow-hidden border w-24 shrink-0 cursor-pointer bg-white ${
                      idx === lightboxIdx
                        ? 'border-[#00A8E8] ring-2 ring-[#00A8E8]/40'
                        : 'border-slate-200 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt={photo.label}
                      className="w-full h-12 object-cover"
                    />
                    <div className="text-[10px] font-medium text-slate-700 py-0.5 truncate px-1 text-center">
                      {idx === 0 ? 'Principal' : `Detalhe ${idx}`}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const PublicProposal: React.FC<PublicProposalProps> = ({
  quote,
  settings,
  brands,
  glassTypes = [],
  products = [],
  isAdminPreview = false,
  onExitPreview,
  onApproveQuote,
  onSubmitFeedback,
}) => {
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [showInstallments, setShowInstallments] = useState(false);
  const [documentInput, setDocumentInput] = useState(quote.clientDocument || '');
  const [docError, setDocError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(950);

  // Interactive Client Feedback state
  const [feedbackCategory, setFeedbackCategory] =
    useState<ClientFeedbackCategory>('elogio');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackAuthor, setFeedbackAuthor] = useState<string>(quote.clientName || '');
  const [feedbackMessage, setFeedbackMessage] = useState<string>('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState<boolean>(false);
  const [feedbackError, setFeedbackError] = useState<string>('');
  const [lastSubmittedFeedback, setLastSubmittedFeedback] =
    useState<ClientFeedback | null>(null);
  const feedbackTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const projectWarranties = (
    quote.warranties !== undefined ? quote.warranties : createDefaultWarranties()
  ).filter((w) => w.title.trim().length > 0);

  const proposalGroups = groupProposalItems(
    quote.items,
    quote.groupIdenticalProductsInProposal ?? true
  );
  const showItemPrices = Boolean(quote.showItemPricesToClient);
  const commercialPrices = showItemPrices
    ? computeCommercialItemPrices(quote)
    : null;

  // Check if any item is Cortina de Vidro da Olgacolor for Instituto Falcão Bauer highlight
  const hasOlgacolorGlassCurtain = quote.items.some(
    (item) =>
      item.category === 'Cortina de Vidro' &&
      item.brandName.trim().toLowerCase().includes('olgacolor')
  );

  const olgacolorBrand = brands.find((b) =>
    b.name.trim().toLowerCase().includes('olgacolor')
  );

  const handlePrintPdf = () => {
    triggerHapticFeedback('light');
    window.print();
  };

  const handleCopyText = async (feedbackKey: string, value: string) => {
    triggerHapticFeedback('confirm');
    triggerVisualFeedback(feedbackKey);
    try {
      await navigator.clipboard?.writeText(value);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocError('');
    if (!validateCpfOrCnpj(documentInput)) {
      triggerHapticFeedback('danger');
      setDocError('Informe um CPF ou CNPJ válido para confirmar a aprovação.');
      return;
    }
    setSubmitting(true);
    try {
      await onApproveQuote(formatCpfCnpj(documentInput));
      triggerHapticFeedback('confirm');
      triggerVisualFeedback('approved-confirm');
      setShowApprovalModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError('');
    const trimmedMsg = feedbackMessage.trim();
    if (trimmedMsg.length < 3) {
      triggerHapticFeedback('danger');
      setFeedbackError('Escreva pelo menos algumas palavras para enviar sua mensagem.');
      feedbackTextareaRef.current?.focus();
      return;
    }

    const entry: ClientFeedback = {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: feedbackCategory,
      rating: Math.max(1, Math.min(5, Math.round(feedbackRating))),
      authorName: feedbackAuthor.trim() || quote.clientName || 'Cliente',
      message: trimmedMsg,
      createdAt: new Date().toISOString(),
      readByAdmin: false,
    };

    setFeedbackSubmitting(true);
    try {
      if (onSubmitFeedback) {
        await onSubmitFeedback(entry);
      }
      triggerHapticFeedback('confirm');
      triggerVisualFeedback('client-feedback-sent');
      setLastSubmittedFeedback(entry);
      setFeedbackMessage('');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const existingFeedbacks = quote.clientFeedbacks ?? [];

  const isAlreadyApproved =
    quote.status === 'Aguardando Confirmação' || quote.status === 'Obra Fechada';

  const approvalCode = isAlreadyApproved
    ? quote.approvalCode ||
      generateApprovalProtocolCode(
        quote.quoteNumber,
        quote.clientDocument || quote.publicToken,
        quote.approvedAt || ''
      )
    : '';

  const effectiveExecutionStage = resolveEffectiveExecutionStage(
    quote.status,
    quote.executionStage
  );

  const stageInfo =
    PROJECT_EXECUTION_STAGES.find((s) => s.id === effectiveExecutionStage) ??
    PROJECT_EXECUTION_STAGES[0];

  const approvalSteps = isAlreadyApproved
    ? resolveApprovalTimelineSteps(
        quote.status,
        quote.executionDeadline,
        quote.executionStage
      )
    : [];

  const paymentSummary = quote.pricing.paymentSummary;
  const pixValueDue = paymentSummary?.depositEnabled
    ? paymentSummary.depositStatus === 'pago'
      ? 0
      : paymentSummary.depositAmount
    : quote.pricing.cashPricePix;

  const showApprovalPix =
    isAlreadyApproved && Boolean(settings.pixKey?.trim()) && pixValueDue > 0;

  const approvalTeamWhatsAppHref = isAlreadyApproved
    ? buildApprovalTeamWhatsAppUrl({ ...quote, approvalCode }, settings)
    : '#';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 overflow-x-hidden">
      {/* Top Action Bar (Hidden in Print / PDF) */}
      <div className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0 max-w-full">
            {isAdminPreview && onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[40px] rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#00A8E8] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
                <span className="hidden sm:inline">ao Painel</span>
              </button>
            )}
            <ForzaLogo
              logoUrl={settings.logoUrl}
              companyName={settings.companyName}
              slogan={settings.slogan}
              variant="light"
              compact
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border border-slate-200 bg-white hover:border-slate-400 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span className="sm:hidden">PDF</span>
              <span className="hidden sm:inline">Baixar PDF / Imprimir</span>
            </button>

            {!isAlreadyApproved && (
              <button
                type="button"
                onClick={() => {
                  triggerHapticFeedback('light');
                  setShowApprovalModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Aprovar Orçamento Agora</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Proposal Document */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Document Hero Header */}
        <header className="bg-[#111827] text-white rounded-2xl p-6 sm:p-8 print-avoid-break">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
            <div className="space-y-4">
              <ForzaLogo
                logoUrl={settings.logoUrl}
                companyName={settings.companyName}
                slogan={settings.slogan}
                variant="dark"
                size="lg"
              />
              <div>
                <div className="text-xs font-mono text-[#00A8E8]">
                  PROPOSTA COMERCIAL · {quote.quoteNumber}
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
                  {quote.clientName}
                </h1>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-300 sm:text-right">
              {quote.clientAddress && (
                <div className="inline-flex sm:justify-end items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                  <span>{quote.clientAddress}</span>
                </div>
              )}
              {quote.clientPhone && (
                <div className="flex sm:justify-end items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                  <span>{quote.clientPhone}</span>
                </div>
              )}
              <div className="flex sm:justify-end items-center gap-1.5 font-semibold text-white">
                <Calendar className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                <span>
                  Validade da proposta: até {formatDateBR(quote.validUntil)} (
                  {quote.validityDays} dias)
                </span>
              </div>
              {quote.executionDeadline?.trim() && (
                <div
                  data-proposal-deadline-hero="true"
                  className="flex sm:justify-end items-center gap-1.5 font-semibold text-cyan-300"
                >
                  <Clock className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                  <span>Prazo de execução: {quote.executionDeadline.trim()}</span>
                </div>
              )}
            </div>
          </div>

          {isAlreadyApproved && (
            <div className="mt-6 p-4 rounded-xl bg-emerald-950/70 border border-emerald-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-emerald-100">
              <div className="flex items-start sm:items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <span className="font-semibold">
                    {stageInfo.clientHeadline}
                  </span>
                  {quote.clientDocument && (
                    <span className="block text-xs text-emerald-300 font-mono mt-0.5 tabular-nums">
                      Documento informado: {quote.clientDocument}
                    </span>
                  )}
                </div>
              </div>
              {approvalCode && (
                <div className="text-left sm:text-right shrink-0">
                  <span className="block text-[11px] text-emerald-300">
                    Protocolo de Aprovação
                  </span>
                  <span className="font-mono text-sm font-bold text-white tracking-wide tabular-nums">
                    {approvalCode}
                  </span>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Enterprise Post-Approval Order Tracking, Protocol Code, Pix & WhatsApp Card */}
        {isAlreadyApproved && (
          <section
            data-approved-protocol-card="true"
            className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs print-avoid-break"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {effectiveExecutionStage === 'concluido'
                      ? 'Obra Concluída · Garantia Ativa'
                      : quote.status === 'Obra Fechada'
                      ? `Pedido Confirmado · ${stageInfo.shortLabel}`
                      : 'Pedido Registrado · Próximos Passos'}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Acompanhamento do Seu Projeto
                </h2>
                <p className="text-xs text-slate-600">
                  {effectiveExecutionStage === 'concluido'
                    ? 'Todas as 5 etapas foram concluídas e suas garantias técnicas Forza Glass estão oficialmente ativas.'
                    : 'Acompanhe em tempo real cada etapa da sua obra pelo código de protocolo abaixo.'}
                </p>
              </div>

              {approvalCode && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between md:justify-end gap-4 shrink-0">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Código de Protocolo
                    </div>
                    <div
                      data-approval-protocol-code="true"
                      className="font-mono text-base sm:text-lg font-bold text-slate-900 tracking-wide tabular-nums"
                    >
                      {approvalCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-copy-protocol-btn="true"
                    onClick={() => handleCopyText('copy-protocol', approvalCode)}
                    className={`no-print inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      activeFeedbackKey === 'copy-protocol'
                        ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                        : 'bg-white border-slate-300 hover:border-[#00A8E8] text-slate-800 transition-colors'
                    }`}
                  >
                    {activeFeedbackKey === 'copy-protocol' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#00A8E8]" />
                        <span>Copiar código</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* 5-Step Visual Progress Timeline */}
            <div data-approval-timeline="true" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                <span>Etapas do Atendimento Forza Glass</span>
                <span className="font-mono text-[11px] text-[#0077A8] tabular-nums">
                  {effectiveExecutionStage === 'concluido'
                    ? '5 de 5 etapas concluídas'
                    : `Etapa ${stageInfo.stepNumber} de 5 · ${stageInfo.shortLabel}`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {approvalSteps.map((step) => {
                  const isDone = step.state === 'done';
                  const isActive = step.state === 'active';
                  return (
                    <div
                      key={step.id}
                      data-approval-step={step.id}
                      data-step-state={step.state}
                      className={`p-4 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-cyan-50/60 border-[#00A8E8]/50'
                          : isDone
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-bold shrink-0 tabular-nums ${
                            isDone
                              ? 'bg-emerald-600 text-white'
                              : isActive
                              ? 'bg-[#00A8E8] text-white'
                              : 'bg-white border border-slate-300 text-slate-500'
                          }`}
                        >
                          {isDone ? <Check className="w-3.5 h-3.5" /> : step.stepNumber}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isDone
                              ? 'text-emerald-700'
                              : isActive
                              ? 'text-[#0077A8]'
                              : 'text-slate-400'
                          }`}
                        >
                          {isDone ? 'Concluída' : isActive ? 'Etapa atual' : 'A seguir'}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {step.title}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Optional Pix Block for Sinal / Cash Payment */}
            {showApprovalPix && (
              <div
                data-approval-pix-card="true"
                className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-[#0077A8]">
                    {paymentSummary?.depositEnabled
                      ? 'Dados Pix para Pagamento do Sinal'
                      : 'Dados Pix para Pagamento à Vista'}
                  </div>
                  <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    Valor: {formatCurrencyBRL(pixValueDue)}
                  </div>
                  <div className="text-xs text-slate-700 break-all">
                    Chave Pix:{' '}
                    <strong className="font-mono text-slate-900">
                      {settings.pixKey}
                    </strong>
                    {settings.pixHolder?.trim() ? (
                      <span className="text-slate-500">
                        {' '}
                        · {settings.pixHolder.trim()}
                      </span>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  data-copy-pix-btn="true"
                  onClick={() =>
                    handleCopyText('copy-pix', settings.pixKey?.trim() || '')
                  }
                  className={`no-print inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    activeFeedbackKey === 'copy-pix'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                      : 'bg-white border-slate-300 hover:border-[#00A8E8] text-slate-900 transition-colors'
                  }`}
                >
                  {activeFeedbackKey === 'copy-pix' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Chave Copiada!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-[#00A8E8]" />
                      <span>Copiar Chave Pix</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Primary WhatsApp Action CTA */}
            <div className="no-print pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Clique ao lado para enviar seu protocolo{' '}
                <strong className="font-mono text-slate-900">{approvalCode}</strong>{' '}
                diretamente no WhatsApp da nossa equipe técnica.
              </div>
              <a
                href={approvalTeamWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                data-approval-whatsapp-cta="true"
                onClick={() => triggerHapticFeedback('confirm')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Enviar Confirmação no WhatsApp</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </section>
        )}

        {/* Validity & Execution Deadline Strip */}
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 print-avoid-break">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Condições comerciais garantidas até{' '}
              <strong className="text-slate-900">{formatDateBR(quote.validUntil)}</strong>.
            </span>
            {quote.executionDeadline?.trim() && (
              <span data-proposal-deadline-strip="true">
                Prazo de execução:{' '}
                <strong className="text-slate-900">{quote.executionDeadline.trim()}</strong>
              </span>
            )}
          </div>
          {quote.notes && (
            <span className="text-slate-500">Obs.: {quote.notes}</span>
          )}
        </div>

        {/* Institute Falcao Bauer Special Highlight when Olgacolor Cortina de Vidro is present */}
        {hasOlgacolorGlassCurtain && (
          <section className="bg-white border border-[#00A8E8]/40 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print-avoid-break">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-cyan-50 border border-cyan-200 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6 text-[#00A8E8]" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#00A8E8]">
                  Certificação Técnica de Segurança & Resistência
                </div>
                <h2 className="font-display text-base font-bold text-slate-900 mt-0.5">
                  Cortina de Vidro Olgacolor — Aprovada pelo Instituto Falcão Bauer
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  {olgacolorBrand?.certificationSeal ||
                    'Sistema testado e aprovado conforme normas de resistência pelo Instituto Falcão Bauer.'}
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <BrandMark
                name="Olgacolor"
                logoUrl={olgacolorBrand?.logoUrl}
                size="md"
              />
            </div>
          </section>
        )}

        {/* Items Showcase (Strictly commercial: no internal costs, bars, or margins) */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Especificações Técnicas do Projeto
          </h2>

          <div className="space-y-5">
            {proposalGroups.map((group, idx) => {
              const item = group.leadItem;
              const isGroupedMulti = group.items.length > 1;
              const linkedBrand = item.brandId
                ? brands.find((b) => b.id === item.brandId)
                : undefined;
              const brandLogo = item.brandLogoUrl || linkedBrand?.logoUrl || '';
              const brandName = item.brandName || linkedBrand?.name || '';
              const isPremium = item.isPremium ?? isPremiumPartnerBrand(brandName);
              const certificationSeal =
                item.brandCertificationSeal || linkedBrand?.certificationSeal || '';
              const technicalBullets = parseTechnicalBullets(
                item.technicalDifferentials
              );
              const glassBrand = resolveItemGlassBrand(item, brands, glassTypes);
              const showDistinctGlassBrandBlock =
                Boolean(glassBrand) &&
                (!isPremium || !brandName || glassBrand?.brandId !== item.brandId);

              const groupCommercialTotal = commercialPrices
                ? roundCurrency(
                    group.items.reduce(
                      (sum, u) => sum + (commercialPrices[u.id]?.totalPrice ?? 0),
                      0
                    )
                  )
                : null;
              const singleItemCommercial = !isGroupedMulti && commercialPrices
                ? commercialPrices[item.id] ?? null
                : null;

              const curtainUnits = group.items
                .map((u, uIdx) => {
                  const cfg = buildGlassCurtainConfigFromItem(u);
                  if (!cfg) return null;
                  const summary = resolveGlassCurtainSummary(cfg);
                  const normRec =
                    u.category === 'Cortina de Vidro'
                      ? evaluateCurtainGlassRecommendation({
                          category: u.category,
                          floorLevel: u.floorLevel,
                          widthMeters: u.widthMeters,
                          heightMeters: u.heightMeters,
                          sheetCount: u.sheetCount,
                          glassCurtainConfig: cfg,
                          glassThicknessMm: u.glassThicknessMm,
                          glassTypeName: u.glassTypeName,
                        })
                      : null;
                  return {
                    unit: u,
                    unitIndex: uIdx,
                    config: cfg,
                    summary,
                    normRec,
                  };
                })
                .filter(
                  (entry): entry is NonNullable<typeof entry> => entry !== null
                );

              if (isPremium) {
                return (
                  <article
                    key={group.groupKey}
                    data-premium-card="true"
                    data-grouped-card={isGroupedMulti ? 'true' : 'false'}
                    className="bg-gradient-to-br from-white via-white to-cyan-50/40 border-2 border-[#00A8E8] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-sm print-avoid-break"
                  >
                    <div className="md:col-span-6 flex flex-col">
                      <ProposalItemGallery
                        item={item}
                        products={products}
                        isPremium
                      />
                    </div>
                    <div className="md:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-5 min-w-0">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-50 border border-[#00A8E8]/40 text-[11px] font-bold uppercase tracking-wider text-[#0077A8]">
                              <Award className="w-3.5 h-3.5 text-[#00A8E8]" />
                              Linha Premium
                            </span>
                            <span className="text-xs font-medium text-slate-500">
                              Item {String(idx + 1).padStart(2, '0')} · {item.category}
                            </span>
                            {!isGroupedMulti && item.environmentLabel?.trim() && (
                              <span
                                data-item-environment="true"
                                className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700"
                              >
                                {item.environmentLabel.trim()}
                              </span>
                            )}
                            {isGroupedMulti && (
                              <span
                                data-grouped-count-badge="true"
                                className="px-2 py-0.5 rounded-md bg-cyan-50 border border-[#00A8E8]/35 text-[11px] font-semibold text-[#0077A8]"
                              >
                                {group.totalUnits}{' '}
                                {group.totalUnits === 1 ? 'unidade' : 'unidades'} no projeto
                              </span>
                            )}
                          </div>
                          {brandName && (
                            <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                              <BrandMark
                                name={brandName}
                                logoUrl={brandLogo}
                                size="lg"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <h3 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
                            {item.productName}
                          </h3>
                          {isGroupedMulti && groupCommercialTotal !== null && (
                            <div
                              data-grouped-commercial-total="true"
                              className="px-3 py-1.5 rounded-xl bg-cyan-50/75 border border-[#00A8E8]/30 text-left sm:text-right"
                            >
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#0077A8]">
                                Subtotal do conjunto ({group.totalUnits} unid.)
                              </span>
                              <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                                {formatCurrencyBRL(groupCommercialTotal)}
                              </span>
                            </div>
                          )}
                        </div>

                        {isGroupedMulti ? (
                          <div
                            data-grouped-units-list="true"
                            className="space-y-2"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              Unidades & Medidas deste Produto ({group.items.length} ambientes)
                            </div>
                            <div className="space-y-2">
                              {group.items.map((unit, uIdx) => {
                                const unitTitle =
                                  unit.environmentLabel?.trim() ||
                                  `Unidade ${String(uIdx + 1).padStart(2, '0')}`;
                                const unitPriceInfo = commercialPrices
                                  ? commercialPrices[unit.id]
                                  : undefined;
                                return (
                                  <div
                                    key={unit.id}
                                    data-grouped-unit-row="true"
                                    className="bg-white/95 border border-slate-200/90 rounded-xl p-3 space-y-1"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-[11px] font-mono font-bold text-[#0077A8] tabular-nums">
                                          #{String(uIdx + 1).padStart(2, '0')}
                                        </span>
                                        <span className="text-sm font-semibold text-slate-900 truncate">
                                          {unitTitle}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-mono font-semibold text-slate-700 tabular-nums">
                                          {unit.quantity}{' '}
                                          {unit.quantity === 1 ? 'unid.' : 'unid.'}
                                        </span>
                                      </div>
                                      {unitPriceInfo && (
                                        <div
                                          data-commercial-item-price="true"
                                          className="text-right shrink-0"
                                        >
                                          <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                            {formatCurrencyBRL(unitPriceInfo.totalPrice)}
                                          </span>
                                          {unit.quantity > 1 && (
                                            <span className="block text-[10px] font-mono text-slate-500 tabular-nums">
                                              {formatCurrencyBRL(unitPriceInfo.unitPrice)} cada
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                                        {formatMeters(unit.widthMeters)} ×{' '}
                                        {formatMeters(unit.heightMeters)}
                                      </span>
                                      {unit.doorSpec && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-semibold text-[#0077A8]">
                                            {formatDoorSpecSummary(unit.doorSpec)}
                                          </span>
                                        </>
                                      )}
                                      <span aria-hidden="true">·</span>
                                      <span>{unit.colorName}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {isItemWithoutGlass(unit)
                                          ? 'Sem vidro'
                                          : unit.glassTypeName}
                                      </span>
                                      {unit.floorLevel !== null &&
                                        unit.floorLevel !== undefined && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span>{formatFloorLevelLabel(unit.floorLevel)}</span>
                                          </>
                                        )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-2.5">
                              {item.doorSpec && (
                                <div
                                  data-proposal-door-spec="true"
                                  className="col-span-2 bg-cyan-50/75 border border-[#00A8E8]/35 rounded-xl p-2.5"
                                >
                                  <div className="text-[11px] font-medium text-[#0077A8]">
                                    Especificação da Porta
                                  </div>
                                  <div className="text-sm font-semibold text-slate-900 mt-0.5">
                                    {formatDoorSpecSummary(item.doorSpec)}
                                  </div>
                                </div>
                              )}
                              <div className="bg-white/90 border border-slate-200/80 rounded-xl p-2.5">
                                <div className="text-[11px] text-slate-500">
                                  Medidas (L × A)
                                </div>
                                <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                                  {formatMeters(item.widthMeters)} ×{' '}
                                  {formatMeters(item.heightMeters)}
                                </div>
                              </div>
                              <div className="bg-white/90 border border-slate-200/80 rounded-xl p-2.5">
                                <div className="text-[11px] text-slate-500">Quantidade</div>
                                <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                                  {item.quantity}{' '}
                                  {item.quantity === 1 ? 'unidade' : 'unidades'}
                                </div>
                              </div>
                              <div className="bg-white/90 border border-slate-200/80 rounded-xl p-2.5">
                                <div className="text-[11px] text-slate-500">Acabamento</div>
                                <div className="text-sm font-semibold text-slate-900 mt-0.5">
                                  {item.colorName}
                                </div>
                              </div>
                              <div className="bg-white/90 border border-slate-200/80 rounded-xl p-2.5">
                                <div className="text-[11px] text-slate-500">Vidro</div>
                                <div className="text-sm font-semibold text-slate-900 mt-0.5">
                                  {isItemWithoutGlass(item)
                                    ? 'Sem vidro'
                                    : item.glassTypeName}
                                </div>
                              </div>
                            </div>

                            {singleItemCommercial && (
                              <div
                                data-commercial-item-price="true"
                                className="px-3.5 py-2.5 rounded-xl bg-white border border-cyan-200/80 flex flex-wrap items-center justify-between gap-2"
                              >
                                <span className="text-xs font-medium text-slate-600">
                                  Investimento deste item (à vista / Pix)
                                </span>
                                <div className="text-right">
                                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                                    {formatCurrencyBRL(singleItemCommercial.totalPrice)}
                                  </span>
                                  {item.quantity > 1 && (
                                    <span className="block text-[10px] font-mono text-slate-500 tabular-nums">
                                      {formatCurrencyBRL(singleItemCommercial.unitPrice)} por unidade
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        <div className="p-3.5 rounded-xl bg-cyan-50/80 border border-[#00A8E8]/30 flex items-start gap-2.5">
                          <ShieldCheck className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                          <div className="text-xs leading-relaxed text-slate-700">
                            <span className="font-bold text-slate-900 block">
                              Selo de Certificação & Garantia
                              {brandName ? ` · ${brandName}` : ''}
                            </span>
                            <span>
                              {certificationSeal ||
                                'Sistema de alto padrão com componentes certificados e garantia técnica Forza Glass.'}
                            </span>
                          </div>
                        </div>

                        {showDistinctGlassBrandBlock && glassBrand && (
                          <div
                            data-glass-brand-block="true"
                            className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <Award className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                              <div className="text-xs leading-relaxed text-slate-700 min-w-0">
                                <span className="font-bold text-slate-900 block">
                                  Selo Técnico do Vidro · {glassBrand.name}
                                </span>
                                <span>
                                  {glassBrand.certificationSeal ||
                                    `Vidro/espelho oficial ${glassBrand.name} com procedência e garantia técnica.`}
                                </span>
                              </div>
                            </div>
                            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 shrink-0 self-start sm:self-center">
                              <BrandMark
                                name={glassBrand.name}
                                logoUrl={glassBrand.logoUrl}
                                size="md"
                              />
                            </div>
                          </div>
                        )}

                        {technicalBullets.length > 0 && (
                          <div className="pt-3 border-t border-cyan-100 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                              Diferenciais Técnicos Inclusos
                            </div>
                            <ul className="space-y-1.5">
                              {technicalBullets.map((bullet, bIdx) => (
                                <li
                                  key={bIdx}
                                  className="flex items-start gap-2 text-sm text-slate-700 leading-snug"
                                >
                                  <CheckCircle2 className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                                  <span>{bullet}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>

                    {curtainUnits.length > 0 && (
                      <div className="md:col-span-12 p-4 sm:p-5 bg-slate-50/70 border-t border-cyan-100 space-y-5">
                        {curtainUnits.map(
                          ({ unit, unitIndex, config, summary, normRec }) => (
                            <div
                              key={`curtain-${unit.id}`}
                              className={
                                curtainUnits.length > 1 && unitIndex > 0
                                  ? 'pt-4 border-t border-slate-200 space-y-3'
                                  : 'space-y-3'
                              }
                            >
                              {curtainUnits.length > 1 && (
                                <div className="text-xs font-bold text-[#0077A8]">
                                  {unit.environmentLabel?.trim() ||
                                    `Unidade ${String(unitIndex + 1).padStart(2, '0')}`}
                                </div>
                              )}
                              {summary && (
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                                  <span className="font-bold text-slate-900">
                                    Detalhamento dos Lados & Folhas:
                                  </span>
                                  {summary.sides.map((s) => {
                                    const est = formatEstimatedSheetDimensions(
                                      s.widthMeters,
                                      s.sheetCount,
                                      unit.heightMeters
                                    );
                                    return (
                                      <span key={s.sideKey} className="font-mono">
                                        {s.label}: {formatMeters(s.widthMeters)} ·{' '}
                                        {s.sheetCount}{' '}
                                        {s.sheetCount === 1 ? 'folha' : 'folhas'} (est.{' '}
                                        {est.dimensionsText})
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                              <Cortina3DPreview
                                config={config}
                                colorName={unit.colorName}
                                compact
                              />
                              {normRec && normRec.status !== 'unverified' && (
                                <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                                  {unit.floorLevel !== null &&
                                    unit.floorLevel !== undefined && (
                                      <span className="text-[11px] text-slate-600 font-medium">
                                        Pavimento informado:{' '}
                                        <strong className="text-slate-800">
                                          {formatFloorLevelLabel(unit.floorLevel)}
                                        </strong>
                                      </span>
                                    )}
                                  <CurtainGlassAlertBadge
                                    audience="client"
                                    recommendation={normRec}
                                    compact
                                  />
                                </div>
                              )}
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </article>
                );
              }

              return (
                <article
                  key={group.groupKey}
                  data-premium-card="false"
                  data-grouped-card={isGroupedMulti ? 'true' : 'false'}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 print-avoid-break"
                >
                  <div className="md:col-span-4 flex flex-col">
                    <ProposalItemGallery
                      item={item}
                      products={products}
                      isPremium={false}
                    />
                  </div>
                  <div className="md:col-span-8 p-5 flex flex-col justify-between gap-3 min-w-0">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-slate-500">
                            Item {String(idx + 1).padStart(2, '0')} · {item.category}
                          </span>
                          {!isGroupedMulti && item.environmentLabel?.trim() && (
                            <span
                              data-item-environment="true"
                              className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700"
                            >
                              {item.environmentLabel.trim()}
                            </span>
                          )}
                          {isGroupedMulti && (
                            <span
                              data-grouped-count-badge="true"
                              className="px-2 py-0.5 rounded-md bg-cyan-50 border border-[#00A8E8]/35 text-[11px] font-semibold text-[#0077A8]"
                            >
                              {group.totalUnits}{' '}
                              {group.totalUnits === 1 ? 'unidade' : 'unidades'} no projeto
                            </span>
                          )}
                        </div>
                        {brandName && (
                          <BrandMark
                            name={brandName}
                            logoUrl={brandLogo}
                            size="sm"
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <h3 className="font-display text-lg font-bold text-slate-900">
                          {item.productName}
                        </h3>
                        {isGroupedMulti && groupCommercialTotal !== null && (
                          <div
                            data-grouped-commercial-total="true"
                            className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-left sm:text-right"
                          >
                            <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#0077A8]">
                              Subtotal ({group.totalUnits} unid.)
                            </span>
                            <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                              {formatCurrencyBRL(groupCommercialTotal)}
                            </span>
                          </div>
                        )}
                      </div>

                      {isGroupedMulti ? (
                        <div
                          data-grouped-units-list="true"
                          className="space-y-2 pt-1"
                        >
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Unidades & Medidas deste Produto ({group.items.length} ambientes)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {group.items.map((unit, uIdx) => {
                              const unitTitle =
                                unit.environmentLabel?.trim() ||
                                `Unidade ${String(uIdx + 1).padStart(2, '0')}`;
                              const unitPriceInfo = commercialPrices
                                ? commercialPrices[unit.id]
                                : undefined;
                              return (
                                <div
                                  key={unit.id}
                                  data-grouped-unit-row="true"
                                  className="p-3 rounded-xl bg-slate-50/80 border border-slate-200 space-y-1"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-[11px] font-mono font-bold text-[#0077A8] tabular-nums">
                                        #{String(uIdx + 1).padStart(2, '0')}
                                      </span>
                                      <span className="text-xs font-bold text-slate-900 truncate">
                                        {unitTitle}
                                      </span>
                                    </div>
                                    {unitPriceInfo && (
                                      <span
                                        data-commercial-item-price="true"
                                        className="font-mono text-xs font-bold text-slate-900 tabular-nums shrink-0"
                                      >
                                        {formatCurrencyBRL(unitPriceInfo.totalPrice)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                                      {formatMeters(unit.widthMeters)} ×{' '}
                                      {formatMeters(unit.heightMeters)}
                                    </span>
                                    {unit.doorSpec && (
                                      <span className="font-semibold text-[#0077A8]">
                                        · {formatDoorSpecSummary(unit.doorSpec)}
                                      </span>
                                    )}
                                    <span>· {unit.quantity} unid.</span>
                                    <span>· {unit.colorName}</span>
                                    <span>
                                      ·{' '}
                                      {isItemWithoutGlass(unit)
                                        ? 'Sem vidro'
                                        : unit.glassTypeName}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <>
                          {item.doorSpec && (
                            <div
                              data-proposal-door-spec="true"
                              className="px-3 py-2 rounded-xl bg-cyan-50/70 border border-[#00A8E8]/30 flex flex-wrap items-center justify-between gap-2"
                            >
                              <span className="text-[11px] font-medium text-[#0077A8]">
                                Especificação da Porta
                              </span>
                              <span className="text-xs font-semibold text-slate-900">
                                {formatDoorSpecSummary(item.doorSpec)}
                              </span>
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                            <div>
                              <div className="text-[11px] text-slate-500">Medidas (L × A)</div>
                              <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                {formatMeters(item.widthMeters)} ×{' '}
                                {formatMeters(item.heightMeters)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-500">Quantidade</div>
                              <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                {item.quantity}{' '}
                                {item.quantity === 1 ? 'unidade' : 'unidades'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-500">Acabamento</div>
                              <div className="text-sm font-semibold text-slate-900">
                                {item.colorName}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-500">Vidro</div>
                              <div className="text-sm font-semibold text-slate-900">
                                {isItemWithoutGlass(item)
                                  ? 'Sem vidro'
                                  : item.glassTypeName}
                              </div>
                            </div>
                          </div>

                          {singleItemCommercial && (
                            <div
                              data-commercial-item-price="true"
                              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                            >
                              <span className="text-xs font-medium text-slate-600">
                                Investimento deste item (à vista / Pix)
                              </span>
                              <div className="text-right">
                                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                  {formatCurrencyBRL(singleItemCommercial.totalPrice)}
                                </span>
                                {item.quantity > 1 && (
                                  <span className="block text-[10px] font-mono text-slate-500 tabular-nums">
                                    {formatCurrencyBRL(singleItemCommercial.unitPrice)} por unidade
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {!isItemWithoutGlass(item) && glassBrand && (
                        <div
                          data-glass-brand-block="true"
                          className="p-3 rounded-xl bg-cyan-50/60 border border-[#00A8E8]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <ShieldCheck className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                            <div className="text-xs leading-relaxed text-slate-700 min-w-0">
                              <span className="font-bold text-slate-900 block">
                                Selo Técnico do Vidro · {glassBrand.name}
                              </span>
                              <span>
                                {glassBrand.certificationSeal ||
                                  `Vidro/espelho oficial ${glassBrand.name} com procedência e garantia técnica.`}
                              </span>
                            </div>
                          </div>
                          <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 shrink-0 self-start sm:self-center">
                            <BrandMark
                              name={glassBrand.name}
                              logoUrl={glassBrand.logoUrl}
                              size="md"
                            />
                          </div>
                        </div>
                      )}

                      {item.technicalDifferentials && (
                        <p className="text-sm text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
                          {item.technicalDifferentials}
                        </p>
                      )}
                    </div>
                  </div>

                  {curtainUnits.length > 0 && (
                    <div className="md:col-span-12 p-4 sm:p-5 bg-slate-50/70 border-t border-slate-100 space-y-5">
                      {curtainUnits.map(
                        ({ unit, unitIndex, config, summary, normRec }) => (
                          <div
                            key={`curtain-${unit.id}`}
                            className={
                              curtainUnits.length > 1 && unitIndex > 0
                                ? 'pt-4 border-t border-slate-200 space-y-3'
                                : 'space-y-3'
                            }
                          >
                            {curtainUnits.length > 1 && (
                              <div className="text-xs font-bold text-[#0077A8]">
                                {unit.environmentLabel?.trim() ||
                                  `Unidade ${String(unitIndex + 1).padStart(2, '0')}`}
                              </div>
                            )}
                            {summary && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                                <span className="font-bold text-slate-900">
                                  Detalhamento dos Lados & Folhas:
                                </span>
                                {summary.sides.map((s) => {
                                  const est = formatEstimatedSheetDimensions(
                                    s.widthMeters,
                                    s.sheetCount,
                                    unit.heightMeters
                                  );
                                  return (
                                    <span key={s.sideKey} className="font-mono">
                                      {s.label}: {formatMeters(s.widthMeters)} ·{' '}
                                      {s.sheetCount}{' '}
                                      {s.sheetCount === 1 ? 'folha' : 'folhas'} (est.{' '}
                                      {est.dimensionsText})
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                            <Cortina3DPreview
                              config={config}
                              colorName={unit.colorName}
                              compact
                            />
                            {normRec && normRec.status !== 'unverified' && (
                              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                                {unit.floorLevel !== null &&
                                  unit.floorLevel !== undefined && (
                                    <span className="text-[11px] text-slate-600 font-medium">
                                      Pavimento informado:{' '}
                                      <strong className="text-slate-800">
                                        {formatFloorLevelLabel(unit.floorLevel)}
                                      </strong>
                                    </span>
                                  )}
                                <CurtainGlassAlertBadge
                                  audience="client"
                                  recommendation={normRec}
                                  compact
                                />
                              </div>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Project Warranties Section (displayed right ABOVE Investment) */}
        {projectWarranties.length > 0 && (
          <section
            data-warranties-section="true"
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4 print-avoid-break"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00A8E8]" />
                <span>Garantias do Projeto</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Coberturas técnicas asseguradas pela Forza Glass após a conclusão da instalação.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {projectWarranties.map((w) => (
                <div
                  key={w.id}
                  data-warranty-card="true"
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 leading-snug">
                        {w.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        {w.description?.trim()
                          ? w.description.trim()
                          : 'Garantia técnica Forza Glass'}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-50 border border-[#00A8E8]/35 text-xs font-mono font-bold text-[#0077A8] shrink-0 tabular-nums">
                    {formatWarrantyDuration(w.duration, w.unit)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Commercial Payment Options (NO internal fees or margins shown!) */}
        <section
          data-investment-section="true"
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 print-avoid-break"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Investimento & Condições de Pagamento
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Valores completos com materiais, fabricação, instalação e garantia Forza Glass.
            </p>
          </div>

          {quote.pricing.paymentSummary?.depositEnabled ? (
            (() => {
              const pay = quote.pricing.paymentSummary!;
              const remOpt12 =
                pay.remainingInstallments.find((o) => o.installments === 12) ??
                pay.remainingInstallments[pay.remainingInstallments.length - 1];
              const isPaid = pay.depositStatus === 'pago';
              return (
                <div data-proposal-deposit-layout="true" className="space-y-4">
                  <div className="p-5 sm:p-6 rounded-2xl bg-[#111827] text-white grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                    <div className="md:col-span-5 space-y-1">
                      <div className="text-xs font-medium text-[#00A8E8]">
                        Valor Total do Projeto (à Vista / Pix)
                      </div>
                      <div className="font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                        {formatCurrencyBRL(quote.pricing.cashPricePix)}
                      </div>
                    </div>

                    <div className="md:col-span-4 border-t md:border-t-0 md:border-l border-slate-700/80 pt-3 md:pt-0 md:pl-5 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <span>
                          Sinal ({pay.depositPercent.toFixed(1).replace('.', ',').replace(',0', '')}%)
                        </span>
                        <span
                          data-proposal-deposit-status="true"
                          className={`text-[11px] font-semibold ${
                            isPaid ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          · {isPaid ? 'Já pago' : 'A pagar na aprovação'}
                        </span>
                      </div>
                      <div
                        data-proposal-deposit-amount="true"
                        className="font-mono text-xl font-bold text-emerald-400 tabular-nums"
                      >
                        {formatCurrencyBRL(pay.depositAmount)}
                      </div>
                      {isPaid && pay.depositPaidDate && (
                        <div className="text-[11px] text-slate-400">
                          {pay.depositPaidDate}
                        </div>
                      )}
                    </div>

                    <div className="md:col-span-3 border-t md:border-t-0 md:border-l border-slate-700/80 pt-3 md:pt-0 md:pl-5 md:text-right space-y-1">
                      <div className="text-xs text-slate-400">Saldo Restante</div>
                      <div
                        data-proposal-remaining-amount="true"
                        className="font-mono text-xl font-bold text-white tabular-nums"
                      >
                        {formatCurrencyBRL(pay.remainingAmount)}
                      </div>
                    </div>
                  </div>

                  {pay.remainingAmount > 0 && pay.allowRemainingAfterInstallation && (
                    <div
                      data-proposal-remaining-after-install="true"
                      className="px-4 py-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-white border border-emerald-200 flex items-center justify-center shrink-0">
                          <Wallet className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-emerald-800">
                            Pagamento Após a Instalação (Saldo Restante)
                          </div>
                          <div className="text-sm font-bold text-slate-900 tabular-nums">
                            {formatCurrencyBRL(pay.remainingAmount)} no Pix / Transferência
                          </div>
                        </div>
                      </div>
                      <div className="text-xs font-mono text-slate-600 sm:text-right tabular-nums">
                        Ou no Débito:{' '}
                        <strong className="text-slate-900">
                          {formatCurrencyBRL(pay.remainingDebitPrice)}
                        </strong>
                      </div>
                    </div>
                  )}

                  {pay.remainingAmount > 0 && pay.allowRemainingInstallments && (
                    <div className="space-y-3">
                      <div className="px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                            <CreditCard className="w-4 h-4 text-[#00A8E8]" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-slate-500">
                              Parcelamento do Saldo Restante no Cartão
                            </div>
                            <div
                              data-credit-12x-summary="true"
                              className="text-sm font-bold text-slate-900 tabular-nums"
                            >
                              {remOpt12
                                ? `Em até ${remOpt12.installments}x de ${formatCurrencyBRL(
                                    remOpt12.installmentValue
                                  )}`
                                : 'Consultar parcelamento'}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          data-installments-toggle="true"
                          aria-expanded={showInstallments}
                          aria-controls="proposal-installments-panel"
                          onClick={() => setShowInstallments((prev) => !prev)}
                          className="no-print inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-center"
                        >
                          <span>
                            {showInstallments ? 'Ocultar parcelas' : 'Ver parcelas'}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                              showInstallments ? 'rotate-180 text-[#00A8E8]' : ''
                            }`}
                          />
                        </button>
                      </div>

                      {showInstallments && (
                        <div
                          id="proposal-installments-panel"
                          data-installments-grid="true"
                          className="pt-1 space-y-2.5"
                        >
                          <div className="text-xs font-semibold text-slate-700">
                            Opções de Parcelamento do Saldo Restante (1x a 12x)
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                            {pay.remainingInstallments.map((opt) => (
                              <div
                                key={opt.installments}
                                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs"
                              >
                                <span className="font-semibold text-slate-800 tabular-nums">
                                  {opt.installments}x
                                </span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {formatCurrencyBRL(opt.installmentValue)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {pay.remainingAmount > 0 &&
                    !pay.allowRemainingAfterInstallation &&
                    !pay.allowRemainingInstallments && (
                      <div className="px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-700">
                        <span>Saldo restante para quitação na entrega/conclusão:</span>
                        <strong className="font-mono text-sm text-slate-900 tabular-nums">
                          {formatCurrencyBRL(pay.remainingAmount)} (Pix) ·{' '}
                          {formatCurrencyBRL(pay.remainingDebitPrice)} (Débito)
                        </strong>
                      </div>
                    )}
                </div>
              );
            })()
          ) : (
            <div className="space-y-4">
              <div className="p-5 sm:p-6 rounded-2xl bg-[#111827] text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#00A8E8]">
                    Condição Especial à Vista (Pix)
                  </div>
                  <div className="font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                    {formatCurrencyBRL(quote.pricing.cashPricePix)}
                  </div>
                </div>
                <div className="sm:text-right border-t sm:border-t-0 sm:border-l border-slate-700/80 pt-3 sm:pt-0 sm:pl-6 space-y-1">
                  <div className="text-xs text-slate-400">
                    Débito na entrega/instalação
                  </div>
                  <div className="font-mono text-lg font-semibold text-white tabular-nums">
                    {formatCurrencyBRL(quote.pricing.debitPrice)}
                  </div>
                </div>
              </div>

              {(() => {
                const opt12 =
                  quote.pricing.installments.find((o) => o.installments === 12) ??
                  quote.pricing.installments[quote.pricing.installments.length - 1];
                return (
                  <div className="space-y-3">
                    <div className="px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4 text-[#00A8E8]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500">
                            Parcelamento no Cartão de Crédito
                          </div>
                          <div
                            data-credit-12x-summary="true"
                            className="text-sm font-bold text-slate-900 tabular-nums"
                          >
                            {opt12
                              ? `Em até ${opt12.installments}x de ${formatCurrencyBRL(
                                  opt12.installmentValue
                                )}`
                              : 'Consultar parcelamento'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-installments-toggle="true"
                        aria-expanded={showInstallments}
                        aria-controls="proposal-installments-panel"
                        onClick={() => setShowInstallments((prev) => !prev)}
                        className="no-print inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-center"
                      >
                        <span>
                          {showInstallments ? 'Ocultar parcelas' : 'Ver parcelas'}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                            showInstallments ? 'rotate-180 text-[#00A8E8]' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {showInstallments && (
                      <div
                        id="proposal-installments-panel"
                        data-installments-grid="true"
                        className="pt-1 space-y-2.5"
                      >
                        <div className="text-xs font-semibold text-slate-700">
                          Todas as Opções no Cartão de Crédito (1x a 12x)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {quote.pricing.installments.map((opt) => (
                            <div
                              key={opt.installments}
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs"
                            >
                              <span className="font-semibold text-slate-800 tabular-nums">
                                {opt.installments}x
                              </span>
                              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                {formatCurrencyBRL(opt.installmentValue)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {!isAlreadyApproved && (
            <div className="no-print pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-600 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Ao aprovar, você recebe um protocolo imediato para agendar a conferência técnica final no WhatsApp.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHapticFeedback('light');
                  setShowApprovalModal(true);
                }}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Aprovar Orçamento Agora</span>
              </button>
            </div>
          )}
        </section>

        {/* Institutional Section: Nossa História, Seu Projeto */}
        <section
          data-institutional-section="true"
          className="bg-white border border-slate-200 rounded-2xl overflow-hidden print-avoid-break"
        >
          <div className="p-6 sm:p-9 space-y-7">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-slate-100">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#00A8E8]">
                  Por que escolher a {settings.companyName}?
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Nossa História, Seu Projeto
                </h2>
                <p className="text-xs text-slate-500">
                  {settings.slogan}
                </p>
              </div>

              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-instagram-cta="true"
                  className="no-print group inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-pink-300 hover:shadow-sm hover:-translate-y-0.5 transition-all duration-200 self-start md:self-auto"
                >
                  <InstagramColorIcon className="w-6 h-6 shrink-0 transition-transform duration-200 group-hover:scale-105" />
                  <div className="text-left leading-tight">
                    <span className="block text-xs font-bold text-slate-900">
                      Conheça nosso Instagram
                    </span>
                    <span className="block text-[11px] font-medium text-slate-500 group-hover:text-pink-600 transition-colors">
                      Obras reais · {extractInstagramHandle(settings.instagramUrl)}
                    </span>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-pink-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                </a>
              )}
            </div>

            {(() => {
              const rawStory = (settings.institutionalStory || '').trim();
              const splitParagraphs = rawStory.includes('\n')
                ? rawStory
                    .split(/\n+/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                : (() => {
                    const commaIdx = rawStory.indexOf(', evoluímos');
                    if (commaIdx > 15) {
                      return [
                        `${rawStory.slice(0, commaIdx)}.`,
                        `Na Forza Glass${rawStory.slice(commaIdx + ', evoluímos'.length)}`,
                      ];
                    }
                    return rawStory ? [rawStory] : [];
                  })();

              const paragraphs =
                splitParagraphs.length > 1 &&
                /^nossa hist[oó]ria,?\s*seu projeto\.?$/i.test(splitParagraphs[0])
                  ? splitParagraphs.slice(1)
                  : splitParagraphs;

              return (
                <div className="space-y-4 max-w-[70ch]">
                  {paragraphs.map((paragraph, pIdx) => (
                    <p
                      key={pIdx}
                      className={
                        pIdx === 0
                          ? 'text-base sm:text-[17px] font-medium text-slate-900 leading-relaxed'
                          : 'text-[15px] text-slate-600 leading-[1.75]'
                      }
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              );
            })()}

            <div className="pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#0077A8]">
                  Desde 2015 · Tradição Familiar
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Origem na Serralheria Pai e Filho com acompanhamento próximo em cada etapa da obra.
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#0077A8]">
                  Acabamento Técnico
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Medição milimétrica, vedação reforçada e execução limpa dentro do prazo combinado.
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#0077A8]">
                  Marcas Certificadas
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Parceria oficial com sistemas e vidros temperados de referência nacional.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Client Feedback Module */}
        <section
          data-client-feedback-section="true"
          className="no-print bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
        >
          <div className="lg:col-span-5 bg-[#111827] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="text-xs font-semibold text-[#00A8E8]">
                Canal Direto · {settings.companyName}
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight leading-snug max-w-md">
                Elogios, sugestões ou ideias para o seu projeto?
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Sua opinião nos ajuda a entregar um acabamento ainda mais próximo do que você imaginou. Cada recado chega direto para nossa equipe técnica.
              </p>

              <div className="pt-2 space-y-2">
                <div className="text-xs font-medium text-slate-300">
                  Como está sendo sua experiência até aqui?
                </div>
                <div
                  role="group"
                  aria-label="Avaliação de 1 a 5 estrelas"
                  className="flex items-center gap-1.5"
                >
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= feedbackRating;
                    return (
                      <button
                        key={star}
                        type="button"
                        data-feedback-star={star}
                        onClick={() => {
                          triggerHapticFeedback('light');
                          setFeedbackRating(star);
                        }}
                        aria-label={`Avaliar com ${star} ${
                          star === 1 ? 'estrela' : 'estrelas'
                        }`}
                        aria-pressed={feedbackRating === star}
                        className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-400/15 border-amber-400/50 text-amber-300 hover:scale-105'
                            : 'bg-slate-800/70 border-slate-700 text-slate-500 hover:text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <Star
                          className={`w-5 h-5 ${
                            active ? 'fill-amber-400 text-amber-400' : ''
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <div
                  data-feedback-rating-label="true"
                  className="text-xs font-medium text-[#00A8E8] tabular-nums"
                >
                  {feedbackRating}/5 · {FEEDBACK_RATING_LABELS[feedbackRating]}
                </div>
              </div>
            </div>

            {existingFeedbacks.length > 0 && (
              <div
                data-feedback-history="true"
                className="pt-4 border-t border-slate-800 space-y-2.5"
              >
                <div className="text-xs font-semibold text-slate-300">
                  Mensagens enviadas neste orçamento ({existingFeedbacks.length})
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {existingFeedbacks.slice(0, 4).map((fb) => (
                    <div
                      key={fb.id}
                      data-feedback-history-item={fb.id}
                      className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="font-semibold text-white truncate">
                          {fb.authorName || quote.clientName} ·{' '}
                          <span className="text-[#00A8E8]">
                            {FEEDBACK_CATEGORY_LABELS[fb.category]}
                          </span>
                        </span>
                        <span className="font-mono text-amber-300 shrink-0 tabular-nums">
                          {fb.rating}/5 ★
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {fb.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <form onSubmit={handleFeedbackSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Escolha o assunto da mensagem
                </span>
                <div
                  role="radiogroup"
                  aria-label="Tipo de feedback"
                  className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200"
                >
                  {(
                    [
                      {
                        value: 'elogio',
                        label: 'Elogio',
                        icon: <Heart className="w-3.5 h-3.5" />,
                      },
                      {
                        value: 'sugestao',
                        label: 'Sugestão',
                        icon: <Lightbulb className="w-3.5 h-3.5" />,
                      },
                      {
                        value: 'duvida',
                        label: 'Dúvida',
                        icon: <MessageSquare className="w-3.5 h-3.5" />,
                      },
                    ] as const
                  ).map((opt) => {
                    const isSelected = feedbackCategory === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-feedback-category={opt.value}
                        onClick={() => {
                          triggerHapticFeedback('light');
                          setFeedbackCategory(opt.value);
                        }}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span className={isSelected ? 'text-[#00A8E8]' : 'text-slate-400'}>
                          {opt.icon}
                        </span>
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500">
                  Toque para começar rápido (opcional):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {FEEDBACK_PROMPTS[feedbackCategory].map((promptText, pIdx) => (
                    <button
                      key={`${feedbackCategory}-${pIdx}`}
                      type="button"
                      data-feedback-prompt={pIdx}
                      onClick={() => {
                        triggerHapticFeedback('light');
                        setFeedbackError('');
                        setFeedbackMessage((prev) =>
                          prev.trim().length > 0
                            ? `${prev.trim()} ${promptText}`
                            : promptText
                        );
                        requestAnimationFrame(() => {
                          feedbackTextareaRef.current?.focus();
                        });
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-cyan-50/50 hover:border-[#00A8E8]/60 text-left text-[11px] leading-snug text-slate-700 transition-colors cursor-pointer"
                    >
                      {promptText}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="proposal-feedback-author"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Seu nome
                  </label>
                  <input
                    id="proposal-feedback-author"
                    type="text"
                    value={feedbackAuthor}
                    onChange={(e) => setFeedbackAuthor(e.target.value)}
                    placeholder="Como prefere ser chamado"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                </div>
                <div className="sm:col-span-7 flex items-end justify-between sm:justify-end">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {feedbackMessage.length}/500 caracteres
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="proposal-feedback-message"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Escreva seu elogio, sugestão ou recado *
                </label>
                <textarea
                  ref={feedbackTextareaRef}
                  id="proposal-feedback-message"
                  rows={3}
                  maxLength={500}
                  value={feedbackMessage}
                  onChange={(e) => {
                    setFeedbackError('');
                    setFeedbackMessage(e.target.value);
                  }}
                  placeholder={
                    feedbackCategory === 'elogio'
                      ? 'Conte o que você mais gostou no atendimento ou na proposta...'
                      : feedbackCategory === 'sugestao'
                      ? 'Compartilhe uma sugestão para deixarmos o projeto perfeito para você...'
                      : 'Escreva sua dúvida sobre medidas, prazos ou instalação...'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8] resize-y"
                />
              </div>

              {feedbackError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
                >
                  {feedbackError}
                </p>
              )}

              {lastSubmittedFeedback && (
                <div
                  data-feedback-success-banner="true"
                  className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block">
                        Mensagem enviada para a {settings.companyName}!
                      </strong>
                      <span className="text-emerald-800">
                        Obrigado pelo seu retorno. Nossa equipe já consegue visualizar seu comentário.
                      </span>
                    </div>
                  </div>
                  <a
                    href={buildClientFeedbackWhatsAppUrl(
                      quote,
                      lastSubmittedFeedback,
                      settings
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-feedback-whatsapp-link="true"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-300 hover:border-emerald-500 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Enviar também no WhatsApp</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-500">
                  Atendimento oficial Forza Glass · Resposta rápida
                </span>
                <button
                  id="proposal-feedback-submit"
                  type="submit"
                  disabled={feedbackSubmitting}
                  className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[46px] rounded-xl text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap ${
                    activeFeedbackKey === 'client-feedback-sent'
                      ? 'bg-emerald-600'
                      : 'bg-[#00A8E8] hover:bg-[#0284C7]'
                  }`}
                >
                  {feedbackSubmitting ? (
                    <span>Enviando...</span>
                  ) : activeFeedbackKey === 'client-feedback-sent' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Mensagem Recebida!</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Enviar para a Forza Glass</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </section>
      </main>

      {/* Approval Modal with CPF/CNPJ */}
      {showApprovalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="approve-modal-title"
          className="no-print fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3
              id="approve-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Confirmar Aprovação da Proposta
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Informe seu <strong>CPF ou CNPJ</strong> para registrar a aprovação do orçamento{' '}
              <span className="font-mono font-semibold">{quote.quoteNumber}</span>.
            </p>

            <form onSubmit={handleConfirmApproval} className="space-y-4">
              <div>
                <label
                  htmlFor="client-doc-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  CPF ou CNPJ *
                </label>
                <input
                  id="client-doc-input"
                  type="text"
                  required
                  autoFocus
                  value={documentInput}
                  onChange={(e) => {
                    setDocError('');
                    setDocumentInput(formatCpfCnpj(e.target.value));
                  }}
                  placeholder="000.000.000-00 ou 00.000.000/0001-00"
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {docError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                >
                  {docError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApprovalModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{submitting ? 'Enviando...' : 'Confirmar Aprovação'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
