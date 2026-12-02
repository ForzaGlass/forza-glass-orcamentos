import React from 'react';
import type { CurtainSegment, CurtainShape } from '../types/forza';

interface Cortina3DPreviewProps {
  shape: CurtainShape;
  heightMeters: number;
  segments: CurtainSegment[];
  compact?: boolean;
}

export const Cortina3DPreview: React.FC<Cortina3DPreviewProps> = ({
  shape,
  heightMeters,
  segments,
  compact = false,
}) => {
  const totalLeaves = segments.reduce((acc, s) => acc + (s.glassCount || 0), 0);
  const totalWidth = segments.reduce((acc, s) => acc + (s.widthMeters || 0), 0);

  return (
    <div
      className={`w-full bg-gradient-to-b from-slate-50 to-cyan-50/60 border border-cyan-100 rounded-2xl ${
        compact ? 'p-3' : 'p-4'
      } flex flex-col items-center`}
    >
      <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-2">
        <span className="font-bold text-[#0077A8] uppercase tracking-wider text-[11px]">
          Projeto 3D · Cortina{' '}
          {shape === 'reta' ? 'Reta (Frontal)' : `em ${shape}`}
        </span>
        <span className="bg-white px-2.5 py-0.5 rounded-full border border-cyan-200 text-slate-800 font-semibold text-[11px]">
          {totalLeaves} {totalLeaves === 1 ? 'folha' : 'folhas'} · Alt.{' '}
          {heightMeters.toFixed(2).replace('.', ',')}m
        </span>
      </div>

      <svg
        viewBox="0 0 420 215"
        className={`w-full ${compact ? 'max-w-xs' : 'max-w-md'} h-auto drop-shadow-xs`}
        fill="none"
      >
        <defs>
          <linearGradient id="fgVidro" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#e0f2fe" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.65" />
          </linearGradient>
          <linearGradient id="fgTrilho" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="50%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        </defs>

        {shape === 'reta' && (
          <g>
            <polygon points="65,32 375,62 375,68 65,38" fill="url(#fgTrilho)" />
            <polygon points="65,162 375,192 375,198 65,168" fill="url(#fgTrilho)" />
            {[0, 1, 2, 3, 4].map((i) => {
              const x1 = 122 + i * 49;
              const x2 = x1 + 47;
              const yT1 = 38 + i * 4.8;
              const yT2 = yT1 + 4.6;
              const yB1 = 162 + i * 4.8;
              const yB2 = yB1 + 4.6;
              return (
                <g key={i}>
                  <polygon
                    points={`${x1},${yT1} ${x2},${yT2} ${x2},${yB2} ${x1},${yB1}`}
                    fill="url(#fgVidro)"
                    stroke="#0284c7"
                    strokeWidth="1"
                  />
                  <line
                    x1={x1 + 8}
                    y1={yT1 + 14}
                    x2={x1 + 22}
                    y2={yT1 + 34}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    strokeOpacity="0.7"
                  />
                </g>
              );
            })}
            {/* Folhas pivotantes abertas no recolhimento esquerdo */}
            <polygon
              points="67,38 108,60 108,186 67,162"
              fill="url(#fgVidro)"
              stroke="#0369a1"
              strokeWidth="1.2"
            />
            <polygon
              points="80,40 121,62 121,188 80,164"
              fill="url(#fgVidro)"
              stroke="#0369a1"
              strokeWidth="1.2"
            />
          </g>
        )}

        {shape === 'L' && (
          <g>
            {/* Lateral em 90 graus */}
            <polygon points="48,65 140,34 140,40 48,71" fill="url(#fgTrilho)" />
            <polygon points="48,184 140,153 140,159 48,190" fill="url(#fgTrilho)" />
            {[0, 1].map((i) => {
              const x1 = 50 + i * 44;
              const x2 = x1 + 42;
              const yT1 = 71 - i * 14.5;
              const yT2 = yT1 - 14;
              const yB1 = 184 - i * 14.5;
              const yB2 = yB1 - 14;
              return (
                <polygon
                  key={i}
                  points={`${x1},${yT1} ${x2},${yT2} ${x2},${yB2} ${x1},${yB1}`}
                  fill="url(#fgVidro)"
                  stroke="#0284c7"
                  strokeWidth="1"
                />
              );
            })}

            {/* Frontal */}
            <polygon points="140,34 375,64 375,70 140,40" fill="url(#fgTrilho)" />
            <polygon points="140,153 375,183 375,189 140,159" fill="url(#fgTrilho)" />
            {[0, 1, 2, 3].map((i) => {
              const x1 = 166 + i * 51;
              const x2 = x1 + 49;
              const yT1 = 43 + i * 6.5;
              const yT2 = yT1 + 6.2;
              const yB1 = 156 + i * 6.5;
              const yB2 = yB1 + 6.2;
              return (
                <polygon
                  key={i}
                  points={`${x1},${yT1} ${x2},${yT2} ${x2},${yB2} ${x1},${yB1}`}
                  fill="url(#fgVidro)"
                  stroke="#0284c7"
                  strokeWidth="1"
                />
              );
            })}
            <polygon
              points="142,40 173,64 173,181 142,155"
              fill="url(#fgVidro)"
              stroke="#0369a1"
              strokeWidth="1.2"
            />
          </g>
        )}

        {shape === 'U' && (
          <g>
            {/* Lateral Esquerda */}
            <polygon points="38,74 114,38 114,44 38,80" fill="url(#fgTrilho)" />
            <polygon points="38,184 114,148 114,154 38,190" fill="url(#fgTrilho)" />
            <polygon
              points="40,80 112,45 112,148 40,183"
              fill="url(#fgVidro)"
              stroke="#0284c7"
              strokeWidth="1"
            />

            {/* Frontal Central */}
            <polygon points="114,38 306,38 306,44 114,44" fill="url(#fgTrilho)" />
            <polygon points="114,148 306,148 306,154 114,154" fill="url(#fgTrilho)" />
            {[0, 1, 2].map((i) => {
              const x1 = 144 + i * 53;
              const x2 = x1 + 51;
              return (
                <polygon
                  key={i}
                  points={`${x1},44 ${x2},44 ${x2},148 ${x1},148`}
                  fill="url(#fgVidro)"
                  stroke="#0284c7"
                  strokeWidth="1"
                />
              );
            })}

            {/* Lateral Direita */}
            <polygon points="306,38 382,74 382,80 306,44" fill="url(#fgTrilho)" />
            <polygon points="306,148 382,184 382,190 306,154" fill="url(#fgTrilho)" />
            <polygon
              points="308,45 380,80 380,183 308,148"
              fill="url(#fgVidro)"
              stroke="#0284c7"
              strokeWidth="1"
            />

            {/* Folha Pivotante Aberta */}
            <polygon
              points="116,44 144,67 144,171 116,148"
              fill="url(#fgVidro)"
              stroke="#0369a1"
              strokeWidth="1.2"
            />
          </g>
        )}
      </svg>

      {/* Cotas por lado */}
      <div className="w-full flex flex-wrap justify-center gap-1.5 mt-2">
        {segments.map((seg, idx) => (
          <span
            key={idx}
            className="text-[11px] bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-medium"
          >
            <strong>{seg.label}:</strong>{' '}
            {seg.widthMeters.toFixed(2).replace('.', ',')}m ({seg.glassCount}{' '}
            {seg.glassCount === 1 ? 'vidro' : 'vidros'})
          </span>
        ))}
        <span className="text-[11px] bg-[#111827] text-white px-2.5 py-1 rounded-lg font-semibold">
          Total: {totalWidth.toFixed(2).replace('.', ',')}m
        </span>
      </div>
    </div>
  );
};
