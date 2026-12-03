import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { triggerHapticFeedback } from '../utils/haptics';

interface ConfirmDeleteModalProps {
  open: boolean;
  title?: string;
  itemName: string;
  description?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  open,
  title = 'Tem certeza que vai excluir?',
  itemName,
  description = 'Esta ação remove o item permanentemente e não poderá ser desfeita.',
  confirmLabel = 'Sim, Excluir',
  onCancel,
  onConfirm,
}) => {
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, submitting, onCancel]);

  if (!open) return null;

  const handleConfirmClick = async () => {
    triggerHapticFeedback('danger');
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      data-confirm-delete-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onCancel();
        }
      }}
    >
      <div className="bg-white border border-rose-200 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl animate-forza-pulse">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="confirm-delete-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900"
              >
                {title}
              </h3>
              {itemName && (
                <p className="text-xs sm:text-sm font-semibold text-rose-700 mt-0.5 break-words">
                  {itemName}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Fechar confirmação"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          {description}
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-confirm-delete-btn="true"
            onClick={handleConfirmClick}
            disabled={submitting}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>{submitting ? 'Excluindo...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface PendingDeleteTarget<T> {
  key: string;
  itemName: string;
  description?: string;
  payload: T;
}

export function useDeleteConfirmation<T>() {
  const [pulsingKey, setPulsingKey] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingDeleteTarget<T> | null>(null);

  const requestDelete = (target: PendingDeleteTarget<T>) => {
    triggerHapticFeedback('danger');
    setPulsingKey(target.key);
    window.setTimeout(() => {
      setPulsingKey((curr) => (curr === target.key ? null : curr));
    }, 350);
    setPending(target);
  };

  const cancelDelete = () => setPending(null);

  return {
    pulsingKey,
    pending,
    requestDelete,
    cancelDelete,
    clearPending: () => setPending(null),
  };
}
