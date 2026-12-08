import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FilePlus2,
  Package,
  Settings,
  Menu,
  X,
  Lock,
  Users,
} from 'lucide-react';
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
  QuoteStatus,
} from './types/forza';
import {
  applyStockCommitForClosedWork,
  deleteBrandFromStore,
  deleteClientFromStore,
  deleteFinishColorFromStore,
  deleteGlassTypeFromStore,
  deleteLeftoverFromStore,
  deleteProductFromStore,
  deleteQuoteFromStore,
  fetchPublicCompanyProfile,
  fetchPublicQuoteByToken,
  flushPendingOfflineSync,
  loadAllForzaData,
  saveSettingsToStore,
  upsertBrandToStore,
  upsertClientToStore,
  upsertFinishColorToStore,
  upsertGlassTypeToStore,
  upsertLeftoverToStore,
  upsertProductToStore,
  upsertQuoteToStore,
  type ForzaDatabaseState,
} from './services/dataStore';
import {
  generateApprovalProtocolCode,
  upsertClientRecordFromQuote,
} from './utils/calculations';
import { DEFAULT_SETTINGS } from './data/seedData';
import { ForzaLogo } from './components/BrandVisuals';
import { PinLockScreen } from './components/PinLockScreen';
import { DashboardFunnel } from './components/DashboardFunnel';
import { QuoteBuilder } from './components/QuoteBuilder';
import { CatalogLeftovers } from './components/CatalogLeftovers';
import { ClientsManager } from './components/ClientsManager';
import { SettingsAdmin } from './components/SettingsAdmin';
import { PublicProposal } from './components/PublicProposal';
import { ClientRegistration } from './components/ClientRegistration';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { setHapticsEnabled, triggerHapticFeedback } from './utils/haptics';

