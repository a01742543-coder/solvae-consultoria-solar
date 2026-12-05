import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const code = fs.readFileSync(new URL('../dist/solar/engine.js', import.meta.url), 'utf8');
const { createDemoState, calculate, validateState, formatNumber, formatMoney } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

// Fixture deliberadamente hipotético: no representa modelos ni precios de mercado.
const catalog = {
  panel: { model: 'Módulo de prueba', pmpW: 450, vmpV: 44.6, impA: 10.09, vocV: 52.9, iscA: 10.74, betaVocPct: -0.24, betaVmpPct: null, priceMxn: null },
  inverter: { model: 'Inversor de prueba', acW: 6000, surgeW: 12000, maxPvW: 7800, maxDcV: 500, mpptMinV: 150, mpptMaxV: 425, startV: 125, mpptCount: 2,
    operatingCurrentA: [26, 13], shortCircuitA: [44, 22], maxStringsPerMppt: [2, 1], batteryMinV: 40, batteryMaxV: 60, maxDischargeA: 135, maxChargeA: 135,
    acVoltageOptions: [120, 240], frequencyHz: 60, priceMxn: null },
  battery: { model: 'Batería de prueba', nominalV: 48, capacityAh: 100, nominalKwh: 4.8, usableKwh: 4.56, dischargeMinV: 43.5, chargeMaxV: 53.5,
    recommendedA: 80, maxContinuousA: 100, maxChargeA: 100, maxParallel: 16, seriesAllowed: false, compatibilityVerified: false, priceMxn: null }
};
const near = (actual, expected, eps = 1e-8) => assert.ok(Math.abs(actual - expected) < eps, `${actual} != ${expected}`);

test('inventario: potencia conectada y kWh se calculan independientemente', () => {
  const r = calculate(createDemoState(), catalog);
  assert.equal(r.valid, true);
  near(r.metrics.connectedW, 3756);
  near(r.metrics.demandW, 3756);
  near(r.metrics.dailyKwh, 20.336);
  near(r.metrics.annualLoadKwh, 20.336 * 220);
  near(r.metrics.pvKw, 5.4);
  near(r.metrics.estimatedPvDailyKwh, 21.6);
  assert.equal(r.metrics.minPanels, 12);
});

test('horarios fraccionarios y medianoche conservan energía; demanda no es promedio horario', () => {
  const s = createDemoState();
  s.loads = [{ id: 'one', name: 'Uno', qty: 1, watts: 1000, start: 23.75, hours: 1.5, critical: true },
    { id: 'two', name: 'Dos', qty: 1, watts: 2000, start: 0.5, hours: 0.25, critical: false }];
  const r = calculate(s, catalog);
  near(r.metrics.dailyKwh, 2);
  near(r.metrics.connectedW, 3000);
  near(r.metrics.demandW, 3000);
  near(r.hourly.reduce((v, h) => v + h.loadKw, 0), 2);
  near(r.hourly[23].loadKw, 0.25);
});

test('inventario sin consumo no genera NaN, ahorro ni demanda ficticia', () => {
  const s = createDemoState(); s.loads = [];
  const r = calculate(s, catalog);
  assert.equal(r.valid, true);
  near(r.metrics.dailyKwh, 0); near(r.metrics.selfConsumedDailyKwh, 0);
  near(r.metrics.annualSavingsMxn, 0); near(r.metrics.coveragePct, 0);
  assert.equal(r.metrics.autonomyHours, null);
});

test('rechaza errores de unidades/rangos en lugar de seguir calculando', () => {
  for (const [key, bad] of [['hsp', 0], ['pr', 80], ['schoolDays', 366], ['pvSeries', 2.5], ['tariff', -1], ['inverterEfficiency', 95]]) {
    const s = createDemoState(); s.settings[key] = bad;
    const r = calculate(s, catalog);
    assert.equal(r.valid, false, key); assert.ok(r.errors.length > 0);
    assert.equal(r.metrics.dailyKwh, null);
  }
  const s = createDemoState(); s.loads[0].hours = 25;
  assert.ok(validateState(s).some(e => e.includes('horas')));
});

test('serie/paralelo, coeficiente porcentual y Voc en frío', () => {
  const s = createDemoState(), r = calculate(s, catalog);
  near(r.metrics.pvVmp, 267.6); near(r.metrics.pvVoc, 317.4);
  near(r.metrics.pvImp, 20.18); near(r.metrics.pvIsc, 21.48);
  near(r.metrics.coldVoc, 317.4 * 1.06);
  assert.equal(r.metrics.hotVmp, null);
  assert.equal(r.checks.find(c => c.id === 'pv-mppt-hot').status, 'pending');
  s.settings.pvSeries = 10;
  assert.equal(calculate(s, catalog).checks.find(c => c.id === 'pv-cold-voc').status, 'fail');
});

