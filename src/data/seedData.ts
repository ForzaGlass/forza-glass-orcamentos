import type {
  CatalogProduct,
  FinishColor,
  ForzaSettings,
  GlassType,
  LeftoverStockItem,
  PartnerBrand,
  ProjectWarrantyItem,
  Quote,
} from '../types/forza';
import { calculateBarCutPlan, calculateItemFinancials, calculateQuoteFinancials } from '../utils/calculations';

export const DEFAULT_PROJECT_WARRANTIES: ProjectWarrantyItem[] = [
  {
    id: 'war-pintura',
    title: 'Pintura / Anodização',
    duration: 12,
    unit: 'Anos',
    description: '',
  },
  {
    id: 'war-instalacao',
    title: 'Instalação e Vedação',
    duration: 1,
    unit: 'Anos',
    description: '',
  },
  {
    id: 'war-acessorios',
    title: 'Acessórios / Roldanas',
    duration: 2,
    unit: 'Anos',
    description: '',
  },
];

export function createDefaultWarranties(): ProjectWarrantyItem[] {
  return DEFAULT_PROJECT_WARRANTIES.map((w) => ({ ...w }));
}

export const DEFAULT_INSTITUTIONAL_STORY =
  'A Forza Glass nasceu em 2015 como Serralheria Pai e Filho, mantendo o compromisso familiar de quem acompanha cada obra de perto.\n\nHoje unimos essa dedicação ao acabamento técnico de alto padrão, precisão em vidros temperados e parceria exclusiva com as marcas líderes do mercado.';

export const DEFAULT_SETTINGS: ForzaSettings = {
  companyName: 'Forza Glass',
  slogan: 'Seu Projeto, Nossa Missão',
  logoUrl: '',
  accessPin: '1234',
  whatsappTeam: '021 997139312',
  pixKey: '',
  pixHolder: '',
  hapticsEnabled: true,
  whatsappBusinessPreferred: true,
  instagramUrl: 'https://instagram.com/forzaglass',
  defaultValidityDays: 10,
  institutionalStory: DEFAULT_INSTITUTIONAL_STORY,
  artCost: 103,
  helperDailyRate: 180,
  fuelCost: 80,
  insumosPercent: 5,
  infinitePayRates: {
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
  },
};

export const DEFAULT_BRANDS: PartnerBrand[] = [
  {
    id: 'brand-olgacolor',
    name: 'Olgacolor',
    logoUrl: '',
    certificationSeal:
      'Sistema testado e aprovado conforme normas de resistência pelo Instituto Falcão Bauer',
  },
  {
    id: 'brand-ideia-glass',
    name: 'Ideia Glass',
    logoUrl: '',
    certificationSeal: 'Ferragens e roldanas de engenharia de precisão com 5 anos de garantia',
  },
  {
    id: 'brand-al-industria',
    name: 'AL Indústria',
    logoUrl: '',
    certificationSeal: 'Perfis extrudados em alumínio liga 6063 com pintura eletrostática certificada',
  },
  {
    id: 'brand-guardian',
    name: 'Guardian Glass',
    logoUrl: '',
    certificationSeal:
      'Vidro float e temperado de alta pureza ótica conforme normas ABNT NBR 14698 / Guardian Industries',
  },
  {
    id: 'brand-agc',
    name: 'AGC Vidros',
    logoUrl: '',
    certificationSeal:
      'Vidros e espelhos ecológicos sem cobre com certificação técnica internacional AGC',
  },
];

