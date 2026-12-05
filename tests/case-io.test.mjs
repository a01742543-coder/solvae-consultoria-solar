import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { safeImportCase } from '../dist/solar/case-io.js';
import { createPricedDemoState } from '../dist/solar/demo.js';
import { calculate } from '../dist/solar/engine.js';

const catalog = JSON.parse(fs.readFileSync(new URL('../dist/solar/catalog.json', import.meta.url), 'utf8'));
const options = { catalog, createDemoState: createPricedDemoState };
const exported = state => JSON.parse(JSON.stringify({ format: 'SOLVAE-solar-v1', ...state }));

test('current case round-trip preserves exact documented quotes, prices and configuration', () => {
  const source = createPricedDemoState();
  source.settings.pvSeries = 9;
  source.settings.batteryParallel = 3;
  source.metadata.caseName = 'Caso guardado';
  source.metadata.clientName = 'Aula de prueba';
  source.metadata.proposalRef = 'SOL-06';
  source.settings.campusDaytimeKw = 0;
  const imported = safeImportCase(exported(source), options);
  assert.deepEqual(imported.prices, source.prices);
  assert.deepEqual(imported.quotes, source.quotes);
  assert.deepEqual(imported.priceOrigins, source.priceOrigins);
  assert.deepEqual(imported.settings, source.settings);
  assert.deepEqual(imported.loads, source.loads);
  assert.equal(imported.metadata.catalogRevision, 'solar-commercial-2026-12-04');
  assert.equal(imported.metadata.caseName, 'Caso guardado');
  assert.equal(imported.metadata.clientName, 'Aula de prueba');
  assert.equal(imported.metadata.proposalRef, 'SOL-06');
});

test('a changed supplier price cannot retain supplier attribution', () => {
  const source = createPricedDemoState();
  source.prices.panel += 1;
  const imported = safeImportCase(exported(source), options);
  assert.equal(imported.quotes.panel.origin, 'user');
  assert.equal(imported.priceOrigins.panel, 'importado');
  assert.equal(imported.prices.panel, source.prices.panel);
  assert.equal(imported.quotes.panel.url, source.quotes.panel.url);
  assert.equal(imported.quotes.inverter.origin, 'supplier');
});

test('other supplied quotations preserve their evidence and lot offer without verification', () => {
  const source = createPricedDemoState();
  source.prices.panel = 36000;
  source.quotes.panel = {
    origin: 'supplier', quotedAmountMxn: 36000, taxTreatment: 'excluded',
    supplier: 'Proveedor de prueba', url: 'https://example.org/oferta?lote=12&modelo=prueba',
    consultedAt: '2026-12-04', saleMode: 'lot', unitsPerLot: 12,
    untrustedApproval: true
  };
  const imported = safeImportCase(exported(source), options);
  assert.equal(imported.quotes.panel.origin, 'user');
  assert.equal(imported.priceOrigins.panel, 'importado');
  assert.equal(imported.quotes.panel.unitsPerLot, 12);
  assert.equal(imported.quotes.panel.saleMode, 'lot');
  assert.equal(imported.quotes.panel.url, source.quotes.panel.url);
  assert.equal(imported.quotes.panel.untrustedApproval, undefined);
});

test('any change to supplier evidence prevents trusted supplier attribution', () => {
  for (const [key, value] of [['supplier', 'Otro proveedor'], ['url', 'https://example.org/producto'], ['consultedAt', '2026-12-03'], ['quotedAmountMxn', 100], ['taxTreatment', 'unknown'], ['saleMode', 'lot'], ['unitsPerLot', 2]]) {
    const source = createPricedDemoState();
    source.quotes.panel[key] = value;
    const imported = safeImportCase(exported(source), options);
    assert.equal(imported.quotes.panel.origin, 'user', key);
    assert.equal(imported.priceOrigins.panel, 'importado', key);
  }
});

