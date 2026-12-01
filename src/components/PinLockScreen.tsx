import React, { useState } from 'react';
import { Lock, ArrowRight, ShieldCheck } from 'lucide-react';
import { ForzaLogo } from './BrandVisuals';

interface PinLockScreenProps {
  expectedPin: string;
  logoUrl?: string;
  companyName: string;
  slogan: string;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedPin,
  logoUrl,
  companyName,
  slogan,
  onUnlock,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.trim() === expectedPin.trim()) {
      setError('');
      onUnlock();
    } else {
      setError('PIN incorreto. Verifique o código de acesso interno.');
      setPin('');
    }
  };

  const handleDigit = (digit: string) => {
    if (pin.length >= 8) return;
    setError('');
    setPin((prev) => prev + digit);
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  return (
    <div className="min-h-screen bg-[#111827] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-7 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <ForzaLogo
            logoUrl={logoUrl}
            companyName={companyName}
            slogan={slogan}
            variant="light"
          />
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
            <Lock className="w-5 h-5" />
          </div>
        </div>

        <div className="mt-6">
          <h1 className="font-display text-xl font-bold text-slate-900">
            Acesso Interno Restrito
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Informe o PIN da equipe para acessar custos, margem e gestão de orçamentos.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="admin-pin-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Código PIN de Acesso
            </label>
            <input
              id="admin-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => {
                setError('');
                setPin(e.target.value);
              }}
              placeholder="••••"
              className="w-full px-4 py-3 text-center font-mono text-xl tracking-[0.4em] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8] focus:border-[#00A8E8] bg-slate-50 text-slate-900"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 font-mono text-base font-semibold text-slate-800 transition-colors"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError('');
              }}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-600 transition-colors"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 font-mono text-base font-semibold text-slate-800 transition-colors"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-600 transition-colors"
            >
              Apagar
            </button>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Entrar no Sistema</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00A8E8]" />
            <span>Links públicos abrem sem senha</span>
          </span>
          <span className="font-mono">PIN inicial: 1234</span>
        </div>
      </div>
    </div>
  );
};
