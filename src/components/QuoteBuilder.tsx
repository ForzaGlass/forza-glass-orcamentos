import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Pencil,
  X,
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
  ChevronDown,
  Layers,
  Clock,
  Loader2,
  UserCheck,
  Wallet,
  Building2,
  Home,
  Camera,
  UserPlus,
  Upload,
  Wrench,
  Video,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  PROJECT_EXECUTION_STAGES,
  QUOTE_STATUSES,
  type AccessoryCostItem,
  type CatalogProduct,
  type ClientRecord,
  type DepositMode,
  type DepositStatus,
  type DoorMaterialType,
  type DoorOpeningSystem,
  type DoorSpec,
  type FinishColor,
  type ForzaSettings,
  type GlassCurtainConfig,
  type GlassCurtainLateralSide,
  type GlassCurtainLayout,
  type GlassCurtainStackingPoint,
  type GlassType,
  type LeftoverStockItem,
  type PartnerBrand,
  type ProductCategory,
  type ProfitSimulatorMode,
  type ProjectExecutionStage,
  type ProjectWarrantyItem,
  type Quote,
  type QuoteItem,
  type QuotePaymentTerms,
  type QuoteStatus,
  type WarrantyUnit,
} from '../types/forza';
import {
  STANDARD_ACCESSORY_OPTIONS,
  buildCurtainSegmentsFromConfig,
  buildGlassCurtainConfigFromItem,
  calculateAccessoriesTotal,
  calculateBarCutPlan,
  calculateItemFinancials,
  calculateQuoteAccessoriesTotal,
  calculateQuoteFinancials,
  calculateReverseDiscount,
  calculateTemperedGlassMetrics,
  evaluateCurtainGlassRecommendation,
  findCompatibleLeftovers,
  formatAccessoriesSummaryText,
  formatAreaM2,
  formatCep,
  formatCpfCnpj,
  formatCurrencyBRL,
  formatDoorSpecSummary,
  formatEstimatedSheetDimensions,
  formatFloorLevelLabel,
  formatKitVarasLabel,
  formatMeters,
  formatWarrantyDuration,
  isItemWithoutGlass,
  isPremiumPartnerBrand,
  isValidCep,
  mapCurtainLayoutToShape,
  normalizeCepDigits,
  normalizeQuoteItemPhotos,
  normalizeVideoUrl,
  parseDecimalInput,
  parseVideoSource,
  resolveEffectiveExecutionStage,
  resolveGlassCurtainSummary,
  resolveItemGalleryPhotos,
  resolveItemVideoUrl,
  roundCurrency,
} from '../utils/calculations';
import { uploadImageAsset, uploadVideoAsset } from '../services/supabaseClient';
import { lookupAddressByCep } from '../utils/viacep';
import {
  createDefaultWarranties,
  DEFAULT_PROJECT_WARRANTIES,
} from '../data/seedData';
import {
  buildClientProposalUrl,
  buildInternalSummaryText,
  buildInternalSummaryWhatsAppUrl,
} from '../utils/whatsapp';
import { triggerHapticFeedback, useActionFeedback } from '../utils/haptics';
import { ConfirmDeleteModal, useDeleteConfirmation } from './ConfirmDeleteModal';
import { SearchableSelect } from './SearchableSelect';
import { BrandMark, ProductImage } from './BrandVisuals';
import { Cortina3DPreview } from './Cortina3DPreview';
import { CurtainGlassAlertBadge } from './CurtainGlassAlertBadge';
import { WhatsAppDispatchModal } from './WhatsAppDispatchModal';

interface QuoteBuilderProps {
  initialQuote: Quote | null;
  initialClient?: ClientRecord | null;
  clients?: ClientRecord[];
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

const NO_GLASS_OPTION_ID = '__no_glass__';

export const QuoteBuilder: React.FC<QuoteBuilderProps> = ({
  initialQuote,
  initialClient = null,
  clients = [],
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
  const [executionStage, setExecutionStage] = useState<
    ProjectExecutionStage | undefined
  >(initialQuote?.executionStage);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState(
    initialQuote?.clientName ?? initialClient?.name ?? ''
  );
  const [clientDocument, setClientDocument] = useState(
    initialQuote?.clientDocument ?? initialClient?.document ?? ''
  );
  const [clientPhone, setClientPhone] = useState(
    initialQuote?.clientPhone ?? initialClient?.phone ?? ''
  );
  const [clientZipCode, setClientZipCode] = useState(
    initialQuote?.clientZipCode ?? initialClient?.cep ?? ''
  );
  const [clientAddress, setClientAddress] = useState(
    initialQuote?.clientAddress ?? initialClient?.address ?? ''
  );
  const [cepLoading, setCepLoading] = useState(false);
  const [cepFeedback, setCepFeedback] = useState('');

  const [visitDatetime, setVisitDatetime] = useState(
    initialQuote?.visitDatetime ?? defaultVisitDatetime()
  );
  const [executionDeadline, setExecutionDeadline] = useState(
    initialQuote?.executionDeadline || '15 dias úteis'
  );
  const [editingDeadline, setEditingDeadline] = useState(false);

  const [validityDays, setValidityDays] = useState(
    initialQuote?.validityDays ?? settings.defaultValidityDays
  );
  const [validUntil, setValidUntil] = useState(
    initialQuote?.validUntil ?? addDaysIso(settings.defaultValidityDays)
  );
  const [assignedTo, setAssignedTo] = useState(initialQuote?.assignedTo ?? '');
  const [nextContactAt, setNextContactAt] = useState(
    initialQuote?.nextContactAt ?? ''
  );
  const [nextActionLabel, setNextActionLabel] = useState(
    initialQuote?.nextActionLabel ?? ''
  );
  const [amountReceivedInput, setAmountReceivedInput] = useState(() =>
    initialQuote?.amountReceived !== undefined && initialQuote?.amountReceived !== null
      ? String(initialQuote.amountReceived).replace('.', ',')
      : ''
  );
  const [notes, setNotes] = useState(initialQuote?.notes ?? '');

  // Items
  const [items, setItems] = useState<QuoteItem[]>(initialQuote?.items ?? []);

  // Add item form state (Catalog or Custom)
  const [itemMode, setItemMode] = useState<'catalog' | 'custom'>('catalog');
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? '');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<ProductCategory>('Outro');
  const [customBrandId, setCustomBrandId] = useState('');
  const [customBrandName, setCustomBrandName] = useState('');
  const [customDiff, setCustomDiff] = useState('');
  const [customAllow3m, setCustomAllow3m] = useState(true);
  const [customCost3m, setCustomCost3m] = useState('220');
  const [customAllow6m, setCustomAllow6m] = useState(true);
  const [customCost6m, setCustomCost6m] = useState('410');
  const [draftAccessories, setDraftAccessories] = useState<
    { id: string; name: string; costInput: string }[]
  >([]);
  const [customAccessoryNameInput, setCustomAccessoryNameInput] = useState('');
  const [manualKitCostInput, setManualKitCostInput] = useState('');
  const [itemLaborCostInput, setItemLaborCostInput] = useState('');
  const [itemOutsourcedLaborCostInput, setItemOutsourcedLaborCostInput] = useState('');
  const [itemEnvironmentLabelInput, setItemEnvironmentLabelInput] = useState('');
  const [customIsRawUnpainted, setCustomIsRawUnpainted] = useState(false);
  const [itemPhotoUrl, setItemPhotoUrl] = useState(
    () => products[0]?.photoUrl ?? ''
  );
  const [itemDetailPhotos, setItemDetailPhotos] = useState<[string, string]>(() => {
    const details = (products[0]?.detailPhotos ?? []).filter(Boolean).slice(0, 2);
    return [details[0] ?? '', details[1] ?? ''];
  });
  const [itemVideoUrl, setItemVideoUrl] = useState(
    () => products[0]?.videoUrl ?? ''
  );
  const [uploadingItemPhotoKey, setUploadingItemPhotoKey] = useState<string | null>(
    null
  );
  const [uploadingItemVideo, setUploadingItemVideo] = useState(false);
  const [itemPhotoError, setItemPhotoError] = useState('');
  const [itemVideoError, setItemVideoError] = useState('');
  const [itemIsPremium, setItemIsPremium] = useState<boolean>(() => {
    const firstProd = products[0];
    if (!firstProd) return false;
    const firstBrand = firstProd.brandId
      ? brands.find((b) => b.id === firstProd.brandId)
      : undefined;
    return firstProd.isPremium ?? isPremiumPartnerBrand(firstBrand?.name);
  });

  const applyCatalogProductPhotos = (prod?: CatalogProduct) => {
    setItemPhotoUrl(prod?.photoUrl ?? '');
    const details = (prod?.detailPhotos ?? []).filter(Boolean).slice(0, 2);
    setItemDetailPhotos([details[0] ?? '', details[1] ?? '']);
    setItemVideoUrl(prod?.videoUrl ?? '');
    setItemPhotoError('');
    setItemVideoError('');
  };

  const handleUploadItemVideo = async (file?: File) => {
    if (!file) return;
    setItemVideoError('');
    setUploadingItemVideo(true);
    try {
      const url = await uploadVideoAsset(file, 'products');
      setItemVideoUrl(url);
      triggerHapticFeedback('confirm');
    } catch (err) {
      setItemVideoError(
        err instanceof Error
          ? err.message
          : 'Não foi possível anexar este vídeo.'
      );
    } finally {
      setUploadingItemVideo(false);
    }
  };

  const handleUploadItemPhotoSlot = async (
    slot: 'main' | 'detail-0' | 'detail-1',
    file?: File
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setItemPhotoError('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
      return;
    }
    setItemPhotoError('');
    setUploadingItemPhotoKey(slot);
    try {
      const url = await uploadImageAsset(file, 'products');
      if (slot === 'main') {
        setItemPhotoUrl(url);
      } else if (slot === 'detail-0') {
        setItemDetailPhotos((prev) => [url, prev[1]]);
      } else {
        setItemDetailPhotos((prev) => [prev[0], url]);
      }
      triggerHapticFeedback('confirm');
    } catch {
      setItemPhotoError('Não foi possível processar esta foto. Tente outra imagem.');
    } finally {
      setUploadingItemPhotoKey(null);
    }
  };

  const handleUploadMultipleItemPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const currentSlots: [string, string, string] = [
      itemPhotoUrl.trim(),
      itemDetailPhotos[0].trim(),
      itemDetailPhotos[1].trim(),
    ];
    const emptyIndices = currentSlots
      .map((val, idx) => (val === '' ? idx : -1))
      .filter((idx) => idx >= 0);

    if (emptyIndices.length === 0) {
      setItemPhotoError(
        'Você já anexou 3 fotos neste produto. Remova uma foto para adicionar outra.'
      );
      return;
    }

    const imageFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/')
    );
    if (imageFiles.length === 0) {
      setItemPhotoError('Selecione arquivos de imagem válidos (JPG, PNG ou WebP).');
      return;
    }

