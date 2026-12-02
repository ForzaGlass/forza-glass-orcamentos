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
  Paintbrush,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  QUOTE_STATUSES,
  type CatalogProduct,
  type CurtainSegment,
  type CurtainShape,
  type FinishColor,
  type ForzaSettings,
  type GlassType,
  type LeftoverStockItem,
  type PartnerBrand,
  type ProductCategory,
  type Quote,
  type QuoteItem,
  type QuoteStatus,
  type WarrantyEntry,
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
import { Cortina3DPreview } from './Cortina3DPreview';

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

function roundUp5cm(val: number): number {
  if (val <= 0) return 0;
  return Math.ceil(val * 20 - 1e-9) / 20;
}

function parseNum(str: string): number {
  const n = Number(String(str).replace(',', '.').trim());
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

const DEFAULT_WARRANTIES: WarrantyEntry[] = [
  {
    id: 'w-pintura',
    title: 'Pintura / Anodização',
    duration: 12,
    unit: 'Anos',
    description: 'Garantia de fábrica contra descascamento, bolhas e corrosão.',
  },
  {
    id: 'w-instalacao',
    title: 'Instalação e Vedação',
    duration: 1,
    unit: 'Anos',
    description: 'Cobertura técnica contra infiltração, regulagem e alinhamento.',
  },
  {
    id: 'w-acessorios',
    title: 'Acessórios / Roldanas',
    duration: 2,
    unit: 'Anos',
    description: 'Garantia contra defeitos de fabricação nas ferragens e guias.',
  },
];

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
  const [quoteNumber] = useState(
    initialQuote?.quoteNumber ??
      `FG-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`
  );
  const [status, setStatus] = useState<QuoteStatus>(
    initialQuote?.status ?? 'Orçamento Enviado'
  );
  const [clientName, setClientName] = useState(initialQuote?.clientName ?? '');
  const [clientPhone, setClientPhone] = useState(initialQuote?.clientPhone ?? '');
  const [clientAddress, setClientAddress] = useState(initialQuote?.clientAddress ?? '');
  const [visitDatetime] = useState(
    initialQuote?.visitDatetime ?? defaultVisitDatetime()
  );
  const [validityDays, setValidityDays] = useState(
    initialQuote?.validityDays ?? settings.defaultValidityDays
  );
  const [validUntil, setValidUntil] = useState(
    initialQuote?.validUntil ?? addDaysIso(settings.defaultValidityDays)
  );
  const [notes, setNotes] = useState(initialQuote?.notes ?? '');

  const [items, setItems] = useState<QuoteItem[]>(initialQuote?.items ?? []);
  const [warranties, setWarranties] = useState<WarrantyEntry[]>(
    initialQuote?.warranties ??
      initialQuote?.internalCosts?.warranties ??
      DEFAULT_WARRANTIES
  );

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

  const [curtainShape, setCurtainShape] = useState<CurtainShape>('reta');
  const [frontWidthInput, setFrontWidthInput] = useState('3,00');
  const [frontLeavesInput, setFrontLeavesInput] = useState('5');
  const [leftWidthInput, setLeftWidthInput] = useState('1,50');
  const [leftLeavesInput, setLeftLeavesInput] = useState('3');
  const [rightWidthInput, setRightWidthInput] = useState('1,50');
  const [rightLeavesInput, setRightLeavesInput] = useState('3');
  const [heightInput, setHeightInput] = useState('2,20');
  const [qtyInput, setQtyInput] = useState('1');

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

  const [reverseTargetPrice, setReverseTargetPrice] = useState('');
  const [reverseMethod, setReverseMethod] = useState<string>('pix');

  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showInternalTextModal, setShowInternalTextModal] = useState(false);

  const usedLeftoverIds = useMemo(
    () => items.map((i) => i.reusedLeftoverId).filter((x): x is string => Boolean(x)),
    [items]
  );

  const draftItemPreview = useMemo(() => {
    const h = parseNum(heightInput);
    const qty = Math.max(1, Math.round(parseNum(qtyInput) || 1));

    const prod =
      itemMode === 'catalog'
        ? products.find((p) => p.id === selectedProductId)
        : undefined;
    const category = prod ? prod.category : customCategory;
    const isCurtain =
      category === 'Cortina de Vidro' ||
      (prod?.name ?? customName).toLowerCase().includes('sacada') ||
      (prod?.name ?? customName).toLowerCase().includes('cortina');

    const segments: CurtainSegment[] = [];
    if (isCurtain && curtainShape === 'L') {
      segments.push(
        {
          label: 'Lateral',
          widthMeters: parseNum(leftWidthInput),
          glassCount: Math.max(1, Math.round(parseNum(leftLeavesInput) || 1)),
        },
        {
          label: 'Frontal',
          widthMeters: parseNum(frontWidthInput),
          glassCount: Math.max(1, Math.round(parseNum(frontLeavesInput) || 1)),
        }
      );
    } else if (isCurtain && curtainShape === 'U') {
      segments.push(
        {
          label: 'Lateral Esq.',
          widthMeters: parseNum(leftWidthInput),
          glassCount: Math.max(1, Math.round(parseNum(leftLeavesInput) || 1)),
        },
        {
          label: 'Frontal',
          widthMeters: parseNum(frontWidthInput),
          glassCount: Math.max(1, Math.round(parseNum(frontLeavesInput) || 1)),
        },
        {
          label: 'Lateral Dir.',
          widthMeters: parseNum(rightWidthInput),
          glassCount: Math.max(1, Math.round(parseNum(rightLeavesInput) || 1)),
        }
      );
    } else {
      segments.push({
        label: 'Frontal',
        widthMeters: parseNum(frontWidthInput),
        glassCount: Math.max(1, Math.round(parseNum(frontLeavesInput) || 1)),
      });
    }

    const totalWidth = segments.reduce((acc, s) => acc + s.widthMeters, 0);

    const roundedH = roundUp5cm(h);
    const glassAreaM2 = segments.reduce((acc, seg) => {
      if (seg.widthMeters <= 0 || h <= 0) return acc;
      const leaves = Math.max(1, seg.glassCount);
      const leafW = roundUp5cm(seg.widthMeters / leaves);
