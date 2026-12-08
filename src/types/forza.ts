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

export type ProjectExecutionStage =
  | 'conferencia_tecnica'
  | 'producao_certificada'
  | 'instalacao'
  | 'vistoria_cliente'
  | 'concluido';

export const PROJECT_EXECUTION_STAGES: {
  id: ProjectExecutionStage;
  stepNumber: number;
  label: string;
  shortLabel: string;
  clientHeadline: string;
}[] = [
  {
    id: 'conferencia_tecnica',
    stepNumber: 2,
    label: 'Etapa 2 · Conferência Técnica',
    shortLabel: 'Conferência Técnica',
    clientHeadline: 'Proposta Aprovada — Conferência Técnica em Andamento',
  },
  {
    id: 'producao_certificada',
    stepNumber: 3,
    label: 'Etapa 3 · Produção Certificada',
    shortLabel: 'Produção Certificada',
    clientHeadline: 'Pedido Confirmado — Em Produção Certificada',
  },
  {
    id: 'instalacao',
    stepNumber: 4,
    label: 'Etapa 4 · Instalação em Obra',
    shortLabel: 'Instalação em Obra',
    clientHeadline: 'Equipe em Campo — Instalação em Andamento',
  },
  {
    id: 'vistoria_cliente',
    stepNumber: 5,
    label: 'Etapa 5 · Vistoria com o Cliente',
    shortLabel: 'Vistoria com o Cliente',
    clientHeadline: 'Instalação Concluída — Vistoria com o Cliente',
  },
  {
    id: 'concluido',
    stepNumber: 5,
    label: 'Concluído · Garantia Oficial Ativa',
    shortLabel: 'Obra Concluída',
    clientHeadline: 'Obra Entregue — Vistoria Aprovada & Garantia Ativa',
  },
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

export interface InfinitePayRates {
  debit: number;
  credit1x: number;
  installments: Record<number, number>; // 2..12 -> fee %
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
  pixKey?: string;
  pixHolder?: string;
  hapticsEnabled?: boolean;
  whatsappBusinessPreferred?: boolean;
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
  videoUrl?: string;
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

export type GlassCurtainLayout = 'straight' | 'l_shape' | 'u_shape';
export type GlassCurtainLateralSide = 'left' | 'right';
export type GlassCurtainStackingPoint = 'left' | 'right' | 'both';

export type CurtainShape = 'reta' | 'L' | 'U';

export interface CurtainSegment {
  label: string;
  widthMeters: number;
  glassCount: number;
}

export interface GlassCurtainConfig {
  layout: GlassCurtainLayout;
  lateralSide: GlassCurtainLateralSide;
  stackingPoint: GlassCurtainStackingPoint;
  frontWidthMeters: number;
  frontSheetCount: number;
  leftWidthMeters: number;
  leftSheetCount: number;
  rightWidthMeters: number;
  rightSheetCount: number;
  heightMeters: number;
}

export type DoorMaterialType = 'aluminio' | 'vidro';
export type DoorOpeningSystem = 'dobradicas' | 'deslizante';

export interface DoorSpec {
  material: DoorMaterialType;
  openingSystem: DoorOpeningSystem;
  hasGlassDetail?: boolean;
  glassDetailWidthMeters?: number;
  glassDetailHeightMeters?: number;
  glassDetailSheetCount?: number;
  glassDetailCost?: number;
}

export type ClientFeedbackCategory = 'elogio' | 'sugestao' | 'duvida';

export interface ClientFeedback {
  id: string;
  category: ClientFeedbackCategory;
  rating: number;
  authorName: string;
  message: string;
  createdAt: string;
  readByAdmin?: boolean;
}

export interface AccessoryCostItem {
  id: string;
  name: string;
  cost: number;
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
  videoUrl?: string;
  technicalDifferentials: string;
  colorName: string;
  glassTypeId: string | null;
  glassTypeName: string;
  glassThicknessMm?: number | null;
  glassPricePerM2: number;
  manualGlassCost?: number | null; // optional fixed R$ cost for glass detail (e.g. aluminum door visor)
  doorSpec?: DoorSpec | null;
  floorLevel?: number | null;
  glassBrandId?: string | null;
  glassBrandName?: string;
  glassBrandLogoUrl?: string;
  glassBrandCertificationSeal?: string;
  widthMeters: number;
  heightMeters: number;
  sheetCount?: number;
  billedSheetWidthMeters?: number;
  billedSheetHeightMeters?: number;
  billedAreaM2?: number;
  glassAreaM2?: number;
  curtainShape?: CurtainShape;
  curtainSegments?: CurtainSegment[];
  glassCurtainConfig?: GlassCurtainConfig | null;
  quantity: number;
  allow3m: boolean;
  cost3m: number;
  allow6m: boolean;
  cost6m: number;
  manualKitCost?: number | null; // optional per-item kit / total aluminum price override
  extraMaterialCost: number; // optional manual accessory/kit override
  accessoryItems?: AccessoryCostItem[]; // internal per-accessory cost breakdown
  manualTotalCost?: number | null;
  laborCost?: number; // optional individual own labor cost for this item
  outsourcedLaborCost?: number; // optional third-party installer cost for this item
  environmentLabel?: string; // optional location/room label (e.g. Suíte Casal, Sacada)
  isRawUnpainted?: boolean;
  isPremium?: boolean;
  reusedLeftoverId: string | null;
  cutPlan: BarCutPlan;
  glassCost: number;
  kitCost?: number;
  totalItemCost: number;
}

export interface InstallmentOption {
  installments: number; // 1..12
  feePercent: number;
  totalPrice: number;
  installmentValue: number;
}

export type ProfitSimulatorMode = 'percent' | 'fixed';

export type DepositMode = 'percent' | 'fixed';
export type DepositStatus = 'a_pagar' | 'pago';

export interface QuotePaymentTerms {
  depositEnabled: boolean;
  depositMode: DepositMode;
  depositValue: number;
  depositStatus: DepositStatus;
  depositPaidDate?: string;
  allowRemainingInstallments: boolean;
  allowRemainingAfterInstallation: boolean;
}

export interface PaymentTermsSummary {
  depositEnabled: boolean;
  depositStatus: DepositStatus;
  depositAmount: number;
  depositPercent: number;
  remainingAmount: number;
  remainingDebitPrice: number;
  remainingInstallments: InstallmentOption[];
  allowRemainingInstallments: boolean;
  allowRemainingAfterInstallation: boolean;
  depositPaidDate?: string;
}

export type WarrantyUnit = 'Meses' | 'Anos';

export interface WarrantyEntry {
  id: string;
  title: string;
  duration: number;
  unit: WarrantyUnit;
  description?: string;
}

export type ProjectWarrantyItem = WarrantyEntry;

export interface QuoteInternalCosts {
  glassTotalCost?: number;
  kitTotalCost?: number;
  totalBilledAreaM2?: number;
  itemsLaborCost?: number;
  itemsOutsourcedLaborCost?: number;
  generalLaborCost?: number;
  ownLaborTotalCost?: number;
  laborInstallationCost?: number;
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
  profitMode?: ProfitSimulatorMode;
  profitMarginPercent: number;
  profitFixedValue?: number;
  warranties?: WarrantyEntry[];
}

export interface QuotePricing {
  cashPricePix: number;
  netProfitAtCashPrice: number;
  debitPrice: number;
  installments: InstallmentOption[];
  paymentSummary?: PaymentTermsSummary;
}

export interface ClientRecord {
  id: string;
  name: string;
  document: string;
  phone: string;
  cep: string;
  address: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Quote {
  id: string;
  publicToken: string;
  quoteNumber: string;
  status: QuoteStatus;
  clientName: string;
  clientPhone: string;
  clientZipCode?: string;
  clientAddress: string;
  clientDocument: string;
  visitDatetime: string;
  executionDeadline?: string;
  validityDays: number;
  validUntil: string;
  notes: string;
  items: QuoteItem[];
  warranties?: ProjectWarrantyItem[];
  paymentTerms?: QuotePaymentTerms;
  internalCosts: QuoteInternalCosts;
  pricing: QuotePricing;
  stockCommitted: boolean;
  approvedAt: string | null;
  approvalCode?: string | null;
  executionStage?: ProjectExecutionStage;
  showItemPricesToClient?: boolean;
  groupIdenticalProductsInProposal?: boolean;
  source?: 'admin' | 'client_self_registration';
  propertyType?: 'casa' | 'predio';
  floorLevel?: number | null;
  interestedItems?: string[];
  preferredVisitPeriod?: string;
  needsTechnicalVisit?: boolean;
  hasApproximateMeasures?: boolean;
  approximateMeasuresText?: string;
  assignedTo?: string;
  nextContactAt?: string;
  nextActionLabel?: string;
  amountReceived?: number;
  leadPhotos?: string[];
  clientFeedbacks?: ClientFeedback[];
  createdAt: string;
  updatedAt: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}
