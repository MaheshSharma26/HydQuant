import test from 'node:test';
import assert from 'node:assert/strict';
import { mapYahooQuoteToSearchResult, searchLocalDirectory } from './search.ts';

test('searchLocalDirectory finds Indian NSE companies by company name or symbol', () => {
  const zomato = searchLocalDirectory('Zomato', 'NSE');
  assert.ok(zomato.some((item) => item.ticker === 'ETERNAL.NS' || item.ticker === 'ZOMATO.NS'));
  assert.ok(zomato.every((item) => item.market === 'NSE' && item.currency === 'INR'));

  const bajaj = searchLocalDirectory('Bajaj', 'NSE');
  assert.ok(bajaj.some((item) => item.ticker === 'BAJFINANCE.NS'));
});

test('mapYahooQuoteToSearchResult correctly classifies NSE, BSE, and US equities', () => {
  const nse = mapYahooQuoteToSearchResult({
    symbol: 'MRF.NS',
    longname: 'MRF Limited',
    exchange: 'NSI',
    exchDisp: 'NSE',
    quoteType: 'EQUITY',
    sectorDisp: 'Consumer Cyclical',
  });
  assert.ok(nse);
  assert.equal(nse.market, 'NSE');
  assert.equal(nse.exchange, 'NSE');
  assert.equal(nse.currency, 'INR');

  const bse = mapYahooQuoteToSearchResult({
    symbol: '500325.BO',
    shortname: 'RELIANCE INDUSTRIES',
    exchange: 'BSE',
    exchDisp: 'BSE',
    quoteType: 'EQUITY',
  });
  assert.ok(bse);
  assert.equal(bse.market, 'BSE');
  assert.equal(bse.currency, 'INR');

  const us = mapYahooQuoteToSearchResult({
    symbol: 'PLTR',
    longname: 'Palantir Technologies Inc.',
    exchange: 'NMS',
    exchDisp: 'NASDAQ',
    quoteType: 'EQUITY',
    sectorDisp: 'Technology',
  });
  assert.ok(us);
  assert.equal(us.market, 'US');
  assert.equal(us.currency, 'USD');

  // Non-equities (e.g., MUTUALFUND or OPTION) are filtered out
  const ignored = mapYahooQuoteToSearchResult({
    symbol: 'VFINX',
    quoteType: 'MUTUALFUND',
    exchange: 'NAS',
  });
  assert.equal(ignored, null);
});