    setItemPhotoError('');
    setUploadingItemPhotoKey('multi');
    try {
      const chosen = imageFiles.slice(0, emptyIndices.length);
      const uploadedUrls = await Promise.all(
        chosen.map((file) => uploadImageAsset(file, 'products'))
      );
      const nextSlots: [string, string, string] = [...currentSlots];
      uploadedUrls.forEach((url, i) => {
        const targetIdx = emptyIndices[i];
        if (targetIdx !== undefined) {
          nextSlots[targetIdx] = url;
        }
      });
      setItemPhotoUrl(nextSlots[0]);
      setItemDetailPhotos([nextSlots[1], nextSlots[2]]);
      triggerHapticFeedback('confirm');
    } catch {
      setItemPhotoError('Não foi possível processar as imagens selecionadas.');
    } finally {
      setUploadingItemPhotoKey(null);
    }
  };

  const toggleStandardAccessory = (name: string) => {
    triggerHapticFeedback('light');
    setDraftAccessories((prev) => {
      const existingIndex = prev.findIndex(
        (entry) => entry.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (existingIndex >= 0) {
        return prev.filter((_, idx) => idx !== existingIndex);
      }
      return [
        ...prev,
        {
          id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          costInput: '',
        },
      ];
    });
  };

  const addCustomAccessory = () => {
    const trimmed = customAccessoryNameInput.trim();
    if (!trimmed) return;
    triggerHapticFeedback('confirm');
    setDraftAccessories((prev) => {
      if (
        prev.some(
          (entry) => entry.name.trim().toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: trimmed,
          costInput: '',
        },
      ];
    });
    setCustomAccessoryNameInput('');
  };

  const updateAccessoryCost = (id: string, rawValue: string) => {
    const sanitized = rawValue.replace(/[^0-9.,]/g, '');
    setDraftAccessories((prev) =>
      prev.map((entry) =>
        entry.id === id ? { ...entry, costInput: sanitized } : entry
      )
    );
  };

  const removeAccessory = (id: string) => {
    triggerHapticFeedback('light');
    setDraftAccessories((prev) => prev.filter((entry) => entry.id !== id));
  };

  const itemEditorRef = useRef<HTMLElement | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingReusedLeftoverId, setEditingReusedLeftoverId] = useState<string | null>(null);

  const [selectedColor, setSelectedColor] = useState(
    finishColors[0]?.name ?? 'Preto Fosco'
  );
  const [selectedGlassId, setSelectedGlassId] = useState(
    glassTypes[0]?.id ?? NO_GLASS_OPTION_ID
  );
  const [customGlassPrice, setCustomGlassPrice] = useState('');
  const [manualItemTotalInput, setManualItemTotalInput] = useState('');
  const [widthInput, setWidthInput] = useState('3.20');
  const [heightInput, setHeightInput] = useState('2.20');
  const [sheetCountInput, setSheetCountInput] = useState('1');
  const [qtyInput, setQtyInput] = useState('1');

  // Door configurator state (active when category === 'Porta')
  const [doorMaterial, setDoorMaterial] = useState<DoorMaterialType>('aluminio');
  const [doorOpeningSystem, setDoorOpeningSystem] =
    useState<DoorOpeningSystem>('dobradicas');
  const [doorHasGlassDetail, setDoorHasGlassDetail] = useState(false);
  const [doorGlassDetailWidthInput, setDoorGlassDetailWidthInput] = useState('0,30');
  const [doorGlassDetailHeightInput, setDoorGlassDetailHeightInput] = useState('1,80');
  const [doorGlassDetailSheetsInput, setDoorGlassDetailSheetsInput] = useState('1');
  const [doorGlassDetailCostInput, setDoorGlassDetailCostInput] = useState('');

  // Glass Curtain 3D multi-side configurator state
  const [curtainLayout, setCurtainLayout] = useState<GlassCurtainLayout>('straight');
  const [curtainLateralSide, setCurtainLateralSide] =
    useState<GlassCurtainLateralSide>('left');
  const [curtainStackingPoint, setCurtainStackingPoint] =
    useState<GlassCurtainStackingPoint>('left');
  const [leftWidthInput, setLeftWidthInput] = useState('1.40');
  const [leftSheetCountInput, setLeftSheetCountInput] = useState('2');
  const [rightWidthInput, setRightWidthInput] = useState('1.40');
  const [rightSheetCountInput, setRightSheetCountInput] = useState('2');
  const [floorLevelInput, setFloorLevelInput] = useState<string>(() =>
    initialQuote?.floorLevel !== null && initialQuote?.floorLevel !== undefined
      ? String(initialQuote.floorLevel)
      : ''
  );

  // Project Warranties (editable in builder, visible on client proposal & PDF)
  const [warranties, setWarranties] = useState<ProjectWarrantyItem[]>(() =>
    initialQuote?.warranties !== undefined
      ? initialQuote.warranties.map((w) => ({ ...w }))
      : createDefaultWarranties()
  );

  // Payment Terms / Sinal & Restante
  const [depositEnabled, setDepositEnabled] = useState<boolean>(
    initialQuote?.paymentTerms?.depositEnabled ?? false
  );
  const [depositMode, setDepositMode] = useState<DepositMode>(
    initialQuote?.paymentTerms?.depositMode ?? 'percent'
  );
  const [depositValueInput, setDepositValueInput] = useState<string>(() =>
    initialQuote?.paymentTerms?.depositValue !== undefined
      ? String(initialQuote.paymentTerms.depositValue).replace('.', ',')
      : '50'
  );
  const [depositStatus, setDepositStatus] = useState<DepositStatus>(
    initialQuote?.paymentTerms?.depositStatus ?? 'a_pagar'
  );
  const [depositPaidDate, setDepositPaidDate] = useState<string>(
    initialQuote?.paymentTerms?.depositPaidDate ?? ''
  );
  const [allowRemainingInstallments, setAllowRemainingInstallments] = useState<boolean>(
    initialQuote?.paymentTerms?.allowRemainingInstallments ?? true
  );
  const [allowRemainingAfterInstallation, setAllowRemainingAfterInstallation] =
    useState<boolean>(
      initialQuote?.paymentTerms?.allowRemainingAfterInstallation ?? true
    );
  const [showItemPricesToClient, setShowItemPricesToClient] = useState<boolean>(
    initialQuote?.showItemPricesToClient ?? false
  );
  const [groupIdenticalProductsInProposal, setGroupIdenticalProductsInProposal] =
    useState<boolean>(initialQuote?.groupIdenticalProductsInProposal ?? true);

  // Internal expenses & profit (all string inputs supporting comma and dot)
  // Note: When editing an existing quote with generalLaborCost defined, use generalLaborCost so itemsLaborCost isn't double-counted.
  const [laborInstallationInput, setLaborInstallationInput] = useState<string>(() => {
    if (!initialQuote) return '';
    const general =
      initialQuote.internalCosts.generalLaborCost !== undefined
        ? initialQuote.internalCosts.generalLaborCost
        : initialQuote.internalCosts.laborInstallationCost ?? 0;
    return general > 0 ? String(general).replace('.', ',') : '';
  });
  const [insumosPercentInput, setInsumosPercentInput] = useState<string>(() =>
    initialQuote ? String(initialQuote.internalCosts.insumosPercent ?? 0) : '0'
  );
  const [fuelCostInput, setFuelCostInput] = useState<string>(() =>
    initialQuote ? String(initialQuote.internalCosts.fuelCost ?? 0) : '0'
  );
  const [helperDailyCountInput, setHelperDailyCountInput] = useState<string>(() =>
    initialQuote ? String(initialQuote.internalCosts.helperDailyCount ?? 0) : '0'
  );
  const [helperDailyRateInput, setHelperDailyRateInput] = useState<string>(() =>
    String(initialQuote?.internalCosts.helperDailyRate ?? settings.helperDailyRate)
  );
  const [includeArt, setIncludeArt] = useState(
    initialQuote?.internalCosts.includeArt ?? false
  );
  const [showExtraExpenses, setShowExtraExpenses] = useState(() =>
    Boolean(
      initialQuote &&
        (initialQuote.internalCosts.insumosPercent > 0 ||
          initialQuote.internalCosts.fuelCost > 0 ||
          initialQuote.internalCosts.helperDailyCount > 0 ||
          initialQuote.internalCosts.includeArt)
    )
  );
  const [outsourcedPaintingInput, setOutsourcedPaintingInput] = useState(
    initialQuote?.internalCosts.outsourcedPaintingCost
      ? String(initialQuote.internalCosts.outsourcedPaintingCost)
      : ''
  );
  const [profitMode, setProfitMode] = useState<ProfitSimulatorMode>(
    initialQuote?.internalCosts.profitMode ?? 'percent'
  );
  const [profitPercentInput, setProfitPercentInput] = useState<string>(() =>
    String(initialQuote?.internalCosts.profitMarginPercent ?? 30)
  );
  const [profitFixedInput, setProfitFixedInput] = useState<string>(() =>
    initialQuote?.internalCosts.profitFixedValue !== undefined
      ? String(initialQuote.internalCosts.profitFixedValue)
      : ''
  );

  // Reverse Discount Calculator
  const [reverseTargetPrice, setReverseTargetPrice] = useState('');
  const [reverseMethod, setReverseMethod] = useState<string>('pix');

  // Feedback & tactile confirmation states
  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showInternalTextModal, setShowInternalTextModal] = useState(false);
  const [showClientWhatsAppModal, setShowClientWhatsAppModal] = useState(false);
  const [lightboxLeadPhoto, setLightboxLeadPhoto] = useState<string | null>(null);
  const [showWarrantyMenu, setShowWarrantyMenu] = useState(false);
  const warrantyMenuRef = useRef<HTMLDivElement | null>(null);
  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(950);
  const {
    pulsingKey: pulsingDeleteKey,
    pending: pendingDelete,
    requestDelete,
    cancelDelete,
    clearPending: clearPendingDelete,
  } = useDeleteConfirmation<
    | { kind: 'item'; id: string }
    | { kind: 'warranty'; id: string }
  >();

  useEffect(() => {
    if (!showWarrantyMenu) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        warrantyMenuRef.current &&
        !warrantyMenuRef.current.contains(event.target as Node)
      ) {
        setShowWarrantyMenu(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowWarrantyMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showWarrantyMenu]);

  const usedLeftoverIds = useMemo(
    () => items.map((i) => i.reusedLeftoverId).filter((x): x is string => Boolean(x)),
    [items]
  );

  // Live preview of the item being added (so user sees 3m/6m cut, 3D curtain & leftover match before adding!)
  const draftItemPreview = useMemo(() => {
    const frontW = parseDecimalInput(widthInput);
    const h = parseDecimalInput(heightInput);
    const frontSheets = Math.max(1, Math.round(parseDecimalInput(sheetCountInput) || 1));
    const leftW = parseDecimalInput(leftWidthInput);
    const leftSheets = Math.max(1, Math.round(parseDecimalInput(leftSheetCountInput) || 1));
    const rightW = parseDecimalInput(rightWidthInput);
    const rightSheets = Math.max(1, Math.round(parseDecimalInput(rightSheetCountInput) || 1));
    const qty = Math.max(1, Math.round(parseDecimalInput(qtyInput) || 1));

    const prod =
      itemMode === 'catalog'
        ? products.find((p) => p.id === selectedProductId)
        : undefined;
    const customSelectedBrand =
      itemMode === 'custom' && customBrandId && customBrandId !== '__other__'
        ? brands.find((b) => b.id === customBrandId)
        : undefined;
    const brand = prod?.brandId
      ? brands.find((b) => b.id === prod.brandId)
      : customSelectedBrand;
    const activeCategory = prod ? prod.category : customCategory;
    const isGlassCurtain = activeCategory === 'Cortina de Vidro';
    const isDoor = activeCategory === 'Porta';
    const hasDoorGlassDetail =
      isDoor && doorMaterial === 'aluminio' && doorHasGlassDetail;
    const doorDetailW = hasDoorGlassDetail
      ? parseDecimalInput(doorGlassDetailWidthInput)
      : 0;
    const doorDetailH = hasDoorGlassDetail
      ? parseDecimalInput(doorGlassDetailHeightInput)
      : 0;
    const doorDetailSheets = Math.max(
      1,
      Math.round(parseDecimalInput(doorGlassDetailSheetsInput) || 1)
    );
    const hasDoorDetailDimensions =
      hasDoorGlassDetail && doorDetailW > 0 && doorDetailH > 0;

    const isNoGlass =
      hasDoorGlassDetail
        ? false
        : selectedGlassId === NO_GLASS_OPTION_ID ||
          (isDoor && doorMaterial === 'aluminio' && !doorHasGlassDetail);
    const legacyManualDetailCost =
      hasDoorGlassDetail &&
      !hasDoorDetailDimensions &&
      doorGlassDetailCostInput.trim() !== ''
        ? parseDecimalInput(doorGlassDetailCostInput)
        : null;

    const doorSpec: DoorSpec | null = isDoor
      ? {
          material: doorMaterial,
          openingSystem: doorOpeningSystem,
          ...(doorMaterial === 'aluminio'
            ? {
                hasGlassDetail: doorHasGlassDetail,
                ...(hasDoorDetailDimensions
                  ? {
                      glassDetailWidthMeters: doorDetailW,
                      glassDetailHeightMeters: doorDetailH,
                      glassDetailSheetCount: doorDetailSheets,
                    }
                  : {}),
                ...(legacyManualDetailCost !== null
                  ? { glassDetailCost: legacyManualDetailCost }
                  : {}),
              }
            : {}),
        }
      : null;

    const glassCurtainConfig: GlassCurtainConfig | null = isGlassCurtain
      ? {
          layout: curtainLayout,
          lateralSide: curtainLateralSide,
          stackingPoint: curtainStackingPoint,
          frontWidthMeters: frontW,
          frontSheetCount: frontSheets,
          leftWidthMeters: leftW,
          leftSheetCount: leftSheets,
          rightWidthMeters: rightW,
          rightSheetCount: rightSheets,
          heightMeters: h,
        }
      : null;

    const curtainSummary = glassCurtainConfig
      ? resolveGlassCurtainSummary(glassCurtainConfig)
      : null;
    const w = curtainSummary ? curtainSummary.totalLinearWidthMeters : frontW;
    const sheetCount = curtainSummary ? curtainSummary.totalSheetCount : frontSheets;

    const glass = isNoGlass
      ? undefined
      : glassTypes.find((g) => g.id === selectedGlassId);
    const glassBrand = !isNoGlass && glass?.brandId
      ? brands.find((b) => b.id === glass.brandId)
      : undefined;
    const manualGlassCost = legacyManualDetailCost;
    const glassPrice =
      isNoGlass || manualGlassCost !== null
        ? 0
        : customGlassPrice !== ''
        ? parseDecimalInput(customGlassPrice)
        : glass?.pricePerM2 ?? 0;

    const manualKitCost =
      manualKitCostInput.trim() !== ''
        ? parseDecimalInput(manualKitCostInput)
        : null;
    const disableBarCutForDoor =
      isDoor && (itemMode === 'custom' || manualKitCost !== null);
    const allow3m = disableBarCutForDoor ? false : prod ? prod.allow3m : customAllow3m;
    const cost3m = disableBarCutForDoor
      ? 0
      : prod
      ? prod.cost3m
      : parseDecimalInput(customCost3m);
    const allow6m = disableBarCutForDoor ? false : prod ? prod.allow6m : customAllow6m;
    const cost6m = disableBarCutForDoor
      ? 0
      : prod
      ? prod.cost6m
      : parseDecimalInput(customCost6m);
    const catalogMissingKitPrice =
      Boolean(prod) &&
      (!prod?.allow3m || (prod?.cost3m ?? 0) <= 0) &&
      (!prod?.allow6m || (prod?.cost6m ?? 0) <= 0);
    const accessoryItems: AccessoryCostItem[] = draftAccessories
      .map((entry) => ({
        id: entry.id,
        name: entry.name.trim(),
        cost: roundCurrency(Math.max(0, parseDecimalInput(entry.costInput))),
      }))
      .filter((entry) => entry.name.length > 0);
    const extraCost = calculateAccessoriesTotal(accessoryItems, 0);
    const itemLaborCost = parseDecimalInput(itemLaborCostInput);
    const itemOutsourcedLaborCost = parseDecimalInput(itemOutsourcedLaborCostInput);
    const manualTotalCost =
      manualItemTotalInput.trim() !== ''
        ? parseDecimalInput(manualItemTotalInput)
        : null;
    const isRawUnpainted =
      itemMode === 'catalog' ? Boolean(prod?.isRawUnpainted) : customIsRawUnpainted;

    const editingLeftover =
      editingItemId && editingReusedLeftoverId
        ? leftovers.find((l) => l.id === editingReusedLeftoverId) ?? null
        : null;

    const rawCutPlan = calculateBarCutPlan({
      widthMeters: w,
      allow3m,
      cost3m,
      allow6m,
      cost6m,
      reusedLeftover: disableBarCutForDoor ? null : editingLeftover,
    });
    const cutPlan =
      isDoor && manualKitCost !== null
        ? {
            ...rawCutPlan,
            newLeftoverMeters: 0,
            summaryText: 'Custo total do alumínio informado',
          }
        : rawCutPlan;

    const compatible = disableBarCutForDoor
      ? []
      : findCompatibleLeftovers(
          leftovers,
          {
            productId: prod?.id ?? null,
            productName: prod ? prod.name : customName,
            brandName: brand?.name ?? customBrandName,
            colorName: selectedColor,
          },
          editingItemId
            ? usedLeftoverIds.filter((id) => id !== editingReusedLeftoverId)
            : usedLeftoverIds
        );

    const financials = calculateItemFinancials({
      widthMeters: w,
      heightMeters: h,
      sheetCount,
      quantity: qty,
      glassPricePerM2: glassPrice,
      manualGlassCost,
      noGlass: isNoGlass,
      glassDimensionsOverride: hasDoorDetailDimensions
        ? {
            widthMeters: doorDetailW,
            heightMeters: doorDetailH,
            sheetCount: doorDetailSheets,
          }
        : null,
      manualKitCost,
      extraMaterialCost: extraCost,
      manualTotalCost,
      laborCost: itemLaborCost,
      outsourcedLaborCost: itemOutsourcedLaborCost,
      cutPlan,
      glassCurtainConfig,
    });

    const floorLevel =
      floorLevelInput.trim() !== ''
        ? Math.max(0, Math.round(Number(floorLevelInput)))
        : null;

    const glassRecommendation = evaluateCurtainGlassRecommendation({
      category: activeCategory,
      floorLevel,
      widthMeters: w,
      heightMeters: h,
      sheetCount,
      glassCurtainConfig,
      glassThicknessMm: glass?.thicknessMm ?? null,
      glassTypeName: glass?.name ?? 'Vidro Personalizado',
    });

    const recommended10mmGlass =
      glassTypes.find(
        (g) => g.thicknessMm >= 10 && /temperado.*incolor|incolor.*temperado/i.test(g.name)
      ) ??
      glassTypes.find((g) => g.thicknessMm >= 10) ??
      null;

    return {
      w,
      h,
      sheetCount,
      qty,
      floorLevel,
      activeCategory,
      isGlassCurtain,
      isDoor,
      doorSpec,
      hasDoorGlassDetail,
      hasDoorDetailDimensions,
      doorDetailW,
      doorDetailH,
      doorDetailSheets,
      isNoGlass,
      manualGlassCost,
      glassCurtainConfig,
      curtainSummary,
      glassRecommendation,
      recommended10mmGlass,
      prod,
      brand,
      glass,
      glassBrand,
      glassPrice,
      allow3m,
      cost3m,
      allow6m,
      cost6m,
      manualKitCost,
      catalogMissingKitPrice,
      extraCost,
      accessoryItems,
      itemLaborCost,
      itemOutsourcedLaborCost,
      manualTotalCost,
      isRawUnpainted,
      cutPlan,
      compatible,
      financials,
    };
  }, [
    widthInput,
    heightInput,
    sheetCountInput,
    leftWidthInput,
    leftSheetCountInput,
    rightWidthInput,
    rightSheetCountInput,
    floorLevelInput,
    curtainLayout,
    curtainLateralSide,
    curtainStackingPoint,
    qtyInput,
    itemMode,
    products,
    selectedProductId,
    customCategory,
    customBrandId,
    brands,
    glassTypes,
    selectedGlassId,
    customGlassPrice,
    doorMaterial,
    doorOpeningSystem,
    doorHasGlassDetail,
    doorGlassDetailWidthInput,
    doorGlassDetailHeightInput,
    doorGlassDetailSheetsInput,
    doorGlassDetailCostInput,
    manualKitCostInput,
    itemLaborCostInput,
    itemOutsourcedLaborCostInput,
    manualItemTotalInput,
    editingItemId,
    editingReusedLeftoverId,
    customAllow3m,
    customCost3m,
    customAllow6m,
    customCost6m,
    draftAccessories,
    customIsRawUnpainted,
    leftovers,
    customName,
    customBrandName,
    selectedColor,
    usedLeftoverIds,
  ]);

  const handleCancelEditItem = () => {
    setEditingItemId(null);
    setEditingReusedLeftoverId(null);
    setCustomGlassPrice('');
    setManualKitCostInput('');
    setItemLaborCostInput('');
    setItemOutsourcedLaborCostInput('');
    setItemEnvironmentLabelInput('');
    setDraftAccessories([]);
    setCustomAccessoryNameInput('');
    setManualItemTotalInput('');
    setDoorHasGlassDetail(false);
    setDoorGlassDetailWidthInput('0,30');
    setDoorGlassDetailHeightInput('1,80');
    setDoorGlassDetailSheetsInput('1');
    setDoorGlassDetailCostInput('');
    setItemPhotoError('');
    setItemVideoError('');
    if (itemMode === 'catalog') {
      applyCatalogProductPhotos(products.find((p) => p.id === selectedProductId));
    } else {
      setItemPhotoUrl('');
      setItemDetailPhotos(['', '']);
      setItemVideoUrl('');
    }
  };

  const handleStartEditItem = (item: QuoteItem) => {
    const toComma = (val: number) => String(val).replace('.', ',');
    setFormError('');
    setItemPhotoError('');
    setEditingItemId(item.id);
    setEditingReusedLeftoverId(item.reusedLeftoverId ?? null);

    const catalogMatch =
      !item.isCustom && item.productId
        ? products.find((p) => p.id === item.productId)
        : undefined;

    if (catalogMatch) {
      setItemMode('catalog');
      setSelectedProductId(catalogMatch.id);
    } else {
      setItemMode('custom');
      setCustomName(item.productName);
      setCustomCategory(item.category);
      if (item.brandId && brands.some((b) => b.id === item.brandId)) {
        setCustomBrandId(item.brandId);
        setCustomBrandName('');
      } else if (item.brandName) {
        const matchedByName = brands.find(
          (b) => b.name.toLowerCase() === item.brandName.trim().toLowerCase()
        );
        if (matchedByName) {
          setCustomBrandId(matchedByName.id);
          setCustomBrandName('');
        } else {
          setCustomBrandId('__other__');
          setCustomBrandName(item.brandName);
        }
      } else {
        setCustomBrandId('');
        setCustomBrandName('');
      }
      setCustomDiff(item.technicalDifferentials ?? '');
      setCustomAllow3m(item.allow3m);
      setCustomCost3m(toComma(item.cost3m));
      setCustomAllow6m(item.allow6m);
      setCustomCost6m(toComma(item.cost6m));
      setCustomIsRawUnpainted(Boolean(item.isRawUnpainted));
    }

    const restoredMain =
      (item.photoUrl || catalogMatch?.photoUrl || '').trim();
    const restoredDetails = (
      item.detailPhotos && item.detailPhotos.length > 0
        ? item.detailPhotos
        : catalogMatch?.detailPhotos ?? []
    )
      .filter(Boolean)
      .slice(0, 2);
    setItemPhotoUrl(restoredMain);
    setItemDetailPhotos([restoredDetails[0] ?? '', restoredDetails[1] ?? '']);
    setItemVideoUrl((item.videoUrl || catalogMatch?.videoUrl || '').trim());
    setItemVideoError('');

    setManualKitCostInput(
      item.manualKitCost !== null && item.manualKitCost !== undefined
        ? toComma(item.manualKitCost)
        : ''
    );
    setItemLaborCostInput(
      item.laborCost && item.laborCost > 0 ? toComma(item.laborCost) : ''
    );
    setItemOutsourcedLaborCostInput(
      item.outsourcedLaborCost && item.outsourcedLaborCost > 0
        ? toComma(item.outsourcedLaborCost)
        : ''
    );
    setItemEnvironmentLabelInput(item.environmentLabel ?? '');

    if (item.doorSpec) {
      setDoorMaterial(item.doorSpec.material);
      setDoorOpeningSystem(item.doorSpec.openingSystem);
      const hasDetail = Boolean(
        item.doorSpec.material === 'aluminio' && item.doorSpec.hasGlassDetail
      );
      setDoorHasGlassDetail(hasDetail);
      const dw = item.doorSpec.glassDetailWidthMeters ?? 0;
      const dh = item.doorSpec.glassDetailHeightMeters ?? 0;
      const ds = item.doorSpec.glassDetailSheetCount ?? 1;
      if (hasDetail && dw > 0 && dh > 0) {
        setDoorGlassDetailWidthInput(toComma(dw));
        setDoorGlassDetailHeightInput(toComma(dh));
        setDoorGlassDetailSheetsInput(String(Math.max(1, Math.round(ds))));
        setDoorGlassDetailCostInput('');
      } else {
        setDoorGlassDetailWidthInput(hasDetail ? '' : '0,30');
        setDoorGlassDetailHeightInput(hasDetail ? '' : '1,80');
        setDoorGlassDetailSheetsInput('1');
        const detailVal =
          item.doorSpec.glassDetailCost ??
          (item.manualGlassCost !== null && item.manualGlassCost !== undefined
            ? item.manualGlassCost
            : 0);
        setDoorGlassDetailCostInput(hasDetail && detailVal > 0 ? toComma(detailVal) : '');
      }
    } else {
      setDoorMaterial('aluminio');
      setDoorOpeningSystem('dobradicas');
      setDoorHasGlassDetail(false);
      setDoorGlassDetailWidthInput('0,30');
      setDoorGlassDetailHeightInput('1,80');
      setDoorGlassDetailSheetsInput('1');
      setDoorGlassDetailCostInput('');
    }

    setItemIsPremium(Boolean(item.isPremium));
    setSelectedColor(item.colorName);
    const itemNoGlass = isItemWithoutGlass(item);
    setSelectedGlassId(
      itemNoGlass ? NO_GLASS_OPTION_ID : item.glassTypeId ?? ''
    );

    const catalogGlass =
      !itemNoGlass && item.glassTypeId
        ? glassTypes.find((g) => g.id === item.glassTypeId)
        : undefined;
    const isLegacyFixedDoorDetail =
      Boolean(item.doorSpec?.hasGlassDetail) &&
      !(
        (item.doorSpec?.glassDetailWidthMeters ?? 0) > 0 &&
        (item.doorSpec?.glassDetailHeightMeters ?? 0) > 0
      ) &&
      (item.manualGlassCost ?? 0) > 0;
    if (itemNoGlass || isLegacyFixedDoorDetail) {
      setCustomGlassPrice('');
    } else if (
      !catalogGlass ||
      Math.abs((catalogGlass.pricePerM2 ?? 0) - (item.glassPricePerM2 ?? 0)) > 0.005
    ) {
      setCustomGlassPrice(toComma(item.glassPricePerM2));
    } else {
      setCustomGlassPrice('');
    }

    if (item.accessoryItems && item.accessoryItems.length > 0) {
      setDraftAccessories(
        item.accessoryItems.map((acc) => ({
          id: acc.id,
          name: acc.name,
          costInput: acc.cost > 0 ? toComma(acc.cost) : '',
        }))
      );
    } else if ((item.extraMaterialCost ?? 0) > 0) {
      setDraftAccessories([
        {
          id: 'acc-legacy',
          name: 'Acessórios / Extras gerais',
          costInput: toComma(item.extraMaterialCost),
        },
      ]);
    } else {
      setDraftAccessories([]);
    }
    setCustomAccessoryNameInput('');
    setManualItemTotalInput(
      item.manualTotalCost !== null && item.manualTotalCost !== undefined
        ? toComma(item.manualTotalCost)
        : ''
    );
    setQtyInput(String(Math.max(1, item.quantity || 1)));

    const curtainCfg = buildGlassCurtainConfigFromItem(item);
    if (curtainCfg) {
      setCurtainLayout(curtainCfg.layout);
      setCurtainLateralSide(curtainCfg.lateralSide);
      setCurtainStackingPoint(curtainCfg.stackingPoint);
      setWidthInput(toComma(curtainCfg.frontWidthMeters));
      setSheetCountInput(String(Math.max(1, curtainCfg.frontSheetCount)));
      setLeftWidthInput(toComma(curtainCfg.leftWidthMeters || 1.4));
      setLeftSheetCountInput(String(Math.max(1, curtainCfg.leftSheetCount || 2)));
      setRightWidthInput(toComma(curtainCfg.rightWidthMeters || 1.4));
      setRightSheetCountInput(String(Math.max(1, curtainCfg.rightSheetCount || 2)));
      setHeightInput(toComma(curtainCfg.heightMeters));
    } else {
      setWidthInput(toComma(item.widthMeters));
      setHeightInput(toComma(item.heightMeters));
      setSheetCountInput(String(Math.max(1, item.sheetCount ?? 1)));
    }
    setFloorLevelInput(
      item.floorLevel !== null && item.floorLevel !== undefined
        ? String(item.floorLevel)
        : ''
    );

    requestAnimationFrame(() => {
      itemEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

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

    const activeLeftover =
      reusedLeftover ??
      (editingItemId && editingReusedLeftoverId
        ? leftovers.find((l) => l.id === editingReusedLeftoverId) ?? null
        : null);

    const disableBarsForDoor =
      d.isDoor && (itemMode === 'custom' || d.manualKitCost !== null);
    const rawCutPlan = calculateBarCutPlan({
      widthMeters: d.w,
      allow3m: disableBarsForDoor ? false : d.allow3m,
      cost3m: disableBarsForDoor ? 0 : d.cost3m,
      allow6m: disableBarsForDoor ? false : d.allow6m,
      cost6m: disableBarsForDoor ? 0 : d.cost6m,
      reusedLeftover: disableBarsForDoor ? null : activeLeftover,
    });
    const cutPlan =
      d.isDoor && d.manualKitCost !== null
        ? {
            ...rawCutPlan,
            newLeftoverMeters: 0,
            summaryText: 'Custo total do alumínio informado',
          }
        : rawCutPlan;

    const financials = calculateItemFinancials({
      widthMeters: d.w,
      heightMeters: d.h,
      sheetCount: d.sheetCount,
      quantity: d.qty,
      glassPricePerM2: d.glassPrice,
      manualGlassCost: d.manualGlassCost,
      noGlass: d.isNoGlass,
      glassDimensionsOverride: d.hasDoorDetailDimensions
        ? {
            widthMeters: d.doorDetailW,
            heightMeters: d.doorDetailH,
            sheetCount: d.doorDetailSheets,
          }
        : null,
      manualKitCost: d.manualKitCost,
      extraMaterialCost: d.extraCost,
      manualTotalCost: d.manualTotalCost,
      laborCost: d.itemLaborCost,
      outsourcedLaborCost: d.itemOutsourcedLaborCost,
      cutPlan,
      glassCurtainConfig: d.glassCurtainConfig,
    });

    const existingEditingItem = editingItemId
      ? items.find((i) => i.id === editingItemId)
      : undefined;

    const resolvedGlassTypeName = d.isNoGlass
      ? 'Sem vidro'
      : d.hasDoorGlassDetail
      ? d.glass
        ? `${d.glass.name} (Detalhe na porta)`
        : 'Detalhe em Vidro'
      : d.glass?.name ?? 'Vidro Personalizado';

    const nextItem: QuoteItem = {
      id:
        editingItemId ??
        `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isCustom: itemMode === 'custom',
      productId: d.prod?.id ?? null,
      productName,
      environmentLabel: itemEnvironmentLabelInput.trim() || undefined,
      category: d.prod ? d.prod.category : customCategory,
      brandId: d.brand?.id ?? null,
      brandName: d.brand ? d.brand.name : customBrandName.trim(),
      brandLogoUrl: d.brand?.logoUrl ?? existingEditingItem?.brandLogoUrl ?? '',
      brandCertificationSeal:
        d.brand?.certificationSeal ??
        existingEditingItem?.brandCertificationSeal ??
        '',
      ...normalizeQuoteItemPhotos(itemPhotoUrl, itemDetailPhotos),
      videoUrl: normalizeVideoUrl(itemVideoUrl) || undefined,
      technicalDifferentials: d.prod
        ? d.prod.technicalDifferentials
        : customDiff.trim(),
      colorName: selectedColor,
      glassTypeId: d.isNoGlass ? null : d.glass?.id ?? null,
      glassTypeName: resolvedGlassTypeName,
      glassThicknessMm: d.isNoGlass ? null : d.glass?.thicknessMm ?? null,
      glassPricePerM2:
        d.isNoGlass || d.manualGlassCost !== null ? 0 : d.glassPrice,
      manualGlassCost: d.manualGlassCost,
      doorSpec: d.doorSpec,
      floorLevel: d.isGlassCurtain ? d.floorLevel : null,
      glassBrandId: d.isNoGlass ? null : d.glassBrand?.id ?? null,
      glassBrandName: d.isNoGlass ? '' : d.glassBrand?.name ?? '',
      glassBrandLogoUrl: d.isNoGlass ? '' : d.glassBrand?.logoUrl ?? '',
      glassBrandCertificationSeal: d.isNoGlass
        ? ''
        : d.glassBrand?.certificationSeal ?? '',
      widthMeters: d.w,
      heightMeters: d.h,
      sheetCount: d.sheetCount,
      billedSheetWidthMeters: financials.glassMetrics.billedSheetWidthMeters,
      billedSheetHeightMeters: financials.glassMetrics.billedSheetHeightMeters,
      billedAreaM2: financials.glassMetrics.totalBilledAreaM2,
      glassAreaM2: financials.glassMetrics.totalBilledAreaM2,
      curtainShape: d.glassCurtainConfig
        ? mapCurtainLayoutToShape(d.glassCurtainConfig.layout)
        : undefined,
      curtainSegments: d.glassCurtainConfig
        ? buildCurtainSegmentsFromConfig(d.glassCurtainConfig)
        : undefined,
      glassCurtainConfig: d.glassCurtainConfig,
      quantity: d.qty,
      allow3m: disableBarsForDoor ? false : d.allow3m,
      cost3m: disableBarsForDoor ? 0 : d.cost3m,
      allow6m: disableBarsForDoor ? false : d.allow6m,
      cost6m: disableBarsForDoor ? 0 : d.cost6m,
      manualKitCost: d.manualKitCost,
      extraMaterialCost: d.extraCost,
      accessoryItems:
        d.accessoryItems.length > 0 ? d.accessoryItems : undefined,
      manualTotalCost: d.manualTotalCost,
      laborCost: financials.laborCost,
      outsourcedLaborCost: financials.outsourcedLaborCost,
      isRawUnpainted: d.isRawUnpainted,
      isPremium: itemIsPremium,
      reusedLeftoverId: disableBarsForDoor ? null : activeLeftover?.id ?? null,
      cutPlan,
      glassCost: financials.glassCost,
      kitCost: financials.kitCost,
      totalItemCost: financials.totalItemCost,
    };

    const wasEditing = Boolean(editingItemId);
    if (editingItemId) {
      setItems((prev) =>
        prev.map((it) => (it.id === editingItemId ? nextItem : it))
      );
      setEditingItemId(null);
      setEditingReusedLeftoverId(null);
      setSavedNotice('Item do orçamento atualizado!');
      setTimeout(() => setSavedNotice(''), 2500);
    } else {
      setItems((prev) => [...prev, nextItem]);
    }

    triggerHapticFeedback('confirm');
    triggerVisualFeedback(
      reusedLeftover ? 'reuse-leftover' : wasEditing ? 'submit-item' : 'submit-item'
    );

    setCustomGlassPrice('');
    setManualKitCostInput('');
    setItemLaborCostInput('');
    setItemOutsourcedLaborCostInput('');
    setItemEnvironmentLabelInput('');
    setDraftAccessories([]);
    setCustomAccessoryNameInput('');
    setManualItemTotalInput('');
    setDoorHasGlassDetail(false);
    setDoorGlassDetailWidthInput('0,30');
    setDoorGlassDetailHeightInput('1,80');
    setDoorGlassDetailSheetsInput('1');
    setDoorGlassDetailCostInput('');
    setItemPhotoError('');
    setItemVideoError('');
    if (itemMode === 'custom') {
      setCustomName('');
      setCustomBrandId('');
      setCustomBrandName('');
      setCustomDiff('');
      setCustomIsRawUnpainted(false);
      setItemIsPremium(false);
      setItemPhotoUrl('');
      setItemDetailPhotos(['', '']);
      setItemVideoUrl('');
    } else {
      applyCatalogProductPhotos(d.prod);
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
        const hasDoorDetailDims =
          item.doorSpec?.material === 'aluminio' &&
          item.doorSpec?.hasGlassDetail &&
          (item.doorSpec.glassDetailWidthMeters ?? 0) > 0 &&
          (item.doorSpec.glassDetailHeightMeters ?? 0) > 0;
        const financials = calculateItemFinancials({
          widthMeters: item.widthMeters,
          heightMeters: item.heightMeters,
          sheetCount: item.sheetCount,
          quantity: item.quantity,
          glassPricePerM2: item.glassPricePerM2,
          manualGlassCost: item.manualGlassCost,
          noGlass: isItemWithoutGlass(item),
          glassDimensionsOverride: hasDoorDetailDims
            ? {
                widthMeters: item.doorSpec!.glassDetailWidthMeters!,
                heightMeters: item.doorSpec!.glassDetailHeightMeters!,
                sheetCount: item.doorSpec!.glassDetailSheetCount ?? 1,
              }
            : null,
          manualKitCost: item.manualKitCost,
          extraMaterialCost: item.extraMaterialCost,
          manualTotalCost: item.manualTotalCost,
          laborCost: item.laborCost,
          outsourcedLaborCost: item.outsourcedLaborCost,
          cutPlan,
          glassCurtainConfig: item.glassCurtainConfig,
        });
        return {
          ...item,
          reusedLeftoverId: leftover?.id ?? null,
          cutPlan,
          billedSheetWidthMeters: financials.glassMetrics.billedSheetWidthMeters,
          billedSheetHeightMeters: financials.glassMetrics.billedSheetHeightMeters,
          billedAreaM2: financials.glassMetrics.totalBilledAreaM2,
          glassCost: financials.glassCost,
          kitCost: financials.kitCost,
          laborCost: financials.laborCost,
          totalItemCost: financials.totalItemCost,
        };
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (editingItemId === id) {
      handleCancelEditItem();
    }
  };

  const missingDefaultWarranties = useMemo(() => {
    const existingTitles = new Set(
      warranties.map((w) => w.title.trim().toLowerCase())
    );
    return DEFAULT_PROJECT_WARRANTIES.filter(
      (dw) => !existingTitles.has(dw.title.trim().toLowerCase())
    );
  }, [warranties]);

  const handleAddBlankWarranty = () => {
    setWarranties((prev) => [
      ...prev,
      {
        id: `war-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: '',
        duration: 1,
        unit: 'Anos',
      },
    ]);
    setShowWarrantyMenu(false);
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('add-warranty');
  };

  const handleAddStandardWarranty = (template: ProjectWarrantyItem) => {
    setWarranties((prev) => [
      ...prev,
      {
        ...template,
        id: `war-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    ]);
    setShowWarrantyMenu(false);
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('add-warranty');
  };

  const handleRestoreMissingWarranties = () => {
    if (missingDefaultWarranties.length === 0) return;
    setWarranties((prev) => [
      ...prev,
      ...missingDefaultWarranties.map((template, idx) => ({
        ...template,
        id: `war-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
    ]);
    setShowWarrantyMenu(false);
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('add-warranty');
  };

  const handleUpdateWarranty = (
    id: string,
    patch: Partial<ProjectWarrantyItem>
  ) => {
    setWarranties((prev) =>
      prev.map((w) => (w.id === id ? { ...w, ...patch } : w))
    );
  };

  const handleRemoveWarranty = (id: string) => {
    setWarranties((prev) => prev.filter((w) => w.id !== id));
  };

  const handleConfirmPendingDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.payload.kind === 'item') {
      handleRemoveItem(pendingDelete.payload.id);
    } else {
      handleRemoveWarranty(pendingDelete.payload.id);
    }
    triggerHapticFeedback('light');
    clearPendingDelete();
  };

  const outsourcedPaintingCost = parseDecimalInput(outsourcedPaintingInput);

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
    () => [
      {
        value: NO_GLASS_OPTION_ID,
        label: 'Sem vidro (somente alumínio / estrutura)',
        subtitle: 'Não contabiliza m² nem valor de vidro neste item',
        badge: 'Sem vidro',
        rightText: 'R$ 0,00',
        searchText: 'sem vidro nenhum sem espelho somente aluminio estrutura',
      },
      ...glassTypes.map((g) => {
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
    ],
    [glassTypes, brands]
  );

  const clientSearchOptions = useMemo(
    () =>
      clients.map((c) => ({
        value: c.id,
        label: c.name,
        subtitle: [c.document, c.cep ? `CEP ${c.cep}` : '', c.address]
          .filter(Boolean)
          .join(' · '),
        rightText: c.phone || undefined,
        searchText: [c.name, c.document, c.phone, c.cep, c.address].join(' '),
      })),
    [clients]
  );

  const runQuoteCepLookup = async (rawCep: string) => {
    const digits = normalizeCepDigits(rawCep);
    if (digits.length !== 8) {
      setCepFeedback('Informe um CEP com 8 dígitos.');
      return;
    }
    setCepLoading(true);
    setCepFeedback('Buscando endereço...');
    try {
      const result = await lookupAddressByCep(digits);
      if (!result) {
        setCepFeedback('CEP não encontrado.');
        return;
      }
      setClientAddress(result.formattedAddress);
      setCepFeedback('Endereço preenchido pelo CEP (adicione número/apto se necessário).');
    } catch {
      setCepFeedback('Erro ao consultar CEP. Preencha o endereço manualmente.');
    } finally {
      setCepLoading(false);
    }
  };

  const paymentTerms: QuotePaymentTerms = useMemo(
    () => ({
      depositEnabled,
      depositMode,
      depositValue: parseDecimalInput(depositValueInput),
      depositStatus,
      depositPaidDate: depositPaidDate.trim() || undefined,
      allowRemainingInstallments,
      allowRemainingAfterInstallation,
    }),
    [
      depositEnabled,
      depositMode,
      depositValueInput,
      depositStatus,
      depositPaidDate,
      allowRemainingInstallments,
      allowRemainingAfterInstallation,
    ]
  );

  const laborInstallationCost = parseDecimalInput(laborInstallationInput);
  const insumosPercent = parseDecimalInput(insumosPercentInput);
  const fuelCost = parseDecimalInput(fuelCostInput);
  const helperDailyCount = parseDecimalInput(helperDailyCountInput);
  const helperDailyRate = parseDecimalInput(helperDailyRateInput);
  const profitMarginPercentValue = parseDecimalInput(profitPercentInput);
  const profitFixedValue = parseDecimalInput(profitFixedInput);

  const cleanedWarranties = useMemo(
    () =>
      warranties
        .filter((w) => w.title.trim().length > 0)
        .map((w) => ({
          ...w,
          title: w.title.trim(),
          duration: Math.max(1, Math.round(Number(w.duration) || 1)),
          description: w.description?.trim() || undefined,
        })),
    [warranties]
  );

  const { internalCosts, pricing } = useMemo(
    () =>
      calculateQuoteFinancials({
        items,
        laborInstallationCost,
        insumosPercent,
        fuelCost,
        helperDailyCount,
        helperDailyRate,
        includeArt,
        artCost: settings.artCost,
        outsourcedPaintingCost: hasRawUnpaintedKit ? outsourcedPaintingCost : 0,
        profitMode,
        profitMarginPercent: profitMarginPercentValue,
        profitFixedValue,
        warranties: cleanedWarranties,
        paymentTerms,
        infinitePayRates: settings.infinitePayRates,
      }),
    [
      items,
      laborInstallationCost,
      insumosPercent,
      fuelCost,
      helperDailyCount,
      helperDailyRate,
      includeArt,
      settings.artCost,
      hasRawUnpaintedKit,
      outsourcedPaintingCost,
      profitMode,
      profitMarginPercentValue,
      profitFixedValue,
      cleanedWarranties,
      paymentTerms,
      settings.infinitePayRates,
    ]
  );

  const handleSwitchDepositMode = (nextMode: DepositMode) => {
    if (nextMode === depositMode) return;
    const summary = pricing.paymentSummary;
    if (nextMode === 'fixed') {
      const amt = summary?.depositAmount ?? 0;
      setDepositValueInput(amt > 0 ? amt.toFixed(2).replace('.', ',') : '0');
    } else {
      const pct =
        pricing.cashPricePix > 0 && summary
          ? roundCurrency((summary.depositAmount / pricing.cashPricePix) * 100)
          : parseDecimalInput(depositValueInput);
      setDepositValueInput(String(pct).replace('.', ','));
    }
    setDepositMode(nextMode);
  };

  const handleSwitchProfitMode = (nextMode: ProfitSimulatorMode) => {
    if (nextMode === profitMode) return;
    if (nextMode === 'fixed') {
      setProfitFixedInput(
        pricing.netProfitAtCashPrice > 0
          ? pricing.netProfitAtCashPrice.toFixed(2).replace('.', ',')
          : profitFixedInput || '0'
      );
    } else {
      const nextPct =
        internalCosts.totalInternalCost > 0
          ? roundCurrency(
              (pricing.netProfitAtCashPrice / internalCosts.totalInternalCost) * 100
            )
          : profitMarginPercentValue;
      setProfitPercentInput(String(nextPct).replace('.', ','));
    }
    setProfitMode(nextMode);
  };

  const reverseFeePercent = useMemo(() => {
    if (reverseMethod === 'pix') return 0;
    if (reverseMethod === 'debit') return settings.infinitePayRates.debit;
    if (reverseMethod === '1x') return settings.infinitePayRates.credit1x;
    const n = Number(reverseMethod.replace('x', ''));
    return settings.infinitePayRates.installments[n] ?? 0;
  }, [reverseMethod, settings.infinitePayRates]);

  const reverseAnalysis = useMemo(() => {
    const target = parseDecimalInput(reverseTargetPrice);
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
    clientZipCode: formatCep(clientZipCode),
    clientAddress: clientAddress.trim(),
    clientDocument: clientDocument.trim() ? formatCpfCnpj(clientDocument) : '',
    visitDatetime,
    executionDeadline: executionDeadline.trim() || '15 dias úteis',
    validityDays: Math.max(1, validityDays),
    validUntil,
    notes: notes.trim(),
    items,
    warranties: cleanedWarranties,
    paymentTerms,
    internalCosts,
    pricing,
    stockCommitted: initialQuote?.stockCommitted ?? false,
    approvedAt: initialQuote?.approvedAt ?? null,
    approvalCode: initialQuote?.approvalCode ?? null,
    executionStage:
      status === 'Aguardando Confirmação' || status === 'Obra Fechada'
        ? resolveEffectiveExecutionStage(status, executionStage)
        : executionStage,
    showItemPricesToClient,
    groupIdenticalProductsInProposal,
    source: initialQuote?.source ?? 'admin',
    propertyType: initialQuote?.propertyType,
    floorLevel: initialQuote?.floorLevel ?? null,
    interestedItems: initialQuote?.interestedItems,
    preferredVisitPeriod: initialQuote?.preferredVisitPeriod,
    needsTechnicalVisit: initialQuote?.needsTechnicalVisit,
    hasApproximateMeasures: initialQuote?.hasApproximateMeasures,
    approximateMeasuresText: initialQuote?.approximateMeasuresText,
    assignedTo: assignedTo.trim() || undefined,
    nextContactAt: nextContactAt.trim() || undefined,
    nextActionLabel: nextActionLabel.trim() || undefined,
    amountReceived:
      amountReceivedInput.trim() !== ''
        ? roundCurrency(parseDecimalInput(amountReceivedInput))
        : undefined,
    leadPhotos: initialQuote?.leadPhotos,
    clientFeedbacks: initialQuote?.clientFeedbacks,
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
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('save-quote');
    setSavedNotice('Orçamento salvo com sucesso!');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleSaveAndPreview = async () => {
    setFormError('');
    if (!clientName.trim() || items.length === 0) {
      setFormError('Preencha o nome do cliente e adicione ao menos 1 item.');
      return;
    }
    triggerHapticFeedback('light');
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
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('copy-link');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
    try {
      await navigator.clipboard?.writeText(link);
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
              Cálculo inteligente de varas (3m/6m), reaproveitamento de sobras e margem líquida protegida.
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
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
              copiedLink || activeFeedbackKey === 'copy-link'
                ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                : 'border-slate-200 bg-white hover:border-[#00A8E8] text-slate-800 transition-colors'
            }`}
          >
            {copiedLink || activeFeedbackKey === 'copy-link' ? (
              <Check className="w-3.5 h-3.5 text-white" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>
              {copiedLink || activeFeedbackKey === 'copy-link'
                ? 'Link Copiado!'
                : 'Copiar Link'}
            </span>
          </button>

          <button
            type="button"
            data-builder-send-proposal-btn="true"
            onClick={() => {
              triggerHapticFeedback('light');
              if (clientName.trim() && items.length > 0) {
                void onSaveQuote(currentSnapshotQuote);
              }
              setShowClientWhatsAppModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar Proposta ao Cliente</span>
          </button>

          <button
            type="button"
            onClick={() => setShowInternalTextModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#00A8E8]" />
            <span>Enviar Resumo Interno (WhatsApp)</span>
          </button>

          <button
            type="button"
            data-save-quote-btn="true"
            onClick={() => handleSave()}
            className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl text-white text-xs font-semibold cursor-pointer whitespace-nowrap ${
              activeFeedbackKey === 'save-quote'
                ? 'bg-[#0284C7] animate-forza-pulse'
                : 'bg-[#00A8E8] hover:bg-[#0093CC] transition-colors'
            }`}
          >
            {activeFeedbackKey === 'save-quote' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>
              {activeFeedbackKey === 'save-quote'
                ? 'Orçamento Salvo!'
                : 'Salvar Orçamento'}
            </span>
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
          {/* 1. Cliente, Visita Técnica e Prazo */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                1. Dados do Cliente, Visita & Prazo
              </h2>
              <span className="font-mono text-xs text-slate-500 whitespace-nowrap shrink-0">
                {quoteNumber}
              </span>
            </div>

            {(initialQuote?.source === 'client_self_registration' ||
              (initialQuote?.interestedItems && initialQuote.interestedItems.length > 0) ||
              (initialQuote?.leadPhotos && initialQuote.leadPhotos.length > 0)) && (
              <div
                data-builder-lead-banner="true"
                className="p-3.5 rounded-xl bg-cyan-50/70 border border-cyan-200 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-bold text-[#0077A8]">
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Pré-Cadastro Enviado pelo Cliente</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                    {initialQuote?.propertyType === 'predio' ? (
                      <>
                        <Building2 className="w-3.5 h-3.5 text-[#00A8E8]" />
                        <span>
                          Prédio / Apartamento
                          {initialQuote.floorLevel !== null &&
                          initialQuote.floorLevel !== undefined
                            ? ` · ${formatFloorLevelLabel(initialQuote.floorLevel)}`
                            : ''}
                        </span>
                      </>
                    ) : (
                      <>
                        <Home className="w-3.5 h-3.5 text-[#00A8E8]" />
                        <span>Casa / Térreo</span>
                      </>
                    )}
                  </div>
                </div>

                {initialQuote?.preferredVisitPeriod && (
                  <div className="text-slate-700">
                    <span className="font-semibold">Turno preferido para visita:</span>{' '}
                    {initialQuote.preferredVisitPeriod}
                  </div>
                )}

                {initialQuote?.source === 'client_self_registration' && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                    <span>
                      <strong>Medidas:</strong>{' '}
                      {initialQuote.hasApproximateMeasures
                        ? initialQuote.approximateMeasuresText || 'Informadas nas observações'
                        : 'Sem medidas ainda'}
                    </span>
                    <span>
                      <strong>Visita técnica:</strong>{' '}
                      {initialQuote.needsTechnicalVisit === false
                        ? 'Não solicitada agora'
                        : 'Solicitada'}
                    </span>
                  </div>
                )}

                {initialQuote?.interestedItems && initialQuote.interestedItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-700 mr-1">Interesse em:</span>
                    {initialQuote.interestedItems.map((itemLabel) => (
                      <span
                        key={itemLabel}
                        className="px-2 py-0.5 rounded-md bg-white border border-cyan-200 text-slate-800 font-medium"
                      >
                        {itemLabel}
                      </span>
                    ))}
                  </div>
                )}

                {initialQuote?.leadPhotos && initialQuote.leadPhotos.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <Camera className="w-3.5 h-3.5 text-[#00A8E8]" />
                      <span>Fotos enviadas pelo cliente ({initialQuote.leadPhotos.length}):</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {initialQuote.leadPhotos.map((photoUrl, pIdx) => (
                        <button
                          key={`${photoUrl}-${pIdx}`}
                          type="button"
                          onClick={() => setLightboxLeadPhoto(photoUrl)}
                          className="w-16 h-16 rounded-lg overflow-hidden border border-cyan-200 bg-white hover:border-[#00A8E8] cursor-pointer"
                          title={`Ampliar foto ${pIdx + 1}`}
                        >
                          <img
                            src={photoUrl}
                            alt={`Foto do local ${pIdx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {clients.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <UserCheck className="w-3.5 h-3.5 text-[#00A8E8]" />
                  <span>Preencher com Cliente Salvo (opcional)</span>
                </div>
                <SearchableSelect
                  id="quote-client-picker"
                  label=""
                  value={selectedClientId}
                  onChange={(id) => {
                    setSelectedClientId(id);
                    const picked = clients.find((c) => c.id === id);
                    if (picked) {
                      setClientName(picked.name);
                      setClientDocument(picked.document);
                      setClientPhone(picked.phone);
                      setClientZipCode(formatCep(picked.cep));
                      setClientAddress(picked.address);
                      setCepFeedback('');
                    }
                  }}
                  options={clientSearchOptions}
                  placeholder="Buscar cliente salvo por nome, CPF/CNPJ ou CEP..."
                  emptyMessage="Nenhum cliente salvo encontrado."
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Cliente *
                </label>
                <input
                  id="quote-client-name"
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
                  CPF ou CNPJ
                </label>
                <input
                  id="quote-client-document"
                  type="text"
                  inputMode="numeric"
                  value={clientDocument}
                  onChange={(e) => setClientDocument(formatCpfCnpj(e.target.value))}
                  placeholder="000.000.000-00"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telefone / WhatsApp
                </label>
                <input
                  id="quote-client-phone"
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="(21) 99999-9999"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  CEP (busca endereço automática)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="quote-client-cep"
                    type="text"
                    inputMode="numeric"
                    value={clientZipCode}
                    onChange={(e) => {
                      const formatted = formatCep(e.target.value);
                      setClientZipCode(formatted);
                      setCepFeedback('');
                      if (normalizeCepDigits(formatted).length === 8) {
                        void runQuoteCepLookup(formatted);
                      }
                    }}
                    placeholder="00000-000"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                  <button
                    type="button"
                    data-lookup-cep-btn="true"
                    onClick={() => void runQuoteCepLookup(clientZipCode)}
                    disabled={cepLoading || !isValidCep(clientZipCode)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#00A8E8] text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    {cepLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      'Buscar'
                    )}
                  </button>
                </div>
                {cepFeedback && (
                  <span className="text-[11px] text-[#0077A8] mt-0.5 block">
                    {cepFeedback}
                  </span>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Endereço da Obra
                </label>
                <input
                  id="quote-client-address"
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="Rua, número, complemento, bairro e cidade"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
              </div>

              {/* Prazo de Execução com botão para alterar */}
              <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Clock className="w-4 h-4 text-[#00A8E8] shrink-0" />
                    <div>
                      <span className="text-slate-500 font-medium">
                        Prazo de Execução / Instalação:{' '}
                      </span>
                      <strong
                        data-execution-deadline-display="true"
                        className="text-slate-900"
                      >
                        {executionDeadline || '15 dias úteis'}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-toggle-deadline-btn="true"
                    onClick={() => setEditingDeadline((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3 text-[#00A8E8]" />
                    <span>{editingDeadline ? 'Concluir Prazo' : 'Alterar Prazo'}</span>
                  </button>
                </div>

                {editingDeadline && (
                  <div className="space-y-2 pt-2 border-t border-slate-200/80">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        '10 dias úteis',
                        '15 dias úteis',
                        '20 dias úteis',
                        '25 dias úteis',
                        '30 dias corridos',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setExecutionDeadline(preset)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                            executionDeadline === preset
                              ? 'bg-[#00A8E8] border-[#00A8E8] text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-[#00A8E8]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <input
                      id="quote-execution-deadline-input"
                      type="text"
                      value={executionDeadline}
                      onChange={(e) => setExecutionDeadline(e.target.value)}
                      placeholder="Ex: 15 dias úteis após conferência técnica"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                  </div>
                )}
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
                    type="text"
                    inputMode="numeric"
                    value={validityDays || ''}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '');
                      const d = raw === '' ? 0 : Math.max(1, Number(raw));
                      setValidityDays(d);
                      if (d >= 1) setValidUntil(addDaysIso(d));
                    }}
                    onBlur={() => {
                      if (!validityDays || validityDays < 1) {
                        setValidityDays(1);
                        setValidUntil(addDaysIso(1));
                      }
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
                    onChange={(e) => {
                      const next = e.target.value as QuoteStatus;
                      setStatus(next);
                      if (
                        next === 'Obra Fechada' &&
                        (!executionStage || executionStage === 'conferencia_tecnica')
                      ) {
                        setExecutionStage('producao_certificada');
                      } else if (
                        next === 'Aguardando Confirmação' &&
                        !executionStage
                      ) {
                        setExecutionStage('conferencia_tecnica');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white"
                  >
                    {QUOTE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {(status === 'Aguardando Confirmação' ||
                  status === 'Obra Fechada') && (
                  <div className="sm:col-span-12 pt-1">
                    <label
                      htmlFor="builder-execution-stage"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Etapa da Obra (Acompanhamento no Link do Cliente)
                    </label>
                    <select
                      id="builder-execution-stage"
                      data-builder-execution-stage="true"
                      value={resolveEffectiveExecutionStage(status, executionStage)}
                      onChange={(e) => {
                        triggerHapticFeedback('light');
                        setExecutionStage(
                          e.target.value as ProjectExecutionStage
                        );
                      }}
                      className="w-full px-3 py-2 text-sm font-medium border border-[#00A8E8]/40 rounded-lg bg-cyan-50/40 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    >
                      {PROJECT_EXECUTION_STAGES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="sm:col-span-12 p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="builder-assigned-to"
                      className="block text-[11px] font-semibold text-slate-700 mb-1"
                    >
                      Responsável pelo Atendimento
                    </label>
                    <input
                      id="builder-assigned-to"
                      type="text"
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      placeholder="Ex: Carlos / Equipe Comercial"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="builder-next-contact-at"
                      className="block text-[11px] font-semibold text-slate-700 mb-1"
                    >
                      Data / Hora de Retorno
                    </label>
                    <input
                      id="builder-next-contact-at"
                      type="datetime-local"
                      value={nextContactAt}
                      onChange={(e) => setNextContactAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="builder-next-action-label"
                      className="block text-[11px] font-semibold text-slate-700 mb-1"
                    >
                      Próxima Ação (opcional)
                    </label>
                    <input
                      id="builder-next-action-label"
                      type="text"
                      value={nextActionLabel}
                      onChange={(e) => setNextActionLabel(e.target.value)}
                      placeholder="Ex: Retornar amanhã"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                  </div>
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

          {/* 2. Adicionar / Editar Item (Catálogo ou Personalizado) */}
          <section
            ref={itemEditorRef}
            className={`bg-white border rounded-xl p-5 space-y-4 transition-colors ${
              editingItemId ? 'border-[#00A8E8] ring-1 ring-[#00A8E8]/30' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {editingItemId
                    ? '2. Editando Item do Orçamento'
                    : '2. Itens do Orçamento & Motor de Cortes'}
                </h2>
                {editingItemId && (
                  <p className="text-xs text-[#0077A8] font-medium mt-0.5">
                    Ajuste as medidas, acabamento, vidro ou valor e clique em Salvar Alterações.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 self-start">
                {editingItemId && (
                  <button
                    type="button"
                    data-cancel-edit-item="true"
                    onClick={handleCancelEditItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancelar</span>
                  </button>
                )}

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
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
                      applyCatalogProductPhotos(prod);
                      if (prod?.category === 'Porta') {
                        if (doorMaterial === 'aluminio' && !doorHasGlassDetail) {
                          setSelectedGlassId(NO_GLASS_OPTION_ID);
                          setCustomGlassPrice('');
                        }
                      } else if (selectedGlassId === NO_GLASS_OPTION_ID && glassTypes[0]?.id) {
                        setSelectedGlassId(glassTypes[0].id);
                      }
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
                      const selectedBrand =
                        customBrandId && customBrandId !== '__other__'
                          ? brands.find((b) => b.id === customBrandId)
                          : undefined;
                      setItemIsPremium(
                        isPremiumPartnerBrand(selectedBrand?.name ?? customBrandName)
                      );
                      if (!editingItemId) {
                        setItemPhotoUrl('');
                        setItemDetailPhotos(['', '']);
                        setItemVideoUrl('');
                        setItemPhotoError('');
                        setItemVideoError('');
                      }
                      if (customCategory === 'Porta') {
                        if (doorMaterial === 'aluminio' && !doorHasGlassDetail) {
                          setSelectedGlassId(NO_GLASS_OPTION_ID);
                          setCustomGlassPrice('');
                        }
                      } else if (selectedGlassId === NO_GLASS_OPTION_ID && glassTypes[0]?.id) {
                        setSelectedGlassId(glassTypes[0].id);
                      }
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
                    applyCatalogProductPhotos(prod);
                    if (prod?.category === 'Porta') {
                      if (doorMaterial === 'aluminio' && !doorHasGlassDetail) {
                        setSelectedGlassId(NO_GLASS_OPTION_ID);
                        setCustomGlassPrice('');
                      }
                    } else if (selectedGlassId === NO_GLASS_OPTION_ID && glassTypes[0]?.id) {
                      setSelectedGlassId(glassTypes[0].id);
                    }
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
                {draftItemPreview.catalogMissingKitPrice &&
                  draftItemPreview.manualKitCost === null && (
                    <div
                      data-missing-kit-hint="true"
                      className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900"
                    >
                      <span>
                        Produto cadastrado sem valor de kit — informe o{' '}
                        <strong>Valor do Kit (R$)</strong> abaixo para incluir o preço neste orçamento.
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
                    id="quote-custom-name-input"
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Ex: Guarda-corpo em Inox"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quote-custom-brand-select"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Marca Trabalhada (com logo & selo)
                  </label>
                  <select
                    id="quote-custom-brand-select"
                    value={customBrandId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCustomBrandId(nextId);
                      if (nextId && nextId !== '__other__') {
                        const matched = brands.find((b) => b.id === nextId);
                        setCustomBrandName('');
                        if (matched) {
                          setItemIsPremium(isPremiumPartnerBrand(matched.name));
                        }
                      } else if (nextId === '') {
                        setCustomBrandName('');
                        setItemIsPremium(false);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="">Sem marca específica</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                    <option value="__other__">Outra marca (digitar manualmente)</option>
                  </select>
                </div>

                {customBrandId === '__other__' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nome da Marca Personalizada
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
                      placeholder="Ex: Outra fabricante"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                )}

                {customBrandId &&
                  customBrandId !== '__other__' &&
                  (() => {
                    const matched = brands.find((b) => b.id === customBrandId);
                    if (!matched) return null;
                    return (
                      <div
                        data-custom-brand-seal-preview="true"
                        className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-[#00A8E8]/35 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900">
                            Marca vinculada: {matched.name}
                          </span>
                          {matched.certificationSeal && (
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              {matched.certificationSeal}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0">
                          <BrandMark
                            name={matched.name}
                            logoUrl={matched.logoUrl}
                            size="sm"
                          />
                        </div>
                      </div>
                    );
                  })()}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="quote-custom-category-select"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Categoria
                  </label>
                  <select
                    id="quote-custom-category-select"
                    value={customCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value as ProductCategory;
                      setCustomCategory(nextCat);
                      if (
                        nextCat === 'Porta' &&
                        doorMaterial === 'aluminio' &&
                        !doorHasGlassDetail
                      ) {
                        setSelectedGlassId(NO_GLASS_OPTION_ID);
                        setCustomGlassPrice('');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                {customCategory === 'Porta' ? (
                  <div
                    data-door-no-bars-hint="true"
                    className="sm:col-span-2 px-3 py-2.5 rounded-lg bg-cyan-50/75 border border-[#00A8E8]/35 text-xs text-slate-700"
                  >
                    Para portas, não se utiliza cálculo por varas de 3m/6m. Informe abaixo o{' '}
                    <strong className="text-slate-900">
                      Custo Total do Alumínio (R$)
                    </strong>{' '}
                    e os{' '}
                    <strong className="text-slate-900">
                      Acessórios / Ferragens (R$)
                    </strong>
                    .
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={customAllow3m}
                          onChange={(e) => setCustomAllow3m(e.target.checked)}
                        />
                        <span>Vara 3m (R$)</span>
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        disabled={!customAllow3m}
                        value={customCost3m}
                        onChange={(e) =>
                          setCustomCost3m(e.target.value.replace(/[^0-9.,]/g, ''))
                        }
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
                        <span>Vara 6m (R$)</span>
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        disabled={!customAllow6m}
                        value={customCost6m}
                        onChange={(e) =>
                          setCustomCost6m(e.target.value.replace(/[^0-9.,]/g, ''))
                        }
                        className="w-24 px-2 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                  </>
                )}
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
              <div>
                <label
                  htmlFor="quote-item-environment-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Ambiente / Local da Instalação (opcional)
                </label>
                <input
                  id="quote-item-environment-input"
                  type="text"
                  value={itemEnvironmentLabelInput}
                  onChange={(e) => setItemEnvironmentLabelInput(e.target.value)}
                  placeholder="Ex: Suíte Master, Banheiro Social, Sacada Gourmet"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>

              {draftItemPreview.isDoor && (
                <div
                  data-door-configurator="true"
                  className="p-4 rounded-xl bg-cyan-50/45 border border-[#00A8E8]/35 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Configuração da Porta
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Defina se a porta é de alumínio ou de vidro, o sistema de abertura e eventual detalhe em vidro.
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-[#00A8E8]/30 text-[11px] font-semibold text-[#0077A8]">
                      {formatDoorSpecSummary(draftItemPreview.doorSpec)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                        Tipo de Porta
                      </span>
                      <div
                        role="group"
                        aria-label="Tipo de porta"
                        className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 border border-slate-200"
                      >
                        {(
                          [
                            { value: 'aluminio', label: 'Porta de Alumínio' },
                            { value: 'vidro', label: 'Porta de Vidro' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-door-material={opt.value}
                            onClick={() => {
                              triggerHapticFeedback('light');
                              setDoorMaterial(opt.value);
                              if (opt.value === 'aluminio') {
                                if (!doorHasGlassDetail) {
                                  setSelectedGlassId(NO_GLASS_OPTION_ID);
                                  setCustomGlassPrice('');
                                }
                              } else {
                                setDoorHasGlassDetail(false);
                                setDoorGlassDetailCostInput('');
                                if (
                                  !selectedGlassId ||
                                  selectedGlassId === NO_GLASS_OPTION_ID
                                ) {
                                  setSelectedGlassId(glassTypes[0]?.id ?? '');
                                }
                              }
                            }}
                            className={`px-2.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                              doorMaterial === opt.value
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                        Sistema / Abertura
                      </span>
                      <div
                        role="group"
                        aria-label="Sistema de abertura da porta"
                        className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 border border-slate-200"
                      >
                        {(doorMaterial === 'aluminio'
                          ? ([
                              { value: 'dobradicas', label: 'Com Dobradiças' },
                              { value: 'deslizante', label: 'Deslizante' },
                            ] as const)
                          : ([
                              { value: 'dobradicas', label: 'Em Alumínio (Dobradiças)' },
                              { value: 'deslizante', label: 'Deslizante' },
                            ] as const)
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-door-opening={opt.value}
                            onClick={() => {
                              triggerHapticFeedback('light');
                              setDoorOpeningSystem(opt.value);
                            }}
                            className={`px-2.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                              doorOpeningSystem === opt.value
                                ? 'bg-[#00A8E8] text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {doorMaterial === 'aluminio' && (
                    <div className="pt-2 border-t border-[#00A8E8]/20 space-y-3">
                      <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                        <input
                          id="quote-door-glass-detail-toggle"
                          type="checkbox"
                          checked={doorHasGlassDetail}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            triggerHapticFeedback('light');
                            setDoorHasGlassDetail(checked);
                            if (checked) {
                              if (
                                !selectedGlassId ||
                                selectedGlassId === NO_GLASS_OPTION_ID
                              ) {
                                setSelectedGlassId(glassTypes[0]?.id ?? '');
                              }
                              if (doorGlassDetailWidthInput.trim() === '') {
                                setDoorGlassDetailWidthInput('0,30');
                              }
                              if (doorGlassDetailHeightInput.trim() === '') {
                                setDoorGlassDetailHeightInput('1,80');
                              }
                              if (doorGlassDetailSheetsInput.trim() === '') {
                                setDoorGlassDetailSheetsInput('1');
                              }
                              setDoorGlassDetailCostInput('');
                            } else {
                              setDoorGlassDetailCostInput('');
                              setSelectedGlassId(NO_GLASS_OPTION_ID);
                              setCustomGlassPrice('');
                            }
                          }}
                          className="mt-0.5 rounded border-[#00A8E8] text-[#00A8E8]"
                        />
                        <div className="text-xs">
                          <span className="font-semibold text-slate-900 block">
                            Possui detalhe / visor de vidro
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Informe o tamanho do vidro do visor e escolha o tipo abaixo para calcular o m² e o valor automaticamente.
                          </span>
                        </div>
                      </label>

                      {doorHasGlassDetail && (
                        <div
                          data-door-glass-dimensions="true"
                          className="p-3 rounded-lg bg-white border border-[#00A8E8]/40 space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label
                                htmlFor="quote-door-glass-width"
                                className="block text-[11px] font-semibold text-slate-700 mb-1"
                              >
                                Largura do Vidro (m)
                              </label>
                              <input
                                id="quote-door-glass-width"
                                type="text"
                                inputMode="decimal"
                                placeholder="Ex: 0,30"
                                value={doorGlassDetailWidthInput}
                                onChange={(e) => {
                                  setDoorGlassDetailCostInput('');
                                  setDoorGlassDetailWidthInput(
                                    e.target.value.replace(/[^0-9.,]/g, '')
                                  );
                                }}
                                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="quote-door-glass-height"
                                className="block text-[11px] font-semibold text-slate-700 mb-1"
                              >
                                Altura do Vidro (m)
                              </label>
                              <input
                                id="quote-door-glass-height"
                                type="text"
                                inputMode="decimal"
                                placeholder="Ex: 1,80"
                                value={doorGlassDetailHeightInput}
                                onChange={(e) => {
                                  setDoorGlassDetailCostInput('');
                                  setDoorGlassDetailHeightInput(
                                    e.target.value.replace(/[^0-9.,]/g, '')
                                  );
                                }}
                                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="quote-door-glass-sheets"
                                className="block text-[11px] font-semibold text-slate-700 mb-1"
                              >
                                Qtd. de Vidros na Porta
                              </label>
                              <input
                                id="quote-door-glass-sheets"
                                type="text"
                                inputMode="numeric"
                                placeholder="1"
                                value={doorGlassDetailSheetsInput}
                                onChange={(e) => {
                                  setDoorGlassDetailCostInput('');
                                  setDoorGlassDetailSheetsInput(
                                    e.target.value.replace(/\D/g, '')
                                  );
                                }}
                                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                              />
                            </div>
                          </div>

                          <div
                            data-door-glass-auto-preview="true"
                            className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs"
                          >
                            {draftItemPreview.hasDoorDetailDimensions ? (
                              <>
                                <span className="text-slate-600">
                                  Vidro do detalhe:{' '}
                                  <strong className="font-mono text-slate-900">
                                    {formatAreaM2(
                                      draftItemPreview.financials.glassMetrics
                                        .totalBilledAreaM2
                                    )}
                                  </strong>{' '}
                                  ({draftItemPreview.doorDetailSheets}×{' '}
                                  <span className="font-mono">
                                    {formatMeters(
                                      draftItemPreview.financials.glassMetrics
                                        .billedSheetWidthMeters
                                    )}{' '}
                                    ×{' '}
                                    {formatMeters(
                                      draftItemPreview.financials.glassMetrics
                                        .billedSheetHeightMeters
                                    )}
                                  </span>
                                  ) ×{' '}
                                  <span className="font-mono">
                                    {formatCurrencyBRL(draftItemPreview.glassPrice)}/m²
                                  </span>
                                </span>
                                <span className="font-mono font-bold text-[#0077A8] tabular-nums">
                                  {formatCurrencyBRL(
                                    draftItemPreview.financials.glassCost
                                  )}
                                </span>
                              </>
                            ) : (
                              <span className="text-amber-700 text-[11px]">
                                Preencha largura e altura do vidro do detalhe para calcular o m² automaticamente.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div className="space-y-1.5">
                  <SearchableSelect
                    id="quote-glass-search"
                    label={
                      draftItemPreview.hasDoorGlassDetail
                        ? 'Tipo e Cor do Vidro do Detalhe'
                        : 'Vidro ou Espelho'
                    }
                    value={selectedGlassId}
                    onChange={(val) => {
                      setSelectedGlassId(val);
                      setCustomGlassPrice('');
                      if (
                        draftItemPreview.isDoor &&
                        doorMaterial === 'aluminio'
                      ) {
                        if (val === NO_GLASS_OPTION_ID) {
                          setDoorHasGlassDetail(false);
                          setDoorGlassDetailCostInput('');
                        } else {
                          setDoorHasGlassDetail(true);
                          if (doorGlassDetailWidthInput.trim() === '') {
                            setDoorGlassDetailWidthInput('0,30');
                          }
                          if (doorGlassDetailHeightInput.trim() === '') {
                            setDoorGlassDetailHeightInput('1,80');
                          }
                        }
                      }
                    }}
                    options={glassSearchOptions}
                    placeholder="Digite nome, marca, espessura ou Sem vidro..."
                    emptyMessage="Nenhum tipo de vidro encontrado."
                  />
                  {!draftItemPreview.hasDoorGlassDetail && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none pt-0.5">
                      <input
                        id="quote-no-glass-toggle"
                        data-no-glass-toggle="true"
                        type="checkbox"
                        checked={draftItemPreview.isNoGlass}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          triggerHapticFeedback('light');
                          if (checked) {
                            setSelectedGlassId(NO_GLASS_OPTION_ID);
                            setCustomGlassPrice('');
                            if (draftItemPreview.isDoor) {
                              setDoorMaterial('aluminio');
                              setDoorHasGlassDetail(false);
                              setDoorGlassDetailCostInput('');
                            }
                          } else {
                            setSelectedGlassId(glassTypes[0]?.id ?? '');
                            if (
                              draftItemPreview.isDoor &&
                              doorMaterial === 'aluminio'
                            ) {
                              setDoorHasGlassDetail(true);
                            }
                          }
                        }}
                        className="rounded border-slate-300 text-[#00A8E8]"
                      />
                      <span>Sem vidro (item 100% alumínio / estrutura)</span>
                    </label>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="quote-color-select"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Cor Acabamento
                  </label>
                  <select
                    id="quote-color-select"
                    value={selectedColor}
                    onChange={(e) => setSelectedColor(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {selectedColor &&
                      !finishColors.some((c) => c.name === selectedColor) && (
                        <option value={selectedColor}>{selectedColor}</option>
                      )}
                    {finishColors.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Per-item kit cost override + glass m² override + own labor + outsourced labor + extra cost + direct total override */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50/70 border border-slate-200 items-end">
                <div>
                  <label
                    htmlFor="quote-manual-kit-input"
                    className="block text-[11px] font-medium text-slate-700 mb-1"
                  >
                    {draftItemPreview.isDoor
                      ? 'Custo Total do Alumínio (R$)'
                      : 'Valor do Kit (R$)'}
                  </label>
                  <input
                    id="quote-manual-kit-input"
                    type="text"
                    inputMode="decimal"
                    placeholder={
                      draftItemPreview.isDoor
                        ? 'Ex: 850,00 (alumínio da porta)'
                        : draftItemPreview.catalogMissingKitPrice
                        ? 'Sem preço no catálogo'
                        : 'Automático (3m/6m)'
                    }
                    value={manualKitCostInput}
                    onChange={(e) =>
                      setManualKitCostInput(e.target.value.replace(/[^0-9.,]/g, ''))
                    }
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-lg ${
                      draftItemPreview.catalogMissingKitPrice &&
                      manualKitCostInput.trim() === ''
                        ? 'border-amber-400'
                        : 'border-slate-200'
                    }`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="quote-custom-glass-price-input"
                    className="block text-[11px] font-medium text-slate-700 mb-1"
                  >
                    {draftItemPreview.hasDoorGlassDetail
                      ? 'Valor do Vidro do Detalhe (R$/m²)'
                      : 'Valor do Vidro (R$/m²)'}
                  </label>
                  <input
                    id="quote-custom-glass-price-input"
                    type="text"
                    inputMode="decimal"
                    disabled={draftItemPreview.isNoGlass}
                    placeholder={
                      draftItemPreview.isNoGlass
                        ? 'Sem vidro (R$ 0,00)'
                        : draftItemPreview.glass
                        ? `Padrão: ${String(draftItemPreview.glass.pricePerM2).replace('.', ',')}`
                        : '0,00'
                    }
                    value={draftItemPreview.isNoGlass ? '' : customGlassPrice}
                    onChange={(e) =>
                      setCustomGlassPrice(e.target.value.replace(/[^0-9.,]/g, ''))
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quote-item-labor-input"
                    className="block text-[11px] font-medium text-slate-700 mb-1"
                  >
                    Sua Mão de Obra (R$)
                  </label>
                  <input
                    id="quote-item-labor-input"
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={itemLaborCostInput}
                    onChange={(e) =>
                      setItemLaborCostInput(e.target.value.replace(/[^0-9.,]/g, ''))
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quote-item-outsourced-labor-input"
                    className="block text-[11px] font-medium text-amber-800 mb-1"
                  >
                    M.O. de Terceiro (R$)
                  </label>
                  <input
                    id="quote-item-outsourced-labor-input"
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00 (instalador externo)"
                    value={itemOutsourcedLaborCostInput}
                    onChange={(e) =>
                      setItemOutsourcedLaborCostInput(
                        e.target.value.replace(/[^0-9.,]/g, '')
                      )
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-amber-300/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="quote-manual-total-input"
                    className="block text-[11px] font-medium text-slate-700 mb-1"
                  >
                    Valor Manual Materiais (R$)
                  </label>
                  <input
                    id="quote-manual-total-input"
                    type="text"
                    inputMode="decimal"
                    placeholder="Automático (Kit + Vidro)"
                    value={manualItemTotalInput}
                    onChange={(e) =>
                      setManualItemTotalInput(
                        e.target.value.replace(/[^0-9.,]/g, '')
                      )
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Acessórios / Ferragens (Apenas uso interno — cálculo de lucro real) */}
              <div
                data-accessories-editor="true"
                className="p-3.5 sm:p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
                      <Wrench className="w-4 h-4 text-[#00A8E8] shrink-0" />
                      <span>Acessórios / Ferragens</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-white">
                        Uso interno
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Selecione as ferragens usadas neste item e informe o custo de cada peça para calcular seu lucro real. O cliente não vê esses valores.
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                      Total Acessórios{draftItemPreview.qty > 1 ? ' (un.)' : ''}
                    </div>
                    <div
                      data-accessories-total-preview="true"
                      className="font-mono text-sm font-bold text-slate-900 tabular-nums"
                    >
                      {formatCurrencyBRL(draftItemPreview.extraCost)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {STANDARD_ACCESSORY_OPTIONS.map((option) => {
                    const isSelected = draftAccessories.some(
                      (entry) =>
                        entry.name.trim().toLowerCase() === option.toLowerCase()
                    );
                    return (
                      <button
                        key={option}
                        type="button"
                        data-accessory-preset={option}
                        aria-pressed={isSelected}
                        onClick={() => toggleStandardAccessory(option)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-[#0B132B] border-[#0B132B] text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-[#00A8E8] hover:text-slate-900'
                        }`}
                      >
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                        ) : (
                          <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span>{option}</span>
                      </button>
                    );
                  })}
                </div>

                {draftAccessories.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    {draftAccessories.map((acc) => (
                      <div
                        key={acc.id}
                        data-accessory-row={acc.name}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200"
                      >
                        <span className="text-xs font-semibold text-slate-800 min-w-0 flex-1 truncate">
                          {acc.name}
                        </span>
                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                          <label
                            htmlFor={`acc-cost-${acc.id}`}
                            className="text-[11px] font-medium text-slate-500"
                          >
                            R$
                          </label>
                          <input
                            id={`acc-cost-${acc.id}`}
                            data-accessory-cost-input={acc.name}
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={acc.costInput}
                            onChange={(e) =>
                              updateAccessoryCost(acc.id, e.target.value)
                            }
                            className="w-24 sm:w-28 px-2.5 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-right focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A8E8]"
                          />
                          <button
                            type="button"
                            onClick={() => removeAccessory(acc.id)}
                            aria-label={`Remover acessório ${acc.name}`}
                            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 bg-white/80 border border-dashed border-slate-200 rounded-lg px-3 py-2">
                    Toque nas opções acima (Puxador, Fechadura, Dobradiças...) ou adicione um item abaixo para lançar os custos.
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    id="quote-custom-accessory-name"
                    type="text"
                    placeholder="Outro acessório (ex: Veda-fresta, Chumbador)"
                    value={customAccessoryNameInput}
                    onChange={(e) => setCustomAccessoryNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomAccessory();
                      }
                    }}
                    className="flex-1 min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                  />
                  <button
                    id="quote-add-custom-accessory-btn"
                    type="button"
                    onClick={addCustomAccessory}
                    disabled={!customAccessoryNameInput.trim()}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Outro acessório</span>
                  </button>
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

              {draftItemPreview.isGlassCurtain ? (
                <div
                  data-glass-curtain-configurator="true"
                  className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Configurador 3D da Cortina de Vidro
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Escolha o formato, o andar da instalação, o recolhimento a 90° e as medidas de cada lado.
                      </div>
                    </div>
                    <div className="sm:w-52 shrink-0">
                      <label
                        htmlFor="quote-floor-level-select"
                        className="block text-[11px] font-semibold text-slate-700 mb-1"
                      >
                        Andar da Instalação
                      </label>
                      <select
                        id="quote-floor-level-select"
                        value={floorLevelInput}
                        onChange={(e) => setFloorLevelInput(e.target.value)}
                        aria-label="Andar da instalação da cortina de vidro"
                        className="w-full px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="">Selecionar andar...</option>
                        <option value="0">Térreo / Casa</option>
                        {Array.from({ length: 30 }, (_, idx) => idx + 1).map((floor) => (
                          <option key={floor} value={String(floor)}>
                            {floor}º andar
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Formato & Ponto de Recolhimento */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                        Formato do Envidraçamento
                      </span>
                      <div
                        role="group"
                        aria-label="Formato da cortina de vidro"
                        className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-200/70 border border-slate-200"
                      >
                        {(
                          [
                            { value: 'straight', label: 'Horizontal (Reta)' },
                            { value: 'l_shape', label: 'Em L' },
                            { value: 'u_shape', label: 'Em U' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-curtain-layout-btn={opt.value}
                            onClick={() => {
                              setCurtainLayout(opt.value);
                              if (opt.value === 'u_shape') {
                                setCurtainStackingPoint('both');
                              }
                            }}
                            className={`px-2 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              curtainLayout === opt.value
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                        Ponto de Recolhimento (Folhas 90°)
                      </span>
                      <div
                        role="group"
                        aria-label="Ponto de recolhimento das folhas"
                        className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-200/70 border border-slate-200"
                      >
                        {(
                          [
                            { value: 'left', label: 'Esquerda' },
                            { value: 'right', label: 'Direita' },
                            { value: 'both', label: 'Ambos' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-curtain-stacking-btn={opt.value}
                            onClick={() => setCurtainStackingPoint(opt.value)}
                            className={`px-2 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              curtainStackingPoint === opt.value
                                ? 'bg-[#00A8E8] text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {curtainLayout === 'l_shape' && (
                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                        Posição da Lateral (Formato em L)
                      </span>
                      <div
                        role="group"
                        aria-label="Posição da lateral em L"
                        className="inline-grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 border border-slate-200"
                      >
                        {(
                          [
                            { value: 'left', label: 'Lateral Esquerda + Frontal' },
                            { value: 'right', label: 'Frontal + Lateral Direita' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-curtain-lateral-btn={opt.value}
                            onClick={() => setCurtainLateralSide(opt.value)}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              curtainLateralSide === opt.value
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Segment Measurements Grid */}
                  <div className="space-y-2.5">
                    {(curtainLayout === 'u_shape' ||
                      (curtainLayout === 'l_shape' &&
                        curtainLateralSide === 'left')) && (
                      <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-white border border-slate-200">
                        <div>
                          <label
                            htmlFor="quote-left-width-input"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Largura Lateral Esquerda (m)
                          </label>
                          <input
                            id="quote-left-width-input"
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={leftWidthInput}
                            onChange={(e) =>
                              setLeftWidthInput(e.target.value.replace(/[^0-9.,]/g, ''))
                            }
                            aria-label="Largura lateral esquerda em metros"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="quote-left-sheets-input"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Folhas Lateral Esquerda
                          </label>
                          <input
                            id="quote-left-sheets-input"
                            type="text"
                            inputMode="numeric"
                            value={leftSheetCountInput}
                            onChange={(e) =>
                              setLeftSheetCountInput(e.target.value.replace(/\D/g, ''))
                            }
                            aria-label="Folhas lateral esquerda"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div className="col-span-2 text-[11px] text-[#0077A8] font-medium">
                          Tamanho estimado de cada folha (Lateral Esquerda):{' '}
                          <strong className="font-mono text-slate-900">
                            {
                              formatEstimatedSheetDimensions(
                                parseDecimalInput(leftWidthInput),
                                Math.max(1, Math.round(parseDecimalInput(leftSheetCountInput) || 1)),
                                draftItemPreview.h
                              ).dimensionsText
                            }
                          </strong>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-white border border-slate-200">
                      <div>
                        <label
                          htmlFor="quote-width-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Largura Frontal (m)
                        </label>
                        <input
                          id="quote-width-input"
                          type="text"
                          inputMode="decimal"
                          placeholder="0,00"
                          value={widthInput}
                          onChange={(e) =>
                            setWidthInput(e.target.value.replace(/[^0-9.,]/g, ''))
                          }
                          aria-label="Largura frontal em metros"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="quote-sheet-count-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Folhas Frontal
                        </label>
                        <input
                          id="quote-sheet-count-input"
                          type="text"
                          inputMode="numeric"
                          value={sheetCountInput}
                          onChange={(e) =>
                            setSheetCountInput(e.target.value.replace(/\D/g, ''))
                          }
                          aria-label="Quantidade de folhas frontal"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="quote-height-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Altura Única (m)
                        </label>
                        <input
                          id="quote-height-input"
                          type="text"
                          inputMode="decimal"
                          placeholder="0,00"
                          value={heightInput}
                          onChange={(e) =>
                            setHeightInput(e.target.value.replace(/[^0-9.,]/g, ''))
                          }
                          aria-label="Altura em metros"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="quote-qty-input"
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Quantidade
                        </label>
                        <input
                          id="quote-qty-input"
                          type="text"
                          inputMode="numeric"
                          value={qtyInput}
                          onChange={(e) =>
                            setQtyInput(e.target.value.replace(/\D/g, ''))
                          }
                          aria-label="Quantidade"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-4 text-[11px] text-[#0077A8] font-medium pt-0.5">
                        Tamanho estimado de cada folha (Frontal):{' '}
                        <strong className="font-mono text-slate-900">
                          {
                            formatEstimatedSheetDimensions(
                              parseDecimalInput(widthInput),
                              Math.max(1, Math.round(parseDecimalInput(sheetCountInput) || 1)),
                              draftItemPreview.h
                            ).dimensionsText
                          }
                        </strong>
                      </div>
                    </div>

                    {(curtainLayout === 'u_shape' ||
                      (curtainLayout === 'l_shape' &&
                        curtainLateralSide === 'right')) && (
                      <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-white border border-slate-200">
                        <div>
                          <label
                            htmlFor="quote-right-width-input"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Largura Lateral Direita (m)
                          </label>
                          <input
                            id="quote-right-width-input"
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={rightWidthInput}
                            onChange={(e) =>
                              setRightWidthInput(e.target.value.replace(/[^0-9.,]/g, ''))
                            }
                            aria-label="Largura lateral direita em metros"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="quote-right-sheets-input"
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            Folhas Lateral Direita
                          </label>
                          <input
                            id="quote-right-sheets-input"
                            type="text"
                            inputMode="numeric"
                            value={rightSheetCountInput}
                            onChange={(e) =>
                              setRightSheetCountInput(e.target.value.replace(/\D/g, ''))
                            }
                            aria-label="Folhas lateral direita"
                            className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div className="col-span-2 text-[11px] text-[#0077A8] font-medium">
                          Tamanho estimado de cada folha (Lateral Direita):{' '}
                          <strong className="font-mono text-slate-900">
                            {
                              formatEstimatedSheetDimensions(
                                parseDecimalInput(rightWidthInput),
                                Math.max(1, Math.round(parseDecimalInput(rightSheetCountInput) || 1)),
                                draftItemPreview.h
                              ).dimensionsText
                            }
                          </strong>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Discreet Technical Glass Recommendation / Alert Button */}
                  <CurtainGlassAlertBadge
                    audience="internal"
                    recommendation={draftItemPreview.glassRecommendation}
                    recommended10mmLabel={draftItemPreview.recommended10mmGlass?.name}
                    onApplyRecommended10mm={
                      draftItemPreview.recommended10mmGlass
                        ? () => {
                            setSelectedGlassId(draftItemPreview.recommended10mmGlass!.id);
                            setCustomGlassPrice('');
                          }
                        : undefined
                    }
                  />

                  {/* Interactive 3D Perspective Technical Diagram */}
                  {draftItemPreview.glassCurtainConfig && (
                    <Cortina3DPreview
                      config={draftItemPreview.glassCurtainConfig}
                      colorName={selectedColor}
                    />
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="quote-width-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {draftItemPreview.isDoor
                        ? 'Largura da Porta (m)'
                        : 'Largura Total (m)'}
                    </label>
                    <input
                      id="quote-width-input"
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={widthInput}
                      onChange={(e) =>
                        setWidthInput(e.target.value.replace(/[^0-9.,]/g, ''))
                      }
                      aria-label="Largura total em metros"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="quote-height-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {draftItemPreview.isDoor
                        ? 'Altura da Porta (m)'
                        : 'Altura (m)'}
                    </label>
                    <input
                      id="quote-height-input"
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={heightInput}
                      onChange={(e) =>
                        setHeightInput(e.target.value.replace(/[^0-9.,]/g, ''))
                      }
                      aria-label="Altura em metros"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="quote-sheet-count-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      {draftItemPreview.isDoor
                        ? 'Folhas da Porta'
                        : 'Qtd. de Folhas'}
                    </label>
                    <input
                      id="quote-sheet-count-input"
                      type="text"
                      inputMode="numeric"
                      value={sheetCountInput}
                      onChange={(e) =>
                        setSheetCountInput(e.target.value.replace(/\D/g, ''))
                      }
                      aria-label="Quantidade de folhas de vidro"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="quote-qty-input"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Quantidade
                    </label>
                    <input
                      id="quote-qty-input"
                      type="text"
                      inputMode="numeric"
                      value={qtyInput}
                      onChange={(e) =>
                        setQtyInput(e.target.value.replace(/\D/g, ''))
                      }
                      aria-label="Quantidade"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* Fotos e Vídeo do Produto na Proposta (até 3 fotos + 1 vídeo) */}
              <div
                data-quote-item-photos="true"
                className="p-3.5 rounded-xl bg-slate-50/75 border border-slate-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <Camera className="w-3.5 h-3.5 text-[#00A8E8]" />
                      <span>
                        Fotos e Vídeo do Produto (
                        <span className="font-mono tabular-nums">
                          {[itemPhotoUrl, ...itemDetailPhotos].filter((u) => u.trim().length > 0).length}
                          /3 fotos
                        </span>
                        {normalizeVideoUrl(itemVideoUrl) ? ' · 1 vídeo' : ''})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Exibidos para o cliente no cartão deste item (fotos do modelo, detalhes e vídeo demonstrativo).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {itemMode === 'catalog' &&
                      draftItemPreview.prod &&
                      (draftItemPreview.prod.photoUrl ||
                        (draftItemPreview.prod.detailPhotos?.length ?? 0) > 0 ||
                        draftItemPreview.prod.videoUrl) && (
                        <button
                          type="button"
                          onClick={() =>
                            applyCatalogProductPhotos(draftItemPreview.prod)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-[11px] font-medium text-slate-700 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3 text-slate-500" />
                          <span>Restaurar do catálogo</span>
                        </button>
                      )}
                    <label
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        uploadingItemPhotoKey === 'multi'
                          ? 'bg-[#00A8E8] border-[#00A8E8] text-white'
                          : 'bg-white border-slate-200 hover:border-[#00A8E8] text-slate-800'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5 text-[#00A8E8]" />
                      <span>
                        {uploadingItemPhotoKey === 'multi'
                          ? 'Enviando...'
                          : 'Selecionar fotos'}
                      </span>
                      <input
                        id="quote-item-photos-multi-input"
                        type="file"
                        accept="image/*"
                        multiple
                        aria-label="Selecionar até 3 fotos do produto"
                        className="sr-only"
                        onChange={(e) => {
                          const files = e.target.files;
                          void handleUploadMultipleItemPhotos(files).then(() => {
                            e.target.value = '';
                          });
                        }}
                      />
                    </label>
                  </div>
                </div>

                {itemPhotoError && (
                  <p
                    role="alert"
                    className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5"
                  >
                    {itemPhotoError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        slotKey: 'main' as const,
                        inputId: 'quote-item-photo-main-input',
                        title: 'Foto Principal',
                        hint: 'Modelo / visão geral',
                        url: itemPhotoUrl,
                        onClear: () => setItemPhotoUrl(''),
                      },
                      {
                        slotKey: 'detail-0' as const,
                        inputId: 'quote-item-photo-detail-0-input',
                        title: 'Foto 2 (Detalhe)',
                        hint: 'Visor, ferragem ou puxador',
                        url: itemDetailPhotos[0],
                        onClear: () =>
                          setItemDetailPhotos((prev) => ['', prev[1]]),
                      },
                      {
                        slotKey: 'detail-1' as const,
                        inputId: 'quote-item-photo-detail-1-input',
                        title: 'Foto 3 (Detalhe)',
                        hint: 'Acabamento ou ambiente',
                        url: itemDetailPhotos[1],
                        onClear: () =>
                          setItemDetailPhotos((prev) => [prev[0], '']),
                      },
                    ] as const
                  ).map((slot) => (
                    <div
                      key={slot.slotKey}
                      data-quote-photo-slot={slot.slotKey}
                      className="p-2.5 rounded-xl border border-slate-200 bg-white space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-slate-800">
                          {slot.title}
                        </span>
                        {slot.url && (
                          <button
                            type="button"
                            onClick={slot.onClear}
                            aria-label={`Remover ${slot.title}`}
                            className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {slot.url ? (
                        <div className="rounded-lg overflow-hidden border border-slate-200 h-20 bg-slate-50">
                          <ProductImage
                            src={slot.url}
                            alt={slot.title}
                            className="w-full h-full"
                          />
                        </div>
                      ) : (
                        <div className="h-20 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center text-[10px] text-slate-400 text-center px-2">
                          <span>{slot.hint}</span>
                        </div>
                      )}

                      <label className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-[11px] font-medium text-slate-700 cursor-pointer">
                        <Upload className="w-3 h-3 text-[#00A8E8] shrink-0" />
                        <span>
                          {uploadingItemPhotoKey === slot.slotKey
                            ? 'Enviando...'
                            : slot.url
                            ? 'Trocar foto'
                            : 'Enviar foto'}
                        </span>
                        <input
                          id={slot.inputId}
                          type="file"
                          accept="image/*"
                          aria-label={`Upload ${slot.title}`}
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleUploadItemPhotoSlot(slot.slotKey, file);
                          }}
                        />
                      </label>
                    </div>
                  ))}
                </div>

                {/* Vídeo Demonstrativo (Opcional) */}
                {(() => {
                  const parsedVideo = parseVideoSource(itemVideoUrl);
                  return (
                    <div
                      data-quote-item-video="true"
                      className="p-3 rounded-xl border border-slate-200 bg-white space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <Video className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                          <span>Vídeo Demonstrativo (Opcional)</span>
                        </div>
                        {itemVideoUrl.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              setItemVideoUrl('');
                              setItemVideoError('');
                            }}
                            aria-label="Remover vídeo do produto"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Remover vídeo</span>
                          </button>
                        )}
                      </div>

                      {itemVideoError && (
                        <p
                          role="alert"
                          className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5"
                        >
                          {itemVideoError}
                        </p>
                      )}

                      {parsedVideo.kind !== 'none' && (
                        <div
                          data-quote-item-video-preview="true"
                          className="rounded-lg overflow-hidden border border-slate-200 bg-slate-950"
                        >
                          {parsedVideo.kind === 'direct' ? (
                            <video
                              src={parsedVideo.url}
                              controls
                              playsInline
                              preload="metadata"
                              className="w-full max-h-48 mx-auto bg-slate-950"
                            />
                          ) : (
                            <iframe
                              src={parsedVideo.embedUrl}
                              title="Pré-visualização do vídeo do produto"
                              className="w-full h-44 sm:h-52 border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          )}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <label
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors shrink-0 ${
                            uploadingItemVideo
                              ? 'bg-[#00A8E8] border-[#00A8E8] text-white'
                              : 'bg-slate-50 border-slate-200 hover:border-[#00A8E8] text-slate-800'
                          }`}
                        >
                          <Video className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                          <span>
                            {uploadingItemVideo
                              ? 'Enviando vídeo...'
                              : itemVideoUrl.trim()
                              ? 'Trocar vídeo'
                              : 'Enviar vídeo'}
                          </span>
                          <input
                            id="quote-item-video-file-input"
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime,video/*"
                            aria-label="Enviar vídeo demonstrativo do produto"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              void handleUploadItemVideo(file);
                            }}
                          />
                        </label>
                        <input
                          id="quote-item-video-url-input"
                          type="url"
                          placeholder="Ou cole o link do vídeo (YouTube, Shorts ou MP4)"
                          value={itemVideoUrl}
                          onChange={(e) => {
                            setItemVideoUrl(e.target.value);
                            setItemVideoError('');
                          }}
                          className="flex-1 min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#00A8E8]"
                        />
                      </div>
                    </div>
                  );
                })()}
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

            {/* Itemized Real-Time Item Cost Calculation Card */}
            <div
              data-item-calculation-card="true"
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Scissors className="w-4 h-4 text-[#00A8E8] shrink-0" />
                  <span>Cálculo Detalhado do Item</span>
                </div>
                <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                  {formatMeters(draftItemPreview.w)} lineares ·{' '}
                  {draftItemPreview.financials.glassMetrics.sheetCount}{' '}
                  {draftItemPreview.financials.glassMetrics.sheetCount === 1
                    ? 'folha'
                    : 'folhas'}
                </span>
              </div>

              <div className="space-y-2">
                {/* Detalhamento do Kit / Alumínio */}
                <div
                  data-calc-kit-row="true"
                  className="bg-white border border-slate-200/90 rounded-lg px-3 py-2.5 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      {draftItemPreview.isDoor &&
                      draftItemPreview.financials.isManualKitOverride ? (
                        <>
                          Alumínio da Porta (Custo total informado
                          {draftItemPreview.qty > 1 ? ` × ${draftItemPreview.qty} un.` : ''}
                          {draftItemPreview.extraCost > 0 ? ' + Acessórios' : ''}
                          ):
                        </>
                      ) : draftItemPreview.financials.isManualKitOverride ? (
                        <>
                          Kit Alumínio (Valor manual informado
                          {draftItemPreview.qty > 1 ? ` × ${draftItemPreview.qty} un.` : ''}
                          {draftItemPreview.extraCost > 0 ? ' + Extras' : ''}
                          ):
                        </>
                      ) : (
                        <>
                          Kit Alumínio (
                          {formatKitVarasLabel(
                            draftItemPreview.cutPlan,
                            draftItemPreview.qty
                          )}
                          {draftItemPreview.extraCost > 0 ? ' + Extras' : ''}
                          ):
                        </>
                      )}
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatCurrencyBRL(draftItemPreview.financials.kitCost)}
                    </span>
                  </div>
                  {draftItemPreview.cutPlan.newLeftoverMeters > 0 && (
                    <div className="text-[11px] text-slate-500">
                      Sobra prevista no corte:{' '}
                      <span className="font-mono font-medium text-slate-700">
                        {formatMeters(draftItemPreview.cutPlan.newLeftoverMeters)}
                      </span>
                    </div>
                  )}
                </div>

                {(draftItemPreview.accessoryItems.length > 0 ||
                  draftItemPreview.extraCost > 0) && (
                  <div
                    data-calc-accessories-row="true"
                    className="bg-white border border-slate-200/90 rounded-lg px-3 py-2.5 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                        <span>
                          Acessórios / Ferragens (inclusos no Kit/Alumínio
                          {draftItemPreview.qty > 1
                            ? ` · ${draftItemPreview.qty}× ${formatCurrencyBRL(
                                draftItemPreview.extraCost
                              )}`
                            : ''}
                          ):
                        </span>
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(
                          roundCurrency(
                            draftItemPreview.extraCost * draftItemPreview.qty
                          )
                        )}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono">
                      {formatAccessoriesSummaryText(draftItemPreview.accessoryItems)}
                    </div>
                  </div>
                )}

                {/* Detalhamento e m² do Vidro */}
                <div
                  data-calc-glass-row="true"
                  className="bg-white border border-slate-200/90 rounded-lg px-3 py-2.5 space-y-1"
                >
                  {draftItemPreview.isNoGlass ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Vidro: Sem vidro (não contabiliza m²)</span>
                      </span>
                      <span className="font-mono font-bold text-slate-700 tabular-nums">
                        {formatCurrencyBRL(0)}
                      </span>
                    </div>
                  ) : draftItemPreview.hasDoorGlassDetail &&
                    !draftItemPreview.hasDoorDetailDimensions ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                        <span>
                          Detalhe de Vidro na Porta (
                          {draftItemPreview.manualGlassCost !== null
                            ? 'valor fixo'
                            : 'informe largura e altura do visor'}
                          {draftItemPreview.qty > 1
                            ? ` × ${draftItemPreview.qty} un.`
                            : ''}
                          ):
                        </span>
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(draftItemPreview.financials.glassCost)}
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                          <span>
                            {draftItemPreview.hasDoorGlassDetail
                              ? 'Vidro do Detalhe / Visor ('
                              : 'Vidro ('}
                            <span className="font-mono">
                              {formatAreaM2(
                                draftItemPreview.financials.glassMetrics.totalBilledAreaM2
                              )}
                            </span>{' '}
                            ×{' '}
                            <span className="font-mono">
                              {formatCurrencyBRL(draftItemPreview.glassPrice)}/m²
                            </span>
                            ):
                          </span>
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(draftItemPreview.financials.glassCost)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 pl-5">
                        Arredondamento 5 em 5 cm{' '}
                        {draftItemPreview.hasDoorGlassDetail
                          ? 'no visor'
                          : 'por folha'}
                        :{' '}
                        {draftItemPreview.financials.glassMetrics.sideBreakdowns.map(
                          (sb, sIdx) => (
                            <span key={sb.sideKey}>
                              {sIdx > 0 ? ' + ' : ''}
                              {draftItemPreview.financials.glassMetrics.sideBreakdowns
                                .length > 1
                                ? `${sb.label}: `
                                : ''}
                              <span className="font-mono text-slate-700">
                                {sb.sheetCount}× ({formatMeters(sb.billedSheetWidthMeters)} ×{' '}
                                {formatMeters(sb.billedSheetHeightMeters)})
                              </span>
                            </span>
                          )
                        )}
                        {draftItemPreview.qty > 1
                          ? ` × ${draftItemPreview.qty} un.`
                          : ''}
                      </div>
                    </>
                  )}
                </div>

                {(draftItemPreview.financials.laborCost > 0 ||
                  draftItemPreview.financials.outsourcedLaborCost > 0) && (
                  <div className="bg-white border border-slate-200/90 rounded-lg px-3 py-2 space-y-1 text-xs">
                    {draftItemPreview.financials.laborCost > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">
                          Sua Mão de Obra neste Produto:
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(draftItemPreview.financials.laborCost)}
                        </span>
                      </div>
                    )}
                    {draftItemPreview.financials.outsourcedLaborCost > 0 && (
                      <div className="flex items-center justify-between text-amber-800">
                        <span className="font-semibold">
                          Mão de Obra Terceirizada (Instalador):
                        </span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatCurrencyBRL(
                            draftItemPreview.financials.outsourcedLaborCost
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Custo Total do Item em Destaque */}
                <div
                  data-calc-total-row="true"
                  className="rounded-lg bg-[#111827] text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="text-xs font-bold tracking-tight flex items-center gap-2">
                    <span>Custo Total Materiais (Kit + Vidro):</span>
                    {draftItemPreview.financials.isManualOverride && (
                      <span className="px-1.5 py-0.5 rounded bg-[#00A8E8]/20 text-[#00A8E8] text-[10px] font-semibold">
                        Valor Manual
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-sm font-bold text-[#00A8E8] tabular-nums">
                    {formatCurrencyBRL(draftItemPreview.financials.totalItemCost)}
                  </span>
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
                    className={`px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      activeFeedbackKey === 'reuse-leftover'
                        ? 'bg-[#008EC4] text-white animate-forza-pulse'
                        : 'bg-[#00A8E8] hover:bg-[#0093CC] text-white'
                    }`}
                  >
                    {activeFeedbackKey === 'reuse-leftover'
                      ? 'Sobra Adicionada!'
                      : editingItemId
                      ? 'Salvar Reutilizando Sobra'
                      : 'Adicionar Reutilizando Sobra'}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {editingItemId && (
                  <button
                    type="button"
                    onClick={handleCancelEditItem}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancelar Edição</span>
                  </button>
                )}
                <button
                  type="button"
                  data-submit-item-btn="true"
                  onClick={() => handleAddItem()}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    activeFeedbackKey === 'submit-item'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                      : editingItemId
                      ? 'bg-slate-900 border-slate-900 hover:bg-slate-800 text-white transition-colors'
                      : 'bg-white border-slate-300 hover:border-[#00A8E8] hover:text-[#0077A8] text-slate-900 transition-colors'
                  }`}
                >
                  {activeFeedbackKey === 'submit-item' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        {editingItemId ? 'Alterações Salvas!' : 'Produto Adicionado!'}
                      </span>
                    </>
                  ) : editingItemId ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Salvar Alterações do Item</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 text-[#00A8E8]" />
                      <span>Adicionar Item ao Orçamento</span>
                    </>
                  )}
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
                  const galleryPhotos = resolveItemGalleryPhotos(item, products);
                  const itemResolvedVideo = resolveItemVideoUrl(item, products);
                  return (
                    <div
                      key={item.id}
                      data-quote-item-row={idx}
                      className={`py-3.5 space-y-2 transition-colors ${
                        editingItemId === item.id
                          ? 'bg-cyan-50/50 border border-[#00A8E8]/40 rounded-xl px-3'
                          : ''
                      }`}
                    >
                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-start gap-3 w-full min-w-0">
                          {(galleryPhotos.length > 0 || itemResolvedVideo) && (
                            <div
                              data-quote-item-thumb={item.id}
                              className="w-12 h-12 rounded-lg border border-slate-200 overflow-hidden bg-slate-50 shrink-0 mt-0.5 relative"
                            >
                              {galleryPhotos.length > 0 ? (
                                <ProductImage
                                  src={galleryPhotos[0].url}
                                  alt={item.productName}
                                  className="w-full h-full"
                                />
                              ) : (
                                <div className="w-full h-full bg-slate-900 text-[#00A8E8] flex items-center justify-center">
                                  <Video className="w-5 h-5" />
                                </div>
                              )}
                            </div>
                          )}
                          <div
                            data-quote-item-specs={idx}
                            className="flex-1 min-w-0 space-y-1.5"
                          >
                          <div className="text-sm font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                            <span>
                              {idx + 1}. {item.productName}{' '}
                              <span className="font-mono text-xs font-medium text-slate-500 whitespace-nowrap">
                                ({item.quantity}x)
                              </span>
                            </span>
                            {item.environmentLabel && (
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                                {item.environmentLabel}
                              </span>
                            )}
                            {itemResolvedVideo && (
                              <span
                                data-quote-item-video-badge={item.id}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-semibold"
                              >
                                <Video className="w-3 h-3 text-[#00A8E8]" />
                                <span>+ Vídeo</span>
                              </span>
                            )}
                            {editingItemId === item.id && (
                              <span className="px-1.5 py-0.5 rounded bg-[#00A8E8] text-white text-[10px] font-semibold">
                                Em edição
                              </span>
                            )}
                            {item.manualTotalCost !== null &&
                              item.manualTotalCost !== undefined && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                                  Valor manual
                                </span>
                              )}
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
                            {(item.outsourcedLaborCost ?? 0) > 0 && (
                              <span
                                data-outsourced-item-badge="true"
                                className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-[10px] font-semibold text-amber-800"
                              >
                                Terceirizado {formatCurrencyBRL(item.outsourcedLaborCost ?? 0)}
                              </span>
                            )}
                            {item.doorSpec && (
                              <span
                                data-door-spec-badge="true"
                                className="px-1.5 py-0.5 rounded bg-cyan-50 border border-[#00A8E8]/35 text-[10px] font-semibold text-[#0077A8]"
                              >
                                {formatDoorSpecSummary(item.doorSpec)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700">
                            <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatMeters(item.widthMeters)} ×{' '}
                              {formatMeters(item.heightMeters)}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="whitespace-nowrap tabular-nums">
                              {item.sheetCount ?? 1}{' '}
                              {(item.sheetCount ?? 1) === 1 ? 'folha' : 'folhas'}
                              {item.billedAreaM2 !== undefined &&
                              item.billedAreaM2 > 0 &&
                              !isItemWithoutGlass(item)
                                ? item.doorSpec?.hasGlassDetail
                                  ? ` (Visor: ${formatAreaM2(item.billedAreaM2)})`
                                  : ` (${formatAreaM2(item.billedAreaM2)})`
                                : ''}
                            </span>
                            {item.floorLevel !== null && item.floorLevel !== undefined && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="whitespace-nowrap">
                                  {formatFloorLevelLabel(item.floorLevel)}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                            <span>{item.colorName}</span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span>
                              {item.glassTypeName}
                              {item.glassBrandName ? ` (${item.glassBrandName})` : ''}
                            </span>
                            {item.brandName && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-medium text-slate-800">
                                  {item.brandName}
                                </span>
                              </>
                            )}
                            {galleryPhotos.length > 0 && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                <span
                                  data-quote-item-photo-count={item.id}
                                  className="whitespace-nowrap font-medium text-[#0077A8] tabular-nums"
                                >
                                  {galleryPhotos.length}{' '}
                                  {galleryPhotos.length === 1 ? 'foto' : 'fotos'}
                                </span>
                              </>
                            )}
                          </div>

                          {item.glassCurtainConfig && (
                            <div className="text-[11px] text-[#0077A8] font-medium pt-0.5 space-y-0.5">
                              <div>
                                {resolveGlassCurtainSummary(item.glassCurtainConfig)
                                  .sides.map((s) => {
                                    const est = formatEstimatedSheetDimensions(
                                      s.widthMeters,
                                      s.sheetCount,
                                      item.heightMeters
                                    );
                                    return `${s.label}: ${formatMeters(s.widthMeters)} (${s.sheetCount} ${
                                      s.sheetCount === 1 ? 'folha' : 'folhas'
                                    } · est. ${est.dimensionsText})`;
                                  })
                                  .join(' · ')}
                              </div>
                            </div>
                          )}

                          {item.category === 'Cortina de Vidro' && (() => {
                            const itemRec = evaluateCurtainGlassRecommendation({
                              category: item.category,
                              floorLevel: item.floorLevel,
                              widthMeters: item.widthMeters,
                              heightMeters: item.heightMeters,
                              sheetCount: item.sheetCount,
                              glassCurtainConfig: item.glassCurtainConfig,
                              glassThicknessMm: item.glassThicknessMm,
                              glassTypeName: item.glassTypeName,
                            });
                            if (itemRec.status !== 'warning') return null;
                            return (
                              <div className="pt-0.5">
                                <CurtainGlassAlertBadge
                                  audience="internal"
                                  recommendation={itemRec}
                                  compact
                                />
                              </div>
                            );
                          })()}

                          <div className="text-xs font-mono text-slate-700 tabular-nums pt-0.5">
                            <span className="font-sans font-semibold text-slate-500 mr-1.5">
                              {item.doorSpec ? 'Alumínio:' : 'Corte:'}
                            </span>
                            {item.cutPlan.summaryText}
                          </div>
                        </div>
                        </div>

                        <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
                          <div className="text-left min-w-0">
                            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {formatCurrencyBRL(item.totalItemCost)}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 tabular-nums flex flex-wrap gap-x-1.5 gap-y-0.5">
                              <span className="whitespace-nowrap">
                                {item.doorSpec?.hasGlassDetail ? 'Detalhe Vidro' : 'Vidro'}{' '}
                                {formatCurrencyBRL(item.glassCost)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="whitespace-nowrap">
                                {item.doorSpec ? 'Alumínio' : 'Kit'}{' '}
                                {formatCurrencyBRL(
                                  item.kitCost ??
                                    Math.max(0, item.totalItemCost - item.glassCost)
                                )}
                              </span>
                              {(item.laborCost ?? 0) > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="whitespace-nowrap">
                                    Sua M.O. {formatCurrencyBRL(item.laborCost ?? 0)}
                                  </span>
                                </>
                              )}
                              {(item.outsourcedLaborCost ?? 0) > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="whitespace-nowrap text-amber-700 font-semibold">
                                    Terceirizado{' '}
                                    {formatCurrencyBRL(item.outsourcedLaborCost ?? 0)}
                                  </span>
                                </>
                              )}
                            </div>
                            {((item.accessoryItems?.length ?? 0) > 0 ||
                              item.extraMaterialCost > 0) && (
                              <div
                                data-item-accessories-breakdown="true"
                                className="text-[11px] font-mono text-slate-600 mt-1"
                              >
                                <span className="font-sans font-semibold text-slate-500">
                                  Acessórios (interno):{' '}
                                </span>
                                {item.accessoryItems && item.accessoryItems.length > 0
                                  ? formatAccessoriesSummaryText(item.accessoryItems)
                                  : formatCurrencyBRL(item.extraMaterialCost)}
                                {item.quantity > 1
                                  ? ` (${item.quantity} un. = ${formatCurrencyBRL(
                                      roundCurrency(
                                        calculateAccessoriesTotal(
                                          item.accessoryItems,
                                          item.extraMaterialCost
                                        ) * item.quantity
                                      )
                                    )})`
                                  : ''}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              data-edit-item-btn={idx}
                              onClick={() => handleStartEditItem(item)}
                              aria-label={`Editar item ${item.productName}`}
                              title="Editar medidas ou valor deste item"
                              className="p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-[#00A8E8] hover:border-[#00A8E8] cursor-pointer transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              data-remove-item-btn={idx}
                              onClick={() =>
                                requestDelete({
                                  key: `item-${item.id}`,
                                  itemName: item.productName,
                                  payload: { kind: 'item', id: item.id },
                                })
                              }
                              aria-label={`Remover item ${item.productName}`}
                              title="Remover item"
                              className={`p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                                pulsingDeleteKey === `item-${item.id}`
                                  ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                                  : 'border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200'
                              }`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {item.reusedLeftoverId ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-lg bg-cyan-50 border border-cyan-200 text-xs text-cyan-900">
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
                            className="text-xs font-semibold text-cyan-800 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Desfazer</span>
                          </button>
                        </div>
                      ) : (
                        compatible.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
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
                              className="px-2.5 py-1.5 rounded-md bg-[#00A8E8] text-white text-xs font-semibold hover:bg-[#0093CC] cursor-pointer whitespace-nowrap self-start sm:self-auto"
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

          {/* 3. Garantias do Projeto (visíveis na proposta e PDF do cliente) */}
          <section
            data-warranties-editor="true"
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#00A8E8]" />
                  <span>3. Garantias do Projeto</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Exibidas para o cliente na proposta comercial e no PDF.
                </p>
              </div>
              <div ref={warrantyMenuRef} className="relative self-start sm:self-auto">
                <button
                  type="button"
                  data-add-warranty-btn="true"
                  aria-expanded={showWarrantyMenu}
                  onClick={() => {
                    triggerHapticFeedback('light');
                    setShowWarrantyMenu((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    activeFeedbackKey === 'add-warranty'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                      : 'bg-white border-slate-300 hover:border-[#00A8E8] text-slate-800 transition-colors'
                  }`}
                >
                  {activeFeedbackKey === 'add-warranty' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-[#00A8E8]" />
                  )}
                  <span>
                    {activeFeedbackKey === 'add-warranty'
                      ? 'Garantia Adicionada!'
                      : 'Adicionar Garantia'}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showWarrantyMenu ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showWarrantyMenu && (
                  <div
                    data-warranty-picker-menu="true"
                    role="menu"
                    className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 sm:w-80 rounded-xl bg-white border border-slate-200 shadow-lg z-30 p-2 space-y-1"
                  >
                    <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                      Garantias padrão Forza Glass
                    </div>
                    {DEFAULT_PROJECT_WARRANTIES.map((dw) => {
                      const alreadyAdded = warranties.some(
                        (w) =>
                          w.title.trim().toLowerCase() ===
                          dw.title.trim().toLowerCase()
                      );
                      return (
                        <button
                          key={dw.id}
                          type="button"
                          role="menuitem"
                          data-warranty-option={dw.id}
                          onClick={() => handleAddStandardWarranty(dw)}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-cyan-50/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {dw.title}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {formatWarrantyDuration(dw.duration, dw.unit)}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold shrink-0 ${
                              alreadyAdded ? 'text-slate-400' : 'text-[#0077A8]'
                            }`}
                          >
                            {alreadyAdded ? 'Já no projeto' : '+ Restaurar'}
                          </span>
                        </button>
                      );
                    })}

                    {missingDefaultWarranties.length > 1 && (
                      <button
                        type="button"
                        role="menuitem"
                        data-restore-missing-warranties="true"
                        onClick={handleRestoreMissingWarranties}
                        className="w-full text-left px-3 py-2 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-xs font-semibold text-[#0077A8] flex items-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Restaurar padrão faltantes ({missingDefaultWarranties.length})
                        </span>
                      </button>
                    )}

                    <div className="border-t border-slate-100 my-1" />

                    <button
                      type="button"
                      role="menuitem"
                      data-add-blank-warranty="true"
                      onClick={handleAddBlankWarranty}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                      <span>Garantia personalizada (em branco)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {warranties.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                Nenhuma garantia configurada. Clique em <strong>+ Adicionar Garantia</strong> para inserir itens como Pintura, Instalação, Vidro ou Acessórios.
              </div>
            ) : (
              <div className="space-y-2.5">
                {warranties.map((w, idx) => (
                  <div
                    key={w.id}
                    data-warranty-row={idx}
                    className="grid grid-cols-12 gap-2 items-end p-3 rounded-xl bg-slate-50/70 border border-slate-200"
                  >
                    <div className="col-span-12 sm:col-span-6">
                      <label
                        htmlFor={`warranty-title-${w.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Título da Garantia
                      </label>
                      <input
                        id={`warranty-title-${w.id}`}
                        type="text"
                        value={w.title}
                        onChange={(e) =>
                          handleUpdateWarranty(w.id, { title: e.target.value })
                        }
                        placeholder="Ex: Vidro Temperado, Silicone, etc."
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-2">
                      <label
                        htmlFor={`warranty-duration-${w.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Duração
                      </label>
                      <input
                        id={`warranty-duration-${w.id}`}
                        type="text"
                        inputMode="numeric"
                        value={w.duration || ''}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '');
                          handleUpdateWarranty(w.id, {
                            duration: raw === '' ? 0 : Math.max(1, Number(raw)),
                          });
                        }}
                        onBlur={() => {
                          if (!w.duration || w.duration < 1) {
                            handleUpdateWarranty(w.id, { duration: 1 });
                          }
                        }}
                        className="w-full px-2.5 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-3">
                      <label
                        htmlFor={`warranty-unit-${w.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Unidade
                      </label>
                      <select
                        id={`warranty-unit-${w.id}`}
                        value={w.unit}
                        onChange={(e) =>
                          handleUpdateWarranty(w.id, {
                            unit: e.target.value as WarrantyUnit,
                          })
                        }
                        className="w-full px-2.5 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                      >
                        <option value="Meses">Meses</option>
                        <option value="Anos">Anos</option>
                      </select>
                    </div>

                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        data-remove-warranty-btn={idx}
                        onClick={() =>
                          requestDelete({
                            key: `war-${w.id}`,
                            itemName: w.title.trim() || `Garantia #${idx + 1}`,
                            payload: { kind: 'warranty', id: w.id },
                          })
                        }
                        aria-label={`Remover garantia ${w.title || idx + 1}`}
                        className={`p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                          pulsingDeleteKey === `war-${w.id}`
                            ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                            : 'border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="col-span-12">
                      <label
                        htmlFor={`warranty-desc-${w.id}`}
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Descrição (opcional)
                      </label>
                      <input
                        id={`warranty-desc-${w.id}`}
                        type="text"
                        value={w.description ?? ''}
                        onChange={(e) =>
                          handleUpdateWarranty(w.id, { description: e.target.value })
                        }
                        placeholder="Ex: Cobertura contra descascamento, infiltrações ou desgaste de roldanas"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                      />
                    </div>

                    {w.title.trim() && (
                      <div className="col-span-12 text-[11px] text-[#0077A8] font-medium">
                        Exibição ao cliente: {w.title.trim()} —{' '}
                        {formatWarrantyDuration(w.duration || 1, w.unit)}
                        {w.description?.trim() ? ` · ${w.description.trim()}` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Painel Interno de Custos e Lucro (Oculto para o Cliente) */}
        <aside className="xl:col-span-5 space-y-6">
          <section
            data-internal-cost-panel="true"
            className="bg-[#111827] text-white rounded-xl p-5 space-y-5 border border-slate-800"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Painel Interno de Custos e Lucro
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Visível apenas na edição — oculto no PDF e visão do cliente
                </p>
              </div>
              <Calculator className="w-5 h-5 text-[#00A8E8]" />
            </div>

            {/* 1. Cálculo do Vidro (Regra Têmpera 5cm) */}
            <div className="p-3.5 rounded-xl bg-slate-800/75 border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  1. Cálculo do Vidro (Regra Têmpera 5cm)
                </span>
                <span
                  data-glass-total-cost="true"
                  className="font-mono text-sm font-bold text-[#00A8E8] tabular-nums"
                >
                  {formatCurrencyBRL(internalCosts.glassTotalCost ?? 0)}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Adicione itens ao orçamento para calcular a área cobrada em múltiplos de 5 cm.
                </p>
              ) : (
                <div className="space-y-1.5 text-[11px] text-slate-300">
                  {items.map((item) => {
                    const metrics = calculateTemperedGlassMetrics({
                      widthMeters: item.widthMeters,
                      heightMeters: item.heightMeters,
                      sheetCount: item.sheetCount,
                      quantity: item.quantity,
                      glassPricePerM2: item.glassPricePerM2,
                      glassCurtainConfig: item.glassCurtainConfig,
                    });
                    return (
                      <div
                        key={`glass-breakdown-${item.id}`}
                        className="flex flex-col gap-1 bg-slate-900/60 px-2.5 py-2 rounded-lg min-w-0"
                      >
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <span className="font-medium text-slate-200 truncate">
                            {item.productName}
                          </span>
                          <span className="font-mono text-slate-200 tabular-nums shrink-0">
                            {formatCurrencyBRL(item.glassPricePerM2)}/m² ={' '}
                            {formatCurrencyBRL(item.glassCost)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
                          {metrics.sideBreakdowns.map((sb, sIdx) => (
                            <span key={sb.sideKey} className="whitespace-nowrap">
                              {sIdx > 0 ? '+ ' : ''}
                              {metrics.sideBreakdowns.length > 1 ? `${sb.label}: ` : ''}
                              <span className="font-mono text-white">
                                {sb.sheetCount}× ({formatMeters(sb.billedSheetWidthMeters)} ×{' '}
                                {formatMeters(sb.billedSheetHeightMeters)})
                              </span>
                            </span>
                          ))}
                          {item.quantity > 1 && <span>({item.quantity} un.)</span>}
                          <span>·</span>
                          <strong className="font-mono text-cyan-300 whitespace-nowrap">
                            {formatAreaM2(metrics.totalBilledAreaM2)}
                          </strong>
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between pt-1 text-slate-300">
                    <span>m² total cobrado:</span>
                    <span
                      data-total-billed-m2="true"
                      className="font-mono font-semibold text-white tabular-nums"
                    >
                      {formatAreaM2(internalCosts.totalBilledAreaM2 ?? 0)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Custo Exato do Kit (Varas 3m / 6m) */}
            <div className="p-3.5 rounded-xl bg-slate-800/75 border border-slate-700/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  2. Custo do Kit (Varas 3m / 6m)
                </span>
                <span
                  data-kit-total-cost="true"
                  className="font-mono text-sm font-bold text-[#00A8E8] tabular-nums"
                >
                  {formatCurrencyBRL(internalCosts.kitTotalCost ?? 0)}
                </span>
              </div>
              {items.length > 0 && (
                <div className="space-y-1.5 text-[11px] text-slate-400">
                  {items.map((item) => {
                    const kit =
                      item.kitCost ??
                      Math.max(0, item.totalItemCost - item.glassCost);
                    const unitAcc = calculateAccessoriesTotal(
                      item.accessoryItems,
                      item.extraMaterialCost ?? 0
                    );
                    const accSummary = formatAccessoriesSummaryText(
                      item.accessoryItems
                    );
                    return (
                      <div key={`kit-breakdown-${item.id}`} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            {item.productName} ({item.cutPlan.summaryText})
                          </span>
                          <span className="font-mono text-slate-200 tabular-nums shrink-0">
                            {formatCurrencyBRL(kit)}
                          </span>
                        </div>
                        {(accSummary || unitAcc > 0) && (
                          <div className="pl-2 text-[10px] text-cyan-200/90 font-mono">
                            + Acessórios:{' '}
                            {accSummary || formatCurrencyBRL(unitAcc)}
                            {item.quantity > 1 ? ` × ${item.quantity} un.` : ''}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {calculateQuoteAccessoriesTotal(items) > 0 && (
                    <div
                      data-quote-accessories-total="true"
                      className="flex items-center justify-between gap-2 pt-1.5 mt-1 border-t border-slate-700/80 text-cyan-300 font-semibold"
                    >
                      <span>Subtotal Acessórios / Ferragens:</span>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatCurrencyBRL(calculateQuoteAccessoriesTotal(items))}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Mão de Obra Própria & Terceirizada (R$) */}
            <div className="p-3.5 rounded-xl bg-slate-800/75 border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="labor-installation-cost"
                  className="text-xs font-semibold text-slate-200"
                >
                  3. Sua Mão de Obra / Terceirizados (R$)
                </label>
                <span className="text-[10px] text-slate-400">Separado do lucro</span>
              </div>
              {(internalCosts.itemsLaborCost ?? 0) > 0 && (
                <div className="flex items-center justify-between text-[11px] text-cyan-300 bg-slate-900/60 px-2.5 py-1.5 rounded-lg">
                  <span>Sua M.O. individual dos itens:</span>
                  <span
                    data-items-labor-cost="true"
                    className="font-mono font-semibold tabular-nums"
                  >
                    {formatCurrencyBRL(internalCosts.itemsLaborCost ?? 0)}
                  </span>
                </div>
              )}
              {(internalCosts.itemsOutsourcedLaborCost ?? 0) > 0 && (
                <div className="flex items-center justify-between text-[11px] text-amber-300 bg-amber-950/40 border border-amber-500/30 px-2.5 py-1.5 rounded-lg">
                  <span>M.O. Terceirizada (instalador externo):</span>
                  <span
                    data-items-outsourced-labor-cost="true"
                    className="font-mono font-semibold tabular-nums"
                  >
                    {formatCurrencyBRL(internalCosts.itemsOutsourcedLaborCost ?? 0)}
                  </span>
                </div>
              )}
              <input
                id="labor-installation-cost"
                type="text"
                inputMode="decimal"
                value={laborInstallationInput}
                onChange={(e) =>
                  setLaborInstallationInput(e.target.value.replace(/[^0-9.,]/g, ''))
                }
                placeholder={
                  (internalCosts.itemsLaborCost ?? 0) > 0
                    ? 'Sua M.O. adicional geral (opcional)'
                    : '0,00'
                }
                aria-label="Mão de Obra Própria Geral (R$)"
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
              {((internalCosts.itemsLaborCost ?? 0) > 0 ||
                (internalCosts.itemsOutsourcedLaborCost ?? 0) > 0) && (
                <div className="flex items-center justify-between text-[11px] text-slate-300 pt-0.5">
                  <span>Total Mão de Obra (Própria + Terceiro):</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {formatCurrencyBRL(internalCosts.laborInstallationCost ?? 0)}
                  </span>
                </div>
              )}
            </div>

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
                  type="text"
                  inputMode="decimal"
                  value={outsourcedPaintingInput}
                  onChange={(e) =>
                    setOutsourcedPaintingInput(e.target.value.replace(/[^0-9.,]/g, ''))
                  }
                  placeholder="0,00"
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-amber-500/40 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <p className="text-[11px] text-slate-300">
                  Kit selecionado marcado como <strong>Cru / Sem Pintura</strong>. Valor somado ao custo interno para abater do lucro líquido.
                </p>
              </div>
            )}

            {/* Despesas Operacionais Extras (ART, Ajudante, Combustível, % Perdas) */}
            <div className="rounded-xl bg-slate-800/50 border border-slate-700/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowExtraExpenses((prev) => !prev)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                <span>
                  Despesas extras opcionais (ART, Ajudante, Combustível, Perdas)
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[#00A8E8] shrink-0">
                  <span>
                    {formatCurrencyBRL(
                      internalCosts.insumosCost +
                        internalCosts.fuelCost +
                        internalCosts.helperTotalCost +
                        internalCosts.artCost
                    )}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      showExtraExpenses ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {showExtraExpenses && (
                <div className="p-3.5 pt-2 border-t border-slate-700/80 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Valores zerados por padrão para não somar duas vezes com Mão de Obra.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setInsumosPercentInput(String(settings.insumosPercent).replace('.', ','));
                        setFuelCostInput(String(settings.fuelCost).replace('.', ','));
                        setHelperDailyCountInput('1');
                        setHelperDailyRateInput(String(settings.helperDailyRate).replace('.', ','));
                      }}
                      className="text-[11px] font-semibold text-[#00A8E8] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Aplicar padrão da empresa
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Insumos / Perdas (%)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,0"
                        value={insumosPercentInput}
                        onChange={(e) =>
                          setInsumosPercentInput(e.target.value.replace(/[^0-9.,]/g, ''))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Combustível (R$)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={fuelCostInput}
                        onChange={(e) =>
                          setFuelCostInput(e.target.value.replace(/[^0-9.,]/g, ''))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Diárias Ajudante (Qtd)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={helperDailyCountInput}
                        onChange={(e) =>
                          setHelperDailyCountInput(e.target.value.replace(/[^0-9.,]/g, ''))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1">
                        Valor Diária (R$)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={helperDailyRateInput}
                        onChange={(e) =>
                          setHelperDailyRateInput(e.target.value.replace(/[^0-9.,]/g, ''))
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
                          Abatido apenas do custo interno
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#00A8E8] tabular-nums">
                      {formatCurrencyBRL(settings.artCost)}
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Custo Total da Obra */}
            <div className="space-y-1.5 text-xs border-t border-slate-800 pt-3">
              <div className="flex justify-between text-slate-300">
                <span>Custo do Vidro</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyBRL(internalCosts.glassTotalCost ?? 0)}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Custo do Kit</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyBRL(internalCosts.kitTotalCost ?? 0)}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Sua Mão de Obra</span>
                <span className="font-mono tabular-nums">
                  {formatCurrencyBRL(
                    internalCosts.ownLaborTotalCost ??
                      internalCosts.laborInstallationCost ??
                      0
                  )}
                </span>
              </div>
              {(internalCosts.itemsOutsourcedLaborCost ?? 0) > 0 && (
                <div className="flex justify-between text-amber-200">
                  <span>Mão de Obra Terceirizada (Terceiros)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyBRL(internalCosts.itemsOutsourcedLaborCost ?? 0)}
                  </span>
                </div>
              )}
              {internalCosts.insumosCost +
                internalCosts.fuelCost +
                internalCosts.helperTotalCost +
                internalCosts.artCost >
                0 && (
                <div className="flex justify-between text-slate-300">
                  <span>Despesas Extras (ART / Ajudante / Comb. / Perdas)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyBRL(
                      internalCosts.insumosCost +
                        internalCosts.fuelCost +
                        internalCosts.helperTotalCost +
                        internalCosts.artCost
                    )}
                  </span>
                </div>
              )}
              {(internalCosts.outsourcedPaintingCost ?? 0) > 0 && (
                <div className="flex justify-between text-amber-200">
                  <span>Pintura Terceirizada</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyBRL(internalCosts.outsourcedPaintingCost ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-slate-800">
                <span>Custo Total da Obra</span>
                <span
                  data-total-internal-cost="true"
                  className="font-mono tabular-nums"
                >
                  {formatCurrencyBRL(internalCosts.totalInternalCost)}
                </span>
              </div>
            </div>

            {/* 4. Simulador de Lucro Líquido (% ↔ R$) */}
            <div className="p-4 rounded-xl bg-slate-800/90 border border-slate-700 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  Simulador de Lucro Líquido
                </span>
                <div
                  role="group"
                  aria-label="Modo do simulador de lucro"
                  className="inline-flex p-0.5 rounded-lg bg-slate-900 border border-slate-700 self-start sm:self-auto"
                >
                  <button
                    type="button"
                    data-profit-mode="percent"
                    onClick={() => handleSwitchProfitMode('percent')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      profitMode === 'percent'
                        ? 'bg-[#00A8E8] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Porcentagem (%)
                  </button>
                  <button
                    type="button"
                    data-profit-mode="fixed"
                    onClick={() => handleSwitchProfitMode('fixed')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      profitMode === 'fixed'
                        ? 'bg-[#00A8E8] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Valor Fixo (R$)
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="flex-1">
                  <label
                    htmlFor="profit-simulator-input"
                    className="sr-only"
                  >
                    {profitMode === 'percent'
                      ? 'Lucro líquido em porcentagem (%)'
                      : 'Lucro líquido em reais (R$)'}
                  </label>
                  <div className="relative">
                    <input
                      id="profit-simulator-input"
                      type="text"
                      inputMode="decimal"
                      value={
                        profitMode === 'percent' ? profitPercentInput : profitFixedInput
                      }
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/[^0-9.,]/g, '');
                        if (profitMode === 'percent') {
                          setProfitPercentInput(cleaned);
                        } else {
                          setProfitFixedInput(cleaned);
                        }
                      }}
                      placeholder="0,00"
                      className="w-full px-3 py-2 pr-10 rounded-lg bg-slate-900 border border-slate-600 text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400">
                      {profitMode === 'percent' ? '%' : 'R$'}
                    </span>
                  </div>
                </div>

                <div
                  data-profit-equivalent="true"
                  className="px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-mono text-emerald-300 whitespace-nowrap tabular-nums"
                >
                  {profitMode === 'percent'
                    ? `= ${formatCurrencyBRL(pricing.netProfitAtCashPrice)}`
                    : `= ${internalCosts.profitMarginPercent.toFixed(2).replace('.', ',')}%`}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-700">
                <div>
                  <div className="text-[11px] text-slate-400">
                    Preço Final da Proposta (Pix)
                  </div>
                  <div
                    data-final-proposal-price="true"
                    className="font-mono text-xl font-bold text-[#00A8E8] tabular-nums"
                  >
                    {formatCurrencyBRL(pricing.cashPricePix)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Lucro Líquido</div>
                  <div
                    data-net-profit-value="true"
                    className="font-mono text-xl font-bold text-emerald-400 tabular-nums"
                  >
                    {formatCurrencyBRL(pricing.netProfitAtCashPrice)}
                  </div>
                </div>
              </div>

              {(internalCosts.ownLaborTotalCost ?? 0) > 0 && (
                <div
                  data-total-forza-earnings="true"
                  className="rounded-lg bg-emerald-950/60 border border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-emerald-200">
                    Ganho Total Forza Glass (Sua M.O. + Lucro):
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                    {formatCurrencyBRL(
                      roundCurrency(
                        (internalCosts.ownLaborTotalCost ?? 0) +
                          pricing.netProfitAtCashPrice
                      )
                    )}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Exibição na Proposta do Cliente */}
          <section
            data-proposal-display-options="true"
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-bold text-slate-900">
              Exibição na Proposta do Cliente
            </h3>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                id="quote-show-item-prices"
                type="checkbox"
                checked={showItemPricesToClient}
                onChange={(e) => {
                  triggerHapticFeedback('light');
                  setShowItemPricesToClient(e.target.checked);
                }}
                className="mt-0.5 rounded border-slate-300 text-[#00A8E8]"
              />
              <div>
                <div className="font-semibold text-slate-900">
                  Exibir valor individual de cada produto
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Quando ativado, mostra o valor comercial de venda de cada item na proposta (sem nunca revelar custo de vidro, kit, terceirizado ou lucro).
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-2 border-t border-slate-100">
              <input
                id="quote-group-identical-products"
                type="checkbox"
                checked={groupIdenticalProductsInProposal}
                onChange={(e) => {
                  triggerHapticFeedback('light');
                  setGroupIdenticalProductsInProposal(e.target.checked);
                }}
                className="mt-0.5 rounded border-slate-300 text-[#00A8E8]"
              />
              <div>
                <div className="font-semibold text-slate-900">
                  Agrupar produtos iguais na proposta
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Reúne itens do mesmo modelo em um único cartão com fotos e descrição única, listando abaixo as medidas e ambientes de cada unidade.
                </div>
              </div>
            </label>
          </section>

          {/* Condições de Sinal & Pagamento do Restante */}
          <section
            data-payment-terms-card="true"
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#00A8E8]" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Sinal & Pagamento do Restante
                </h3>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  id="quote-deposit-enabled"
                  type="checkbox"
                  checked={depositEnabled}
                  onChange={(e) => setDepositEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-[#00A8E8]"
                />
                <span>Ativar Sinal</span>
              </label>
            </div>

            {!depositEnabled ? (
              <p className="text-xs text-slate-500">
                Ative acima para definir entrada/sinal em % ou R$, sinalizar se já foi pago e liberar parcelamento ou pagamento pós-instalação do restante.
              </p>
            ) : (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Valor do Sinal
                  </span>
                  <div
                    role="group"
                    aria-label="Formato do sinal"
                    className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200"
                  >
                    <button
                      type="button"
                      data-deposit-mode="percent"
                      onClick={() => handleSwitchDepositMode('percent')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        depositMode === 'percent'
                          ? 'bg-[#00A8E8] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Porcentagem (%)
                    </button>
                    <button
                      type="button"
                      data-deposit-mode="fixed"
                      onClick={() => handleSwitchDepositMode('fixed')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        depositMode === 'fixed'
                          ? 'bg-[#00A8E8] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Valor (R$)
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      id="quote-deposit-input"
                      type="text"
                      inputMode="decimal"
                      value={depositValueInput}
                      onChange={(e) =>
                        setDepositValueInput(e.target.value.replace(/[^0-9.,]/g, ''))
                      }
                      placeholder="0"
                      className="w-full px-3 py-2 pr-10 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400">
                      {depositMode === 'percent' ? '%' : 'R$'}
                    </span>
                  </div>
                  <div
                    data-deposit-equivalent="true"
                    className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-nowrap tabular-nums"
                  >
                    {depositMode === 'percent'
                      ? `= ${formatCurrencyBRL(
                          pricing.paymentSummary?.depositAmount ?? 0
                        )}`
                      : `= ${(pricing.paymentSummary?.depositPercent ?? 0)
                          .toFixed(1)
                          .replace('.', ',')}%`}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700">
                    Situação do Sinal
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200">
                    <button
                      type="button"
                      data-deposit-status="a_pagar"
                      onClick={() => setDepositStatus('a_pagar')}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        depositStatus === 'a_pagar'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600'
                      }`}
                    >
                      A pagar (na aprovação)
                    </button>
                    <button
                      type="button"
                      data-deposit-status="pago"
                      onClick={() => setDepositStatus('pago')}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        depositStatus === 'pago'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Sinal já pago
                    </button>
                  </div>
                  {depositStatus === 'pago' && (
                    <input
                      type="text"
                      value={depositPaidDate}
                      onChange={(e) => setDepositPaidDate(e.target.value)}
                      placeholder="Ex: Pago via Pix em 15/03 (opcional)"
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  )}
                </div>

                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <span className="block text-xs font-medium text-slate-700">
                    Como o cliente pode pagar o Saldo Restante:
                  </span>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      id="quote-remaining-after-inst"
                      type="checkbox"
                      checked={allowRemainingAfterInstallation}
                      onChange={(e) =>
                        setAllowRemainingAfterInstallation(e.target.checked)
                      }
                    />
                    <span>Pagar restante após a instalação (Pix / Débito)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      id="quote-remaining-installments"
                      type="checkbox"
                      checked={allowRemainingInstallments}
                      onChange={(e) =>
                        setAllowRemainingInstallments(e.target.checked)
                      }
                    />
                    <span>Permitir parcelar restante no cartão (até 12x)</span>
                  </label>
                </div>

                {pricing.paymentSummary && (
                  <div className="p-3 rounded-xl bg-slate-900 text-white grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-400">
                        Sinal (
                        {pricing.paymentSummary.depositStatus === 'pago'
                          ? 'Já pago'
                          : 'A pagar'}
                        )
                      </div>
                      <div
                        data-summary-deposit-amount="true"
                        className="font-mono text-sm font-bold text-emerald-400 tabular-nums mt-0.5"
                      >
                        {formatCurrencyBRL(pricing.paymentSummary.depositAmount)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Saldo Restante</div>
                      <div
                        data-summary-remaining-amount="true"
                        className="font-mono text-sm font-bold text-[#00A8E8] tabular-nums mt-0.5"
                      >
                        {formatCurrencyBRL(pricing.paymentSummary.remainingAmount)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Valor Já Recebido (Controle Financeiro) */}
            <div
              data-payment-received-box="true"
              className="pt-3 border-t border-slate-100 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="quote-amount-received"
                  className="text-xs font-semibold text-slate-700"
                >
                  Valor Já Recebido (R$)
                </label>
                {pricing.paymentSummary?.depositEnabled &&
                  pricing.paymentSummary.depositStatus === 'pago' &&
                  amountReceivedInput.trim() === '' && (
                    <span className="text-[11px] font-mono text-emerald-700 tabular-nums">
                      Auto (sinal): {formatCurrencyBRL(pricing.paymentSummary.depositAmount)}
                    </span>
                  )}
              </div>
              <input
                id="quote-amount-received"
                type="text"
                inputMode="decimal"
                value={amountReceivedInput}
                onChange={(e) =>
                  setAmountReceivedInput(e.target.value.replace(/[^0-9.,]/g, ''))
                }
                placeholder="Opcional — vazio usa o sinal pago"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
              <p className="text-[11px] text-slate-500">
                Alimenta os indicadores de Valores Recebidos e Valores Pendentes no painel financeiro.
              </p>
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
                  type="text"
                  inputMode="decimal"
                  value={reverseTargetPrice}
                  onChange={(e) =>
                    setReverseTargetPrice(e.target.value.replace(/[^0-9.,]/g, ''))
                  }
                  placeholder="Ex: 5500,00"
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

            {parseDecimalInput(reverseTargetPrice) > 0 && (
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
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {pricing.paymentSummary?.depositEnabled &&
                pricing.paymentSummary.allowRemainingInstallments
                  ? 'Parcelamento do Restante (InfinitePay)'
                  : 'Parcelamento InfinitePay (Lucro Preservado)'}
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                Débito:{' '}
                {formatCurrencyBRL(
                  pricing.paymentSummary?.depositEnabled
                    ? pricing.paymentSummary.remainingDebitPrice
                    : pricing.debitPrice
                )}
              </span>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
              {(pricing.paymentSummary?.depositEnabled &&
              pricing.paymentSummary.allowRemainingInstallments
                ? pricing.paymentSummary.remainingInstallments
                : pricing.installments
              ).map((opt) => (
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
                  triggerHapticFeedback('confirm');
                  triggerVisualFeedback('copy-internal');
                  navigator.clipboard?.writeText(
                    buildInternalSummaryText(currentSnapshotQuote, settings)
                  );
                }}
                className={`px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                  activeFeedbackKey === 'copy-internal'
                    ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#00A8E8] transition-colors'
                }`}
              >
                {activeFeedbackKey === 'copy-internal' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Texto Copiado!</span>
                  </>
                ) : (
                  <span>Copiar Texto</span>
                )}
              </button>
              <a
                href={buildInternalSummaryWhatsAppUrl(currentSnapshotQuote, settings)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] text-white text-xs font-semibold"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Abrir WhatsApp da Equipe</span>
              </a>
            </div>
          </div>
        </div>
      )}

      <WhatsAppDispatchModal
        open={showClientWhatsAppModal}
        quote={currentSnapshotQuote}
        settings={settings}
        onClose={() => setShowClientWhatsAppModal(false)}
      />

      {lightboxLeadPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxLeadPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200"
          >
            <button
              type="button"
              onClick={() => setLightboxLeadPhoto(null)}
              aria-label="Fechar foto"
              className="absolute top-3 right-3 p-2 rounded-lg bg-slate-950/75 text-white hover:bg-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={lightboxLeadPhoto}
              alt="Foto enviada pelo cliente"
              className="w-full max-h-[80vh] object-contain bg-slate-900"
            />
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.payload.kind === 'warranty'
            ? 'Excluir garantia?'
            : 'Excluir item do orçamento?'
        }
        itemName={pendingDelete?.itemName ?? ''}
        description={
          pendingDelete?.payload.kind === 'warranty'
            ? 'Tem certeza que vai excluir esta garantia? Você poderá restaurar as garantias padrão a qualquer momento em "+ Adicionar Garantia".'
            : 'Tem certeza que vai excluir este item do orçamento? O cálculo de vidros e lucro será recalculado.'
        }
        onCancel={cancelDelete}
        onConfirm={handleConfirmPendingDelete}
      />
    </div>
  );
};
