import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBarCutPlan,
  calculateQuoteFinancials,
  calculateReverseDiscount,
  findCompatibleLeftovers,
  isPremiumPartnerBrand,
  parseTechnicalBullets,
  resolveItemGalleryPhotos,
  resolveItemGlassBrand,
  validateCpfOrCnpj,
} from './calculations';
import {
  FIXED_SUPABASE_ANON_KEY,
  FIXED_SUPABASE_PROJECT_URL,
  extractProjectUrlFromSupabaseJwt,
} from '../services/supabaseClient';
import { filterCatalogProducts, filterGlassTypes } from './search';
import type {
  CatalogProduct,
  GlassType,
  InfinitePayRates,
  LeftoverStockItem,
  PartnerBrand,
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


