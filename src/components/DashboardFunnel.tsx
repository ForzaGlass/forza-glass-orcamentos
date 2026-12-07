import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  FileEdit,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  ArrowUpRight,
  Copy,
  Check,
  UserPlus,
  Camera,
  Star,
  Heart,
  Lightbulb,
} from 'lucide-react';
import {
  PROJECT_EXECUTION_STAGES,
  QUOTE_STATUSES,
  type ClientFeedback,
  type ClientFeedbackCategory,
  type ForzaSettings,
  type LeftoverStockItem,
  type ProjectExecutionStage,
  type Quote,
  type QuoteStatus,
} from '../types/forza';
import {
  formatCurrencyBRL,
  formatFloorLevelLabel,
  formatMeters,
  getNextExecutionStage,
  resolveEffectiveExecutionStage,
} from '../utils/calculations';
import {
  buildAdminFeedbackReplyWhatsAppUrl,
  buildClientProposalUrl,
  buildClientRegistrationUrl,
  buildInternalSummaryWhatsAppUrl,
} from '../utils/whatsapp';
import { triggerHapticFeedback, useActionFeedback } from '../utils/haptics';
import { ConfirmDeleteModal, useDeleteConfirmation } from './ConfirmDeleteModal';
import { WhatsAppDispatchModal } from './WhatsAppDispatchModal';

const FEEDBACK_CATEGORY_META: Record<
  ClientFeedbackCategory,
  { label: string; colorClass: string; icon: React.ReactNode }
> = {
  elogio: {
    label: 'Elogio',
    colorClass: 'text-emerald-700',
    icon: <Heart className="w-3.5 h-3.5 text-emerald-600" />,
  },
  sugestao: {
    label: 'Sugestão',
    colorClass: 'text-[#0077A8]',
    icon: <Lightbulb className="w-3.5 h-3.5 text-[#00A8E8]" />,
  },
  duvida: {
    label: 'Dúvida',
    colorClass: 'text-amber-700',
    icon: <MessageSquare className="w-3.5 h-3.5 text-amber-600" />,
  },
};

interface DashboardFunnelProps {
  quotes: Quote[];
  leftovers: LeftoverStockItem[];
  settings: ForzaSettings;
  onCreateNewQuote: () => void;
  onEditQuote: (quote: Quote) => void;
  onPreviewPublicQuote: (quote: Quote) => void;
  onChangeStatus: (quote: Quote, newStatus: QuoteStatus) => void;
  onChangeExecutionStage: (quote: Quote, newStage: ProjectExecutionStage) => void;
  onMarkFeedbackRead?: (quote: Quote, feedbackId: string) => Promise<void> | void;
  onDeleteQuote: (quoteId: string) => void;
}

const STATUS_META: Record<
  QuoteStatus,
  { colorClass: string; icon: React.ReactNode }
> = {
  'Visita Agendada': {
    colorClass: 'text-sky-700',
    icon: <Calendar className="w-3.5 h-3.5 text-[#00A8E8]" />,
  },
  'Orçamento Enviado': {
    colorClass: 'text-slate-700',
    icon: <Send className="w-3.5 h-3.5 text-slate-500" />,
  },
  'Em Negociação': {
    colorClass: 'text-amber-700',
    icon: <Clock className="w-3.5 h-3.5 text-amber-600" />,
  },
  'Aguardando Confirmação': {
    colorClass: 'text-cyan-800',
    icon: <AlertCircle className="w-3.5 h-3.5 text-[#00A8E8]" />,
  },
  'Obra Fechada': {
    colorClass: 'text-emerald-700',
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />,
  },
  Perdido: {
    colorClass: 'text-rose-700',
    icon: <XCircle className="w-3.5 h-3.5 text-rose-500" />,
  },
};