export const DEFAULT_PRODUCTS: CatalogProduct[] = [
  {
    id: 'prod-cortina-olga',
    name: 'Cortina de Vidro Sistema Europeu',
    category: 'Cortina de Vidro',
    brandId: 'brand-olgacolor',
    photoUrl: '/src/assets/images/product_cortina_vidro_1796148372907.jpg',
    technicalDifferentials:
      'Abertura total ou parcial dos painéis com giro de 90°, rolamentos blindados em aço inox, vedação acústica e bloqueio contra chuva e ventos fortes.',
    allow3m: true,
    cost3m: 265,
    allow6m: true,
    cost6m: 490,
    isRawUnpainted: false,
    isPremium: true,
  },
  {
    id: 'prod-box-elegance',
    name: 'Box Elegance Roldana Aparente',
    category: 'Box',
    brandId: 'brand-ideia-glass',
    photoUrl: '/src/assets/images/product_box_banheiro_1796148373054.jpg',
    technicalDifferentials:
      'Roldanas aparentes em latão cromado ou preto fosco de alta durabilidade, deslizamento macio sem trilho inferior saliente e vedação magnética.',
    allow3m: true,
    cost3m: 310,
    allow6m: false,
    cost6m: 0,
    isRawUnpainted: false,
    isPremium: true,
  },
  {
    id: 'prod-porta-pivotante',
    name: 'Porta Pivotante / Correr Linha Suprema',
    category: 'Porta',
    brandId: 'brand-al-industria',
    photoUrl: '/src/assets/images/product_porta_vidro_1796148373493.jpg',
    technicalDifferentials:
      'Perfil estrutural reforçado, dobradiça hidráulica ou pivô de piso em aço inoxidável 304, escovas de vedação dupla e fechadura multiponto.',
    allow3m: true,
    cost3m: 240,
    allow6m: true,
    cost6m: 440,
    isRawUnpainted: false,
    isPremium: false,
  },
  {
    id: 'prod-janela-gold',
    name: 'Janela de Correr 2 ou 4 Folhas',
    category: 'Janela',
    brandId: 'brand-al-industria',
    photoUrl: '/src/assets/images/product_janela_vidro_1796148374048.jpg',
    technicalDifferentials:
      'Trilhos com drenagem oculta, fecho concha de alto padrão, rolamentos reguláveis e estanqueidade superior para fachadas residenciais.',
    allow3m: true,
    cost3m: 195,
    allow6m: true,
    cost6m: 360,
    isRawUnpainted: false,
    isPremium: false,
  },
  {
    id: 'prod-box-f1',
    name: 'Box Frontal Linha F1',
    category: 'Box',
    brandId: 'brand-al-industria',
    photoUrl: '/src/assets/images/product_box_banheiro_1796148373054.jpg',
    technicalDifferentials:
      'Kit padrão F1 em alumínio anodizado ou pintura eletrostática, instalação prática e vedação eficiente.',
    allow3m: true,
    cost3m: 165,
    allow6m: false,
    cost6m: 0,
    isRawUnpainted: false,
    isPremium: false,
  },
  {
    id: 'prod-cortina-sem-rolamento',
    name: 'Kit Cortina de Vidro Sem Rolamento (Cru / Sem Pintura)',
    category: 'Cortina de Vidro',
    brandId: 'brand-al-industria',
    photoUrl: '/src/assets/images/product_cortina_vidro_1796148372907.jpg',
    technicalDifferentials:
      'Perfil em alumínio natural cru para pintura eletrostática personalizada, ideal para projetos sob medida.',
    allow3m: true,
    cost3m: 185,
    allow6m: true,
    cost6m: 340,
    isRawUnpainted: true,
    isPremium: false,
  },
];

export const DEFAULT_GLASS_TYPES: GlassType[] = [
  { id: 'glass-temp-8-inc', name: 'Vidro Temperado Incolor 8mm', thicknessMm: 8, pricePerM2: 245, brandId: null },
  { id: 'glass-guardian-8-inc', name: 'Vidro Temperado Guardian Incolor 8mm', thicknessMm: 8, pricePerM2: 268, brandId: 'brand-guardian' },
  { id: 'glass-agc-espelho-4', name: 'Espelho Prata Cristal 4mm', thicknessMm: 4, pricePerM2: 310, brandId: 'brand-agc' },
  { id: 'glass-temp-10-inc', name: 'Vidro Temperado Incolor 10mm', thicknessMm: 10, pricePerM2: 295, brandId: null },
  { id: 'glass-temp-8-fume', name: 'Vidro Temperado Fumê 8mm', thicknessMm: 8, pricePerM2: 285, brandId: null },
  { id: 'glass-temp-8-verde', name: 'Vidro Temperado Verde 8mm', thicknessMm: 8, pricePerM2: 275, brandId: null },
  { id: 'glass-lam-8-inc', name: 'Vidro Laminado Incolor 8mm (4+4)', thicknessMm: 8, pricePerM2: 390, brandId: null },
];

