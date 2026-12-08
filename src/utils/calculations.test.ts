import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STANDARD_ACCESSORY_OPTIONS,
  buildCurtainSegmentsFromConfig,
  buildGlassCurtainConfigFromItem,
  buildGlassCurtainConfigFromShapeSegments,
  calculateAccessoriesTotal,
  calculateBarCutPlan,
  calculateDashboardFinancialMetrics,
  calculateItemFinancials,
  calculatePaymentTermsSummary,
  calculateQuoteAccessoriesTotal,
  calculateQuoteFinancials,
  calculateReverseDiscount,
  calculateTemperedGlassMetrics,
  computeCommercialItemPrices,
  computeGlassCurtainOpenCounts,
  detectScheduleConflicts,
  evaluateCurtainGlassRecommendation,
  findCompatibleLeftovers,
  formatAccessoriesSummaryText,
  formatCep,
  formatDoorSpecSummary,
  formatEstimatedSheetDimensions,
  formatFloorLevelLabel,
  formatKitVarasLabel,
  formatWarrantyDuration,
  generateApprovalProtocolCode,
  getDailyVisits,
  getNextExecutionStage,
  groupProposalItems,
  isItemWithoutGlass,
  isPremiumPartnerBrand,
  isValidCep,
  mergeEssentialFinishColors,
  normalizeQuoteItemPhotos,
  normalizeVideoUrl,
  parseDecimalInput,
  parseTechnicalBullets,
  parseVideoSource,
  resolveApprovalTimelineSteps,
  resolveEffectiveExecutionStage,
  resolveGlassCurtainSummary,
  resolveItemGalleryPhotos,
  resolveItemGlassBrand,
  resolveItemVideoUrl,
  resolveQuoteNextAction,
  resolveQuoteReceivedAmount,
  roundCurrency,
  roundUpTo5Cm,
  upsertClientRecordFromQuote,
  validateCpfOrCnpj,
} from './calculations';
import {
  FIXED_SUPABASE_ANON_KEY,
  FIXED_SUPABASE_PROJECT_URL,
  extractProjectUrlFromSupabaseJwt,
} from '../services/supabaseClient';
import { filterCatalogProducts, filterGlassTypes } from './search';
import {
  buildApprovalConfirmationMessage,
  buildClientProposalMessage,
  buildClientRegistrationInviteMessage,
  buildClientRegistrationNotifyMessage,
  buildClientRegistrationTeamNotifyUrl,
  buildClientRegistrationUrl,
  buildClientWhatsAppBusinessUrl,
  formatWhatsAppDisplayBR,
} from './whatsapp';
import type {
  CatalogProduct,
  FinishColor,
  ForzaSettings,
  GlassType,
  InfinitePayRates,
  LeftoverStockItem,
  PartnerBrand,
  Quote,
  QuoteItem,
} from '../types/forza';

const defaultRates: InfinitePayRates = {
  debit: 1.37,
  credit1x: 3.15,
  installments: {
    2: 4.5,
    3: 5.35,
    4: 6.2,
    5: 7.05,
    6: 7.9,
    7: 8.75,
    8: 9.6,
    9: 10.45,
    10: 11.3,
    11: 12.15,
    12: 13.0,
  },
};

test('6.50m span uses 1x 6m + 1x 3m (9m total) and records 2.50m leftover', () => {
  const plan = calculateBarCutPlan({
    widthMeters: 6.5,
    allow3m: true,
    cost3m: 230,
    allow6m: true,
    cost6m: 420,
  });
  assert.equal(plan.bars6mCount, 1);
  assert.equal(plan.bars3mCount, 1);
  assert.equal(plan.totalNewBarsMeters, 9);
  assert.equal(plan.newBarsCost, 650);
  assert.equal(plan.newLeftoverMeters, 2.5);
});

test('5.40m span picks 1x 6m when cheaper than 2x 3m', () => {
  const plan = calculateBarCutPlan({
    widthMeters: 5.4,
    allow3m: true,
    cost3m: 230,
    allow6m: true,
    cost6m: 420,
  });
  assert.equal(plan.bars6mCount, 1);
  assert.equal(plan.bars3mCount, 0);
  assert.equal(plan.newBarsCost, 420);
  assert.equal(plan.newLeftoverMeters, 0.6);
});

test('reusing a 3.20m leftover on a 3.00m span saves 100% of new bar cost', () => {
  const plan = calculateBarCutPlan({
    widthMeters: 3.0,
    allow3m: true,
    cost3m: 230,
    allow6m: true,
    cost6m: 420,
    reusedLeftover: { id: 'l1', lengthMeters: 3.2 },
  });
  assert.equal(plan.bars6mCount, 0);
  assert.equal(plan.bars3mCount, 0);
  assert.equal(plan.newBarsCost, 0);
  assert.equal(plan.reusedLeftoverSavings, 230);
  assert.equal(plan.newLeftoverMeters, 0.2);
});

test('InfinitePay installment gross-up preserves exact net cash price after fees', () => {
  const dummyItem: QuoteItem = {
    id: 'i1',
    isCustom: false,
    productId: 'p1',
    productName: 'Cortina de Vidro',
    category: 'Cortina de Vidro',
    brandId: 'b1',
    brandName: 'Olgacolor',
    brandLogoUrl: '',
    brandCertificationSeal: '',
    photoUrl: '',
    technicalDifferentials: '',
    colorName: 'Preto Fosco',
    glassTypeId: 'g1',
    glassTypeName: 'Temperado 8mm',
    glassPricePerM2: 200,
    widthMeters: 4,
    heightMeters: 2,
    quantity: 1,
    allow3m: true,
    cost3m: 200,
    allow6m: true,
    cost6m: 380,
    extraMaterialCost: 0,
    reusedLeftoverId: null,
    cutPlan: calculateBarCutPlan({
      widthMeters: 4,
      allow3m: true,
      cost3m: 200,
      allow6m: true,
      cost6m: 380,
    }),
    glassCost: 1600,
    totalItemCost: 1980,
  };

  const { internalCosts, pricing } = calculateQuoteFinancials({
    items: [dummyItem],
    insumosPercent: 5,
    fuelCost: 80,
    helperDailyCount: 1,
    helperDailyRate: 180,
    includeArt: true,
    artCost: 103,
    profitMarginPercent: 30,
    infinitePayRates: defaultRates,
  });

  // Materials 1980 + insumos 99 + fuel 80 + helper 180 + ART 103 = 2442
  assert.equal(internalCosts.totalInternalCost, 2442);
  const opt12 = pricing.installments.find((o) => o.installments === 12)!;
  const netAfterFee = Math.round(opt12.totalPrice * (1 - opt12.feePercent / 100) * 100) / 100;
  assert.ok(Math.abs(netAfterFee - pricing.cashPricePix) <= 0.02);
});

test('outsourcedPaintingCost is added to totalInternalCost and deducted from reverse discount profit', () => {
  const dummyItem: QuoteItem = {
    id: 'i2',
    isCustom: false,
    productId: 'p-raw',
    productName: 'Kit Sem Rolamento Cru',
    category: 'Cortina de Vidro',
    brandId: 'b-al',
    brandName: 'AL Indústria',
    brandLogoUrl: '',
    brandCertificationSeal: '',
    photoUrl: '',
    technicalDifferentials: '',
    colorName: 'Preto Fosco',
    glassTypeId: 'g1',
    glassTypeName: 'Temperado 8mm',
    glassPricePerM2: 200,
    widthMeters: 3,
    heightMeters: 2,
    quantity: 1,
    allow3m: true,
    cost3m: 200,
    allow6m: false,
    cost6m: 0,
    extraMaterialCost: 0,
    isRawUnpainted: true,
    reusedLeftoverId: null,
    cutPlan: calculateBarCutPlan({
      widthMeters: 3,
      allow3m: true,
      cost3m: 200,
      allow6m: false,
      cost6m: 0,
    }),
    glassCost: 1200,
    totalItemCost: 1400,
  };

  const { internalCosts } = calculateQuoteFinancials({
    items: [dummyItem],
    insumosPercent: 5,
    fuelCost: 80,
    helperDailyCount: 1,
    helperDailyRate: 180,
    includeArt: false,
    artCost: 103,
    outsourcedPaintingCost: 350,
    profitMarginPercent: 30,
    infinitePayRates: defaultRates,
  });

  // Materials 1400 + insumos 70 + fuel 80 + helper 180 + painting 350 = 2080
  assert.equal(internalCosts.outsourcedPaintingCost, 350);
  assert.equal(internalCosts.totalInternalCost, 2080);

  const reverse = calculateReverseDiscount({
    targetClosingPrice: 3000,
    feePercent: 0,
    totalInternalCost: internalCosts.totalInternalCost,
  });
  assert.equal(reverse.realNetProfit, 920);
});

test('Reverse discount calculator computes exact real net profit after fee', () => {
  const res = calculateReverseDiscount({
    targetClosingPrice: 5000,
    feePercent: 10,
    totalInternalCost: 3000,
  });
  assert.equal(res.feeAmount, 500);
  assert.equal(res.netReceived, 4500);
  assert.equal(res.realNetProfit, 1500);
  assert.equal(res.markupPercent, 50);
});

test('findCompatibleLeftovers matches product and color', () => {
  const stock: LeftoverStockItem[] = [
    {
      id: 's1',
      productId: 'p1',
      productName: 'Cortina de Vidro',
      brandName: 'Olgacolor',
      colorName: 'Preto Fosco',
      lengthMeters: 2.5,
      createdAt: '2026-01-01',
    },
    {
      id: 's2',
      productId: 'p1',
      productName: 'Cortina de Vidro',
      brandName: 'Olgacolor',
      colorName: 'Branco',
      lengthMeters: 3.0,
      createdAt: '2026-01-01',
    },
  ];
  const matches = findCompatibleLeftovers(stock, {
    productId: 'p1',
    productName: 'Cortina de Vidro',
    brandName: 'Olgacolor',
    colorName: 'Preto Fosco',
  });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, 's1');
});

