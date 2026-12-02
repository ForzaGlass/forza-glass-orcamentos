export type QuoteStatus =
  | 'Visita Agendada'
  | 'Orçamento Enviado'
  | 'Em Negociação'
  | 'Aguardando Confirmação'
  | 'Obra Fechada'
  | 'Perdido';

export const QUOTE_STATUSES: QuoteStatus[] = [
  'Visita Agendada',
  'Orçamento Enviado',
  'Em Negociação',
  'Aguardando Confirmação',
  'Obra Fechada',
  'Perdido',
];

export type ProductCategory =
  | 'Cortina de Vidro'
  | 'Box'
  | 'Porta'
  | 'Janela'
  | 'Outro';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Cortina de Vidro',
  'Box',
  'Porta',
  'Janela',
  'Outro',
];

export type CurtainShape = 'reta' | 'L' | 'U';

export interface CurtainSegment {
  label: string;
  widthMeters: number;
  glassCount: number;
}

export interface WarrantyEntry {
  id: string;
  title: string;
  duration: number;
  unit: 'Meses' | 'Anos';
  description?: string;
}

export interface InfinitePayRates {
  debit: number;
  credit1x: number;
  installments: Record<number, number>;
}

export interface ForzaSettings {
  companyName: string;
  slogan: string;
  logoUrl: string;
  accessPin: string;
  whatsappTeam: string;
  instagramUrl: string;
  defaultValidityDays: number;
  institutionalStory: string;
  artCost: number;
  helperDailyRate: number;
  fuelCost: number;
  insumosPercent: number;
  infinitePayRates: InfinitePayRates;
}

export interface PartnerBrand {
  id: string;
  name: string;
  logoUrl: string;
  certificationSeal: string;
}

export interface CatalogProduct {
  id: string;
  name: string;
  category: ProductCategory;
  brandId: string | null;
  photoUrl: string;
  detailPhotos?: string[];
  technicalDifferentials: string;
  allow3m: boolean;
  cost3m: number;
  allow6m: boolean;
  cost6m: number;
  isRawUnpainted?: boolean;
  isPremium?: boolean;
}

export interface GlassType {
  id: string;
  name: string;
  thicknessMm: number;
  pricePerM2: number;
  brandId?: string | null;
}

export interface FinishColor {
  id: string;
  name: string;
  hexCode: string;
}

export interface LeftoverStockItem {
  id: string;
  productId: string | null;
  productName: string;
  brandName: string;
  colorName: string;
  lengthMeters: number;
  sourceQuoteId?: string | null;
  createdAt: string;
}

export interface BarCutPlan {
  widthMeters: number;
  reusedLeftoverId: string | null;
  reusedLeftoverLength: number;
  reusedLeftoverSavings: number;
  bars6mCount: number;
  bars3mCount: number;
  totalNewBarsMeters: number;
  totalProvidedMeters: number;
  newBarsCost: number;
  newLeftoverMeters: number;
  summaryText: string;
}

export interface QuoteItem {
  id: string;
  isCustom: boolean;
  productId: string | null;
  productName: string;
  category: ProductCategory;
  brandId: string | null;
  brandName: string;
  brandLogoUrl: string;
  brandCertificationSeal: string;
  photoUrl: string;
  detailPhotos?: string[];
  technicalDifferentials: string;
  colorName: string;
  glassTypeId: string | null;
  glassTypeName: string;
  glassPricePerM2: number;
  glassBrandId?: string | null;
  glassBrandName?: string;
  glassBrandLogoUrl?: string;
  glassBrandCertificationSeal?: string;
  widthMeters: number;
  heightMeters: number;
  quantity: number;
  curtainShape?: CurtainShape;
  curtainSegments?: CurtainSegment[];
  glassAreaM2?: number;
  allow3m: boolean;
  cost3m: number;
  allow6m: boolean;
  cost6m: number;
  extraMaterialCost: number;
  isRawUnpainted?: boolean;
  isPremium?: boolean;
  reusedLeftoverId: string | null;
  cutPlan: BarCutPlan;
  glassCost: number;
  totalItemCost: number;
}

export interface InstallmentOption {
  installments: number;
  feePercent: number;
  totalPrice: number;
  installmentValue: number;
}

export interface QuoteInternalCosts {
  materialsCost: number;
  insumosPercent: number;
  insumosCost: number;
  fuelCost: number;
  helperDailyCount: number;
  helperDailyRate: number;
  helperTotalCost: number;
  includeArt: boolean;
  artCost: number;
  outsourcedPaintingCost?: number;
  totalInternalCost: number;
  profitMarginPercent: number;
  warranties?: WarrantyEntry[];
}

export interface QuotePricing {
  cashPricePix: number;
  netProfitAtCashPrice: number;
  debitPrice: number;
  installments: InstallmentOption[];
}

export interface Quote {
  id: string;
  publicToken: string;
  quoteNumber: string;
  status: QuoteStatus;
  clientName: string;
  clientPhone: string;
  clientAddress: string;
  clientDocument: string;
  visitDatetime: string;
  validityDays: number;
  validUntil: string;
  notes: string;
  items: QuoteItem[];
  internalCosts: QuoteInternalCosts;
  pricing: QuotePricing;
  warranties?: WarrantyEntry[];
  stockCommitted: boolean;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}
