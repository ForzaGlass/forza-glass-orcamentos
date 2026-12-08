import {
  PROJECT_EXECUTION_STAGES,
  type AccessoryCostItem,
  type BarCutPlan,
  type CatalogProduct,
  type ClientRecord,
  type CurtainSegment,
  type CurtainShape,
  type DoorSpec,
  type FinishColor,
  type GlassCurtainConfig,
  type GlassCurtainLateralSide,
  type GlassCurtainLayout,
  type GlassCurtainStackingPoint,
  type GlassType,
  type InfinitePayRates,
  type InstallmentOption,
  type LeftoverStockItem,
  type PartnerBrand,
  type PaymentTermsSummary,
  type ProfitSimulatorMode,
  type ProjectExecutionStage,
  type Quote,
  type QuoteInternalCosts,
  type QuoteItem,
  type QuotePaymentTerms,
  type QuotePricing,
  type QuoteStatus,
  type WarrantyEntry,
  type WarrantyUnit,
} from '../types/forza';

/**
 * Parses numeric inputs formatted with either Brazilian comma (e.g. "3,00")
 * or dot (e.g. "3.00") reliably without NaN or badInput truncation.
 */
export function parseDecimalInput(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }
  const clean = String(raw ?? '')
    .trim()
    .replace(/\s+/g, '');
  if (!clean) return 0;
  const normalized =
    clean.includes(',') && clean.includes('.')
      ? clean.replace(/\./g, '').replace(',', '.')
      : clean.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundMeters(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundAreaM2(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/**
 * Standard tempered glass billing rule: rounds a linear dimension (in meters)
 * up to the next multiple of 5 cm (0.05m).
 */
export function roundUpTo5Cm(meters: number): number {
  const safe = Math.max(0, Number.isFinite(meters) ? meters : 0);
  if (safe === 0) return 0;
  const mm = Math.round(safe * 1000 * 100) / 100;
  const steps = Math.ceil((mm - 1e-6) / 50);
  return roundMeters((steps * 50) / 1000);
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

export function formatAreaM2(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(2).replace('.', ',')} m²`;
}

export function formatWarrantyDuration(duration: number, unit: WarrantyUnit): string {
  const safe = Math.max(1, Math.round(Number(duration) || 1));
  if (unit === 'Anos') {
    return `${safe} ${safe === 1 ? 'Ano' : 'Anos'}`;
  }
  return `${safe} ${safe === 1 ? 'Mês' : 'Meses'}`;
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

export function formatKitVarasLabel(
  cutPlan: Pick<BarCutPlan, 'bars6mCount' | 'bars3mCount' | 'reusedLeftoverLength'>,
  quantity = 1
): string {
  const qty = Math.max(1, Math.round(quantity || 1));
  const b6 = cutPlan.bars6mCount * qty;
  const b3 = cutPlan.bars3mCount * qty;
  const parts: string[] = [];
  if (b6 > 0) parts.push(`${b6}x ${b6 === 1 ? 'vara' : 'varas'} 6m`);
  if (b3 > 0) parts.push(`${b3}x ${b3 === 1 ? 'vara' : 'varas'} 3m`);
  if (cutPlan.reusedLeftoverLength > 0) {
    parts.push(`sobra reutilizada ${formatMeters(cutPlan.reusedLeftoverLength)}`);
  }
  return parts.length > 0 ? parts.join(' + ') : 'Sem varas necessárias';
}

function formatCutSummary(
  bars6m: number,
  bars3m: number,
  reusedLeftoverMeters: number,
  newLeftoverMeters: number
): string {
  const base = formatKitVarasLabel({
    bars6mCount: bars6m,
    bars3mCount: bars3m,
    reusedLeftoverLength: reusedLeftoverMeters,
  });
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

export function mapCurtainLayoutToShape(layout: GlassCurtainLayout): CurtainShape {
  if (layout === 'l_shape') return 'L';
  if (layout === 'u_shape') return 'U';
  return 'reta';
}

export function mapCurtainShapeToLayout(shape: CurtainShape): GlassCurtainLayout {
  if (shape === 'L') return 'l_shape';
  if (shape === 'U') return 'u_shape';
  return 'straight';
}

export function buildCurtainSegmentsFromConfig(
  config: GlassCurtainConfig
): CurtainSegment[] {
  const segments: CurtainSegment[] = [];
  if (
    config.layout === 'u_shape' ||
    (config.layout === 'l_shape' && config.lateralSide === 'left')
  ) {
    segments.push({
      label: 'Lateral Esquerda',
      widthMeters: Math.max(0, roundMeters(config.leftWidthMeters || 0)),
      glassCount: Math.max(1, Math.round(config.leftSheetCount || 1)),
    });
  }
  segments.push({
    label: 'Frontal',
    widthMeters: Math.max(0, roundMeters(config.frontWidthMeters || 0)),
    glassCount: Math.max(1, Math.round(config.frontSheetCount || 1)),
  });
  if (
    config.layout === 'u_shape' ||
    (config.layout === 'l_shape' && config.lateralSide === 'right')
  ) {
    segments.push({
      label: 'Lateral Direita',
      widthMeters: Math.max(0, roundMeters(config.rightWidthMeters || 0)),
      glassCount: Math.max(1, Math.round(config.rightSheetCount || 1)),
    });
  }
  return segments;
}

export function buildGlassCurtainConfigFromShapeSegments(params: {
  shape: CurtainShape;
  segments: CurtainSegment[];
  heightMeters: number;
  lateralSide?: GlassCurtainLateralSide;
  stackingPoint?: GlassCurtainStackingPoint;
}): GlassCurtainConfig {
  const layout = mapCurtainShapeToLayout(params.shape);
  const segs = params.segments;
  const findByKeyword = (kw: string) =>
    segs.find((s) => s.label.toLowerCase().includes(kw));

  const frontSeg =
    findByKeyword('front') ??
    (params.shape === 'U' ? segs[1] : params.shape === 'L' ? segs[0] : segs[0]);
  const leftSeg = findByKeyword('esq');
  const rightSeg = findByKeyword('dir');

  let lateralSide: GlassCurtainLateralSide = params.lateralSide ?? 'left';
  if (params.shape === 'L' && !params.lateralSide) {
    if (rightSeg && !leftSeg) {
      lateralSide = 'right';
    } else if (segs.length >= 2 && segs[0].label.toLowerCase().includes('front')) {
      lateralSide = 'right';
    } else {
      lateralSide = 'left';
    }
  }

  const resolvedLeft =
    leftSeg ??
    (params.shape === 'U'
      ? segs[0]
      : params.shape === 'L' && lateralSide === 'left'
      ? segs[0]
      : undefined);

  const resolvedRight =
    rightSeg ??
    (params.shape === 'U'
      ? segs[2]
      : params.shape === 'L' && lateralSide === 'right'
      ? segs[1]
      : undefined);

  const defaultStacking: GlassCurtainStackingPoint =
    params.stackingPoint ??
    (params.shape === 'U' ? 'both' : lateralSide === 'right' ? 'right' : 'left');

  return {
    layout,
    lateralSide,
    stackingPoint: defaultStacking,
    frontWidthMeters: Math.max(0, roundMeters(frontSeg?.widthMeters ?? 1)),
    frontSheetCount: Math.max(1, Math.round(frontSeg?.glassCount ?? 1)),
    leftWidthMeters: Math.max(0, roundMeters(resolvedLeft?.widthMeters ?? 0)),
    leftSheetCount: Math.max(1, Math.round(resolvedLeft?.glassCount ?? 1)),
    rightWidthMeters: Math.max(0, roundMeters(resolvedRight?.widthMeters ?? 0)),
    rightSheetCount: Math.max(1, Math.round(resolvedRight?.glassCount ?? 1)),
    heightMeters: Math.max(0, roundMeters(params.heightMeters || 2.2)),
  };
}

export function buildGlassCurtainConfigFromItem(
  item: Pick<
    QuoteItem,
    | 'category'
    | 'glassCurtainConfig'
    | 'curtainShape'
    | 'curtainSegments'
    | 'widthMeters'
    | 'heightMeters'
    | 'sheetCount'
  >
): GlassCurtainConfig | null {
  if (item.category !== 'Cortina de Vidro') return null;
  if (item.glassCurtainConfig) return item.glassCurtainConfig;
  if (item.curtainSegments && item.curtainSegments.length > 0) {
    return buildGlassCurtainConfigFromShapeSegments({
      shape: item.curtainShape ?? 'reta',
      segments: item.curtainSegments,
      heightMeters: item.heightMeters,
    });
  }
  return {
    layout: 'straight',
    lateralSide: 'left',
    stackingPoint: 'left',
    frontWidthMeters: item.widthMeters,
    frontSheetCount:
      item.sheetCount ?? Math.max(1, Math.round(item.widthMeters / 0.65)),
    leftWidthMeters: 0,
    leftSheetCount: 1,
    rightWidthMeters: 0,
    rightSheetCount: 1,
    heightMeters: item.heightMeters,
  };
}

export function formatEstimatedSheetDimensions(
  totalWidthMeters: number,
  sheetCount: number,
  heightMeters: number
): {
  sheetWidthMeters: number;
  sheetHeightMeters: number;
  widthText: string;
  dimensionsText: string;
} {
  const count = Math.max(1, Math.round(sheetCount || 1));
  const safeW = Math.max(0, Number.isFinite(totalWidthMeters) ? totalWidthMeters : 0);
  const safeH = Math.max(0, Number.isFinite(heightMeters) ? heightMeters : 0);
  const rawSheetW = safeW / count;
  const widthText = `~${formatMeters(rawSheetW)}`;
  return {
    sheetWidthMeters: roundMeters(rawSheetW),
    sheetHeightMeters: roundMeters(safeH),
    widthText,
    dimensionsText: `${widthText} × ${formatMeters(safeH)}`,
  };
}

export interface GlassCurtainSideBreakdown {
  sideKey: 'left' | 'front' | 'right';
  label: string;
  widthMeters: number;
  sheetCount: number;
  rawSheetWidthMeters: number;
  billedSheetWidthMeters: number;
  billedSheetHeightMeters: number;
  singleSheetAreaM2: number;
  billedAreaM2: number;
}

export interface GlassCurtainSummary {
  totalLinearWidthMeters: number;
  totalSheetCount: number;
  heightMeters: number;
  billedHeightMeters: number;
  totalSingleUnitAreaM2: number;
  sides: GlassCurtainSideBreakdown[];
}

export function resolveGlassCurtainSummary(
  config: GlassCurtainConfig
): GlassCurtainSummary {
  const safeHeight = Math.max(
    0,
    Number.isFinite(config.heightMeters) ? config.heightMeters : 0
  );
  const billedHeight = roundUpTo5Cm(safeHeight);

  const rawSides: Array<{
    sideKey: 'left' | 'front' | 'right';
    label: string;
    widthMeters: number;
    sheetCount: number;
  }> = [];

  if (
    config.layout === 'u_shape' ||
    (config.layout === 'l_shape' && config.lateralSide === 'left')
  ) {
    rawSides.push({
      sideKey: 'left',
      label: 'Lateral Esquerda',
      widthMeters: Math.max(0, roundMeters(config.leftWidthMeters || 0)),
      sheetCount: Math.max(1, Math.round(config.leftSheetCount || 1)),
    });
  }

  rawSides.push({
    sideKey: 'front',
    label: 'Frontal',
    widthMeters: Math.max(0, roundMeters(config.frontWidthMeters || 0)),
    sheetCount: Math.max(1, Math.round(config.frontSheetCount || 1)),
  });

  if (
    config.layout === 'u_shape' ||
    (config.layout === 'l_shape' && config.lateralSide === 'right')
  ) {
    rawSides.push({
      sideKey: 'right',
      label: 'Lateral Direita',
      widthMeters: Math.max(0, roundMeters(config.rightWidthMeters || 0)),
      sheetCount: Math.max(1, Math.round(config.rightSheetCount || 1)),
    });
  }

  const sides: GlassCurtainSideBreakdown[] = rawSides.map((s) => {
    const rawSheetWidth = roundAreaM2(s.widthMeters / s.sheetCount);
    const billedSheetWidth = roundUpTo5Cm(rawSheetWidth);
    const singleSheetAreaM2 = roundAreaM2(billedSheetWidth * billedHeight);
    const billedAreaM2 = roundAreaM2(singleSheetAreaM2 * s.sheetCount);
    return {
      sideKey: s.sideKey,
      label: s.label,
      widthMeters: s.widthMeters,
      sheetCount: s.sheetCount,
      rawSheetWidthMeters: rawSheetWidth,
      billedSheetWidthMeters: billedSheetWidth,
      billedSheetHeightMeters: billedHeight,
      singleSheetAreaM2,
      billedAreaM2,
    };
  });

  return {
    totalLinearWidthMeters: roundMeters(
      sides.reduce((sum, s) => sum + s.widthMeters, 0)
    ),
    totalSheetCount: sides.reduce((sum, s) => sum + s.sheetCount, 0),
    heightMeters: roundMeters(safeHeight),
    billedHeightMeters: billedHeight,
    totalSingleUnitAreaM2: roundAreaM2(
      sides.reduce((sum, s) => sum + s.billedAreaM2, 0)
    ),
    sides,
  };
}

function desiredOpenCountForEnd(totalSheets: number): number {
  if (totalSheets >= 5) return 3;
  if (totalSheets >= 2) return 2;
  return 1;
}

export interface OpenSheetDistribution {
  leftSideOpen: number;
  frontLeftOpen: number;
  frontRightOpen: number;
  rightSideOpen: number;
}

/**
 * Determines how many sheets (2 or 3 when available) are pivoted open at 90°
 * at each end based on layout and selected stacking point (Esquerda, Direita, Ambos).
 */
export function computeGlassCurtainOpenCounts(
  config: GlassCurtainConfig,
  isOpen: boolean
): OpenSheetDistribution {
  if (!isOpen) {
    return {
      leftSideOpen: 0,
      frontLeftOpen: 0,
      frontRightOpen: 0,
      rightSideOpen: 0,
    };
  }

  const stackLeft =
    config.stackingPoint === 'left' || config.stackingPoint === 'both';
  const stackRight =
    config.stackingPoint === 'right' || config.stackingPoint === 'both';

  const leftSheets = Math.max(1, Math.round(config.leftSheetCount || 1));
  const frontSheets = Math.max(1, Math.round(config.frontSheetCount || 1));
  const rightSheets = Math.max(1, Math.round(config.rightSheetCount || 1));

  if (config.layout === 'straight') {
    if (stackLeft && stackRight) {
      let l = Math.min(frontSheets >= 6 ? 3 : 2, frontSheets);
      let r = Math.min(frontSheets >= 6 ? 3 : 2, Math.max(0, frontSheets - l));
      if (frontSheets === 2) {
        l = 1;
        r = 1;
      }
      return {
        leftSideOpen: 0,
        frontLeftOpen: l,
        frontRightOpen: r,
        rightSideOpen: 0,
      };
    }
    if (stackLeft) {
      return {
        leftSideOpen: 0,
        frontLeftOpen: Math.min(desiredOpenCountForEnd(frontSheets), frontSheets),
        frontRightOpen: 0,
        rightSideOpen: 0,
      };
    }
    return {
      leftSideOpen: 0,
      frontLeftOpen: 0,
      frontRightOpen: Math.min(desiredOpenCountForEnd(frontSheets), frontSheets),
      rightSideOpen: 0,
    };
  }

  if (config.layout === 'l_shape') {
    if (config.lateralSide === 'left') {
      return {
        leftSideOpen: stackLeft
          ? Math.min(desiredOpenCountForEnd(leftSheets), leftSheets)
          : 0,
        frontLeftOpen: 0,
        frontRightOpen: stackRight
          ? Math.min(desiredOpenCountForEnd(frontSheets), frontSheets)
          : 0,
        rightSideOpen: 0,
      };
    }
    return {
      leftSideOpen: 0,
      frontLeftOpen: stackLeft
        ? Math.min(desiredOpenCountForEnd(frontSheets), frontSheets)
        : 0,
      frontRightOpen: 0,
      rightSideOpen: stackRight
        ? Math.min(desiredOpenCountForEnd(rightSheets), rightSheets)
        : 0,
    };
  }

  // U shape
  return {
    leftSideOpen: stackLeft
      ? Math.min(desiredOpenCountForEnd(leftSheets), leftSheets)
      : 0,
    frontLeftOpen: 0,
    frontRightOpen: 0,
    rightSideOpen: stackRight
      ? Math.min(desiredOpenCountForEnd(rightSheets), rightSheets)
      : 0,
  };
}

export interface TemperedGlassMetrics {
  sheetCount: number;
  quantity: number;
  rawSheetWidthMeters: number;
  rawSheetHeightMeters: number;
  billedSheetWidthMeters: number;
  billedSheetHeightMeters: number;
  singleSheetAreaM2: number;
  totalBilledAreaM2: number;
  glassPricePerM2: number;
  glassCost: number;
  sideBreakdowns: GlassCurtainSideBreakdown[];
}

/**
 * Computes individual glass sheet dimensions rounded up to 5 cm (0.05m) multiples
 * on both width and height, total billed m², and exact glass cost.
 * When `glassCurtainConfig` is provided, computes 5 cm sheet rounding separately per active side.
 */
export function calculateTemperedGlassMetrics(params: {
  widthMeters: number;
  heightMeters: number;
  sheetCount?: number;
  quantity?: number;
  glassPricePerM2: number;
  glassCurtainConfig?: GlassCurtainConfig | null;
}): TemperedGlassMetrics {
  const qty = Math.max(1, Math.round(params.quantity || 1));
  const pricePerM2 = Math.max(
    0,
    Number.isFinite(params.glassPricePerM2) ? params.glassPricePerM2 : 0
  );

  if (params.glassCurtainConfig) {
    const summary = resolveGlassCurtainSummary(params.glassCurtainConfig);
    const totalBilledAreaM2 = roundAreaM2(summary.totalSingleUnitAreaM2 * qty);
    const glassCost = roundCurrency(totalBilledAreaM2 * pricePerM2);
    const primarySide =
      summary.sides.find((s) => s.sideKey === 'front') ?? summary.sides[0];

    return {
      sheetCount: summary.totalSheetCount,
      quantity: qty,
      rawSheetWidthMeters: primarySide?.rawSheetWidthMeters ?? 0,
      rawSheetHeightMeters: summary.heightMeters,
      billedSheetWidthMeters: primarySide?.billedSheetWidthMeters ?? 0,
      billedSheetHeightMeters: summary.billedHeightMeters,
      singleSheetAreaM2: primarySide?.singleSheetAreaM2 ?? 0,
      totalBilledAreaM2,
      glassPricePerM2: pricePerM2,
      glassCost,
      sideBreakdowns: summary.sides,
    };
  }

  const sheets = Math.max(1, Math.round(params.sheetCount || 1));
  const safeWidth = Math.max(0, Number.isFinite(params.widthMeters) ? params.widthMeters : 0);
  const safeHeight = Math.max(0, Number.isFinite(params.heightMeters) ? params.heightMeters : 0);

  const rawSheetWidthMeters = roundAreaM2(safeWidth / sheets);
  const rawSheetHeightMeters = roundMeters(safeHeight);
  const billedSheetWidthMeters = roundUpTo5Cm(rawSheetWidthMeters);
  const billedSheetHeightMeters = roundUpTo5Cm(rawSheetHeightMeters);
  const singleSheetAreaM2 = roundAreaM2(billedSheetWidthMeters * billedSheetHeightMeters);
  const totalBilledAreaM2 = roundAreaM2(singleSheetAreaM2 * sheets * qty);
  const glassCost = roundCurrency(totalBilledAreaM2 * pricePerM2);

  return {
    sheetCount: sheets,
    quantity: qty,
    rawSheetWidthMeters,
    rawSheetHeightMeters,
    billedSheetWidthMeters,
    billedSheetHeightMeters,
    singleSheetAreaM2,
    totalBilledAreaM2,
    glassPricePerM2: pricePerM2,
    glassCost,
    sideBreakdowns: [
      {
        sideKey: 'front',
        label: 'Frontal',
        widthMeters: roundMeters(safeWidth),
        sheetCount: sheets,
        rawSheetWidthMeters,
        billedSheetWidthMeters,
        billedSheetHeightMeters,
        singleSheetAreaM2,
        billedAreaM2: roundAreaM2(singleSheetAreaM2 * sheets),
      },
    ],
  };
}

export function calculateItemFinancials(item: {
  widthMeters: number;
  heightMeters: number;
  sheetCount?: number;
  quantity: number;
  glassPricePerM2: number;
  manualGlassCost?: number | null;
  noGlass?: boolean;
  glassDimensionsOverride?: {
    widthMeters: number;
    heightMeters: number;
    sheetCount?: number;
  } | null;
  manualKitCost?: number | null;
  extraMaterialCost: number;
  manualTotalCost?: number | null;
  laborCost?: number;
  outsourcedLaborCost?: number;
  cutPlan: BarCutPlan;
  glassCurtainConfig?: GlassCurtainConfig | null;
}): {
  glassCost: number;
  kitCost: number;
  laborCost: number;
  outsourcedLaborCost: number;
  totalItemCost: number;
  isManualOverride: boolean;
  isManualKitOverride: boolean;
  isManualGlassOverride: boolean;
  glassMetrics: TemperedGlassMetrics;
} {
  const hasDimensionOverride = Boolean(item.glassDimensionsOverride);
  const hasManualGlass =
    !hasDimensionOverride &&
    item.manualGlassCost !== null &&
    item.manualGlassCost !== undefined &&
    Number.isFinite(item.manualGlassCost) &&
    item.manualGlassCost >= 0;

  const effectiveGlassWidth = item.glassDimensionsOverride
    ? item.glassDimensionsOverride.widthMeters
    : item.widthMeters;
  const effectiveGlassHeight = item.glassDimensionsOverride
    ? item.glassDimensionsOverride.heightMeters
    : item.heightMeters;
  const effectiveGlassSheets = item.glassDimensionsOverride
    ? Math.max(1, Math.round(item.glassDimensionsOverride.sheetCount || 1))
    : item.sheetCount;
  const effectiveGlassCurtain = item.glassDimensionsOverride
    ? null
    : item.glassCurtainConfig;

  const rawGlassMetrics = calculateTemperedGlassMetrics({
    widthMeters: effectiveGlassWidth,
    heightMeters: effectiveGlassHeight,
    sheetCount: effectiveGlassSheets,
    quantity: item.quantity,
    glassPricePerM2: item.noGlass || hasManualGlass ? 0 : item.glassPricePerM2,
    glassCurtainConfig: effectiveGlassCurtain,
  });
  const qty = rawGlassMetrics.quantity;
  const effectiveGlassCost = item.noGlass
    ? 0
    : hasManualGlass
    ? roundCurrency(Number(item.manualGlassCost) * qty)
    : rawGlassMetrics.glassCost;
  const glassMetrics: TemperedGlassMetrics =
    item.noGlass || hasManualGlass
      ? {
          ...rawGlassMetrics,
          totalBilledAreaM2: 0,
          glassCost: effectiveGlassCost,
        }
      : rawGlassMetrics;

  const hasManualKit =
    item.manualKitCost !== null &&
    item.manualKitCost !== undefined &&
    Number.isFinite(item.manualKitCost) &&
    item.manualKitCost >= 0;
  const barsCost = hasManualKit
    ? roundCurrency(Number(item.manualKitCost) * qty)
    : roundCurrency(item.cutPlan.newBarsCost * qty);
  const extraCost = roundCurrency(Math.max(0, item.extraMaterialCost) * qty);
  const baseKitCost = roundCurrency(barsCost + extraCost);
  const laborCost = roundCurrency(Math.max(0, item.laborCost ?? 0));
  const outsourcedLaborCost = roundCurrency(Math.max(0, item.outsourcedLaborCost ?? 0));

  if (
    item.manualTotalCost !== null &&
    item.manualTotalCost !== undefined &&
    Number.isFinite(item.manualTotalCost) &&
    item.manualTotalCost >= 0
  ) {
    const manualTotal = roundCurrency(item.manualTotalCost);
    if (manualTotal >= glassMetrics.glassCost) {
      return {
        glassCost: glassMetrics.glassCost,
        kitCost: roundCurrency(manualTotal - glassMetrics.glassCost),
        laborCost,
        outsourcedLaborCost,
        totalItemCost: manualTotal,
        isManualOverride: true,
        isManualKitOverride: hasManualKit,
        isManualGlassOverride: hasManualGlass,
        glassMetrics,
      };
    }
    return {
      glassCost: manualTotal,
      kitCost: 0,
      laborCost,
      outsourcedLaborCost,
      totalItemCost: manualTotal,
      isManualOverride: true,
      isManualKitOverride: hasManualKit,
      isManualGlassOverride: hasManualGlass,
      glassMetrics,
    };
  }

  return {
    glassCost: glassMetrics.glassCost,
    kitCost: baseKitCost,
    laborCost,
    outsourcedLaborCost,
    totalItemCost: roundCurrency(glassMetrics.glassCost + baseKitCost),
    isManualOverride: false,
    isManualKitOverride: hasManualKit,
    isManualGlassOverride: hasManualGlass,
    glassMetrics,
  };
}

export function calculateInstallmentTable(
  netCashAmount: number,
  infinitePayRates: InfinitePayRates
): { debitPrice: number; installments: InstallmentOption[] } {
  const safeCash = roundCurrency(Math.max(0, netCashAmount));
  const debitFee = Math.min(95, Math.max(0, infinitePayRates.debit));
  const debitPrice =
    safeCash > 0 ? roundCurrency(safeCash / (1 - debitFee / 100)) : 0;

  const installments: InstallmentOption[] = [];
  for (let n = 1; n <= 12; n++) {
    const fee =
      n === 1
        ? infinitePayRates.credit1x
        : (infinitePayRates.installments[n] ?? infinitePayRates.credit1x);
    const safeFee = Math.min(95, Math.max(0, fee));
    const totalPrice =
      safeCash > 0 ? roundCurrency(safeCash / (1 - safeFee / 100)) : 0;
    const installmentValue = roundCurrency(totalPrice / n);
    installments.push({
      installments: n,
      feePercent: safeFee,
      totalPrice,
      installmentValue,
    });
  }

  return { debitPrice, installments };
}

export function calculatePaymentTermsSummary(params: {
  cashPricePix: number;
  paymentTerms?: QuotePaymentTerms;
  infinitePayRates: InfinitePayRates;
}): PaymentTermsSummary {
  const safeTotal = roundCurrency(Math.max(0, params.cashPricePix));
  const terms = params.paymentTerms;
  if (!terms || !terms.depositEnabled) {
    const table = calculateInstallmentTable(safeTotal, params.infinitePayRates);
    return {
      depositEnabled: false,
      depositStatus: terms?.depositStatus ?? 'a_pagar',
      depositAmount: 0,
      depositPercent: 0,
      remainingAmount: safeTotal,
      remainingDebitPrice: table.debitPrice,
      remainingInstallments: table.installments,
      allowRemainingInstallments: terms?.allowRemainingInstallments ?? true,
      allowRemainingAfterInstallation: terms?.allowRemainingAfterInstallation ?? true,
      ...(terms?.depositPaidDate ? { depositPaidDate: terms.depositPaidDate } : {}),
    };
  }

  let rawDeposit = 0;
  if (terms.depositMode === 'percent') {
    const pct = Math.min(100, Math.max(0, terms.depositValue || 0));
    rawDeposit = roundCurrency(safeTotal * (pct / 100));
  } else {
    rawDeposit = roundCurrency(Math.max(0, terms.depositValue || 0));
  }

  const depositAmount = roundCurrency(Math.min(safeTotal, Math.max(0, rawDeposit)));
  const depositPercent =
    safeTotal > 0 ? roundCurrency((depositAmount / safeTotal) * 100) : 0;
  const remainingAmount = roundCurrency(Math.max(0, safeTotal - depositAmount));

  const remainingTable = calculateInstallmentTable(
    remainingAmount,
    params.infinitePayRates
  );

  return {
    depositEnabled: true,
    depositStatus: terms.depositStatus ?? 'a_pagar',
    depositAmount,
    depositPercent,
    remainingAmount,
    remainingDebitPrice: remainingTable.debitPrice,
    remainingInstallments: remainingTable.installments,
    allowRemainingInstallments: Boolean(terms.allowRemainingInstallments),
    allowRemainingAfterInstallation: Boolean(terms.allowRemainingAfterInstallation),
    ...(terms.depositPaidDate ? { depositPaidDate: terms.depositPaidDate } : {}),
  };
}

/**
 * Computes full internal costs (Glass + Kit + Labor/Installation + optional extras),
 * Cost + Profit final Pix price (supporting both % over cost and fixed R$),
 * InfinitePay grossed-up installment prices preserving net profit,
 * and optional deposit (Sinal) + remaining balance summary.
 */
export function calculateQuoteFinancials(params: {
  items: QuoteItem[];
  laborInstallationCost?: number;
  insumosPercent?: number;
  fuelCost?: number;
  helperDailyCount?: number;
  helperDailyRate?: number;
  includeArt?: boolean;
  artCost?: number;
  outsourcedPaintingCost?: number;
  profitMode?: ProfitSimulatorMode;
  profitMarginPercent: number;
  profitFixedValue?: number;
  warranties?: WarrantyEntry[];
  paymentTerms?: QuotePaymentTerms;
  infinitePayRates: InfinitePayRates;
}): { internalCosts: QuoteInternalCosts; pricing: QuotePricing } {
  const glassTotalCost = roundCurrency(
    params.items.reduce((sum, item) => sum + (item.glassCost || 0), 0)
  );
  const kitTotalCost = roundCurrency(
    params.items.reduce((sum, item) => {
      const kit =
        item.kitCost !== undefined
          ? item.kitCost
          : Math.max(0, (item.totalItemCost || 0) - (item.glassCost || 0));
      return sum + kit;
    }, 0)
  );
  const itemsLaborCost = roundCurrency(
    params.items.reduce((sum, item) => sum + Math.max(0, item.laborCost ?? 0), 0)
  );
  const itemsOutsourcedLaborCost = roundCurrency(
    params.items.reduce((sum, item) => sum + Math.max(0, item.outsourcedLaborCost ?? 0), 0)
  );
  const totalBilledAreaM2 = roundAreaM2(
    params.items.reduce((sum, item) => {
      if (item.billedAreaM2 !== undefined) return sum + item.billedAreaM2;
      if (isItemWithoutGlass(item)) return sum;
      const hasDoorDetailDims =
        item.doorSpec?.material === 'aluminio' &&
        item.doorSpec?.hasGlassDetail &&
        (item.doorSpec.glassDetailWidthMeters ?? 0) > 0 &&
        (item.doorSpec.glassDetailHeightMeters ?? 0) > 0;
      const metrics = calculateTemperedGlassMetrics({
        widthMeters: hasDoorDetailDims
          ? item.doorSpec!.glassDetailWidthMeters!
          : item.widthMeters,
        heightMeters: hasDoorDetailDims
          ? item.doorSpec!.glassDetailHeightMeters!
          : item.heightMeters,
        sheetCount: hasDoorDetailDims
          ? item.doorSpec!.glassDetailSheetCount ?? 1
          : item.sheetCount,
        quantity: item.quantity,
        glassPricePerM2: item.glassPricePerM2,
        glassCurtainConfig: hasDoorDetailDims ? null : item.glassCurtainConfig,
      });
      return sum + metrics.totalBilledAreaM2;
    }, 0)
  );

  const materialsCost = roundCurrency(glassTotalCost + kitTotalCost);
  const generalLaborCost = roundCurrency(
    Math.max(0, params.laborInstallationCost ?? 0)
  );
  const ownLaborTotalCost = roundCurrency(itemsLaborCost + generalLaborCost);
  const laborInstallationCost = roundCurrency(
    ownLaborTotalCost + itemsOutsourcedLaborCost
  );
  const insumosPercent = Math.max(0, params.insumosPercent ?? 0);
  const insumosCost = roundCurrency(materialsCost * (insumosPercent / 100));
  const fuelCost = roundCurrency(Math.max(0, params.fuelCost ?? 0));
  const helperDailyCount = Math.max(0, params.helperDailyCount ?? 0);
  const helperDailyRate = Math.max(0, params.helperDailyRate ?? 0);
  const helperTotalCost = roundCurrency(helperDailyCount * helperDailyRate);
  const artCost = params.includeArt ? roundCurrency(Math.max(0, params.artCost ?? 0)) : 0;
  const outsourcedPaintingCost = roundCurrency(
    Math.max(0, params.outsourcedPaintingCost ?? 0)
  );

  const totalInternalCost = roundCurrency(
    glassTotalCost +
      kitTotalCost +
      laborInstallationCost +
      insumosCost +
      fuelCost +
      helperTotalCost +
      artCost +
      outsourcedPaintingCost
  );

  const profitMode: ProfitSimulatorMode = params.profitMode ?? 'percent';
  let netProfitAtCashPrice = 0;
  let effectivePercent = 0;

  if (profitMode === 'fixed') {
    netProfitAtCashPrice = roundCurrency(Math.max(0, params.profitFixedValue ?? 0));
    effectivePercent =
      totalInternalCost > 0
        ? roundCurrency((netProfitAtCashPrice / totalInternalCost) * 100)
        : 0;
  } else {
    effectivePercent = Math.max(0, params.profitMarginPercent || 0);
    netProfitAtCashPrice = roundCurrency(totalInternalCost * (effectivePercent / 100));
  }

  const cashPricePix = roundCurrency(totalInternalCost + netProfitAtCashPrice);
  const { debitPrice, installments } = calculateInstallmentTable(
    cashPricePix,
    params.infinitePayRates
  );

  const paymentSummary = params.paymentTerms
    ? calculatePaymentTermsSummary({
        cashPricePix,
        paymentTerms: params.paymentTerms,
        infinitePayRates: params.infinitePayRates,
      })
    : undefined;

  return {
    internalCosts: {
      glassTotalCost,
      kitTotalCost,
      totalBilledAreaM2,
      itemsLaborCost,
      itemsOutsourcedLaborCost,
      generalLaborCost,
      ownLaborTotalCost,
      laborInstallationCost,
      materialsCost,
      insumosPercent,
      insumosCost,
      fuelCost,
      helperDailyCount,
      helperDailyRate,
      helperTotalCost,
      includeArt: Boolean(params.includeArt),
      artCost,
      outsourcedPaintingCost,
      totalInternalCost,
      profitMode,
      profitMarginPercent: roundCurrency(effectivePercent),
      profitFixedValue: netProfitAtCashPrice,
      ...(params.warranties !== undefined ? { warranties: params.warranties } : {}),
    },
    pricing: {
      cashPricePix,
      netProfitAtCashPrice,
      debitPrice,
      installments,
      ...(paymentSummary ? { paymentSummary } : {}),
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

export function normalizeQuoteItemPhotos(
  photoUrl?: string,
  detailPhotos?: string[]
): { photoUrl: string; detailPhotos: string[] } {
  const unique: string[] = [];
  const candidates = [photoUrl ?? '', ...(detailPhotos ?? [])];
  for (const raw of candidates) {
    const clean = (raw || '').trim();
    if (!clean || unique.includes(clean)) continue;
    unique.push(clean);
    if (unique.length >= 3) break;
  }
  return {
    photoUrl: unique[0] ?? '',
    detailPhotos: unique.slice(1, 3),
  };
}

export interface ParsedVideoSource {
  kind: 'none' | 'youtube' | 'vimeo' | 'direct';
  url: string;
  embedUrl?: string;
  label: string;
}

export function normalizeVideoUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^data:video\/[a-z0-9.+-]+;base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function resolveItemVideoUrl(
  item: Pick<QuoteItem, 'productId' | 'videoUrl'>,
  products: CatalogProduct[] = []
): string {
  const direct = normalizeVideoUrl(item.videoUrl);
  if (direct) return direct;
  const linkedProduct = item.productId
    ? products.find((p) => p.id === item.productId)
    : undefined;
  return normalizeVideoUrl(linkedProduct?.videoUrl);
}

export function parseVideoSource(rawUrl?: string | null): ParsedVideoSource {
  const safeUrl = normalizeVideoUrl(rawUrl);
  if (!safeUrl) {
    return { kind: 'none', url: '', label: '' };
  }
  if (/^data:video\//i.test(safeUrl)) {
    return {
      kind: 'direct',
      url: safeUrl,
      label: 'Vídeo Demonstrativo',
    };
  }
  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase();

    // YouTube watch, youtu.be, shorts, embed
    if (host.includes('youtube.com') || host === 'youtu.be') {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      } else {
        videoId = parsed.searchParams.get('v') ?? '';
      }
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'youtube',
          url: safeUrl,
          embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0`,
          label: 'Vídeo YouTube',
        };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
      if (match?.[1]) {
        return {
          kind: 'vimeo',
          url: safeUrl,
          embedUrl: `https://player.vimeo.com/video/${match[1]}`,
          label: 'Vídeo Vimeo',
        };
      }
    }

    return {
      kind: 'direct',
      url: safeUrl,
      label: 'Vídeo Demonstrativo',
    };
  } catch {
    return { kind: 'none', url: '', label: '' };
  }
}