test('filterCatalogProducts and filterGlassTypes support instant accent-insensitive token search', () => {
  const brands: PartnerBrand[] = [
    { id: 'b-al', name: 'AL Indústria', logoUrl: '', certificationSeal: '' },
    { id: 'b-olga', name: 'Olgacolor', logoUrl: '', certificationSeal: '' },
  ];
  const products: CatalogProduct[] = [
    {
      id: 'p1',
      name: 'Cortina de Vidro Sistema Europeu',
      category: 'Cortina de Vidro',
      brandId: 'b-olga',
      photoUrl: '',
      technicalDifferentials: 'Com rolamentos blindados',
      allow3m: true,
      cost3m: 265,
      allow6m: true,
      cost6m: 490,
      isRawUnpainted: false,
    },
    {
      id: 'p2',
      name: 'Kit Cortina Sem Rolamento',
      category: 'Cortina de Vidro',
      brandId: 'b-al',
      photoUrl: '',
      technicalDifferentials: 'Alumínio natural',
      allow3m: true,
      cost3m: 185,
      allow6m: true,
      cost6m: 340,
      isRawUnpainted: true,
    },
    {
      id: 'p3',
      name: 'Box Frontal Linha F1',
      category: 'Box',
      brandId: 'b-al',
      photoUrl: '',
      technicalDifferentials: 'Alumínio estrutural',
      allow3m: true,
      cost3m: 210,
      allow6m: false,
      cost6m: 0,
      isRawUnpainted: false,
    },
  ];
  const glasses: GlassType[] = [
    { id: 'g1', name: 'Vidro Temperado Guardian Incolor 8mm', thicknessMm: 8, pricePerM2: 268 },
    { id: 'g2', name: 'Vidro Temperado Fumê 8mm', thicknessMm: 8, pricePerM2: 285 },
    { id: 'g3', name: 'Vidro Temperado Incolor 10mm', thicknessMm: 10, pricePerM2: 295 },
  ];

  assert.equal(filterCatalogProducts(products, brands, 'Sem Rolamento').length, 1);
  assert.equal(filterCatalogProducts(products, brands, 'F1').length, 1);
  assert.equal(filterCatalogProducts(products, brands, 'AL').length, 2);
  assert.equal(filterCatalogProducts(products, brands, 'cru').length, 1);
  assert.equal(filterGlassTypes(glasses, '8mm').length, 2);
  assert.equal(filterGlassTypes(glasses, 'Guardian').length, 1);
  assert.equal(filterGlassTypes(glasses, 'fume').length, 1);
});

test('isPremiumPartnerBrand auto-detects Olgacolor and Ideia Glass', () => {
  assert.equal(isPremiumPartnerBrand('Olgacolor'), true);
  assert.equal(isPremiumPartnerBrand('Ideia Glass'), true);
  assert.equal(isPremiumPartnerBrand('AL Indústria'), false);
  assert.equal(isPremiumPartnerBrand(''), false);
});

test('parseTechnicalBullets splits comma and newline differentials into capitalized items', () => {
  const bullets = parseTechnicalBullets(
    'Abertura total com giro de 90°, rolamentos blindados em inox, vedação acústica.'
  );
  assert.deepEqual(bullets, [
    'Abertura total com giro de 90°',
    'Rolamentos blindados em inox',
    'Vedação acústica',
  ]);

  const multiLine = parseTechnicalBullets('• Perfil reforçado\n• Vidro 10mm; Fechadura inox');
  assert.deepEqual(multiLine, [
    'Perfil reforçado',
    'Vidro 10mm',
    'Fechadura inox',
  ]);
});

test('validateCpfOrCnpj validates valid and invalid documents', () => {
  assert.equal(validateCpfOrCnpj('52998224725'), true);
  assert.equal(validateCpfOrCnpj('11111111111'), false);
  assert.equal(validateCpfOrCnpj('11.222.333/0001-81'), true);
  assert.equal(validateCpfOrCnpj('11.222.333/0001-00'), false);
});

test('filterGlassTypes searches linked partner brand name and resolveItemGlassBrand resolves logo and seal', () => {
  const brands: PartnerBrand[] = [
    {
      id: 'brand-agc',
      name: 'AGC Vidros',
      logoUrl: 'https://example.com/agc-logo.png',
      certificationSeal: 'Certificação internacional AGC sem cobre',
    },
    {
      id: 'brand-guardian',
      name: 'Guardian Glass',
      logoUrl: 'https://example.com/guardian-logo.png',
      certificationSeal: 'ABNT NBR 14698 / Guardian Industries',
    },
  ];
  const glasses: GlassType[] = [
    {
      id: 'g-espelho',
      name: 'Espelho Prata Cristal 4mm',
      thicknessMm: 4,
      pricePerM2: 310,
      brandId: 'brand-agc',
    },
    {
      id: 'g-comum',
      name: 'Vidro Comum 8mm',
      thicknessMm: 8,
      pricePerM2: 220,
      brandId: null,
    },
  ];

  // Even though 'AGC' is not in 'Espelho Prata Cristal 4mm', filtering by 'AGC' matches via brandId
  assert.equal(filterGlassTypes(glasses, 'AGC', brands).length, 1);
  assert.equal(filterGlassTypes(glasses, 'AGC', brands)[0].id, 'g-espelho');

  // Resolves live brand logo and technical seal via glassTypes -> partner_brands
  const resolved = resolveItemGlassBrand({ glassTypeId: 'g-espelho' }, brands, glasses);
  assert.deepEqual(resolved, {
    brandId: 'brand-agc',
    name: 'AGC Vidros',
    logoUrl: 'https://example.com/agc-logo.png',
    certificationSeal: 'Certificação internacional AGC sem cobre',
  });

  // Returns null when glass has no brand_id and no snapshot
  assert.equal(resolveItemGlassBrand({ glassTypeId: 'g-comum' }, brands, glasses), null);
});

test('resolveItemGalleryPhotos returns main photo + up to 2 technical detail photos with catalog fallback', () => {
  const catalogProducts: CatalogProduct[] = [
    {
      id: 'prod-olga',
      name: 'Cortina Olgacolor',
      category: 'Cortina de Vidro',
      brandId: 'b1',
      photoUrl: 'https://example.com/main.jpg',
      detailPhotos: [
        'https://example.com/detail1.jpg',
        'https://example.com/detail2.jpg',
        'https://example.com/detail3-ignored.jpg',
      ],
      technicalDifferentials: '',
      allow3m: true,
      cost3m: 265,
      allow6m: true,
      cost6m: 490,
    },
  ];

  const fromCatalog = resolveItemGalleryPhotos(
    { productId: 'prod-olga', photoUrl: '', detailPhotos: undefined },
    catalogProducts
  );
  assert.deepEqual(fromCatalog, [
    { url: 'https://example.com/main.jpg', label: 'Foto Principal', isDetail: false },
    { url: 'https://example.com/detail1.jpg', label: 'Detalhe Técnico 1', isDetail: true },
    { url: 'https://example.com/detail2.jpg', label: 'Detalhe Técnico 2', isDetail: true },
  ]);

  // Deduplicates main photo if repeated in details and caps at 3 total
  const deduped = resolveItemGalleryPhotos(
    {
      productId: null,
      photoUrl: 'https://example.com/main.jpg',
      detailPhotos: [
        'https://example.com/main.jpg',
        'https://example.com/detail1.jpg',
        'https://example.com/detail1.jpg',
        'https://example.com/detail2.jpg',
      ],
    },
    []
  );
  assert.equal(deduped.length, 3);
  assert.equal(deduped[1].url, 'https://example.com/detail1.jpg');
  assert.equal(deduped[2].url, 'https://example.com/detail2.jpg');
});

test('extractProjectUrlFromSupabaseJwt resolves exact project API endpoint from hardcoded JWT key', () => {
  const derivedUrl = extractProjectUrlFromSupabaseJwt(FIXED_SUPABASE_ANON_KEY);
  assert.equal(derivedUrl, FIXED_SUPABASE_PROJECT_URL);
  assert.equal(derivedUrl, 'https://bmqoofsigfzgbuiljjnl.supabase.co');
  assert.equal(extractProjectUrlFromSupabaseJwt('not-a-jwt'), null);
});

test('roundUpTo5Cm applies standard 5cm tempered glass rounding up without floating-point drift', () => {
  assert.equal(roundUpTo5Cm(0), 0);
  assert.equal(roundUpTo5Cm(0.15), 0.15);
  assert.equal(roundUpTo5Cm(0.64), 0.65);
  assert.equal(roundUpTo5Cm(2.2), 2.2);
  assert.equal(roundUpTo5Cm(2.21), 2.25);
});

test('calculateTemperedGlassMetrics computes individual sheet rounding, total billed m² and exact glass cost', () => {
  // 3.20m / 5 sheets = 0.64m -> rounds up to 0.65m; height 2.20m -> 2.20m
  // 0.65 * 2.20 = 1.43 m² per sheet * 5 sheets = 7.15 m² * R$ 245,00 = R$ 1.751,75
  const metrics = calculateTemperedGlassMetrics({
    widthMeters: 3.2,
    heightMeters: 2.2,
    sheetCount: 5,
    quantity: 1,
    glassPricePerM2: 245,
  });

  assert.equal(metrics.rawSheetWidthMeters, 0.64);
  assert.equal(metrics.billedSheetWidthMeters, 0.65);
  assert.equal(metrics.billedSheetHeightMeters, 2.2);
  assert.equal(metrics.singleSheetAreaM2, 1.43);
  assert.equal(metrics.totalBilledAreaM2, 7.15);
  assert.equal(metrics.glassCost, 1751.75);
});

test('calculateQuoteFinancials sums Glass + Kit + Labor and calculates Final Price = Total Cost + Profit in % and fixed R$ modes', () => {
  const item: QuoteItem = {
    id: 'i-temper',
    isCustom: false,
    productId: 'p1',
    productName: 'Cortina de Vidro',
    category: 'Cortina de Vidro',
    brandId: 'b1',
    brandName: 'Olgacolor',
    brandLogoUrl: '',
    brandCertificationSeal: '',
    photoUrl: '',
    technicalDifferentials: '',
    colorName: 'Preto Fosco',
    glassTypeId: 'g1',
    glassTypeName: 'Temperado 8mm',
    glassPricePerM2: 245,
    widthMeters: 3.2,
    heightMeters: 2.2,
    sheetCount: 5,
    billedSheetWidthMeters: 0.65,
    billedSheetHeightMeters: 2.2,
    billedAreaM2: 7.15,
    quantity: 1,
    allow3m: true,
    cost3m: 265,
    allow6m: true,
    cost6m: 490,
    extraMaterialCost: 0,
    reusedLeftoverId: null,
    cutPlan: calculateBarCutPlan({
      widthMeters: 3.2,
      allow3m: true,
      cost3m: 265,
      allow6m: true,
      cost6m: 490,
    }),
    glassCost: 1751.75,
    kitCost: 490,
    totalItemCost: 2241.75,
  };

  // Percent mode: 1751.75 + 490 + 500 = 2741.75 total cost; 25% profit -> 685.44; final = 3427.19
  const percentRes = calculateQuoteFinancials({
    items: [item],
    laborInstallationCost: 500,
    profitMode: 'percent',
    profitMarginPercent: 25,
    infinitePayRates: defaultRates,
  });

  assert.equal(percentRes.internalCosts.glassTotalCost, 1751.75);
  assert.equal(percentRes.internalCosts.kitTotalCost, 490);
  assert.equal(percentRes.internalCosts.laborInstallationCost, 500);
  assert.equal(percentRes.internalCosts.totalBilledAreaM2, 7.15);
  assert.equal(percentRes.internalCosts.totalInternalCost, 2741.75);
  assert.equal(percentRes.pricing.netProfitAtCashPrice, 685.44);
  assert.equal(percentRes.pricing.cashPricePix, 3427.19);

  // Fixed R$ mode: fixed profit = 1000 -> final = 3741.75; equivalent % = 36.47%
  const fixedRes = calculateQuoteFinancials({
    items: [item],
    laborInstallationCost: 500,
    profitMode: 'fixed',
    profitMarginPercent: 25,
    profitFixedValue: 1000,
    infinitePayRates: defaultRates,
  });

  assert.equal(fixedRes.pricing.netProfitAtCashPrice, 1000);
  assert.equal(fixedRes.pricing.cashPricePix, 3741.75);
  assert.equal(fixedRes.internalCosts.profitMarginPercent, 36.47);
});