test('legacy case retains its load calculation while updating selection and commercial references', () => {
  const old = createPricedDemoState();
  delete old.metadata.catalogRevision;
  Object.assign(old.settings, { pvSeries: 6, pvParallel: 2, batterySeries: 2, batteryParallel: 7, gridVoltage: 230, frequency: 50, inverterEfficiency: .80, hsp: 4, schoolDays: 200, tariff: 4.5 });
  old.loads[1].qty = 10;
  old.prices = { panel: 2500, inverter: 35000, battery: 29900 };
  old.quotes.panel.url = 'https://example.org/old-catalog';
  const imported = safeImportCase(exported(old), options), current = createPricedDemoState();
  assert.equal(imported.settings.pvSeries, 10);
  assert.equal(imported.settings.pvParallel, 1);
  for (const key of ['batterySeries', 'batteryParallel', 'gridVoltage', 'frequency', 'inverterEfficiency']) assert.equal(imported.settings[key], current.settings[key], key);
  for (const key of ['hsp', 'schoolDays', 'tariff']) assert.equal(imported.settings[key], old.settings[key], key);
  assert.deepEqual(imported.loads, old.loads);
  assert.equal(calculate(imported, catalog).metrics.dailyKwh, 17.086);
  assert.deepEqual(imported.prices, current.prices);
  assert.deepEqual(imported.quotes, current.quotes);
  assert.match(imported.metadata.migrationNote, /catálogo comercial actual/);
});

test('a mismatched catalog revision also migrates instead of trusting stale products', () => {
  const source = createPricedDemoState();
  source.metadata.catalogRevision = 'otro-catalogo';
  source.settings.pvSeries = 6;
  source.prices.panel = 1;
  const imported = safeImportCase(exported(source), options);
  assert.equal(imported.settings.pvSeries, createPricedDemoState().settings.pvSeries);
  assert.equal(imported.prices.panel, createPricedDemoState().prices.panel);
  assert.equal(imported.metadata.catalogRevision, 'solar-commercial-2026-12-04');
});

test('unsafe or credential-bearing quotation URLs are rejected', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,unsafe', 'file:///tmp/price', '/relative-price', 'https://user:password@example.org/price', 'https://example.org/\nprice']) {
    const source = createPricedDemoState(); source.quotes.panel.url = url;
    assert.throws(() => safeImportCase(exported(source), options), /URL/, url);
  }
});

test('limits, calendar dates, types and engine ranges are validated', () => {
  const a = createPricedDemoState(); a.loads = Array.from({ length: 101 }, () => ({ ...a.loads[0] }));
  assert.throws(() => safeImportCase(exported(a), options), /100 equipos/);
  const b = createPricedDemoState(); b.quotes.panel.consultedAt = '2026-02-30';
  assert.throws(() => safeImportCase(exported(b), options), /fecha/i);
  const c = createPricedDemoState(); c.loads[0].critical = 'false';
  assert.throws(() => safeImportCase(exported(c), options), /booleana/);
  const d = createPricedDemoState(); d.loads[0].hours = 25;
  assert.throws(() => safeImportCase(exported(d), options), /horas/);
  const e = createPricedDemoState(); e.settings.hsp = null;
  assert.throws(() => safeImportCase(exported(e), options), /hsp/);
  const f = createPricedDemoState(); f.metadata.studentName = 'R'.repeat(500); f.loads[0].name = 'A'.repeat(300);
  const limited = safeImportCase(exported(f), options);
  assert.equal(limited.metadata.studentName.length, 180);
  assert.equal(limited.loads[0].name.length, 100);
});

test('prototype keys and fabricated verification flags do not propagate', () => {
  const source = exported(createPricedDemoState());
  const poisoned = JSON.parse(JSON.stringify(source).slice(0, -1) + ',"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
  poisoned.metadata.__proto__ = { polluted: true };
  poisoned.quotes.panel.verified = true;
  const imported = safeImportCase(poisoned, options);
  assert.equal(Object.hasOwn(imported, '__proto__'), false);
  assert.equal(Object.hasOwn(imported, 'constructor'), false);
  assert.equal(Object.hasOwn(imported.metadata, 'polluted'), false);
  assert.equal(imported.quotes.panel.verified, undefined);
  assert.equal({}.polluted, undefined);
});

test('missing quotations are imported as user entries, never inferred supplier proof', () => {
  const source = createPricedDemoState(); delete source.quotes;
  const imported = safeImportCase(exported(source), options);
  assert.ok(Object.values(imported.quotes).every(q => q.origin === 'user' && q.url === ''));
  assert.ok(Object.values(imported.priceOrigins).every(origin => origin === 'importado'));
});