export const DEFAULT_FINISH_COLORS: FinishColor[] = [
  { id: 'col-preto', name: 'Preto Fosco', hexCode: '#18181B' },
  { id: 'col-branco', name: 'Branco', hexCode: '#F8FAFC' },
  { id: 'col-inox', name: 'Inox / Polido', hexCode: '#CBD5E1' },
  { id: 'col-bronze', name: 'Bronze 1002', hexCode: '#6B4F3B' },
  { id: 'col-champagne', name: 'Champagne', hexCode: '#C5B393' },
];

export const DEFAULT_LEFTOVERS: LeftoverStockItem[] = [
  {
    id: 'left-1',
    productId: 'prod-cortina-olga',
    productName: 'Cortina de Vidro Sistema Europeu',
    brandName: 'Olgacolor',
    colorName: 'Preto Fosco',
    lengthMeters: 2.8,
    sourceQuoteId: null,
    createdAt: '2026-11-20T14:00:00.000Z',
  },
  {
    id: 'left-2',
    productId: 'prod-porta-pivotante',
    productName: 'Porta Pivotante / Correr Linha Suprema',
    brandName: 'AL Indústria',
    colorName: 'Preto Fosco',
    lengthMeters: 1.95,
    sourceQuoteId: null,
    createdAt: '2026-11-24T10:30:00.000Z',
  },
];