test('formatWarrantyDuration formats singular and plural Meses and Anos correctly', () => {
  assert.equal(formatWarrantyDuration(12, 'Anos'), '12 Anos');
  assert.equal(formatWarrantyDuration(1, 'Anos'), '1 Ano');
  assert.equal(formatWarrantyDuration(1, 'Meses'), '1 Mês');
  assert.equal(formatWarrantyDuration(6, 'Meses'), '6 Meses');
});

test('resolveGlassCurtainSummary handles Reta, Em L, and Em U with per-side 5cm rounding and linear bar sum', () => {
  // Em L (Lateral Esquerda: 1.40m / 2 = 0.70m -> 0.70m; Frontal: 3.80m / 6 = 0.6333 -> 0.65m; height 2.20m)
  const lConfig = {
    layout: 'l_shape' as const,
    lateralSide: 'left' as const,
    stackingPoint: 'left' as const,
    frontWidthMeters: 3.8,
    frontSheetCount: 6,
    leftWidthMeters: 1.4,
    leftSheetCount: 2,
    rightWidthMeters: 1.4,
    rightSheetCount: 2,
    heightMeters: 2.2,
  };
  const lSummary = resolveGlassCurtainSummary(lConfig);
  assert.equal(lSummary.totalLinearWidthMeters, 5.2);
  assert.equal(lSummary.totalSheetCount, 8);
  assert.equal(lSummary.sides.length, 2);
  // Left: 0.70 * 2.20 = 1.54 * 2 = 3.08; Front: 0.65 * 2.20 = 1.43 * 6 = 8.58 -> 11.66 m2
  assert.equal(lSummary.sides[0].billedAreaM2, 3.08);
  assert.equal(lSummary.sides[1].billedAreaM2, 8.58);
  assert.equal(lSummary.totalSingleUnitAreaM2, 11.66);

  // Em U: Left 1.40m (2 fls) + Front 3.80m (6 fls) + Right 1.40m (2 fls) = 6.60m linear, 10 sheets
  const uConfig = {
    ...lConfig,
    layout: 'u_shape' as const,
    stackingPoint: 'both' as const,
  };
  const uSummary = resolveGlassCurtainSummary(uConfig);
  assert.equal(uSummary.totalLinearWidthMeters, 6.6);
  assert.equal(uSummary.totalSheetCount, 10);
  assert.equal(uSummary.sides.length, 3);
  assert.equal(uSummary.totalSingleUnitAreaM2, 14.74);

  const uBars = calculateBarCutPlan({
    widthMeters: uSummary.totalLinearWidthMeters,
    allow3m: true,
    cost3m: 265,
    allow6m: true,
    cost6m: 490,
  });
  assert.equal(uBars.bars6mCount, 1);
  assert.equal(uBars.bars3mCount, 1);
  assert.equal(uBars.newBarsCost, 755);

  const uFinancials = calculateItemFinancials({
    widthMeters: uSummary.totalLinearWidthMeters,
    heightMeters: 2.2,
    sheetCount: uSummary.totalSheetCount,
    quantity: 1,
    glassPricePerM2: 200,
    extraMaterialCost: 0,
    cutPlan: uBars,
    glassCurtainConfig: uConfig,
  });
  assert.equal(uFinancials.glassMetrics.totalBilledAreaM2, 14.74);
  assert.equal(uFinancials.glassCost, 2948);
  assert.equal(uFinancials.kitCost, 755);
  assert.equal(uFinancials.totalItemCost, 3703);

  // Reta: only front side counts even if left/right state holds old values
  const straightSummary = resolveGlassCurtainSummary({
    ...lConfig,
    layout: 'straight',
  });
  assert.equal(straightSummary.totalLinearWidthMeters, 3.8);
  assert.equal(straightSummary.totalSheetCount, 6);
  assert.equal(straightSummary.sides.length, 1);
  assert.equal(straightSummary.totalSingleUnitAreaM2, 8.58);
});

test('computeGlassCurtainOpenCounts positions 2-3 open 90-degree sheets at left, right, or both ends', () => {
  const base = {
    layout: 'u_shape' as const,
    lateralSide: 'left' as const,
    stackingPoint: 'both' as const,
    frontWidthMeters: 3.8,
    frontSheetCount: 6,
    leftWidthMeters: 1.4,
    leftSheetCount: 2,
    rightWidthMeters: 2.4,
    rightSheetCount: 5,
    heightMeters: 2.2,
  };

  assert.deepEqual(computeGlassCurtainOpenCounts(base, false), {
    leftSideOpen: 0,
    frontLeftOpen: 0,
    frontRightOpen: 0,
    rightSideOpen: 0,
  });

  assert.deepEqual(computeGlassCurtainOpenCounts(base, true), {
    leftSideOpen: 2,
    frontLeftOpen: 0,
    frontRightOpen: 0,
    rightSideOpen: 3,
  });

  assert.deepEqual(
    computeGlassCurtainOpenCounts(
      { ...base, layout: 'straight', stackingPoint: 'left' },
      true
    ),
    {
      leftSideOpen: 0,
      frontLeftOpen: 3,
      frontRightOpen: 0,
      rightSideOpen: 0,
    }
  );

  assert.deepEqual(
    computeGlassCurtainOpenCounts(
      { ...base, layout: 'l_shape', lateralSide: 'right', stackingPoint: 'both' },
      true
    ),
    {
      leftSideOpen: 0,
      frontLeftOpen: 3,
      frontRightOpen: 0,
      rightSideOpen: 3,
    }
  );
});

test('parseDecimalInput parses both comma and dot decimal inputs cleanly', () => {
  assert.equal(parseDecimalInput('3,00'), 3);
  assert.equal(parseDecimalInput('3.00'), 3);
  assert.equal(parseDecimalInput('2,25'), 2.25);
  assert.equal(parseDecimalInput('1.250,50'), 1250.5);
  assert.equal(parseDecimalInput(''), 0);
  assert.equal(parseDecimalInput('abc'), 0);
});

test('formatKitVarasLabel and calculateBarCutPlan use vara terminology instead of barra', () => {
  const plan3m = calculateBarCutPlan({
    widthMeters: 3.0,
    allow3m: true,
    cost3m: 230,
    allow6m: true,
    cost6m: 420,
  });
  assert.equal(formatKitVarasLabel(plan3m, 1), '1x vara 3m');
  assert.equal(plan3m.summaryText, '1x vara 3m');
  assert.equal(plan3m.summaryText.includes('barra'), false);

  const plan650 = calculateBarCutPlan({
    widthMeters: 6.5,
    allow3m: true,
    cost3m: 230,
    allow6m: true,
    cost6m: 420,
  });
  assert.equal(formatKitVarasLabel(plan650, 1), '1x vara 6m + 1x vara 3m');
  assert.equal(plan650.summaryText.includes('vara'), true);
  assert.equal(plan650.summaryText.includes('barra'), false);
});

test('buildGlassCurtainConfigFromItem only returns 3D config for Cortina de Vidro and converts CurtainShape/segments accurately', () => {
  assert.equal(
    buildGlassCurtainConfigFromItem({
      category: 'Box',
      widthMeters: 1.6,
      heightMeters: 2.0,
      sheetCount: 2,
    }),
    null
  );
  assert.equal(
    buildGlassCurtainConfigFromItem({
      category: 'Porta',
      widthMeters: 1.0,
      heightMeters: 2.1,
    }),
    null
  );

  const rebuiltU = buildGlassCurtainConfigFromShapeSegments({
    shape: 'U',
    segments: [
      { label: 'Lateral Esquerda', widthMeters: 1.4, glassCount: 2 },
      { label: 'Frontal', widthMeters: 3.8, glassCount: 6 },
      { label: 'Lateral Direita', widthMeters: 1.4, glassCount: 2 },
    ],
    heightMeters: 2.2,
  });
  assert.equal(rebuiltU.layout, 'u_shape');
  assert.equal(rebuiltU.leftWidthMeters, 1.4);
  assert.equal(rebuiltU.frontWidthMeters, 3.8);
  assert.equal(rebuiltU.rightWidthMeters, 1.4);

  const exportedSegs = buildCurtainSegmentsFromConfig(rebuiltU);
  assert.equal(exportedSegs.length, 3);
  assert.deepEqual(exportedSegs[1], {
    label: 'Frontal',
    widthMeters: 3.8,
    glassCount: 6,
  });

  const est = formatEstimatedSheetDimensions(3.0, 5, 2.2);
  assert.equal(est.sheetWidthMeters, 0.6);
  assert.equal(est.dimensionsText, '~0,60m × 2,20m');
});

test('calculateQuoteFinancials stores WarrantyEntry descriptions in internalCosts when provided', () => {
  const warranties = [
    {
      id: 'w1',
      title: 'Pintura / Anodização',
      duration: 12,
      unit: 'Anos' as const,
      description: 'Garantia contra descascamento',
    },
  ];
  const { internalCosts } = calculateQuoteFinancials({
    items: [],
    laborInstallationCost: parseDecimalInput('450,50'),
    profitMode: 'percent',
    profitMarginPercent: parseDecimalInput('25,5'),
    warranties,
    infinitePayRates: defaultRates,
  });

  assert.equal(internalCosts.laborInstallationCost, 450.5);
  assert.equal(internalCosts.profitMarginPercent, 25.5);
  assert.equal(internalCosts.warranties?.[0].description, 'Garantia contra descascamento');
});

test('calculateItemFinancials supports manualTotalCost override while keeping glassCost + kitCost consistent', () => {
  const plan = calculateBarCutPlan({
    widthMeters: 2.0,
    allow3m: true,
    cost3m: 200,
    allow6m: true,
    cost6m: 380,
  });

  const auto = calculateItemFinancials({
    widthMeters: 2.0,
    heightMeters: 2.0,
    sheetCount: 2,
    quantity: 1,
    glassPricePerM2: 250,
    extraMaterialCost: 0,
    cutPlan: plan,
  });
  assert.equal(auto.isManualOverride, false);
  assert.equal(auto.glassCost, 1000);
  assert.equal(auto.kitCost, 200);
  assert.equal(auto.totalItemCost, 1200);

  const manualHigher = calculateItemFinancials({
    widthMeters: 2.0,
    heightMeters: 2.0,
    sheetCount: 2,
    quantity: 1,
    glassPricePerM2: 250,
    extraMaterialCost: 0,
    manualTotalCost: 1450,
    cutPlan: plan,
  });
  assert.equal(manualHigher.isManualOverride, true);
  assert.equal(manualHigher.totalItemCost, 1450);
  assert.equal(manualHigher.glassCost, 1000);
  assert.equal(manualHigher.kitCost, 450);

  const manualLower = calculateItemFinancials({
    widthMeters: 2.0,
    heightMeters: 2.0,
    sheetCount: 2,
    quantity: 1,
    glassPricePerM2: 250,
    extraMaterialCost: 0,
    manualTotalCost: 850,
    cutPlan: plan,
  });
  assert.equal(manualLower.isManualOverride, true);
  assert.equal(manualLower.totalItemCost, 850);
  assert.equal(manualLower.glassCost + manualLower.kitCost, 850);
});

