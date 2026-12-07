import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  Check,
  Edit3,
  ShieldCheck,
  Scissors,
  Layers,
  Palette,
  Award,
  Search,
  Paintbrush,
  Images,
  X,
  Video,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  type CatalogProduct,
  type FinishColor,
  type GlassType,
  type LeftoverStockItem,
  type PartnerBrand,
  type ProductCategory,
} from '../types/forza';
import {
  formatCurrencyBRL,
  formatMeters,
  isPremiumPartnerBrand,
  normalizeVideoUrl,
  parseVideoSource,
} from '../utils/calculations';
import { filterCatalogProducts, filterGlassTypes } from '../utils/search';
import { uploadImageAsset, uploadVideoAsset } from '../services/supabaseClient';
import { triggerHapticFeedback, useActionFeedback } from '../utils/haptics';
import { ConfirmDeleteModal, useDeleteConfirmation } from './ConfirmDeleteModal';
import { BrandMark, ProductImage } from './BrandVisuals';
import { SearchableSelect } from './SearchableSelect';

interface CatalogLeftoversProps {
  brands: PartnerBrand[];
  products: CatalogProduct[];
  glassTypes: GlassType[];
  finishColors: FinishColor[];
  leftovers: LeftoverStockItem[];
  onSaveBrand: (brand: PartnerBrand) => void;
  onDeleteBrand: (id: string) => void;
  onSaveProduct: (product: CatalogProduct) => void;
  onDeleteProduct: (id: string) => void;
  onSaveGlassType: (glass: GlassType) => void;
  onDeleteGlassType: (id: string) => void;
  onSaveFinishColor: (color: FinishColor) => void;
  onDeleteFinishColor: (id: string) => void;
  onSaveLeftover: (leftover: LeftoverStockItem) => void;
  onDeleteLeftover: (id: string) => void;
}

type CatalogTab = 'products' | 'brands' | 'glass_colors' | 'leftovers';