const ESSENTIAL_FINISH_COLORS: FinishColor[] = [
  { id: 'col-preto', name: 'Preto Fosco', hexCode: '#18181B' },
  { id: 'col-branco', name: 'Branco', hexCode: '#F8FAFC' },
];

/**
 * Ensures standard architectural glazing finishes (Preto Fosco and Branco) are
 * included in finish color options when missing from remote/local catalog data.
 */
export function mergeEssentialFinishColors(
  colors: FinishColor[],
  ensureStandards = true
): { merged: FinishColor[]; missingToSeed: FinishColor[] } {
  const base = Array.isArray(colors) ? [...colors] : [];
  if (!ensureStandards) {
    return { merged: base, missingToSeed: [] };
  }

  const hasPreto = base.some((c) => c.name.toLowerCase().includes('preto'));
  const hasBranco = base.some((c) => c.name.toLowerCase().includes('branco'));

  const missingToSeed: FinishColor[] = [];
  if (!hasPreto) missingToSeed.push(ESSENTIAL_FINISH_COLORS[0]);
  if (!hasBranco) missingToSeed.push(ESSENTIAL_FINISH_COLORS[1]);

  return {
    merged: [...missingToSeed, ...base],
    missingToSeed,
  };
}

export interface CurtainGlassRecommendation {
  applies: boolean;
  floorLevel: number | null;
  floorLabel: string;
  maxSheetWidthMeters: number;
  heightMeters: number;
  selectedThicknessMm: number | null;
  selectedGlassName: string;
  recommendedMinThicknessMm: 8 | 10;
  recommendedSpecLabel: string;
  status: 'unverified' | 'compliant' | 'warning';
  reasonSummary: string;
  detailedInternalNote: string;
  detailedClientNote: string;
  normReference: string;
}