test('mergeEssentialFinishColors ensures Preto Fosco and Branco are included when missing without duplicating existing entries', () => {
  const remoteWithoutPretoBranco: FinishColor[] = [
    { id: 'cor_bronze_103', name: 'Anodizado Bronze Escuro (BR103)', hexCode: '#6B4F3B' },
    { id: 'cor_natural', name: 'Natural (Alumínio)', hexCode: '#CBD5E1' },
  ];
  const res = mergeEssentialFinishColors(remoteWithoutPretoBranco, true);
  assert.equal(res.missingToSeed.length, 2);
  assert.equal(res.merged.some((c) => c.name === 'Preto Fosco'), true);
  assert.equal(res.merged.some((c) => c.name === 'Branco'), true);
  assert.equal(res.merged.length, 4);

  const alreadyHasPreto: FinishColor[] = [
    { id: 'custom-black', name: 'Preto Brilhante', hexCode: '#000000' },
  ];
  const resPartial = mergeEssentialFinishColors(alreadyHasPreto, true);
  assert.equal(resPartial.missingToSeed.length, 1);
  assert.equal(resPartial.missingToSeed[0].name, 'Branco');
});

test('evaluateCurtainGlassRecommendation validates floor level, 0.60x1.50m limits, and 8mm/10mm rules', () => {
  assert.equal(formatFloorLevelLabel(0), 'Térreo / Casa');
  assert.equal(formatFloorLevelLabel(4), '4º andar');
  assert.equal(formatFloorLevelLabel(null), 'Não informado');

  // Within limits: 8mm + <= 0.60m x 1.50m + up to 4th floor -> compliant
  const okSmall4th = evaluateCurtainGlassRecommendation({
    category: 'Cortina de Vidro',
    floorLevel: 4,
    widthMeters: 3.0,
    heightMeters: 1.5,
    sheetCount: 5, // 0.60m per sheet
    glassThicknessMm: 8,
    glassTypeName: 'Vidro Temperado Incolor 8mm',
  });
  assert.equal(okSmall4th.applies, true);
  assert.equal(okSmall4th.recommendedMinThicknessMm, 8);
  assert.equal(okSmall4th.status, 'compliant');

  // Exceeds 0.60m sheet width even on 2nd floor -> recommends 10mm (warning with 8mm)
  const warnWideSheet = evaluateCurtainGlassRecommendation({
    category: 'Cortina de Vidro',
    floorLevel: 2,
    widthMeters: 2.6,
    heightMeters: 1.4,
    sheetCount: 4, // 0.65m per sheet
    glassThicknessMm: 8,
    glassTypeName: 'Vidro Temperado Incolor 8mm',
  });
  assert.equal(warnWideSheet.recommendedMinThicknessMm, 10);
  assert.equal(warnWideSheet.status, 'warning');

  // Exceeds 1.50m height even on Térreo (0) -> recommends 10mm (warning with 8mm)
  const warnTallSheet = evaluateCurtainGlassRecommendation({
    category: 'Cortina de Vidro',
    floorLevel: 0,
    widthMeters: 2.4,
    heightMeters: 1.6,
    sheetCount: 4, // 0.60m per sheet
    glassThicknessMm: 8,
    glassTypeName: 'Vidro Temperado Incolor 8mm',
  });
  assert.equal(warnTallSheet.recommendedMinThicknessMm, 10);
  assert.equal(warnTallSheet.status, 'warning');

  // Above 4th floor (e.g. 5th floor) with small sheet + 8mm -> recommends 10mm (warning)
  const warn5thFloor = evaluateCurtainGlassRecommendation({
    category: 'Cortina de Vidro',
    floorLevel: 5,
    widthMeters: 2.2,
    heightMeters: 1.4,
    sheetCount: 4, // 0.55m per sheet
    glassThicknessMm: 8,
    glassTypeName: 'Vidro Temperado Incolor 8mm',
  });
  assert.equal(warn5thFloor.recommendedMinThicknessMm, 10);
  assert.equal(warn5thFloor.status, 'warning');

  // Above 4th floor with 10mm -> compliant
  const ok6thFloor10mm = evaluateCurtainGlassRecommendation({
    category: 'Cortina de Vidro',
    floorLevel: 6,
    widthMeters: 3.2,
    heightMeters: 2.2,
    sheetCount: 5,
    glassThicknessMm: 10,
    glassTypeName: 'Vidro Temperado Incolor 10mm',
  });
  assert.equal(ok6thFloor10mm.recommendedMinThicknessMm, 10);
  assert.equal(ok6thFloor10mm.status, 'compliant');

  // Non-curtain category -> does not apply
  const boxItem = evaluateCurtainGlassRecommendation({
    category: 'Box',
    floorLevel: 10,
    widthMeters: 1.5,
    heightMeters: 2.0,
    sheetCount: 2,
    glassThicknessMm: 8,
    glassTypeName: 'Vidro Temperado Incolor 8mm',
  });
  assert.equal(boxItem.applies, false);
});

test('manualKitCost overrides missing catalog kit cost and per-item laborCost sums into quote laborInstallationCost', () => {
  const zeroCostCutPlan = calculateBarCutPlan({
    widthMeters: 1.5,
    allow3m: true,
    cost3m: 0,
    allow6m: false,
    cost6m: 0,
  });
  assert.equal(zeroCostCutPlan.newBarsCost, 0);

  const itemFin = calculateItemFinancials({
    widthMeters: 1.5,
    heightMeters: 2.0,
    sheetCount: 2,
    quantity: 2,
    glassPricePerM2: 200,
    manualKitCost: 350, // kit manual de R$ 350 por unidade
    extraMaterialCost: 25,
    laborCost: 400,
    cutPlan: zeroCostCutPlan,
  });

  // 2 sheets of (0.75 * 2.00 = 1.50m2 each -> 3.00m2 * 200 = 600 per unit * 2 qty = 1200)
  assert.equal(itemFin.glassCost, 1200);
  // kitCost = (350 + 25) * 2 = 750
  assert.equal(itemFin.kitCost, 750);
  assert.equal(itemFin.isManualKitOverride, true);
  assert.equal(itemFin.laborCost, 400);
  assert.equal(itemFin.totalItemCost, 1950);

  const mockItem: QuoteItem = {
    id: 'i-manual-kit',
    isCustom: false,
    productId: 'p1',
    productName: 'Box Elegance',
    category: 'Box',
    brandId: null,
    brandName: 'Ideia Glass',
    brandLogoUrl: '',
    brandCertificationSeal: '',
    photoUrl: '',
    technicalDifferentials: '',
    colorName: 'Preto Fosco',
    glassTypeId: 'g1',
    glassTypeName: 'Temperado 8mm',
    glassPricePerM2: 200,
    widthMeters: 1.5,
    heightMeters: 2.0,
    sheetCount: 2,
    quantity: 2,
    allow3m: true,
    cost3m: 0,
    allow6m: false,
    cost6m: 0,
    manualKitCost: 350,
    extraMaterialCost: 25,
    laborCost: 400,
    reusedLeftoverId: null,
    cutPlan: zeroCostCutPlan,
    glassCost: itemFin.glassCost,
    kitCost: itemFin.kitCost,
    totalItemCost: itemFin.totalItemCost,
  };

  const quoteFin = calculateQuoteFinancials({
    items: [mockItem],
    laborInstallationCost: 150, // mão de obra geral adicional
    profitMode: 'fixed',
    profitMarginPercent: 0,
    profitFixedValue: 500,
    infinitePayRates: defaultRates,
  });

  assert.equal(quoteFin.internalCosts.itemsLaborCost, 400);
  assert.equal(quoteFin.internalCosts.generalLaborCost, 150);
  assert.equal(quoteFin.internalCosts.laborInstallationCost, 550);
  // totalInternalCost = 1200 + 750 + 550 = 2500
  assert.equal(quoteFin.internalCosts.totalInternalCost, 2500);
  assert.equal(quoteFin.pricing.cashPricePix, 3000);
});

test('calculatePaymentTermsSummary supports percent and fixed Sinal, paid/to-pay status, and 12x installments strictly on remainingAmount', () => {
  const pctSummary = calculatePaymentTermsSummary({
    cashPricePix: 4000,
    paymentTerms: {
      depositEnabled: true,
      depositMode: 'percent',
      depositValue: 30,
      depositStatus: 'a_pagar',
      allowRemainingInstallments: true,
      allowRemainingAfterInstallation: true,
    },
    infinitePayRates: defaultRates,
  });

  assert.equal(pctSummary.depositAmount, 1200);
  assert.equal(pctSummary.depositPercent, 30);
  assert.equal(pctSummary.remainingAmount, 2800);
  assert.equal(pctSummary.depositStatus, 'a_pagar');
  // 12x gross-up strictly on 2800 at 13.0%: 2800 / (1 - 0.13) = 3218.39
  const opt12 = pctSummary.remainingInstallments.find((o) => o.installments === 12)!;
  assert.equal(opt12.totalPrice, 3218.39);
  assert.equal(opt12.installmentValue, 268.2);

  const fixedPaidSummary = calculatePaymentTermsSummary({
    cashPricePix: 4000,
    paymentTerms: {
      depositEnabled: true,
      depositMode: 'fixed',
      depositValue: 1500,
      depositStatus: 'pago',
      depositPaidDate: 'Pago via Pix em 10/03',
      allowRemainingInstallments: false,
      allowRemainingAfterInstallation: true,
    },
    infinitePayRates: defaultRates,
  });

  assert.equal(fixedPaidSummary.depositAmount, 1500);
  assert.equal(fixedPaidSummary.depositPercent, 37.5);
  assert.equal(fixedPaidSummary.remainingAmount, 2500);
  assert.equal(fixedPaidSummary.depositStatus, 'pago');
  assert.equal(fixedPaidSummary.allowRemainingInstallments, false);
  assert.equal(fixedPaidSummary.allowRemainingAfterInstallation, true);
});

