import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Scissors,
  Sparkles,
  Calculator,
  Save,
  ExternalLink,
  MessageSquare,
  ArrowLeft,
  Check,
  Copy,
  Send,
  RotateCcw,
  Paintbrush,
  Award,
  ShieldCheck,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  QUOTE_STATUSES,
  type CatalogProduct,
  type FinishColor,
  type ForzaSettings,
  type GlassType,
  type LeftoverStockItem,
  type PartnerBrand,
  type ProductCategory,
  type Quote,
  type QuoteItem,
  type QuoteStatus,
} from '../types/forza';
import {
  calculateBarCutPlan,
  calculateItemFinancials,
  calculateQuoteFinancials,
  calculateReverseDiscount,
  findCompatibleLeftovers,
  formatCurrencyBRL,
  formatMeters,
  isPremiumPartnerBrand,
} from '../utils/calculations';
import {
  buildClientProposalUrl,
  buildClientWhatsAppUrl,
  buildInternalSummaryText,
  buildInternalSummaryWhatsAppUrl,
} from '../utils/whatsapp';
import { SearchableSelect } from './SearchableSelect';
import { BrandMark } from './BrandVisuals';

interface QuoteBuilderProps {
  initialQuote: Quote | null;
  settings: ForzaSettings;
  brands: PartnerBrand[];
  products: CatalogProduct[];
  glassTypes: GlassType[];
  finishColors: FinishColor[];
  leftovers: LeftoverStockItem[];
  onSaveQuote: (quote: Quote) => Promise<void>;
  onPreviewPublicQuote: (quote: Quote) => void;
  onCancel: () => void;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, days));
  return d.toISOString().split('T')[0];
}

