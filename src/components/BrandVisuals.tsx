import React, { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';

interface ForzaLogoProps {
  logoUrl?: string;
  companyName?: string;
  slogan?: string;
  variant?: 'dark' | 'light';
  compact?: boolean;
}

export const ForzaLogo: React.FC<ForzaLogoProps> = ({
  logoUrl,
  companyName = 'Forza Glass',
  slogan = 'Seu Projeto, Nossa Missão',
  variant = 'dark',
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  if (logoUrl && !imgError) {
    return (
      <div className="flex items-center gap-3 min-w-0">
        <img
          src={logoUrl}
          alt={companyName}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${compact ? 'h-9 w-9' : 'h-11 w-11'} object-contain rounded-lg bg-white/95 p-1 shrink-0`}
        />
        <div className="min-w-0">
          <div
            className={`font-display font-bold tracking-tight truncate ${
              compact ? 'text-base' : 'text-lg'
            } ${variant === 'dark' ? 'text-white' : 'text-slate-900'}`}
          >
            {companyName}
          </div>
          {!compact && (
            <div
              className={`text-xs truncate ${
                variant === 'dark' ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {slogan}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`${
          compact ? 'w-9 h-9' : 'w-10 h-10'
        } rounded-lg flex items-center justify-center shrink-0 border ${
          variant === 'dark'
            ? 'bg-slate-800/90 border-slate-700'
            : 'bg-[#111827] border-slate-800'
        }`}
      >
        <svg
          viewBox="0 0 36 36"
          className="w-6 h-6"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M7 6L29 6L24 14L12 14L12 18L22 18L19 23L12 23L12 30L7 30Z"
            fill="#FFFFFF"
          />
          <path
            d="M21 15L29 15L29 30L16 30L19 25L24 25L24 20L19 20Z"
            fill="#00A8E8"
          />
        </svg>
      </div>
      <div className="min-w-0">
        <div
          className={`font-display font-bold tracking-tight truncate ${
            compact ? 'text-base' : 'text-lg'
          } ${variant === 'dark' ? 'text-white' : 'text-slate-900'}`}
        >
          {companyName}
        </div>
        {!compact && (
          <div
            className={`text-xs truncate ${
              variant === 'dark' ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {slogan}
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
