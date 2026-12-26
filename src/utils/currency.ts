export const BASE_PRICE_USD = 25;

export type SupportedCurrency = 'USD' | 'EUR' | 'GBP' | 'CHF' | 'CAD' | 'AUD' | 'JPY' | 'BRL';

export interface CurrencyMeta {
  code: SupportedCurrency;
  label: string;
  symbol: string;
  decimals: number;
  fallbackRate: number;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyMeta[] = [
  { code: 'USD', label: 'Dollaro USA (USD)', symbol: '$', decimals: 2, fallbackRate: 1 },
  { code: 'EUR', label: 'Euro (EUR)', symbol: '€', decimals: 2, fallbackRate: 0.92 },
  { code: 'GBP', label: 'Sterlina UK (GBP)', symbol: '£', decimals: 2, fallbackRate: 0.79 },
  { code: 'CHF', label: 'Franco svizzero (CHF)', symbol: 'CHF', decimals: 2, fallbackRate: 0.88 },
  { code: 'CAD', label: 'Dollaro canadese (CAD)', symbol: 'CA$', decimals: 2, fallbackRate: 1.38 },
  { code: 'AUD', label: 'Dollaro australiano (AUD)', symbol: 'A$', decimals: 2, fallbackRate: 1.52 },
  { code: 'JPY', label: 'Yen giapponese (JPY)', symbol: '¥', decimals: 0, fallbackRate: 154 },
  { code: 'BRL', label: 'Real brasiliano (BRL)', symbol: 'R$', decimals: 2, fallbackRate: 5.75 },
] as const;

export type CurrencyRates = Record<SupportedCurrency, number>;

export function getDefaultCurrencyRates(): CurrencyRates {
  return SUPPORTED_CURRENCIES.reduce((acc, item) => {
    acc[item.code] = item.fallbackRate;
    return acc;
  }, {} as CurrencyRates);
}

export function getCurrencyMeta(code: SupportedCurrency): CurrencyMeta {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0];
}

export function sanitizeRatesMap(raw: unknown): CurrencyRates {
  const defaults = getDefaultCurrencyRates();
  if (!raw || typeof raw !== 'object') return defaults;
  const input = raw as Record<string, unknown>;
  const result: CurrencyRates = { ...defaults, USD: 1 };
  for (const item of SUPPORTED_CURRENCIES) {
    if (item.code === 'USD') continue;
    const val = Number(input[item.code]);
    if (Number.isFinite(val) && val > 0 && val < 100_000) {
      result[item.code] = val;
    }
  }
  return result;
}

export function convertUsdPrice(
  amountUsd: number,
  currency: SupportedCurrency,
  rates: CurrencyRates
): number {
  const safeUsd = Number.isFinite(amountUsd) && amountUsd >= 0 ? amountUsd : 0;
  const meta = getCurrencyMeta(currency);
  const rate = currency === 'USD' ? 1 : Number(rates[currency]) > 0 ? rates[currency] : meta.fallbackRate;
  const factor = 10 ** meta.decimals;
  return Math.round(safeUsd * rate * factor) / factor;
}

export function formatCurrencyPrice(amount: number, currency: SupportedCurrency): string {
  const meta = getCurrencyMeta(currency);
  const safeAmount = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  const locale = currency === 'USD' ? 'en-US' : 'it-IT';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(safeAmount);
}

export function guessInitialCurrency(browserLocale?: string): SupportedCurrency {
  const loc = (browserLocale || '').toLowerCase();
  if (loc.includes('-gb') || loc.includes('_gb')) return 'GBP';
  if (loc.includes('-ch') || loc.includes('_ch')) return 'CHF';
  if (loc.includes('-ca') || loc.includes('_ca')) return 'CAD';
  if (loc.includes('-au') || loc.includes('_au')) return 'AUD';
  if (loc.startsWith('ja')) return 'JPY';
  if (loc.includes('-br') || loc.includes('_br')) return 'BRL';
  if (loc.startsWith('it') || loc.startsWith('de') || loc.startsWith('fr') || loc.startsWith('es') || loc.startsWith('pt-pt') || loc.startsWith('nl')) {
    return 'EUR';
  }
  return 'USD';
}
