import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BASE_PRICE_USD,
  convertUsdPrice,
  formatCurrencyPrice,
  getDefaultCurrencyRates,
  guessInitialCurrency,
  sanitizeRatesMap,
} from './currency.ts';

test('BASE_PRICE_USD is 25', () => {
  assert.equal(BASE_PRICE_USD, 25);
});

test('convertUsdPrice converts accurately and respects zero-decimal JPY', () => {
  const rates = { ...getDefaultCurrencyRates(), EUR: 0.9, JPY: 150.33 };
  assert.equal(convertUsdPrice(25, 'USD', rates), 25);
  assert.equal(convertUsdPrice(25, 'EUR', rates), 22.5);
  assert.equal(convertUsdPrice(25, 'JPY', rates), 3758);
});

test('sanitizeRatesMap rejects invalid/negative/non-finite rates and keeps USD = 1', () => {
  const clean = sanitizeRatesMap({
    USD: 999,
    EUR: 0.91,
    GBP: -2,
    CHF: 'bad',
    JPY: Number.POSITIVE_INFINITY,
  });
  const defaults = getDefaultCurrencyRates();
  assert.equal(clean.USD, 1);
  assert.equal(clean.EUR, 0.91);
  assert.equal(clean.GBP, defaults.GBP);
  assert.equal(clean.CHF, defaults.CHF);
  assert.equal(clean.JPY, defaults.JPY);
});

test('formatCurrencyPrice outputs USD and EUR cleanly', () => {
  assert.equal(formatCurrencyPrice(25, 'USD'), '$25.00');
  const eur = formatCurrencyPrice(23, 'EUR');
  assert.ok(eur.includes('23,00') && eur.includes('€'));
});

test('guessInitialCurrency picks sensible default from browser locale', () => {
  assert.equal(guessInitialCurrency('it-IT'), 'EUR');
  assert.equal(guessInitialCurrency('en-GB'), 'GBP');
  assert.equal(guessInitialCurrency('de-CH'), 'CHF');
  assert.equal(guessInitialCurrency('ja-JP'), 'JPY');
  assert.equal(guessInitialCurrency('pt-BR'), 'BRL');
  assert.equal(guessInitialCurrency('en-US'), 'USD');
});