export const DashboardFunnel: React.FC<DashboardFunnelProps> = ({
  quotes,
  leftovers,
  settings,
  onCreateNewQuote,
  onEditQuote,
  onPreviewPublicQuote,
  onChangeStatus,
  onChangeExecutionStage,
  onMarkFeedbackRead,
  onDeleteQuote,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Todos' | QuoteStatus>('Todos');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedRegistrationLink, setCopiedRegistrationLink] = useState(false);
  const [dispatchQuote, setDispatchQuote] = useState<Quote | null>(null);
  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(950);
  const {
    pulsingKey: pulsingDeleteKey,
    pending: pendingDelete,
    requestDelete,
    cancelDelete,
    clearPending: clearPendingDelete,
  } = useDeleteConfirmation<{ id: string }>();

  const metrics = useMemo(() => {
    const active = quotes.filter((q) => q.status !== 'Perdido');
    const awaiting = quotes.filter((q) => q.status === 'Aguardando Confirmação');
    const closed = quotes.filter((q) => q.status === 'Obra Fechada');
    const closedTotal = closed.reduce((sum, q) => sum + q.pricing.cashPricePix, 0);
    const closedProfit = closed.reduce(
      (sum, q) => sum + q.pricing.netProfitAtCashPrice,
      0
    );
    const pipelineValue = active
      .filter((q) => q.status !== 'Obra Fechada')
      .reduce((sum, q) => sum + q.pricing.cashPricePix, 0);

    return {
      totalActive: active.length,
      awaitingCount: awaiting.length,
      closedCount: closed.length,
      closedTotal,
      closedProfit,
      pipelineValue,
    };
  }, [quotes]);

  const scheduledVisits = useMemo(() => {
    return quotes
      .filter(
        (q) =>
          q.visitDatetime &&
          (q.status === 'Visita Agendada' ||
            q.status === 'Orçamento Enviado' ||
            q.status === 'Em Negociação')
      )
      .sort((a, b) => a.visitDatetime.localeCompare(b.visitDatetime))
      .slice(0, 6);
  }, [quotes]);

  const clientFeedbackEntries = useMemo(() => {
    const entries: { quote: Quote; feedback: ClientFeedback }[] = [];
    for (const q of quotes) {
      for (const fb of q.clientFeedbacks ?? []) {
        entries.push({ quote: q, feedback: fb });
      }
    }
    return entries.sort((a, b) =>
      b.feedback.createdAt.localeCompare(a.feedback.createdAt)
    );
  }, [quotes]);

  const unreadFeedbackCount = useMemo(
    () => clientFeedbackEntries.filter((entry) => !entry.feedback.readByAdmin).length,
    [clientFeedbackEntries]
  );

  const filteredQuotes = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quotes.filter((q) => {
      if (statusFilter !== 'Todos' && q.status !== statusFilter) return false;
      if (!term) return true;
      return (
        q.clientName.toLowerCase().includes(term) ||
        q.quoteNumber.toLowerCase().includes(term) ||
        q.clientAddress.toLowerCase().includes(term) ||
        q.clientPhone.toLowerCase().includes(term)
      );
    });
  }, [quotes, statusFilter, search]);

  const handleCopyLink = async (quote: Quote) => {
    const url = buildClientProposalUrl(quote.publicToken);
    triggerHapticFeedback('confirm');
    triggerVisualFeedback(`copy-${quote.id}`);
    setCopiedId(quote.id);
    setTimeout(() => setCopiedId(null), 2000);
    try {
      await navigator.clipboard?.writeText(url);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmDeleteQuote = () => {
    if (!pendingDelete) return;
    onDeleteQuote(pendingDelete.payload.id);
    triggerHapticFeedback('light');
    clearPendingDelete();
  };

  const formatDateTimeBR = (iso: string) => {
    if (!iso) return 'Não agendada';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleCopyRegistrationLink = async () => {
    const url = buildClientRegistrationUrl();
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('copy-reg-link');
    setCopiedRegistrationLink(true);
    setTimeout(() => setCopiedRegistrationLink(false), 2500);
    try {
      await navigator.clipboard?.writeText(url);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Painel & Funil Comercial
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Visitas técnicas, aprovação de propostas e liberação de estoque ao fechar obra.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-copy-registration-link="true"
            onClick={handleCopyRegistrationLink}
            title="Copiar link público para o cliente preencher os dados da cotação"
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              copiedRegistrationLink || activeFeedbackKey === 'copy-reg-link'
                ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                : 'bg-white border-slate-200 hover:border-[#00A8E8] text-slate-700'
            }`}
          >
            {copiedRegistrationLink || activeFeedbackKey === 'copy-reg-link' ? (
              <>
                <Check className="w-4 h-4" />
                <span>Link de Cadastro Copiado!</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4 text-[#00A8E8]" />
                <span>Link de Cadastro (Cliente)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onCreateNewQuote}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Orçamento</span>
          </button>
        </div>
      </div>

      {/* KPI Strip - Single-level hairline borders, tabular numerals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Em Negociação / Funil</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrencyBRL(metrics.pipelineValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.totalActive} orçamentos ativos
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Aguardando Confirmação</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#00A8E8] tabular-nums">
            {metrics.awaitingCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Aprovados pelo cliente no link
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Obras Fechadas</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatCurrencyBRL(metrics.closedTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Lucro líquido: {formatCurrencyBRL(metrics.closedProfit)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Sobras Disponíveis</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {leftovers.length} {leftovers.length === 1 ? 'retalho' : 'retalhos'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Total:{' '}
            {formatMeters(leftovers.reduce((acc, l) => acc + l.lengthMeters, 0))}
          </div>
        </div>
      </div>

      {/* Agenda de Visitas Técnicas */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Agenda de Visitas Técnicas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Próximas medições e atendimentos em obra
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {scheduledVisits.length} agendadas
          </span>
        </div>

        {scheduledVisits.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Nenhuma visita técnica agendada no momento.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {scheduledVisits.map((visit) => (
              <div
                key={visit.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <span className="font-mono text-xs text-[#00A8E8] tabular-nums shrink-0">
                      {formatDateTimeBR(visit.visitDatetime)}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="truncate">{visit.clientName}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                    {visit.clientAddress || 'Endereço não informado'} ·{' '}
                    {visit.clientPhone || 'Sem telefone'} · {visit.status}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditQuote(visit)}
                  className="text-xs font-medium text-slate-700 hover:text-[#00A8E8] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#00A8E8] transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Abrir Orçamento
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Voz do Cliente · Elogios, Sugestões & Feedbacks */}
      <section
        data-admin-feedbacks-section="true"
        className="bg-white border border-slate-200 rounded-xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Voz do Cliente · Elogios, Sugestões & Dúvidas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Recados e avaliações enviados diretamente pelos clientes no link da proposta
            </p>
          </div>
          <div className="text-xs font-mono text-slate-500 tabular-nums">
            {unreadFeedbackCount > 0 ? (
              <span className="font-semibold text-[#0077A8]">
                {unreadFeedbackCount}{' '}
                {unreadFeedbackCount === 1 ? 'novo recado' : 'novos recados'}
              </span>
            ) : (
              <span>
                {clientFeedbackEntries.length}{' '}
                {clientFeedbackEntries.length === 1 ? 'recebido' : 'recebidos'}
              </span>
            )}
          </div>
        </div>

        {clientFeedbackEntries.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">
            Nenhum feedback enviado ainda. Quando o cliente responder no link da proposta, os elogios e sugestões aparecem aqui.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {clientFeedbackEntries.map(({ quote, feedback }) => {
              const catMeta = FEEDBACK_CATEGORY_META[feedback.category];
              const isUnread = !feedback.readByAdmin;
              return (
                <div
                  key={feedback.id}
                  data-admin-feedback-item={feedback.id}
                  data-feedback-unread={isUnread ? 'true' : 'false'}
                  className={`py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isUnread ? 'bg-cyan-50/35 -mx-5 px-5' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${catMeta.colorClass}`}
                      >
                        {catMeta.icon}
                        <span>{catMeta.label}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{feedback.rating}/5</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-700">
                        {quote.quoteNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 truncate">
                        {feedback.authorName || quote.clientName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeBR(feedback.createdAt)}
                      </span>
                      {isUnread && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#0077A8]">Novo</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed">
                      “{feedback.message}”
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isUnread && onMarkFeedbackRead && (
                      <button
                        type="button"
                        data-mark-feedback-read={feedback.id}
                        onClick={() => {
                          triggerHapticFeedback('confirm');
                          triggerVisualFeedback(`read-${feedback.id}`);
                          void onMarkFeedbackRead(quote, feedback.id);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                          activeFeedbackKey === `read-${feedback.id}`
                            ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                            : 'bg-white border-slate-200 hover:border-[#00A8E8] text-slate-700 hover:text-[#0077A8]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Marcar como lido</span>
                      </button>
                    )}

                    <a
                      href={buildAdminFeedbackReplyWhatsAppUrl(quote, feedback, settings)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => triggerHapticFeedback('light')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#00A8E8] hover:bg-[#0093CC] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Responder no WhatsApp</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => onPreviewPublicQuote(quote)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-200 bg-white hover:border-[#00A8E8] text-xs font-medium text-slate-700 hover:text-[#00A8E8] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir Proposta</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Funil de Orçamentos */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Orçamentos no Funil
          </h2>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente, código ou endereço..."
              aria-label="Buscar orçamentos"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
            />
          </div>
        </div>

        {/* Segmented status filter bar */}
        <div
          role="tablist"
          aria-label="Filtrar orçamentos por status"
          className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
        >
          {(['Todos', ...QUOTE_STATUSES] as const).map((status) => {
            const count =
              status === 'Todos'
                ? quotes.length
                : quotes.filter((q) => q.status === status).length;
            const isActive = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}{' '}
                <span className="font-mono text-[11px] text-slate-400 tabular-nums ml-0.5">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {filteredQuotes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm text-slate-600">
              Nenhum orçamento encontrado para este filtro.
            </p>
            <button
              type="button"
              onClick={onCreateNewQuote}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00A8E8] text-white text-xs font-semibold hover:bg-[#0093CC] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Criar Primeiro Orçamento</span>
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {filteredQuotes.map((quote) => {
              const meta = STATUS_META[quote.status];
              const hasReused = quote.items.some((i) => Boolean(i.reusedLeftoverId));
              const generatedLeftoverMeters = quote.items.reduce(
                (acc, i) =>
                  acc +
                  (i.cutPlan.newLeftoverMeters >= 0.25
                    ? i.cutPlan.newLeftoverMeters * Math.max(1, i.quantity)
                    : 0),
                0
              );

              const isApprovedOrClosed =
                quote.status === 'Aguardando Confirmação' ||
                quote.status === 'Obra Fechada';
              const effectiveStage = resolveEffectiveExecutionStage(
                quote.status,
                quote.executionStage
              );
              const nextStage = getNextExecutionStage(effectiveStage);
              const nextStageInfo = nextStage
                ? PROJECT_EXECUTION_STAGES.find((s) => s.id === nextStage)
                : null;
              const currentStageInfo =
                PROJECT_EXECUTION_STAGES.find((s) => s.id === effectiveStage) ??
                PROJECT_EXECUTION_STAGES[0];

              return (
                <div
                  key={quote.id}
                  data-funnel-quote-card={quote.id}
                  className="p-5 space-y-3.5 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">
                          {quote.quoteNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`inline-flex items-center gap-1 font-semibold ${meta.colorClass}`}>
                          {meta.icon}
                          <span>{quote.status}</span>
                        </span>
                        {quote.source === 'client_self_registration' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              data-funnel-self-reg-badge={quote.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-[#0077A8] font-semibold text-[11px]"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>Pré-cadastro</span>
                              {quote.propertyType === 'predio' &&
                              quote.floorLevel !== null &&
                              quote.floorLevel !== undefined
                                ? ` · ${formatFloorLevelLabel(quote.floorLevel)}`
                                : ''}
                            </span>
                          </>
                        )}
                        {quote.leadPhotos && quote.leadPhotos.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 font-medium">
                            <Camera className="w-3 h-3 text-[#00A8E8]" />
                            <span>
                              {quote.leadPhotos.length}{' '}
                              {quote.leadPhotos.length === 1 ? 'foto' : 'fotos'}
                            </span>
                          </span>
                        )}
                        {quote.stockCommitted && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 font-medium">
                              Estoque baixado/atualizado
                            </span>
                          </>
                        )}
                        {quote.approvalCode && isApprovedOrClosed && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              data-funnel-approval-code={quote.id}
                              className="font-mono font-semibold text-[#0077A8]"
                            >
                              Protocolo {quote.approvalCode}
                            </span>
                          </>
                        )}
                        {quote.clientDocument && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-600">
                              CPF/CNPJ: {quote.clientDocument}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="font-display text-base font-bold text-slate-900 truncate">
                        {quote.clientName}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span>{quote.clientPhone || 'Sem telefone'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-md">
                          {quote.clientAddress || 'Sem endereço'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {quote.items.length}{' '}
                          {quote.items.length === 1 ? 'item' : 'itens'}
                        </span>
                        {(hasReused || generatedLeftoverMeters > 0) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-600 tabular-nums">
                              {hasReused ? 'Reaproveita sobra' : ''}
                              {hasReused && generatedLeftoverMeters > 0 ? ' / ' : ''}
                              {generatedLeftoverMeters > 0
                                ? `Gera ${formatMeters(generatedLeftoverMeters)} de sobra`
                                : ''}
                            </span>
                          </>
                        )}
                        {(quote.clientFeedbacks?.length ?? 0) > 0 && (() => {
                          const totalFb = quote.clientFeedbacks!.length;
                          const unreadFb = quote.clientFeedbacks!.filter(
                            (fb) => !fb.readByAdmin
                          ).length;
                          return (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                data-quote-feedback-indicator={quote.id}
                                className="inline-flex items-center gap-1 font-medium text-[#0077A8] tabular-nums"
                              >
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                <span>
                                  {totalFb}{' '}
                                  {totalFb === 1 ? 'feedback' : 'feedbacks'}
                                  {unreadFb > 0 ? ` (${unreadFb} novo)` : ''}
                                </span>
                              </span>
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Right side: financials & actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="text-[11px] text-slate-500">
                          Pix à Vista · Lucro Real
                        </div>
                        <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(quote.pricing.cashPricePix)}
                        </div>
                        <div className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
                          Lucro: {formatCurrencyBRL(quote.pricing.netProfitAtCashPrice)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="sr-only" htmlFor={`status-${quote.id}`}>
                          Alterar status de {quote.clientName}
                        </label>
                        <select
                          id={`status-${quote.id}`}
                          value={quote.status}
                          onChange={(e) =>
                            onChangeStatus(quote, e.target.value as QuoteStatus)
                          }
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                        >
                          {QUOTE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => onEditQuote(quote)}
                          title="Editar orçamento"
                          aria-label={`Editar orçamento ${quote.quoteNumber}`}
                          className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:border-[#00A8E8] hover:text-[#00A8E8] transition-colors cursor-pointer"
                        >
                          <FileEdit className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onPreviewPublicQuote(quote)}
                          title="Abrir proposta pública"
                          aria-label={`Abrir proposta pública ${quote.quoteNumber}`}
                          className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:border-[#00A8E8] hover:text-[#00A8E8] transition-colors cursor-pointer"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyLink(quote)}
                          title="Copiar link público da proposta"
                          aria-label={`Copiar link da proposta ${quote.quoteNumber}`}
                          className={`p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border cursor-pointer ${
                            copiedId === quote.id ||
                            activeFeedbackKey === `copy-${quote.id}`
                              ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-[#00A8E8] hover:text-[#00A8E8] transition-colors'
                          }`}
                        >
                          {copiedId === quote.id ||
                          activeFeedbackKey === `copy-${quote.id}` ? (
                            <Check className="w-4 h-4 text-white" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          data-funnel-whatsapp-client={quote.id}
                          onClick={() => {
                            triggerHapticFeedback('light');
                            setDispatchQuote(quote);
                          }}
                          title="Enviar proposta ao cliente via WhatsApp Business"
                          aria-label={`Enviar proposta de ${quote.clientName} no WhatsApp`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00A8E8] hover:bg-[#0093CC] text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Cliente</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>

                        <a
                          href={buildInternalSummaryWhatsAppUrl(quote, settings)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Enviar resumo técnico interno para equipe"
                          aria-label={`Enviar resumo técnico interno de ${quote.quoteNumber} no WhatsApp`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          <span>Equipe</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </a>

                        <button
                          type="button"
                          data-delete-quote-btn={quote.id}
                          onClick={() =>
                            requestDelete({
                              key: `delete-${quote.id}`,
                              itemName: `${quote.quoteNumber} · ${quote.clientName}`,
                              payload: { id: quote.id },
                            })
                          }
                          title="Excluir orçamento"
                          aria-label={`Excluir orçamento ${quote.quoteNumber}`}
                          className={`p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            pulsingDeleteKey === `delete-${quote.id}`
                              ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                              : 'border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isApprovedOrClosed && (
                    <div
                      data-execution-stage-bar={quote.id}
                      className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">
                          Etapa no Link do Cliente:
                        </span>
                        <span
                          className={`font-semibold ${
                            effectiveStage === 'concluido'
                              ? 'text-emerald-700'
                              : 'text-[#0077A8]'
                          }`}
                        >
                          {currentStageInfo.label}
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <label
                          className="sr-only"
                          htmlFor={`stage-${quote.id}`}
                        >
                          Etapa da obra de {quote.clientName}
                        </label>
                        <select
                          id={`stage-${quote.id}`}
                          data-execution-stage-select={quote.id}
                          value={effectiveStage}
                          onChange={(e) => {
                            triggerHapticFeedback('confirm');
                            triggerVisualFeedback(`stage-${quote.id}`);
                            onChangeExecutionStage(
                              quote,
                              e.target.value as ProjectExecutionStage
                            );
                          }}
                          className="px-3 py-2 min-h-[40px] text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                        >
                          {PROJECT_EXECUTION_STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>

                        {nextStage && nextStageInfo && (
                          <button
                            type="button"
                            data-advance-stage-btn={quote.id}
                            onClick={() => {
                              triggerHapticFeedback('confirm');
                              triggerVisualFeedback(`stage-${quote.id}`);
                              onChangeExecutionStage(quote, nextStage);
                            }}
                            className={`px-3.5 py-2 min-h-[40px] rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                              activeFeedbackKey === `stage-${quote.id}`
                                ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                                : 'bg-cyan-50/70 border-[#00A8E8]/40 text-[#0077A8] hover:bg-[#00A8E8] hover:text-white hover:border-[#00A8E8] transition-colors'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {nextStage === 'concluido'
                                ? 'Concluir Obra & Ativar Garantia'
                                : `Avançar: ${nextStageInfo.shortLabel}`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <WhatsAppDispatchModal
        open={Boolean(dispatchQuote)}
        quote={dispatchQuote}
        settings={settings}
        onClose={() => setDispatchQuote(null)}
      />

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Excluir orçamento?"
        itemName={pendingDelete?.itemName ?? ''}
        description="Tem certeza que vai excluir este orçamento do funil? Todos os itens e histórico da proposta serão removidos."
        onCancel={cancelDelete}
        onConfirm={handleConfirmDeleteQuote}
      />
    </div>
  );
};
