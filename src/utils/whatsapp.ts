import type { ForzaSettings, Quote } from '../types/forza';
import {
  evaluateCurtainGlassRecommendation,
  formatCurrencyBRL,
  formatFloorLevelLabel,
  formatMeters,
  normalizeWhatsAppBrazil,
  resolveGlassCurtainSummary,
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
    const sheetLabel = item.sheetCount && item.sheetCount > 1 ? ` · ${item.sheetCount} folhas` : '';
    const m2Label = item.billedAreaM2 ? ` (${item.billedAreaM2.toFixed(2).replace('.', ',')} m² cobrados)` : '';
    lines.push(
      `${idx + 1}. *${item.productName}* (${item.quantity}x) — ${formatMeters(
        item.widthMeters
      )} x ${formatMeters(item.heightMeters)}${sheetLabel}`
    );
    if (item.glassCurtainConfig) {
      const curtainSides = resolveGlassCurtainSummary(item.glassCurtainConfig)
        .sides.map((s) => `${s.label}: ${formatMeters(s.widthMeters)} (${s.sheetCount} fls)`)
        .join(' + ');
      lines.push(`   Lados: ${curtainSides}`);
    }
    const floorLine =
      item.category === 'Cortina de Vidro' &&
      item.floorLevel !== null &&
      item.floorLevel !== undefined
        ? ` · Andar: ${formatFloorLevelLabel(item.floorLevel)}`
        : '';
    lines.push(
      `   Marca/Cor: ${item.brandName || 'Personalizado'} · ${item.colorName} · Vidro: ${
        item.glassTypeName || 'Não informado'
      }${m2Label}${floorLine}`
    );
    if (item.category === 'Cortina de Vidro') {
      const rec = evaluateCurtainGlassRecommendation({
        category: item.category,
        floorLevel: item.floorLevel,
        widthMeters: item.widthMeters,
        heightMeters: item.heightMeters,
        sheetCount: item.sheetCount,
        glassCurtainConfig: item.glassCurtainConfig,
        glassThicknessMm: item.glassThicknessMm,
        glassTypeName: item.glassTypeName,
      });
      if (rec.status === 'warning') {
        lines.push(
          `   ⚠ Alerta Técnico (${rec.normReference}): recomendado ${rec.recommendedSpecLabel}`
        );
      }
    }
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
      )} | Custo Kit/Barras: ${formatCurrencyBRL(
        item.kitCost ?? item.cutPlan.newBarsCost * Math.max(1, item.quantity)
      )}`
    );
  });

  const c = quote.internalCosts;
  lines.push('');
  lines.push(`*CUSTOS INTERNOS E LUCRO:*`);
  if (c.glassTotalCost !== undefined) {
    lines.push(`• Custo do Vidro: ${formatCurrencyBRL(c.glassTotalCost)}`);
  }
  if (c.kitTotalCost !== undefined) {
    lines.push(`• Custo do Kit (3m/6m): ${formatCurrencyBRL(c.kitTotalCost)}`);
  }
  if ((c.laborInstallationCost ?? 0) > 0) {
    lines.push(
      `• Mão de Obra / Instalação / Insumos: ${formatCurrencyBRL(
        c.laborInstallationCost ?? 0
      )}`
    );
  }
  if (c.glassTotalCost === undefined && c.kitTotalCost === undefined) {
    lines.push(`• Materiais: ${formatCurrencyBRL(c.materialsCost)}`);
  }
  if (c.insumosCost > 0) {
    lines.push(`• Insumos (${c.insumosPercent}%): ${formatCurrencyBRL(c.insumosCost)}`);
  }
  if (c.fuelCost > 0) {
    lines.push(`• Combustível: ${formatCurrencyBRL(c.fuelCost)}`);
  }
  if (c.helperTotalCost > 0) {
    lines.push(
      `• Ajudante (${c.helperDailyCount} diária(s)): ${formatCurrencyBRL(
        c.helperTotalCost
      )}`
    );
  }
  if (c.includeArt) {
    lines.push(`• ART na obra: Sim (${formatCurrencyBRL(c.artCost)})`);
  }
  if ((c.outsourcedPaintingCost ?? 0) > 0) {
    lines.push(
      `• Pintura Terceirizada: ${formatCurrencyBRL(c.outsourcedPaintingCost ?? 0)}`
    );
  }
  lines.push(`• *Custo Total da Obra:* ${formatCurrencyBRL(c.totalInternalCost)}`);
  lines.push(
    `• *Preço Final (Pix Cliente):* ${formatCurrencyBRL(quote.pricing.cashPricePix)}`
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