export function formatFloorLevelLabel(floorLevel: number | null | undefined): string {
  if (floorLevel === null || floorLevel === undefined || !Number.isFinite(floorLevel)) {
    return 'Não informado';
  }
  const rounded = Math.max(0, Math.round(floorLevel));
  if (rounded === 0) return 'Térreo / Casa';
  return `${rounded}º andar`;
}

export function parseGlassThicknessFromName(glassName?: string): number | null {
  if (!glassName) return null;
  const match = glassName.match(/(\d+)\s*mm/i);
  if (match) {
    const val = Number(match[1]);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  const lamMatch = glassName.match(/(\d+)\s*\+\s*(\d+)/);
  if (lamMatch) {
    const val = Number(lamMatch[1]) + Number(lamMatch[2]);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  return null;
}

/**
 * Evaluates floor level + per-sheet dimensions against Forza Glass / ABNT NBR 16259 & NBR 7199
 * guidelines:
 * - Up to 4th floor AND sheet <= 0.60m wide x 1.50m tall: 8mm Tempered allowed.
 * - Over 0.60m wide OR over 1.50m tall: recommends 10mm.
 * - Above 4th floor: recommends 10mm (Tempered or Tempered-Laminated) due to higher wind load.
 */
export function evaluateCurtainGlassRecommendation(params: {
  category: string;
  floorLevel?: number | null;
  widthMeters: number;
  heightMeters: number;
  sheetCount?: number;
  glassCurtainConfig?: GlassCurtainConfig | null;
  glassThicknessMm?: number | null;
  glassTypeName?: string;
}): CurtainGlassRecommendation {
  const normReference = 'ABNT NBR 16259 / NBR 7199';
  const floorLevel =
    params.floorLevel !== null &&
    params.floorLevel !== undefined &&
    Number.isFinite(params.floorLevel)
      ? Math.max(0, Math.round(params.floorLevel))
      : null;
  const floorLabel = formatFloorLevelLabel(floorLevel);
  const selectedGlassName = (params.glassTypeName || '').trim() || 'Vidro selecionado';
  const parsedFromName = parseGlassThicknessFromName(selectedGlassName);
  const selectedThicknessMm =
    params.glassThicknessMm && params.glassThicknessMm > 0
      ? params.glassThicknessMm
      : parsedFromName;

  if (params.category !== 'Cortina de Vidro') {
    return {
      applies: false,
      floorLevel,
      floorLabel,
      maxSheetWidthMeters: 0,
      heightMeters: params.heightMeters,
      selectedThicknessMm,
      selectedGlassName,
      recommendedMinThicknessMm: 8,
      recommendedSpecLabel: '',
      status: 'compliant',
      reasonSummary: '',
      detailedInternalNote: '',
      detailedClientNote: '',
      normReference,
    };
  }

  let maxSheetWidthMeters = 0;
  if (params.glassCurtainConfig) {
    const summary = resolveGlassCurtainSummary(params.glassCurtainConfig);
    maxSheetWidthMeters = summary.sides.reduce((max, s) => {
      const sw = s.widthMeters / Math.max(1, s.sheetCount);
      return sw > max ? sw : max;
    }, 0);
  } else {
    const sheets = Math.max(1, Math.round(params.sheetCount || 1));
    maxSheetWidthMeters = Math.max(0, params.widthMeters) / sheets;
  }
  maxSheetWidthMeters = Math.round((maxSheetWidthMeters + Number.EPSILON) * 100) / 100;
  const heightMeters = Math.max(0, params.heightMeters || 0);

  const exceedsWidth = maxSheetWidthMeters > 0.6 + 1e-6;
  const exceedsHeight = heightMeters > 1.5 + 1e-6;
  const exceeds8mmDimensions = exceedsWidth || exceedsHeight;
  const exceeds4thFloor = floorLevel !== null && floorLevel > 4;

  const recommendedMinThicknessMm: 8 | 10 =
    exceeds8mmDimensions || exceeds4thFloor ? 10 : 8;

  const recommendedSpecLabel = exceeds4thFloor
    ? 'Vidro 10mm (Temperado 10mm ou Temperado Laminado 5+5)'
    : exceeds8mmDimensions
    ? 'Vidro Temperado 10mm (ou Temperado Laminado 10mm)'
    : 'Vidro Temperado 8mm (ou 10mm)';

  const isPlainCommonGlass =
    /\bcomum\b|\bfloat\b|\brecozido\b/i.test(selectedGlassName) &&
    !/temperado|laminado/i.test(selectedGlassName);

  const sheetDimsText = `${formatMeters(maxSheetWidthMeters)} × ${formatMeters(heightMeters)}`;

  let reasonSummary = '';
  if (exceeds4thFloor && exceeds8mmDimensions) {
    reasonSummary = `Andar elevado (${floorLabel}) e folha estimada de ~${sheetDimsText} excedem o limite para 8mm (máx. 0,60m × 1,50m até o 4º andar).`;
  } else if (exceeds4thFloor) {
    reasonSummary = `Instalação no ${floorLabel} (acima do 4º andar) exige maior resistência à carga de vento.`;
  } else if (exceeds8mmDimensions) {
    reasonSummary = `Folha estimada de ~${sheetDimsText} excede o limite de 0,60m × 1,50m para vidro 8mm.`;
  } else {
    reasonSummary = `Folha de ~${sheetDimsText}${
      floorLevel !== null ? ` no ${floorLabel}` : ''
    } dentro da faixa compatível com ${recommendedMinThicknessMm}mm.`;
  }

  let status: CurtainGlassRecommendation['status'] = 'compliant';
  if (isPlainCommonGlass) {
    status = 'warning';
    reasonSummary =
      'Vidro comum não é indicado para cortina de vidro retrátil; utilize vidro Temperado ou Temperado Laminado.';
  } else if (
    selectedThicknessMm !== null &&
    selectedThicknessMm < recommendedMinThicknessMm
  ) {
    status = 'warning';
  } else if (floorLevel === null && !exceeds8mmDimensions) {
    status = 'unverified';
  }

  const detailedInternalNote =
    status === 'warning'
      ? `${reasonSummary} Recomendação técnica (${normReference}): utilizar ${recommendedSpecLabel}. Caso o cliente opte por manter "${selectedGlassName}" por questão orçamentária, a proposta exibirá uma nota técnica discreta documentando a especificação recomendada e a ciência do contratante (verificar também regras do condomínio).`
      : status === 'unverified'
      ? `Informe o andar da instalação para validar a espessura ideal conforme carga de vento (${normReference}). Para folhas de até 0,60m × 1,50m até o 4º andar, 8mm atende; acima disso ou a partir do 5º andar, recomenda-se 10mm.`
      : `Especificação "${selectedGlassName}" compatível com ${
          floorLevel !== null ? floorLabel : 'as medidas informadas'
        } (~${sheetDimsText}) segundo referência ${normReference}.${
          exceeds4thFloor
            ? ' Em pavimentos acima do 4º andar, confirme também eventual exigência de vidro Temperado Laminado ou ART na convenção do condomínio.'
            : ''
        }`;

  const detailedClientNote =
    status === 'warning'
      ? `Para o pavimento informado (${floorLabel}) e folhas estimadas em ~${sheetDimsText}, a recomendação técnica de referência (${normReference}) é ${recommendedSpecLabel}. A opção por "${selectedGlassName}" neste orçamento atende à solicitação comercial/orçamentária do cliente, ficando recomendada a conferência prévia junto à convenção do condomínio.`
      : `Especificação "${selectedGlassName}" dimensionada para ${floorLabel} com folhas estimadas em ~${sheetDimsText} (${normReference}).`;

  return {
    applies: true,
    floorLevel,
    floorLabel,
    maxSheetWidthMeters,
    heightMeters,
    selectedThicknessMm,
    selectedGlassName,
    recommendedMinThicknessMm,
    recommendedSpecLabel,
    status,
    reasonSummary,
    detailedInternalNote,
    detailedClientNote,
    normReference,
  };
}

export function normalizeCepDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 8);
}

