import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, Smartphone, WifiOff, CheckCircle2, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../utils/usePWAInstall';
import { triggerHapticFeedback } from '../utils/haptics';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    triggerHapticFeedback('light');
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const label = isInstallable
    ? variant === 'compact'
      ? 'Instalar App'
      : 'Instalar App (Offline)'
    : isIOS
    ? variant === 'compact'
      ? 'Instalar no iPhone'
      : 'Instalar no iPhone (Offline)'
    : variant === 'compact'
    ? 'App Offline'
    : 'Acesso Offline no Celular';

  const guideModal =
    showGuideModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          >
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl text-slate-900 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-[#00A8E8]/30 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4 text-[#00A8E8]" />
                  </div>
                  <div>
                    <h3
                      id="pwa-guide-title"
                      className="font-display text-base font-bold text-slate-900"
                    >
                      Instalar Forza Glass (Modo Offline)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tenha um ícone na tela inicial e abra mesmo sem internet.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label="Fechar instruções"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#0077A8]">1.</span>
                    <span>
                      Abra o sistema no navegador <strong>Safari</strong> do seu iPhone ou iPad.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#0077A8]">2.</span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      Toque no botão <strong>Compartilhar</strong>{' '}
                      <Share className="w-3.5 h-3.5 inline text-[#00A8E8]" /> na barra inferior.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#0077A8]">3.</span>
                    <span>
                      Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#0077A8]">1.</span>
                    <span>
                      No celular (Chrome/Edge), abra o menu <strong>⋮</strong> no canto superior direito e toque em <strong>Instalar aplicativo</strong> (ou <strong>Adicionar à tela inicial</strong>).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#0077A8]">2.</span>
                    <span>
                      No computador (Chrome/Edge), clique no ícone de instalação na barra de endereço.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-[#0077A8]">3.</span>
                    <span>
                      Orçamentos, clientes, catálogo e sobras ficam salvos no aparelho quando faltar sinal e sincronizam automaticamente ao voltar a internet.
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full py-2.5 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        data-pwa-install-btn={variant}
        onClick={handleInstallClick}
        title="Instalar Forza Glass na tela inicial para acesso rápido e offline"
        className={
          variant === 'compact'
            ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-[#00A8E8]/20 border border-[#00A8E8]/40 text-cyan-200 hover:bg-[#00A8E8] hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap'
            : 'w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] rounded-xl bg-[#00A8E8]/15 border border-[#00A8E8]/40 text-xs font-semibold text-cyan-200 hover:bg-[#00A8E8] hover:text-white transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{label}</span>
      </button>

      {guideModal}
    </>
  );
};

interface OfflineIndicatorProps {
  justSynced?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  justSynced = false,
}) => {
  const isOnline = useOnlineStatus();
  const [visibleOnlineNotice, setVisibleOnlineNotice] = useState(false);

  useEffect(() => {
    if (justSynced && isOnline) {
      setVisibleOnlineNotice(true);
      const timer = window.setTimeout(() => setVisibleOnlineNotice(false), 4000);
      return () => window.clearTimeout(timer);
    }
  }, [justSynced, isOnline]);

  if (!isOnline) {
    return (
      <div
        role="status"
        data-offline-banner="true"
        className="mb-4 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Modo Offline — Seus orçamentos, clientes e catálogo continuam funcionando e salvos neste aparelho.
          </span>
        </div>
      </div>
    );
  }

  if (visibleOnlineNotice) {
    return (
      <div
        role="status"
        data-offline-synced-banner="true"
        className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2"
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>Conexão restabelecida — alterações offline sincronizadas na nuvem.</span>
      </div>
    );
  }

  return null;
};
