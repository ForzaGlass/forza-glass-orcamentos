import type { ForzaSettings, Quote } from '../types/forza';
import {
  formatCurrencyBRL,
  formatMeters,
  normalizeWhatsAppBrazil,
} from './calculations';

export function buildClientProposalUrl(publicToken: string): string {
  if (typeof window === 'undefined') {
    return `?proposta=${encodeURIComponent(publicToken)}`;
  }
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('proposta', publicToken);
  return url.toString();
}

export function buildClientProposalMessage(quote: Quote, settings: ForzaSettings): string {
  const link = buildClientProposalUrl(quote.publicToken);
  const pix = formatCurrencyBRL(quote.pricing.cashPricePix);
  const opt12 = quote.pricing.installments.find((i) => i.installments === 12);
  const instLine = opt12
    ? `ou 12x de ${formatCurrencyBRL(opt12.installmentValue)} no cartão`
    : '';

  return [
    `Olá, ${quote.clientName}! Tudo bem?`,
    `Segue a proposta comercial da *${settings.companyName}* (${settings.slogan}) referente ao orçamento *${quote.quoteNumber}*:`,
    '',
    `*Investimento:* ${pix} à vista no Pix ${instLine}`,
    `*Validade:* até ${formatDateBR(quote.validUntil)}`,
    '',
    `Acesse a proposta completa com fotos, especificações técnicas e aprovação digital:`,
    link,
  ].join('\n');
}

export function buildClientWhatsAppUrl(quote: Quote, settings: ForzaSettings): string {
  const phone = normalizeWhatsAppBrazil(quote.clientPhone);
  const text = encodeURIComponent(buildClientProposalMessage(quote, settings));
  return phone
    ? `https://wa.me/${phone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

export function buildInternalSummaryText(quote: Quote, settings: ForzaSettings): string {
  const lines: string[] = [
    `*RESUMO TÉCNICO INTERNO — ${settings.companyName.toUpperCase()}*`,
    `Orçamento: *${quote.quoteNumber}* (${quote.status})`,
    `Cliente: ${quote.clientName} | Tel: ${quote.clientPhone || 'N/A'}`,
    `Obra: ${quote.clientAddress || 'Não informado'}`,
    '',
    `*ITENS, CORTES (3m/6m) E SOBRAS:*`,
  ];

  quote.items.forEach((item, idx) => {
    lines.push(
      `${idx + 1}. *${item.productName}* (${item.quantity}x) — ${formatMeters(
        item.widthMeters
      )} x ${formatMeters(item.heightMeters)}`
    );
    lines.push(
      `   Marca/Cor: ${item.brandName || 'Personalizado'} · ${item.colorName} · Vidro: ${
        item.glassTypeName || 'Não informado'
      }`
    );
    lines.push(`   Corte: ${item.cutPlan.summaryText}`);
    if (item.cutPlan.reusedLeftoverId) {
      lines.push(
        `   Reaproveitamento: Sobra ${formatMeters(
          item.cutPlan.reusedLeftoverLength
        )} (Economia de ${formatCurrencyBRL(item.cutPlan.reusedLeftoverSavings)})`
      );
    }
    lines.push(
      `   Custo Vidro: ${formatCurrencyBRL(
        item.glassCost
      )} | Custo Barras/Kit: ${formatCurrencyBRL(
        item.cutPlan.newBarsCost * Math.max(1, item.quantity)
      )}`
    );
  });

  const c = quote.internalCosts;
  lines.push('');
  lines.push(`*CUSTOS INTERNOS E LUCRO:*`);
  lines.push(`• Materiais: ${formatCurrencyBRL(c.materialsCost)}`);
  lines.push(`• Insumos (${c.insumosPercent}%): ${formatCurrencyBRL(c.insumosCost)}`);
  lines.push(`• Combustível: ${formatCurrencyBRL(c.fuelCost)}`);
  lines.push(
    `• Ajudante (${c.helperDailyCount} diária(s)): ${formatCurrencyBRL(
      c.helperTotalCost
    )}`
  );
  lines.push(
    `• ART na obra: ${
      c.includeArt ? `Sim (${formatCurrencyBRL(c.artCost)})` : 'Não incluída'
    }`
  );
  if ((c.outsourcedPaintingCost ?? 0) > 0) {
    lines.push(
      `• Pintura Terceirizada: ${formatCurrencyBRL(c.outsourcedPaintingCost ?? 0)}`
    );
  }
  lines.push(`• *Custo Total Interno:* ${formatCurrencyBRL(c.totalInternalCost)}`);
  lines.push(
    `• *Valor Pix Cliente:* ${formatCurrencyBRL(quote.pricing.cashPricePix)}`
  );
  lines.push(
    `• *Lucro Líquido Real:* ${formatCurrencyBRL(
      quote.pricing.netProfitAtCashPrice
    )} (${c.profitMarginPercent}%)`
  );

  return lines.join('\n');
}

export function buildInternalSummaryWhatsAppUrl(
  quote: Quote,
  settings: ForzaSettings
): string {
  const teamPhone = normalizeWhatsAppBrazil(settings.whatsappTeam || '021997139312');
  const text = encodeURIComponent(buildInternalSummaryText(quote, settings));
  return `https://wa.me/${teamPhone}?text=${text}`;
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}