test('limita corriente por MPPT y respeta entradas, no solo corriente total', () => {
  const s = createDemoState(); s.settings.pvParallel = 4;
  const r = calculate(s, catalog);
  assert.deepEqual(r.stringsByMppt, [2, 2]);
  assert.equal(r.checks.find(c => c.id === 'mppt-current-1').status, 'pass');
  assert.equal(r.checks.find(c => c.id === 'mppt-current-2').status, 'fail');
  assert.equal(r.checks.find(c => c.id === 'mppt-strings-2').status, 'fail');
});

test('capacidad nominal, útil DC y útil AC permanecen distintas', () => {
  const r = calculate(createDemoState(), catalog);
  near(r.metrics.batteryNominalKwh, 9.6);
  near(r.metrics.batteryUsableDcKwh, 9.12);
  near(r.metrics.batteryUsableAcKwh, 9.12 * 0.96 * 0.95);
  near(r.metrics.autonomyHours, (9.12 * 0.96 * 0.95) / 1.516);
  assert.equal(r.checks.find(c => c.id === 'battery-protocol').status, 'pending');
  const s = createDemoState(); s.settings.batterySeries = 2;
  assert.equal(calculate(s, catalog).checks.find(c => c.id === 'battery-series').status, 'fail');
});

test('autoconsumo usa el perfil horario, batería no agrega generación ni carga inicial gratuita', () => {
  const s = createDemoState();
  s.loads = [{ id: 'night', name: 'Carga nocturna', qty: 1, watts: 1000, hours: 8, start: 18, critical: true }];
  const withBattery = calculate(s, catalog);
  s.settings.batteryDispatch = false;
  const withoutBattery = calculate(s, catalog);
  near(withoutBattery.metrics.directDailyKwh, 0);
  near(withoutBattery.metrics.selfConsumedDailyKwh, 0);
  assert.ok(withBattery.metrics.batteryDailyKwh > 0);
  assert.ok(withBattery.metrics.selfConsumedDailyKwh <= 8 + 1e-8);
  near(withBattery.metrics.cyclicStartSocKwh, withBattery.metrics.cyclicEndSocKwh, 1e-7);
  near(withBattery.metrics.batteryChargeDailyKwh - withBattery.metrics.batteryDailyKwh, withBattery.metrics.storageLossDailyKwh, 1e-7);
  near(withBattery.hourly.reduce((v, h) => v + h.directKw + h.batteryChargeKw + h.surplusKw, 0), withBattery.metrics.estimatedPvDailyKwh);
  assert.ok(withBattery.hourly.every(h => h.socKwh >= 0 && h.socKwh <= withBattery.metrics.batteryUsableDcKwh + 1e-8));
});

test('ausencia de límites de carga no se convierte en despacho ilimitado', () => {
  const c = structuredClone(catalog); c.inverter.maxChargeA = null;
  const s = createDemoState(); s.loads = [{ id: 'night', name: 'Carga', qty: 1, watts: 1000, hours: 8, start: 18, critical: true }];
  const r = calculate(s, c);
  near(r.metrics.batteryDailyKwh, 0);
  assert.equal(r.checks.find(c => c.id === 'storage-dispatch-specs').status, 'pending');
});

test('el SOC periódico converge incluso para bancos enormes y carga minúscula', () => {
  const s = createDemoState(); s.settings.batteryParallel = 1000;
  s.loads = [{ id: 'tiny', name: 'Carga mínima', qty: 1, watts: 1, hours: 1, start: 23, critical: true }];
  const largeBank = {...catalog, battery:{...catalog.battery, maxParallel:1000}};
  const r = calculate(s, largeBank);
  assert.equal(r.operatingBlockers.length, 0);
  near(r.metrics.cyclicStartSocKwh, r.metrics.cyclicEndSocKwh, 1e-7);
  near(r.metrics.selfConsumedDailyKwh, 0.001);
});