test('CEP formatting/validation and upsertClientRecordFromQuote deduplicate by CPF/CNPJ or name/phone', () => {
  assert.equal(formatCep('22640100'), '22640-100');
  assert.equal(isValidCep('22640-100'), true);
  assert.equal(isValidCep('22640'), false);

  const first = upsertClientRecordFromQuote([], {
    clientName: 'Carlos Mendes',
    clientPhone: '(21) 99888-1122',
    clientDocument: '52998224725',
    clientZipCode: '22640100',
    clientAddress: 'Av. das Américas, Barra da Tijuca, Rio de Janeiro - RJ',
  });
  assert.equal(first.clients.length, 1);
  assert.equal(first.savedClient?.document, '529.982.247-25');
  assert.equal(first.savedClient?.cep, '22640-100');

  // Re-save quote with same CPF -> updates existing client without creating duplicate
  const second = upsertClientRecordFromQuote(first.clients, {
    clientName: 'Carlos A. Mendes',
    clientPhone: '(21) 99888-9999',
    clientDocument: '529.982.247-25',
    clientZipCode: '22640-100',
    clientAddress: 'Av. das Américas, 3500, Barra da Tijuca, Rio de Janeiro - RJ',
  });
  assert.equal(second.clients.length, 1);
  assert.equal(second.clients[0].name, 'Carlos A. Mendes');
  assert.equal(second.clients[0].phone, '(21) 99888-9999');
});

test('generateApprovalProtocolCode produces stable protocol IDs and resolveApprovalTimelineSteps maps 5 progress stages', () => {
  const codeA = generateApprovalProtocolCode('FG-2026-428', '52998224725', '2026-12-03T12:00:00Z');
  const codeA2 = generateApprovalProtocolCode('FG-2026-428', '52998224725', '2026-12-03T12:00:00Z');
  const codeB = generateApprovalProtocolCode('FG-2026-429', '52998224725', '2026-12-03T12:00:00Z');
  assert.equal(codeA, codeA2);
  assert.match(codeA, /^FG-428-[A-Z0-9]{4}$/);
  assert.notEqual(codeA, codeB);

  assert.equal(resolveEffectiveExecutionStage('Aguardando Confirmação'), 'conferencia_tecnica');
  assert.equal(resolveEffectiveExecutionStage('Obra Fechada'), 'producao_certificada');
  assert.equal(getNextExecutionStage('producao_certificada'), 'instalacao');
  assert.equal(getNextExecutionStage('instalacao'), 'vistoria_cliente');
  assert.equal(getNextExecutionStage('vistoria_cliente'), 'concluido');
  assert.equal(getNextExecutionStage('concluido'), null);

  const awaitingSteps = resolveApprovalTimelineSteps('Aguardando Confirmação', '15 dias úteis');
  assert.equal(awaitingSteps.length, 5);
  assert.equal(awaitingSteps[0].state, 'done');
  assert.equal(awaitingSteps[1].state, 'active');
  assert.equal(awaitingSteps[2].state, 'pending');
  assert.equal(awaitingSteps[3].state, 'pending');
  assert.equal(awaitingSteps[4].state, 'pending');

  const closedSteps = resolveApprovalTimelineSteps('Obra Fechada', '20 dias úteis');
  assert.equal(closedSteps[0].state, 'done');
  assert.equal(closedSteps[1].state, 'done');
  assert.equal(closedSteps[2].state, 'active');
  assert.equal(closedSteps[3].state, 'pending');
  assert.equal(closedSteps[4].state, 'pending');
  assert.match(closedSteps[2].description, /20 dias úteis/);

  const installingSteps = resolveApprovalTimelineSteps('Obra Fechada', '20 dias úteis', 'instalacao');
  assert.deepEqual(
    installingSteps.map((s) => s.state),
    ['done', 'done', 'done', 'active', 'pending']
  );

  const reviewSteps = resolveApprovalTimelineSteps('Obra Fechada', '20 dias úteis', 'vistoria_cliente');
  assert.deepEqual(
    reviewSteps.map((s) => s.state),
    ['done', 'done', 'done', 'done', 'active']
  );

  const doneSteps = resolveApprovalTimelineSteps('Obra Fechada', '20 dias úteis', 'concluido');
  assert.deepEqual(
    doneSteps.map((s) => s.state),
    ['done', 'done', 'done', 'done', 'done']
  );
});

test('buildApprovalConfirmationMessage includes protocol code, client document and deposit status', () => {
  const msg = buildApprovalConfirmationMessage(
    {
      id: 'q1',
      publicToken: 'tok1',
      quoteNumber: 'FG-2026-428',
      status: 'Aguardando Confirmação',
      clientName: 'Roberto Albuquerque',
      clientPhone: '21998112233',
      clientZipCode: '22640-100',
      clientAddress: 'Av. das Américas, RJ',
      clientDocument: '529.982.247-25',
      visitDatetime: '',
      executionDeadline: '15 dias úteis',
      validityDays: 10,
      validUntil: '2026-12-13',
      notes: '',
      items: [],
      internalCosts: {
        materialsCost: 1000,
        insumosPercent: 5,
        insumosCost: 50,
        fuelCost: 0,
        helperDailyCount: 0,
        helperDailyRate: 0,
        helperTotalCost: 0,
        includeArt: false,
        artCost: 0,
        totalInternalCost: 1050,
        profitMarginPercent: 30,
      },
      pricing: {
        cashPricePix: 3000,
        netProfitAtCashPrice: 950,
        debitPrice: 3041,
        installments: [],
        paymentSummary: {
          depositEnabled: true,
          depositStatus: 'a_pagar',
          depositAmount: 1200,
          depositPercent: 40,
          remainingAmount: 1800,
          remainingDebitPrice: 1825,
          remainingInstallments: [],
          allowRemainingInstallments: true,
          allowRemainingAfterInstallation: true,
        },
      },
      stockCommitted: false,
      approvedAt: '2026-12-03T12:00:00Z',
      approvalCode: 'FG-428-7K2M',
      createdAt: '2026-12-03T12:00:00Z',
      updatedAt: '2026-12-03T12:00:00Z',
    },
    {
      companyName: 'Forza Glass',
      slogan: 'Seu Projeto, Nossa Missão',
      logoUrl: '',
      accessPin: '1234',
      whatsappTeam: '021997139312',
      instagramUrl: '',
      defaultValidityDays: 10,
      institutionalStory: '',
      artCost: 103,
      helperDailyRate: 180,
      fuelCost: 80,
      insumosPercent: 5,
      infinitePayRates: defaultRates,
    }
  );
  assert.match(msg, /FG-428-7K2M/);
  assert.match(msg, /529\.982\.247-25/);
  assert.match(msg, /Sinal \(A pagar\)/);
  assert.match(msg, /15 dias úteis/);
});

test('outsourcedLaborCost is tracked separately from ownLaborTotalCost while included in totalInternalCost', () => {
  const cutPlan = calculateBarCutPlan({
    widthMeters: 2.0,
    allow3m: true,
    cost3m: 200,
    allow6m: true,
    cost6m: 380,
  });

  const itemFin = calculateItemFinancials({
    widthMeters: 2.0,
    heightMeters: 2.0,
    sheetCount: 2,
    quantity: 1,
    glassPricePerM2: 200,
    extraMaterialCost: 0,
    laborCost: 300,
    outsourcedLaborCost: 450,
    cutPlan,
  });

  assert.equal(itemFin.laborCost, 300);
  assert.equal(itemFin.outsourcedLaborCost, 450);

  const item: QuoteItem = {
    id: 'item-out-1',
    isCustom: false,
    productId: 'prod-1',
    productName: 'Cortina de Vidro',
    category: 'Cortina de Vidro',
    brandId: null,
    brandName: 'Olgacolor',
    brandLogoUrl: '',
    brandCertificationSeal: '',
    photoUrl: '',
    technicalDifferentials: '',
    colorName: 'Preto Fosco',
    glassTypeId: 'g1',
    glassTypeName: 'Temperado 8mm',
    glassPricePerM2: 200,
    widthMeters: 2.0,
    heightMeters: 2.0,
    sheetCount: 2,
    quantity: 1,
    allow3m: true,
    cost3m: 200,
    allow6m: true,
    cost6m: 380,
    extraMaterialCost: 0,
    laborCost: 300,
    outsourcedLaborCost: 450,
    reusedLeftoverId: null,
    cutPlan,
    glassCost: itemFin.glassCost,
    kitCost: itemFin.kitCost,
    totalItemCost: itemFin.totalItemCost,
  };

  const fin = calculateQuoteFinancials({
    items: [item],
    laborInstallationCost: 100, // own general labor
    profitMode: 'fixed',
    profitMarginPercent: 0,
    profitFixedValue: 600,
    infinitePayRates: defaultRates,
  });

  // glass=800, kit=200, own=300+100=400, outsourced=450 -> totalLabor=850, totalInternalCost=1850
  assert.equal(fin.internalCosts.itemsLaborCost, 300);
  assert.equal(fin.internalCosts.itemsOutsourcedLaborCost, 450);
  assert.equal(fin.internalCosts.ownLaborTotalCost, 400);
  assert.equal(fin.internalCosts.laborInstallationCost, 850);
  assert.equal(fin.internalCosts.totalInternalCost, 1850);
  assert.equal(fin.pricing.cashPricePix, 2450);
});

test('computeCommercialItemPrices sums exactly to cashPricePix and groupProposalItems deduplicates repeated catalog products', () => {
  const dummyCut = calculateBarCutPlan({
    widthMeters: 1.5,
    allow3m: true,
    cost3m: 150,
    allow6m: false,
    cost6m: 0,
  });
  const baseItem = (id: string, productId: string, productName: string, cost: number, env: string): QuoteItem => ({
    id,
    isCustom: false,
    productId,
    productName,
    environmentLabel: env,
    category: 'Box',
    brandId: 'b1',
    brandName: 'Ideia Glass',
    brandLogoUrl: '',
    brandCertificationSeal: '',
    photoUrl: '',
    technicalDifferentials: 'Roldana aparente',
    colorName: 'Preto Fosco',
    glassTypeId: 'g1',
    glassTypeName: 'Incolor 8mm',
    glassPricePerM2: 200,
    widthMeters: 1.5,
    heightMeters: 1.9,
    sheetCount: 2,
    quantity: id === 'i2' ? 2 : 1,
    allow3m: true,
    cost3m: 150,
    allow6m: false,
    cost6m: 0,
    extraMaterialCost: 0,
    reusedLeftoverId: null,
    cutPlan: dummyCut,
    glassCost: cost * 0.7,
    kitCost: cost * 0.3,
    totalItemCost: cost,
  });

  const items = [
    baseItem('i1', 'prod-box', 'Box Elegance', 1000, 'Suíte Master'),
    baseItem('i2', 'prod-box', 'Box Elegance', 2000, 'Banheiro Social'),
    baseItem('i3', 'prod-porta', 'Porta Pivotante', 1500, 'Área Gourmet'),
  ];

  const prices = computeCommercialItemPrices({
    items,
    pricing: {
      cashPricePix: 6300.01,
      netProfitAtCashPrice: 1800.01,
      debitPrice: 6400,
      installments: [],
    },
  });

  const sumTotal = roundCurrency(
    Object.values(prices).reduce((acc, p) => acc + p.totalPrice, 0)
  );
  assert.equal(sumTotal, 6300.01);
  assert.equal(prices['i2'].unitPrice, roundCurrency(prices['i2'].totalPrice / 2));

  const grouped = groupProposalItems(items, true);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].leadItem.productName, 'Box Elegance');
  assert.equal(grouped[0].items.length, 2);
  assert.equal(grouped[0].totalUnits, 3);
  assert.equal(grouped[1].leadItem.productName, 'Porta Pivotante');

  const ungrouped = groupProposalItems(items, false);
  assert.equal(ungrouped.length, 3);
});

