import {
  DEFAULT_BRANDS,
  DEFAULT_FINISH_COLORS,
  DEFAULT_GLASS_TYPES,
  DEFAULT_LEFTOVERS,
  DEFAULT_PRODUCTS,
  DEFAULT_QUOTES,
  DEFAULT_SETTINGS,
} from '../data/seedData';
import type {
  CatalogProduct,
  ClientFeedback,
  ClientRecord,
  FinishColor,
  ForzaSettings,
  GlassType,
  LeftoverStockItem,
  PartnerBrand,
  ProjectExecutionStage,
  Quote,
  QuotePaymentTerms,
  QuoteStatus,
} from '../types/forza';
import {
  isPremiumPartnerBrand,
  mergeClientsWithQuotes,
  mergeEssentialFinishColors,
  upsertClientRecordFromQuote,
} from '../utils/calculations';
import { getSupabaseClient } from './supabaseClient';

export interface ForzaDatabaseState {
  settings: ForzaSettings;
  brands: PartnerBrand[];
  products: CatalogProduct[];
  glassTypes: GlassType[];
  finishColors: FinishColor[];
  leftovers: LeftoverStockItem[];
  quotes: Quote[];
  clients: ClientRecord[];
}

const LOCAL_DB_KEY = 'forza_glass_db_v1';
const PENDING_SYNC_KEY = 'forza_glass_pending_sync_v1';
const ESSENTIAL_COLORS_SEEDED_KEY = 'forza_essential_colors_seeded_v1';
let clientsTableAvailable = true;
let quotesWarrantiesSupported = true;
let settingsPixColumnsSupported = true;

interface PendingSyncQueue {
  quoteIds: string[];
  deletedQuoteIds: string[];
  leftoverIds: string[];
  deletedLeftoverIds: string[];
  clientIds: string[];
  deletedClientIds: string[];
  settingsDirty: boolean;
}

const EMPTY_PENDING_SYNC: PendingSyncQueue = {
  quoteIds: [],
  deletedQuoteIds: [],
  leftoverIds: [],
  deletedLeftoverIds: [],
  clientIds: [],
  deletedClientIds: [],
  settingsDirty: false,
};

function readPendingSync(): PendingSyncQueue {
  try {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(PENDING_SYNC_KEY)
        : null;
    if (!raw) return { ...EMPTY_PENDING_SYNC };
    const parsed = JSON.parse(raw) as Partial<PendingSyncQueue>;
    return {
      quoteIds: Array.isArray(parsed.quoteIds) ? parsed.quoteIds : [],
      deletedQuoteIds: Array.isArray(parsed.deletedQuoteIds)
        ? parsed.deletedQuoteIds
        : [],
      leftoverIds: Array.isArray(parsed.leftoverIds) ? parsed.leftoverIds : [],
      deletedLeftoverIds: Array.isArray(parsed.deletedLeftoverIds)
        ? parsed.deletedLeftoverIds
        : [],
      clientIds: Array.isArray(parsed.clientIds) ? parsed.clientIds : [],
      deletedClientIds: Array.isArray(parsed.deletedClientIds)
        ? parsed.deletedClientIds
        : [],
      settingsDirty: Boolean(parsed.settingsDirty),
    };
  } catch {
    return { ...EMPTY_PENDING_SYNC };
  }
}

function writePendingSync(queue: PendingSyncQueue): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(queue));
    }
  } catch {
    // ignore
  }
}

function recordPendingSync(mutator: (q: PendingSyncQueue) => PendingSyncQueue): void {
  writePendingSync(mutator(readPendingSync()));
}

function isOfflineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function hasSeededEssentialColors(): boolean {
  try {
    return (
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(ESSENTIAL_COLORS_SEEDED_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function markSeededEssentialColors(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ESSENTIAL_COLORS_SEEDED_KEY, '1');
    }
  } catch {
    // ignore
  }
}

function readLocalState(): ForzaDatabaseState {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ForzaDatabaseState>;
      return {
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
          infinitePayRates: {
            ...DEFAULT_SETTINGS.infinitePayRates,
            ...(parsed.settings?.infinitePayRates ?? {}),
            installments: {
              ...DEFAULT_SETTINGS.infinitePayRates.installments,
              ...(parsed.settings?.infinitePayRates?.installments ?? {}),
            },
          },
        },
        brands: parsed.brands ?? DEFAULT_BRANDS,
        products: (parsed.products ?? DEFAULT_PRODUCTS).map((p) => {
          const cleanDetails = Array.isArray(p.detailPhotos)
            ? p.detailPhotos.filter(Boolean).slice(0, 2)
            : [];
          if (p.isPremium !== undefined) {
            return { ...p, detailPhotos: cleanDetails };
          }
          const br = (parsed.brands ?? DEFAULT_BRANDS).find(
            (b) => b.id === p.brandId
          );
          return {
            ...p,
            detailPhotos: cleanDetails,
            isPremium: isPremiumPartnerBrand(br?.name),
          };
        }),
        glassTypes: (parsed.glassTypes ?? DEFAULT_GLASS_TYPES).map((g) => {
          if (g.brandId !== undefined) return g;
          const defMatch = DEFAULT_GLASS_TYPES.find((dg) => dg.id === g.id);
          return { ...g, brandId: defMatch?.brandId ?? null };
        }),
        finishColors: mergeEssentialFinishColors(
          parsed.finishColors ?? DEFAULT_FINISH_COLORS,
          !hasSeededEssentialColors()
        ).merged,
        leftovers: parsed.leftovers ?? DEFAULT_LEFTOVERS,
        quotes: (parsed.quotes ?? DEFAULT_QUOTES).map((q) => ({
          ...q,
          items: (q.items ?? []).map((item) =>
            item.isPremium !== undefined
              ? item
              : { ...item, isPremium: isPremiumPartnerBrand(item.brandName) }
          ),
        })),
        clients: mergeClientsWithQuotes(
          parsed.clients ?? [],
          parsed.quotes ?? DEFAULT_QUOTES
        ),
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  const initial: ForzaDatabaseState = {
    settings: DEFAULT_SETTINGS,
    brands: DEFAULT_BRANDS,
    products: DEFAULT_PRODUCTS,
    glassTypes: DEFAULT_GLASS_TYPES,
    finishColors: DEFAULT_FINISH_COLORS,
    leftovers: DEFAULT_LEFTOVERS,
    quotes: DEFAULT_QUOTES,
    clients: mergeClientsWithQuotes([], DEFAULT_QUOTES),
  };
  writeLocalState(initial);
  return initial;
}

function writeLocalState(state: ForzaDatabaseState): void {
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadAllForzaData(): Promise<{
  data: ForzaDatabaseState;
  source: 'supabase' | 'local';
}> {
  const local = readLocalState();
  const client = getSupabaseClient();
  if (!client || isOfflineNow()) {
    return { data: local, source: 'local' };
  }

  await flushPendingOfflineSync();

  try {
    const [
      settingsRes,
      brandsRes,
      productsRes,
      glassesRes,
      colorsRes,
      leftoversRes,
      quotesRes,
      clientsRes,
    ] = await Promise.all([
      client.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      client.from('partner_brands').select('*').order('name'),
      client.from('catalog_products').select('*').order('name'),
      client.from('glass_types').select('*').order('thickness_mm'),
      client.from('finish_colors').select('*').order('name'),
      client.from('leftover_stock').select('*').order('created_at', { ascending: false }),
      client.from('quotes').select('*').order('created_at', { ascending: false }),
      clientsTableAvailable
        ? client.from('clients').select('*').order('updated_at', { ascending: false })
        : Promise.resolve({ data: null, error: { message: 'clients table unavailable' } }),
    ]);

    if (clientsRes.error) {
      const msg = (clientsRes.error.message || '').toLowerCase();
      const code = 'code' in clientsRes.error ? String(clientsRes.error.code || '') : '';
      if (
        code === 'PGRST205' ||
        code === '42P01' ||
        msg.includes('clients') ||
        msg.includes('could not find the table')
      ) {
        clientsTableAvailable = false;
      }
    }

    if (
      settingsRes.error ||
      brandsRes.error ||
      productsRes.error ||
      glassesRes.error ||
      colorsRes.error ||
      leftoversRes.error ||
      quotesRes.error
    ) {
      return { data: local, source: 'local' };
    }

    const sRow = settingsRes.data;
    const settings: ForzaSettings = sRow
      ? {
          companyName: sRow.company_name ?? DEFAULT_SETTINGS.companyName,
          slogan: sRow.slogan ?? DEFAULT_SETTINGS.slogan,
          logoUrl: sRow.logo_url ?? '',
          accessPin: sRow.access_pin ?? DEFAULT_SETTINGS.accessPin,
          whatsappTeam: sRow.whatsapp_team ?? DEFAULT_SETTINGS.whatsappTeam,
          instagramUrl: sRow.instagram_url ?? DEFAULT_SETTINGS.instagramUrl,
          defaultValidityDays:
            Number(sRow.default_validity_days) || DEFAULT_SETTINGS.defaultValidityDays,
          institutionalStory:
            sRow.institutional_story || DEFAULT_SETTINGS.institutionalStory,
          artCost: Number(sRow.art_cost ?? DEFAULT_SETTINGS.artCost),
          helperDailyRate: Number(
            sRow.helper_daily_rate ?? DEFAULT_SETTINGS.helperDailyRate
          ),
          fuelCost: Number(sRow.fuel_cost ?? DEFAULT_SETTINGS.fuelCost),
          insumosPercent: Number(
            sRow.insumos_percent ?? DEFAULT_SETTINGS.insumosPercent
          ),
          infinitePayRates:
            sRow.infinite_pay_rates &&
            Object.keys(sRow.infinite_pay_rates).length > 0
              ? {
                  ...DEFAULT_SETTINGS.infinitePayRates,
                  ...sRow.infinite_pay_rates,
                  installments: {
                    ...DEFAULT_SETTINGS.infinitePayRates.installments,
                    ...(sRow.infinite_pay_rates.installments ?? {}),
                  },
                }
              : DEFAULT_SETTINGS.infinitePayRates,
          pixKey:
            sRow.pix_key ||
            (typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
              ?.pixKey === 'string'
              ? String((sRow.infinite_pay_rates as Record<string, unknown>).pixKey)
              : local.settings.pixKey ?? ''),
          pixHolder:
            sRow.pix_holder ||
            (typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
              ?.pixHolder === 'string'
              ? String((sRow.infinite_pay_rates as Record<string, unknown>).pixHolder)
              : local.settings.pixHolder ?? ''),
          hapticsEnabled:
            typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
              ?.hapticsEnabled === 'boolean'
              ? Boolean(
                  (sRow.infinite_pay_rates as Record<string, unknown>).hapticsEnabled
                )
              : local.settings.hapticsEnabled ?? true,
          whatsappBusinessPreferred:
            typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
              ?.whatsappBusinessPreferred === 'boolean'
              ? Boolean(
                  (sRow.infinite_pay_rates as Record<string, unknown>)
                    .whatsappBusinessPreferred
                )
              : local.settings.whatsappBusinessPreferred ?? true,
        }
      : local.settings;

    const brands: PartnerBrand[] =
      brandsRes.data && brandsRes.data.length > 0
        ? brandsRes.data.map((r) => ({
            id: r.id,
            name: r.name,
            logoUrl: r.logo_url ?? '',
            certificationSeal: r.certification_seal ?? '',
          }))
        : local.brands;

    const products: CatalogProduct[] =
      productsRes.data && productsRes.data.length > 0
        ? productsRes.data.map((r) => {
            const linkedBrand = brands.find((b) => b.id === r.brand_id);
            const autoPremium = isPremiumPartnerBrand(linkedBrand?.name);
            return {
              id: r.id,
              name: r.name,
              category: r.category,
              brandId: r.brand_id ?? null,
              photoUrl: r.photo_url ?? '',
              detailPhotos: Array.isArray(r.detail_photos)
                ? r.detail_photos.filter(Boolean).slice(0, 2)
                : [],
              videoUrl: r.video_url ?? '',
              technicalDifferentials: r.technical_differentials ?? '',
              allow3m: Boolean(r.allow_3m),
              cost3m: Number(r.cost_3m ?? 0),
              allow6m: Boolean(r.allow_6m),
              cost6m: Number(r.cost_6m ?? 0),
              isRawUnpainted: Boolean(r.is_raw_unpainted),
              isPremium:
                r.is_premium !== undefined && r.is_premium !== null
                  ? Boolean(r.is_premium)
                  : autoPremium,
            };
          })
        : local.products;

    const glassTypes: GlassType[] =
      glassesRes.data && glassesRes.data.length > 0
        ? glassesRes.data.map((r) => ({
            id: r.id,
            name: r.name,
            thicknessMm: Number(r.thickness_mm ?? 8),
            pricePerM2: Number(r.price_per_m2 ?? 0),
            brandId: r.brand_id ?? null,
          }))
        : local.glassTypes;

    const rawColors: FinishColor[] =
      colorsRes.data && colorsRes.data.length > 0
        ? colorsRes.data.map((r) => ({
            id: r.id,
            name: r.name,
            hexCode: r.hex_code ?? '#111827',
          }))
        : local.finishColors;

    const alreadySeededEssential = hasSeededEssentialColors();
    const { merged: finishColors, missingToSeed } = mergeEssentialFinishColors(
      rawColors,
      !alreadySeededEssential
    );
    if (missingToSeed.length > 0) {
      try {
        await client.from('finish_colors').upsert(
          missingToSeed.map((c) => ({
            id: c.id,
            name: c.name,
            hex_code: c.hexCode,
          }))
        );
        markSeededEssentialColors();
      } catch {
        // ignore network errors; merged colors remain available in UI
      }
    } else if (!alreadySeededEssential) {
      markSeededEssentialColors();
    }

    const leftovers: LeftoverStockItem[] = (leftoversRes.data ?? []).map((r) => ({
      id: r.id,
      productId: r.product_id ?? null,
      productName: r.product_name,
      brandName: r.brand_name ?? '',
      colorName: r.color_name,
      lengthMeters: Number(r.length_meters ?? 0),
      sourceQuoteId: r.source_quote_id ?? null,
      createdAt: r.created_at ?? new Date().toISOString(),
    }));

    const quotes: Quote[] = (quotesRes.data ?? []).map((r) => {
      const pricingExtra = (r.pricing ?? {}) as Record<string, unknown>;
      return {
        id: r.id,
        publicToken: r.public_token,
        quoteNumber: r.quote_number,
        status: r.status as QuoteStatus,
        clientName: r.client_name,
        clientPhone: r.client_phone ?? '',
        clientZipCode:
          r.client_zip_code ||
          (typeof pricingExtra.projectClientZipCode === 'string'
            ? pricingExtra.projectClientZipCode
            : ''),
        clientAddress: r.client_address ?? '',
        clientDocument: r.client_document ?? '',
        visitDatetime: r.visit_datetime ?? '',
        executionDeadline:
          r.execution_deadline ||
          (typeof pricingExtra.projectExecutionDeadline === 'string'
            ? pricingExtra.projectExecutionDeadline
            : ''),
        validityDays: Number(r.validity_days ?? 10),
        validUntil: r.valid_until ?? '',
        notes: r.notes ?? '',
        items: Array.isArray(r.items) ? r.items : [],
        warranties: Array.isArray(r.warranties)
          ? r.warranties
          : Array.isArray(pricingExtra.projectWarranties)
          ? (pricingExtra.projectWarranties as Quote['warranties'])
          : undefined,
        paymentTerms:
          (r.payment_terms && Object.keys(r.payment_terms).length > 0
            ? (r.payment_terms as QuotePaymentTerms)
            : (pricingExtra.projectPaymentTerms as QuotePaymentTerms | undefined)) ??
          undefined,
        internalCosts: r.internal_costs ?? local.quotes[0]?.internalCosts,
        pricing: r.pricing ?? local.quotes[0]?.pricing,
        stockCommitted: Boolean(r.stock_committed),
        approvedAt: r.approved_at ?? null,
        approvalCode:
          r.approval_code ||
          (typeof pricingExtra.projectApprovalCode === 'string'
            ? pricingExtra.projectApprovalCode
            : null),
        executionStage:
          (typeof pricingExtra.projectExecutionStage === 'string'
            ? (pricingExtra.projectExecutionStage as ProjectExecutionStage)
            : undefined),
        showItemPricesToClient:
          typeof pricingExtra.projectShowItemPricesToClient === 'boolean'
            ? Boolean(pricingExtra.projectShowItemPricesToClient)
            : false,
        groupIdenticalProductsInProposal:
          typeof pricingExtra.projectGroupIdenticalProducts === 'boolean'
            ? Boolean(pricingExtra.projectGroupIdenticalProducts)
            : true,
        source:
          pricingExtra.projectSource === 'client_self_registration'
            ? 'client_self_registration'
            : 'admin',
        propertyType:
          pricingExtra.projectPropertyType === 'predio'
            ? 'predio'
            : pricingExtra.projectPropertyType === 'casa'
            ? 'casa'
            : undefined,
        floorLevel:
          typeof pricingExtra.projectFloorLevel === 'number'
            ? pricingExtra.projectFloorLevel
            : pricingExtra.projectFloorLevel === null
            ? null
            : undefined,
        interestedItems: Array.isArray(pricingExtra.projectInterestedItems)
          ? (pricingExtra.projectInterestedItems as string[]).filter(
              (s) => typeof s === 'string'
            )
          : undefined,
        preferredVisitPeriod:
          typeof pricingExtra.projectPreferredVisitPeriod === 'string'
            ? pricingExtra.projectPreferredVisitPeriod
            : undefined,
        needsTechnicalVisit:
          typeof pricingExtra.projectNeedsTechnicalVisit === 'boolean'
            ? Boolean(pricingExtra.projectNeedsTechnicalVisit)
            : undefined,
        hasApproximateMeasures:
          typeof pricingExtra.projectHasApproximateMeasures === 'boolean'
            ? Boolean(pricingExtra.projectHasApproximateMeasures)
            : undefined,
        approximateMeasuresText:
          typeof pricingExtra.projectApproximateMeasuresText === 'string'
            ? pricingExtra.projectApproximateMeasuresText
            : undefined,
        assignedTo:
          typeof pricingExtra.projectAssignedTo === 'string'
            ? pricingExtra.projectAssignedTo
            : undefined,
        nextContactAt:
          typeof pricingExtra.projectNextContactAt === 'string'
            ? pricingExtra.projectNextContactAt
            : undefined,
        nextActionLabel:
          typeof pricingExtra.projectNextActionLabel === 'string'
            ? pricingExtra.projectNextActionLabel
            : undefined,
        amountReceived:
          typeof pricingExtra.projectAmountReceived === 'number'
            ? Number(pricingExtra.projectAmountReceived)
            : undefined,
        leadPhotos: Array.isArray(pricingExtra.projectLeadPhotos)
          ? (pricingExtra.projectLeadPhotos as string[]).filter(
              (s) => typeof s === 'string' && s.length > 0
            )
          : undefined,
        clientFeedbacks: Array.isArray(pricingExtra.projectClientFeedbacks)
          ? (pricingExtra.projectClientFeedbacks as ClientFeedback[])
          : undefined,
        createdAt: r.created_at ?? new Date().toISOString(),
        updatedAt: r.updated_at ?? new Date().toISOString(),
      };
    });

    const effectiveQuotes =
      quotesRes.data && quotesRes.data.length > 0 ? quotes : local.quotes;

    const remoteClients: ClientRecord[] =
      !clientsRes.error && Array.isArray(clientsRes.data)
        ? clientsRes.data.map((c) => ({
            id: c.id,
            name: c.name ?? '',
            document: c.document ?? '',
            phone: c.phone ?? '',
            cep: c.cep ?? '',
            address: c.address ?? '',
            notes: c.notes ?? '',
            createdAt: c.created_at ?? new Date().toISOString(),
            updatedAt: c.updated_at ?? new Date().toISOString(),
          }))
        : [];

    const combinedBaseClients =
      remoteClients.length > 0
        ? [
            ...remoteClients,
            ...local.clients.filter(
              (lc) => !remoteClients.some((rc) => rc.id === lc.id)
            ),
          ]
        : local.clients;

    const merged: ForzaDatabaseState = {
      settings,
      brands,
      products,
      glassTypes,
      finishColors,
      leftovers: leftoversRes.data ? leftovers : local.leftovers,
      quotes: effectiveQuotes,
      clients: mergeClientsWithQuotes(combinedBaseClients, effectiveQuotes),
    };
    writeLocalState(merged);
    return { data: merged, source: 'supabase' };
  } catch {
    return { data: local, source: 'local' };
  }
}

export async function saveSettingsToStore(settings: ForzaSettings): Promise<void> {
  const local = readLocalState();
  local.settings = settings;
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  if (isOfflineNow()) {
    recordPendingSync((q) => ({ ...q, settingsDirty: true }));
    return;
  }

  try {
    const ratesWithPixExtras = {
      ...settings.infinitePayRates,
      pixKey: settings.pixKey ?? '',
      pixHolder: settings.pixHolder ?? '',
      hapticsEnabled: settings.hapticsEnabled ?? true,
      whatsappBusinessPreferred: settings.whatsappBusinessPreferred ?? true,
    };
    const payload: Record<string, unknown> = {
      id: 1,
      company_name: settings.companyName,
      slogan: settings.slogan,
      logo_url: settings.logoUrl,
      access_pin: settings.accessPin,
      whatsapp_team: settings.whatsappTeam,
      instagram_url: settings.instagramUrl,
      default_validity_days: settings.defaultValidityDays,
      institutional_story: settings.institutionalStory,
      art_cost: settings.artCost,
      helper_daily_rate: settings.helperDailyRate,
      fuel_cost: settings.fuelCost,
      insumos_percent: settings.insumosPercent,
      infinite_pay_rates: ratesWithPixExtras,
      ...(settingsPixColumnsSupported
        ? {
            pix_key: settings.pixKey ?? '',
            pix_holder: settings.pixHolder ?? '',
          }
        : {}),
      updated_at: new Date().toISOString(),
    };
    const { error } = await client.from('app_settings').upsert(payload);
    if (error && error.message.toLowerCase().includes('pix_')) {
      settingsPixColumnsSupported = false;
      const { pix_key: _k, pix_holder: _h, ...fallbackPayload } = payload;
      await client.from('app_settings').upsert(fallbackPayload);
    }
  } catch {
    // local state already saved
  }
}

export async function upsertBrandToStore(brand: PartnerBrand): Promise<void> {
  const local = readLocalState();
  const idx = local.brands.findIndex((b) => b.id === brand.id);
  if (idx >= 0) local.brands[idx] = brand;
  else local.brands.push(brand);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('partner_brands').upsert({
      id: brand.id,
      name: brand.name,
      logo_url: brand.logoUrl,
      certification_seal: brand.certificationSeal,
    });
  } catch {
    // ignore
  }
}

export async function deleteBrandFromStore(id: string): Promise<void> {
  const local = readLocalState();
  local.brands = local.brands.filter((b) => b.id !== id);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('partner_brands').delete().eq('id', id);
  } catch {
    // ignore
  }
}

