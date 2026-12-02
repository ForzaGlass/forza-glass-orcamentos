import React, { useState } from 'react';
import {
  Printer,
  CheckCircle2,
  ShieldCheck,
  Award,
  Instagram,
  Phone,
  MapPin,
  Calendar,
  ArrowLeft,
  Images,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CreditCard,
} from 'lucide-react';
import type {
  CatalogProduct,
  ForzaSettings,
  GlassType,
  PartnerBrand,
  Quote,
  QuoteItem,
} from '../types/forza';
import {
  formatCpfCnpj,
  formatCurrencyBRL,
  formatMeters,
  isPremiumPartnerBrand,
  parseTechnicalBullets,
  resolveItemGalleryPhotos,
  resolveItemGlassBrand,
  validateCpfOrCnpj,
} from '../utils/calculations';
import { formatDateBR } from '../utils/whatsapp';
import { BrandMark, ForzaLogo, ProductImage } from './BrandVisuals';
import { Cortina3DPreview } from './Cortina3DPreview';

interface PublicProposalProps {
  quote: Quote;
  settings: ForzaSettings;
  brands: PartnerBrand[];
  glassTypes?: GlassType[];
  products?: CatalogProduct[];
  isAdminPreview?: boolean;
  onExitPreview?: () => void;
  onApproveQuote: (documentNumber: string) => Promise<void>;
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
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const safeIdx = activeIdx < photos.length ? activeIdx : 0;
  const activePhoto = photos[safeIdx];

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

  const has3D =
    item.category === 'Cortina de Vidro' &&
    item.curtainSegments &&
    item.curtainSegments.length > 0;