test('clipping y límite AC no permiten superar potencia del inversor', () => {
  const s = createDemoState(); s.settings.hsp = 12; s.settings.batteryParallel = 0;
  s.loads = [{ id: 'load', name: 'Carga', qty: 1, watts: 6000, hours: 24, start: 0, critical: false }];
  const r = calculate(s, catalog);
  assert.ok(r.metrics.clippedPvDailyKwh > 0);
  assert.ok(r.hourly.every(h => h.directKw + h.batteryDischargeKw <= 6 + 1e-8));
  assert.ok(r.metrics.selfConsumedDailyKwh <= r.metrics.dailyKwh);
});

test('cotización pendiente no trata precios ausentes como cero', () => {
  const r = calculate(createDemoState(), catalog);
  assert.equal(r.metrics.investmentMxn, null);
  assert.equal(r.metrics.paybackYears, null);
  assert.equal(r.economics.complete, false);
  assert.equal(r.budget.find(b => b.id === 'panel').unitPrice, null);
  assert.equal(formatMoney(null), 'Dato no disponible');
  assert.equal(formatNumber(undefined), 'Dato no disponible');
});

test('inversión, IVA, ahorro y payback se recalculan sin pagar excedentes', () => {
  const s = createDemoState(); s.prices = { panel: 1000, inverter: 10000, battery: 5000 };
  s.settings.installation = 2000; s.settings.extras = 1000; s.settings.pricesIncludeVAT = false;
  const r = calculate(s, catalog);
  near(r.metrics.investmentMxn, 35000 * 1.16);
  near(r.metrics.annualSavingsMxn, r.metrics.selfConsumedDailyKwh * 220 * 3.5);
  assert.ok(r.metrics.annualSelfConsumedKwh <= r.metrics.annualLoadKwh);
  near(r.metrics.paybackYears, r.metrics.investmentMxn / r.metrics.annualNetSavingsMxn);
  s.settings.annualMaintenance = r.metrics.annualSavingsMxn + 1;
  const negative = calculate(s, catalog);
  assert.equal(negative.metrics.paybackYears, null);
  assert.match(negative.economics.paybackReason, /Sin recuperación/);
});

test('sin baterías no exige pagar unidades inexistentes', () => {
  const s = createDemoState(); s.settings.batteryParallel = 0;
  s.prices = { panel: 1000, inverter: 10000, battery: null };
  const r = calculate(s, catalog);
  assert.equal(r.economics.complete, true);
  near(r.metrics.batteryCount, 0); near(r.metrics.batteryDailyKwh, 0);
  near(r.metrics.batteryUsableAcKwh, 0);
});

const supplierQuote = (taxTreatment, extra = {}) => ({ origin: 'supplier', taxTreatment, supplier: 'Proveedor de prueba',
  url: 'https://example.com/oferta-de-prueba', consultedAt: '2026-12-04', saleMode: 'unit', unitsPerLot: 1, ...extra });

test('IVA mixto: 1000 sin IVA + 1160 con IVA suman 2320 brutos en ambas bases del selector', () => {
  const s = createDemoState();
  s.settings.pvSeries = 1; s.settings.pvParallel = 1; s.settings.batteryParallel = 0;
  s.prices = { panel: 1000, inverter: 1160, battery: null };
  s.quotes.panel = supplierQuote('excluded'); s.quotes.inverter = supplierQuote('included');
  const gross = calculate(s, catalog);
  near(gross.metrics.investmentMxn, 2320);
  near(gross.budget.find(b => b.id === 'panel').unitPrice, 1160);
  near(gross.budget.find(b => b.id === 'inverter').enteredUnitPrice, 1160);
  assert.equal(gross.economics.amountsComplete, true);
  assert.equal(gross.economics.taxComplete, true);
  assert.equal(gross.economics.commerciallyDocumented, true);
  s.settings.pricesIncludeVAT = false;
  const net = calculate(s, catalog);
  near(net.economics.subtotalMxn, 2000); near(net.economics.vatMxn, 320);
  near(net.metrics.investmentMxn, 2320);
  near(net.budget.find(b => b.id === 'inverter').unitPrice, 1000);
  near(net.budget.find(b => b.id === 'panel').netTotalMxn, 1000);
  near(net.budget.find(b => b.id === 'inverter').grossTotalMxn, 1160);
});

