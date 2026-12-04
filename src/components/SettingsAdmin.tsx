import React, { useState } from 'react';
import {
  Save,
  Upload,
  Check,
  Copy,
  Database,
  RefreshCw,
} from 'lucide-react';
import type { ForzaSettings, SupabaseConfig } from '../types/forza';
import { SUPABASE_SQL_SCRIPT } from '../data/supabaseSql';
import {
  getSavedSupabaseConfig,
  saveSupabaseConfig,
  testSupabaseConnection,
  uploadImageAsset,
} from '../services/supabaseClient';
import { triggerHapticFeedback, setHapticsEnabled, useActionFeedback } from '../utils/haptics';
import { ForzaLogo, isLegacyFullBannerLogo } from './BrandVisuals';

interface SettingsAdminProps {
  settings: ForzaSettings;
  onSaveSettings: (settings: ForzaSettings) => Promise<void>;
  onReloadFromDatabase: () => Promise<void>;
}

export const SettingsAdmin: React.FC<SettingsAdminProps> = ({
  settings,
  onSaveSettings,
  onReloadFromDatabase,
}) => {
  const [form, setForm] = useState<ForzaSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Supabase connection settings
  const [sbConfig, setSbConfig] = useState<SupabaseConfig>(getSavedSupabaseConfig());
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [copiedSql, setCopiedSql] = useState(false);
  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(950);

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadImageAsset(file, 'logos');
      setForm((prev) => ({ ...prev, logoUrl: url }));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(form);
      triggerHapticFeedback('confirm');
      triggerVisualFeedback('save-settings');
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndTestSupabase = async () => {
    saveSupabaseConfig(sbConfig);
    setTestingConn(true);
    try {
      const result = await testSupabaseConnection();
      setConnResult(result);
      if (result.ok) {
        await onReloadFromDatabase();
      }
    } finally {
      setTestingConn(false);
    }
  };

  const handleCopySql = async () => {
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('copy-sql');
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
    try {
      await navigator.clipboard?.writeText(SUPABASE_SQL_SCRIPT);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Configurações Gerais (Admin)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Edite identidade da Forza Glass, história institucional, despesas operacionais, taxas InfinitePay e conexão Supabase.
          </p>
        </div>

        {savedToast && (
          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
            <Check className="w-4 h-4" />
            <span>Configurações salvas!</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Dados da Forza Glass */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
            1. Dados da Forza Glass & Segurança
          </h2>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <ForzaLogo
              logoUrl={form.logoUrl}
              companyName={form.companyName}
              slogan={form.slogan}
              variant="light"
            />
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-[#00A8E8] text-xs font-semibold text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#00A8E8]" />
                <span>{uploadingLogo ? 'Enviando...' : 'Upload Logo Oficial'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                />
              </label>
              {form.logoUrl && !isLegacyFullBannerLogo(form.logoUrl) && (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))}
                  className="text-xs text-rose-600 hover:underline px-2 cursor-pointer"
                >
                  Restaurar padrão
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome da Empresa
              </label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Slogan
              </label>
              <input
                type="text"
                value={form.slogan}
                onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                PIN de Acesso Interno
              </label>
              <input
                type="text"
                required
                value={form.accessPin}
                onChange={(e) => setForm({ ...form, accessPin: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="settings-whatsapp-team"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                WhatsApp Oficial da Empresa (Envio e Recebimento)
              </label>
              <input
                id="settings-whatsapp-team"
                type="text"
                value={form.whatsappTeam}
                onChange={(e) => setForm({ ...form, whatsappTeam: e.target.value })}
                placeholder="(21) 99713-9312"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
              <span className="text-[11px] text-slate-500 mt-0.5 block">
                Número comercial da Forza Glass exibido nas propostas e alertas ({form.whatsappTeam || '21 99713-9312'}).
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Link do Instagram
              </label>
              <input
                type="url"
                value={form.instagramUrl}
                onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Validade Padrão (dias corridos)
              </label>
              <input
                type="number"
                min="1"
                value={form.defaultValidityDays}
                onChange={(e) =>
                  setForm({
                    ...form,
                    defaultValidityDays: Math.max(1, Number(e.target.value) || 10),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label
                htmlFor="settings-pix-key"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Chave Pix Oficial (Sinal / Pagamentos)
              </label>
              <input
                id="settings-pix-key"
                type="text"
                value={form.pixKey ?? ''}
                onChange={(e) => setForm({ ...form, pixKey: e.target.value })}
                placeholder="Ex: CNPJ, telefone (21) 99713-9312 ou e-mail Pix"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="settings-pix-holder"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Favorecido / Banco do Pix
              </label>
              <input
                id="settings-pix-holder"
                type="text"
                value={form.pixHolder ?? ''}
                onChange={(e) => setForm({ ...form, pixHolder: e.target.value })}
                placeholder="Ex: Forza Glass Ltda · Banco Inter"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 pt-1 space-y-2.5">
              <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Vibração & Feedback Tátil no Celular
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Vibra discretamente no teclado de PIN e nos principais botões de ação (em aparelhos Android compatíveis).
                  </div>
                </div>
                <input
                  id="settings-haptics-enabled"
                  type="checkbox"
                  checked={form.hapticsEnabled ?? true}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setHapticsEnabled(enabled);
                    if (enabled) triggerHapticFeedback('confirm');
                    setForm({ ...form, hapticsEnabled: enabled });
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#00A8E8] shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Priorizar WhatsApp Business ao Enviar Propostas
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Direciona os envios para o app WhatsApp Business no celular (evitando abrir o WhatsApp pessoal por engano).
                  </div>
                </div>
                <input
                  id="settings-whatsapp-business-preferred"
                  type="checkbox"
                  checked={form.whatsappBusinessPreferred ?? true}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    triggerHapticFeedback('light');
                    setForm({ ...form, whatsappBusinessPreferred: checked });
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 shrink-0"
                />
              </label>
            </div>
          </div>
        </section>

        {/* 2. Institucional */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            2. Institucional (&ldquo;Por que escolher a Forza Glass?&rdquo;)
          </h2>
          <p className="text-xs text-slate-500">
            Este texto aparece automaticamente em todas as propostas públicas enviadas aos clientes.
          </p>
          <textarea
            rows={4}
            value={form.institutionalStory}
            onChange={(e) => setForm({ ...form, institutionalStory: e.target.value })}
            className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg leading-relaxed"
          />
        </section>

        {/* 3. Despesas Operacionais */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
            3. Despesas Operacionais Padrão
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Custo Fixo da ART (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.artCost}
                onChange={(e) =>
                  setForm({ ...form, artCost: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Diária do Ajudante (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.helperDailyRate}
                onChange={(e) =>
                  setForm({
                    ...form,
                    helperDailyRate: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Combustível Padrão (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.fuelCost}
                onChange={(e) =>
                  setForm({ ...form, fuelCost: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Segurança Insumos / Perdas (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.insumosPercent}
                onChange={(e) =>
                  setForm({
                    ...form,
                    insumosPercent: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </section>

        {/* 4. Taxas InfinitePay */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              4. Tabela de Taxas InfinitePay (%)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Embutidas automaticamente no valor parcelado do cliente para preservar 100% do lucro líquido.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Débito (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.infinitePayRates.debit}
                onChange={(e) =>
                  setForm({
                    ...form,
                    infinitePayRates: {
                      ...form.infinitePayRates,
                      debit: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Crédito 1x (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.infinitePayRates.credit1x}
                onChange={(e) =>
                  setForm({
                    ...form,
                    infinitePayRates: {
                      ...form.infinitePayRates,
                      credit1x: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>

            {Array.from({ length: 11 }, (_, idx) => idx + 2).map((n) => (
              <div key={n}>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Crédito {n}x (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.infinitePayRates.installments[n] ?? 0}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      infinitePayRates: {
                        ...form.infinitePayRates,
                        installments: {
                          ...form.infinitePayRates.installments,
                          [n]: Math.max(0, Number(e.target.value) || 0),
                        },
                      },
                    })
                  }
                  className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
            ))}
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            data-save-settings-btn="true"
            className={`inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-white text-sm font-semibold transition-colors cursor-pointer ${
              activeFeedbackKey === 'save-settings'
                ? 'bg-[#008EC4] animate-forza-pulse'
                : 'bg-[#00A8E8] hover:bg-[#0093CC]'
            }`}
          >
            {activeFeedbackKey === 'save-settings' ? (
              <>
                <Check className="w-4 h-4" />
                <span>Configurações Salvas!</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{saving ? 'Salvando...' : 'Salvar Configurações'}</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* 5. Integração Supabase & Script SQL */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#00A8E8]" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              5. Conexão Supabase & Script SQL de Criação
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCopySql}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer self-start ${
              copiedSql || activeFeedbackKey === 'copy-sql'
                ? 'bg-[#0284C7] text-white animate-forza-pulse'
                : 'bg-slate-900 text-white hover:bg-slate-800 transition-colors'
            }`}
          >
            {copiedSql || activeFeedbackKey === 'copy-sql' ? (
              <Check className="w-3.5 h-3.5 text-white" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>
              {copiedSql || activeFeedbackKey === 'copy-sql'
                ? 'Script SQL Copiado!'
                : 'Copiar Script SQL Completo'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Project URL (ex: https://seu-projeto.supabase.co)
            </label>
            <input
              type="url"
              value={sbConfig.url}
              onChange={(e) => setSbConfig({ ...sbConfig, url: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Anon / Public Key
            </label>
            <input
              type="text"
              value={sbConfig.anonKey}
              onChange={(e) => setSbConfig({ ...sbConfig, anonKey: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSaveAndTestSupabase}
            disabled={testingConn}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:border-[#00A8E8] text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testingConn ? 'animate-spin' : ''}`} />
            <span>Salvar Credenciais & Testar Conexão</span>
          </button>

          {connResult && (
            <span
              className={`text-xs font-medium ${
                connResult.ok ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {connResult.message}
            </span>
          )}
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
          <div className="font-semibold text-slate-900">
            Como criar as tabelas e o Storage no Supabase (passo a passo):
          </div>
          <ol className="list-decimal list-inside space-y-1">
            <li>
              Acesse seu projeto no <strong>Supabase Dashboard</strong> e copie a{' '}
              <strong>Project URL</strong> em{' '}
              <em>Project Settings → API</em> (formato{' '}
              <code className="font-mono">https://xxxxxxxx.supabase.co</code>) e cole no campo acima.
            </li>
            <li>
              No menu lateral do Supabase, abra <strong>SQL Editor → New Query</strong>.
            </li>
            <li>
              Clique em <strong>Copiar Script SQL Completo</strong> abaixo, cole no editor e clique em{' '}
              <strong>Run</strong>. Isso cria todas as tabelas, políticas RLS e o bucket público{' '}
              <code className="font-mono">forza-assets</code> para logos e fotos.
            </li>
          </ol>
        </div>

        <pre className="p-4 rounded-xl bg-[#111827] text-slate-200 text-xs font-mono overflow-x-auto max-h-72 leading-relaxed">
          {SUPABASE_SQL_SCRIPT}
        </pre>
      </section>
    </div>
  );
};
