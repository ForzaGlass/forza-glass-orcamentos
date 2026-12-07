import type { ClientFeedback, ForzaSettings, Quote } from '../types/forza';
import {
  calculateAccessoriesTotal,
  evaluateCurtainGlassRecommendation,
  formatAccessoriesSummaryText,
  formatCurrencyBRL,
  formatFloorLevelLabel,
  formatMeters,
  normalizeWhatsAppBrazil,
  resolveGlassCurtainSummary,
} from './calculations';

export const COMPANY_WHATSAPP_FALLBACK = '021997139312';

export function formatWhatsAppDisplayBR(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  const clean = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  const noLeadingZero = clean.replace(/^0+/, '');
  if (noLeadingZero.length === 11) {
    return `(${noLeadingZero.slice(0, 2)}) ${noLeadingZero.slice(2, 7)}-${noLeadingZero.slice(7)}`;
  }
  if (noLeadingZero.length === 10) {
    return `(${noLeadingZero.slice(0, 2)}) ${noLeadingZero.slice(2, 6)}-${noLeadingZero.slice(6)}`;
  }
  return raw || '(21) 99713-9312';
}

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

export function buildClientRegistrationUrl(): string {
  if (typeof window === 'undefined') {
    return '?cadastro=1';
  }
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('cadastro', '1');
  return url.toString();
}

export function buildClientRegistrationInviteMessage(settings: ForzaSettings): string {
  const link = buildClientRegistrationUrl();
  return [
    `Olá! Aqui é da *${settings.companyName}* (${settings.slogan}).`,
    'Para agilizar sua cotação e visita técnica, preencha seus dados e endereço pelo link abaixo (leva menos de 1 minuto):',
    '',
    link,
    '',
    'Assim que enviar, nossa equipe já recebe tudo certinho por aqui!',
  ].join('\n');
}

