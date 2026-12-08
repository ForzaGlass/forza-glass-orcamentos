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
  AlertTriangle,
  XCircle,
  ArrowUpRight,
  Copy,
  Check,
  UserPlus,
  Camera,
  Star,
  Heart,
  Lightbulb,
  UserCheck,
  CalendarClock,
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
  calculateDashboardFinancialMetrics,
  detectScheduleConflicts,
  formatCurrencyBRL,
  formatFloorLevelLabel,
  formatMeters,
  getDailyVisits,
  getNextExecutionStage,
  parseDecimalInput,
  parseLocalDateTimeMs,
  resolveEffectiveExecutionStage,
  resolveQuoteNextAction,
  resolveQuoteReceivedAmount,
  roundCurrency,
  type ScheduleConflict,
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

type FunnelFilter =
  | 'Todos'
  | 'Atrasados'
  | 'VisitasHoje'
  | 'Conflitos'
  | QuoteStatus;

interface DashboardFunnelProps {
  quotes: Quote[];
  leftovers: LeftoverStockItem[];
  settings: ForzaSettings;
  onCreateNewQuote: () => void;
  onEditQuote: (quote: Quote) => void;
  onPreviewPublicQuote: (quote: Quote) => void;
  onChangeStatus: (quote: Quote, newStatus: QuoteStatus) => void;
  onChangeExecutionStage: (quote: Quote, newStage: ProjectExecutionStage) => void;
  onUpdateQuoteMeta?: (updatedQuote: Quote) => Promise<void> | void;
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

const QUICK_NEXT_ACTIONS = [
  'Retornar amanhã',
  'Agendar visita',
  'Iniciar execução',
  'Enviar proposta atualizada',
];

export const DashboardFunnel: React.FC<DashboardFunnelProps> = ({
  quotes,
  leftovers,
  settings,
  onCreateNewQuote,
  onEditQuote,
  onPreviewPublicQuote,
  onChangeStatus,
  onChangeExecutionStage,
  onUpdateQuoteMeta,
  onMarkFeedbackRead,
  onDeleteQuote,
}) => {
  const [statusFilter, setStatusFilter] = useState<FunnelFilter>('Todos');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedRegistrationLink, setCopiedRegistrationLink] = useState(false);
  const [dispatchQuote, setDispatchQuote] = useState<Quote | null>(null);

  // Inline follow-up & payment control editor per quote
  const [editingMetaQuoteId, setEditingMetaQuoteId] = useState<string | null>(null);
  const [metaAssignedTo, setMetaAssignedTo] = useState('');
  const [metaNextContactAt, setMetaNextContactAt] = useState('');
  const [metaNextActionLabel, setMetaNextActionLabel] = useState('');
  const [metaAmountReceived, setMetaAmountReceived] = useState('');
  const [savingMetaQuoteId, setSavingMetaQuoteId] = useState<string | null>(null);

  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(950);
  const {
    pulsingKey: pulsingDeleteKey,
    pending: pendingDelete,
    requestDelete,
    cancelDelete,
    clearPending: clearPendingDelete,
  } = useDeleteConfirmation<{ id: string }>();

  const finMetrics = useMemo(
    () => calculateDashboardFinancialMetrics(quotes),
    [quotes]
  );

  const conflicts = useMemo(() => detectScheduleConflicts(quotes), [quotes]);

  const conflictByQuoteId = useMemo(() => {
    const map = new Map<
      string,
      {
        hasVisitConflict: boolean;
        hasFollowupConflict: boolean;
        partners: string[];
        items: ScheduleConflict[];
      }
    >();
    const addEntry = (id: string, partnerName: string, conflict: ScheduleConflict) => {
      const current = map.get(id) ?? {
        hasVisitConflict: false,
        hasFollowupConflict: false,
        partners: [],
        items: [],
      };
      if (conflict.kind === 'visit') current.hasVisitConflict = true;
      if (conflict.kind === 'followup') current.hasFollowupConflict = true;
      if (!current.partners.includes(partnerName)) {
        current.partners.push(partnerName);
      }
      current.items.push(conflict);
      map.set(id, current);
    };
    for (const conflict of conflicts) {
      addEntry(conflict.quoteIdA, conflict.clientNameB, conflict);
      addEntry(conflict.quoteIdB, conflict.clientNameA, conflict);
    }
    return map;
  }, [conflicts]);