function buildSampleQuotes(): Quote[] {
  const curtainConfig1 = {
    layout: 'l_shape' as const,
    lateralSide: 'left' as const,
    stackingPoint: 'left' as const,
    frontWidthMeters: 4.5,
    frontSheetCount: 7,
    leftWidthMeters: 2.0,
    leftSheetCount: 3,
    rightWidthMeters: 0,
    rightSheetCount: 1,
    heightMeters: 2.35,
  };
  const cutPlan1 = calculateBarCutPlan({
    widthMeters: 6.5,
    allow3m: true,
    cost3m: 265,
    allow6m: true,
    cost6m: 490,
  });
  const fin1 = calculateItemFinancials({
    widthMeters: 6.5,
    heightMeters: 2.35,
    sheetCount: 10,
    quantity: 1,
    glassPricePerM2: 295,
    extraMaterialCost: 0,
    cutPlan: cutPlan1,
    glassCurtainConfig: curtainConfig1,
  });
  const item1 = {
    id: 'q1-item-1',
    isCustom: false,
    productId: 'prod-cortina-olga',
    productName: 'Cortina de Vidro Sistema Europeu',
    category: 'Cortina de Vidro' as const,
    brandId: 'brand-olgacolor',
    brandName: 'Olgacolor',
    brandLogoUrl: '',
    brandCertificationSeal:
      'Sistema testado e aprovado conforme normas de resistência pelo Instituto Falcão Bauer',
    photoUrl: '/src/assets/images/product_cortina_vidro_1796148372907.jpg',
    technicalDifferentials:
      'Abertura total ou parcial dos painéis com giro de 90°, rolamentos blindados em aço inox, vedação acústica e bloqueio contra chuva e ventos fortes.',
    colorName: 'Preto Fosco',
    glassTypeId: 'glass-temp-10-inc',
    glassTypeName: 'Vidro Temperado Incolor 10mm',
    glassPricePerM2: 295,
    widthMeters: 6.5,
    heightMeters: 2.35,
    sheetCount: 10,
    billedSheetWidthMeters: fin1.glassMetrics.billedSheetWidthMeters,
    billedSheetHeightMeters: fin1.glassMetrics.billedSheetHeightMeters,
    billedAreaM2: fin1.glassMetrics.totalBilledAreaM2,
    glassAreaM2: fin1.glassMetrics.totalBilledAreaM2,
    curtainShape: 'L' as const,
    curtainSegments: [
      { label: 'Lateral Esquerda', widthMeters: 2.0, glassCount: 3 },
      { label: 'Frontal', widthMeters: 4.5, glassCount: 7 },
    ],
    glassCurtainConfig: curtainConfig1,
    quantity: 1,
    allow3m: true,
    cost3m: 265,
    allow6m: true,
    cost6m: 490,
    extraMaterialCost: 0,
    isPremium: true,
    reusedLeftoverId: null,
    cutPlan: cutPlan1,
    glassCost: fin1.glassCost,
    kitCost: fin1.kitCost,
    totalItemCost: fin1.totalItemCost,
  };
  const q1Calc = calculateQuoteFinancials({
    items: [item1],
    insumosPercent: 5,
    fuelCost: 80,
    helperDailyCount: 2,
    helperDailyRate: 180,
    includeArt: true,
    artCost: 103,
    profitMarginPercent: 32,
    infinitePayRates: DEFAULT_SETTINGS.infinitePayRates,
  });

  const cutPlan2 = calculateBarCutPlan({
    widthMeters: 1.6,
    allow3m: true,
    cost3m: 310,
    allow6m: false,
    cost6m: 0,
  });
  const fin2 = calculateItemFinancials({
    widthMeters: 1.6,
    heightMeters: 2.0,
    quantity: 2,
    glassPricePerM2: 245,
    extraMaterialCost: 0,
    cutPlan: cutPlan2,
  });
  const item2 = {
    id: 'q2-item-1',
    isCustom: false,
    productId: 'prod-box-elegance',
    productName: 'Box Elegance Roldana Aparente',
    category: 'Box' as const,
    brandId: 'brand-ideia-glass',
    brandName: 'Ideia Glass',
    brandLogoUrl: '',
    brandCertificationSeal:
      'Ferragens e roldanas de engenharia de precisão com 5 anos de garantia',
    photoUrl: '/src/assets/images/product_box_banheiro_1796148373054.jpg',
    technicalDifferentials:
      'Roldanas aparentes em latão cromado ou preto fosco de alta durabilidade, deslizamento macio sem trilho inferior saliente e vedação magnética.',
    colorName: 'Preto Fosco',
    glassTypeId: 'glass-temp-8-inc',
    glassTypeName: 'Vidro Temperado Incolor 8mm',
    glassPricePerM2: 245,
    widthMeters: 1.6,
    heightMeters: 2.0,
    quantity: 2,
    allow3m: true,
    cost3m: 310,
    allow6m: false,
    cost6m: 0,
    extraMaterialCost: 0,
    isPremium: true,
    reusedLeftoverId: null,
    cutPlan: cutPlan2,
    glassCost: fin2.glassCost,
    totalItemCost: fin2.totalItemCost,
  };
  const q2Calc = calculateQuoteFinancials({
    items: [item2],
    insumosPercent: 5,
    fuelCost: 80,
    helperDailyCount: 1,
    helperDailyRate: 180,
    includeArt: false,
    artCost: 103,
    profitMarginPercent: 35,
    infinitePayRates: DEFAULT_SETTINGS.infinitePayRates,
  });

  const cutPlan3 = calculateBarCutPlan({
    widthMeters: 2.8,
    allow3m: true,
    cost3m: 240,
    allow6m: true,
    cost6m: 440,
  });
  const fin3 = calculateItemFinancials({
    widthMeters: 2.8,
    heightMeters: 2.4,
    quantity: 1,
    glassPricePerM2: 285,
    extraMaterialCost: 0,
    cutPlan: cutPlan3,
  });
  const item3 = {
    id: 'q3-item-1',
    isCustom: false,
    productId: 'prod-porta-pivotante',
    productName: 'Porta Pivotante / Correr Linha Suprema',
    category: 'Porta' as const,
    brandId: 'brand-al-industria',
    brandName: 'AL Indústria',
    brandLogoUrl: '',
    brandCertificationSeal:
      'Perfis extrudados em alumínio liga 6063 com pintura eletrostática certificada',
    photoUrl: '/src/assets/images/product_porta_vidro_1796148373493.jpg',
    technicalDifferentials:
      'Perfil estrutural reforçado, dobradiça hidráulica ou pivô de piso em aço inoxidável 304, escovas de vedação dupla e fechadura multiponto.',
    colorName: 'Preto Fosco',
    glassTypeId: 'glass-temp-8-fume',
    glassTypeName: 'Vidro Temperado Fumê 8mm',
    glassPricePerM2: 285,
    widthMeters: 2.8,
    heightMeters: 2.4,
    quantity: 1,
    allow3m: true,
    cost3m: 240,
    allow6m: true,
    cost6m: 440,
    extraMaterialCost: 0,
    isPremium: false,
    reusedLeftoverId: null,
    cutPlan: cutPlan3,
    glassCost: fin3.glassCost,
    totalItemCost: fin3.totalItemCost,
  };
  const q3Calc = calculateQuoteFinancials({
    items: [item3],
    insumosPercent: 5,
    fuelCost: 80,
    helperDailyCount: 1,
    helperDailyRate: 180,
    includeArt: false,
    artCost: 103,
    profitMarginPercent: 30,
    infinitePayRates: DEFAULT_SETTINGS.infinitePayRates,
  });

  return [
    {
      id: 'quote-1001',
      publicToken: 'fg-varanda-barra-1001',
      quoteNumber: 'FG-2026-001',
      status: 'Orçamento Enviado',
      clientName: 'Marcelo & Renata Vasconcelos',
      clientPhone: '(21) 99842-1180',
      clientAddress: 'Av. Lúcio Costa, 4200 - Apt 802, Barra da Tijuca, RJ',
      clientDocument: '',
      visitDatetime: '2026-12-02T10:00',
      validityDays: 10,
      validUntil: '2026-12-11',
      notes: 'Varanda gourmet frente mar. Necessária ART de envidraçamento de sacada para condomínio.',
      items: [item1],
      warranties: createDefaultWarranties(),
      internalCosts: q1Calc.internalCosts,
      pricing: q1Calc.pricing,
      stockCommitted: false,
      approvedAt: null,
      createdAt: '2026-11-30T14:20:00.000Z',
      updatedAt: '2026-11-30T14:20:00.000Z',
    },
    {
      id: 'quote-1002',
      publicToken: 'fg-suites-icarai-1002',
      quoteNumber: 'FG-2026-002',
      status: 'Visita Agendada',
      clientName: 'Arq. Camila Nogueira (Residência Icaraí)',
      clientPhone: '(21) 98711-5540',
      clientAddress: 'Rua Mariz e Barros, 198 - Icaraí, Niterói, RJ',
      clientDocument: '',
      visitDatetime: '2026-12-03T14:30',
      validityDays: 10,
      validUntil: '2026-12-12',
      notes: 'Medição fina de 2 suítes após conclusão do revestimento.',
      items: [item2],
      warranties: createDefaultWarranties(),
      internalCosts: q2Calc.internalCosts,
      pricing: q2Calc.pricing,
      stockCommitted: false,
      approvedAt: null,
      createdAt: '2026-12-01T09:10:00.000Z',
      updatedAt: '2026-12-01T09:10:00.000Z',
    },
    {
      id: 'quote-1003',
      publicToken: 'fg-acesso-recreio-1003',
      quoteNumber: 'FG-2026-003',
      status: 'Em Negociação',
      clientName: 'Condomínio Parque das Palmeiras',
      clientPhone: '(21) 97650-3321',
      clientAddress: 'Rua Silvia Pozzano, 910 - Recreio dos Bandeirantes, RJ',
      clientDocument: '',
      visitDatetime: '2026-11-28T09:30',
      validityDays: 10,
      validUntil: '2026-12-09',
      notes: 'Porta de acesso social com vidro fumê 8mm.',
      items: [item3],
      warranties: createDefaultWarranties(),
      internalCosts: q3Calc.internalCosts,
      pricing: q3Calc.pricing,
      stockCommitted: false,
      approvedAt: null,
      createdAt: '2026-11-28T16:00:00.000Z',
      updatedAt: '2026-11-29T11:15:00.000Z',
    },
  ];
}

export const DEFAULT_QUOTES: Quote[] = buildSampleQuotes();