test('WhatsApp Business routing targets com.whatsapp.w4b on Android, whatsapp-smb on iOS, and formats company phone 21 99713-9312', () => {
  assert.equal(formatWhatsAppDisplayBR('021 997139312'), '(21) 99713-9312');
  assert.equal(formatWhatsAppDisplayBR('5521997139312'), '(21) 99713-9312');
  assert.equal(buildClientRegistrationUrl(), '?cadastro=1');

  const settings = {
    companyName: 'Forza Glass',
    slogan: 'Seu Projeto, Nossa Missão',
    logoUrl: '',
    accessPin: '1234',
    whatsappTeam: '021 997139312',
    instagramUrl: '',
    defaultValidityDays: 10,
    institutionalStory: '',
    artCost: 103,
    helperDailyRate: 180,
    fuelCost: 80,
    insumosPercent: 5,
    infinitePayRates: defaultRates,
  } as ForzaSettings;

  const dummyQuote: Quote = {
    id: 'q-lead-1',
    publicToken: 'tok-123',
    quoteNumber: 'CAD-2026-101',
    status: 'Visita Agendada',
    clientName: 'Fernanda Costa',
    clientPhone: '(21) 98888-7777',
    clientZipCode: '22775-001',
    clientAddress: 'Av. das Américas, 500, Apto 602 - Barra da Tijuca, Rio de Janeiro/RJ',
    clientDocument: '',
    visitDatetime: '2026-12-10T14:00',
    executionDeadline: '15 dias úteis',
    validityDays: 10,
    validUntil: '2026-12-20',
    notes: 'Varanda em L',
    items: [],
    internalCosts: {
      materialsCost: 0,
      laborInstallationCost: 0,
      insumosPercent: 0,
      insumosCost: 0,
      fuelCost: 0,
      helperDailyCount: 0,
      helperDailyRate: 180,
      helperTotalCost: 0,
      includeArt: false,
      artCost: 103,
      totalInternalCost: 0,
      profitMode: 'percent',
      profitMarginPercent: 30,
      profitFixedValue: 0,
    },
    pricing: {
      cashPricePix: 5000,
      netProfitAtCashPrice: 1200,
      debitPrice: 5100,
      installments: [],
    },
    stockCommitted: false,
    approvedAt: null,
    source: 'client_self_registration',
    propertyType: 'predio',
    floorLevel: 6,
    interestedItems: ['Cortina de Vidro', 'Box para Banheiro'],
    preferredVisitPeriod: 'Tarde (13h às 17h)',
    createdAt: '2026-12-04T10:00:00Z',
    updatedAt: '2026-12-04T10:00:00Z',
  };

  const android = buildClientWhatsAppBusinessUrl(
    dummyQuote,
    settings,
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'
  );
  assert.equal(android.platform, 'android');
  assert.ok(android.primaryUrl.startsWith('intent://send?phone=5521988887777'));
  assert.ok(android.primaryUrl.includes('package=com.whatsapp.w4b'));

  const ios = buildClientWhatsAppBusinessUrl(
    dummyQuote,
    settings,
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'
  );
  assert.equal(ios.platform, 'ios');
  assert.ok(ios.primaryUrl.startsWith('whatsapp-smb://send?phone=5521988887777'));

  const notifyMsg = buildClientRegistrationNotifyMessage(dummyQuote, settings);
  assert.ok(notifyMsg.includes('Prédio / Apartamento (6º andar)'));
  assert.ok(notifyMsg.includes('Cortina de Vidro, Box para Banheiro'));

  const teamNotifyUrl = buildClientRegistrationTeamNotifyUrl(dummyQuote, settings);
  assert.ok(teamNotifyUrl.startsWith('https://wa.me/5521997139312?text='));
});

test('noGlass zeroes glass cost and billed area while manualGlassCost supports fixed glass detail on aluminum doors', () => {
  const zeroBarPlan = calculateBarCutPlan({
    widthMeters: 0.9,
    allow3m: false,
    cost3m: 0,
    allow6m: false,
    cost6m: 0,
  });

  const aluminumDoorNoGlass = calculateItemFinancials({
    widthMeters: 0.9,
    heightMeters: 2.1,
    sheetCount: 1,
    quantity: 1,
    glassPricePerM2: 280,
    noGlass: true,
    manualKitCost: 850,
    extraMaterialCost: 120,
    cutPlan: zeroBarPlan,
  });
  assert.equal(aluminumDoorNoGlass.glassCost, 0);
  assert.equal(aluminumDoorNoGlass.glassMetrics.totalBilledAreaM2, 0);
  assert.equal(aluminumDoorNoGlass.kitCost, 970);
  assert.equal(aluminumDoorNoGlass.totalItemCost, 970);
  assert.equal(aluminumDoorNoGlass.isManualKitOverride, true);
  assert.equal(aluminumDoorNoGlass.isManualGlassOverride, false);

  const aluminumDoorWithGlassDetail = calculateItemFinancials({
    widthMeters: 0.9,
    heightMeters: 2.1,
    sheetCount: 1,
    quantity: 2,
    glassPricePerM2: 280,
    manualGlassCost: 180,
    noGlass: false,
    manualKitCost: 900,
    extraMaterialCost: 150,
    cutPlan: zeroBarPlan,
  });
  assert.equal(aluminumDoorWithGlassDetail.glassCost, 360);
  assert.equal(aluminumDoorWithGlassDetail.glassMetrics.totalBilledAreaM2, 0);
  assert.equal(aluminumDoorWithGlassDetail.kitCost, 2100);
  assert.equal(aluminumDoorWithGlassDetail.totalItemCost, 2460);
  assert.equal(aluminumDoorWithGlassDetail.isManualGlassOverride, true);
});

test('formatDoorSpecSummary and isItemWithoutGlass handle aluminum and glass door variants', () => {
  assert.equal(
    formatDoorSpecSummary({ material: 'aluminio', openingSystem: 'dobradicas' }),
    'Porta de Alumínio · Com Dobradiças'
  );
  assert.equal(
    formatDoorSpecSummary({
      material: 'aluminio',
      openingSystem: 'deslizante',
      hasGlassDetail: true,
      glassDetailCost: 180,
    }),
    'Porta de Alumínio · Deslizante · c/ Detalhe em Vidro'
  );
  assert.equal(
    formatDoorSpecSummary({ material: 'vidro', openingSystem: 'dobradicas' }),
    'Porta de Vidro · Em Alumínio (Dobradiças)'
  );
  assert.equal(
    formatDoorSpecSummary({ material: 'vidro', openingSystem: 'deslizante' }),
    'Porta de Vidro · Deslizante'
  );

  assert.equal(
    isItemWithoutGlass({
      glassTypeId: null,
      glassTypeName: 'Sem vidro',
      glassPricePerM2: 0,
    }),
    true
  );
  assert.equal(
    isItemWithoutGlass({
      glassTypeId: null,
      glassTypeName: 'Detalhe em Vidro',
      glassPricePerM2: 0,
      manualGlassCost: 180,
      doorSpec: {
        material: 'aluminio',
        openingSystem: 'dobradicas',
        hasGlassDetail: true,
        glassDetailCost: 180,
      },
    }),
    false
  );
});

test('calculateItemFinancials computes door visor glass from its own dimensions with 5cm rounding', () => {
  const zeroBarPlan = calculateBarCutPlan({
    widthMeters: 0.9,
    allow3m: false,
    cost3m: 0,
    allow6m: false,
    cost6m: 0,
  });

  // Door 0.90 x 2.10 with aluminum cost 850, but glass detail is 0.28 x 1.80 -> rounds width 0.28 -> 0.30 => 0.30 * 1.80 = 0.54 m2
  const visorDoor = calculateItemFinancials({
    widthMeters: 0.9,
    heightMeters: 2.1,
    sheetCount: 1,
    quantity: 1,
    glassPricePerM2: 268,
    manualKitCost: 850,
    extraMaterialCost: 0,
    cutPlan: zeroBarPlan,
    glassDimensionsOverride: {
      widthMeters: 0.28,
      heightMeters: 1.8,
      sheetCount: 1,
    },
  });

  assert.equal(visorDoor.glassMetrics.billedSheetWidthMeters, 0.3);
  assert.equal(visorDoor.glassMetrics.billedSheetHeightMeters, 1.8);
  assert.equal(visorDoor.glassMetrics.totalBilledAreaM2, 0.54);
  assert.equal(visorDoor.glassCost, roundCurrency(0.54 * 268));
  assert.equal(visorDoor.kitCost, 850);
  assert.equal(visorDoor.totalItemCost, roundCurrency(0.54 * 268 + 850));
  assert.equal(visorDoor.isManualGlassOverride, false);

  assert.equal(
    formatDoorSpecSummary({
      material: 'aluminio',
      openingSystem: 'dobradicas',
      hasGlassDetail: true,
      glassDetailWidthMeters: 0.28,
      glassDetailHeightMeters: 1.8,
      glassDetailSheetCount: 1,
    }),
    'Porta de Alumínio · Com Dobradiças · Visor 0,28m × 1,80m'
  );
  assert.equal(
    formatDoorSpecSummary({
      material: 'aluminio',
      openingSystem: 'deslizante',
      hasGlassDetail: true,
      glassDetailWidthMeters: 0.25,
      glassDetailHeightMeters: 1.5,
      glassDetailSheetCount: 2,
    }),
    'Porta de Alumínio · Deslizante · Visor 0,25m × 1,50m (2 vidros)'
  );
});

test('client feedback WhatsApp URLs route client feedback to company 21 99713-9312 and admin reply to client phone', async () => {
  const {
    buildClientFeedbackWhatsAppUrl,
    buildAdminFeedbackReplyWhatsAppUrl,
  } = await import('./whatsapp.ts');

  const settings = {
    companyName: 'Forza Glass',
    slogan: 'Seu Projeto, Nossa Missão',
    logoUrl: '',
    accessPin: '1234',
    whatsappTeam: '021 997139312',
    instagramUrl: '',
    defaultValidityDays: 10,
    institutionalStory: '',
    artCost: 103,
    helperDailyRate: 180,
    fuelCost: 80,
    insumosPercent: 5,
    infinitePayRates: defaultRates,
  } as ForzaSettings;

  const clientUrl = buildClientFeedbackWhatsAppUrl(
    { quoteNumber: 'FZ-2026-88', clientName: 'Carlos Eduardo' },
    {
      category: 'sugestao',
      rating: 5,
      authorName: 'Carlos Eduardo',
      message: 'Poderiam instalar no período da manhã?',
    },
    settings
  );
  assert.ok(clientUrl.startsWith('https://wa.me/5521997139312?text='));
  assert.ok(decodeURIComponent(clientUrl).includes('Sugestão (5/5)'));

  const replyUrl = buildAdminFeedbackReplyWhatsAppUrl(
    {
      quoteNumber: 'FZ-2026-88',
      clientName: 'Carlos Eduardo',
      clientPhone: '(21) 97777-8888',
    },
    { category: 'sugestao', authorName: 'Carlos Eduardo' },
    settings
  );
  assert.ok(replyUrl.startsWith('https://wa.me/5521977778888?text='));
  assert.ok(decodeURIComponent(replyUrl).includes('pela sua sugestão'));
});

