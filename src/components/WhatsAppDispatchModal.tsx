import React, { useState } from 'react';
import {
  Check,
  Copy,
  MessageSquare,
  Share2,
  Building2,
  X,
  ExternalLink,
  Smartphone,
} from 'lucide-react';
import type { ForzaSettings, Quote } from '../types/forza';
import {
  COMPANY_WHATSAPP_FALLBACK,
  buildClientProposalMessage,
  buildClientWhatsAppBusinessUrl,
  formatWhatsAppDisplayBR,
} from '../utils/whatsapp';
import { triggerHapticFeedback, useActionFeedback } from '../utils/haptics';

interface WhatsAppDispatchModalProps {
  open: boolean;
  quote: Quote | null;
  settings: ForzaSettings;
  onClose: () => void;
}

export const WhatsAppDispatchModal: React.FC<WhatsAppDispatchModalProps> = ({
  open,
  quote,
  settings,
  onClose,
}) => {
  const [copiedPhone, setCopiedPhone] = useState(false);
  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(1200);

  if (!open || !quote) return null;

  const companyPhoneDisplay = formatWhatsAppDisplayBR(
    settings.whatsappTeam || COMPANY_WHATSAPP_FALLBACK
  );
  const messageText = buildClientProposalMessage(quote, settings);
  const businessPreferred = settings.whatsappBusinessPreferred ?? true;
  const bizInfo = buildClientWhatsAppBusinessUrl(quote, settings);
  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyMessage = async () => {
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('copy-wa-msg');
    try {
      await navigator.clipboard?.writeText(messageText);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyPhone = async () => {
    if (!quote.clientPhone) return;
    triggerHapticFeedback('confirm');
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 1800);
    try {
      await navigator.clipboard?.writeText(quote.clientPhone.replace(/\D/g, ''));
    } catch {
      // ignore
    }
  };

  const handleNativeShare = async () => {
    if (!canWebShare) return;
    triggerHapticFeedback('light');
    try {
      await navigator.share({
        title: `Proposta ${quote.quoteNumber} — ${settings.companyName}`,
        text: messageText,
      });
    } catch {
      // user cancelled native share
    }
  };

  const handleCopyAndOpenBusiness = async () => {
    await handleCopyMessage();
    if (bizInfo.platform === 'desktop') {
      window.location.href = bizInfo.fallbackWaUrl;
    } else {
      window.location.href = businessPreferred
        ? bizInfo.primaryUrl
        : bizInfo.fallbackWaUrl;
    }
  };

  const businessActionHref = businessPreferred
    ? bizInfo.primaryUrl
    : bizInfo.fallbackWaUrl;
  const useSameWindowIntent =
    businessPreferred &&
    (bizInfo.platform === 'android' || bizInfo.platform === 'ios');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-dispatch-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        data-whatsapp-dispatch-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <Building2 className="w-3.5 h-3.5" />
              <span>Envio via WhatsApp Business da Empresa</span>
            </div>
            <h3
              id="wa-dispatch-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Enviar Proposta {quote.quoteNumber}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de envio"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account Verification Card */}
        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="min-w-0">
            <span className="text-emerald-800 font-medium block">
              Conta oficial configurada:
            </span>
            <strong
              data-dispatch-company-phone="true"
              className="font-mono text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap block mt-0.5"
            >
              {companyPhoneDisplay}
            </strong>
            <span className="text-[11px] text-emerald-800/90 font-medium">
              {settings.companyName}
            </span>
          </div>
          <div className="sm:text-right shrink-0">
            <span className="text-slate-500 block">Cliente destino:</span>
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end mt-0.5">
              <strong className="text-slate-900 font-semibold truncate max-w-[190px]">
                {quote.clientName}
              </strong>
              {quote.clientPhone && (
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px] text-slate-700 hover:border-[#00A8E8] cursor-pointer whitespace-nowrap shrink-0"
                  title="Copiar número do cliente"
                >
                  {copiedPhone ? 'Copiado!' : quote.clientPhone}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Platform guidance note */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed flex items-start gap-2.5">
          <Smartphone className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
          <span>
            {bizInfo.platform === 'android'
              ? `No Android, o botão verde abaixo abre diretamente o WhatsApp Business (${companyPhoneDisplay}) sem usar seu WhatsApp particular.`
              : bizInfo.platform === 'ios'
              ? `No iPhone, toque em "Abrir WhatsApp Business" ou use "Escolher App (Compartilhar)" para selecionar o WhatsApp Business (${companyPhoneDisplay}).`
              : `No computador, caso o WhatsApp Web ou app abra no seu número particular, clique em "Copiar Mensagem" abaixo e cole direto no WhatsApp Business (${companyPhoneDisplay}).`}
          </span>
        </div>

        {/* Message preview */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
            <span>Prévia da mensagem com o link da proposta</span>
            <span className="font-mono text-slate-400">Sem custos internos</span>
          </div>
          <pre className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-sans text-slate-700 whitespace-pre-wrap max-h-36 overflow-y-auto leading-relaxed">
            {messageText}
          </pre>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={businessActionHref}
              {...(useSameWindowIntent
                ? {}
                : { target: '_blank', rel: 'noopener noreferrer' })}
              data-open-whatsapp-business="true"
              onClick={() => triggerHapticFeedback('confirm')}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Abrir WhatsApp Business</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>

            <button
              type="button"
              data-copy-whatsapp-message="true"
              onClick={handleCopyMessage}
              className={`inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-xl border text-xs font-bold cursor-pointer ${
                activeFeedbackKey === 'copy-wa-msg'
                  ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                  : 'bg-white border-slate-300 hover:border-[#00A8E8] text-slate-800 transition-colors'
              }`}
            >
              {activeFeedbackKey === 'copy-wa-msg' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Mensagem Copiada!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#00A8E8]" />
                  <span>Copiar Mensagem</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {canWebShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#00A8E8]" />
                <span>Escolher App (Compartilhar)</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyAndOpenBusiness}
              className="text-[11px] font-medium text-[#0077A8] hover:underline cursor-pointer ml-auto"
            >
              Copiar mensagem + abrir fallback padrão (wa.me)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