test('IVA desconocido produce cifra hipotética y bandera pendiente aunque los importes estén completos', () => {
  const s = createDemoState(); s.settings.pvSeries = 1; s.settings.pvParallel = 1; s.settings.batteryParallel = 0;
  s.prices = { panel: 1000, inverter: 1000, battery: null };
  s.quotes.panel = supplierQuote('unknown'); s.quotes.inverter = supplierQuote('included');
  const gross = calculate(s, catalog);
  assert.equal(gross.economics.complete, true);
  assert.equal(gross.economics.amountsComplete, true);
  assert.equal(gross.economics.taxComplete, false);
  assert.equal(gross.economics.commerciallyDocumented, false);
  near(gross.metrics.investmentMxn, 2000);
  const panel = gross.budget.find(b => b.id === 'panel');
  assert.equal(panel.taxTreatment, 'unknown'); assert.equal(panel.effectiveTaxTreatment, 'included');
  assert.equal(panel.taxKnown, false);
  assert.ok(gross.economics.unknownTaxLabels.includes(panel.label));
  s.settings.pricesIncludeVAT = false;
  const net = calculate(s, catalog);
  near(net.metrics.investmentMxn, 2160);
  assert.equal(net.budget.find(b => b.id === 'panel').effectiveTaxTreatment, 'excluded');
  delete s.quotes;
  const legacy = calculate(s, catalog);
  near(legacy.metrics.investmentMxn, 2320);
  assert.equal(legacy.budget.find(b => b.id === 'panel').legacyQuote, true);
  assert.equal(legacy.economics.taxComplete, false);
});

test('oferta por lote: diez módulos instalados compran un lote de 36 y pagan su precio completo', () => {
  const s = createDemoState(); s.settings.pvSeries = 10; s.settings.pvParallel = 1; s.settings.batteryParallel = 0;
  s.prices = { panel: 36000, inverter: 10000, battery: null };
  s.quotes.panel = supplierQuote('included', { saleMode: 'lot', unitsPerLot: 36 });
  s.quotes.inverter = supplierQuote('included');
  const r = calculate(s, catalog), p = r.budget.find(b => b.id === 'panel');
  assert.equal(p.quantity, 1); assert.equal(p.installedQuantity, 10); assert.equal(p.purchasedQuantity, 36);
  assert.equal(p.saleMode, 'lot'); assert.equal(p.unitsPerLot, 36);
  near(p.enteredUnitPrice, 36000); near(p.unitPrice, 36000); near(p.total, 36000);
  near(r.metrics.investmentMxn, 46000);
  s.settings.pvParallel = 4;
  const p40 = calculate(s, catalog).budget.find(b => b.id === 'panel');
  assert.equal(p40.installedQuantity, 40); assert.equal(p40.quantity, 2); assert.equal(p40.purchasedQuantity, 72);
  near(p40.total, 72000);
  s.quotes.panel.unitsPerLot = 0;
  assert.equal(calculate(s, catalog).valid, false);
});

test('números completos, enlaces vacíos o precios editados nunca se declaran oferta comercial documentada', () => {
  const s = createDemoState(); s.settings.pvSeries = 1; s.settings.pvParallel = 1; s.settings.batteryParallel = 0;
  s.prices = { panel: 1000, inverter: 1000, battery: null };
  s.quotes.panel = supplierQuote('included'); s.quotes.inverter = supplierQuote('included');
  assert.equal(calculate(s, catalog).economics.commerciallyDocumented, true);
  s.quotes.panel.url = '';
  assert.equal(calculate(s, catalog).economics.commerciallyDocumented, false);
  s.quotes.panel = supplierQuote('included', { quotedAmountMxn: 900 });
  const edited = calculate(s, catalog);
  assert.equal(edited.budget.find(b => b.id === 'panel').origin, 'user');
  assert.equal(edited.budget.find(b => b.id === 'panel').priceSource, 'usuario');
  assert.equal(edited.economics.commerciallyDocumented, false);
  s.quotes.panel.quotedAmountMxn = 1000;
  s.priceOrigins = { panel: 'user' };
  assert.equal(calculate(s, catalog).budget.find(b => b.id === 'panel').origin, 'user');
  s.priceOrigins = {}; s.quotes.panel.origin = 'estimate';
  assert.equal(calculate(s, catalog).economics.commerciallyDocumented, false);
});