function defaultVisitDatetime(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`;
}

export const QuoteBuilder: React.FC<QuoteBuilderProps> = ({
  initialQuote,
  settings,
  brands,
  products,
  glassTypes,
  finishColors,
  leftovers,
  onSaveQuote,
  onPreviewPublicQuote,
  onCancel,
}) => {
  const isEditing = Boolean(initialQuote);

  const [quoteId] = useState(initialQuote?.id ?? `quote-${Date.now()}`);
  const [publicToken] = useState(
    initialQuote?.publicToken ?? `fg-${Math.random().toString(36).slice(2, 10)}`
  );
  const [quoteNumber, setQuoteNumber] = useState(
    initialQuote?.quoteNumber ??
      `FG-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`
  );
  const [status, setStatus] = useState<QuoteStatus>(
    initialQuote?.status ?? 'Orçamento Enviado'
  );
  const [clientName, setClientName] = useState(initialQuote?.clientName ?? '');
  const [clientPhone, setClientPhone] = useState(initialQuote?.clientPhone ?? '');
  const [clientAddress, setClientAddress] = useState(initialQuote?.clientAddress ?? '');
  const [visitDatetime, setVisitDatetime] = useState(
    initialQuote?.visitDatetime ?? defaultVisitDatetime()
  );
  const [validityDays, setValidityDays] = useState(
    initialQuote?.validityDays ?? settings.defaultValidityDays
  );
  const [validUntil, setValidUntil] = useState(
    initialQuote?.validUntil ?? addDaysIso(settings.defaultValidityDays)
  );
  const [notes, setNotes] = useState(initialQuote?.notes ?? '');

  // Items
  const [items, setItems] = useState<QuoteItem[]>(initialQuote?.items ?? []);

  // Add item form state (Catalog or Custom)
  const [itemMode, setItemMode] = useState<'catalog' | 'custom'>('catalog');
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? '');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<ProductCategory>('Outro');
  const [customBrandName, setCustomBrandName] = useState('');
  const [customDiff, setCustomDiff] = useState('');
  const [customAllow3m, setCustomAllow3m] = useState(true);
  const [customCost3m, setCustomCost3m] = useState('220');
  const [customAllow6m, setCustomAllow6m] = useState(true);
  const [customCost6m, setCustomCost6m] = useState('410');
  const [customExtraCost, setCustomExtraCost] = useState('0');
  const [customIsRawUnpainted, setCustomIsRawUnpainted] = useState(false);
  const [itemIsPremium, setItemIsPremium] = useState<boolean>(() => {
    const firstProd = products[0];
    if (!firstProd) return false;
    const firstBrand = firstProd.brandId
      ? brands.find((b) => b.id === firstProd.brandId)
      : undefined;
    return firstProd.isPremium ?? isPremiumPartnerBrand(firstBrand?.name);
  });

  const [selectedColor, setSelectedColor] = useState(
    finishColors[0]?.name ?? 'Preto Fosco'
  );
  const [selectedGlassId, setSelectedGlassId] = useState(glassTypes[0]?.id ?? '');
  const [customGlassPrice, setCustomGlassPrice] = useState('');
  const [widthInput, setWidthInput] = useState('3.20');
  const [heightInput, setHeightInput] = useState('2.20');
  const [qtyInput, setQtyInput] = useState('1');

  // Internal expenses & profit
  const [insumosPercent, setInsumosPercent] = useState(
    initialQuote?.internalCosts.insumosPercent ?? settings.insumosPercent
  );
  const [fuelCost, setFuelCost] = useState(
    initialQuote?.internalCosts.fuelCost ?? settings.fuelCost
  );
  const [helperDailyCount, setHelperDailyCount] = useState(
    initialQuote?.internalCosts.helperDailyCount ?? 1
  );
  const [helperDailyRate, setHelperDailyRate] = useState(
    initialQuote?.internalCosts.helperDailyRate ?? settings.helperDailyRate
  );
  const [includeArt, setIncludeArt] = useState(
    initialQuote?.internalCosts.includeArt ?? false
  );
  const [outsourcedPaintingInput, setOutsourcedPaintingInput] = useState(
    initialQuote?.internalCosts.outsourcedPaintingCost
      ? String(initialQuote.internalCosts.outsourcedPaintingCost)
      : ''
  );
  const [profitMarginPercent, setProfitMarginPercent] = useState(
    initialQuote?.internalCosts.profitMarginPercent ?? 30
  );

  // Reverse Discount Calculator
  const [reverseTargetPrice, setReverseTargetPrice] = useState('');
  const [reverseMethod, setReverseMethod] = useState<string>('pix');

  // Feedback states
  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showInternalTextModal, setShowInternalTextModal] = useState(false);

  const usedLeftoverIds = useMemo(
    () => items.map((i) => i.reusedLeftoverId).filter((x): x is string => Boolean(x)),
    [items]
  );

  // Live preview of the item being added (so user sees 3m/6m cut & leftover match before adding!)
  const draftItemPreview = useMemo(() => {
    const w = Math.max(0, Number(widthInput.replace(',', '.')) || 0);
    const h = Math.max(0, Number(heightInput.replace(',', '.')) || 0);
    const qty = Math.max(1, Math.round(Number(qtyInput) || 1));

    const prod =
      itemMode === 'catalog'
        ? products.find((p) => p.id === selectedProductId)
        : undefined;
    const brand = prod?.brandId
      ? brands.find((b) => b.id === prod.brandId)
      : undefined;
    const glass = glassTypes.find((g) => g.id === selectedGlassId);
    const glassBrand = glass?.brandId
      ? brands.find((b) => b.id === glass.brandId)
      : undefined;
    const glassPrice =
      customGlassPrice !== ''
        ? Math.max(0, Number(customGlassPrice.replace(',', '.')) || 0)
        : glass?.pricePerM2 ?? 0;

    const allow3m = prod ? prod.allow3m : customAllow3m;
    const cost3m = prod ? prod.cost3m : Math.max(0, Number(customCost3m) || 0);
    const allow6m = prod ? prod.allow6m : customAllow6m;
    const cost6m = prod ? prod.cost6m : Math.max(0, Number(customCost6m) || 0);
    const extraCost =
      itemMode === 'custom' ? Math.max(0, Number(customExtraCost) || 0) : 0;
    const isRawUnpainted =
      itemMode === 'catalog' ? Boolean(prod?.isRawUnpainted) : customIsRawUnpainted;

    const cutPlan = calculateBarCutPlan({
      widthMeters: w,
      allow3m,
      cost3m,
      allow6m,
      cost6m,
    });

    const compatible = findCompatibleLeftovers(
      leftovers,
      {
        productId: prod?.id ?? null,
        productName: prod ? prod.name : customName,
        brandName: brand?.name ?? customBrandName,
        colorName: selectedColor,
      },
      usedLeftoverIds
    );

    const financials = calculateItemFinancials({
      widthMeters: w,
      heightMeters: h,
      quantity: qty,
      glassPricePerM2: glassPrice,
      extraMaterialCost: extraCost,
      cutPlan,
    });

    return {
      w,
      h,
      qty,
      prod,
      brand,
      glass,
      glassBrand,
      glassPrice,
      allow3m,
      cost3m,
      allow6m,
      cost6m,
      extraCost,
      isRawUnpainted,
      cutPlan,
      compatible,
      financials,
    };
  }, [
    widthInput,
    heightInput,
    qtyInput,
    itemMode,
    products,
    selectedProductId,
    brands,
    glassTypes,
    selectedGlassId,
    customGlassPrice,
    customAllow3m,
    customCost3m,
    customAllow6m,
    customCost6m,
    customExtraCost,
    customIsRawUnpainted,
    leftovers,
    customName,
    customBrandName,
    selectedColor,
    usedLeftoverIds,
  ]);

  const handleAddItem = (reusedLeftover?: LeftoverStockItem) => {
    setFormError('');
    const d = draftItemPreview;
    const productName = d.prod ? d.prod.name : customName.trim();
    if (!productName) {
      setFormError('Informe o nome do produto para adicionar ao orçamento.');
      return;
    }
    if (d.w <= 0 || d.h <= 0) {
      setFormError('Informe largura e altura válidas maiores que zero.');
      return;
    }

    const cutPlan = calculateBarCutPlan({
      widthMeters: d.w,
      allow3m: d.allow3m,
      cost3m: d.cost3m,
      allow6m: d.allow6m,
      cost6m: d.cost6m,
      reusedLeftover: reusedLeftover ?? null,
    });

    const financials = calculateItemFinancials({
      widthMeters: d.w,
      heightMeters: d.h,
      quantity: d.qty,
      glassPricePerM2: d.glassPrice,
      extraMaterialCost: d.extraCost,
      cutPlan,
    });

    const newItem: QuoteItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isCustom: itemMode === 'custom',
      productId: d.prod?.id ?? null,
      productName,
      category: d.prod ? d.prod.category : customCategory,
      brandId: d.brand?.id ?? null,
      brandName: d.brand ? d.brand.name : customBrandName.trim(),
      brandLogoUrl: d.brand?.logoUrl ?? '',
      brandCertificationSeal: d.brand?.certificationSeal ?? '',
      photoUrl: d.prod?.photoUrl ?? '',
      detailPhotos: (d.prod?.detailPhotos ?? []).filter(Boolean).slice(0, 2),
      technicalDifferentials: d.prod ? d.prod.technicalDifferentials : customDiff.trim(),
      colorName: selectedColor,
      glassTypeId: d.glass?.id ?? null,
      glassTypeName: d.glass?.name ?? 'Vidro Personalizado',
      glassPricePerM2: d.glassPrice,
      glassBrandId: d.glassBrand?.id ?? null,
      glassBrandName: d.glassBrand?.name ?? '',
      glassBrandLogoUrl: d.glassBrand?.logoUrl ?? '',
      glassBrandCertificationSeal: d.glassBrand?.certificationSeal ?? '',
      widthMeters: d.w,
      heightMeters: d.h,
      quantity: d.qty,
      allow3m: d.allow3m,
      cost3m: d.cost3m,
      allow6m: d.allow6m,
      cost6m: d.cost6m,
      extraMaterialCost: d.extraCost,
      isRawUnpainted: d.isRawUnpainted,
      isPremium: itemIsPremium,
      reusedLeftoverId: reusedLeftover?.id ?? null,
      cutPlan,
      glassCost: financials.glassCost,
      totalItemCost: financials.totalItemCost,
    };

    setItems((prev) => [...prev, newItem]);
    if (itemMode === 'custom') {
      setCustomName('');
      setCustomBrandName('');
      setCustomDiff('');
      setCustomExtraCost('0');
      setCustomIsRawUnpainted(false);
      setItemIsPremium(false);
    }
  };

  const handleToggleReuseOnExistingItem = (
    itemId: string,
    leftover: LeftoverStockItem | null
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const cutPlan = calculateBarCutPlan({
          widthMeters: item.widthMeters,
          allow3m: item.allow3m,
          cost3m: item.cost3m,
          allow6m: item.allow6m,
          cost6m: item.cost6m,
          reusedLeftover: leftover,
        });
        const financials = calculateItemFinancials({
          widthMeters: item.widthMeters,
          heightMeters: item.heightMeters,
          quantity: item.quantity,
          glassPricePerM2: item.glassPricePerM2,
          extraMaterialCost: item.extraMaterialCost,
          cutPlan,
        });
        return {
          ...item,
          reusedLeftoverId: leftover?.id ?? null,
          cutPlan,
          glassCost: financials.glassCost,
          totalItemCost: financials.totalItemCost,
        };
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const outsourcedPaintingCost = Math.max(
    0,
    Number(outsourcedPaintingInput.replace(',', '.')) || 0
  );

  const hasRawUnpaintedKit =
    draftItemPreview.isRawUnpainted ||
    items.some((item) => Boolean(item.isRawUnpainted)) ||
    outsourcedPaintingCost > 0;

  const productSearchOptions = useMemo(
    () =>
      products.map((p) => {
        const br = brands.find((b) => b.id === p.brandId);
        const isPremium = p.isPremium ?? isPremiumPartnerBrand(br?.name);
        return {
          value: p.id,
          label: p.name,
          subtitle: [p.category, br?.name].filter(Boolean).join(' · '),
          badge: p.isRawUnpainted
            ? 'Cru / Sem Pintura'
            : isPremium
            ? 'Linha Premium'
            : undefined,
          rightText: p.allow3m
            ? formatCurrencyBRL(p.cost3m)
            : p.allow6m
            ? formatCurrencyBRL(p.cost6m)
            : undefined,
          searchText: [
            p.name,
            p.category,
            br?.name ?? '',
            p.technicalDifferentials,
            isPremium ? 'linha premium' : '',
            p.isRawUnpainted ? 'cru sem pintura pintura terceirizada' : '',
          ].join(' '),
        };
      }),
    [products, brands]
  );

  const glassSearchOptions = useMemo(
    () =>
      glassTypes.map((g) => {
        const gBrand = g.brandId ? brands.find((b) => b.id === g.brandId) : undefined;
        return {
          value: g.id,
          label: g.name,
          subtitle: gBrand
            ? `Espessura ${g.thicknessMm}mm · ${gBrand.name}`
            : `Espessura ${g.thicknessMm}mm`,
          badge: gBrand?.name,
          rightText: `${formatCurrencyBRL(g.pricePerM2)}/m²`,
          searchText: [
            g.name,
            gBrand?.name ?? '',
            gBrand?.certificationSeal ?? '',
            `${g.thicknessMm}mm`,
            String(g.thicknessMm),
            String(g.pricePerM2),
          ].join(' '),
        };
      }),
    [glassTypes, brands]
  );

  const { internalCosts, pricing } = useMemo(
    () =>
      calculateQuoteFinancials({
        items,
        insumosPercent,
        fuelCost,
        helperDailyCount,
        helperDailyRate,
        includeArt,
        artCost: settings.artCost,
        outsourcedPaintingCost: hasRawUnpaintedKit ? outsourcedPaintingCost : 0,
        profitMarginPercent,
        infinitePayRates: settings.infinitePayRates,
      }),
    [
      items,
      insumosPercent,
      fuelCost,
      helperDailyCount,
      helperDailyRate,
      includeArt,
      settings.artCost,
      hasRawUnpaintedKit,
      outsourcedPaintingCost,
      profitMarginPercent,
      settings.infinitePayRates,
    ]
  );

  const reverseFeePercent = useMemo(() => {
    if (reverseMethod === 'pix') return 0;
    if (reverseMethod === 'debit') return settings.infinitePayRates.debit;
    if (reverseMethod === '1x') return settings.infinitePayRates.credit1x;
    const n = Number(reverseMethod.replace('x', ''));
    return settings.infinitePayRates.installments[n] ?? 0;
  }, [reverseMethod, settings.infinitePayRates]);

  const reverseAnalysis = useMemo(() => {
    const target = Number(reverseTargetPrice.replace(',', '.')) || 0;
    return calculateReverseDiscount({
      targetClosingPrice: target,
      feePercent: reverseFeePercent,
      totalInternalCost: internalCosts.totalInternalCost,
    });
  }, [reverseTargetPrice, reverseFeePercent, internalCosts.totalInternalCost]);

  const buildCurrentQuoteObject = (): Quote => ({
    id: quoteId,
    publicToken,
    quoteNumber: quoteNumber.trim() || `FG-${Date.now()}`,
    status,
    clientName: clientName.trim(),
    clientPhone: clientPhone.trim(),
    clientAddress: clientAddress.trim(),
    clientDocument: initialQuote?.clientDocument ?? '',
    visitDatetime,
    validityDays: Math.max(1, validityDays),
    validUntil,
    notes: notes.trim(),
    items,
    internalCosts,
    pricing,
    stockCommitted: initialQuote?.stockCommitted ?? false,
    approvedAt: initialQuote?.approvedAt ?? null,
    createdAt: initialQuote?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFormError('');
    if (!clientName.trim()) {
      setFormError('Informe o nome do cliente para salvar o orçamento.');
      return;
    }
    if (items.length === 0) {
      setFormError('Adicione pelo menos 1 item ao orçamento.');
      return;
    }
    const q = buildCurrentQuoteObject();
    await onSaveQuote(q);
    setSavedNotice('Orçamento salvo com sucesso!');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleSaveAndPreview = async () => {
    setFormError('');
    if (!clientName.trim() || items.length === 0) {
      setFormError('Preencha o nome do cliente e adicione ao menos 1 item.');
      return;
    }
    const q = buildCurrentQuoteObject();
    await onSaveQuote(q);
    onPreviewPublicQuote(q);
  };

  const handleCopyClientLink = async () => {
    if (!clientName.trim() || items.length === 0) {
      setFormError('Salve ou preencha o cliente e os itens antes de compartilhar.');
      return;
    }
    const q = buildCurrentQuoteObject();
    await onSaveQuote(q);
    const link = buildClientProposalUrl(q.publicToken);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore
    }
  };

  const currentSnapshotQuote = buildCurrentQuoteObject();

  return (
    <div className="space-y-6 pb-10">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
            aria-label="Voltar para o Painel"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              {isEditing ? `Editar Orçamento ${quoteNumber}` : 'Novo Orçamento'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Cálculo inteligente de barras (3m/6m), reaproveitamento de sobras e margem líquida protegida.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveAndPreview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:border-[#00A8E8] text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#00A8E8]" />
            <span>Ver Proposta Pública</span>
          </button>

          <button
            type="button"
            onClick={handleCopyClientLink}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:border-[#00A8E8] text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
          >
            {copiedLink ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>{copiedLink ? 'Link Copiado!' : 'Copiar Link'}</span>
          </button>

          <a
            href={buildClientWhatsAppUrl(currentSnapshotQuote, settings)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (clientName.trim() && items.length > 0) {
                void onSaveQuote(currentSnapshotQuote);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar Proposta ao Cliente</span>
          </a>

          <button
            type="button"
            onClick={() => setShowInternalTextModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#00A8E8]" />
            <span>Enviar Resumo Interno (WhatsApp)</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar Orçamento</span>
          </button>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
        >
          {formError}
        </div>
      )}

      {savedNotice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700 flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Main 12-col layout: Left (Client + Items), Right (Internal Financial Engine) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6">
          {/* 1. Cliente e Visita Técnica */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                1. Dados do Cliente & Visita Técnica
              </h2>
              <span className="font-mono text-xs text-slate-500">{quoteNumber}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Cliente *
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ex: João Silva / Condomínio Solar"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telefone / WhatsApp
                </label>
                <input
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="(21) 99999-9999"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Endereço da Obra
                </label>
                <input
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="Rua, número, complemento, bairro e cidade"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>

              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Data / Hora da Visita Técnica
                  </label>
                  <input
                    type="datetime-local"
                    value={visitDatetime}
                    onChange={(e) => setVisitDatetime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Validade (dias)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={validityDays}
                    onChange={(e) => {
                      const d = Math.max(1, Number(e.target.value) || 1);
                      setValidityDays(d);
                      setValidUntil(addDaysIso(d));
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Status do Funil
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as QuoteStatus)}
                    className="w-full px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white"
                  >
                    {QUOTE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Observações Técnicas / Código do Orçamento
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={quoteNumber}
                    onChange={(e) => setQuoteNumber(e.target.value)}
                    aria-label="Código do orçamento"
                    className="px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Detalhes da instalação, horário de condomínio, etc."
                    className="sm:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 2. Adicionar Item (Catálogo ou Personalizado) */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                2. Itens do Orçamento & Motor de Cortes
              </h2>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => {
                    setItemMode('catalog');
                    const prod = products.find((p) => p.id === selectedProductId);
                    const br = prod?.brandId
                      ? brands.find((b) => b.id === prod.brandId)
                      : undefined;
                    setItemIsPremium(
                      prod?.isPremium ?? isPremiumPartnerBrand(br?.name)
                    );
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    itemMode === 'catalog'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Do Catálogo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setItemMode('custom');
                    setItemIsPremium(isPremiumPartnerBrand(customBrandName));
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    itemMode === 'custom'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  + Item Personalizado
                </button>
              </div>
            </div>

            {itemMode === 'catalog' ? (
              <div className="space-y-2">
                <SearchableSelect
                  id="quote-product-search"
                  label="Produto / Kit do Catálogo"
                  value={selectedProductId}
                  onChange={(val) => {
                    setSelectedProductId(val);
                    const prod = products.find((p) => p.id === val);
                    const br = prod?.brandId
                      ? brands.find((b) => b.id === prod.brandId)
                      : undefined;
                    setItemIsPremium(
                      prod?.isPremium ?? isPremiumPartnerBrand(br?.name)
                    );
                  }}
                  options={productSearchOptions}
                  placeholder="Digite parte do nome, marca ou código (ex: F1, Sem Rolamento, AL)..."
                  emptyMessage="Nenhum kit ou produto encontrado no catálogo."
                />
                {draftItemPreview.isRawUnpainted && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <Paintbrush className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>
                      Kit marcado como <strong>Cru / Sem Pintura</strong> — campo{' '}
                      <strong>Custo da Pintura Terceirizada (R$)</strong> liberado no Painel Financeiro Interno.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nome do Item Personalizado *
                  </label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Ex: Guarda-corpo em Inox"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Marca / Linha (opcional)
                  </label>
                  <input
                    type="text"
                    value={customBrandName}
                    onChange={(e) => {
                      const nextBrand = e.target.value;
                      setCustomBrandName(nextBrand);
                      if (isPremiumPartnerBrand(nextBrand)) {
                        setItemIsPremium(true);
                      }
                    }}
                    placeholder="Ex: AL Indústria ou Olgacolor"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Categoria
                  </label>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Custo Extra Acessórios / Kit (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={customExtraCost}
                    onChange={(e) => setCustomExtraCost(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={customAllow3m}
                      onChange={(e) => setCustomAllow3m(e.target.checked)}
                    />
                    <span>Barra 3m (R$)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    disabled={!customAllow3m}
                    value={customCost3m}
                    onChange={(e) => setCustomCost3m(e.target.value)}
                    className="w-24 px-2 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={customAllow6m}
                      onChange={(e) => setCustomAllow6m(e.target.checked)}
                    />
                    <span>Barra 6m (R$)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    disabled={!customAllow6m}
                    value={customCost6m}
                    onChange={(e) => setCustomCost6m(e.target.value)}
                    className="w-24 px-2 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Diferenciais Técnicos (visíveis ao cliente)
                  </label>
                  <input
                    type="text"
                    value={customDiff}
                    onChange={(e) => setCustomDiff(e.target.value)}
                    placeholder="Ex: Instalação com chumbamento químico e acabamento escovado"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customIsRawUnpainted}
                      onChange={(e) => setCustomIsRawUnpainted(e.target.checked)}
                    />
                    <span>Kit Cru / Sem Pintura (exibe Custo da Pintura Terceirizada no painel interno)</span>
                  </label>
                </div>
              </div>
            )}

            {/* Common measurements, color & glass */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SearchableSelect
                  id="quote-glass-search"
                  label="Vidro ou Espelho"
                  value={selectedGlassId}
                  onChange={(val) => {
                    setSelectedGlassId(val);
                    setCustomGlassPrice('');
                  }}
                  options={glassSearchOptions}
                  placeholder="Digite nome, marca ou espessura (ex: 8mm, Guardian, AGC)..."
                  emptyMessage="Nenhum tipo de vidro encontrado."
                />

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cor Acabamento
                  </label>
                  <select
                    value={selectedColor}
                    onChange={(e) => setSelectedColor(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {finishColors.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {draftItemPreview.glassBrand && (
                <div
                  data-glass-brand-preview="true"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900">
                        Marca do Vidro/Espelho: {draftItemPreview.glassBrand.name}
                      </span>
                      {draftItemPreview.glassBrand.certificationSeal && (
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {draftItemPreview.glassBrand.certificationSeal}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 shrink-0 self-start sm:self-center">
                    <BrandMark
                      name={draftItemPreview.glassBrand.name}
                      logoUrl={draftItemPreview.glassBrand.logoUrl}
                      size="sm"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Largura do Vão (m)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={widthInput}
                    onChange={(e) => setWidthInput(e.target.value)}
                    aria-label="Largura do vão em metros"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Altura (m)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={heightInput}
                    onChange={(e) => setHeightInput(e.target.value)}
                    aria-label="Altura em metros"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quantidade
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                    aria-label="Quantidade"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-cyan-50/70 border border-[#00A8E8]/35 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemIsPremium}
                  onChange={(e) => setItemIsPremium(e.target.checked)}
                  className="mt-0.5 rounded border-[#00A8E8] text-[#00A8E8]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#00A8E8]" />
                    <span>Produto Linha Premium</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Ativado automaticamente para itens Olgacolor e Ideia Glass. Exibe cartão especial em azul ciano na proposta do cliente.
                  </div>
                </div>
              </label>
            </div>

            {/* Live Cut & Leftover Intelligence Banner */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <Scissors className="w-4 h-4 text-[#00A8E8] shrink-0" />
                  <span>Cálculo Automático de Barras: {draftItemPreview.cutPlan.summaryText}</span>
                </div>
                <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  Custo Item: {formatCurrencyBRL(draftItemPreview.financials.totalItemCost)}
                </div>
              </div>

              {draftItemPreview.compatible.length > 0 && (
                <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs text-cyan-800 font-medium flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                    <span>
                      Sobra compatível encontrada no estoque:{' '}
                      <strong className="font-mono">
                        {formatMeters(draftItemPreview.compatible[0].lengthMeters)}
                      </strong>{' '}
                      ({draftItemPreview.compatible[0].colorName})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddItem(draftItemPreview.compatible[0])}
                    className="px-3 py-1.5 rounded-lg bg-[#00A8E8] hover:bg-[#0093CC] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Adicionar Reutilizando Sobra
                  </button>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleAddItem()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Item ao Orçamento</span>
                </button>
              </div>
            </div>

            {/* Added Items List */}
            {items.length > 0 && (
              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                {items.map((item, idx) => {
                  const compatible = findCompatibleLeftovers(
                    leftovers,
                    {
                      productId: item.productId,
                      productName: item.productName,
                      brandName: item.brandName,
                      colorName: item.colorName,
                    },
                    usedLeftoverIds.filter((id) => id !== item.reusedLeftoverId)
                  );
                  return (
                    <div key={item.id} className="py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                            <span>
                              {idx + 1}. {item.productName}{' '}
                              <span className="font-mono text-xs font-medium text-slate-500">
                                ({item.quantity}x)
                              </span>
                            </span>
                            {(item.isPremium ?? isPremiumPartnerBrand(item.brandName)) && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-50 border border-[#00A8E8]/35 text-[10px] font-semibold text-[#0077A8]">
                                <Award className="w-2.5 h-2.5 text-[#00A8E8]" />
                                Linha Premium
                              </span>
                            )}
                            {item.isRawUnpainted && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                                Cru / Sem Pintura
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {formatMeters(item.widthMeters)} ×{' '}
                            {formatMeters(item.heightMeters)} · {item.colorName} ·{' '}
                            {item.glassTypeName}
                            {item.glassBrandName ? ` (${item.glassBrandName})` : ''}
                            {item.brandName ? ` · ${item.brandName}` : ''}
                            {(item.detailPhotos?.filter(Boolean).length ?? 0) > 0 &&
                              ` · ${1 + (item.detailPhotos?.filter(Boolean).length ?? 0)} fotos`}
                          </div>
                          <div className="text-xs font-mono text-slate-700 mt-1">
                            {item.cutPlan.summaryText}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {formatCurrencyBRL(item.totalItemCost)}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                              Vidro {formatCurrencyBRL(item.glassCost)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            aria-label={`Remover item ${item.productName}`}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {item.reusedLeftoverId ? (
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-cyan-50 border border-cyan-200 text-xs text-cyan-900">
                          <span>
                            Reaproveitando sobra de{' '}
                            <strong className="font-mono">
                              {formatMeters(item.cutPlan.reusedLeftoverLength)}
                            </strong>{' '}
                            (economia de {formatCurrencyBRL(item.cutPlan.reusedLeftoverSavings)})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleReuseOnExistingItem(item.id, null)}
                            className="text-xs font-semibold text-cyan-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Desfazer</span>
                          </button>
                        </div>
                      ) : (
                        compatible.length > 0 && (
                          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                            <span>
                              Sobra compatível em estoque:{' '}
                              <strong className="font-mono">
                                {formatMeters(compatible[0].lengthMeters)}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleReuseOnExistingItem(item.id, compatible[0])
                              }
                              className="px-2.5 py-1 rounded-md bg-[#00A8E8] text-white text-xs font-semibold hover:bg-[#0093CC] cursor-pointer"
                            >
                              Reutilizar Sobra
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Painel Financeiro Interno (Oculto para o Cliente) */}
        <aside className="xl:col-span-5 space-y-6">
          <section className="bg-[#111827] text-white rounded-xl p-5 space-y-5 border border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Painel Financeiro Interno
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Totalmente oculto na proposta pública do cliente
                </p>
              </div>
              <Calculator className="w-5 h-5 text-[#00A8E8]" />
            </div>

            {/* Despesas Operacionais da Obra */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Insumos / Perdas (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={insumosPercent}
                  onChange={(e) => setInsumosPercent(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Combustível (R$)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={fuelCost}
                  onChange={(e) => setFuelCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Diárias Ajudante (Qtd)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={helperDailyCount}
                  onChange={(e) =>
                    setHelperDailyCount(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Valor Diária (R$)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={helperDailyRate}
                  onChange={(e) =>
                    setHelperDailyRate(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono"
                />
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/70 border border-slate-700 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={includeArt}
                  onChange={(e) => setIncludeArt(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-500 text-[#00A8E8]"
                />
                <div>
                  <div className="text-xs font-semibold text-white">
                    Incluir ART nesta obra?
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Abatido apenas do lucro interno (nunca exibido ao cliente)
                  </div>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-[#00A8E8] tabular-nums">
                {formatCurrencyBRL(settings.artCost)}
              </span>
            </label>

            {hasRawUnpaintedKit && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="outsourced-painting-cost"
                    className="text-xs font-semibold text-amber-200 flex items-center gap-1.5"
                  >
                    <Paintbrush className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Custo da Pintura Terceirizada (R$)</span>
                  </label>
                  <span className="text-[10px] font-medium text-amber-300/90">
                    Opcional
                  </span>
                </div>
                <input
                  id="outsourced-painting-cost"
                  type="number"
                  step="10"
                  min="0"
                  value={outsourcedPaintingInput}
                  onChange={(e) => setOutsourcedPaintingInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-amber-500/40 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <p className="text-[11px] text-slate-300">
                  Kit selecionado marcado como <strong>Cru / Sem Pintura</strong>. Valor somado ao custo interno para abater do lucro líquido.
                </p>
              </div>
            )}

            {/* Summary lines */}
            <div className="space-y-1.5 text-xs border-t border-slate-800 pt-3">
              <div className="flex justify-between text-slate-300">
                <span>Materiais (Vidros + Barras)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyBRL(internalCosts.materialsCost)}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Insumos ({internalCosts.insumosPercent}%)</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyBRL(internalCosts.insumosCost)}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Combustível + Ajudante</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyBRL(internalCosts.fuelCost + internalCosts.helperTotalCost)}
                </span>
              </div>
              {includeArt && (
                <div className="flex justify-between text-slate-300">
                  <span>ART Técnica (custo interno)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyBRL(internalCosts.artCost)}
                  </span>
                </div>
              )}
              {(internalCosts.outsourcedPaintingCost ?? 0) > 0 && (
                <div className="flex justify-between text-amber-200">
                  <span>Pintura Terceirizada (custo interno)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyBRL(internalCosts.outsourcedPaintingCost ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-slate-800">
                <span>Custo Total Interno</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyBRL(internalCosts.totalInternalCost)}
                </span>
              </div>
            </div>

            {/* Margin & Pix Price */}
            <div className="p-4 rounded-xl bg-slate-800/90 border border-slate-700 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <label
                  htmlFor="margin-input"
                  className="text-xs font-semibold text-slate-200"
                >
                  Margem de Lucro Líquida (%)
                </label>
                <input
                  id="margin-input"
                  type="number"
                  min="0"
                  max="85"
                  step="1"
                  value={profitMarginPercent}
                  onChange={(e) =>
                    setProfitMarginPercent(
                      Math.min(85, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="w-24 px-2.5 py-1.5 text-right rounded-lg bg-slate-900 border border-slate-600 text-white font-mono text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-700">
                <div>
                  <div className="text-[11px] text-slate-400">Preço Cliente (Pix)</div>
                  <div className="font-mono text-xl font-bold text-[#00A8E8] tabular-nums">
                    {formatCurrencyBRL(pricing.cashPricePix)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Lucro Líquido Real</div>
                  <div className="font-mono text-xl font-bold text-emerald-400 tabular-nums">
                    {formatCurrencyBRL(pricing.netProfitAtCashPrice)}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Calculadora Reversa de Desconto */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Calculadora Reversa de Desconto
            </h3>
            <p className="text-xs text-slate-500">
              Se eu fechar por R$ X, qual será meu lucro líquido real após custos e taxa InfinitePay?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Valor Fechado (R$)
                </label>
                <input
                  type="number"
                  step="10"
                  min="0"
                  value={reverseTargetPrice}
                  onChange={(e) => setReverseTargetPrice(e.target.value)}
                  placeholder="Ex: 5500"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Forma de Pagamento
                </label>
                <select
                  value={reverseMethod}
                  onChange={(e) => setReverseMethod(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="pix">Pix à vista (0%)</option>
                  <option value="debit">
                    Débito ({settings.infinitePayRates.debit}%)
                  </option>
                  <option value="1x">
                    Crédito 1x ({settings.infinitePayRates.credit1x}%)
                  </option>
                  {Array.from({ length: 11 }, (_, idx) => idx + 2).map((n) => (
                    <option key={n} value={`${n}x`}>
                      Crédito {n}x ({settings.infinitePayRates.installments[n]}%)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {Number(reverseTargetPrice) > 0 && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-slate-500">Líquido Recebido</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrencyBRL(reverseAnalysis.netReceived)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Lucro Líquido</div>
                  <div
                    className={`font-mono font-bold tabular-nums mt-0.5 ${
                      reverseAnalysis.realNetProfit >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {formatCurrencyBRL(reverseAnalysis.realNetProfit)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Margem Real</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {reverseAnalysis.realMarginPercent.toFixed(1)}%
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Tabela InfinitePay (2x a 12x preservando lucro) */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Parcelamento InfinitePay (Lucro Preservado)
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                Débito: {formatCurrencyBRL(pricing.debitPrice)}
              </span>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
              {pricing.installments.map((opt) => (
                <div
                  key={opt.installments}
                  className="px-3 py-2 flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-slate-700 tabular-nums">
                    {opt.installments}x{' '}
                    <span className="text-slate-400 font-mono">
                      (taxa {opt.feePercent}%)
                    </span>
                  </span>
                  <div className="text-right font-mono tabular-nums">
                    <span className="font-semibold text-slate-900">
                      {formatCurrencyBRL(opt.installmentValue)}
                    </span>
                    <span className="text-slate-400 ml-2">
                      ({formatCurrencyBRL(opt.totalPrice)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {/* Modal Resumo Técnico Interno para WhatsApp */}
      {showInternalTextModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="internal-summary-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3
                id="internal-summary-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Resumo Técnico Interno — WhatsApp Equipe ({settings.whatsappTeam})
              </h3>
              <button
                type="button"
                onClick={() => setShowInternalTextModal(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <pre className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap max-h-80 overflow-y-auto">
              {buildInternalSummaryText(currentSnapshotQuote, settings)}
            </pre>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    buildInternalSummaryText(currentSnapshotQuote, settings)
                  );
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#00A8E8] cursor-pointer"
              >
                Copiar Texto
              </button>
              <a
                href={buildInternalSummaryWhatsAppUrl(currentSnapshotQuote, settings)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] text-white text-xs font-semibold"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Abrir WhatsApp da Equipe</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