export function formatCep(raw: string): string {
  const digits = normalizeCepDigits(raw);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function isValidCep(raw: string): boolean {
  return normalizeCepDigits(raw).length === 8;
}

function normalizeClientNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function upsertClientRecordFromQuote(
  currentClients: ClientRecord[],
  source: Pick<
    Quote,
    'clientName' | 'clientPhone' | 'clientDocument' | 'clientZipCode' | 'clientAddress'
  >
): { clients: ClientRecord[]; savedClient: ClientRecord | null } {
  const trimmedName = (source.clientName || '').trim();
  if (!trimmedName) {
    return { clients: currentClients, savedClient: null };
  }

  const docDigits = (source.clientDocument || '').replace(/\D/g, '');
  const phoneDigits = (source.clientPhone || '').replace(/\D/g, '');
  const nameKey = normalizeClientNameKey(trimmedName);
  const now = new Date().toISOString();

  const existingIdx = currentClients.findIndex((c) => {
    const cDoc = (c.document || '').replace(/\D/g, '');
    if (docDigits.length >= 11 && cDoc === docDigits) return true;
    const cPhone = (c.phone || '').replace(/\D/g, '');
    if (phoneDigits.length >= 8 && cPhone === phoneDigits && normalizeClientNameKey(c.name) === nameKey) {
      return true;
    }
    return normalizeClientNameKey(c.name) === nameKey && (docDigits === '' || cDoc === '');
  });

  const formattedDoc = docDigits ? formatCpfCnpj(docDigits) : '';
  const formattedCep = formatCep(source.clientZipCode || '');
  const cleanPhone = (source.clientPhone || '').trim();
  const cleanAddress = (source.clientAddress || '').trim();

  if (existingIdx >= 0) {
    const prev = currentClients[existingIdx];
    const updated: ClientRecord = {
      ...prev,
      name: trimmedName,
      document: formattedDoc || prev.document,
      phone: cleanPhone || prev.phone,
      cep: formattedCep || prev.cep,
      address: cleanAddress || prev.address,
      updatedAt: now,
    };
    const next = currentClients.map((c, idx) => (idx === existingIdx ? updated : c));
    return { clients: next, savedClient: updated };
  }

  const created: ClientRecord = {
    id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmedName,
    document: formattedDoc,
    phone: cleanPhone,
    cep: formattedCep,
    address: cleanAddress,
    notes: '',
    createdAt: now,
    updatedAt: now,
  };

  return { clients: [created, ...currentClients], savedClient: created };
}

export function mergeClientsWithQuotes(
  storedClients: ClientRecord[],
  quotes: Quote[]
): ClientRecord[] {
  let acc = [...(storedClients ?? [])];
  for (const q of quotes ?? []) {
    acc = upsertClientRecordFromQuote(acc, q).clients;
  }
  return acc;
}

export interface ApprovalTimelineStep {
  id: 'approved' | 'inspection' | 'production' | 'installation' | 'client_review';
  stepNumber: number;
  title: string;
  description: string;
  state: 'done' | 'active' | 'pending';
}

/**
 * Gera um código de protocolo legível e único por aprovação (ex.: FG-428-9B4K)
 * usando número do orçamento, token/documento e checksum determinístico.
 */
export function generateApprovalProtocolCode(
  quoteNumber: string,
  seedText = '',
  approvedAtIso = ''
): string {
  const numDigits = (quoteNumber || '').replace(/\D/g, '');
  const shortNum = numDigits.slice(-3).padStart(3, '0') || '001';
  const rawSeed = `${quoteNumber}|${seedText}|${approvedAtIso}`;
  let hash = 2166136261;
  for (let i = 0; i < rawSeed.length; i++) {
    hash ^= rawSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  let val = Math.abs(hash) >>> 0;
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[val % alphabet.length];
    val = Math.floor(val / alphabet.length) || ((hash >>> (i * 5)) & 0xffff) + i + 7;
  }
  return `FG-${shortNum}-${suffix}`;
}

export function resolveEffectiveExecutionStage(
  status: QuoteStatus,
  executionStage?: ProjectExecutionStage | null
): ProjectExecutionStage {
  if (
    executionStage &&
    PROJECT_EXECUTION_STAGES.some((s) => s.id === executionStage)
  ) {
    return executionStage;
  }
  return status === 'Obra Fechada' ? 'producao_certificada' : 'conferencia_tecnica';
}

export function getNextExecutionStage(
  current: ProjectExecutionStage
): ProjectExecutionStage | null {
  const order: ProjectExecutionStage[] = [
    'conferencia_tecnica',
    'producao_certificada',
    'instalacao',
    'vistoria_cliente',
    'concluido',
  ];
  const idx = order.indexOf(current);
  if (idx < 0 || idx >= order.length - 1) return null;
  return order[idx + 1];
}

export function resolveApprovalTimelineSteps(
  status: QuoteStatus,
  executionDeadline?: string,
  executionStage?: ProjectExecutionStage | null
): ApprovalTimelineStep[] {
  const effectiveStage = resolveEffectiveExecutionStage(status, executionStage);
  const stageOrder: Record<ProjectExecutionStage, number> = {
    conferencia_tecnica: 1,
    producao_certificada: 2,
    instalacao: 3,
    vistoria_cliente: 4,
    concluido: 5,
  };
  const order = stageOrder[effectiveStage];
  const deadlineNote = executionDeadline?.trim()
    ? `Prazo previsto: ${executionDeadline.trim()}.`
    : 'Dentro do prazo combinado na proposta.';

  return [
    {
      id: 'approved',
      stepNumber: 1,
      title: 'Proposta Aprovada',
      description: 'Aceite digital registrado com CPF/CNPJ e código de protocolo gerado.',
      state: 'done',
    },
    {
      id: 'inspection',
      stepNumber: 2,
      title: 'Conferência Técnica',
      description:
        'Nossa equipe entra em contato pelo WhatsApp para agendar a medição fina na obra.',
      state: order > 1 ? 'done' : 'active',
    },
    {
      id: 'production',
      stepNumber: 3,
      title: 'Produção Certificada',
      description: `Corte dos perfis, acabamentos e fabricação dos vidros sob medida. ${deadlineNote}`,
      state: order > 2 ? 'done' : order === 2 ? 'active' : 'pending',
    },
    {
      id: 'installation',
      stepNumber: 4,
      title: 'Instalação em Obra',
      description:
        'Equipe técnica em campo realizando montagem limpa, nivelamento e vedação.',
      state: order > 3 ? 'done' : order === 3 ? 'active' : 'pending',
    },
    {
      id: 'client_review',
      stepNumber: 5,
      title: 'Vistoria com o Cliente',
      description:
        'Conferência final ponto a ponto com o cliente na obra e ativação oficial das garantias.',
      state: order > 4 ? 'done' : order === 4 ? 'active' : 'pending',
    },
  ];
}

export interface CommercialItemPrice {
  unitPrice: number;
  totalPrice: number;
}

/**
 * Proportionally allocates the final commercial proposal price (Pix) across quote items
 * so item subtotals sum to the exact cent without exposing internal costs or margins.
 */
export function computeCommercialItemPrices(
  quote: Pick<Quote, 'items' | 'pricing'>
): Record<string, CommercialItemPrice> {
  const result: Record<string, CommercialItemPrice> = {};
  const items = quote.items ?? [];
  if (items.length === 0) return result;

  const targetTotal = roundCurrency(Math.max(0, quote.pricing?.cashPricePix ?? 0));
  const weights = items.map((item) => {
    const base =
      Math.max(0, item.totalItemCost || 0) +
      Math.max(0, item.laborCost ?? 0) +
      Math.max(0, item.outsourcedLaborCost ?? 0);
    return base;
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let allocated = 0;
  items.forEach((item, idx) => {
    const qty = Math.max(1, Math.round(item.quantity || 1));
    let totalPrice: number;
    if (idx === items.length - 1) {
      totalPrice = roundCurrency(Math.max(0, targetTotal - allocated));
    } else {
      const ratio =
        totalWeight > 0 ? weights[idx] / totalWeight : 1 / items.length;
      totalPrice = roundCurrency(targetTotal * ratio);
      allocated = roundCurrency(allocated + totalPrice);
    }
    result[item.id] = {
      unitPrice: roundCurrency(totalPrice / qty),
      totalPrice,
    };
  });

  return result;
}

export interface ProposalItemGroup {
  groupKey: string;
  leadItem: QuoteItem;
  items: QuoteItem[];
  totalUnits: number;
}

function normalizeProductGroupingPart(raw: string | null | undefined): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Groups identical products in the client proposal so repeated photos, brand seals,
 * and technical bullet lists are shown only once while each unit's dimensions and
 * room label appear cleanly inside the grouped card.
 */
export function groupProposalItems(
  items: QuoteItem[],
  groupIdentical = true
): ProposalItemGroup[] {
  if (!items || items.length === 0) return [];
  if (!groupIdentical) {
    return items.map((item) => ({
      groupKey: `single:${item.id}`,
      leadItem: item,
      items: [item],
      totalUnits: Math.max(1, item.quantity || 1),
    }));
  }

  const groups: ProposalItemGroup[] = [];
  const map = new Map<string, ProposalItemGroup>();

  for (const item of items) {
    const key =
      !item.isCustom && item.productId
        ? `catalog:${item.productId}`
        : `custom:${normalizeProductGroupingPart(item.productName)}|${normalizeProductGroupingPart(item.brandName)}|${item.category}`;

    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
      existing.totalUnits += Math.max(1, item.quantity || 1);
    } else {
      const nextGroup: ProposalItemGroup = {
        groupKey: key,
        leadItem: item,
        items: [item],
        totalUnits: Math.max(1, item.quantity || 1),
      };
      map.set(key, nextGroup);
      groups.push(nextGroup);
    }
  }

  return groups;
}

export function formatDoorSpecSummary(doorSpec?: DoorSpec | null): string {
  if (!doorSpec) return '';
  const materialLabel =
    doorSpec.material === 'aluminio' ? 'Porta de Alumínio' : 'Porta de Vidro';
  const openingLabel =
    doorSpec.material === 'aluminio'
      ? doorSpec.openingSystem === 'dobradicas'
        ? 'Com Dobradiças'
        : 'Deslizante'
      : doorSpec.openingSystem === 'dobradicas'
      ? 'Em Alumínio (Dobradiças)'
      : 'Deslizante';
  let detailSuffix = '';
  if (doorSpec.material === 'aluminio' && doorSpec.hasGlassDetail) {
    const dw = doorSpec.glassDetailWidthMeters ?? 0;
    const dh = doorSpec.glassDetailHeightMeters ?? 0;
    const ds = Math.max(1, Math.round(doorSpec.glassDetailSheetCount ?? 1));
    if (dw > 0 && dh > 0) {
      const sheetNote = ds > 1 ? ` (${ds} vidros)` : '';
      detailSuffix = ` · Visor ${formatMeters(dw)} × ${formatMeters(dh)}${sheetNote}`;
    } else {
      detailSuffix = ' · c/ Detalhe em Vidro';
    }
  }
  return `${materialLabel} · ${openingLabel}${detailSuffix}`;
}

export function isItemWithoutGlass(
  item: Pick<
    QuoteItem,
    'glassTypeId' | 'glassTypeName' | 'glassPricePerM2' | 'manualGlassCost' | 'doorSpec'
  >
): boolean {
  if (item.doorSpec?.hasGlassDetail) return false;
  if (
    item.manualGlassCost !== null &&
    item.manualGlassCost !== undefined &&
    item.manualGlassCost > 0
  ) {
    return false;
  }
  const normalized = (item.glassTypeName || '').trim().toLowerCase();
  return (
    normalized === 'sem vidro' ||
    (!item.glassTypeId && (item.glassPricePerM2 ?? 0) <= 0)
  );
}

export const STANDARD_ACCESSORY_OPTIONS = [
  'Puxador',
  'Fechadura',
  'Dobradiças',
  'Parafuso / Buchas',
  'Mola / Amortecedor',
  'Roldana / Guia',
  'Bate-fecha / Trinco',
  'Silicone / Vedação',
] as const;

export function calculateAccessoriesTotal(
  accessoryItems?: AccessoryCostItem[] | null,
  legacyExtraMaterialCost = 0
): number {
  if (accessoryItems && accessoryItems.length > 0) {
    const sum = accessoryItems.reduce(
      (acc, entry) => acc + Math.max(0, Number(entry.cost) || 0),
      0
    );
    return roundCurrency(sum);
  }
  return roundCurrency(Math.max(0, Number(legacyExtraMaterialCost) || 0));
}

export function formatAccessoriesSummaryText(
  accessoryItems?: AccessoryCostItem[] | null
): string {
  if (!accessoryItems || accessoryItems.length === 0) return '';
  return accessoryItems
    .filter((entry) => entry.name.trim().length > 0)
    .map(
      (entry) =>
        `${entry.name.trim()} (${formatCurrencyBRL(
          roundCurrency(Math.max(0, Number(entry.cost) || 0))
        )})`
    )
    .join(' · ');
}

export function calculateQuoteAccessoriesTotal(
  items: Pick<QuoteItem, 'accessoryItems' | 'extraMaterialCost' | 'quantity'>[]
): number {
  return roundCurrency(
    items.reduce((sum, item) => {
      const qty = Math.max(1, item.quantity || 1);
      const unitAcc = calculateAccessoriesTotal(
        item.accessoryItems,
        item.extraMaterialCost ?? 0
      );
      return sum + unitAcc * qty;
    }, 0)
  );
}

export type FollowUpUrgency = 'overdue' | 'today' | 'upcoming' | 'none';

export interface QuoteNextActionSummary {
  label: string;
  urgency: FollowUpUrgency;
  isOverdue: boolean;
  nextContactAt: string;
  assignedTo: string;
}

export function getLocalDateKey(dateInput?: Date | string | null): string {
  if (!dateInput) {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
  }
  if (Number.isNaN(dateInput.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dateInput.getFullYear()}-${pad(dateInput.getMonth() + 1)}-${pad(dateInput.getDate())}`;
}

export function parseLocalDateTimeMs(raw?: string | null): number | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  // Support YYYY-MM-DDTHH:mm or YYYY-MM-DD HH:mm reliably in local time
  const localMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (localMatch) {
    const year = Number(localMatch[1]);
    const month = Number(localMatch[2]) - 1;
    const day = Number(localMatch[3]);
    const hour = localMatch[4] ? Number(localMatch[4]) : 9;
    const minute = localMatch[5] ? Number(localMatch[5]) : 0;
    const second = localMatch[6] ? Number(localMatch[6]) : 0;
    const d = new Date(year, month, day, hour, minute, second, 0);
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

export function resolveQuoteNextAction(
  quote: Pick<
    Quote,
    | 'status'
    | 'executionStage'
    | 'visitDatetime'
    | 'assignedTo'
    | 'nextContactAt'
    | 'nextActionLabel'
    | 'needsTechnicalVisit'
  >,
  now: Date = new Date()
): QuoteNextActionSummary {
  const assignedTo = (quote.assignedTo || '').trim();
  const nextContactAt = (quote.nextContactAt || '').trim();
  const isClosedFinished =
    quote.status === 'Perdido' ||
    (quote.status === 'Obra Fechada' && quote.executionStage === 'concluido');

  let urgency: FollowUpUrgency = 'none';
  let isOverdue = false;

  if (nextContactAt && !isClosedFinished) {
    const contactMs = parseLocalDateTimeMs(nextContactAt);
    if (contactMs !== null) {
      if (contactMs < now.getTime()) {
        urgency = 'overdue';
        isOverdue = true;
      } else if (getLocalDateKey(nextContactAt) === getLocalDateKey(now)) {
        urgency = 'today';
      } else {
        urgency = 'upcoming';
      }
    }
  }

  const manualLabel = (quote.nextActionLabel || '').trim();
  if (manualLabel) {
    return {
      label: manualLabel,
      urgency,
      isOverdue,
      nextContactAt,
      assignedTo,
    };
  }

  let label = 'Acompanhar atendimento';
  if (quote.status === 'Obra Fechada') {
    if (quote.executionStage === 'concluido') {
      label = 'Obra concluída';
    } else if (quote.executionStage === 'vistoria_cliente') {
      label = 'Realizar vistoria final';
    } else if (quote.executionStage === 'instalacao') {
      label = 'Concluir instalação';
    } else {
      label = 'Iniciar execução';
    }
  } else if (quote.status === 'Aguardando Confirmação') {
    label = 'Iniciar execução';
  } else if (quote.status === 'Perdido') {
    label = 'Encerrado';
  } else if (quote.status === 'Visita Agendada') {
    if (!(quote.visitDatetime || '').trim()) {
      label =
        quote.needsTechnicalVisit === false
          ? 'Preparar e enviar orçamento'
          : 'Agendar visita';
    } else {
      label = 'Realizar visita técnica';
    }
  } else if (
    quote.status === 'Orçamento Enviado' ||
    quote.status === 'Em Negociação'
  ) {
    if (isOverdue) {
      label = 'Retornar contato (atrasado)';
    } else if (urgency === 'today') {
      label = 'Retornar hoje';
    } else if (nextContactAt) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      if (getLocalDateKey(nextContactAt) === getLocalDateKey(tomorrow)) {
        label = 'Retornar amanhã';
      } else {
        const key = getLocalDateKey(nextContactAt);
        const parts = key.split('-');
        label = parts.length === 3 ? `Retornar em ${parts[2]}/${parts[1]}` : 'Retornar contato';
      }
    } else {
      label = 'Retornar amanhã';
    }
  }

  return {
    label,
    urgency,
    isOverdue,
    nextContactAt,
    assignedTo,
  };
}

export interface ScheduleConflict {
  kind: 'visit' | 'followup';
  quoteIdA: string;
  quoteIdB: string;
  quoteNumberA: string;
  quoteNumberB: string;
  clientNameA: string;
  clientNameB: string;
  datetimeA: string;
  datetimeB: string;
  diffMinutes: number;
}

export function detectScheduleConflicts(
  quotes: Pick<
    Quote,
    'id' | 'quoteNumber' | 'clientName' | 'status' | 'visitDatetime' | 'nextContactAt'
  >[],
  options: { visitWindowMinutes?: number; followUpWindowMinutes?: number } = {}
): ScheduleConflict[] {
  const visitWindow = options.visitWindowMinutes ?? 60;
  const followUpWindow = options.followUpWindowMinutes ?? 30;
  const active = quotes.filter((q) => q.status !== 'Perdido');
  const conflicts: ScheduleConflict[] = [];

  const checkField = (
    kind: 'visit' | 'followup',
    windowMinutes: number,
    getter: (q: (typeof active)[number]) => string
  ) => {
    if (windowMinutes <= 0) return;
    const entries = active
      .map((q) => {
        const dt = (getter(q) || '').trim();
        const ms = parseLocalDateTimeMs(dt);
        return ms !== null ? { quote: q, dt, ms } : null;
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .sort((a, b) => a.ms - b.ms);

    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const diffMs = Math.abs(entries[j].ms - entries[i].ms);
        const diffMinutes = Math.round(diffMs / 60000);
        if (diffMinutes < windowMinutes) {
          conflicts.push({
            kind,
            quoteIdA: entries[i].quote.id,
            quoteIdB: entries[j].quote.id,
            quoteNumberA: entries[i].quote.quoteNumber,
            quoteNumberB: entries[j].quote.quoteNumber,
            clientNameA: entries[i].quote.clientName,
            clientNameB: entries[j].quote.clientName,
            datetimeA: entries[i].dt,
            datetimeB: entries[j].dt,
            diffMinutes,
          });
        } else {
          break;
        }
      }
    }
  };

  checkField('visit', visitWindow, (q) => q.visitDatetime);
  checkField('followup', followUpWindow, (q) => q.nextContactAt ?? '');

  return conflicts;
}

export function getDailyVisits<
  T extends Pick<Quote, 'id' | 'status' | 'visitDatetime'>
>(quotes: T[], referenceDate: Date = new Date()): T[] {
  const todayKey = getLocalDateKey(referenceDate);
  if (!todayKey) return [];
  return quotes
    .filter(
      (q) =>
        q.status !== 'Perdido' &&
        Boolean((q.visitDatetime || '').trim()) &&
        getLocalDateKey(q.visitDatetime) === todayKey
    )
    .sort((a, b) => a.visitDatetime.localeCompare(b.visitDatetime));
}

export function resolveQuoteReceivedAmount(
  quote: Pick<Quote, 'amountReceived' | 'pricing'>
): number {
  const totalValue = Math.max(0, Number(quote.pricing?.cashPricePix ?? 0) || 0);
  if (
    quote.amountReceived !== undefined &&
    quote.amountReceived !== null &&
    Number.isFinite(quote.amountReceived)
  ) {
    const clean = Math.max(0, quote.amountReceived);
    return roundCurrency(totalValue > 0 ? Math.min(totalValue, clean) : clean);
  }
  const ps = quote.pricing?.paymentSummary;
  if (ps?.depositEnabled && ps.depositStatus === 'pago') {
    return roundCurrency(Math.min(totalValue, Math.max(0, ps.depositAmount)));
  }
  return 0;
}

export interface DashboardFinancialMetrics {
  negotiatingValue: number;
  negotiatingProfit: number;
  negotiatingCount: number;
  awaitingConfirmationCount: number;
  contractedValue: number;
  contractedProfit: number;
  contractedCount: number;
  receivedValue: number;
  pendingValue: number;
  pendingCount: number;
}

export function calculateDashboardFinancialMetrics(
  quotes: Pick<Quote, 'status' | 'amountReceived' | 'pricing'>[]
): DashboardFinancialMetrics {
  const negotiating = quotes.filter(
    (q) =>
      q.status !== 'Obra Fechada' &&
      q.status !== 'Perdido'
  );
  const awaitingConfirmationCount = quotes.filter(
    (q) => q.status === 'Aguardando Confirmação'
  ).length;
  const contracted = quotes.filter((q) => q.status === 'Obra Fechada');

  const negotiatingValue = roundCurrency(
    negotiating.reduce((sum, q) => sum + Math.max(0, q.pricing?.cashPricePix ?? 0), 0)
  );
  const negotiatingProfit = roundCurrency(
    negotiating.reduce(
      (sum, q) => sum + (q.pricing?.netProfitAtCashPrice ?? 0),
      0
    )
  );

  const contractedValue = roundCurrency(
    contracted.reduce((sum, q) => sum + Math.max(0, q.pricing?.cashPricePix ?? 0), 0)
  );
  const contractedProfit = roundCurrency(
    contracted.reduce(
      (sum, q) => sum + (q.pricing?.netProfitAtCashPrice ?? 0),
      0
    )
  );

  const receivedValue = roundCurrency(
    contracted.reduce((sum, q) => sum + resolveQuoteReceivedAmount(q), 0)
  );
  const pendingValue = roundCurrency(Math.max(0, contractedValue - receivedValue));
  const pendingCount = contracted.filter(
    (q) => Math.max(0, q.pricing?.cashPricePix ?? 0) - resolveQuoteReceivedAmount(q) > 0.01
  ).length;

  return {
    negotiatingValue,
    negotiatingProfit,
    negotiatingCount: negotiating.length,
    awaitingConfirmationCount,
    contractedValue,
    contractedProfit,
    contractedCount: contracted.length,
    receivedValue,
    pendingValue,
    pendingCount,
  };
}





