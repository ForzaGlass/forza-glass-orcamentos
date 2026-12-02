import React, { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import officialForzaSphereLogo from '../assets/images/forza_fg_sphere_1796229329519.jpg';

const LEGACY_BANNER_LOGO_HINT = '1796228938776-f9ck7h.jpg';

export function isLegacyFullBannerLogo(logoUrl?: string): boolean {
  return Boolean(logoUrl && logoUrl.includes(LEGACY_BANNER_LOGO_HINT));
}

interface ForzaWordmarkProps {
  companyName: string;
  variant: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Precision vector wordmark faithfully reproducing the wide futuristic geometric
 * typography of the original Forza Glass logo (including the crossbar-less chevron 'A'
 * in FORZA and sleeker cyan stroke weight for GLASS). Falls back to Michroma for custom names.
 */
const ForzaWordmark: React.FC<ForzaWordmarkProps> = ({
  companyName,
  variant,
  size = 'md',
}) => {
  const normalized = companyName.trim().toLowerCase();
  const isOfficialName = normalized === 'forza glass' || normalized === 'forzaglass';

  const forzaColor = variant === 'dark' ? '#FFFFFF' : '#0F172A';
  const glassColor = variant === 'dark' ? '#22B8EE' : '#0095D6';

  if (isOfficialName) {
    const svgHeightClass =
      size === 'lg'
        ? 'h-[22px] sm:h-[25px] w-auto'
        : size === 'sm'
        ? 'h-[15px] w-auto'
        : 'h-[17px] w-auto';

    return (
      <span className="inline-flex items-center">
        <span className="sr-only">{companyName}</span>
        <svg
          viewBox="0 0 268 26"
          className={svgHeightClass}
          fill="none"
          aria-hidden="true"
        >
          {/* FORZA — crisp wide architectural geometric letters */}
          <g stroke={forzaColor} strokeWidth="2.55" strokeLinecap="round" strokeLinejoin="round">
            {/* F */}
            <path d="M2.5 23.5 V2.5 H19.5 M2.5 13 H16" />
            {/* O (wide squircle) */}
            <rect x="25.5" y="2.5" width="21" height="21" rx="7.2" />
            {/* R */}
            <path d="M53.5 23.5 V2.5 H66.2 C70.4 2.5 72.8 4.8 72.8 8 C72.8 11.2 70.4 13.4 66.2 13.4 H53.5 M63.8 13.4 L73.5 23.5" />
            {/* Z */}
            <path d="M80 2.5 H100.5 L80 23.5 H100.5" />
            {/* A (signature open chevron without crossbar) */}
            <path d="M106.5 23.5 L118.2 2.5 L129.9 23.5" />
          </g>

          {/* GLASS — matching wide geometric letterforms, sleeker stroke in signature cyan */}
          <g stroke={glassColor} strokeWidth="2.05" strokeLinecap="round" strokeLinejoin="round">
            {/* G */}
            <path d="M164.2 7 C162.8 3.9 159.5 2.5 154.6 2.5 C147.8 2.5 144.2 5.6 144.2 13 C144.2 20.4 147.8 23.5 154.6 23.5 C161.2 23.5 164.8 20.6 164.8 15.2 V13.2 H155.2" />
            {/* L */}
            <path d="M172.5 2.5 V23.5 H189.5" />
            {/* A (clean crossbar) */}
            <path d="M193.5 23.5 L204.7 2.5 L215.9 23.5 M198 16.8 H211.4" />
            {/* S */}
            <path d="M239.2 6.8 C238.5 3.8 235.6 2.5 230.8 2.5 C225.4 2.5 222.2 4.4 222.2 7.6 C222.2 10.9 225.3 12 230.9 12.8 C236.6 13.6 239.8 14.9 239.8 18.4 C239.8 21.8 236.4 23.5 230.6 23.5 C225.4 23.5 222.4 21.8 221.6 18.8" />
            {/* S */}
            <path d="M264.2 6.8 C263.5 3.8 260.6 2.5 255.8 2.5 C250.4 2.5 247.2 4.4 247.2 7.6 C247.2 10.9 250.3 12 255.9 12.8 C261.6 13.6 264.8 14.9 264.8 18.4 C264.8 21.8 261.4 23.5 255.6 23.5 C250.4 23.5 247.4 21.8 246.6 18.8" />
          </g>
        </svg>
      </span>
    );
  }

  return (
    <span
      style={{ fontFamily: '"Michroma", var(--font-display), sans-serif' }}
      className={`uppercase tracking-[0.14em] truncate block ${
        size === 'lg'
          ? 'text-lg sm:text-xl'
          : size === 'sm'
          ? 'text-xs'
          : 'text-sm'
      } ${variant === 'dark' ? 'text-white' : 'text-slate-900'}`}
    >
      {companyName}
    </span>
  );
};

interface ForzaLogoProps {
  logoUrl?: string;
  companyName?: string;
  slogan?: string;
  variant?: 'dark' | 'light';
  compact?: boolean;
  size?: 'md' | 'lg';
}

export const ForzaLogo: React.FC<ForzaLogoProps> = ({
  logoUrl,
  companyName = 'Forza Glass',
  slogan = 'Seu Projeto, Nossa Missão',
  variant = 'dark',
  compact = false,
  size = 'md',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const effectiveSize: 'sm' | 'md' | 'lg' = compact ? 'sm' : size;

  const useCustomUploadedLogo =
    Boolean(logoUrl) && !isLegacyFullBannerLogo(logoUrl) && !imgError;

  const emblemSrc = useCustomUploadedLogo ? logoUrl! : officialForzaSphereLogo;

  const sphereBoxClass =
    effectiveSize === 'lg'
      ? 'h-14 w-14'
      : effectiveSize === 'sm'
      ? 'h-9 w-9'
      : 'h-12 w-12';

  const sphereFrameStyle =
    variant === 'dark'
      ? 'bg-white ring-2 ring-[#00A8E8]/45 shadow-[0_0_16px_rgba(0,168,232,0.22)]'
      : 'bg-white ring-1 ring-slate-200/90 shadow-xs';

  const cleanSlogan = slogan.trim().replace(/\.$/, '');

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`${sphereBoxClass} rounded-full overflow-hidden shrink-0 flex items-center justify-center ${sphereFrameStyle}`}
      >
        <img
          src={emblemSrc}
          alt={`Monograma FG — ${companyName}`}
          referrerPolicy="no-referrer"
          onError={() => {
            if (useCustomUploadedLogo) {
              setImgError(true);
            }
          }}
          className={`w-full h-full object-cover ${
            useCustomUploadedLogo ? '' : 'scale-[1.12]'
          }`}
        />
      </div>

      <div className="min-w-0 flex flex-col justify-center">
        <ForzaWordmark
          companyName={companyName}
          variant={variant}
          size={effectiveSize}
        />

        {!compact && cleanSlogan && (
          <div className="mt-1 flex items-center gap-1.5 min-w-0">
            <span
              aria-hidden="true"
              className={`h-[1px] shrink-0 ${
                effectiveSize === 'lg' ? 'w-5' : 'w-2.5'
              } ${variant === 'dark' ? 'bg-[#00A8E8]/75' : 'bg-[#00A8E8]/70'}`}
            />
            <span
              className={`uppercase font-medium whitespace-nowrap ${
                effectiveSize === 'lg'
                  ? 'text-[10.5px] tracking-[0.2em]'
                  : 'text-[8.5px] tracking-[0.13em]'
              } ${variant === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
            >
              {cleanSlogan}.
            </span>
            <span
              aria-hidden="true"
              className={`h-[1px] shrink-0 ${
                effectiveSize === 'lg' ? 'w-5' : 'w-2.5'
              } ${variant === 'dark' ? 'bg-[#00A8E8]/75' : 'bg-[#00A8E8]/70'}`}
            />
          </div>
        )}
      </div>
    </div>
  );
};

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
  compact?: boolean;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  className = 'w-full h-44',
  compact = false,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-slate-100 via-slate-50 to-cyan-50 border border-slate-200 flex flex-col items-center justify-center ${
          compact ? 'p-1.5' : 'p-4'
        } text-center`}
      >
        <Layers
          className={compact ? 'w-4 h-4 text-[#00A8E8]' : 'w-7 h-7 text-[#00A8E8] mb-2'}
          strokeWidth={1.6}
        />
        {!compact && (
          <span className="text-xs font-medium text-slate-600 line-clamp-2 max-w-[18ch]">
            {alt}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-slate-100`}
    />
  );
};

interface BrandMarkProps {
  name: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  name,
  logoUrl,
  size = 'sm',
}) => {
  const [failed, setFailed] = useState(false);

  if (!name) return null;

  const imgSizeClass =
    size === 'lg'
      ? 'h-10 sm:h-11 max-w-[160px]'
      : size === 'md'
      ? 'h-8 max-w-[110px]'
      : 'h-6 max-w-[84px]';

  const textSizeClass =
    size === 'lg'
      ? 'text-base sm:text-lg font-bold'
      : size === 'md'
      ? 'text-sm font-semibold'
      : 'text-xs font-semibold';

  if (logoUrl && !failed) {
    return (
      <div className="inline-flex items-center gap-2">
        <img
          src={logoUrl}
          alt={`Logo ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${imgSizeClass} object-contain`}
        />
      </div>
    );
  }

  return (
    <span
      className={`font-display tracking-tight text-slate-900 whitespace-nowrap ${textSizeClass}`}
    >
      {name}
    </span>
  );
};