export async function upsertProductToStore(product: CatalogProduct): Promise<void> {
  const local = readLocalState();
  const idx = local.products.findIndex((p) => p.id === product.id);
  if (idx >= 0) local.products[idx] = product;
  else local.products.push(product);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    const cleanDetails = (product.detailPhotos ?? []).filter(Boolean).slice(0, 2);
    const payload = {
      id: product.id,
      name: product.name,
      category: product.category,
      brand_id: product.brandId,
      photo_url: product.photoUrl,
      detail_photos: cleanDetails,
      video_url: product.videoUrl ?? '',
      technical_differentials: product.technicalDifferentials,
      allow_3m: product.allow3m,
      cost_3m: product.cost3m,
      allow_6m: product.allow6m,
      cost_6m: product.cost6m,
      is_raw_unpainted: Boolean(product.isRawUnpainted),
      is_premium: Boolean(product.isPremium),
    };
    const { error } = await client.from('catalog_products').upsert(payload);
    if (error) {
      const msg = error.message.toLowerCase();
      if (
        msg.includes('is_raw_unpainted') ||
        msg.includes('is_premium') ||
        msg.includes('detail_photos') ||
        msg.includes('video_url')
      ) {
        const fallbackPayload = { ...payload } as Record<string, unknown>;
        if (msg.includes('is_raw_unpainted')) delete fallbackPayload.is_raw_unpainted;
        if (msg.includes('is_premium')) delete fallbackPayload.is_premium;
        if (msg.includes('detail_photos')) delete fallbackPayload.detail_photos;
        if (msg.includes('video_url')) delete fallbackPayload.video_url;
        const retry = await client.from('catalog_products').upsert(fallbackPayload);
        if (retry.error) {
          const {
            is_raw_unpainted: _omitRaw,
            is_premium: _omitPrem,
            detail_photos: _omitDet,
            video_url: _omitVid,
            ...minimalPayload
          } = payload;
          await client.from('catalog_products').upsert(minimalPayload);
        }
      }
    }
  } catch {
    // ignore
  }
}