export const CatalogLeftovers: React.FC<CatalogLeftoversProps> = ({
  brands,
  products,
  glassTypes,
  finishColors,
  leftovers,
  onSaveBrand,
  onDeleteBrand,
  onSaveProduct,
  onDeleteProduct,
  onSaveGlassType,
  onDeleteGlassType,
  onSaveFinishColor,
  onDeleteFinishColor,
  onSaveLeftover,
  onDeleteLeftover,
}) => {
  const [activeTab, setActiveTab] = useState<CatalogTab>('products');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(950);
  const {
    pulsingKey: pulsingDeleteKey,
    pending: pendingDelete,
    requestDelete,
    cancelDelete,
    clearPending: clearPendingDelete,
  } = useDeleteConfirmation<{
    kind: 'product' | 'brand' | 'glass' | 'color' | 'leftover';
    id: string;
  }>();

  // Brand form state
  const [editingBrand, setEditingBrand] = useState<PartnerBrand | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [brandSeal, setBrandSeal] = useState('');

  // Product form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Cortina de Vidro');
  const [prodBrandId, setProdBrandId] = useState<string>('');
  const [prodPhoto, setProdPhoto] = useState('');
  const [prodDetailPhotos, setProdDetailPhotos] = useState<string[]>(['', '']);
  const [prodVideo, setProdVideo] = useState('');
  const [prodVideoError, setProdVideoError] = useState('');
  const [prodDiff, setProdDiff] = useState('');
  const [prodAllow3m, setProdAllow3m] = useState(true);
  const [prodCost3m, setProdCost3m] = useState('250');
  const [prodAllow6m, setProdAllow6m] = useState(true);
  const [prodCost6m, setProdCost6m] = useState('460');
  const [prodIsRawUnpainted, setProdIsRawUnpainted] = useState(false);
  const [prodIsPremium, setProdIsPremium] = useState(false);

  // Search filters
  const [productSearch, setProductSearch] = useState('');
  const [glassSearch, setGlassSearch] = useState('');

  // Glass form state
  const [glassName, setGlassName] = useState('');
  const [glassThickness, setGlassThickness] = useState('8');
  const [glassPrice, setGlassPrice] = useState('');
  const [glassBrandId, setGlassBrandId] = useState('');

  // Color form state
  const [colorName, setColorName] = useState('');
  const [colorHex, setColorHex] = useState('#18181B');

  // Leftover form state
  const [leftProductId, setLeftProductId] = useState<string>(products[0]?.id ?? '');
  const [leftCustomProduct, setLeftCustomProduct] = useState('');
  const [leftBrandName, setLeftBrandName] = useState('');
  const [leftColorName, setLeftColorName] = useState(finishColors[0]?.name ?? 'Preto Fosco');
  const [leftLength, setLeftLength] = useState('');

  const resetBrandForm = () => {
    setEditingBrand(null);
    setBrandName('');
    setBrandLogo('');
    setBrandSeal('');
  };

  const handleEditBrand = (b: PartnerBrand) => {
    setEditingBrand(b);
    setBrandName(b.name);
    setBrandLogo(b.logoUrl);
    setBrandSeal(b.certificationSeal);
  };

  const handleSaveBrandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    onSaveBrand({
      id: editingBrand?.id ?? `brand-${Date.now()}`,
      name: brandName.trim(),
      logoUrl: brandLogo,
      certificationSeal: brandSeal.trim(),
    });
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('save-brand');
    resetBrandForm();
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProdName('');
    setProdCategory('Cortina de Vidro');
    setProdBrandId('');
    setProdPhoto('');
    setProdDetailPhotos(['', '']);
    setProdVideo('');
    setProdVideoError('');
    setProdDiff('');
    setProdAllow3m(true);
    setProdCost3m('250');
    setProdAllow6m(true);
    setProdCost6m('460');
    setProdIsRawUnpainted(false);
    setProdIsPremium(false);
  };

  const handleEditProduct = (p: CatalogProduct) => {
    const matchedBrand = brands.find((b) => b.id === p.brandId);
    const details = (p.detailPhotos ?? []).filter(Boolean).slice(0, 2);
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdBrandId(p.brandId ?? '');
    setProdPhoto(p.photoUrl);
    setProdDetailPhotos([details[0] ?? '', details[1] ?? '']);
    setProdVideo(p.videoUrl ?? '');
    setProdVideoError('');
    setProdDiff(p.technicalDifferentials);
    setProdAllow3m(p.allow3m);
    setProdCost3m(String(p.cost3m));
    setProdAllow6m(p.allow6m);
    setProdCost6m(String(p.cost6m));
    setProdIsRawUnpainted(Boolean(p.isRawUnpainted));
    setProdIsPremium(p.isPremium ?? isPremiumPartnerBrand(matchedBrand?.name));
  };

  const handleSaveProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    onSaveProduct({
      id: editingProductId ?? `prod-${Date.now()}`,
      name: prodName.trim(),
      category: prodCategory,
      brandId: prodBrandId || null,
      photoUrl: prodPhoto,
      detailPhotos: prodDetailPhotos.map((u) => u.trim()).filter(Boolean).slice(0, 2),
      videoUrl: normalizeVideoUrl(prodVideo) || undefined,
      technicalDifferentials: prodDiff.trim(),
      allow3m: prodAllow3m,
      cost3m: Math.max(0, Number(prodCost3m) || 0),
      allow6m: prodAllow6m,
      cost6m: Math.max(0, Number(prodCost6m) || 0),
      isRawUnpainted: prodIsRawUnpainted,
      isPremium: prodIsPremium,
    });
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('save-product');
    resetProductForm();
  };

  const setDetailPhotoSlot = (slotIdx: 0 | 1, url: string) => {
    setProdDetailPhotos((prev) => {
      const next = [prev[0] ?? '', prev[1] ?? ''];
      next[slotIdx] = url;
      return next;
    });
  };

  const handleImageUpload = async (
    file: File | undefined,
    folder: 'brands' | 'products',
    onUrl: (url: string) => void,
    uploadKey: string = folder
  ) => {
    if (!file) return;
    setUploadingKey(uploadKey);
    try {
      const url = await uploadImageAsset(file, folder);
      onUrl(url);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleProductVideoUpload = async (file?: File) => {
    if (!file) return;
    setProdVideoError('');
    setUploadingKey('products-video');
    try {
      const url = await uploadVideoAsset(file, 'products');
      setProdVideo(url);
      triggerHapticFeedback('confirm');
    } catch (err) {
      setProdVideoError(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar o vídeo.'
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleAddGlass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!glassName.trim()) return;
    onSaveGlassType({
      id: `glass-${Date.now()}`,
      name: glassName.trim(),
      thicknessMm: Math.max(1, Number(glassThickness) || 8),
      pricePerM2: Math.max(0, Number(glassPrice) || 0),
      brandId: glassBrandId || null,
    });
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('add-glass');
    setGlassName('');
    setGlassPrice('');
    setGlassBrandId('');
  };

  const handleAddColor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!colorName.trim()) return;
    onSaveFinishColor({
      id: `col-${Date.now()}`,
      name: colorName.trim(),
      hexCode: colorHex,
    });
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('add-color');
    setColorName('');
  };

  const handleConfirmPendingDelete = () => {
    if (!pendingDelete) return;
    switch (pendingDelete.payload.kind) {
      case 'product':
        onDeleteProduct(pendingDelete.payload.id);
        break;
      case 'brand':
        onDeleteBrand(pendingDelete.payload.id);
        break;
      case 'glass':
        onDeleteGlassType(pendingDelete.payload.id);
        break;
      case 'color':
        onDeleteFinishColor(pendingDelete.payload.id);
        break;
      case 'leftover':
        onDeleteLeftover(pendingDelete.payload.id);
        break;
    }
    triggerHapticFeedback('light');
    clearPendingDelete();
  };

  const handleAddLeftover = (e: React.FormEvent) => {
    e.preventDefault();
    const len = Number(leftLength.replace(',', '.'));
    if (!Number.isFinite(len) || len <= 0) return;
    const selectedProd = products.find((p) => p.id === leftProductId);
    const selectedBrand = brands.find((b) => b.id === selectedProd?.brandId);

    const productName = selectedProd ? selectedProd.name : leftCustomProduct.trim();
    if (!productName) return;
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('add-leftover');

    onSaveLeftover({
      id: `left-${Date.now()}`,
      productId: selectedProd ? selectedProd.id : null,
      productName,
      brandName: selectedProd ? selectedBrand?.name ?? '' : leftBrandName.trim(),
      colorName: leftColorName.trim() || 'Padrão',
      lengthMeters: Math.round(len * 100) / 100,
      sourceQuoteId: null,
      createdAt: new Date().toISOString(),
    });
    setLeftLength('');
    setLeftCustomProduct('');
  };

  const filteredProducts = filterCatalogProducts(products, brands, productSearch);
  const filteredGlasses = filterGlassTypes(glassTypes, glassSearch, brands);

  const leftoverProductOptions = [
    ...products.map((p) => {
      const br = brands.find((b) => b.id === p.brandId);
      return {
        value: p.id,
        label: p.name,
        subtitle: [p.category, br?.name].filter(Boolean).join(' · '),
        badge: p.isRawUnpainted ? 'Cru / Sem Pintura' : undefined,
        searchText: [
          p.name,
          p.category,
          br?.name ?? '',
          p.isRawUnpainted ? 'cru sem pintura' : '',
        ].join(' '),
      };
    }),
    {
      value: '',
      label: 'Outro (digitar manualmente)',
      subtitle: 'Perfil ou kit avulso fora do catálogo',
      searchText: 'outro manual personalizado',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Catálogo & Estoque de Sobras
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Produtos, marcas parceiras, tabela de vidros/cores e reaproveitamento de varas.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Seções do Catálogo"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl self-start"
        >
          {[
            { id: 'products', label: 'Produtos / Kits' },
            { id: 'brands', label: 'Marcas Parceiras' },
            { id: 'glass_colors', label: 'Vidros e Cores' },
            { id: 'leftovers', label: `Sobras (${leftovers.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id as CatalogTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: PRODUTOS / KITS */}
      {activeTab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProductSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {editingProductId ? 'Editar Produto / Kit' : 'Cadastrar Produto / Kit'}
              </h2>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Produto ou Kit
                </label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Ex: Cortina de Vidro Sistema Europeu"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Categoria
                </label>
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Marca Parceira
                </label>
                <select
                  value={prodBrandId}
                  onChange={(e) => {
                    const nextBrandId = e.target.value;
                    setProdBrandId(nextBrandId);
                    const chosenBrand = brands.find((b) => b.id === nextBrandId);
                    setProdIsPremium(isPremiumPartnerBrand(chosenBrand?.name));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                >
                  <option value="">Sem Marca</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-slate-700">
                  Fotos do Produto (até 3 fotos)
                </label>
                <span className="text-[11px] text-slate-500">
                  1 Principal + 2 Detalhes Técnicos
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Slot 1: Main Installed Photo */}
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-800">
                      Foto Principal
                    </span>
                    {prodPhoto && (
                      <button
                        type="button"
                        onClick={() => setProdPhoto('')}
                        aria-label="Remover foto principal"
                        className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {prodPhoto ? (
                    <div className="rounded-lg overflow-hidden border border-slate-200 h-20 bg-white">
                      <ProductImage
                        src={prodPhoto}
                        alt={prodName || 'Foto principal'}
                        className="w-full h-full"
                      />
                    </div>
                  ) : (
                    <div className="h-20 rounded-lg border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-[10px] text-slate-400 text-center px-2">
                      <span>Produto instalado</span>
                    </div>
                  )}
                  <label className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-[11px] font-medium text-slate-700 cursor-pointer">
                    <Upload className="w-3 h-3 text-[#00A8E8] shrink-0" />
                    <span>
                      {uploadingKey === 'products-main'
                        ? 'Enviando...'
                        : prodPhoto
                        ? 'Trocar'
                        : 'Enviar'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      aria-label="Upload Foto Principal"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleImageUpload(file, 'products', setProdPhoto, 'products-main');
                      }}
                    />
                  </label>
                </div>

                {/* Slot 2 & 3: Technical Detail Photos */}
                {([0, 1] as const).map((slotIdx) => {
                  const detailUrl = prodDetailPhotos[slotIdx] ?? '';
                  const uploadId = `products-detail-${slotIdx}`;
                  const hint =
                    slotIdx === 0
                      ? 'Ex: roldana, fechadura'
                      : 'Ex: amortecedor, perfil';
                  return (
                    <div
                      key={slotIdx}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-slate-800">
                          Detalhe Técnico {slotIdx + 1}
                        </span>
                        {detailUrl && (
                          <button
                            type="button"
                            onClick={() => setDetailPhotoSlot(slotIdx, '')}
                            aria-label={`Remover detalhe técnico ${slotIdx + 1}`}
                            className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {detailUrl ? (
                        <div className="rounded-lg overflow-hidden border border-slate-200 h-20 bg-white">
                          <ProductImage
                            src={detailUrl}
                            alt={`${prodName || 'Produto'} - Detalhe ${slotIdx + 1}`}
                            className="w-full h-full"
                          />
                        </div>
                      ) : (
                        <div className="h-20 rounded-lg border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-[10px] text-slate-400 text-center px-2">
                          <span>{hint}</span>
                        </div>
                      )}
                      <label className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-[11px] font-medium text-slate-700 cursor-pointer">
                        <Upload className="w-3 h-3 text-[#00A8E8] shrink-0" />
                        <span>
                          {uploadingKey === uploadId
                            ? 'Enviando...'
                            : detailUrl
                            ? 'Trocar'
                            : 'Enviar'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          aria-label={`Upload Detalhe Técnico ${slotIdx + 1}`}
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleImageUpload(
                              file,
                              'products',
                              (url) => setDetailPhotoSlot(slotIdx, url),
                              uploadId
                            );
                          }}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-[#00A8E8]" />
                    <span>Vídeo do Produto (Opcional)</span>
                  </span>
                  {prodVideo.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setProdVideo('');
                        setProdVideoError('');
                      }}
                      className="text-[11px] text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      Remover
                    </button>
                  )}
                </div>
                {prodVideoError && (
                  <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                    {prodVideoError}
                  </p>
                )}
                {(() => {
                  const parsed = parseVideoSource(prodVideo);
                  if (parsed.kind === 'none') return null;
                  return parsed.kind === 'direct' ? (
                    <video
                      src={parsed.url}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full max-h-36 rounded-lg bg-slate-950 border border-slate-200"
                    />
                  ) : (
                    <iframe
                      src={parsed.embedUrl}
                      title="Vídeo do Produto"
                      className="w-full h-36 rounded-lg border border-slate-200"
                      allowFullScreen
                    />
                  );
                })()}
                <div className="flex flex-col sm:flex-row gap-2">
                  <label className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-[11px] font-medium text-slate-700 cursor-pointer shrink-0">
                    <Video className="w-3 h-3 text-[#00A8E8] shrink-0" />
                    <span>
                      {uploadingKey === 'products-video'
                        ? 'Enviando...'
                        : prodVideo.trim()
                        ? 'Trocar vídeo'
                        : 'Enviar vídeo'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/*"
                      aria-label="Enviar Vídeo do Produto"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleProductVideoUpload(file);
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    placeholder="Ou cole o link do vídeo (YouTube / MP4)"
                    value={prodVideo}
                    onChange={(e) => {
                      setProdVideo(e.target.value);
                      setProdVideoError('');
                    }}
                    className="flex-1 min-h-[36px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Diferenciais Técnicos (visíveis na proposta)
              </label>
              <textarea
                rows={3}
                value={prodDiff}
                onChange={(e) => setProdDiff(e.target.value)}
                placeholder="Ex: Roldanas blindadas em inox, vedação termoacústica..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Opções de Barras & Custo Interno
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodAllow3m}
                      onChange={(e) => setProdAllow3m(e.target.checked)}
                      className="rounded border-slate-300 text-[#00A8E8]"
                    />
                    <span>Vara de 3 metros</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!prodAllow3m}
                    value={prodCost3m}
                    onChange={(e) => setProdCost3m(e.target.value)}
                    placeholder="Custo R$"
                    aria-label="Custo da vara de 3 metros"
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-200 rounded-md disabled:bg-slate-50"
                  />
                </div>

                <div className="p-3 rounded-lg border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodAllow6m}
                      onChange={(e) => setProdAllow6m(e.target.checked)}
                      className="rounded border-slate-300 text-[#00A8E8]"
                    />
                    <span>Vara de 6 metros</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!prodAllow6m}
                    value={prodCost6m}
                    onChange={(e) => setProdCost6m(e.target.value)}
                    placeholder="Custo R$"
                    aria-label="Custo da vara de 6 metros"
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-200 rounded-md disabled:bg-slate-50"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-cyan-50/70 border border-[#00A8E8]/35 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodIsPremium}
                  onChange={(e) => setProdIsPremium(e.target.checked)}
                  className="mt-0.5 rounded border-[#00A8E8] text-[#00A8E8]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#00A8E8]" />
                    <span>Produto Linha Premium</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Ativado automaticamente para Olgacolor e Ideia Glass. Destaca o item na proposta do cliente com foto ampliada, logo, selo e checkmarks.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodIsRawUnpainted}
                  onChange={(e) => setProdIsRawUnpainted(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-[#00A8E8]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">
                    Cru / Sem Pintura
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Ao selecionar este kit no orçamento, libera o campo de Pintura Terceirizada no painel financeiro interno.
                  </div>
                </div>
              </label>
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 px-4 min-h-[44px] rounded-xl text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                activeFeedbackKey === 'save-product'
                  ? 'bg-[#008EC4] animate-forza-pulse'
                  : 'bg-[#00A8E8] hover:bg-[#0093CC]'
              }`}
            >
              {activeFeedbackKey === 'save-product' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Produto Salvo!</span>
                </>
              ) : editingProductId ? (
                'Atualizar Produto'
              ) : (
                'Salvar no Catálogo'
              )}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Pesquisar kits/produtos (ex: Sem Rolamento, AL, Box, Cru)..."
                aria-label="Pesquisar produtos ou kits no catálogo"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            {filteredProducts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                Nenhum kit ou produto encontrado para &ldquo;{productSearch}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredProducts.map((product) => {
                  const brand = brands.find((b) => b.id === product.brandId);
                  const isPremium =
                    product.isPremium ?? isPremiumPartnerBrand(brand?.name);
                  const detailCount = (product.detailPhotos ?? []).filter(Boolean).length;
                  const totalPhotos = (product.photoUrl ? 1 : 0) + detailCount;
                  return (
                    <div
                      key={product.id}
                      className={`bg-white rounded-xl overflow-hidden flex flex-col border ${
                        isPremium
                          ? 'border-[#00A8E8]/60 shadow-xs'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="relative">
                        <ProductImage
                          src={product.photoUrl}
                          alt={product.name}
                          className="w-full h-40"
                        />
                        {(totalPhotos > 1 || Boolean(product.videoUrl)) && (
                          <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[10px] font-medium inline-flex items-center gap-1.5">
                            {totalPhotos > 1 && (
                              <span className="inline-flex items-center gap-1">
                                <Images className="w-3 h-3 text-[#00A8E8]" />
                                <span>
                                  {totalPhotos} fotos (+{detailCount}{' '}
                                  {detailCount === 1 ? 'detalhe' : 'detalhes'})
                                </span>
                              </span>
                            )}
                            {Boolean(product.videoUrl) && (
                              <span className="inline-flex items-center gap-1">
                                <Video className="w-3 h-3 text-[#00A8E8]" />
                                <span>Vídeo</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{product.category}</span>
                              {isPremium && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-50 border border-[#00A8E8]/35 text-[10px] font-semibold text-[#0077A8]">
                                  <Award className="w-2.5 h-2.5 text-[#00A8E8]" />
                                  Linha Premium
                                </span>
                              )}
                              {product.isRawUnpainted && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                                  <Paintbrush className="w-2.5 h-2.5" />
                                  Cru / Sem Pintura
                                </span>
                              )}
                            </div>
                            {brand && (
                              <BrandMark name={brand.name} logoUrl={brand.logoUrl} />
                            )}
                          </div>
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            {product.name}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-3">
                            {product.technicalDifferentials ||
                              'Sem diferenciais técnicos cadastrados.'}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div className="text-xs font-mono text-slate-700 tabular-nums">
                            {product.allow3m && `3m: ${formatCurrencyBRL(product.cost3m)}`}
                            {product.allow3m && product.allow6m && ' · '}
                            {product.allow6m && `6m: ${formatCurrencyBRL(product.cost6m)}`}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleEditProduct(product)}
                              aria-label={`Editar ${product.name}`}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#00A8E8] hover:border-[#00A8E8] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                requestDelete({
                                  key: `product-${product.id}`,
                                  itemName: product.name,
                                  payload: { kind: 'product', id: product.id },
                                })
                              }
                              aria-label={`Excluir ${product.name}`}
                              className={`p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                                pulsingDeleteKey === `product-${product.id}`
                                  ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                                  : 'border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MARCAS PARCEIRAS */}
      {activeTab === 'brands' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveBrandSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {editingBrand ? 'Editar Marca Parceira' : 'Nova Marca Parceira'}
              </h2>
              {editingBrand && (
                <button
                  type="button"
                  onClick={resetBrandForm}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome da Marca
              </label>
              <input
                type="text"
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Ex: Olgacolor, Ideia Glass..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Logo da Marca
              </label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 hover:border-[#00A8E8] text-xs font-medium text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#00A8E8]" />
                  <span>
                    {uploadingKey === 'brands' ? 'Enviando...' : 'Upload Logo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) =>
                      handleImageUpload(e.target.files?.[0], 'brands', setBrandLogo)
                    }
                  />
                </label>
                {brandLogo && (
                  <img
                    src={brandLogo}
                    alt="Preview logo"
                    className="h-8 object-contain border border-slate-200 rounded px-2 bg-white"
                  />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Selo / Certificação Técnica
              </label>
              <textarea
                rows={3}
                value={brandSeal}
                onChange={(e) => setBrandSeal(e.target.value)}
                placeholder="Ex: Sistema testado e aprovado conforme normas de resistência pelo Instituto Falcão Bauer"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 px-4 min-h-[44px] rounded-xl text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                activeFeedbackKey === 'save-brand'
                  ? 'bg-[#008EC4] animate-forza-pulse'
                  : 'bg-[#00A8E8] hover:bg-[#0093CC]'
              }`}
            >
              {activeFeedbackKey === 'save-brand' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Marca Salva!</span>
                </>
              ) : editingBrand ? (
                'Atualizar Marca'
              ) : (
                'Cadastrar Marca'
              )}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {brands.map((brand) => (
              <div
                key={brand.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-3">
                    <BrandMark name={brand.name} logoUrl={brand.logoUrl} size="md" />
                    <span className="font-display font-bold text-slate-900">
                      {brand.name}
                    </span>
                  </div>
                  {brand.certificationSeal && (
                    <p className="text-xs text-slate-600 flex items-start gap-1.5">
                      <Award className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                      <span>{brand.certificationSeal}</span>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditBrand(brand)}
                    aria-label={`Editar marca ${brand.name}`}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:border-[#00A8E8] cursor-pointer"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requestDelete({
                        key: `brand-${brand.id}`,
                        itemName: brand.name,
                        payload: { kind: 'brand', id: brand.id },
                      })
                    }
                    aria-label={`Excluir marca ${brand.name}`}
                    className={`p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                      pulsingDeleteKey === `brand-${brand.id}`
                        ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                        : 'border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: VIDROS E CORES */}
      {activeTab === 'glass_colors' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Vidros */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#00A8E8]" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Tipos e Espessuras de Vidro (R$/m²)
              </h2>
            </div>

            <form onSubmit={handleAddGlass} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={glassName}
                onChange={(e) => setGlassName(e.target.value)}
                placeholder="Ex: Temperado Incolor 10mm ou Espelho Prata 4mm"
                aria-label="Nome do vidro"
                className="sm:col-span-6 px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                min="2"
                value={glassThickness}
                onChange={(e) => setGlassThickness(e.target.value)}
                placeholder="mm"
                aria-label="Espessura em milímetros"
                className="sm:col-span-3 px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={glassPrice}
                onChange={(e) => setGlassPrice(e.target.value)}
                placeholder="R$/m²"
                aria-label="Preço por metro quadrado"
                className="sm:col-span-3 px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              <select
                value={glassBrandId}
                onChange={(e) => setGlassBrandId(e.target.value)}
                aria-label="Marca parceira do vidro"
                className="sm:col-span-8 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Sem Marca Vinculada</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className={`sm:col-span-4 py-2 px-3 min-h-[40px] rounded-lg text-white text-xs font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
                  activeFeedbackKey === 'add-glass'
                    ? 'bg-[#008EC4] animate-forza-pulse'
                    : 'bg-[#00A8E8] hover:bg-[#0093CC]'
                }`}
              >
                {activeFeedbackKey === 'add-glass' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Vidro Adicionado!</span>
                  </>
                ) : (
                  'Adicionar Vidro'
                )}
              </button>
            </form>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={glassSearch}
                onChange={(e) => setGlassSearch(e.target.value)}
                placeholder="Pesquisar vidros ou marcas (ex: 8mm, Guardian, AGC, Fumê)..."
                aria-label="Pesquisar tipos de vidro"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <div className="divide-y divide-slate-100">
              {filteredGlasses.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Nenhum vidro encontrado para &ldquo;{glassSearch}&rdquo;.
                </div>
              ) : (
                filteredGlasses.map((g) => {
                  const linkedBrand = g.brandId
                    ? brands.find((b) => b.id === g.brandId)
                    : undefined;
                  return (
                    <div
                      key={g.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-slate-900">
                            {g.name}
                          </span>
                          {linkedBrand && (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-cyan-50 border border-[#00A8E8]/35 text-[11px] font-semibold text-[#0077A8]">
                              <BrandMark
                                name={linkedBrand.name}
                                logoUrl={linkedBrand.logoUrl}
                                size="sm"
                              />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-slate-500 font-mono">
                            {g.thicknessMm}mm
                          </span>
                          <select
                            value={g.brandId ?? ''}
                            aria-label={`Marca parceira de ${g.name}`}
                            onChange={(e) =>
                              onSaveGlassType({
                                ...g,
                                brandId: e.target.value || null,
                              })
                            }
                            className="px-2 py-0.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700"
                          >
                            <option value="">Sem Marca</option>
                            {brands.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          step="0.01"
                          aria-label={`Preço m² de ${g.name}`}
                          value={g.pricePerM2}
                          onChange={(e) =>
                            onSaveGlassType({
                              ...g,
                              pricePerM2: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-24 px-2.5 py-1 text-right text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
                        />
                        <span className="text-xs text-slate-400">/m²</span>
                        <button
                          type="button"
                          onClick={() =>
                            requestDelete({
                              key: `glass-${g.id}`,
                              itemName: g.name,
                              payload: { kind: 'glass', id: g.id },
                            })
                          }
                          aria-label={`Remover vidro ${g.name}`}
                          className={`p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                            pulsingDeleteKey === `glass-${g.id}`
                              ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                              : 'border-transparent text-slate-400 hover:text-rose-600'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Cores */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#00A8E8]" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Cores de Acabamento / Alumínio
              </h2>
            </div>

            <form onSubmit={handleAddColor} className="flex items-center gap-2">
              <input
                type="color"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
                aria-label="Selecionar cor"
                className="w-10 h-9 rounded-lg border border-slate-200 p-0.5 cursor-pointer shrink-0"
              />
              <input
                type="text"
                required
                value={colorName}
                onChange={(e) => setColorName(e.target.value)}
                placeholder="Ex: Preto Fosco, Bronze, Champanhe..."
                aria-label="Nome da cor de acabamento"
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className={`py-2 px-3 min-h-[40px] rounded-lg text-white text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  activeFeedbackKey === 'add-color'
                    ? 'bg-[#008EC4] animate-forza-pulse'
                    : 'bg-[#00A8E8] hover:bg-[#0093CC]'
                }`}
              >
                {activeFeedbackKey === 'add-color' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Adicionada!</span>
                  </>
                ) : (
                  'Adicionar'
                )}
              </button>
            </form>

            <div className="divide-y divide-slate-100">
              {finishColors.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-5 h-5 rounded-md border border-slate-300 shrink-0"
                      style={{ backgroundColor: c.hexCode }}
                    />
                    <span className="text-sm font-medium text-slate-900">{c.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      requestDelete({
                        key: `color-${c.id}`,
                        itemName: c.name,
                        payload: { kind: 'color', id: c.id },
                      })
                    }
                    aria-label={`Remover cor ${c.name}`}
                    className={`p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                      pulsingDeleteKey === `color-${c.id}`
                        ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                        : 'border-transparent text-slate-400 hover:text-rose-600'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ESTOQUE DE SOBRAS */}
      {activeTab === 'leftovers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddLeftover}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Scissors className="w-4 h-4 text-[#00A8E8]" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Cadastrar Sobra Manualmente
              </h2>
            </div>

            <SearchableSelect
              label="Produto do Catálogo"
              value={leftProductId}
              onChange={setLeftProductId}
              options={leftoverProductOptions}
              placeholder="Pesquisar produto/kit (ex: AL, Sem Rolamento, Cortina)..."
              emptyMessage="Nenhum produto encontrado."
            />

            {!leftProductId && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nome do Perfil / Produto
                  </label>
                  <input
                    type="text"
                    required
                    value={leftCustomProduct}
                    onChange={(e) => setLeftCustomProduct(e.target.value)}
                    placeholder="Ex: Trilho Inferior"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={leftBrandName}
                    onChange={(e) => setLeftBrandName(e.target.value)}
                    placeholder="Ex: Olgacolor"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cor
                </label>
                <select
                  value={leftColorName}
                  onChange={(e) => setLeftColorName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {finishColors.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Metragem (m)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  value={leftLength}
                  onChange={(e) => setLeftLength(e.target.value)}
                  placeholder="2.50"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <button
              type="submit"
              className={`w-full py-2.5 px-4 min-h-[44px] rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                activeFeedbackKey === 'add-leftover'
                  ? 'bg-[#008EC4] animate-forza-pulse'
                  : 'bg-[#00A8E8] hover:bg-[#0093CC]'
              }`}
            >
              {activeFeedbackKey === 'add-leftover' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Sobra Adicionada!</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Adicionar ao Estoque</span>
                </>
              )}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Retalhos Disponíveis para Reaproveitamento
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sobras de obras fechadas entram aqui automaticamente e abatem o custo de varas novas.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {leftovers.length} itens
              </span>
            </div>

            {leftovers.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Nenhuma sobra registrada no estoque.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {leftovers.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.productName}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {item.brandName ? `${item.brandName} · ` : ''}
                        {item.colorName}
                        {item.sourceQuoteId ? ' · Origem: Obra Fechada' : ' · Cadastro manual'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold text-[#00A8E8] tabular-nums">
                        {formatMeters(item.lengthMeters)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          requestDelete({
                            key: `leftover-${item.id}`,
                            itemName: `${item.productName} (${formatMeters(item.lengthMeters)})`,
                            payload: { kind: 'leftover', id: item.id },
                          })
                        }
                        aria-label={`Remover sobra de ${item.productName}`}
                        className={`p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                          pulsingDeleteKey === `leftover-${item.id}`
                            ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                            : 'border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Excluir registro?"
        itemName={pendingDelete?.itemName ?? ''}
        description="Tem certeza que vai excluir este registro do catálogo/estoque? Essa ação não poderá ser desfeita."
        onCancel={cancelDelete}
        onConfirm={handleConfirmPendingDelete}
      />
    </div>
  );
};
