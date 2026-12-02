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
