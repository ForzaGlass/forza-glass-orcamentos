import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Pencil,
  Trash2,
  MapPin,
  Phone,
  FileText,
  FilePlus2,
  Loader2,
  Check,
  X,
  UserPlus,
} from 'lucide-react';
import type { ClientRecord, Quote } from '../types/forza';
import {
  formatCep,
  formatCpfCnpj,
  isValidCep,
  normalizeCepDigits,
  validateCpfOrCnpj,
} from '../utils/calculations';
import { lookupAddressByCep } from '../utils/viacep';
import { buildClientRegistrationUrl } from '../utils/whatsapp';
import { triggerHapticFeedback, useActionFeedback } from '../utils/haptics';
import { ConfirmDeleteModal, useDeleteConfirmation } from './ConfirmDeleteModal';

interface ClientsManagerProps {
  clients: ClientRecord[];
  quotes: Quote[];
  onSaveClient: (client: ClientRecord) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
  onStartQuoteForClient: (client: ClientRecord) => void;
}

export const ClientsManager: React.FC<ClientsManagerProps> = ({
  clients,
  quotes,
  onSaveClient,
  onDeleteClient,
  onStartQuoteForClient,
}) => {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [document, setDocument] = useState('');
  const [phone, setPhone] = useState('');
  const [cep, setCep] = useState('');
  const [numberComp, setNumberComp] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [cepLoading, setCepLoading] = useState(false);
  const [cepFeedback, setCepFeedback] = useState('');
  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [copiedRegistrationLink, setCopiedRegistrationLink] = useState(false);
  const { activeKey: activeFeedbackKey, trigger: triggerVisualFeedback } =
    useActionFeedback(950);
  const {
    pulsingKey: pulsingDeleteKey,
    pending: pendingDelete,
    requestDelete,
    cancelDelete,
    clearPending: clearPendingDelete,
  } = useDeleteConfirmation<{ id: string }>();

  const quoteCountsByClient = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of clients) {
      const cDoc = c.document.replace(/\D/g, '');
      const cName = c.name.trim().toLowerCase();
      const count = quotes.filter((q) => {
        const qDoc = (q.clientDocument || '').replace(/\D/g, '');
        if (cDoc && qDoc && cDoc === qDoc) return true;
        return q.clientName.trim().toLowerCase() === cName;
      }).length;
      map.set(c.id, count);
    }
    return map;
  }, [clients, quotes]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => {
      const hay = [c.name, c.document, c.phone, c.cep, c.address, c.notes ?? '']
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [clients, search]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDocument('');
    setPhone('');
    setCep('');
    setNumberComp('');
    setAddress('');
    setNotes('');
    setCepFeedback('');
    setFormError('');
  };

  const handleOpenNew = () => {
    resetForm();
    setShowForm(true);
  };

  const handleEdit = (client: ClientRecord) => {
    setEditingId(client.id);
    setName(client.name);
    setDocument(client.document);
    setPhone(client.phone);
    setCep(formatCep(client.cep));
    setNumberComp('');
    setAddress(client.address);
    setNotes(client.notes ?? '');
    setCepFeedback('');
    setFormError('');
    setShowForm(true);
  };

  const runCepLookup = async (rawCep: string, currentNumberComp?: string) => {
    const digits = normalizeCepDigits(rawCep);
    if (digits.length !== 8) {
      setCepFeedback('Informe um CEP com 8 dígitos.');
      return;
    }
    setCepLoading(true);
    setCepFeedback('Consultando CEP...');
    try {
      const result = await lookupAddressByCep(digits);
      if (!result) {
        setCepFeedback('CEP não encontrado. Preencha o endereço manualmente.');
        return;
      }
      const numSuffix = (currentNumberComp ?? numberComp).trim();
      const composed = numSuffix && result.logradouro
        ? `${result.logradouro}, ${numSuffix}${
            result.bairro ? `, ${result.bairro}` : ''
          }${result.localidade ? `, ${result.localidade} - ${result.uf}` : ''}`
        : result.formattedAddress;
      setAddress(composed);
      setCepFeedback('Endereço preenchido automaticamente pelo CEP.');
    } catch {
      setCepFeedback('Falha na consulta automática. Preencha manualmente.');
    } finally {
      setCepLoading(false);
    }
  };

  const handleCepChange = (raw: string) => {
    const formatted = formatCep(raw);
    setCep(formatted);
    setCepFeedback('');
    if (normalizeCepDigits(formatted).length === 8) {
      void runCepLookup(formatted);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Informe o nome do cliente.');
      return;
    }
    const now = new Date().toISOString();
    const existing = editingId ? clients.find((c) => c.id === editingId) : undefined;
    const record: ClientRecord = {
      id: editingId ?? `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      document: document.trim() ? formatCpfCnpj(document) : '',
      phone: phone.trim(),
      cep: formatCep(cep),
      address: address.trim(),
      notes: notes.trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await onSaveClient(record);
    triggerHapticFeedback('confirm');
    triggerVisualFeedback('save-client');
    setShowForm(false);
    resetForm();
    setSavedNotice('Cliente salvo no cadastro.');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleConfirmDeleteClient = async () => {
    if (!pendingDelete) return;
    await onDeleteClient(pendingDelete.payload.id);
    triggerHapticFeedback('light');
    clearPendingDelete();
  };

  const docDigits = document.replace(/\D/g, '');
  const hasDocError =
    (docDigits.length === 11 || docDigits.length === 14) &&
    !validateCpfOrCnpj(document);

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-[#00A8E8]" />
            <span>Cadastro de Clientes</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Clientes salvos automaticamente ao gerar orçamentos — com CPF/CNPJ e busca de endereço por CEP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            data-copy-registration-link="true"
            onClick={async () => {
              const url = buildClientRegistrationUrl();
              triggerHapticFeedback('confirm');
              triggerVisualFeedback('copy-reg-client-tab');
              setCopiedRegistrationLink(true);
              setTimeout(() => setCopiedRegistrationLink(false), 2500);
              try {
                await navigator.clipboard?.writeText(url);
              } catch {
                // ignore clipboard errors
              }
            }}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
              copiedRegistrationLink || activeFeedbackKey === 'copy-reg-client-tab'
                ? 'bg-[#0284C7] border-[#0284C7] text-white animate-forza-pulse'
                : 'bg-white border-slate-200 hover:border-[#00A8E8] text-slate-700 transition-colors'
            }`}
          >
            {copiedRegistrationLink || activeFeedbackKey === 'copy-reg-client-tab' ? (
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
            data-new-client-btn="true"
            onClick={handleOpenNew}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#00A8E8] hover:bg-[#0093CC] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Cliente</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700 flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          data-client-form="true"
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {editingId ? 'Editar Cliente' : 'Cadastrar Novo Cliente'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              aria-label="Fechar formulário de cliente"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome Completo / Condomínio *
              </label>
              <input
                id="client-mgr-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Mariana Oliveira"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CPF ou CNPJ
              </label>
              <input
                id="client-mgr-doc"
                type="text"
                inputMode="numeric"
                value={document}
                onChange={(e) => setDocument(formatCpfCnpj(e.target.value))}
                placeholder="000.000.000-00"
                className={`w-full px-3 py-2 text-sm font-mono border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8] ${
                  hasDocError ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200'
                }`}
              />
              {hasDocError && (
                <span className="text-[11px] text-amber-700 mt-0.5 block">
                  Verifique os dígitos do CPF/CNPJ.
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Telefone / WhatsApp
              </label>
              <input
                id="client-mgr-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(21) 99999-9999"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CEP (busca automática)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="client-mgr-cep"
                  type="text"
                  inputMode="numeric"
                  value={cep}
                  onChange={(e) => handleCepChange(e.target.value)}
                  placeholder="00000-000"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
                />
                <button
                  type="button"
                  onClick={() => void runCepLookup(cep)}
                  disabled={cepLoading || !isValidCep(cep)}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#00A8E8] text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer shrink-0 inline-flex items-center gap-1"
                >
                  {cepLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Buscar'}
                </button>
              </div>
              {cepFeedback && (
                <span className="text-[11px] text-[#0077A8] mt-0.5 block">
                  {cepFeedback}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número / Apto (opcional)
              </label>
              <input
                id="client-mgr-number"
                type="text"
                value={numberComp}
                onChange={(e) => setNumberComp(e.target.value)}
                placeholder="Ex: nº 120, Bloco B - 402"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Endereço Completo
              </label>
              <input
                id="client-mgr-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rua, número, complemento, bairro e cidade - UF"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Observações do Cliente
              </label>
              <input
                id="client-mgr-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Horário preferido, síndico, portaria, etc."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`px-4 py-2 min-h-[42px] rounded-xl text-white text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                activeFeedbackKey === 'save-client'
                  ? 'bg-[#008EC4] animate-forza-pulse'
                  : 'bg-[#00A8E8] hover:bg-[#0093CC]'
              }`}
            >
              {activeFeedbackKey === 'save-client' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Cliente Salvo!</span>
                </>
              ) : (
                'Salvar Cliente'
              )}
            </button>
          </div>
        </form>
      )}

      {/* Search & Stats Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, CPF/CNPJ, CEP, telefone ou endereço..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00A8E8]"
          />
        </div>
        <div className="text-xs font-medium text-slate-500 tabular-nums">
          {filteredClients.length}{' '}
          {filteredClients.length === 1 ? 'cliente cadastrado' : 'clientes cadastrados'}
        </div>
      </div>

      {/* Clients List */}
      {filteredClients.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700">
            Nenhum cliente encontrado.
          </p>
          <p className="text-xs text-slate-500">
            Ao salvar um orçamento ou cadastrar aqui, os dados do cliente ficam armazenados automaticamente.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredClients.map((c) => {
            const count = quoteCountsByClient.get(c.id) ?? 0;
            return (
              <article
                key={c.id}
                data-client-card="true"
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {c.name}
                    </h3>
                    <span className="text-[11px] font-mono font-semibold text-[#0077A8] bg-cyan-50 border border-[#00A8E8]/30 px-2 py-0.5 rounded-md shrink-0 tabular-nums">
                      {count} {count === 1 ? 'orçamento' : 'orçamentos'}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    {c.document && (
                      <div className="flex items-center gap-1.5 font-mono text-slate-800">
                        <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>CPF/CNPJ: {c.document}</span>
                      </div>
                    )}
                    {c.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{c.phone}</span>
                      </div>
                    )}
                    {(c.cep || c.address) && (
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>
                          {c.cep ? `CEP ${c.cep} · ` : ''}
                          {c.address || 'Endereço não informado'}
                        </span>
                      </div>
                    )}
                    {c.notes && (
                      <p className="text-[11px] text-slate-500 pt-1">{c.notes}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onStartQuoteForClient(c)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-[#00A8E8]" />
                    <span>Novo Orçamento</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleEdit(c)}
                      aria-label={`Editar cliente ${c.name}`}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#00A8E8] hover:border-[#00A8E8] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        requestDelete({
                          key: `client-${c.id}`,
                          itemName: c.name,
                          payload: { id: c.id },
                        })
                      }
                      aria-label={`Excluir cliente ${c.name}`}
                      className={`p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                        pulsingDeleteKey === `client-${c.id}`
                          ? 'bg-rose-600 border-rose-600 text-white animate-forza-danger'
                          : 'border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Excluir cliente?"
        itemName={pendingDelete?.itemName ?? ''}
        description="Tem certeza que vai excluir este cliente do cadastro? Os orçamentos já criados permanecem preservados."
        onCancel={cancelDelete}
        onConfirm={() => void handleConfirmDeleteClient()}
      />
    </div>
  );
};