export async function deleteProductFromStore(id: string): Promise<void> {
  const local = readLocalState();
  local.products = local.products.filter((p) => p.id !== id);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('catalog_products').delete().eq('id', id);
  } catch {
    // ignore
  }
}

export async function upsertGlassTypeToStore(glass: GlassType): Promise<void> {
  const local = readLocalState();
  const idx = local.glassTypes.findIndex((g) => g.id === glass.id);
  if (idx >= 0) local.glassTypes[idx] = glass;
  else local.glassTypes.push(glass);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    const payload = {
      id: glass.id,
      name: glass.name,
      thickness_mm: glass.thicknessMm,
      price_per_m2: glass.pricePerM2,
      brand_id: glass.brandId ?? null,
    };
    const { error } = await client.from('glass_types').upsert(payload);
    if (error && error.message.toLowerCase().includes('brand_id')) {
      const { brand_id: _omitBrand, ...legacyPayload } = payload;
      await client.from('glass_types').upsert(legacyPayload);
    }
  } catch {
    // ignore
  }
}

export async function deleteGlassTypeFromStore(id: string): Promise<void> {
  const local = readLocalState();
  local.glassTypes = local.glassTypes.filter((g) => g.id !== id);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('glass_types').delete().eq('id', id);
  } catch {
    // ignore
  }
}