test('normalizeQuoteItemPhotos deduplicates, promotes slot 1 when main is empty, and caps at 3 photos', () => {
  const promoted = normalizeQuoteItemPhotos('', [
    'https://cdn.example/detail-1.jpg',
    'https://cdn.example/detail-2.jpg',
  ]);
  assert.equal(promoted.photoUrl, 'https://cdn.example/detail-1.jpg');
  assert.deepEqual(promoted.detailPhotos, ['https://cdn.example/detail-2.jpg']);

  const capped = normalizeQuoteItemPhotos(' https://cdn.example/main.jpg ', [
    'https://cdn.example/main.jpg',
    'https://cdn.example/d1.jpg',
    'https://cdn.example/d2.jpg',
    'https://cdn.example/d3.jpg',
  ]);
  assert.equal(capped.photoUrl, 'https://cdn.example/main.jpg');
  assert.deepEqual(capped.detailPhotos, [
    'https://cdn.example/d1.jpg',
    'https://cdn.example/d2.jpg',
  ]);

  const gallery = resolveItemGalleryPhotos(
    {
      productId: null,
      photoUrl: capped.photoUrl,
      detailPhotos: capped.detailPhotos,
    },
    []
  );
  assert.equal(gallery.length, 3);
  assert.equal(gallery[0].label, 'Foto Principal');
  assert.equal(gallery[1].label, 'Detalhe Técnico 1');
  assert.equal(gallery[2].label, 'Detalhe Técnico 2');
});

test('accessory helpers calculate itemized totals, support legacy extraMaterialCost, feed real net profit, and stay strictly internal', async () => {
  assert.ok(STANDARD_ACCESSORY_OPTIONS.includes('Puxador'));
  assert.ok(STANDARD_ACCESSORY_OPTIONS.includes('Fechadura'));
  assert.ok(STANDARD_ACCESSORY_OPTIONS.includes('Dobradiças'));
  assert.ok(STANDARD_ACCESSORY_OPTIONS.includes('Parafuso / Buchas'));

  const accessories = [
    { id: 'a1', name: 'Puxador', cost: 180 },
    { id: 'a2', name: 'Fechadura', cost: 120 },
    { id: 'a3', name: 'Dobradiças', cost: 90.5 },
    { id: 'a4', name: 'Parafuso / Buchas', cost: 24.5 },
  ];
  const unitAcc = calculateAccessoriesTotal(accessories, 0);
  assert.equal(unitAcc, 415);

  // Legacy fallback when accessoryItems is empty/undefined
  assert.equal(calculateAccessoriesTotal([], 250), 250);
  assert.equal(calculateAccessoriesTotal(undefined, 99.9), 99.9);

  const summary = formatAccessoriesSummaryText(accessories).replace(/\u00a0/g, ' ');
  assert.ok(summary.includes('Puxador (R$ 180,00)'));
  assert.ok(summary.includes('Fechadura (R$ 120,00)'));
  assert.ok(summary.includes('Dobradiças (R$ 90,50)'));
  assert.ok(summary.includes('Parafuso / Buchas (R$ 24,50)'));

  const cutPlan = calculateBarCutPlan({
    widthMeters: 0.9,
    allow3m: false,
    cost3m: 0,
    allow6m: false,
    cost6m: 0,
  });

  const fin = calculateItemFinancials({
    widthMeters: 0.9,
    heightMeters: 2.1,
    sheetCount: 1,
    quantity: 2,
    glassPricePerM2: 0,
    noGlass: true,
    manualKitCost: 800,
    extraMaterialCost: unitAcc,
    cutPlan,
  });
  // 2 doors * (800 aluminum + 415 accessories) = 2430
  assert.equal(fin.kitCost, 2430);
  assert.equal(fin.totalItemCost, 2430);

  const quoteAccTotal = calculateQuoteAccessoriesTotal([
    { accessoryItems: accessories, extraMaterialCost: unitAcc, quantity: 2 },
    { accessoryItems: undefined, extraMaterialCost: 50, quantity: 1 },
  ]);
  assert.equal(quoteAccTotal, 880);

  const sampleItem = {
    id: 'i1',
    isCustom: true,
    productId: null,
    productName: 'Porta de Alumínio',
    category: 'Porta' as const,
    brandId: null,
    brandName: 'Forza',
    brandLogoUrl: '',
    brandCertificationSeal: '',
    photoUrl: '',
    technicalDifferentials: '',
    colorName: 'Preto Fosco',
    glassTypeId: null,
    glassTypeName: 'Sem vidro',
    glassThicknessMm: null,
    glassPricePerM2: 0,
    widthMeters: 0.9,
    heightMeters: 2.1,
    quantity: 2,
    allow3m: false,
    cost3m: 0,
    allow6m: false,
    cost6m: 0,
    manualKitCost: 800,
    extraMaterialCost: unitAcc,
    accessoryItems: accessories,
    reusedLeftoverId: null,
    cutPlan,
    glassCost: fin.glassCost,
    kitCost: fin.kitCost,
    totalItemCost: fin.totalItemCost,
  };

  const quoteFin = calculateQuoteFinancials({
    items: [sampleItem],
    laborInstallationCost: 0,
    profitMode: 'fixed',
    profitMarginPercent: 0,
    profitFixedValue: 1000,
    infinitePayRates: defaultRates,
  });

  assert.equal(quoteFin.internalCosts.kitTotalCost, 2430);
  assert.equal(quoteFin.internalCosts.totalInternalCost, 2430);
  assert.equal(quoteFin.pricing.netProfitAtCashPrice, 1000);

  const { buildInternalSummaryText, buildClientProposalMessage } = await import(
    './whatsapp.ts'
  );
  const settings = {
    companyName: 'Forza Glass',
    slogan: 'Seu Projeto, Nossa Missão',
    logoUrl: '',
    accessPin: '1234',
    whatsappTeam: '021 997139312',
    instagramUrl: '',
    defaultValidityDays: 10,
    institutionalStory: '',
    artCost: 103,
    helperDailyRate: 180,
    fuelCost: 80,
    insumosPercent: 5,
    infinitePayRates: defaultRates,
  } as ForzaSettings;

  const mockQuote = {
    id: 'q-acc',
    publicToken: 'fg-acc-1',
    quoteNumber: 'FG-2026-900',
    status: 'Orçamento Enviado' as const,
    clientName: 'Marcos Silva',
    clientDocument: '',
    clientPhone: '21999998888',
    clientZipCode: '22000-000',
    clientAddress: 'Rua Teste, 10',
    visitDatetime: '2026-12-10T10:00',
    validityDays: 10,
    validUntil: '2026-12-20',
    notes: '',
    items: [sampleItem],
    internalCosts: quoteFin.internalCosts,
    pricing: quoteFin.pricing,
    stockCommitted: false,
    approvedAt: null,
    createdAt: '2026-12-07T00:00:00.000Z',
    updatedAt: '2026-12-07T00:00:00.000Z',
  };

  const internalText = buildInternalSummaryText(mockQuote, settings).replace(
    /\u00a0/g,
    ' '
  );
  assert.ok(internalText.includes('Acessórios (R$ 415,00/un.):'));
  assert.ok(internalText.includes('Puxador (R$ 180,00)'));
  assert.ok(internalText.includes('Fechadura (R$ 120,00)'));

  const clientMsg = buildClientProposalMessage(mockQuote, settings);
  assert.equal(clientMsg.includes('Puxador'), false);
  assert.equal(clientMsg.includes('Fechadura'), false);
  assert.equal(clientMsg.includes('415,00'), false);
});

