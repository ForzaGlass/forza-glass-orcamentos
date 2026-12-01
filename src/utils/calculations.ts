import type {
  BarCutPlan,
  CatalogProduct,
  GlassType,
  InfinitePayRates,
  InstallmentOption,
  LeftoverStockItem,
  PartnerBrand,
  QuoteInternalCosts,
  QuoteItem,
  QuotePricing,
} from '../types/forza';

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundMeters(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatMeters(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(2).replace('.', ',')}m`;
}

/**
 * Calculates the most economical combination of 3m and 6m aluminum/kit bars
 * for a given width, optionally reusing an existing stock leftover piece.
 */
export function calculateBarCutPlan(params: {
  widthMeters: number;
  allow3m: boolean;
  cost3m: number;
  allow6m: boolean;
  cost6m: number;
  reusedLeftover?: Pick<LeftoverStockItem, 'id' | 'lengthMeters'> | null;
}): BarCutPlan {
  const width = Math.max(0, roundMeters(params.widthMeters));
  const allow3m = params.allow3m;
  const allow6m = params.allow6m;
  const cost3m = Math.max(0, params.cost3m);
  const cost6m = Math.max(0, params.cost6m);

  const baselineNoLeftover = findBestBarCombination(width, allow3m, cost3m, allow6m, cost6m);

  const leftoverLength = params.reusedLeftover
    ? Math.max(0, roundMeters(params.reusedLeftover.lengthMeters))
    : 0;

  if (!params.reusedLeftover || leftoverLength <= 0 || width <= 0) {
    return {
      widthMeters: width,
      reusedLeftoverId: null,
      reusedLeftoverLength: 0,
      reusedLeftoverSavings: 0,
      bars6mCount: baselineNoLeftover.bars6m,
      bars3mCount: baselineNoLeftover.bars3m,
      totalNewBarsMeters: baselineNoLeftover.totalMeters,
      totalProvidedMeters: baselineNoLeftover.totalMeters,
      newBarsCost: baselineNoLeftover.cost,
      newLeftoverMeters: baselineNoLeftover.leftover,
      summaryText: formatCutSummary(
        baselineNoLeftover.bars6m,
        baselineNoLeftover.bars3m,
        0,
        baselineNoLeftover.leftover
      ),
    };
  }

  const remainingToBuy = Math.max(0, roundMeters(width - leftoverLength));
  const withLeftoverBars =
    remainingToBuy > 0
      ? findBestBarCombination(remainingToBuy, allow3m, cost3m, allow6m, cost6m)
      : { bars6m: 0, bars3m: 0, totalMeters: 0, cost: 0, leftover: 0 };

  const totalProvided = roundMeters(leftoverLength + withLeftoverBars.totalMeters);
  const finalLeftover = Math.max(0, roundMeters(totalProvided - width));
  const savings = Math.max(0, roundCurrency(baselineNoLeftover.cost - withLeftoverBars.cost));

  return {
    widthMeters: width,
    reusedLeftoverId: params.reusedLeftover.id,
    reusedLeftoverLength: leftoverLength,
    reusedLeftoverSavings: savings,
    bars6mCount: withLeftoverBars.bars6m,
    bars3mCount: withLeftoverBars.bars3m,
    totalNewBarsMeters: withLeftoverBars.totalMeters,
    totalProvidedMeters: totalProvided,
    newBarsCost: withLeftoverBars.cost,
    newLeftoverMeters: finalLeftover,
    summaryText: formatCutSummary(
      withLeftoverBars.bars6m,
      withLeftoverBars.bars3m,
      leftoverLength,
      finalLeftover
    ),
  };
}

function findBestBarCombination(
  neededMeters: number,
  allow3m: boolean,
  cost3m: number,
  allow6m: boolean,
  cost6m: number
): { bars6m: number; bars3m: number; totalMeters: number; cost: number; leftover: number } {
  if (neededMeters <= 0) {
    return { bars6m: 0, bars3m: 0, totalMeters: 0, cost: 0, leftover: 0 };
  }

  if (!allow3m && !allow6m) {
    return { bars6m: 0, bars3m: 0, totalMeters: 0, cost: 0, leftover: 0 };
  }

  const max6 = allow6m ? Math.ceil(neededMeters / 6) : 0;
  const max3 = allow3m ? Math.ceil(neededMeters / 3) : 0;

  let best: {
    bars6m: number;
    bars3m: number;
    totalMeters: number;
    cost: number;
    leftover: number;
  } | null = null;

  for (let b6 = 0; b6 <= max6; b6++) {
    for (let b3 = 0; b3 <= max3; b3++) {
      if (b6 === 0 && b3 === 0) continue;
      const totalMeters = b6 * 6 + b3 * 3;
      if (totalMeters + 1e-6 < neededMeters) continue;

      const cost = roundCurrency(b6 * cost6m + b3 * cost3m);
      const leftover = roundMeters(totalMeters - neededMeters);
      const totalBars = b6 + b3;

      if (!best) {
        best = { bars6m: b6, bars3m: b3, totalMeters, cost, leftover };
        continue;
      }

      const bestBars = best.bars6m + best.bars3m;
      if (
        cost < best.cost - 1e-6 ||
        (Math.abs(cost - best.cost) <= 1e-6 &&
          (leftover < best.leftover - 1e-6 ||
            (Math.abs(leftover - best.leftover) <= 1e-6 && totalBars < bestBars)))
      ) {
        best = { bars6m: b6, bars3m: b3, totalMeters, cost, leftover };
      }
    }
  }

  return (
    best ?? {
      bars6m: 0,
      bars3m: 0,
      totalMeters: 0,
      cost: 0,
      leftover: 0,
    }
  );
}

function formatCutSummary(
  bars6m: number,
  bars3m: number,
  reusedLeftoverMeters: number,
  newLeftoverMeters: number
): string {
  const parts: string[] = [];
  if (bars6m > 0) parts.push(`${bars6m}x barra 6m`);
  if (bars3m > 0) parts.push(`${bars3m}x barra 3m`);
  if (reusedLeftoverMeters > 0) {
    parts.push(`sobra reutilizada ${formatMeters(reusedLeftoverMeters)}`);
  }
  const base = parts.length > 0 ? parts.join(' + ') : 'Sem barras necessárias';
  if (newLeftoverMeters > 0) {
    return `${base} (sobra prevista: ${formatMeters(newLeftoverMeters)})`;
  }
  return base;
}

/**
 * Checks whether a leftover stock item is compatible with a quote item.
 */
export function findCompatibleLeftovers(
  leftovers: LeftoverStockItem[],
  criteria: {
    productId?: string | null;
    productName: string;
    brandName: string;
    colorName: string;
    minLength?: number;
  },
  excludeIds: string[] = []
): LeftoverStockItem[] {
  const norm = (s: string) => s.trim().toLowerCase();
  const targetProd = norm(criteria.productName);
  const targetColor = norm(criteria.colorName);
  const targetBrand = norm(criteria.brandName);
  const minLen = criteria.minLength ?? 0.2;

  return leftovers
    .filter((item) => {
      if (excludeIds.includes(item.id)) return false;
      if (item.lengthMeters < minLen) return false;
      const sameProduct =
        (criteria.productId && item.productId && item.productId === criteria.productId) ||
        norm(item.productName) === targetProd;
      const sameColor = !targetColor || norm(item.colorName) === targetColor;
      const sameBrand =
        !targetBrand || !item.brandName || norm(item.brandName) === targetBrand;
      return sameProduct && sameColor && sameBrand;
    })
    .sort((a, b) => b.lengthMeters - a.lengthMeters);
}

export function calculateItemFinancials(item: {
  widthMeters: number;
  heightMeters: number;
  quantity: number;
  glassPricePerM2: number;
  extraMaterialCost: number;
  cutPlan: BarCutPlan;
}): { glassCost: number; totalItemCost: number } {
  const qty = Math.max(1, Math.round(item.quantity || 1));
  const area = Math.max(0, item.widthMeters) * Math.max(0, item.heightMeters);
  const glassCost = roundCurrency(area * Math.max(0, item.glassPricePerM2) * qty);
  const barsCost = roundCurrency(item.cutPlan.newBarsCost * qty);
  const extraCost = roundCurrency(Math.max(0, item.extraMaterialCost) * qty);
  return {
    glassCost,
    totalItemCost: roundCurrency(glassCost + barsCost + extraCost),
  };
}

/**
 * Computes full internal costs, target Pix cash price, and InfinitePay grossed-up
 * installment prices so Forza Glass preserves its exact net profit in every option.
 */
export function calculateQuoteFinancials(params: {
  items: QuoteItem[];
  insumosPercent: number;
  fuelCost: number;
  helperDailyCount: number;
  helperDailyRate: number;
  includeArt: boolean;
  artCost: number;
  outsourcedPaintingCost?: number;
  profitMarginPercent: number;
  infinitePayRates: InfinitePayRates;
}): { internalCosts: QuoteInternalCosts; pricing: QuotePricing } {
  const materialsCost = roundCurrency(
    params.items.reduce((sum, item) => sum + item.totalItemCost, 0)
  );
  const insumosPercent = Math.max(0, params.insumosPercent);
  const insumosCost = roundCurrency(materialsCost * (insumosPercent / 100));
  const fuelCost = roundCurrency(Math.max(0, params.fuelCost));
  const helperDailyCount = Math.max(0, params.helperDailyCount);
  const helperDailyRate = Math.max(0, params.helperDailyRate);
  const helperTotalCost = roundCurrency(helperDailyCount * helperDailyRate);
  const artCost = params.includeArt ? roundCurrency(Math.max(0, params.artCost)) : 0;
  const outsourcedPaintingCost = roundCurrency(
    Math.max(0, params.outsourcedPaintingCost ?? 0)
  );

  const totalInternalCost = roundCurrency(
    materialsCost +
      insumosCost +
      fuelCost +
      helperTotalCost +
      artCost +
      outsourcedPaintingCost
  );

  // Margin % is net margin over Pix sale price (clamped at 90% to avoid division by zero)
  const clampedMargin = Math.min(90, Math.max(0, params.profitMarginPercent));
  const cashPricePix =
    totalInternalCost > 0
      ? roundCurrency(totalInternalCost / (1 - clampedMargin / 100))
      : 0;
  const netProfitAtCashPrice = roundCurrency(cashPricePix - totalInternalCost);

  const debitFee = Math.min(95, Math.max(0, params.infinitePayRates.debit));
  const debitPrice =
    cashPricePix > 0 ? roundCurrency(cashPricePix / (1 - debitFee / 100)) : 0;

  const installments: InstallmentOption[] = [];
  for (let n = 1; n <= 12; n++) {
    const fee =
      n === 1
        ? params.infinitePayRates.credit1x
        : (params.infinitePayRates.installments[n] ?? params.infinitePayRates.credit1x);
    const safeFee = Math.min(95, Math.max(0, fee));
    const totalPrice =
      cashPricePix > 0 ? roundCurrency(cashPricePix / (1 - safeFee / 100)) : 0;
    const installmentValue = roundCurrency(totalPrice / n);
    installments.push({
      installments: n,
      feePercent: safeFee,
      totalPrice,
      installmentValue,
    });
  }

  return {
    internalCosts: {
      materialsCost,
      insumosPercent,
      insumosCost,
      fuelCost,
      helperDailyCount,
      helperDailyRate,
      helperTotalCost,
      includeArt: params.includeArt,
      artCost,
      outsourcedPaintingCost,
      totalInternalCost,
      profitMarginPercent: clampedMargin,
    },
    pricing: {
      cashPricePix,
      netProfitAtCashPrice,
      debitPrice,
      installments,
    },
  };
}

/**
 * Reverse Discount Calculator:
 * Given a negotiated closing price R$ X and payment method fee %,
 * computes real net revenue, real net profit, and real net margin %.
 */
export function calculateReverseDiscount(params: {
  targetClosingPrice: number;
  feePercent: number;
  totalInternalCost: number;
}): {
  netReceived: number;
  feeAmount: number;
  realNetProfit: number;
  realMarginPercent: number;
  markupPercent: number;
} {
  const price = Math.max(0, params.targetClosingPrice);
  const fee = Math.min(99, Math.max(0, params.feePercent));
  const feeAmount = roundCurrency(price * (fee / 100));
  const netReceived = roundCurrency(price - feeAmount);
  const realNetProfit = roundCurrency(netReceived - params.totalInternalCost);
  const realMarginPercent =
    netReceived > 0 ? roundCurrency((realNetProfit / netReceived) * 100) : 0;
  const markupPercent =
    params.totalInternalCost > 0
      ? roundCurrency((realNetProfit / params.totalInternalCost) * 100)
      : 0;

  return {
    netReceived,
    feeAmount,
    realNetProfit,
    realMarginPercent,
    markupPercent,
  };
}

/**
 * Validates Brazilian CPF (11 digits) or CNPJ (14 digits) format & check digits.
 */
export function validateCpfOrCnpj(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11) {
    if (/^(\d)\1{10}$/.test(digits)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
    let check1 = (sum * 10) % 11;
    if (check1 === 10) check1 = 0;
    if (check1 !== Number(digits[9])) return false;

    sum = 0;
    for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
    let check2 = (sum * 10) % 11;
    if (check2 === 10) check2 = 0;
    return check2 === Number(digits[10]);
  }

  if (digits.length === 14) {
    if (/^(\d)\1{13}$/.test(digits)) return false;
    const calcDigit = (slice: string, weights: number[]) => {
      const sum = slice
        .split('')
        .reduce((acc, ch, idx) => acc + Number(ch) * weights[idx], 0);
      const rem = sum % 11;
      return rem < 2 ? 0 : 11 - rem;
    };
    const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const d1 = calcDigit(digits.slice(0, 12), w1);
    const d2 = calcDigit(digits.slice(0, 13), w2);
    return d1 === Number(digits[12]) && d2 === Number(digits[13]);
  }

  return false;
}

export function formatCpfCnpj(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

export function normalizeWhatsAppBrazil(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  const trimmed = digits.replace(/^0+/, '');
  return `55${trimmed}`;
}

/**
 * Returns true when a partner brand belongs to Forza Glass's automatic Premium line
 * (Olgacolor and Ideia Glass).
 */
export function isPremiumPartnerBrand(brandName?: string | null): boolean {
  if (!brandName) return false;
  const normalized = brandName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return normalized.includes('olgacolor') || normalized.includes('ideia glass');
}

/**
 * Splits a technical differentials description into clean bullet points for Premium cards.
 */
export function parseTechnicalBullets(rawText?: string | null): string[] {
  if (!rawText) return [];
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const hasExplicitBreaks = /[\n;•]/.test(trimmed) || /(?:^|\s)-\s+/.test(trimmed);
  const rawParts = hasExplicitBreaks
    ? trimmed.split(/[\n;•]+|(?:^|\s)-\s+/)
    : trimmed.split(/,\s+/);

  return rawParts
    .map((part) => part.replace(/^[-•*\s]+|[.\s]+$/g, '').trim())
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
}

/**
 * Resolves the partner brand (name, logo, and technical seal) associated with
 * a quote item's selected glass/mirror via `glass_types.brand_id` or snapshot fields.
 */
export function resolveItemGlassBrand(
  item: Pick<
    QuoteItem,
    | 'glassTypeId'
    | 'glassBrandId'
    | 'glassBrandName'
    | 'glassBrandLogoUrl'
    | 'glassBrandCertificationSeal'
  >,
  brands: PartnerBrand[],
  glassTypes: GlassType[] = []
): {
  brandId: string | null;
  name: string;
  logoUrl: string;
  certificationSeal: string;
} | null {
  const linkedGlass = item.glassTypeId
    ? glassTypes.find((g) => g.id === item.glassTypeId)
    : undefined;
  const resolvedBrandId = linkedGlass?.brandId ?? item.glassBrandId ?? null;
  const linkedBrand = resolvedBrandId
    ? brands.find((b) => b.id === resolvedBrandId)
    : undefined;

  const name = linkedBrand?.name || item.glassBrandName || '';
  const logoUrl = linkedBrand?.logoUrl || item.glassBrandLogoUrl || '';
  const certificationSeal =
    linkedBrand?.certificationSeal || item.glassBrandCertificationSeal || '';

  if (!resolvedBrandId && !name && !logoUrl && !certificationSeal) {
    return null;
  }

  return {
    brandId: resolvedBrandId,
    name,
    logoUrl,
    certificationSeal,
  };
}

export interface GalleryPhotoEntry {
  url: string;
  label: string;
  isDetail: boolean;
}

/**
 * Resolves up to 3 photos for a proposal item: 1 main installed photo + up to 2 technical detail photos.
 */
export function resolveItemGalleryPhotos(
  item: Pick<QuoteItem, 'productId' | 'photoUrl' | 'detailPhotos'>,
  products: CatalogProduct[] = []
): GalleryPhotoEntry[] {
  const linkedProduct = item.productId
    ? products.find((p) => p.id === item.productId)
    : undefined;

  const mainUrl = (item.photoUrl || linkedProduct?.photoUrl || '').trim();
  const rawDetails =
    item.detailPhotos && item.detailPhotos.length > 0
      ? item.detailPhotos
      : linkedProduct?.detailPhotos ?? [];

  const uniqueDetails: string[] = [];
  for (const d of rawDetails) {
    const clean = (d || '').trim();
    if (!clean || clean === mainUrl || uniqueDetails.includes(clean)) continue;
    uniqueDetails.push(clean);
    if (uniqueDetails.length >= 2) break;
  }

  const gallery: GalleryPhotoEntry[] = [];
  if (mainUrl) {
    gallery.push({
      url: mainUrl,
      label: 'Foto Principal',
      isDetail: false,
    });
  }
  uniqueDetails.forEach((url, idx) => {
    gallery.push({
      url,
      label: `Detalhe Técnico ${idx + 1}`,
      isDetail: true,
    });
  });

  return gallery;
}