export async function upsertFinishColorToStore(color: FinishColor): Promise<void> {
  const local = readLocalState();
  const idx = local.finishColors.findIndex((c) => c.id === color.id);
  if (idx >= 0) local.finishColors[idx] = color;
  else local.finishColors.push(color);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('finish_colors').upsert({
      id: color.id,
      name: color.name,
      hex_code: color.hexCode,
    });
  } catch {
    // ignore
  }
}

export async function deleteFinishColorFromStore(id: string): Promise<void> {
  const local = readLocalState();
  local.finishColors = local.finishColors.filter((c) => c.id !== id);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('finish_colors').delete().eq('id', id);
  } catch {
    // ignore
  }
}

export async function upsertLeftoverToStore(leftover: LeftoverStockItem): Promise<void> {
  const local = readLocalState();
  const idx = local.leftovers.findIndex((l) => l.id === leftover.id);
  if (idx >= 0) local.leftovers[idx] = leftover;
  else local.leftovers.unshift(leftover);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('leftover_stock').upsert({
      id: leftover.id,
      product_id: leftover.productId,
      product_name: leftover.productName,
      brand_name: leftover.brandName,
      color_name: leftover.colorName,
      length_meters: leftover.lengthMeters,
      source_quote_id: leftover.sourceQuoteId ?? null,
      created_at: leftover.createdAt,
    });
  } catch {
    recordPendingSync((q) => ({
      ...q,
      leftoverIds: Array.from(new Set([...q.leftoverIds, leftover.id])),
    }));
  }
}

export async function deleteLeftoverFromStore(id: string): Promise<void> {
  const local = readLocalState();
  local.leftovers = local.leftovers.filter((l) => l.id !== id);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  if (isOfflineNow()) {
    recordPendingSync((q) => ({
      ...q,
      leftoverIds: q.leftoverIds.filter((x) => x !== id),
      deletedLeftoverIds: Array.from(new Set([...q.deletedLeftoverIds, id])),
    }));
    return;
  }
  try {
    await client.from('leftover_stock').delete().eq('id', id);
  } catch {
    recordPendingSync((q) => ({
      ...q,
      deletedLeftoverIds: Array.from(new Set([...q.deletedLeftoverIds, id])),
    }));
  }
}

export async function upsertClientToStore(clientRecord: ClientRecord): Promise<void> {
  const local = readLocalState();
  const idx = local.clients.findIndex((c) => c.id === clientRecord.id);
  if (idx >= 0) local.clients[idx] = clientRecord;
  else local.clients.unshift(clientRecord);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client || !clientsTableAvailable) return;
  if (isOfflineNow()) {
    recordPendingSync((q) => ({
      ...q,
      deletedClientIds: q.deletedClientIds.filter((x) => x !== clientRecord.id),
      clientIds: Array.from(new Set([...q.clientIds, clientRecord.id])),
    }));
    return;
  }
  try {
    const { error } = await client.from('clients').upsert({
      id: clientRecord.id,
      name: clientRecord.name,
      document: clientRecord.document,
      phone: clientRecord.phone,
      cep: clientRecord.cep,
      address: clientRecord.address,
      notes: clientRecord.notes ?? '',
      created_at: clientRecord.createdAt,
      updated_at: clientRecord.updatedAt,
    });
    if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('clients'))) {
      clientsTableAvailable = false;
    }
  } catch {
    recordPendingSync((q) => ({
      ...q,
      clientIds: Array.from(new Set([...q.clientIds, clientRecord.id])),
    }));
  }
}

export async function deleteClientFromStore(id: string): Promise<void> {
  const local = readLocalState();
  local.clients = local.clients.filter((c) => c.id !== id);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client || !clientsTableAvailable) return;
  if (isOfflineNow()) {
    recordPendingSync((q) => ({
      ...q,
      clientIds: q.clientIds.filter((x) => x !== id),
      deletedClientIds: Array.from(new Set([...q.deletedClientIds, id])),
    }));
    return;
  }
  try {
    const { error } = await client.from('clients').delete().eq('id', id);
    if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('clients'))) {
      clientsTableAvailable = false;
    }
  } catch {
    recordPendingSync((q) => ({
      ...q,
      deletedClientIds: Array.from(new Set([...q.deletedClientIds, id])),
    }));
  }
}