  if (photos.length === 0 && !has3D) {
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
      className={`flex flex-col h-full justify-between ${
        isPremium
          ? 'bg-slate-50/70 border-b md:border-b-0 md:border-r border-cyan-100'
          : 'bg-slate-50/70 border-b md:border-b-0 md:border-r border-slate-100'
      }`}
    >
      {photos.length > 0 && (
        <div className="relative flex-1 min-h-[200px] overflow-hidden group">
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
                  ? 'w-full h-56 sm:h-64 md:h-full min-h-[220px]'
                  : 'w-full h-48 md:h-full min-h-[175px]'
              }
            />
          </button>

          {photos.length > 1 && (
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
        </div>
      )}

      {has3D && item.curtainSegments && (
        <div className="p-3 bg-white border-t border-cyan-100">
          <Cortina3DPreview
            shape={item.curtainShape ?? 'reta'}
            heightMeters={item.heightMeters}
            segments={item.curtainSegments}
            compact
          />
        </div>
      )}

      {photos.length > 1 && (
        <div
          data-detail-gallery="true"
          className={`p-3 bg-white border-t ${
            isPremium ? 'border-cyan-100' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Images className="w-3.5 h-3.5 text-[#00A8E8]" />
              <span>Galeria Técnica ({photos.length} fotos)</span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {photos.map((photo, pIdx) => {
              const isSelected = pIdx === safeIdx;
              const shortLabel = pIdx === 0 ? 'Principal' : `Detalhe ${pIdx}`;
              return (
                <button
                  key={`${photo.url}-${pIdx}`}
                  type="button"
                  onClick={() => setActiveIdx(pIdx)}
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
          </div>
        </div>
      )}

      {lightboxIdx !== null && photos[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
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
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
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
                    className="absolute left-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx + 1) % photos.length)
                    }
                    className="absolute right-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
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
}) => {
    const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [documentInput, setDocumentInput] = useState(quote.clientDocument || '');
  const [docError, setDocError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showAllInstallments, setShowAllInstallments] = useState(false);

  const hasOlgacolorGlassCurtain = quote.items.some(
    (item) =>
      item.category === 'Cortina de Vidro' &&
      item.brandName.trim().toLowerCase().includes('olgacolor')
  );

  const olgacolorBrand = brands.find((b) =>
    b.name.trim().toLowerCase().includes('olgacolor')
  );

  const warranties =
    quote.warranties ?? quote.internalCosts?.warranties ?? [];

  const maxInstallment =
    quote.pricing.installments[quote.pricing.installments.length - 1];

  const handlePrintPdf = () => {
    window.print();
  };

  const handleConfirmApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocError('');
    if (!validateCpfOrCnpj(documentInput)) {
      setDocError('Informe um CPF ou CNPJ válido para confirmar a aprovação.');
      return;
    }
    setSubmitting(true);
    try {
      await onApproveQuote(formatCpfCnpj(documentInput));
      setShowApprovalModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const isAlreadyApproved =
    quote.status === 'Aguardando Confirmação' || quote.status === 'Obra Fechada';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 overflow-x-hidden">
      <div className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0 max-w-full">
            {isAdminPreview && onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#00A8E8] cursor-pointer shrink-0"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:border-slate-400 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span className="sm:hidden">PDF</span>
              <span className="hidden sm:inline">Baixar PDF / Imprimir</span>
            </button>

            {!isAlreadyApproved && (
              <button
                type="button"
                onClick={() => setShowApprovalModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Aprovar Orçamento Agora</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        <header className="bg-[#111827] text-white rounded-2xl p-6 sm:p-8 print-avoid-break">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
            <div className="space-y-4">
              <ForzaLogo
                logoUrl={settings.logoUrl}
                companyName={settings.companyName}
                slogan={settings.slogan}
                variant="dark"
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
            </div>
          </div>

          {isAlreadyApproved && (
            <div className="mt-6 p-4 rounded-xl bg-emerald-950/70 border border-emerald-700/60 flex items-center gap-3 text-sm text-emerald-100">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <span className="font-semibold">
                  {quote.status === 'Obra Fechada'
                    ? 'Proposta Confirmada — Obra Fechada!'
                    : 'Proposta Aprovada — Aguardando Confirmação da Equipe'}
                </span>
                {quote.clientDocument && (
                  <span className="block text-xs text-emerald-300 font-mono mt-0.5">
                    Documento informado: {quote.clientDocument}
                  </span>
                )}
              </div>
            </div>
          )}
        </header>

        <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 print-avoid-break">
          <span>
            Condições comerciais e prazos garantidos até{' '}
            <strong className="text-slate-900">{formatDateBR(quote.validUntil)}</strong>.
          </span>
          {quote.notes && (
            <span className="text-slate-500">Obs.: {quote.notes}</span>
          )}
        </div>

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
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Especificações Técnicas do Projeto
          </h2>

          <div className="space-y-5">
            {quote.items.map((item, idx) => {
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

              return (
                <article
                  key={item.id}
                  className={
                    isPremium
                      ? 'bg-gradient-to-br from-white via-white to-cyan-50/40 border-2 border-[#00A8E8] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-sm print-avoid-break'
                      : 'bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 print-avoid-break'
                  }
                >
                  <div className={isPremium ? 'md:col-span-6 flex flex-col' : 'md:col-span-4 flex flex-col'}>
                    <ProposalItemGallery
                      item={item}
                      products={products}
                      isPremium={isPremium}
                    />
                  </div>
                  <div className={isPremium ? 'md:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-5' : 'md:col-span-8 p-5 flex flex-col justify-between gap-3'}>
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {isPremium && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-50 border border-[#00A8E8]/40 text-[11px] font-bold uppercase tracking-wider text-[#0077A8]">
                              <Award className="w-3.5 h-3.5 text-[#00A8E8]" />
                              Linha Premium
                            </span>
                          )}
                          <span className="text-xs font-medium text-slate-500">
                            Item {String(idx + 1).padStart(2, '0')} · {item.category}
                          </span>
                        </div>
                        {brandName && (
                          <BrandMark
                            name={brandName}
                            logoUrl={brandLogo}
                            size={isPremium ? 'lg' : 'sm'}
                          />
                        )}
                      </div>

                      <h3 className="font-display text-xl font-bold text-slate-900">
                        {item.productName}
                      </h3>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                          <div className="text-[11px] text-slate-500">Medidas (L × A)</div>
                          <div className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                            {formatMeters(item.widthMeters)} × {formatMeters(item.heightMeters)}
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                          <div className="text-[11px] text-slate-500">Quantidade</div>
                          <div className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                            {item.quantity} {item.quantity === 1 ? 'unidade' : 'unidades'}
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                          <div className="text-[11px] text-slate-500">Acabamento</div>
                          <div className="text-sm font-semibold text-slate-900 mt-0.5">
                            {item.colorName}
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                          <div className="text-[11px] text-slate-500">Vidro</div>
                          <div className="text-sm font-semibold text-slate-900 mt-0.5">
                            {item.glassTypeName}
                          </div>
                        </div>
                      </div>

                      {isPremium && (
                        <div className="p-3 rounded-xl bg-cyan-50/80 border border-[#00A8E8]/30 flex items-start gap-2.5">
                          <ShieldCheck className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                          <div className="text-xs text-slate-700">
                            <span className="font-bold text-slate-900 block">
                              Selo de Certificação & Garantia{brandName ? ` · ${brandName}` : ''}
                            </span>
                            <span>
                              {certificationSeal ||
                                'Sistema de alto padrão com componentes certificados e garantia técnica Forza Glass.'}
                            </span>
                          </div>
                        </div>
                      )}

                      {showDistinctGlassBrandBlock && glassBrand && (
                        <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-3">
                          <div className="text-xs text-slate-700">
                            <span className="font-bold text-slate-900 block">
                              Vidro Oficial · {glassBrand.name}
                            </span>
                            <span>{glassBrand.certificationSeal}</span>
                          </div>
                          <BrandMark name={glassBrand.name} logoUrl={glassBrand.logoUrl} size="md" />
                        </div>
                      )}

                      {technicalBullets.length > 0 && (
                        <ul className="space-y-1 pt-2 border-t border-slate-100">
                          {technicalBullets.map((bullet, bIdx) => (
                            <li key={bIdx} className="flex items-start gap-2 text-xs text-slate-700">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#00A8E8] shrink-0 mt-0.5" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {warranties.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4 print-avoid-break">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Garantias Contratuais do Projeto
                </h2>
                <p className="text-xs text-slate-500">
                  Cobertura oficial Forza Glass e fabricantes homologados
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {warranties.map((w) => (
                <div
                  key={w.id}
                  className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {w.title}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono text-xs font-bold shrink-0">
                        {w.duration} {w.unit}
                      </span>
                    </div>
                    {w.description && (
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {w.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 print-avoid-break">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Investimento & Condições
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Valores completos com materiais, fabricação, instalação e garantia Forza Glass.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">