type NavSection = 'funnel' | 'new_quote' | 'clients' | 'catalog' | 'settings';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [db, setDb] = useState<ForzaDatabaseState | null>(null);
  const [justSyncedOffline, setJustSyncedOffline] = useState(false);

  useEffect(() => {
    const handleOnline = async () => {
      const synced = await flushPendingOfflineSync();
      if (synced) {
        setJustSyncedOffline(true);
        setTimeout(() => setJustSyncedOffline(false), 4500);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  // Public route detection (?proposta=<token> or ?cadastro=1)
  const [publicToken, setPublicToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('proposta');
  });
  const [isRegistrationRoute] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('cadastro') === '1';
  });
  const [registrationSettings, setRegistrationSettings] =
    useState<ForzaSettings>(DEFAULT_SETTINGS);
  const [publicData, setPublicData] = useState<{
    quote: Quote | null;
    settings: ForzaSettings;
    brands: PartnerBrand[];
    glassTypes: GlassType[];
    products: CatalogProduct[];
  } | null>(null);

  // Admin unlock state (supports ?autostart=1 for automated test entry if needed, otherwise requires PIN)
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    return sessionStorage.getItem('forza_admin_unlocked') === '1';
  });

  const [activeSection, setActiveSection] = useState<NavSection>('funnel');
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [prefilledClient, setPrefilledClient] = useState<ClientRecord | null>(null);
  const [builderInstanceKey, setBuilderInstanceKey] = useState(1);
  const [previewQuote, setPreviewQuote] = useState<Quote | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [stockNotice, setStockNotice] = useState<string | null>(null);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const { data } = await loadAllForzaData();
      setDb(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (publicToken) {
      setLoading(true);
      fetchPublicQuoteByToken(publicToken)
        .then((res) => setPublicData(res))
        .finally(() => setLoading(false));
    } else if (isRegistrationRoute) {
      setLoading(true);
      fetchPublicCompanyProfile()
        .then((profile) => setRegistrationSettings(profile))
        .finally(() => setLoading(false));
    } else {
      void loadWorkspace();
    }
  }, [publicToken, isRegistrationRoute]);

  useEffect(() => {
    setHapticsEnabled(db?.settings?.hapticsEnabled ?? true);
  }, [db?.settings?.hapticsEnabled]);

  const handleUnlock = () => {
    sessionStorage.setItem('forza_admin_unlocked', '1');
    setUnlocked(true);
  };

  const handleLock = () => {
    triggerHapticFeedback('light');
    sessionStorage.removeItem('forza_admin_unlocked');
    setUnlocked(false);
  };

  // Public Client Self-Registration View (?cadastro=1, No PIN required)
  if (!publicToken && isRegistrationRoute) {
    if (loading) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="text-sm font-medium text-slate-600">
            Carregando formulário de cadastro...
          </div>
        </div>
      );
    }

    return (
      <ClientRegistration
        settings={registrationSettings}
        onSubmitRegistration={async (leadQuote) => {
          await upsertQuoteToStore(leadQuote);
        }}
      />
    );
  }

  // Public Proposal View (No PIN required)
  if (publicToken) {
    if (loading) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="text-sm font-medium text-slate-600">
            Carregando proposta comercial...
          </div>
        </div>
      );
    }

    if (!publicData?.quote) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-slate-900">
              Proposta não encontrada
            </h1>
            <p className="text-sm text-slate-600">
              O link informado pode estar incorreto ou o orçamento foi removido.
            </p>
            <button
              type="button"
              onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.delete('proposta');
                window.history.replaceState({}, '', url.toString());
                setPublicToken(null);
              }}
              className="px-4 py-2 rounded-xl bg-[#00A8E8] text-white text-xs font-semibold cursor-pointer"
            >
              Ir para o Sistema Forza Glass
            </button>
          </div>
        </div>
      );
    }

    return (
      <PublicProposal
        quote={publicData.quote}
        settings={publicData.settings}
        brands={publicData.brands}
        glassTypes={publicData.glassTypes}
        products={publicData.products}
        onApproveQuote={async (docNumber) => {
          const nowIso = new Date().toISOString();
          const protocolCode =
            publicData.quote!.approvalCode ||
            generateApprovalProtocolCode(
              publicData.quote!.quoteNumber,
              docNumber || publicData.quote!.publicToken,
              nowIso
            );
          const updated: Quote = {
            ...publicData.quote!,
            status: 'Aguardando Confirmação',
            clientDocument: docNumber,
            approvedAt: publicData.quote!.approvedAt || nowIso,
            approvalCode: protocolCode,
            executionStage: 'conferencia_tecnica',
            updatedAt: nowIso,
          };
          await upsertQuoteToStore(updated);
          setPublicData({ ...publicData, quote: updated });
        }}
        onSubmitFeedback={async (feedback: ClientFeedback) => {
          const updated: Quote = {
            ...publicData.quote!,
            clientFeedbacks: [feedback, ...(publicData.quote!.clientFeedbacks ?? [])],
            updatedAt: new Date().toISOString(),
          };
          await upsertQuoteToStore(updated);
          setPublicData({ ...publicData, quote: updated });
        }}
      />
    );
  }

  if (loading && !db) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">
          Carregando Forza Glass...
        </div>
      </div>
    );
  }

  const state: ForzaDatabaseState = db ?? {
    settings: DEFAULT_SETTINGS,
    brands: [],
    products: [],
    glassTypes: [],
    finishColors: [],
    leftovers: [],
    quotes: [],
    clients: [],
  };

  // Internal Admin Preview of Public Proposal
  if (previewQuote) {
    return (
      <PublicProposal
        quote={previewQuote}
        settings={state.settings}
        brands={state.brands}
        glassTypes={state.glassTypes}
        products={state.products}
        isAdminPreview
        onExitPreview={() => setPreviewQuote(null)}
        onApproveQuote={async (docNumber) => {
          const nowIso = new Date().toISOString();
          const protocolCode =
            previewQuote.approvalCode ||
            generateApprovalProtocolCode(
              previewQuote.quoteNumber,
              docNumber || previewQuote.publicToken,
              nowIso
            );
          const updated: Quote = {
            ...previewQuote,
            status: 'Aguardando Confirmação',
            clientDocument: docNumber,
            approvedAt: previewQuote.approvedAt || nowIso,
            approvalCode: protocolCode,
            executionStage: 'conferencia_tecnica',
            updatedAt: nowIso,
          };
          await upsertQuoteToStore(updated);
          setPreviewQuote(updated);
          setDb((prev) =>
            prev
              ? {
                  ...prev,
                  quotes: prev.quotes.map((q) => (q.id === updated.id ? updated : q)),
                }
              : prev
          );
        }}
        onSubmitFeedback={async (feedback: ClientFeedback) => {
          const updated: Quote = {
            ...previewQuote,
            clientFeedbacks: [feedback, ...(previewQuote.clientFeedbacks ?? [])],
            updatedAt: new Date().toISOString(),
          };
          await upsertQuoteToStore(updated);
          setPreviewQuote(updated);
          setDb((prev) =>
            prev
              ? {
                  ...prev,
                  quotes: prev.quotes.map((q) => (q.id === updated.id ? updated : q)),
                }
              : prev
          );
        }}
      />
    );
  }

  // PIN Gate
  if (!unlocked) {
    return (
      <PinLockScreen
        expectedPin={state.settings.accessPin}
        logoUrl={state.settings.logoUrl}
        companyName={state.settings.companyName}
        slogan={state.settings.slogan}
        onUnlock={handleUnlock}
      />
    );
  }

  // Admin Handlers
  const handleChangeQuoteStatus = async (quote: Quote, newStatus: QuoteStatus) => {
    const nowIso = new Date().toISOString();
    const shouldHaveCode =
      newStatus === 'Aguardando Confirmação' || newStatus === 'Obra Fechada';
    const ensuredApprovalCode = shouldHaveCode
      ? quote.approvalCode ||
        generateApprovalProtocolCode(
          quote.quoteNumber,
          quote.clientDocument || quote.publicToken,
          quote.approvedAt || nowIso
        )
      : quote.approvalCode ?? null;

    const nextStageOnClose: ProjectExecutionStage | undefined =
      newStatus === 'Obra Fechada'
        ? !quote.executionStage || quote.executionStage === 'conferencia_tecnica'
          ? 'producao_certificada'
          : quote.executionStage
        : newStatus === 'Aguardando Confirmação'
        ? quote.executionStage ?? 'conferencia_tecnica'
        : quote.executionStage;

    if (newStatus === 'Obra Fechada' && !quote.stockCommitted) {
      const result = applyStockCommitForClosedWork(
        {
          ...quote,
          approvedAt: quote.approvedAt || nowIso,
          approvalCode: ensuredApprovalCode,
          executionStage: nextStageOnClose,
        },
        state.leftovers
      );
      await upsertQuoteToStore(result.updatedQuote);
      for (const remId of result.removedIds) {
        await deleteLeftoverFromStore(remId);
      }
      for (const added of result.addedLeftovers) {
        await upsertLeftoverToStore(added);
      }
      setDb((prev) =>
        prev
          ? {
              ...prev,
              quotes: prev.quotes.map((q) =>
                q.id === result.updatedQuote.id ? result.updatedQuote : q
              ),
              leftovers: result.updatedLeftovers,
            }
          : prev
      );
      setStockNotice(
        `Obra ${quote.quoteNumber} fechada! ${result.removedIds.length} sobra(s) baixada(s) e ${result.addedLeftovers.length} nova(s) sobra(s) adicionada(s) ao estoque.`
      );
      setTimeout(() => setStockNotice(null), 5000);
      return;
    }

    const updated: Quote = {
      ...quote,
      status: newStatus,
      approvedAt: shouldHaveCode ? quote.approvedAt || nowIso : quote.approvedAt ?? null,
      approvalCode: ensuredApprovalCode,
      executionStage: nextStageOnClose,
      updatedAt: nowIso,
    };
    await upsertQuoteToStore(updated);
    setDb((prev) =>
      prev
        ? {
            ...prev,
            quotes: prev.quotes.map((q) => (q.id === updated.id ? updated : q)),
          }
        : prev
    );
  };

  const handleChangeExecutionStage = async (
    quote: Quote,
    newStage: ProjectExecutionStage
  ) => {
    const nowIso = new Date().toISOString();
    const shouldAutoClose =
      newStage !== 'conferencia_tecnica' && quote.status === 'Aguardando Confirmação';
    const targetStatus: QuoteStatus = shouldAutoClose ? 'Obra Fechada' : quote.status;
    const ensuredApprovalCode =
      quote.approvalCode ||
      generateApprovalProtocolCode(
        quote.quoteNumber,
        quote.clientDocument || quote.publicToken,
        quote.approvedAt || nowIso
      );

    if (targetStatus === 'Obra Fechada' && !quote.stockCommitted) {
      const result = applyStockCommitForClosedWork(
        {
          ...quote,
          approvedAt: quote.approvedAt || nowIso,
          approvalCode: ensuredApprovalCode,
          executionStage: newStage,
        },
        state.leftovers
      );
      await upsertQuoteToStore(result.updatedQuote);
      for (const remId of result.removedIds) {
        await deleteLeftoverFromStore(remId);
      }
      for (const added of result.addedLeftovers) {
        await upsertLeftoverToStore(added);
      }
      setDb((prev) =>
        prev
          ? {
              ...prev,
              quotes: prev.quotes.map((q) =>
                q.id === result.updatedQuote.id ? result.updatedQuote : q
              ),
              leftovers: result.updatedLeftovers,
            }
          : prev
      );
      setStockNotice(
        `Obra ${quote.quoteNumber} avançada e estoque atualizado (${result.removedIds.length} baixa(s), ${result.addedLeftovers.length} nova(s) sobra(s)).`
      );
      setTimeout(() => setStockNotice(null), 5000);
      return;
    }

    const updated: Quote = {
      ...quote,
      status: targetStatus,
      approvedAt: quote.approvedAt || nowIso,
      approvalCode: ensuredApprovalCode,
      executionStage: newStage,
      updatedAt: nowIso,
    };
    await upsertQuoteToStore(updated);
    setDb((prev) =>
      prev
        ? {
            ...prev,
            quotes: prev.quotes.map((q) => (q.id === updated.id ? updated : q)),
          }
        : prev
    );
  };

  const handleSaveQuote = async (quote: Quote) => {
    await upsertQuoteToStore(quote);
    setDb((prev) => {
      if (!prev) return prev;
      const exists = prev.quotes.some((q) => q.id === quote.id);
      const { clients: nextClients } = upsertClientRecordFromQuote(
        prev.clients ?? [],
        quote
      );
      return {
        ...prev,
        quotes: exists
          ? prev.quotes.map((q) => (q.id === quote.id ? quote : q))
          : [quote, ...prev.quotes],
        clients: nextClients,
      };
    });
    setEditingQuote(quote);
    setPrefilledClient(null);
  };

  const handleDeleteQuote = async (id: string) => {
    await deleteQuoteFromStore(id);
    setDb((prev) =>
      prev ? { ...prev, quotes: prev.quotes.filter((q) => q.id !== id) } : prev
    );
  };

  const handleMarkFeedbackRead = async (quote: Quote, feedbackId: string) => {
    const updated: Quote = {
      ...quote,
      clientFeedbacks: (quote.clientFeedbacks ?? []).map((fb) =>
        fb.id === feedbackId ? { ...fb, readByAdmin: true } : fb
      ),
      updatedAt: new Date().toISOString(),
    };
    await upsertQuoteToStore(updated);
    setDb((prev) =>
      prev
        ? {
            ...prev,
            quotes: prev.quotes.map((q) => (q.id === updated.id ? updated : q)),
          }
        : prev
    );
  };

  const handleUpdateQuoteMeta = async (updatedQuote: Quote) => {
    const stamped: Quote = {
      ...updatedQuote,
      updatedAt: new Date().toISOString(),
    };
    await upsertQuoteToStore(stamped);
    setDb((prev) =>
      prev
        ? {
            ...prev,
            quotes: prev.quotes.map((q) => (q.id === stamped.id ? stamped : q)),
          }
        : prev
    );
  };

  const navItems: { id: NavSection; label: string; icon: React.ReactNode }[] = [
    {
      id: 'funnel',
      label: 'Painel & Funil',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'new_quote',
      label: 'Novo Orçamento',
      icon: <FilePlus2 className="w-4 h-4" />,
    },
    {
      id: 'clients',
      label: 'Clientes',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'catalog',
      label: 'Catálogo & Sobras',
      icon: <Package className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: 'Configurações (Admin)',
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  const handleNavClick = (id: NavSection) => {
    triggerHapticFeedback('light');
    if (id === 'new_quote' && activeSection !== 'new_quote') {
      setEditingQuote(null);
      setPrefilledClient(null);
      setBuilderInstanceKey((k) => k + 1);
    }
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden bg-[#111827] text-white px-4 h-16 flex items-center justify-between gap-2 border-b border-slate-800 sticky top-0 z-40">
        <ForzaLogo
          logoUrl={state.settings.logoUrl}
          companyName={state.settings.companyName}
          slogan={state.settings.slogan}
          variant="dark"
          compact
        />
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Responsive Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'fixed inset-0 top-16 z-30 flex' : 'hidden'
        } lg:flex lg:w-[272px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#111827] text-white flex-col justify-between border-r border-slate-800`}
      >
        <div className="p-5 space-y-6">
          <div className="hidden lg:block pb-4 border-b border-slate-800">
            <ForzaLogo
              logoUrl={state.settings.logoUrl}
              companyName={state.settings.companyName}
              slogan={state.settings.slogan}
              variant="dark"
            />
          </div>

          <nav aria-label="Menu principal" className="space-y-1.5">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#00A8E8] text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-slate-800 space-y-2.5">
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={handleLock}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-700 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Bloquear Acesso Interno</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
        <OfflineIndicator justSynced={justSyncedOffline} />

        {stockNotice && (
          <div
            role="status"
            className="mb-6 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800"
          >
            {stockNotice}
          </div>
        )}

        {activeSection === 'funnel' && (
          <DashboardFunnel
            quotes={state.quotes}
            leftovers={state.leftovers}
            settings={state.settings}
            onCreateNewQuote={() => {
              setEditingQuote(null);
              setPrefilledClient(null);
              setBuilderInstanceKey((k) => k + 1);
              setActiveSection('new_quote');
            }}
            onEditQuote={(quote) => {
              setPrefilledClient(null);
              setEditingQuote(quote);
              setBuilderInstanceKey((k) => k + 1);
              setActiveSection('new_quote');
            }}
            onPreviewPublicQuote={(quote) => setPreviewQuote(quote)}
            onChangeStatus={handleChangeQuoteStatus}
            onChangeExecutionStage={handleChangeExecutionStage}
            onUpdateQuoteMeta={handleUpdateQuoteMeta}
            onMarkFeedbackRead={handleMarkFeedbackRead}
            onDeleteQuote={handleDeleteQuote}
          />
        )}

        {activeSection === 'new_quote' && (
          <QuoteBuilder
            key={builderInstanceKey}
            initialQuote={editingQuote}
            initialClient={prefilledClient}
            clients={state.clients}
            settings={state.settings}
            brands={state.brands}
            products={state.products}
            glassTypes={state.glassTypes}
            finishColors={state.finishColors}
            leftovers={state.leftovers}
            onSaveQuote={handleSaveQuote}
            onPreviewPublicQuote={(quote) => setPreviewQuote(quote)}
            onCancel={() => setActiveSection('funnel')}
          />
        )}

        {activeSection === 'clients' && (
          <ClientsManager
            clients={state.clients}
            quotes={state.quotes}
            onSaveClient={async (clientRecord) => {
              await upsertClientToStore(clientRecord);
              setDb((prev) => {
                if (!prev) return prev;
                const exists = prev.clients.some((c) => c.id === clientRecord.id);
                return {
                  ...prev,
                  clients: exists
                    ? prev.clients.map((c) =>
                        c.id === clientRecord.id ? clientRecord : c
                      )
                    : [clientRecord, ...prev.clients],
                };
              });
            }}
            onDeleteClient={async (id) => {
              await deleteClientFromStore(id);
              setDb((prev) =>
                prev
                  ? { ...prev, clients: prev.clients.filter((c) => c.id !== id) }
                  : prev
              );
            }}
            onStartQuoteForClient={(clientRecord) => {
              setEditingQuote(null);
              setPrefilledClient(clientRecord);
              setBuilderInstanceKey((k) => k + 1);
              setActiveSection('new_quote');
            }}
          />
        )}

        {activeSection === 'catalog' && (
          <CatalogLeftovers
            brands={state.brands}
            products={state.products}
            glassTypes={state.glassTypes}
            finishColors={state.finishColors}
            leftovers={state.leftovers}
            onSaveBrand={async (brand: PartnerBrand) => {
              await upsertBrandToStore(brand);
              setDb((prev) => {
                if (!prev) return prev;
                const exists = prev.brands.some((b) => b.id === brand.id);
                return {
                  ...prev,
                  brands: exists
                    ? prev.brands.map((b) => (b.id === brand.id ? brand : b))
                    : [...prev.brands, brand],
                };
              });
            }}
            onDeleteBrand={async (id) => {
              await deleteBrandFromStore(id);
              setDb((prev) =>
                prev
                  ? { ...prev, brands: prev.brands.filter((b) => b.id !== id) }
                  : prev
              );
            }}
            onSaveProduct={async (product: CatalogProduct) => {
              await upsertProductToStore(product);
              setDb((prev) => {
                if (!prev) return prev;
                const exists = prev.products.some((p) => p.id === product.id);
                return {
                  ...prev,
                  products: exists
                    ? prev.products.map((p) => (p.id === product.id ? product : p))
                    : [...prev.products, product],
                };
              });
            }}
            onDeleteProduct={async (id) => {
              await deleteProductFromStore(id);
              setDb((prev) =>
                prev
                  ? { ...prev, products: prev.products.filter((p) => p.id !== id) }
                  : prev
              );
            }}
            onSaveGlassType={async (glass: GlassType) => {
              await upsertGlassTypeToStore(glass);
              setDb((prev) => {
                if (!prev) return prev;
                const exists = prev.glassTypes.some((g) => g.id === glass.id);
                return {
                  ...prev,
                  glassTypes: exists
                    ? prev.glassTypes.map((g) => (g.id === glass.id ? glass : g))
                    : [...prev.glassTypes, glass],
                };
              });
            }}
            onDeleteGlassType={async (id) => {
              await deleteGlassTypeFromStore(id);
              setDb((prev) =>
                prev
                  ? { ...prev, glassTypes: prev.glassTypes.filter((g) => g.id !== id) }
                  : prev
              );
            }}
            onSaveFinishColor={async (color: FinishColor) => {
              await upsertFinishColorToStore(color);
              setDb((prev) => {
                if (!prev) return prev;
                const exists = prev.finishColors.some((c) => c.id === color.id);
                return {
                  ...prev,
                  finishColors: exists
                    ? prev.finishColors.map((c) => (c.id === color.id ? color : c))
                    : [...prev.finishColors, color],
                };
              });
            }}
            onDeleteFinishColor={async (id) => {
              await deleteFinishColorFromStore(id);
              setDb((prev) =>
                prev
                  ? {
                      ...prev,
                      finishColors: prev.finishColors.filter((c) => c.id !== id),
                    }
                  : prev
              );
            }}
            onSaveLeftover={async (leftover: LeftoverStockItem) => {
              await upsertLeftoverToStore(leftover);
              setDb((prev) => {
                if (!prev) return prev;
                const exists = prev.leftovers.some((l) => l.id === leftover.id);
                return {
                  ...prev,
                  leftovers: exists
                    ? prev.leftovers.map((l) => (l.id === leftover.id ? leftover : l))
                    : [leftover, ...prev.leftovers],
                };
              });
            }}
            onDeleteLeftover={async (id) => {
              await deleteLeftoverFromStore(id);
              setDb((prev) =>
                prev
                  ? {
                      ...prev,
                      leftovers: prev.leftovers.filter((l) => l.id !== id),
                    }
                  : prev
              );
            }}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsAdmin
            settings={state.settings}
            onSaveSettings={async (newSettings) => {
              await saveSettingsToStore(newSettings);
              setDb((prev) => (prev ? { ...prev, settings: newSettings } : prev));
            }}
            onReloadFromDatabase={loadWorkspace}
          />
        )}
      </main>
    </div>
  );
}