export async function upsertQuoteToStore(quote: Quote): Promise<void> {
  const local = readLocalState();
  const idx = local.quotes.findIndex((q) => q.id === quote.id);
  if (idx >= 0) local.quotes[idx] = quote;
  else local.quotes.unshift(quote);

  const { clients: nextClients, savedClient } = upsertClientRecordFromQuote(
    local.clients ?? [],
    quote
  );
  local.clients = nextClients;
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  if (isOfflineNow()) {
    recordPendingSync((q) => ({
      ...q,
      deletedQuoteIds: q.deletedQuoteIds.filter((x) => x !== quote.id),
      quoteIds: Array.from(new Set([...q.quoteIds, quote.id])),
    }));
    return;
  }
  try {
    const pricingWithExtras = {
      ...quote.pricing,
      ...(quote.warranties !== undefined ? { projectWarranties: quote.warranties } : {}),
      ...(quote.executionDeadline !== undefined
        ? { projectExecutionDeadline: quote.executionDeadline }
        : {}),
      ...(quote.clientZipCode !== undefined
        ? { projectClientZipCode: quote.clientZipCode }
        : {}),
      ...(quote.paymentTerms !== undefined
        ? { projectPaymentTerms: quote.paymentTerms }
        : {}),
      ...(quote.approvalCode ? { projectApprovalCode: quote.approvalCode } : {}),
      ...(quote.executionStage
        ? { projectExecutionStage: quote.executionStage }
        : {}),
      ...(quote.showItemPricesToClient !== undefined
        ? { projectShowItemPricesToClient: quote.showItemPricesToClient }
        : {}),
      ...(quote.groupIdenticalProductsInProposal !== undefined
        ? { projectGroupIdenticalProducts: quote.groupIdenticalProductsInProposal }
        : {}),
      ...(quote.source ? { projectSource: quote.source } : {}),
      ...(quote.propertyType ? { projectPropertyType: quote.propertyType } : {}),
      ...(quote.floorLevel !== undefined ? { projectFloorLevel: quote.floorLevel } : {}),
      ...(quote.interestedItems && quote.interestedItems.length > 0
        ? { projectInterestedItems: quote.interestedItems }
        : {}),
      ...(quote.preferredVisitPeriod
        ? { projectPreferredVisitPeriod: quote.preferredVisitPeriod }
        : {}),
      ...(quote.needsTechnicalVisit !== undefined
        ? { projectNeedsTechnicalVisit: quote.needsTechnicalVisit }
        : {}),
      ...(quote.hasApproximateMeasures !== undefined
        ? { projectHasApproximateMeasures: quote.hasApproximateMeasures }
        : {}),
      ...(quote.approximateMeasuresText
        ? { projectApproximateMeasuresText: quote.approximateMeasuresText }
        : {}),
      ...(quote.assignedTo ? { projectAssignedTo: quote.assignedTo } : {}),
      ...(quote.nextContactAt ? { projectNextContactAt: quote.nextContactAt } : {}),
      ...(quote.nextActionLabel ? { projectNextActionLabel: quote.nextActionLabel } : {}),
      ...(quote.amountReceived !== undefined
        ? { projectAmountReceived: quote.amountReceived }
        : {}),
      ...(quote.leadPhotos && quote.leadPhotos.length > 0
        ? { projectLeadPhotos: quote.leadPhotos }
        : {}),
      ...(quote.clientFeedbacks && quote.clientFeedbacks.length > 0
        ? { projectClientFeedbacks: quote.clientFeedbacks }
        : {}),
    };
    const payload = {
      id: quote.id,
      public_token: quote.publicToken,
      quote_number: quote.quoteNumber,
      status: quote.status,
      client_name: quote.clientName,
      client_phone: quote.clientPhone,
      client_address: quote.clientAddress,
      client_document: quote.clientDocument,
      visit_datetime: quote.visitDatetime,
      validity_days: quote.validityDays,
      valid_until: quote.validUntil,
      notes: quote.notes,
      items: quote.items,
      ...(quotesWarrantiesSupported ? { warranties: quote.warranties ?? [] } : {}),
      internal_costs: quote.internalCosts,
      pricing: pricingWithExtras,
      stock_committed: quote.stockCommitted,
      approved_at: quote.approvedAt,
      created_at: quote.createdAt,
      updated_at: quote.updatedAt,
    };
    const { error } = await client.from('quotes').upsert(payload);
    if (error && error.message.toLowerCase().includes('warranties')) {
      quotesWarrantiesSupported = false;
      const { warranties: _omitWarranties, ...fallbackPayload } = payload as Record<string, unknown>;
      await client.from('quotes').upsert(fallbackPayload);
    }

    if (savedClient && clientsTableAvailable) {
      const { error: clientErr } = await client.from('clients').upsert({
        id: savedClient.id,
        name: savedClient.name,
        document: savedClient.document,
        phone: savedClient.phone,
        cep: savedClient.cep,
        address: savedClient.address,
        notes: savedClient.notes ?? '',
        created_at: savedClient.createdAt,
        updated_at: savedClient.updatedAt,
      });
      if (
        clientErr &&
        (clientErr.code === 'PGRST205' || clientErr.message.toLowerCase().includes('clients'))
      ) {
        clientsTableAvailable = false;
      }
    }
  } catch {
    recordPendingSync((q) => ({
      ...q,
      quoteIds: Array.from(new Set([...q.quoteIds, quote.id])),
    }));
  }
}

export async function deleteQuoteFromStore(id: string): Promise<void> {
  const local = readLocalState();
  local.quotes = local.quotes.filter((q) => q.id !== id);
  writeLocalState(local);

  const client = getSupabaseClient();
  if (!client) return;
  if (isOfflineNow()) {
    recordPendingSync((q) => ({
      ...q,
      quoteIds: q.quoteIds.filter((x) => x !== id),
      deletedQuoteIds: Array.from(new Set([...q.deletedQuoteIds, id])),
    }));
    return;
  }
  try {
    await client.from('quotes').delete().eq('id', id);
  } catch {
    recordPendingSync((q) => ({
      ...q,
      deletedQuoteIds: Array.from(new Set([...q.deletedQuoteIds, id])),
    }));
  }
}