test('borrar un precio es autoritativo aunque exista precio previo en catálogo', () => {
  const c = structuredClone(catalog);
  Object.assign(c.panel, { priceMxn: 3550, priceVerified: true, priceTaxIncluded: true, supplier: 'Proveedor de prueba',
    supplierUrl: 'https://example.com/oferta-de-prueba', consultationDate: '2026-12-04' });
  const s = createDemoState(); s.settings.batteryParallel = 0;
  s.prices = { panel: 1000, inverter: 10000, battery: null };
  for (const blank of [null, '', undefined]) {
    s.prices.panel = blank;
    const r = calculate(s, c), p = r.budget.find(b => b.id === 'panel');
    assert.equal(r.valid, true);
    assert.equal(p.enteredUnitPrice, null); assert.equal(p.unitPrice, null); assert.equal(p.total, null);
    assert.equal(p.priceSource, 'pendiente'); assert.equal(p.amountFromCatalog, false);
    assert.equal(r.metrics.investmentMxn, null); assert.equal(r.metrics.paybackYears, null);
    assert.equal(r.economics.complete, false); assert.equal(r.economics.amountsComplete, false);
  }
  // Omitir la propiedad sí solicita el precio y la procedencia del catálogo;
  // no se arrastran metadatos de una captura anterior del usuario.
  delete s.prices.panel; s.priceOrigins = { panel: 'user' };
  s.quotes.panel = { origin: 'user', taxTreatment: 'unknown', saleMode: 'lot', unitsPerLot: 36 };
  const fallback = calculate(s, c).budget.find(b => b.id === 'panel');
  assert.equal(fallback.enteredUnitPrice, 3550);
  assert.equal(fallback.origin, 'supplier'); assert.equal(fallback.saleMode, 'unit');
  assert.equal(fallback.taxTreatment, 'included'); assert.equal(fallback.amountFromCatalog, true);
  assert.equal(fallback.commerciallyDocumented, true);
});

test('valida tipos booleanos, modo de venta y unidades enteras sin coerciones engañosas', () => {
  for (const units of [0, -1, 1.5, true, false, '', null]) {
    const s = createDemoState(); s.quotes.panel.saleMode = 'lot'; s.quotes.panel.unitsPerLot = units;
    assert.equal(calculate(s, catalog).valid, false, `unidades=${units}`);
  }
  for (const saleMode of [true, 'lote', 1]) {
    const s = createDemoState(); s.quotes.panel.saleMode = saleMode;
    assert.equal(calculate(s, catalog).valid, false);
  }
  for (const key of ['pricesIncludeVAT', 'batteryDispatch']) {
    const s = createDemoState(); s.settings[key] = 'false';
    assert.equal(calculate(s, catalog).valid, false);
  }
  const s = createDemoState(); s.loads[0].qty = true;
  assert.equal(calculate(s, catalog).valid, false);
  s.loads[0].qty = 12; s.prices.panel = true;
  assert.equal(calculate(s, catalog).valid, false);
});

test('dimensiona respaldo por energía y corriente y respeta el límite del inversor', () => {
  const state = createDemoState();
  const original = structuredClone(state);
  const demo = calculate(state, catalog);
  assert.equal(demo.backup.count, 2);
  near(demo.backup.hours, demo.metrics.autonomyHours);
  assert.deepEqual(state, original);
  state.settings.autonomyHours = 6;
  assert.equal(calculate(state, catalog).backup.count, 3);
  state.settings.autonomyHours = 0;
  assert.equal(calculate(state, catalog).backup.count, 0);
  state.settings.autonomyHours = 0.05;
  state.loads = [{ name: 'Prueba', qty:1, watts:5000, start:8, hours:1, critical:true }];
  assert.equal(calculate(state, catalog).backup.count, 2);
  state.loads[0].watts = 20000;
  assert.equal(calculate(state, catalog).backup.count, null);
});

test('el escenario compartido usa excedente simultáneo y conserva el presupuesto base', () => {
  const state = createDemoState();
  state.settings.campusDaytimeKw = 0;
  const base = calculate(state, catalog);
  near(base.campus.annualExtraKwh, 0);
  near(base.campus.gross, base.metrics.annualSavingsMxn);
  state.settings.schoolDays = 365;
  state.settings.campusDaytimeKw = 1000;
  const shared = calculate(state, catalog);
  const usable = shared.hourly.reduce((kwh, hour) => kwh + Math.min(hour.surplusKw,
    Math.max(0, catalog.inverter.acW / 1000 - hour.directKw - hour.batteryDischargeKw)), 0);
  near(shared.campus.annualExtraKwh, usable * 365);
  near(shared.campus.gross, shared.metrics.annualSavingsMxn + usable * 365 * state.settings.tariff);
  state.settings.schoolDays = 0;
  state.settings.campusDaytimeKw = 1;
  const holidays = calculate(state, catalog);
  near(holidays.metrics.annualSavingsMxn, 0);
  near(holidays.campus.annualExtraKwh, 365 * holidays.hourly.reduce((acc, h) => acc + Math.min(1, h.pvKw, catalog.inverter.acW / 1000), 0));
});