  const todayVisits = useMemo(() => getDailyVisits(quotes), [quotes]);

  const todayVisitIdSet = useMemo(
    () => new Set(todayVisits.map((v) => v.id)),
    [todayVisits]
  );

  const upcomingVisits = useMemo(() => {
    return quotes
      .filter(
        (q) =>
          q.visitDatetime &&
          q.status !== 'Perdido' &&
          !todayVisitIdSet.has(q.id) &&
          (q.status === 'Visita Agendada' ||
            q.status === 'Orçamento Enviado' ||
            q.status === 'Em Negociação')
      )
      .sort((a, b) => a.visitDatetime.localeCompare(b.visitDatetime))
      .slice(0, 5);
  }, [quotes, todayVisitIdSet]);

  const nextActionByQuoteId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveQuoteNextAction>>();
    const now = new Date();
    for (const q of quotes) {
      map.set(q.id, resolveQuoteNextAction(q, now));
    }
    return map;
  }, [quotes]);

  const overdueFollowUps = useMemo(() => {
    return quotes
      .filter((q) => nextActionByQuoteId.get(q.id)?.isOverdue)
      .sort((a, b) => {
        const msA = parseLocalDateTimeMs(a.nextContactAt) ?? 0;
        const msB = parseLocalDateTimeMs(b.nextContactAt) ?? 0;
        return msA - msB;
      });
  }, [quotes, nextActionByQuoteId]);

  const scheduledFollowUps = useMemo(() => {
    return quotes
      .filter((q) => {
        const summary = nextActionByQuoteId.get(q.id);
        return (
          summary &&
          !summary.isOverdue &&
          Boolean(summary.nextContactAt) &&
          q.status !== 'Perdido'
        );
      })
      .sort((a, b) => {
        const msA = parseLocalDateTimeMs(a.nextContactAt) ?? 0;
        const msB = parseLocalDateTimeMs(b.nextContactAt) ?? 0;
        return msA - msB;
      })
      .slice(0, 5);
  }, [quotes, nextActionByQuoteId]);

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
      if (statusFilter === 'Atrasados') {
        if (!nextActionByQuoteId.get(q.id)?.isOverdue) return false;
      } else if (statusFilter === 'VisitasHoje') {
        if (!todayVisitIdSet.has(q.id)) return false;
      } else if (statusFilter === 'Conflitos') {
        if (!conflictByQuoteId.has(q.id)) return false;
      } else if (statusFilter !== 'Todos' && q.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        q.clientName.toLowerCase().includes(term) ||
        q.quoteNumber.toLowerCase().includes(term) ||
        q.clientAddress.toLowerCase().includes(term) ||
        q.clientPhone.toLowerCase().includes(term) ||
        (q.assignedTo || '').toLowerCase().includes(term)
      );
    });
  }, [
    quotes,
    statusFilter,
    search,
    nextActionByQuoteId,
    todayVisitIdSet,
    conflictByQuoteId,
  ]);

  const handleOpenFollowupEditor = (quote: Quote) => {
    if (editingMetaQuoteId === quote.id) {
      setEditingMetaQuoteId(null);
      return;
    }
    setEditingMetaQuoteId(quote.id);
    setMetaAssignedTo(quote.assignedTo ?? '');
    setMetaNextContactAt(quote.nextContactAt ?? '');
    setMetaNextActionLabel(quote.nextActionLabel ?? '');
    setMetaAmountReceived(
      quote.amountReceived !== undefined && quote.amountReceived !== null
        ? String(quote.amountReceived).replace('.', ',')
        : ''
    );
  };

  const handleSaveFollowupMeta = async (quote: Quote) => {
    if (!onUpdateQuoteMeta) return;
    setSavingMetaQuoteId(quote.id);
    try {
      const parsedReceived = metaAmountReceived.trim()
        ? roundCurrency(Math.max(0, parseDecimalInput(metaAmountReceived)))
        : undefined;
      await onUpdateQuoteMeta({
        ...quote,
        assignedTo: metaAssignedTo.trim() || undefined,
        nextContactAt: metaNextContactAt.trim() || undefined,
        nextActionLabel: metaNextActionLabel.trim() || undefined,
        amountReceived: parsedReceived,
      });
      triggerHapticFeedback('confirm');
      triggerVisualFeedback(`meta-${quote.id}`);
      setEditingMetaQuoteId(null);
    } finally {
      setSavingMetaQuoteId(null);
    }
  };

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
    const ms = parseLocalDateTimeMs(iso);
    const d = ms !== null ? new Date(ms) : new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatTimeOnlyBR = (iso: string) => {
    if (!iso) return '';
    const ms = parseLocalDateTimeMs(iso);
    const d = ms !== null ? new Date(ms) : new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString('pt-BR', {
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

  const visitConflicts = conflicts.filter((c) => c.kind === 'visit');
  const followUpConflicts = conflicts.filter((c) => c.kind === 'followup');

  return (
    <div className="space-y-8">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Painel & Funil Comercial
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Controle de retornos, visitas do dia, recebimentos financeiros e evolução do funil.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-copy-registration-link="true"
            onClick={handleCopyRegistrationLink}
            title="Copiar link público para o cliente iniciar o pedido pelo serviço"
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

      {/* Separated 4-Part Financial & Profitability Overview */}
      <section aria-label="Resumo financeiro e lucratividade" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-800">
            Financeiro & Lucratividade
          </h2>
          <div className="text-xs text-slate-500 tabular-nums">
            Sobras em estoque:{' '}
            <span className="font-mono font-semibold text-slate-800">
              {leftovers.length} {leftovers.length === 1 ? 'retalho' : 'retalhos'}
            </span>{' '}
            ({formatMeters(leftovers.reduce((acc, l) => acc + l.lengthMeters, 0))})
          </div>
        </div>

        <div
          data-financial-summary-grid="true"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div
            data-fin-card="negotiating"
            className="bg-white border border-slate-200 rounded-xl p-5"
          >
            <div className="text-xs font-medium text-slate-500">
              Oportunidades em negociação
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatCurrencyBRL(finMetrics.negotiatingValue)}
            </div>
            <div className="mt-1 text-xs text-slate-600 tabular-nums">
              {finMetrics.negotiatingCount}{' '}
              {finMetrics.negotiatingCount === 1 ? 'em aberto' : 'em aberto'}
              {finMetrics.awaitingConfirmationCount > 0
                ? ` · ${finMetrics.awaitingConfirmationCount} aguard. conf.`
                : ''}
            </div>
            <div className="mt-0.5 font-mono text-[11px] font-medium text-[#0077A8] tabular-nums">
              Lucro previsto: {formatCurrencyBRL(finMetrics.negotiatingProfit)}
            </div>
          </div>

          <div
            data-fin-card="contracted"
            className="bg-white border border-slate-200 rounded-xl p-5"
          >
            <div className="text-xs font-medium text-slate-500">
              Valores contratados
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatCurrencyBRL(finMetrics.contractedValue)}
            </div>
            <div className="mt-1 text-xs text-slate-600 tabular-nums">
              {finMetrics.contractedCount}{' '}
              {finMetrics.contractedCount === 1 ? 'obra fechada' : 'obras fechadas'}
            </div>
            <div className="mt-0.5 font-mono text-[11px] font-medium text-emerald-700 tabular-nums">
              Lucro líquido real: {formatCurrencyBRL(finMetrics.contractedProfit)}
            </div>
          </div>

          <div
            data-fin-card="received"
            className="bg-white border border-slate-200 rounded-xl p-5"
          >
            <div className="text-xs font-medium text-slate-500">
              Valores recebidos
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {formatCurrencyBRL(finMetrics.receivedValue)}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Sinais pagos e parcelas baixadas
            </div>
          </div>

          <div
            data-fin-card="pending"
            className="bg-white border border-slate-200 rounded-xl p-5"
          >
            <div className="text-xs font-medium text-slate-500">
              Valores ainda pendentes
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {formatCurrencyBRL(finMetrics.pendingValue)}
            </div>
            <div className="mt-1 text-xs text-slate-600 tabular-nums">
              {finMetrics.pendingCount}{' '}
              {finMetrics.pendingCount === 1
                ? 'obra com saldo a receber'
                : 'obras com saldo a receber'}
            </div>
          </div>
        </div>
      </section>

      {/* Operational Control Strip: Today's Visits & Time Conflicts + Overdue / Scheduled Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Daily Visits & Schedule Conflicts */}
        <section
          data-daily-visits-section="true"
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Visitas Agendadas para Hoje
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Medições do dia e alerta automático de conflitos de horário
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                {conflicts.length > 0 && (
                  <span
                    data-schedule-conflict-summary="true"
                    className="inline-flex items-center gap-1 font-semibold text-rose-700"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>
                      {conflicts.length}{' '}
                      {conflicts.length === 1 ? 'conflito' : 'conflitos'}
                    </span>
                  </span>
                )}
                <span className="text-slate-500">{todayVisits.length} hoje</span>
              </div>
            </div>

            {conflicts.length > 0 && (
              <div
                role="alert"
                data-schedule-conflicts-alert="true"
                className="mt-3.5 p-3 rounded-lg bg-rose-50/80 border border-rose-200 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Conflitos de horário detectados na agenda</span>
                </div>
                <ul className="space-y-1 text-xs text-rose-800">
                  {visitConflicts.map((c, idx) => (
                    <li key={`vc-${idx}`}>
                      <span className="font-semibold">Visita:</span> {c.clientNameA} (
                      {formatDateTimeBR(c.datetimeA)}) × {c.clientNameB} (
                      {formatTimeOnlyBR(c.datetimeB)}) — intervalo de{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {c.diffMinutes} min
                      </span>
                    </li>
                  ))}
                  {followUpConflicts.map((c, idx) => (
                    <li key={`fc-${idx}`}>
                      <span className="font-semibold">Retorno:</span> {c.clientNameA} (
                      {formatDateTimeBR(c.datetimeA)}) × {c.clientNameB} (
                      {formatTimeOnlyBR(c.datetimeB)}) — intervalo de{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {c.diffMinutes} min
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {todayVisits.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500">
                Nenhuma visita técnica agendada para hoje.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-1">
                {todayVisits.map((visit) => {
                  const conflictInfo = conflictByQuoteId.get(visit.id);
                  return (
                    <div
                      key={visit.id}
                      data-today-visit-item={visit.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                          <span className="font-mono text-xs text-[#0077A8] tabular-nums shrink-0">
                            {formatTimeOnlyBR(visit.visitDatetime)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="truncate">{visit.clientName}</span>
                          {conflictInfo?.hasVisitConflict && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Conflito de horário</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {visit.clientAddress || 'Endereço não informado'} ·{' '}
                          {visit.assignedTo
                            ? `Resp.: ${visit.assignedTo}`
                            : 'Sem responsável'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEditQuote(visit)}
                        className="text-xs font-medium text-slate-700 hover:text-[#00A8E8] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#00A8E8] transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Abrir
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {upcomingVisits.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Próximas visitas agendadas
              </div>
              <div className="space-y-1.5">
                {upcomingVisits.map((visit) => {
                  const conflictInfo = conflictByQuoteId.get(visit.id);
                  return (
                    <div
                      key={`up-${visit.id}`}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 truncate text-slate-700">
                        <span className="font-mono font-medium text-[#0077A8] tabular-nums">
                          {formatDateTimeBR(visit.visitDatetime)}
                        </span>{' '}
                        <span className="text-slate-300">·</span>{' '}
                        <span className="font-medium text-slate-900">
                          {visit.clientName}
                        </span>
                        {conflictInfo?.hasVisitConflict && (
                          <span className="ml-1.5 font-semibold text-rose-700">
                            (Conflito)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onEditQuote(visit)}
                        className="text-[11px] font-medium text-slate-600 hover:text-[#00A8E8] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Abrir
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Right: Overdue & Scheduled Follow-ups */}
        <section
          data-followups-section="true"
          className="bg-white border border-slate-200 rounded-xl p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Controle de Próximos Contatos
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Retornos atrasados em destaque, data/hora e responsável pelo atendimento
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums">
              {overdueFollowUps.length > 0 ? (
                <span
                  data-overdue-count-label="true"
                  className="inline-flex items-center gap-1 font-bold text-rose-700"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>
                    {overdueFollowUps.length}{' '}
                    {overdueFollowUps.length === 1 ? 'atrasado' : 'atrasados'}
                  </span>
                </span>
              ) : (
                <span className="text-emerald-700 font-semibold">Em dia</span>
              )}
            </div>
          </div>

          {overdueFollowUps.length === 0 && scheduledFollowUps.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Nenhum retorno programado. Use &ldquo;Controle / Retorno&rdquo; em qualquer orçamento abaixo para definir data, horário e responsável.
            </div>
          ) : (
            <div className="space-y-3 mt-3">
              {overdueFollowUps.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-rose-700 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Retornos atrasados</span>
                  </div>
                  {overdueFollowUps.map((q) => {
                    const nextAction = nextActionByQuoteId.get(q.id)!;
                    return (
                      <div
                        key={`od-${q.id}`}
                        data-overdue-followup-item={q.id}
                        className="p-3 rounded-lg bg-rose-50/75 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-rose-700 tabular-nums">
                              {formatDateTimeBR(q.nextContactAt || '')}
                            </span>
                            <span aria-hidden="true" className="text-rose-300">
                              ·
                            </span>
                            <span className="font-semibold text-slate-900 truncate">
                              {q.clientName}
                            </span>
                            <span aria-hidden="true" className="text-rose-300">
                              ·
                            </span>
                            <span className="text-slate-700">
                              Resp.: {q.assignedTo || 'Não atribuído'}
                            </span>
                          </div>
                          <div className="text-xs font-medium text-rose-800">
                            Próxima ação: {nextAction.label} ({q.status})
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditQuote(q)}
                          className="text-xs font-semibold text-rose-800 bg-white hover:bg-rose-100/60 px-3 py-1.5 rounded-lg border border-rose-200 transition-colors whitespace-nowrap self-start sm:self-auto shrink-0 cursor-pointer"
                        >
                          Retomar agora
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {scheduledFollowUps.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Próximos retornos agendados
                  </div>
                  <div className="divide-y divide-slate-100">
                    {scheduledFollowUps.map((q) => {
                      const nextAction = nextActionByQuoteId.get(q.id)!;
                      const conflictInfo = conflictByQuoteId.get(q.id);
                      return (
                        <div
                          key={`fu-${q.id}`}
                          className="py-2 flex items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-slate-800">
                              <span className="font-mono font-semibold text-[#0077A8] tabular-nums">
                                {formatDateTimeBR(q.nextContactAt || '')}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="font-semibold truncate">
                                {q.clientName}
                              </span>
                              {conflictInfo?.hasFollowupConflict && (
                                <span className="font-semibold text-rose-700">
                                  · Conflito de retorno
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {nextAction.label} · Resp.:{' '}
                              {q.assignedTo || 'Não atribuído'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenFollowupEditor(q)}
                            className="text-[11px] font-medium text-slate-600 hover:text-[#00A8E8] px-2.5 py-1 rounded-lg border border-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Atualizar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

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
                      &ldquo;{feedback.message}&rdquo;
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

      {/* Funil de Orçamentos (Cliente · Situação · Próxima ação) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Orçamentos no Funil
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Visão objetiva por Cliente, Situação e Próxima Ação
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente, responsável ou código..."
              aria-label="Buscar orçamentos"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
            />
          </div>
        </div>

        {/* Segmented filter bar: Operational filters + Quote Statuses */}
        <div
          role="tablist"
          aria-label="Filtrar orçamentos por status e agenda"
          className="flex flex-wrap items-center gap-1 p-1.5 bg-slate-100 rounded-xl"
        >
          {(
            [
              { id: 'Todos', label: 'Todos', count: quotes.length },
              {
                id: 'Atrasados',
                label: 'Retornos Atrasados',
                count: overdueFollowUps.length,
                highlightDanger: overdueFollowUps.length > 0,
              },
              {
                id: 'VisitasHoje',
                label: 'Visitas de Hoje',
                count: todayVisits.length,
              },
              {
                id: 'Conflitos',
                label: 'Conflitos',
                count: conflictByQuoteId.size,
                highlightDanger: conflictByQuoteId.size > 0,
              },
              ...QUOTE_STATUSES.map((st) => ({
                id: st,
                label: st,
                count: quotes.filter((q) => q.status === st).length,
                highlightDanger: false,
              })),
            ] as {
              id: FunnelFilter;
              label: string;
              count: number;
              highlightDanger?: boolean;
            }[]
          ).map((tab) => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-funnel-filter={tab.id}
                aria-selected={isActive}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : tab.highlightDanger
                      ? 'text-rose-700 hover:text-rose-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}{' '}
                <span
                  className={`font-mono text-[11px] tabular-nums ml-0.5 ${
                    tab.highlightDanger && !isActive ? 'text-rose-600' : 'text-slate-400'
                  }`}
                >
                  {tab.count}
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
              const nextAction =
                nextActionByQuoteId.get(quote.id) ?? resolveQuoteNextAction(quote);
              const conflictInfo = conflictByQuoteId.get(quote.id);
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

              const receivedAmount = resolveQuoteReceivedAmount(quote);
              const pendingAmount = roundCurrency(
                Math.max(0, quote.pricing.cashPricePix - receivedAmount)
              );
              const isEditingMeta = editingMetaQuoteId === quote.id;

              return (
                <div
                  key={quote.id}
                  data-funnel-quote-card={quote.id}
                  className={`p-5 space-y-3.5 transition-colors ${
                    nextAction.isOverdue
                      ? 'bg-rose-50/25 hover:bg-rose-50/45'
                      : 'hover:bg-slate-50/60'
                  }`}
                >
                  {/* Row 1: Quote identifiers/badges + Pricing summary */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 min-w-0">
                      <span className="font-mono font-semibold text-slate-800">
                        {quote.quoteNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${meta.colorClass}`}
                      >
                        {meta.icon}
                        <span>{quote.status}</span>
                      </span>
                      {quote.source === 'client_self_registration' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            data-funnel-self-reg-badge={quote.id}
                            className="inline-flex items-center gap-1 text-[#0077A8] font-semibold text-[11px]"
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
                      {quote.hasApproximateMeasures === false && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-medium">
                            Solicitado sem medidas
                          </span>
                        </>
                      )}
                      {quote.needsTechnicalVisit === true && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700 font-medium">
                            Requer visita técnica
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

                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-[11px] text-slate-500">
                        Pix à Vista · Lucro Real
                      </div>
                      <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrencyBRL(quote.pricing.cashPricePix)}
                      </div>
                      <div className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
                        Lucro: {formatCurrencyBRL(quote.pricing.netProfitAtCashPrice)}
                      </div>
                      {quote.status === 'Obra Fechada' && (
                        <div className="font-mono text-[11px] text-slate-600 tabular-nums mt-0.5">
                          Recebido:{' '}
                          <span className="text-emerald-700 font-semibold">
                            {formatCurrencyBRL(receivedAmount)}
                          </span>{' '}
                          · Pend.:{' '}
                          <span className="text-amber-700 font-semibold">
                            {formatCurrencyBRL(pendingAmount)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Full-width explicit Cliente · Situação · Próxima ação grid */}
                  <div
                    data-funnel-action-grid={quote.id}
                    className="grid grid-cols-1 md:grid-cols-3 gap-4 p-3.5 rounded-lg bg-slate-50/90 border border-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                        Cliente
                      </div>
                      <div className="font-display text-sm font-bold text-slate-900 mt-0.5 break-words">
                        {quote.clientName}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          Responsável: {quote.assignedTo || 'Não atribuído'}
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                        Situação
                      </div>
                      <div className={`text-sm font-semibold mt-0.5 ${meta.colorClass}`}>
                        {quote.status}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {quote.visitDatetime
                          ? `Visita: ${formatDateTimeBR(quote.visitDatetime)}`
                          : 'Sem visita marcada'}
                      </div>
                      {conflictInfo && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Conflito de horário com {conflictInfo.partners.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                        Próxima ação
                      </div>
                      <div
                        data-quote-next-action={quote.id}
                        className={`text-sm font-semibold mt-0.5 flex items-center gap-1.5 ${
                          nextAction.isOverdue
                            ? 'text-rose-700'
                            : nextAction.urgency === 'today'
                              ? 'text-[#0077A8]'
                              : 'text-slate-900'
                        }`}
                      >
                        {nextAction.isOverdue ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        ) : (
                          <CalendarClock className="w-3.5 h-3.5 text-[#00A8E8] shrink-0" />
                        )}
                        <span>{nextAction.label}</span>
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                        {nextAction.nextContactAt
                          ? `Retorno: ${formatDateTimeBR(nextAction.nextContactAt)}`
                          : 'Sem data de retorno'}
                        {nextAction.isOverdue && (
                          <span className="font-sans font-bold text-rose-700 ml-1.5">
                            · Atrasado
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Contact/items info + Actions bar */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 min-w-0">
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
                      {(quote.clientFeedbacks?.length ?? 0) > 0 &&
                        (() => {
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

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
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

                      {onUpdateQuoteMeta && (
                        <button
                          type="button"
                          data-toggle-followup-editor={quote.id}
                          onClick={() => handleOpenFollowupEditor(quote)}
                          aria-expanded={isEditingMeta}
                          title="Definir responsável, data/hora de retorno e valor recebido"
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            isEditingMeta || activeFeedbackKey === `meta-${quote.id}`
                              ? 'bg-[#0284C7] border-[#0284C7] text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-[#00A8E8] hover:text-[#0077A8]'
                          }`}
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>Controle / Retorno</span>
                        </button>
                      )}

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
                        title="Enviar link da proposta ao cliente via WhatsApp Business"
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

                  {/* Inline Follow-up & Received Amount Editor */}
                  {isEditingMeta && onUpdateQuoteMeta && (
                    <div
                      data-followup-editor={quote.id}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label
                            htmlFor={`meta-owner-${quote.id}`}
                            className="block text-[11px] font-semibold text-slate-700 mb-1"
                          >
                            Responsável pelo atendimento
                          </label>
                          <input
                            id={`meta-owner-${quote.id}`}
                            data-followup-owner-input={quote.id}
                            type="text"
                            value={metaAssignedTo}
                            onChange={(e) => setMetaAssignedTo(e.target.value)}
                            placeholder="Ex: Thiago, Equipe 1..."
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`meta-contact-at-${quote.id}`}
                            className="block text-[11px] font-semibold text-slate-700 mb-1"
                          >
                            Data e horário de retorno
                          </label>
                          <input
                            id={`meta-contact-at-${quote.id}`}
                            data-followup-datetime-input={quote.id}
                            type="datetime-local"
                            value={metaNextContactAt}
                            onChange={(e) => setMetaNextContactAt(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`meta-action-${quote.id}`}
                            className="block text-[11px] font-semibold text-slate-700 mb-1"
                          >
                            Próxima ação
                          </label>
                          <input
                            id={`meta-action-${quote.id}`}
                            data-followup-action-input={quote.id}
                            type="text"
                            value={metaNextActionLabel}
                            onChange={(e) => setMetaNextActionLabel(e.target.value)}
                            placeholder="Ex: Retornar amanhã"
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`meta-received-${quote.id}`}
                            className="block text-[11px] font-semibold text-slate-700 mb-1"
                          >
                            Valor já recebido (R$)
                          </label>
                          <input
                            id={`meta-received-${quote.id}`}
                            data-followup-received-input={quote.id}
                            type="text"
                            inputMode="decimal"
                            value={metaAmountReceived}
                            onChange={(e) =>
                              setMetaAmountReceived(
                                e.target.value.replace(/[^0-9.,]/g, '')
                              )
                            }
                            placeholder="Vazio usa sinal pago"
                            className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">Sugestões:</span>
                          {QUICK_NEXT_ACTIONS.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => setMetaNextActionLabel(suggestion)}
                              className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:border-[#00A8E8] hover:text-[#0077A8] cursor-pointer"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMetaQuoteId(null)}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            data-followup-save-btn={quote.id}
                            disabled={savingMetaQuoteId === quote.id}
                            onClick={() => void handleSaveFollowupMeta(quote)}
                            className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#00A8E8] hover:bg-[#0093CC] text-white cursor-pointer disabled:opacity-60"
                          >
                            {savingMetaQuoteId === quote.id
                              ? 'Salvando...'
                              : 'Salvar controle'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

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
                        <label className="sr-only" htmlFor={`stage-${quote.id}`}>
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