export async function flushPendingOfflineSync(): Promise<boolean> {
  const pending = readPendingSync();
  const hasAny =
    pending.settingsDirty ||
    pending.quoteIds.length > 0 ||
    pending.deletedQuoteIds.length > 0 ||
    pending.leftoverIds.length > 0 ||
    pending.deletedLeftoverIds.length > 0 ||
    pending.clientIds.length > 0 ||
    pending.deletedClientIds.length > 0;

  if (!hasAny || isOfflineNow() || !getSupabaseClient()) {
    return false;
  }

  const local = readLocalState();
  writePendingSync({ ...EMPTY_PENDING_SYNC });

  try {
    if (pending.settingsDirty) {
      await saveSettingsToStore(local.settings);
    }
    for (const id of pending.quoteIds) {
      const q = local.quotes.find((item) => item.id === id);
      if (q) await upsertQuoteToStore(q);
    }
    for (const id of pending.deletedQuoteIds) {
      await deleteQuoteFromStore(id);
    }
    for (const id of pending.leftoverIds) {
      const l = local.leftovers.find((item) => item.id === id);
      if (l) await upsertLeftoverToStore(l);
    }
    for (const id of pending.deletedLeftoverIds) {
      await deleteLeftoverFromStore(id);
    }
    for (const id of pending.clientIds) {
      const c = local.clients.find((item) => item.id === id);
      if (c) await upsertClientToStore(c);
    }
    for (const id of pending.deletedClientIds) {
      await deleteClientFromStore(id);
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchPublicQuoteByToken(token: string): Promise<{
  quote: Quote | null;
  settings: ForzaSettings;
  brands: PartnerBrand[];
  glassTypes: GlassType[];
  products: CatalogProduct[];
}> {
  const local = readLocalState();
  const localMatch =
    local.quotes.find((q) => q.publicToken === token || q.id === token) ?? null;

  const client = getSupabaseClient();
  if (!client) {
    return {
      quote: localMatch,
      settings: local.settings,
      brands: local.brands,
      glassTypes: local.glassTypes,
      products: local.products,
    };
  }

  try {
    const [quoteRes, settingsRes, brandsRes, glassesRes, productsRes] = await Promise.all([
      client
        .from('quotes')
        .select('*')
        .or(`public_token.eq.${token},id.eq.${token}`)
        .maybeSingle(),
      client.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      client.from('partner_brands').select('*'),
      client.from('glass_types').select('*'),
      client.from('catalog_products').select('*'),
    ]);

    if (quoteRes.data) {
      const r = quoteRes.data;
      const pricingExtra = (r.pricing ?? {}) as Record<string, unknown>;
      const quote: Quote = {
        id: r.id,
        publicToken: r.public_token,
        quoteNumber: r.quote_number,
        status: r.status as QuoteStatus,
        clientName: r.client_name,
        clientPhone: r.client_phone ?? '',
        clientZipCode:
          r.client_zip_code ||
          (typeof pricingExtra.projectClientZipCode === 'string'
            ? pricingExtra.projectClientZipCode
            : ''),
        clientAddress: r.client_address ?? '',
        clientDocument: r.client_document ?? '',
        visitDatetime: r.visit_datetime ?? '',
        executionDeadline:
          r.execution_deadline ||
          (typeof pricingExtra.projectExecutionDeadline === 'string'
            ? pricingExtra.projectExecutionDeadline
            : ''),
        validityDays: Number(r.validity_days ?? 10),
        validUntil: r.valid_until ?? '',
        notes: r.notes ?? '',
        items: Array.isArray(r.items) ? r.items : [],
        warranties: Array.isArray(r.warranties)
          ? r.warranties
          : Array.isArray(pricingExtra.projectWarranties)
          ? (pricingExtra.projectWarranties as Quote['warranties'])
          : undefined,
        paymentTerms:
          (r.payment_terms && Object.keys(r.payment_terms).length > 0
            ? (r.payment_terms as QuotePaymentTerms)
            : (pricingExtra.projectPaymentTerms as QuotePaymentTerms | undefined)) ??
          undefined,
        internalCosts: r.internal_costs,
        pricing: r.pricing,
        stockCommitted: Boolean(r.stock_committed),
        approvedAt: r.approved_at ?? null,
        approvalCode:
          r.approval_code ||
          (typeof pricingExtra.projectApprovalCode === 'string'
            ? pricingExtra.projectApprovalCode
            : null),
        executionStage:
          (typeof pricingExtra.projectExecutionStage === 'string'
            ? (pricingExtra.projectExecutionStage as ProjectExecutionStage)
            : undefined),
        showItemPricesToClient:
          typeof pricingExtra.projectShowItemPricesToClient === 'boolean'
            ? Boolean(pricingExtra.projectShowItemPricesToClient)
            : false,
        groupIdenticalProductsInProposal:
          typeof pricingExtra.projectGroupIdenticalProducts === 'boolean'
            ? Boolean(pricingExtra.projectGroupIdenticalProducts)
            : true,
        assignedTo:
          typeof pricingExtra.projectAssignedTo === 'string'
            ? pricingExtra.projectAssignedTo
            : undefined,
        nextContactAt:
          typeof pricingExtra.projectNextContactAt === 'string'
            ? pricingExtra.projectNextContactAt
            : undefined,
        nextActionLabel:
          typeof pricingExtra.projectNextActionLabel === 'string'
            ? pricingExtra.projectNextActionLabel
            : undefined,
        amountReceived:
          typeof pricingExtra.projectAmountReceived === 'number'
            ? Number(pricingExtra.projectAmountReceived)
            : undefined,
        clientFeedbacks: Array.isArray(pricingExtra.projectClientFeedbacks)
          ? (pricingExtra.projectClientFeedbacks as ClientFeedback[])
          : undefined,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
      const sRow = settingsRes.data;
      const settings: ForzaSettings = sRow
        ? {
            ...local.settings,
            companyName: sRow.company_name ?? local.settings.companyName,
            slogan: sRow.slogan ?? local.settings.slogan,
            logoUrl: sRow.logo_url ?? local.settings.logoUrl,
            whatsappTeam: sRow.whatsapp_team ?? local.settings.whatsappTeam,
            instagramUrl: sRow.instagram_url ?? local.settings.instagramUrl,
            institutionalStory:
              sRow.institutional_story || local.settings.institutionalStory,
            pixKey:
              sRow.pix_key ||
              (typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
                ?.pixKey === 'string'
                ? String((sRow.infinite_pay_rates as Record<string, unknown>).pixKey)
                : local.settings.pixKey ?? ''),
            pixHolder:
              sRow.pix_holder ||
              (typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
                ?.pixHolder === 'string'
                ? String((sRow.infinite_pay_rates as Record<string, unknown>).pixHolder)
                : local.settings.pixHolder ?? ''),
            hapticsEnabled:
              typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
                ?.hapticsEnabled === 'boolean'
                ? Boolean(
                    (sRow.infinite_pay_rates as Record<string, unknown>).hapticsEnabled
                  )
                : local.settings.hapticsEnabled ?? true,
            whatsappBusinessPreferred:
              typeof (sRow.infinite_pay_rates as Record<string, unknown> | undefined)
                ?.whatsappBusinessPreferred === 'boolean'
                ? Boolean(
                    (sRow.infinite_pay_rates as Record<string, unknown>)
                      .whatsappBusinessPreferred
                  )
                : local.settings.whatsappBusinessPreferred ?? true,
          }
        : local.settings;

      const brands: PartnerBrand[] =
        brandsRes.data && brandsRes.data.length > 0
          ? brandsRes.data.map((b) => ({
              id: b.id,
              name: b.name,
              logoUrl: b.logo_url ?? '',
              certificationSeal: b.certification_seal ?? '',
            }))
          : local.brands;

      const glassTypes: GlassType[] =
        glassesRes.data && glassesRes.data.length > 0
          ? glassesRes.data.map((g) => ({
              id: g.id,
              name: g.name,
              thicknessMm: Number(g.thickness_mm ?? 8),
              pricePerM2: Number(g.price_per_m2 ?? 0),
              brandId: g.brand_id ?? null,
            }))
          : local.glassTypes;

      const products: CatalogProduct[] =
        productsRes.data && productsRes.data.length > 0
          ? productsRes.data.map((p) => {
              const linkedBrand = brands.find((b) => b.id === p.brand_id);
              return {
                id: p.id,
                name: p.name,
                category: p.category,
                brandId: p.brand_id ?? null,
                photoUrl: p.photo_url ?? '',
                detailPhotos: Array.isArray(p.detail_photos)
                  ? p.detail_photos.filter(Boolean).slice(0, 2)
                  : [],
                videoUrl: p.video_url ?? '',
                technicalDifferentials: p.technical_differentials ?? '',
                allow3m: Boolean(p.allow_3m),
                cost3m: Number(p.cost_3m ?? 0),
                allow6m: Boolean(p.allow_6m),
                cost6m: Number(p.cost_6m ?? 0),
                isRawUnpainted: Boolean(p.is_raw_unpainted),
                isPremium:
                  p.is_premium !== undefined && p.is_premium !== null
                    ? Boolean(p.is_premium)
                    : isPremiumPartnerBrand(linkedBrand?.name),
              };
            })
          : local.products;

      return { quote, settings, brands, glassTypes, products };
    }
  } catch {
    // fallback to local
  }

  return {
    quote: localMatch,
    settings: local.settings,
    brands: local.brands,
    glassTypes: local.glassTypes,
    products: local.products,
  };
}

export async function fetchPublicCompanyProfile(): Promise<ForzaSettings> {
  const local = readLocalState();
  const client = getSupabaseClient();
  if (!client || isOfflineNow()) {
    return local.settings;
  }
  try {
    const { data: sRow } = await client
      .from('app_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (!sRow) return local.settings;
    const extraRates = sRow.infinite_pay_rates as Record<string, unknown> | undefined;
    return {
      ...local.settings,
      companyName: sRow.company_name ?? local.settings.companyName,
      slogan: sRow.slogan ?? local.settings.slogan,
      logoUrl: sRow.logo_url ?? local.settings.logoUrl,
      whatsappTeam: sRow.whatsapp_team ?? local.settings.whatsappTeam,
      instagramUrl: sRow.instagram_url ?? local.settings.instagramUrl,
      hapticsEnabled:
        typeof extraRates?.hapticsEnabled === 'boolean'
          ? Boolean(extraRates.hapticsEnabled)
          : local.settings.hapticsEnabled ?? true,
      whatsappBusinessPreferred:
        typeof extraRates?.whatsappBusinessPreferred === 'boolean'
          ? Boolean(extraRates.whatsappBusinessPreferred)
          : local.settings.whatsappBusinessPreferred ?? true,
    };
  } catch {
    return local.settings;
  }
}

/**
 * Pure stock commit transition when an admin manually changes quote status to 'Obra Fechada'.
 * - Deducts reused leftovers from stock (removing used pieces)
 * - Adds newly generated leftovers (> 0.25m) to leftover_stock
 * - Marks quote.stockCommitted = true so it executes only once.
 */
export function applyStockCommitForClosedWork(
  quote: Quote,
  currentLeftovers: LeftoverStockItem[]
): {
  updatedQuote: Quote;
  updatedLeftovers: LeftoverStockItem[];
  removedIds: string[];
  addedLeftovers: LeftoverStockItem[];
} {
  if (quote.stockCommitted) {
    return {
      updatedQuote: quote,
      updatedLeftovers: currentLeftovers,
      removedIds: [],
      addedLeftovers: [],
    };
  }

  const usedIds = new Set<string>();
  const addedLeftovers: LeftoverStockItem[] = [];

  for (const item of quote.items) {
    if (item.reusedLeftoverId) {
      usedIds.add(item.reusedLeftoverId);
    }
    const newLeftover = item.cutPlan?.newLeftoverMeters ?? 0;
    if (newLeftover >= 0.25) {
      for (let q = 0; q < Math.max(1, item.quantity || 1); q++) {
        addedLeftovers.push({
          id: `left-${quote.id}-${item.id}-${q}-${Date.now()}`,
          productId: item.productId,
          productName: item.productName,
          brandName: item.brandName,
          colorName: item.colorName,
          lengthMeters: newLeftover,
          sourceQuoteId: quote.id,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }

  const removedIds = Array.from(usedIds);
  const remaining = currentLeftovers.filter((l) => !usedIds.has(l.id));
  const updatedLeftovers = [...addedLeftovers, ...remaining];
  const updatedQuote: Quote = {
    ...quote,
    status: 'Obra Fechada',
    stockCommitted: true,
    updatedAt: new Date().toISOString(),
  };

  return {
    updatedQuote,
    updatedLeftovers,
    removedIds,
    addedLeftovers,
  };
}
