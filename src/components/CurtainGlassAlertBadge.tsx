import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Info,
  ShieldAlert,
} from 'lucide-react';
import type { CurtainGlassRecommendation } from '../utils/calculations';
import { formatMeters } from '../utils/calculations';

interface CurtainGlassAlertBadgeProps {
  recommendation: CurtainGlassRecommendation;
  audience: 'internal' | 'client';
  onApplyRecommended10mm?: () => void;
  recommended10mmLabel?: string;
  compact?: boolean;
}

export const CurtainGlassAlertBadge: React.FC<CurtainGlassAlertBadgeProps> = ({
  recommendation,
  audience,
  onApplyRecommended10mm,
  recommended10mmLabel,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!recommendation.applies) return null;

  if (recommendation.status === 'unverified') {
    if (audience === 'client') return null;
    return (
      <div
        data-glass-norm-status="unverified"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600"
      >
        <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span>
          Informe o <strong>Andar</strong> acima para validar a recomendação de espessura (8mm / 10mm).
        </span>
      </div>
    );
  }

  if (recommendation.status === 'compliant') {
    return (
      <div data-glass-norm-status="compliant" className="space-y-1.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          data-glass-norm-toggle="compliant"
          className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 text-emerald-800 font-semibold transition-colors cursor-pointer ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            {audience === 'client'
              ? `Especificação técnica verificada${
                  recommendation.floorLevel !== null
                    ? ` (${recommendation.floorLabel})`
                    : ''
                }`
              : `Especificação compatível (${recommendation.selectedThicknessMm ?? recommendation.recommendedMinThicknessMm}mm · ${recommendation.floorLabel})`}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-emerald-600 transition-transform duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        {expanded && (
          <div
            data-glass-norm-details="true"
            className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 text-xs text-slate-700 leading-relaxed space-y-1"
          >
            <div className="font-semibold text-slate-900">
              Referência {recommendation.normReference}
            </div>
            <p>
              {audience === 'internal'
                ? recommendation.detailedInternalNote
                : recommendation.detailedClientNote}
            </p>
          </div>
        )}
      </div>
    );
  }

  // Warning state: discreet red clickable alert button that opens details ONLY on click
  return (
    <div data-glass-norm-status="warning" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          data-glass-norm-toggle="warning"
          className={`inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 font-semibold transition-colors cursor-pointer ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
          <span>
            {audience === 'internal'
              ? 'Alerta Técnico: Vidro abaixo do recomendado'
              : `Nota Técnica do Vidro${
                  recommendation.floorLevel !== null
                    ? ` (${recommendation.floorLabel})`
                    : ''
                }`}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-red-600 transition-transform duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {expanded && (
        <div
          data-glass-norm-details="true"
          className="p-3.5 rounded-xl bg-red-50/60 border border-red-200 text-xs text-slate-800 space-y-2 leading-relaxed"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="font-bold text-red-900">
                Recomendação Técnica ({recommendation.normReference}):{' '}
                {recommendation.recommendedSpecLabel}
              </div>
              <div className="text-[11px] text-slate-700 flex flex-wrap gap-x-3 gap-y-0.5">
                <span>
                  Andar:{' '}
                  <strong className="text-slate-900">{recommendation.floorLabel}</strong>
                </span>
                <span>
                  Maior folha estimada:{' '}
                  <strong className="font-mono text-slate-900">
                    ~{formatMeters(recommendation.maxSheetWidthMeters)} ×{' '}
                    {formatMeters(recommendation.heightMeters)}
                  </strong>
                </span>
                <span>
                  Vidro selecionado:{' '}
                  <strong className="text-slate-900">
                    {recommendation.selectedGlassName}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-700 pt-1 border-t border-red-200/70">
            {audience === 'internal'
              ? recommendation.detailedInternalNote
              : recommendation.detailedClientNote}
          </p>

          {audience === 'internal' && onApplyRecommended10mm && (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600">
                Deseja adequar este item automaticamente para 10mm?
              </span>
              <button
                type="button"
                data-apply-recommended-glass="true"
                onClick={onApplyRecommended10mm}
                className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
              >
                {recommended10mmLabel
                  ? `Trocar para ${recommended10mmLabel}`
                  : 'Selecionar Vidro 10mm'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subtle print-only 1-line note if printed directly without expanding */}
      {audience === 'client' && !expanded && (
        <div className="hidden print:block text-[10px] text-red-800 border-l-2 border-red-400 pl-2">
          Nota Técnica ({recommendation.normReference}): {recommendation.detailedClientNote}
        </div>
      )}
    </div>
  );
};