test('normalizeVideoUrl, parseVideoSource and resolveItemVideoUrl support MP4/DataURL/YouTube/Vimeo and block unsafe URLs', () => {
  assert.equal(normalizeVideoUrl('javascript:alert(1)'), '');
  assert.equal(normalizeVideoUrl('not a url'), '');
  assert.equal(
    normalizeVideoUrl(' https://cdn.forzaglass.com/demo.mp4 '),
    'https://cdn.forzaglass.com/demo.mp4'
  );
  assert.equal(
    normalizeVideoUrl('data:video/mp4;base64,AAAA'),
    'data:video/mp4;base64,AAAA'
  );

  const ytWatch = parseVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(ytWatch.kind, 'youtube');
  assert.equal(ytWatch.embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');

  const ytShort = parseVideoSource('https://youtube.com/shorts/abcDEF12345?feature=share');
  assert.equal(ytShort.kind, 'youtube');
  assert.equal(ytShort.embedUrl, 'https://www.youtube.com/embed/abcDEF12345?rel=0');

  const vimeo = parseVideoSource('https://vimeo.com/987654321');
  assert.equal(vimeo.kind, 'vimeo');
  assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/987654321');

  const directMp4 = parseVideoSource('https://cdn.example.com/box.mp4');
  assert.equal(directMp4.kind, 'direct');
  assert.equal(directMp4.url, 'https://cdn.example.com/box.mp4');

  const catalogFallback = resolveItemVideoUrl(
    { productId: 'p-1', videoUrl: '' },
    [
      {
        id: 'p-1',
        name: 'Porta',
        category: 'Porta',
        brandId: null,
        photoUrl: '',
        videoUrl: 'https://youtu.be/xyz12345678',
        technicalDifferentials: '',
        allow3m: true,
        cost3m: 200,
        allow6m: true,
        cost6m: 380,
      },
    ]
  );
  assert.equal(catalogFallback, 'https://youtu.be/xyz12345678');

  const itemOverride = resolveItemVideoUrl(
    { productId: 'p-1', videoUrl: 'https://cdn.example.com/custom.mp4' },
    [
      {
        id: 'p-1',
        name: 'Porta',
        category: 'Porta',
        brandId: null,
        photoUrl: '',
        videoUrl: 'https://youtu.be/xyz12345678',
        technicalDifferentials: '',
        allow3m: true,
        cost3m: 200,
        allow6m: true,
        cost6m: 380,
      },
    ]
  );
  assert.equal(itemOverride, 'https://cdn.example.com/custom.mp4');
});

test('buildClientProposalMessage sends short link-first invitation without spoiling prices or deadlines', () => {
  const settings = {
    companyName: 'Forza Glass',
    slogan: 'Seu Projeto, Nossa Missão',
    logoUrl: '',
    accessPin: '1234',
    whatsappTeam: '021997139312',
    instagramUrl: '',
    defaultValidityDays: 10,
    institutionalStory: '',
    artCost: 103,
    helperDailyRate: 180,
    fuelCost: 80,
    insumosPercent: 5,
    infinitePayRates: defaultRates,
  } as ForzaSettings;

  const quote: Quote = {
    id: 'q-short-1',
    publicToken: 'tok-short-99',
    quoteNumber: 'FG-2026-501',
    status: 'Orçamento Enviado',
    clientName: 'Patrícia Lima',
    clientDocument: '',
    clientPhone: '(21) 99999-1111',
    clientZipCode: '22000-000',
    clientAddress: 'Rua Atlântica, 100',
    visitDatetime: '',
    executionDeadline: '18 dias úteis',
    validityDays: 10,
    validUntil: '2026-12-30',
    notes: '',
    items: [],
    internalCosts: {
      materialsCost: 2000,
      laborInstallationCost: 500,
      insumosPercent: 5,
      insumosCost: 100,
      fuelCost: 80,
      helperDailyCount: 0,
      helperDailyRate: 180,
      helperTotalCost: 0,
      includeArt: false,
      artCost: 103,
      totalInternalCost: 2680,
      profitMode: 'percent',
      profitMarginPercent: 30,
      profitFixedValue: 0,
    },
    pricing: {
      cashPricePix: 4250,
      netProfitAtCashPrice: 1570,
      debitPrice: 4300,
      installments: [
        {
          installments: 12,
          feePercent: 12.9,
          totalPrice: 4800,
          installmentValue: 400,
        },
      ],
    },
    stockCommitted: false,
    approvedAt: null,
    createdAt: '2026-12-08T10:00:00.000Z',
    updatedAt: '2026-12-08T10:00:00.000Z',
  };

  const msg = buildClientProposalMessage(quote, settings);
  assert.ok(msg.includes('Patrícia Lima'));
  assert.ok(msg.includes('FG-2026-501'));
  assert.ok(msg.includes('?proposta=tok-short-99'));
  // Must NOT spoil pricing, installments, deadline, or validity details in WhatsApp text
  assert.equal(msg.includes('4.250'), false);
  assert.equal(msg.includes('12x'), false);
  assert.equal(msg.includes('18 dias úteis'), false);
  assert.equal(msg.includes('Investimento'), false);
  assert.equal(msg.includes('Validade'), false);

  const inviteMsg = buildClientRegistrationInviteMessage(settings);
  assert.ok(inviteMsg.includes('?cadastro=1'));
  assert.ok(inviteMsg.includes('escolha o serviço desejado'));
  assert.equal(inviteMsg.includes('visita técnica'), false);
});

test('buildClientRegistrationNotifyMessage adapts when client submits without measurements or visit vs with visit', () => {
  const settings = {
    companyName: 'Forza Glass',
    slogan: 'Seu Projeto, Nossa Missão',
    whatsappTeam: '021997139312',
  } as ForzaSettings;

  const noMeasureQuote = {
    quoteNumber: 'CAD-100',
    clientName: 'Rafael Gomes',
    clientPhone: '(21) 98888-0000',
    clientZipCode: '',
    clientAddress: 'Recreio dos Bandeirantes, Rio de Janeiro',
    clientDocument: '',
    interestedItems: ['Box para Banheiro'],
    hasApproximateMeasures: false,
    approximateMeasuresText: '',
    needsTechnicalVisit: false,
    propertyType: 'casa',
    floorLevel: null,
    notes: '',
    leadPhotos: [],
  } as unknown as Quote;

  const msgNoVisit = buildClientRegistrationNotifyMessage(noMeasureQuote, settings);
  assert.ok(msgNoVisit.includes('Ainda sem medidas'));
  assert.ok(msgNoVisit.includes('Não solicitada no momento'));

  const withVisitQuote = {
    ...noMeasureQuote,
    hasApproximateMeasures: true,
    approximateMeasuresText: '1,40m x 1,90m',
    needsTechnicalVisit: true,
    clientZipCode: '22790-000',
    clientAddress: 'Av. Lúcio Costa, 2000, Apto 302',
    propertyType: 'predio',
    floorLevel: 3,
  } as unknown as Quote;

  const msgVisit = buildClientRegistrationNotifyMessage(withVisitQuote, settings);
  assert.ok(msgVisit.includes('1,40m x 1,90m'));
  assert.ok(msgVisit.includes('Sim, solicitada'));
  assert.ok(msgVisit.includes('22790-000'));
  assert.ok(msgVisit.includes('3º andar'));
});

test('resolveQuoteNextAction follows operational rules and detects overdue follow-ups', () => {
  const now = new Date(2026, 11, 8, 14, 0, 0); // 2026-12-08 14:00 local

  assert.equal(
    resolveQuoteNextAction(
      { status: 'Orçamento Enviado', visitDatetime: '' },
      now
    ).label,
    'Retornar amanhã'
  );
  assert.equal(
    resolveQuoteNextAction(
      { status: 'Visita Agendada', visitDatetime: '', needsTechnicalVisit: true },
      now
    ).label,
    'Agendar visita'
  );
  assert.equal(
    resolveQuoteNextAction(
      { status: 'Visita Agendada', visitDatetime: '', needsTechnicalVisit: false },
      now
    ).label,
    'Preparar e enviar orçamento'
  );
  assert.equal(
    resolveQuoteNextAction(
      { status: 'Obra Fechada', executionStage: 'conferencia_tecnica', visitDatetime: '' },
      now
    ).label,
    'Iniciar execução'
  );

  const overdue = resolveQuoteNextAction(
    {
      status: 'Em Negociação',
      visitDatetime: '',
      nextContactAt: '2026-12-08T10:00',
      assignedTo: 'Thiago',
    },
    now
  );
  assert.equal(overdue.isOverdue, true);
  assert.equal(overdue.urgency, 'overdue');
  assert.equal(overdue.label, 'Retornar contato (atrasado)');
  assert.equal(overdue.assignedTo, 'Thiago');

  const todayFuture = resolveQuoteNextAction(
    {
      status: 'Orçamento Enviado',
      visitDatetime: '',
      nextContactAt: '2026-12-08T16:30',
    },
    now
  );
  assert.equal(todayFuture.isOverdue, false);
  assert.equal(todayFuture.urgency, 'today');
  assert.equal(todayFuture.label, 'Retornar hoje');

  // Finished closed works should never stay flagged as overdue follow-up
  const finished = resolveQuoteNextAction(
    {
      status: 'Obra Fechada',
      executionStage: 'concluido',
      visitDatetime: '',
      nextContactAt: '2026-12-01T10:00',
    },
    now
  );
  assert.equal(finished.isOverdue, false);
  assert.equal(finished.label, 'Obra concluída');
});

test('detectScheduleConflicts and getDailyVisits identify overlapping visits/follow-ups and filter today visits', () => {
  const quotes = [
    {
      id: 'q1',
      quoteNumber: 'FG-01',
      clientName: 'Ana Clara',
      status: 'Visita Agendada' as const,
      visitDatetime: '2026-12-08T14:00',
      nextContactAt: '2026-12-09T10:00',
    },
    {
      id: 'q2',
      quoteNumber: 'FG-02',
      clientName: 'Bruno Souza',
      status: 'Visita Agendada' as const,
      visitDatetime: '2026-12-08T14:30', // 30 min after q1 -> conflict (< 60 min)
      nextContactAt: '2026-12-09T10:15', // 15 min after q1 -> conflict (< 30 min)
    },
    {
      id: 'q3',
      quoteNumber: 'FG-03',
      clientName: 'Carla Dias',
      status: 'Orçamento Enviado' as const,
      visitDatetime: '2026-12-08T16:00', // 90 min after q2 -> ok
      nextContactAt: '2026-12-09T11:30', // 75 min after q2 -> ok
    },
    {
      id: 'q4',
      quoteNumber: 'FG-04',
      clientName: 'Daniel Perdido',
      status: 'Perdido' as const,
      visitDatetime: '2026-12-08T14:15', // ignored because status is Perdido
      nextContactAt: '2026-12-09T10:05',
    },
  ];

  const conflicts = detectScheduleConflicts(quotes);
  assert.equal(conflicts.length, 2);
  assert.equal(conflicts[0].kind, 'visit');
  assert.equal(conflicts[0].quoteIdA, 'q1');
  assert.equal(conflicts[0].quoteIdB, 'q2');
  assert.equal(conflicts[0].diffMinutes, 30);

  assert.equal(conflicts[1].kind, 'followup');
  assert.equal(conflicts[1].quoteIdA, 'q1');
  assert.equal(conflicts[1].quoteIdB, 'q2');
  assert.equal(conflicts[1].diffMinutes, 15);

  const todayVisits = getDailyVisits(quotes, new Date(2026, 11, 8, 9, 0));
  assert.deepEqual(
    todayVisits.map((v) => v.id),
    ['q1', 'q2', 'q3']
  );
});

test('calculateDashboardFinancialMetrics separates negotiating, contracted, received, and pending values accurately', () => {
  const basePricing = (cash: number, profit: number, depositPaid?: number) => ({
    cashPricePix: cash,
    netProfitAtCashPrice: profit,
    debitPrice: cash,
    installments: [],
    ...(depositPaid !== undefined
      ? {
          paymentSummary: {
            depositEnabled: true,
            depositPercent: 50,
            depositAmount: depositPaid,
            depositStatus: 'pago' as const,
            remainingAmount: cash - depositPaid,
            remainingDebitPrice: cash - depositPaid,
            allowRemainingAfterInstallation: true,
            allowRemainingInstallments: true,
            remainingInstallments: [],
          },
        }
      : {}),
  });

  const sampleQuotes = [
    // Open negotiating quotes
    { status: 'Orçamento Enviado' as const, pricing: basePricing(3000, 900) },
    { status: 'Aguardando Confirmação' as const, pricing: basePricing(2000, 600) },
    // Contracted quote with auto paid deposit of 1500 out of 4000
    { status: 'Obra Fechada' as const, pricing: basePricing(4000, 1200, 1500) },
    // Contracted quote with explicit amountReceived overriding deposit
    {
      status: 'Obra Fechada' as const,
      amountReceived: 5200,
      pricing: basePricing(6000, 1800, 2000),
    },
    // Lost quote should be excluded from negotiating and contracted buckets
    { status: 'Perdido' as const, pricing: basePricing(9999, 4000) },
  ];

  assert.equal(resolveQuoteReceivedAmount(sampleQuotes[2]), 1500);
  assert.equal(resolveQuoteReceivedAmount(sampleQuotes[3]), 5200);

  const metrics = calculateDashboardFinancialMetrics(sampleQuotes);
  assert.equal(metrics.negotiatingValue, 5000);
  assert.equal(metrics.negotiatingProfit, 1500);
  assert.equal(metrics.negotiatingCount, 2);
  assert.equal(metrics.awaitingConfirmationCount, 1);

  assert.equal(metrics.contractedValue, 10000);
  assert.equal(metrics.contractedProfit, 3000);
  assert.equal(metrics.contractedCount, 2);
  assert.equal(metrics.receivedValue, 6700);
  assert.equal(metrics.pendingValue, 3300);
  assert.equal(metrics.pendingCount, 2);
  assert.equal(metrics.receivedValue + metrics.pendingValue, metrics.contractedValue);
});




