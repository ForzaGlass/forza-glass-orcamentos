import { normalizeCepDigits } from './calculations';

export interface ViaCepAddressResult {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string;
  uf: string;
  formattedAddress: string;
}

export async function lookupAddressByCep(
  rawCep: string
): Promise<ViaCepAddressResult | null> {
  const digits = normalizeCepDigits(rawCep);
  if (digits.length !== 8) return null;

  const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
  if (!response.ok) {
    throw new Error('Não foi possível consultar o CEP no momento.');
  }

  const data = (await response.json()) as {
    erro?: boolean;
    cep?: string;
    logradouro?: string;
    complemento?: string;
    bairro?: string;
    localidade?: string;
    uf?: string;
  };

  if (data.erro) {
    return null;
  }

  const logradouro = (data.logradouro ?? '').trim();
  const complemento = (data.complemento ?? '').trim();
  const bairro = (data.bairro ?? '').trim();
  const localidade = (data.localidade ?? '').trim();
  const uf = (data.uf ?? '').trim();

  const cityState = [localidade, uf].filter(Boolean).join(' - ');
  const formattedAddress = [logradouro, bairro, cityState]
    .filter(Boolean)
    .join(', ');

  return {
    cep: data.cep ?? digits,
    logradouro,
    complemento,
    bairro,
    localidade,
    uf,
    formattedAddress,
  };
}