export function buildClientProposalMessage(quote: Quote, settings: ForzaSettings): string {
  const link = buildClientProposalUrl(quote.publicToken);
  const pix = formatCurrencyBRL(quote.pricing.cashPricePix);
  const paySummary = quote.pricing.paymentSummary;

  let investmentLine = '';
  if (paySummary?.depositEnabled) {
    const sinalLabel =
      paySummary.depositStatus === 'pago' ? 'Sinal já pago' : 'Sinal na aprovação';
    const rem12 = paySummary.remainingInstallments.find((i) => i.installments === 12);
    const remInstallmentText =
      paySummary.allowRemainingInstallments && rem12
        ? ` (ou em até 12x de ${formatCurrencyBRL(rem12.installmentValue)} no cartão)`
        : '';
    const afterInstallText = paySummary.allowRemainingAfterInstallation
      ? ' · pagamento após a instalação'
      : '';
    investmentLine = `*Investimento Total:* ${pix} | *${sinalLabel}:* ${formatCurrencyBRL(
      paySummary.depositAmount
    )} | *Restante:* ${formatCurrencyBRL(
      paySummary.remainingAmount
    )}${remInstallmentText}${afterInstallText}`;
  } else {
    const opt12 = quote.pricing.installments.find((i) => i.installments === 12);
    const instLine = opt12
      ? `ou 12x de ${formatCurrencyBRL(opt12.installmentValue)} no cartão`
      : '';
    investmentLine = `*Investimento:* ${pix} à vista no Pix ${instLine}`;
  }

  const deadlineLine = quote.executionDeadline?.trim()
    ? `*Prazo de execução:* ${quote.executionDeadline.trim()}`
    : null;

  return [
    `Olá, ${quote.clientName}! Tudo bem?`,
    `Segue a proposta comercial da *${settings.companyName}* (${settings.slogan}) referente ao orçamento *${quote.quoteNumber}*:`,
    '',
    investmentLine,
    ...(deadlineLine ? [deadlineLine] : []),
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

export function buildClientWhatsAppBusinessUrl(
  quote: Quote,
  settings: ForzaSettings,
  userAgentOverride?: string
): {
  primaryUrl: string;
  fallbackWaUrl: string;
  platform: 'android' | 'ios' | 'desktop';
} {
  const phone = normalizeWhatsAppBrazil(quote.clientPhone);
  const text = encodeURIComponent(buildClientProposalMessage(quote, settings));
  const fallbackWaUrl = phone
    ? `https://wa.me/${phone}?text=${text}`
    : `https://wa.me/?text=${text}`;

  const ua =
    userAgentOverride ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');

  if (/Android/i.test(ua)) {
    const query = phone ? `phone=${phone}&text=${text}` : `text=${text}`;
    const intentUrl = `intent://send?${query}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=${encodeURIComponent(
      fallbackWaUrl
    )};end`;
    return { primaryUrl: intentUrl, fallbackWaUrl, platform: 'android' };
  }

  if (/iPhone|iPad|iPod/i.test(ua)) {
    const query = phone ? `phone=${phone}&text=${text}` : `text=${text}`;
    return {
      primaryUrl: `whatsapp-smb://send?${query}`,
      fallbackWaUrl,
      platform: 'ios',
    };
  }

  return {
    primaryUrl: fallbackWaUrl,
    fallbackWaUrl,
    platform: 'desktop',
  };
}

export function buildInternalSummaryText(quote: Quote, settings: ForzaSettings): string {
  const lines: string[] = [
    `*RESUMO TÉCNICO INTERNO — ${settings.companyName.toUpperCase()}*`,
    `Orçamento: *${quote.quoteNumber}* (${quote.status})`,
    `Cliente: ${quote.clientName} | Tel: ${quote.clientPhone || 'N/A'}`,
    ...(quote.clientDocument ? [`CPF/CNPJ: ${quote.clientDocument}`] : []),
    `Obra: ${quote.clientZipCode ? `CEP ${quote.clientZipCode} — ` : ''}${
      quote.clientAddress || 'Não informado'
    }`,
    ...(quote.executionDeadline?.trim()
      ? [`Prazo de Execução: *${quote.executionDeadline.trim()}*`]
      : []),
    '',
    `*ITENS, CORTES (3m/6m) E SOBRAS:*`,
  ];

  quote.items.forEach((item, idx) => {
    const sheetLabel = item.sheetCount && item.sheetCount > 1 ? ` · ${item.sheetCount} folhas` : '';
    const m2Label =
      item.billedAreaM2 && item.billedAreaM2 > 0
        ? ` (${item.billedAreaM2.toFixed(2).replace('.', ',')} m² cobrados)`
        : '';
    lines.push(
      `${idx + 1}. *${item.productName}* (${item.quantity}x) — ${formatMeters(
        item.widthMeters
      )} x ${formatMeters(item.heightMeters)}${sheetLabel}`
    );
    if (item.doorSpec) {
      const matLabel =
        item.doorSpec.material === 'aluminio' ? 'Porta de Alumínio' : 'Porta de Vidro';
      const openLabel =
        item.doorSpec.material === 'aluminio'
          ? item.doorSpec.openingSystem === 'dobradicas'
            ? 'Com Dobradiças'
            : 'Deslizante'
          : item.doorSpec.openingSystem === 'dobradicas'
          ? 'Em Alumínio (Dobradiças)'
          : 'Deslizante';
      const visorNote =
        item.doorSpec.hasGlassDetail &&
        (item.doorSpec.glassDetailWidthMeters ?? 0) > 0 &&
        (item.doorSpec.glassDetailHeightMeters ?? 0) > 0
          ? ` (Visor: ${formatMeters(item.doorSpec.glassDetailWidthMeters!)} × ${formatMeters(
              item.doorSpec.glassDetailHeightMeters!
            )})`
          : item.doorSpec.hasGlassDetail
          ? ' (com detalhe em vidro)'
          : '';
      lines.push(`   Porta: ${matLabel} · ${openLabel}${visorNote}`);
    }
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
    const itemLaborPart =
      (item.laborCost ?? 0) > 0
        ? ` | Mão de Obra Item: ${formatCurrencyBRL(item.laborCost ?? 0)}`
        : '';
    const kitManualTag =
      item.manualKitCost !== null && item.manualKitCost !== undefined
        ? ' (total alumínio/kit manual)'
        : '';
    const glassTag =
      item.manualGlassCost !== null && item.manualGlassCost !== undefined
        ? ' (detalhe vidro)'
        : '';
    lines.push(
      `   Custo Vidro${glassTag}: ${formatCurrencyBRL(
        item.glassCost
      )} | Custo Kit/Alumínio${kitManualTag}: ${formatCurrencyBRL(
        item.kitCost ?? item.cutPlan.newBarsCost * Math.max(1, item.quantity)
      )}${itemLaborPart}`
    );
    if (item.accessoryItems && item.accessoryItems.length > 0) {
      const unitAccTotal = calculateAccessoriesTotal(
        item.accessoryItems,
        item.extraMaterialCost
      );
      const accSummary = formatAccessoriesSummaryText(item.accessoryItems);
      if (accSummary) {
        lines.push(
          `   Acessórios (${formatCurrencyBRL(unitAccTotal)}/un.): ${accSummary}`
        );
      }
    }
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
  if ((c.itemsLaborCost ?? 0) > 0) {
    lines.push(
      `• Mão de Obra Individual dos Itens: ${formatCurrencyBRL(c.itemsLaborCost ?? 0)}`
    );
  }
  if ((c.laborInstallationCost ?? 0) > 0) {
    lines.push(
      `• Mão de Obra Total / Instalação / Insumos: ${formatCurrencyBRL(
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
  if (quote.pricing.paymentSummary?.depositEnabled) {
    const ps = quote.pricing.paymentSummary;
    lines.push(
      `• *Sinal (${ps.depositStatus === 'pago' ? 'JÁ PAGO' : 'A PAGAR'}):* ${formatCurrencyBRL(
        ps.depositAmount
      )} (${ps.depositPercent}%) | *Restante:* ${formatCurrencyBRL(ps.remainingAmount)}`
    );
  }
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

export function buildApprovalConfirmationMessage(
  quote: Quote,
  settings: ForzaSettings
): string {
  const protocol = quote.approvalCode?.trim() || quote.quoteNumber;
  const pix = formatCurrencyBRL(quote.pricing.cashPricePix);
  const ps = quote.pricing.paymentSummary;

  const lines: string[] = [
    `Olá, equipe *${settings.companyName}*! Acabei de aprovar a proposta comercial.`,
    '',
    `*Protocolo de Aprovação:* ${protocol}`,
    `*Orçamento:* ${quote.quoteNumber}`,
    `*Cliente:* ${quote.clientName}${
      quote.clientDocument ? ` · CPF/CNPJ: ${quote.clientDocument}` : ''
    }`,
    ...(quote.clientAddress || quote.clientZipCode
      ? [
          `*Local da Obra:* ${quote.clientZipCode ? `CEP ${quote.clientZipCode} — ` : ''}${
            quote.clientAddress || 'A confirmar'
          }`,
        ]
      : []),
    `*Valor Total Aprovado:* ${pix}`,
  ];

  if (ps?.depositEnabled) {
    lines.push(
      `*Sinal (${ps.depositStatus === 'pago' ? 'Já pago' : 'A pagar'}):* ${formatCurrencyBRL(
        ps.depositAmount
      )} | *Saldo Restante:* ${formatCurrencyBRL(ps.remainingAmount)}`
    );
  }
  if (quote.executionDeadline?.trim()) {
    lines.push(`*Prazo de execução:* ${quote.executionDeadline.trim()}`);
  }

  lines.push('');
  lines.push('Aguardo o contato para conferência técnica e agendamento da obra!');

  return lines.join('\n');
}

export function buildApprovalTeamWhatsAppUrl(
  quote: Quote,
  settings: ForzaSettings
): string {
  const teamPhone = normalizeWhatsAppBrazil(
    settings.whatsappTeam || COMPANY_WHATSAPP_FALLBACK
  );
  const text = encodeURIComponent(buildApprovalConfirmationMessage(quote, settings));
  return `https://wa.me/${teamPhone}?text=${text}`;
}

export function buildClientRegistrationNotifyMessage(
  quote: Quote,
  settings: ForzaSettings
): string {
  const lines = [
    `Olá, equipe *${settings.companyName}*! Acabei de enviar meu pré-cadastro para cotação.`,
    '',
    `*Protocolo:* ${quote.quoteNumber}`,
    `*Nome:* ${quote.clientName}`,
    `*WhatsApp:* ${quote.clientPhone}`,
    `*Endereço:* ${quote.clientZipCode ? `CEP ${quote.clientZipCode} — ` : ''}${
      quote.clientAddress
    }`,
    ...(quote.propertyType === 'predio'
      ? [
          `*Imóvel:* Prédio / Apartamento${
            quote.floorLevel !== null && quote.floorLevel !== undefined
              ? ` (${formatFloorLevelLabel(quote.floorLevel)})`
              : ''
          }`,
        ]
      : ['*Imóvel:* Casa / Térreo']),
    ...(quote.interestedItems && quote.interestedItems.length > 0
      ? [`*O que deseja cotar:* ${quote.interestedItems.join(', ')}`]
      : []),
    ...(quote.preferredVisitPeriod
      ? [`*Melhor turno para visita:* ${quote.preferredVisitPeriod}`]
      : []),
  ];
  return lines.join('\n');
}

export function buildClientRegistrationTeamNotifyUrl(
  quote: Quote,
  settings: ForzaSettings
): string {
  const teamPhone = normalizeWhatsAppBrazil(
    settings.whatsappTeam || COMPANY_WHATSAPP_FALLBACK
  );
  const text = encodeURIComponent(
    buildClientRegistrationNotifyMessage(quote, settings)
  );
  return `https://wa.me/${teamPhone}?text=${text}`;
}

export function buildClientFeedbackWhatsAppUrl(
  quote: Pick<Quote, 'quoteNumber' | 'clientName'>,
  feedback: Pick<ClientFeedback, 'category' | 'rating' | 'authorName' | 'message'>,
  settings: ForzaSettings
): string {
  const teamPhone = normalizeWhatsAppBrazil(
    settings.whatsappTeam || COMPANY_WHATSAPP_FALLBACK
  );
  const categoryLabel =
    feedback.category === 'elogio'
      ? 'Elogio'
      : feedback.category === 'sugestao'
      ? 'Sugestão'
      : 'Dúvida';
  const lines = [
    `Olá, equipe *${settings.companyName}*! Enviei um feedback sobre a proposta *${quote.quoteNumber}*:`,
    '',
    `*Tipo:* ${categoryLabel} (${feedback.rating}/5)`,
    `*Nome:* ${feedback.authorName || quote.clientName}`,
    `*Mensagem:* "${feedback.message}"`,
  ];
  return `https://wa.me/${teamPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildAdminFeedbackReplyWhatsAppUrl(
  quote: Pick<Quote, 'quoteNumber' | 'clientName' | 'clientPhone'>,
  feedback: Pick<ClientFeedback, 'category' | 'authorName'>,
  settings: ForzaSettings
): string {
  const phone = normalizeWhatsAppBrazil(quote.clientPhone || '');
  const categoryWord =
    feedback.category === 'elogio'
      ? 'pelo seu elogio'
      : feedback.category === 'sugestao'
      ? 'pela sua sugestão'
      : 'pela sua mensagem';
  const lines = [
    `Olá, ${feedback.authorName || quote.clientName}! Tudo bem?`,
    `Aqui é da equipe *${settings.companyName}*. Muito obrigado ${categoryWord} na proposta *${quote.quoteNumber}*!`,
  ];
  const encoded = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate;
}
