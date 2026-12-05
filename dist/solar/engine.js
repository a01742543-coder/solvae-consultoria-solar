/**
 * SOLVAE: motor académico FV sin dependencias ni acceso a la red.
 * Entradas y catálogo: ver createDemoState y las validaciones de calculate.
 * null significa dato no disponible, nunca cero supuesto para un dato comercial.
 * Energía: kWh; potencia: W (placas y demanda), kW (balance horario).
 * PR produce energía FV AC equivalente antes de almacenamiento. En el híbrido DC
 * el excedente AC equivalente se divide entre etaInv antes de cargar el banco;
 * la descarga atraviesa etaDescarga y etaInv una sola vez.
 */

const finite = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v));
const number = v => finite(v) ? Number(v) : null;
const positive = v => finite(v) && Number(v) > 0;
const sum = values => values.reduce((a, b) => a + b, 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const EPS = 1e-8;

export function createDemoState() {
  return {
    metadata: {
      studentName: 'Roberto Armenta Sarabia', studentId: 'A01742543', group: '302',
      caseName: 'Aula escolar · demostración editable', location: 'Aula de demostración', caseType: 'demo',
      clientName: '', proposalRef: ''
    },
    loads: [
      { id: 'led', name: 'Luminarias LED', qty: 12, watts: 18, hours: 6, start: 7, critical: true },
      { id: 'laptops', name: 'Computadoras portátiles', qty: 20, watts: 65, hours: 5, start: 8, critical: true },
      { id: 'projector', name: 'Proyector', qty: 1, watts: 300, hours: 3, start: 8, critical: false },
      { id: 'fans', name: 'Ventiladores', qty: 2, watts: 70, hours: 6, start: 7, critical: false },
      { id: 'ac', name: 'Aire acondicionado', qty: 1, watts: 1800, hours: 6, start: 9, critical: false }
    ],
    settings: {
      hsp: 5, pr: 0.8, schoolDays: 220, tariff: 3.5, campusDaytimeKw: 1, gridVoltage: 120, frequency: 60,
      minCellTemp: 0, maxCellTemp: 70, pvSeries: 6, pvParallel: 2,
      batterySeries: 1, batteryParallel: 2, autonomyHours: 3,
      inverterEfficiency: 0.95, batteryChargeEfficiency: 0.96, batteryDischargeEfficiency: 0.96,
      annualMaintenance: 0, installation: 0, extras: 0, contingencyPct: 0,
      vatPct: 16, pricesIncludeVAT: true, discountPct: 0, batteryDispatch: true
    },
    prices: { panel: null, inverter: null, battery: null },
    quotes: Object.fromEntries(['panel', 'inverter', 'battery'].map(id => [id, {
      origin: 'estimate', taxTreatment: 'unknown', supplier: '', url: '', consultedAt: '',
      saleMode: 'unit', unitsPerLot: 1
    }]))
  };
}

export function validateState(state) {
  const errors = [];
  if (!state || !Array.isArray(state.loads) || !state.settings) return ['Faltan el inventario o los parámetros del sistema.'];
  state.loads.forEach((row, i) => {
    const label = row.name || `Equipo ${i + 1}`;
    if (!finite(row.qty) || Number(row.qty) < 0 || !Number.isInteger(Number(row.qty))) errors.push(`${label}: la cantidad debe ser un entero no negativo.`);
    if (!finite(row.watts) || Number(row.watts) < 0) errors.push(`${label}: la potencia debe ser un número no negativo en W.`);
    if (!finite(row.hours) || Number(row.hours) < 0 || Number(row.hours) > 24) errors.push(`${label}: las horas de operación deben estar entre 0 y 24.`);
    if (!finite(row.start) || Number(row.start) < 0 || Number(row.start) >= 24) errors.push(`${label}: el inicio debe estar entre 0 y menos de 24 horas.`);
    if (row.critical !== undefined && typeof row.critical !== 'boolean') errors.push(`${label}: la selección de carga crítica debe ser booleana.`);
  });
  const s = state.settings;
  const range = (key, lo, hi, label, exclusiveLo = false, integer = false) => {
    const v = number(s[key]);
    if (v === null || (exclusiveLo ? v <= lo : v < lo) || v > hi || (integer && !Number.isInteger(v))) {
      errors.push(`${label}: valor inválido (${exclusiveLo ? 'mayor que ' : 'desde '}${lo} hasta ${hi}${integer ? ', entero' : ''}).`);
    }
  };
  range('hsp', 0, 24, 'Horas solares pico', true);
  range('pr', 0, 1, 'Rendimiento global FV (PR)', true);
  range('schoolDays', 0, 365, 'Días lectivos por año', false, true);
  range('tariff', 0, 1000, 'Tarifa en MXN/kWh');
  if (s.campusDaytimeKw !== undefined) range('campusDaytimeKw', 0, 10000, 'Demanda simultánea de otros espacios');
  range('gridVoltage', 0, 1000, 'Tensión AC', true);
  range('frequency', 0, 1000, 'Frecuencia', true);
  range('minCellTemp', -100, 150, 'Temperatura mínima de celda');
  range('maxCellTemp', -100, 150, 'Temperatura máxima de celda');
  if (finite(s.minCellTemp) && finite(s.maxCellTemp) && Number(s.minCellTemp) > Number(s.maxCellTemp)) errors.push('La temperatura mínima de celda no puede superar la máxima.');
  range('pvSeries', 1, 10000, 'Paneles por cadena', false, true);
  range('pvParallel', 1, 10000, 'Cadenas en paralelo', false, true);
  range('batterySeries', 1, 1000, 'Baterías en serie', false, true);
  range('batteryParallel', 0, 1000, 'Ramas de baterías en paralelo', false, true);
  range('autonomyHours', 0, 8760, 'Horas de respaldo solicitadas');
  for (const [key, label] of [['inverterEfficiency', 'Eficiencia del inversor'], ['batteryChargeEfficiency', 'Eficiencia de carga'], ['batteryDischargeEfficiency', 'Eficiencia de descarga']]) {
    if (s[key] !== undefined) range(key, 0, 1, label, true);
  }
  for (const key of ['annualMaintenance', 'installation', 'extras']) range(key, 0, 1e12, key);
  for (const key of ['contingencyPct', 'vatPct', 'discountPct']) range(key, 0, 100, key);
  for (const key of ['pricesIncludeVAT', 'batteryDispatch']) if (s[key] !== undefined && typeof s[key] !== 'boolean') errors.push(`${key}: la selección debe ser booleana.`);
  for (const [key, v] of Object.entries(state.prices || {})) if (v !== null && v !== '' && v !== undefined && (!finite(v) || Number(v) < 0)) errors.push(`Precio de ${key}: usa un número no negativo o deja el dato pendiente.`);
  for (const [key, q] of Object.entries(state.quotes || {})) {
    if (q === null || q === undefined) continue;
    if (typeof q !== 'object' || Array.isArray(q)) { errors.push(`Cotización de ${key}: formato inválido.`); continue; }
    if (q.origin !== undefined && !['estimate', 'supplier', 'user'].includes(q.origin)) errors.push(`Cotización de ${key}: origen inválido.`);
    if (q.taxTreatment !== undefined && !['included', 'excluded', 'unknown'].includes(q.taxTreatment)) errors.push(`Cotización de ${key}: tratamiento de IVA inválido.`);
    if (q.saleMode !== undefined && !['unit', 'lot'].includes(q.saleMode)) errors.push(`Cotización de ${key}: modo de venta inválido.`);
    if ((q.saleMode === 'lot' || q.unitsPerLot !== undefined) && (!positive(q.unitsPerLot) || !Number.isInteger(Number(q.unitsPerLot)))) errors.push(`Cotización de ${key}: las unidades por lote deben ser un entero positivo.`);
    if (q.quotedAmountMxn !== undefined && q.quotedAmountMxn !== null && (!finite(q.quotedAmountMxn) || Number(q.quotedAmountMxn) < 0)) errors.push(`Cotización de ${key}: el importe de referencia debe ser no negativo.`);
  }
  return errors;
}

function loadActive(row, t) {
  if (Number(row.hours) >= 24) return true;
  const elapsed = ((t - Number(row.start)) % 24 + 24) % 24;
  return elapsed < Number(row.hours) - EPS;
}

/** Fracción de una hora que el equipo está activo, incluidos cruces de medianoche. */
function activeFraction(row, hour) {
  const start = Number(row.start), end = start + Number(row.hours);
  return [-24, 0, 24].reduce((total, offset) => total + Math.max(0, Math.min(hour + 1, end + offset) - Math.max(hour, start + offset)), 0);
}

function demand(loads, criticalOnly = false) {
  const rows = loads.filter(r => !criticalOnly || r.critical);
  const boundaries = [...new Set([0, 24, ...rows.flatMap(r => [Number(r.start), (Number(r.start) + Number(r.hours)) % 24])])].sort((a, b) => a - b);
  return Math.max(0, ...boundaries.slice(0, -1).map((a, i) => {
    const t = (a + boundaries[i + 1]) / 2;
    return sum(rows.map(r => loadActive(r, t) ? Number(r.qty) * Number(r.watts) : 0));
  }));
}

function required(v) { return v.every(positive); }

export function calculate(state, catalog = {}) {
  const errors = validateState(state);
  const metrics = Object.fromEntries([
    'connectedW', 'demandW', 'dailyKwh', 'criticalW', 'criticalDailyKwh', 'pvCount', 'pvKw',
    'minPanels', 'estimatedPvDailyKwh', 'clippedPvDailyKwh', 'pvVmp', 'pvVoc', 'pvImp', 'pvIsc',
    'coldVoc', 'hotVmp', 'batteryCount', 'batteryNominalKwh', 'batteryUsableDcKwh', 'batteryUsableAcKwh',
    'autonomyHours', 'requiredBatteryKwh', 'directDailyKwh', 'batteryDailyKwh', 'selfConsumedDailyKwh',
    'gridDailyKwh', 'surplusDailyKwh', 'annualLoadKwh', 'annualPvKwh', 'annualSelfConsumedKwh',
    'annualSavingsMxn', 'annualNetSavingsMxn', 'investmentMxn', 'paybackYears', 'coveragePct'
  ].map(k => [k, null]));
  const result = { valid: errors.length === 0, errors, metrics, checks: [], hourly: [], budget: [], assumptions: [], economics: {} };
  if (errors.length) return result;
  const s = state.settings, panel = catalog.panel || {}, inv = catalog.inverter || {}, bat = catalog.battery || {};
  const check = (id, label, status, detail) => result.checks.push({ id, label, status, detail });
  const decide = (condition, known, success, fail, unknown) => known ? [condition ? 'pass' : 'fail', condition ? success : fail] : ['pending', unknown];
  const add = (id, label, condition, known, success, fail, unknown = 'Falta una especificación técnica verificable.') => check(id, label, ...decide(condition, known, success, fail, unknown));
  const nS = Number(s.pvSeries), nP = Number(s.pvParallel), bS = Number(s.batterySeries), bP = Number(s.batteryParallel);
  const efficiencyInput = s.inverterEfficiency ?? inv.efficiency;
  const etaInv = positive(efficiencyInput) && Number(efficiencyInput) <= 1 ? Number(efficiencyInput) : null;
  const etaCharge = Number(s.batteryChargeEfficiency ?? 0.96), etaDischarge = Number(s.batteryDischargeEfficiency ?? 0.96);
  const loads = state.loads;
  Object.assign(metrics, {
    connectedW: sum(loads.map(r => Number(r.qty) * Number(r.watts))), demandW: demand(loads),
    dailyKwh: sum(loads.map(r => Number(r.qty) * Number(r.watts) * Number(r.hours))) / 1000,
    criticalW: demand(loads, true),
    criticalDailyKwh: sum(loads.filter(r => r.critical).map(r => Number(r.qty) * Number(r.watts) * Number(r.hours))) / 1000,
    pvCount: nS * nP, batteryCount: bS * bP
  });
  metrics.annualLoadKwh = metrics.dailyKwh * Number(s.schoolDays);
  if (positive(panel.pmpW)) {
    metrics.pvKw = metrics.pvCount * Number(panel.pmpW) / 1000;
    metrics.estimatedPvDailyKwh = metrics.pvKw * Number(s.hsp) * Number(s.pr);
    metrics.minPanels = Math.ceil(metrics.dailyKwh / (Number(panel.pmpW) / 1000 * Number(s.hsp) * Number(s.pr)) - EPS);
    metrics.annualPvKwh = metrics.estimatedPvDailyKwh * 365;
  }
  for (const [out, source, count] of [['pvVmp', 'vmpV', nS], ['pvVoc', 'vocV', nS], ['pvImp', 'impA', nP], ['pvIsc', 'iscA', nP]]) {
    if (positive(panel[source])) metrics[out] = Number(panel[source]) * count;
  }
  if (metrics.pvVoc !== null && finite(panel.betaVocPct)) metrics.coldVoc = metrics.pvVoc * (1 + Number(panel.betaVocPct) / 100 * (Number(s.minCellTemp) - 25));
  if (metrics.pvVmp !== null && finite(panel.betaVmpPct)) metrics.hotVmp = metrics.pvVmp * (1 + Number(panel.betaVmpPct) / 100 * (Number(s.maxCellTemp) - 25));
  const nominalOne = positive(bat.nominalKwh) ? Number(bat.nominalKwh) : required([bat.nominalV, bat.capacityAh]) ? Number(bat.nominalV) * Number(bat.capacityAh) / 1000 : null;
  const usefulOne = positive(bat.usableKwh) && nominalOne !== null && Number(bat.usableKwh) <= nominalOne ? Number(bat.usableKwh) : null;
  if (bP === 0) {
    metrics.batteryNominalKwh = 0; metrics.batteryUsableDcKwh = 0; metrics.batteryUsableAcKwh = 0; metrics.autonomyHours = 0;
  } else {
    if (nominalOne !== null) metrics.batteryNominalKwh = nominalOne * metrics.batteryCount;
    if (usefulOne !== null) metrics.batteryUsableDcKwh = usefulOne * metrics.batteryCount;
    if (metrics.batteryUsableDcKwh !== null && etaInv !== null) {
      metrics.batteryUsableAcKwh = metrics.batteryUsableDcKwh * etaDischarge * etaInv;
      metrics.autonomyHours = metrics.criticalW > 0 ? metrics.batteryUsableAcKwh / (metrics.criticalW / 1000) : null;
    }
  }
  if (usefulOne !== null && nominalOne !== null && etaInv !== null) metrics.requiredBatteryKwh = (metrics.criticalW / 1000 * Number(s.autonomyHours)) / ((usefulOne / nominalOne) * etaDischarge * etaInv);

  // The selected equipment is a low-voltage parallel bank. Size for the
  // critical load only. The separate full-load check still runs below.
  result.backup = { count: null, hours: null, reason: '' };
  if (metrics.criticalW === 0 || Number(s.autonomyHours) === 0) {
    result.backup = { count: 0, hours: null, reason: 'El objetivo actual no requiere baterías de respaldo.' };
  } else if (metrics.requiredBatteryKwh === null ||
             !required([bat.maxContinuousA, bat.maxParallel, bat.dischargeMinV, bat.chargeMaxV,
                        inv.batteryMinV, inv.batteryMaxV, inv.maxDischargeA, inv.acW])) {
    result.backup.reason = 'Faltan especificaciones para dimensionar el banco.';
  } else {
    const criticalAmps = metrics.criticalW / (etaInv * Number(bat.dischargeMinV));
    const energyCount = Math.ceil(metrics.requiredBatteryKwh / nominalOne - EPS);
    const currentCount = Math.ceil(criticalAmps / Number(bat.maxContinuousA) - EPS);
    const count = Math.max(1, energyCount, currentCount);
    if (Number(bat.dischargeMinV) < Number(inv.batteryMinV) || Number(bat.chargeMaxV) > Number(inv.batteryMaxV)) {
      result.backup.reason = 'La tensión de este banco en paralelo queda fuera de la ventana del inversor.';
    } else if (criticalAmps > Number(inv.maxDischargeA) || metrics.criticalW > Number(inv.acW)) {
      result.backup.reason = 'La carga crítica supera la capacidad continua del inversor. Agregar baterías no resuelve ese límite.';
    } else if (count > Number(bat.maxParallel)) {
      result.backup.reason = `El objetivo exige ${count} módulos y el banco admite hasta ${bat.maxParallel} en paralelo.`;
    } else {
      result.backup = { count, hours: count * usefulOne * etaDischarge * etaInv * 1000 / metrics.criticalW, reason: '' };
    }
  }

  add('pv-energy', 'Cantidad de paneles por energía', metrics.pvCount >= metrics.minPanels, metrics.minPanels !== null,
    `El arreglo tiene ${metrics.pvCount} módulos; el mínimo energético estimado es ${metrics.minPanels}.`,
    `El arreglo tiene ${metrics.pvCount} módulos; se estiman al menos ${metrics.minPanels} por energía. Esta prueba no garantiza autoconsumo ni autonomía.`);
  add('inverter-load', 'Potencia continua del inversor', metrics.demandW <= Number(inv.acW), positive(inv.acW),
    `Demanda simultánea ${metrics.demandW.toFixed(0)} W ≤ ${inv.acW} W AC.`, `Demanda simultánea ${metrics.demandW.toFixed(0)} W > ${inv.acW} W AC.`);
  if (Number(s.gridVoltage) === 120 && (inv.acVoltageOptions || []).some(v => Number(v) === 240)) {
    add('inverter-leg-load', 'Carga por ramal de 120 V', metrics.demandW <= Number(inv.maxLegW120), positive(inv.maxLegW120),
      `Demanda ${formatNumber(metrics.demandW, 0)} W dentro del límite documentado de ${formatNumber(inv.maxLegW120, 0)} W por ramal.`,
      `Demanda ${formatNumber(metrics.demandW, 0)} W supera ${formatNumber(inv.maxLegW120, 0)} W por ramal; distribuir circuitos o redimensionar.`,
      'La salida 120/240 V requiere comprobar potencia por ramal y balance de circuitos; la potencia total no garantiza el suministro de toda el aula en un solo ramal de 120 V.');
  }
  check('inverter-surge', 'Arranques y potencia transitoria', 'pending', 'Las potencias de arranque y factores de potencia de los equipos no se midieron. La potencia continua no acredita el arranque de motores.');
  add('pv-dc-power', 'Potencia FV admitida', metrics.pvKw * 1000 <= Number(inv.maxPvW), metrics.pvKw !== null && positive(inv.maxPvW),
    `Arreglo ${formatNumber(metrics.pvKw, 2)} kWp dentro del máximo ${formatNumber(Number(inv.maxPvW) / 1000, 2)} kW DC.`,
    'La potencia DC instalada supera la potencia FV máxima admitida por el inversor.');
  add('pv-cold-voc', 'Voc de la cadena en frío', metrics.coldVoc < Number(inv.maxDcV), metrics.coldVoc !== null && positive(inv.maxDcV),
    `Voc a ${s.minCellTemp} °C de celda: ${formatNumber(metrics.coldVoc)} V < ${inv.maxDcV} V DC máximo.`,
    `Voc a ${s.minCellTemp} °C de celda: ${formatNumber(metrics.coldVoc)} V alcanza o supera ${inv.maxDcV} V DC.`,
    'Se requieren Voc, coeficiente de Voc y tensión DC máxima del inversor.');
  add('pv-mppt-stc', 'Ventana MPPT en STC', metrics.pvVmp >= Number(inv.mpptMinV) && metrics.pvVmp <= Number(inv.mpptMaxV), metrics.pvVmp !== null && required([inv.mpptMinV, inv.mpptMaxV]),
    `Vmp de cadena ${formatNumber(metrics.pvVmp)} V dentro de ${inv.mpptMinV}–${inv.mpptMaxV} V.`,
    `Vmp de cadena ${formatNumber(metrics.pvVmp)} V fuera de ${inv.mpptMinV}–${inv.mpptMaxV} V.`);
  add('pv-mppt-hot', 'Vmp en caliente', metrics.hotVmp >= Number(inv.mpptMinV) && metrics.hotVmp <= Number(inv.mpptMaxV), metrics.hotVmp !== null && required([inv.mpptMinV, inv.mpptMaxV]),
    `Vmp a ${s.maxCellTemp} °C de celda: ${formatNumber(metrics.hotVmp)} V, dentro de MPPT.`,
    `Vmp a ${s.maxCellTemp} °C de celda: ${formatNumber(metrics.hotVmp)} V, fuera de MPPT.`,
    'Falta el coeficiente de Vmp documentado; no se sustituye por el coeficiente de Voc.');
  add('pv-start', 'Tensión de arranque FV', metrics.pvVoc >= Number(inv.startV), metrics.pvVoc !== null && positive(inv.startV),
    `Voc en STC ${formatNumber(metrics.pvVoc)} V ≥ tensión de arranque ${inv.startV} V.`, 'La cadena no alcanza la tensión de arranque en STC.');
  const mpptCount = positive(inv.mpptCount) && Number.isInteger(Number(inv.mpptCount)) ? Number(inv.mpptCount) : null;
  const stringsByMppt = mpptCount ? Array.from({ length: mpptCount }, (_, i) => Math.floor(nP / mpptCount) + (i < nP % mpptCount ? 1 : 0)) : [];
  result.stringsByMppt = stringsByMppt;
  if (!mpptCount) check('mppt-current', 'Corriente por MPPT', 'pending', 'Falta el número de MPPT del inversor.');
  stringsByMppt.forEach((strings, i) => {
    if (!strings) return;
    const operating = number(inv.operatingCurrentA?.[i]), short = number(inv.shortCircuitA?.[i]);
    const maxStrings = inv.maxStringsPerMppt || inv.maxStringsByMppt;
    if (Array.isArray(maxStrings)) add(`mppt-strings-${i + 1}`, `Entradas de cadenas MPPT ${i + 1}`, strings <= Number(maxStrings[i]), positive(maxStrings[i]),
      `${strings} cadena(s) para un máximo documentado de ${maxStrings[i]}.`,
      `${strings} cadena(s) exceden las ${maxStrings[i]} admitidas en este MPPT.`);
    add(`mppt-current-${i + 1}`, `Corriente operativa MPPT ${i + 1}`, strings * Number(panel.impA) <= operating, positive(panel.impA) && operating !== null,
      `${strings} cadena(s): ${formatNumber(strings * Number(panel.impA))} A ≤ ${operating} A.`,
      `${strings} cadena(s): ${formatNumber(strings * Number(panel.impA))} A > ${operating} A.`);
    add(`mppt-isc-${i + 1}`, `Cortocircuito MPPT ${i + 1}`, strings * Number(panel.iscA) <= short, positive(panel.iscA) && short !== null,
      `Isc de ${strings} cadena(s): ${formatNumber(strings * Number(panel.iscA))} A ≤ ${short} A.`,
      `Isc de ${strings} cadena(s): ${formatNumber(strings * Number(panel.iscA))} A > ${short} A.`);
  });
  add('ac-voltage', 'Tensión y frecuencia AC', (inv.acVoltageOptions || []).some(v => Number(v) === Number(s.gridVoltage)) && Number(inv.frequencyHz) === Number(s.frequency), Array.isArray(inv.acVoltageOptions) && positive(inv.frequencyHz),
    `Salida seleccionada ${s.gridVoltage} V / ${s.frequency} Hz documentada.`, 'La tensión o frecuencia seleccionada no coincide con la salida documentada del inversor.');
  if (bP > 0) {
    add('battery-series', 'Conexión del banco', bS === 1 || (bat.seriesAllowed === true && (!bat.maxSeries || bS <= bat.maxSeries)), typeof bat.seriesAllowed === 'boolean',
      `${bS} en serie × ${bP} en paralelo.`, bat.maxSeries > 1 ? `La ficha admite hasta ${bat.maxSeries} módulos en serie.` : 'El fabricante no admite conectar este modelo de batería en serie.');
    add('battery-parallel', 'Límite de baterías en paralelo', bP <= Number(bat.maxParallel), positive(bat.maxParallel),
      `${bP} ramas dentro del límite de ${bat.maxParallel}.`, `Se superan las ${bat.maxParallel} ramas en paralelo permitidas.`);
    const voltageKnown = required([bat.dischargeMinV, bat.chargeMaxV, inv.batteryMinV, inv.batteryMaxV]);
    add('battery-voltage', 'Ventana de tensión del banco', Number(bat.dischargeMinV) * bS >= Number(inv.batteryMinV) && Number(bat.chargeMaxV) * bS <= Number(inv.batteryMaxV), voltageKnown,
      `Banco ${formatNumber(Number(bat.dischargeMinV) * bS)}–${formatNumber(Number(bat.chargeMaxV) * bS)} V dentro de ${inv.batteryMinV}–${inv.batteryMaxV} V.`,
      'El intervalo de operación del banco excede la ventana de batería del inversor.');
    const dcCurrentNeeded = etaInv !== null && positive(bat.dischargeMinV) ? metrics.demandW / (etaInv * Number(bat.dischargeMinV) * bS) : null;
    metrics.batteryRequiredDcA = dcCurrentNeeded;
    add('battery-current', 'Corriente continua de respaldo', dcCurrentNeeded <= Number(bat.maxContinuousA) * bP && dcCurrentNeeded <= Number(inv.maxDischargeA), dcCurrentNeeded !== null && required([bat.maxContinuousA, inv.maxDischargeA]),
      `A demanda completa se requieren ${formatNumber(dcCurrentNeeded)} A DC; el banco y el inversor admiten esta corriente.`,
      `Se requieren ${formatNumber(dcCurrentNeeded)} A DC a tensión mínima; supera el límite del banco o inversor.`);
    check('battery-protocol', 'Compatibilidad de modelo y comunicación', bat.compatibilityVerified === true ? 'pass' : 'pending', bat.compatibilityVerified === true ? (bat.compatibilityNote || 'Pareja inversor-batería documentada; aplicar protocolo y versiones indicados por fabricante.') : bat.compatibilityDocumented === true ? (bat.compatibilityNote || 'La familia inversor-batería aparece en lista oficial; falta verificar firmware, protocolo y configuración del equipo concreto. El caso es de demostración.') : 'Se requiere lista oficial de compatibilidad y configuración de comunicación/BMS. Coincidir en voltaje no es suficiente.');
    add('battery-capacity', 'Capacidad útil documentada', usefulOne !== null, usefulOne !== null,
      `Banco: ${formatNumber(metrics.batteryNominalKwh)} kWh nominales y ${formatNumber(metrics.batteryUsableDcKwh)} kWh útiles DC.`, '', 'Falta la capacidad útil/DoD verificable; la capacidad nominal no se considera totalmente utilizable.');
  }

  if (metrics.criticalW > 0 && Number(s.autonomyHours) > 0) {
    add('battery-autonomy', 'Autonomía de cargas críticas', metrics.autonomyHours >= Number(s.autonomyHours), metrics.autonomyHours !== null,
      `${formatNumber(metrics.autonomyHours)} h con el banco elegido; objetivo ${s.autonomyHours} h.`,
      `El banco elegido ofrece ${formatNumber(metrics.autonomyHours)} h de las ${s.autonomyHours} h solicitadas.`);
  }

  // Energy targets can be missed by a technically operable grid-connected system.
  const sizingTargets = new Set(['pv-energy', 'battery-autonomy']);
  result.operatingBlockers = result.checks.filter(item => item.status === 'fail' && !sizingTargets.has(item.id));
  if (result.operatingBlockers.some(item => item.id.startsWith('battery-'))) metrics.autonomyHours = null;

  // Balance de un día lectivo representativo. Convergencia a SOC periódico, sin
  // aportar una carga inicial ficticia al ahorro. El inventario define la energía
  // promedio de cada hora; demandaW se calcula por intervalos exactos aparte.
  if (!result.operatingBlockers.length && metrics.estimatedPvDailyKwh !== null && positive(inv.acW) && etaInv !== null) {
    const solarWeights = Array.from({ length: 24 }, (_, h) => h >= 6 && h < 18 ? Math.sin(Math.PI * (h + 0.5 - 6) / 12) : 0);
    const normalizer = sum(solarWeights);
    const loadKws = Array.from({ length: 24 }, (_, h) => sum(loads.map(r => Number(r.qty) * Number(r.watts) * activeFraction(r, h))) / 1000);
    const rawPv = solarWeights.map(w => w / normalizer * metrics.estimatedPvDailyKwh);
    const invKw = Number(inv.acW) / 1000;
    const storageKnown = metrics.batteryUsableDcKwh !== null;
    const cap = s.batteryDispatch && bP > 0 && storageKnown ? metrics.batteryUsableDcKwh : 0;
    const bankMinV = positive(bat.dischargeMinV) ? Number(bat.dischargeMinV) * bS : null;
    const bankNomV = positive(bat.nominalV) ? Number(bat.nominalV) * bS : null;
    const dischargeA = positive(bat.maxContinuousA) && positive(inv.maxDischargeA) ? Math.min(Number(bat.maxContinuousA) * bP, Number(inv.maxDischargeA)) : 0;
    const chargeBankA = positive(bat.maxChargeA) ? Number(bat.maxChargeA) : positive(bat.recommendedA) ? Number(bat.recommendedA) : 0;
    const chargeInvA = positive(inv.maxChargeA) ? Number(inv.maxChargeA) : null;
    const chargeA = chargeInvA === null ? 0 : Math.min(chargeBankA * bP, chargeInvA);
    const chargeLimitDcKw = bankNomV !== null ? chargeA * bankNomV / 1000 : 0;
    const dischargeLimitDcKw = bankMinV !== null ? dischargeA * bankMinV / 1000 : 0;
    if (cap > 0 && (!positive(chargeA) || !positive(dischargeA))) check('storage-dispatch-specs', 'Potencia de carga y descarga para balance', 'pending', 'Faltan límites de corriente de carga/descarga verificables. El balance no utiliza almacenamiento sin esos límites.');
    function runDay(initialSoc) {
      let soc = initialSoc;
      const hourly = [];
      for (let h = 0; h < 24; h++) {
        const pvKw = rawPv[h], loadKw = loadKws[h];
        const directKw = Math.min(pvKw, loadKw, invKw);
        const pvRemainingDc = Math.max(0, (pvKw - directKw) / etaInv);
        let chargeDc = cap > 0 ? Math.min(pvRemainingDc, chargeLimitDcKw, (cap - soc) / etaCharge) : 0;
        chargeDc = Math.max(0, chargeDc); soc += chargeDc * etaCharge;
        const unmet = Math.max(0, loadKw - directKw);
        const batteryDischargeKw = cap > 0 ? Math.max(0, Math.min(unmet, invKw - directKw, dischargeLimitDcKw * etaDischarge * etaInv, soc * etaDischarge * etaInv)) : 0;
        const withdrawnDc = batteryDischargeKw / (etaDischarge * etaInv); soc = clamp(soc - withdrawnDc, 0, cap);
        const batteryChargeKw = chargeDc * etaInv; // AC equivalente del excedente solar enviado al banco.
        const surplusKw = Math.max(0, pvKw - directKw - batteryChargeKw);
        const gridKw = Math.max(0, loadKw - directKw - batteryDischargeKw);
        hourly.push({ hour: h, loadKw, pvKw, directKw, batteryChargeKw, batteryDischargeKw, gridKw, surplusKw, socKwh: soc,
          storageLossKwh: chargeDc * (1 - etaCharge) * etaInv + withdrawnDc * (1 - etaDischarge) * etaInv,
          curtailedKw: Math.max(0, pvKw - invKw - batteryChargeKw) });
      }
      return { hourly, endSoc: soc };
    }
    // El mapa F(SOC) es monótono y no expansivo: F(0)>=0 y F(cap)<=cap.
    // Buscar un punto fijo evita inventar una carga inicial, incluso cuando un
    // banco enorme tardaría más de un año de iteraciones diarias en llenarse.
    let soc = 0, day = runDay(0);
    if (day.endSoc > 1e-9 && cap > 0) {
      let lo = 0, hi = cap;
      for (let n = 0; n < 64; n++) {
        const mid = (lo + hi) / 2;
        const delta = runDay(mid).endSoc - mid;
        if (delta > 0) lo = mid; else hi = mid;
      }
      soc = (lo + hi) / 2;
      day = runDay(soc);
    }
    result.hourly = day.hourly;
    Object.assign(metrics, {
      directDailyKwh: sum(day.hourly.map(r => r.directKw)), batteryDailyKwh: sum(day.hourly.map(r => r.batteryDischargeKw)),
      gridDailyKwh: sum(day.hourly.map(r => r.gridKw)), surplusDailyKwh: sum(day.hourly.map(r => r.surplusKw)),
      clippedPvDailyKwh: sum(day.hourly.map(r => r.curtailedKw)),
      batteryChargeDailyKwh: sum(day.hourly.map(r => r.batteryChargeKw)),
      storageLossDailyKwh: sum(day.hourly.map(r => r.storageLossKwh)), cyclicStartSocKwh: soc, cyclicEndSocKwh: day.endSoc
    });
    metrics.selfConsumedDailyKwh = Math.min(metrics.dailyKwh, metrics.directDailyKwh + metrics.batteryDailyKwh);
    metrics.annualSelfConsumedKwh = metrics.selfConsumedDailyKwh * Number(s.schoolDays);
    metrics.annualSavingsMxn = metrics.annualSelfConsumedKwh * Number(s.tariff);
    metrics.annualNetSavingsMxn = metrics.annualSavingsMxn - Number(s.annualMaintenance);
    // Sensitivity only: the classroom keeps first claim on PV and storage.
    // Other rooms use only simultaneous remaining AC power behind the same meter.
    const campusKw = Number(s.campusDaytimeKw ?? 1);
    const classDays = Number(s.schoolDays);
    const classExtra = sum(day.hourly.map(row => Math.min(campusKw, row.surplusKw,
      Math.max(0, invKw - row.directKw - row.batteryDischargeKw))));
    const offDayExtra = sum(rawPv.map(pvKw => Math.min(campusKw, pvKw, invKw)));
    const annualExtraKwh = classExtra * classDays + offDayExtra * (365 - classDays);
    const gross = metrics.annualSavingsMxn + annualExtraKwh * Number(s.tariff);
    result.campus = { loadKw: campusKw, annualExtraKwh,
      avoidedKwh: metrics.annualSelfConsumedKwh + annualExtraKwh,
      gross, net: gross - Number(s.annualMaintenance), payback: null };
    metrics.coveragePct = metrics.dailyKwh > 0 ? metrics.selfConsumedDailyKwh / metrics.dailyKwh * 100 : 0;
  }

  // Conciliación por partida: cada oferta conserva su unidad real de venta y
  // tratamiento de IVA. unitPrice es por unidad O por lote según saleMode;
  // nunca se divide una oferta de lote para aparentar una venta individual.
  const componentRows = [['panel', `Módulos · ${panel.model || 'modelo pendiente'}`, metrics.pvCount, panel], ['inverter', `Inversor · ${inv.model || 'modelo pendiente'}`, 1, inv], ['battery', `Baterías · ${bat.model || 'modelo pendiente'}`, metrics.batteryCount, bat]];
  const targetTaxTreatment = s.pricesIncludeVAT ? 'included' : 'excluded';
  const taxFactor = 1 + Number(s.vatPct) / 100;
  const validSourceUrl = value => {
    try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && Boolean(u.hostname) && !u.username && !u.password; } catch { return false; }
  };
  const validConsultationDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  for (const [id, label, installedQuantity, item] of componentRows) {
    const hasExplicitPrice = Object.prototype.hasOwnProperty.call(state.prices || {}, id);
    const entered = number(state.prices?.[id]);
    // Una celda borrada es un dato pendiente, no una orden de recuperar una
    // oferta anterior. Solo la ausencia de la propiedad permite usar catálogo.
    const price = hasExplicitPrice ? entered : number(item.priceMxn);
    const catalogQuote = {
      origin: item.priceVerified === true ? 'supplier' : 'estimate',
      taxTreatment: item.priceTaxIncluded === true ? 'included' : item.priceTaxIncluded === false ? 'excluded' : 'unknown',
      supplier: item.supplier || '', url: item.supplierUrl || '', consultedAt: item.consultationDate || '',
      saleMode: item.priceSaleMode === 'lot' || item.saleMode === 'lot' ? 'lot' : 'unit',
      unitsPerLot: item.unitsPerLot || 1, quotedAmountMxn: item.priceMxn
    };
    const q = hasExplicitPrice ? state.quotes?.[id] || {} : catalogQuote;
    const legacyQuote = hasExplicitPrice ? !state.quotes?.[id] : item.priceVerified !== true;
    const saleMode = q.saleMode === 'lot' ? 'lot' : 'unit';
    const unitsPerLot = saleMode === 'lot' ? Number(q.unitsPerLot) : 1;
    const quantity = saleMode === 'lot' ? Math.ceil(installedQuantity / unitsPerLot) : installedQuantity;
    const purchasedQuantity = quantity * unitsPerLot;
    const taxTreatment = ['included', 'excluded'].includes(q.taxTreatment) ? q.taxTreatment : 'unknown';
    const effectiveTaxTreatment = taxTreatment === 'unknown' ? targetTaxTreatment : taxTreatment;
    const taxKnown = taxTreatment !== 'unknown';
    let origin = ['estimate', 'supplier', 'user'].includes(q.origin) ? q.origin : entered !== null ? 'user' : 'estimate';
    const priorOrigin = state.priceOrigins?.[id];
    if (hasExplicitPrice && ['user', 'usuario'].includes(priorOrigin)) origin = 'user';
    // Un importe distinto de la oferta observada deja de atribuirse al proveedor.
    const quotedAmount = number(q.quotedAmountMxn);
    if (hasExplicitPrice && origin === 'supplier' && entered !== null && quotedAmount !== null && Math.abs(entered - quotedAmount) > 0.000001) origin = 'user';
    const supplier = String(q.supplier || '').trim();
    const url = String(q.url || '').trim();
    const consultedAt = String(q.consultedAt || '').trim();
    const traceable = supplier.length > 0 && validSourceUrl(url) && validConsultationDate(consultedAt);
    const commerciallyDocumented = price !== null && origin === 'supplier' && traceable && taxKnown && !legacyQuote;
    const netUnitPrice = price === null ? null : effectiveTaxTreatment === 'included' ? price / taxFactor : price;
    const grossUnitPrice = price === null ? null : effectiveTaxTreatment === 'excluded' ? price * taxFactor : price;
    const unitPrice = s.pricesIncludeVAT ? grossUnitPrice : netUnitPrice;
    const total = quantity === 0 ? 0 : unitPrice === null ? null : quantity * unitPrice;
    const priceSource = price === null ? 'pendiente' : origin === 'supplier' ? 'proveedor' : origin === 'user' ? 'usuario' : 'estimación';
    const source = price === null ? 'Precio pendiente' : origin === 'supplier' ? supplier || 'Proveedor sin identificar' : origin === 'user' ? 'Importe capturado por el usuario' : 'Supuesto editable de demostración';
    result.budget.push({ id, label, quantity, installedQuantity, purchasedQuantity, saleMode, unitsPerLot,
      enteredUnitPrice: price, unitPrice, total, netTotalMxn: quantity === 0 ? 0 : netUnitPrice === null ? null : quantity * netUnitPrice,
      grossTotalMxn: quantity === 0 ? 0 : grossUnitPrice === null ? null : quantity * grossUnitPrice,
      taxTreatment, effectiveTaxTreatment, normalizedTaxTreatment: targetTaxTreatment, taxKnown,
      origin, priceSource, source, supplier, url, sourceUrl: url, consultedAt, consultationDate: consultedAt,
      quotedAmountMxn: quotedAmount, commerciallyDocumented, legacyQuote, amountFromCatalog: !hasExplicitPrice });
  }
  for (const [id, label] of [['installation', 'Instalación · entrada editable'], ['extras', 'Otros conceptos · entrada editable']]) {
    const price = Number(s[id]);
    result.budget.push({ id, label, quantity: 1, installedQuantity: 1, purchasedQuantity: 1, saleMode: 'unit', unitsPerLot: 1,
      enteredUnitPrice: price, unitPrice: price, total: price,
      netTotalMxn: s.pricesIncludeVAT ? price / taxFactor : price, grossTotalMxn: s.pricesIncludeVAT ? price : price * taxFactor,
      taxTreatment: targetTaxTreatment, effectiveTaxTreatment: targetTaxTreatment, normalizedTaxTreatment: targetTaxTreatment,
      taxKnown: true, origin: 'user', priceSource: 'usuario', source: 'Importe capturado por el usuario',
      supplier: '', url: '', sourceUrl: '', consultedAt: '', consultationDate: '', quotedAmountMxn: null,
      commerciallyDocumented: false, legacyQuote: false });
  }
  const missingPrices = result.budget.some(r => r.total === null);
  const knownSubtotal = sum(result.budget.filter(r => r.total !== null).map(r => r.total));
  const relevantRows = result.budget.filter(r => r.installedQuantity > 0 && (['panel', 'inverter', 'battery'].includes(r.id) || r.total > 0));
  const unknownTaxRows = relevantRows.filter(r => !r.taxKnown);
  const undocumentedRows = relevantRows.filter(r => !r.commerciallyDocumented);
  result.economics.knownSubtotalMxn = knownSubtotal;
  result.economics.complete = !missingPrices;
  result.economics.amountsComplete = !missingPrices;
  result.economics.taxComplete = unknownTaxRows.length === 0;
  result.economics.commerciallyDocumented = !missingPrices && unknownTaxRows.length === 0 && undocumentedRows.length === 0;
  result.economics.missingPriceLabels = result.budget.filter(r => r.total === null).map(r => r.label);
  result.economics.unknownTaxLabels = unknownTaxRows.map(r => r.label);
  result.economics.undocumentedPriceLabels = undocumentedRows.map(r => r.label);
  if (!missingPrices) {
    const discount = knownSubtotal * Number(s.discountPct) / 100;
    const contingency = (knownSubtotal - discount) * Number(s.contingencyPct) / 100;
    const base = knownSubtotal - discount + contingency;
    const vat = s.pricesIncludeVAT ? base - base / (1 + Number(s.vatPct) / 100) : base * Number(s.vatPct) / 100;
    metrics.investmentMxn = base + (s.pricesIncludeVAT ? 0 : vat);
    Object.assign(result.economics, { subtotalMxn: knownSubtotal, discountMxn: discount, contingencyMxn: contingency, vatMxn: vat, vatIncluded: Boolean(s.pricesIncludeVAT), totalMxn: metrics.investmentMxn });
    if (metrics.annualNetSavingsMxn > 0) metrics.paybackYears = metrics.investmentMxn / metrics.annualNetSavingsMxn;
  }
  if (result.campus && result.campus.net > 0 && metrics.investmentMxn !== null) {
    result.campus.payback = metrics.investmentMxn / result.campus.net;
  }
  result.economics.paybackReason = result.operatingBlockers.length ? 'Corrige la incompatibilidad eléctrica para estimar el ahorro y la recuperación.' : missingPrices ? 'Faltan precios para calcular la inversión completa.' : metrics.annualNetSavingsMxn === null ? 'Faltan datos para estimar el ahorro.' : metrics.annualNetSavingsMxn <= 0 ? 'Sin recuperación bajo estos supuestos: el beneficio neto anual no es positivo.' : 'Recuperación simple, sin descuento financiero ni sustituciones futuras.';
  result.assumptions = [
    'Caso académico editable: cantidades, potencias, horarios, HSP, tarifa y costos introducidos no son mediciones ni cotizaciones comerciales salvo fuente explícita.',
    'Demanda: máximo simultáneo según horarios declarados; consumo: cantidad × W × h / 1000. No se infieren factores de potencia, arranques ni simultaneidad adicional.',
    'HSP constante y curva solar sinusoidal de 06:00 a 18:00: día representativo, sin meteorología, sombras, degradación ni estacionalidad. Las temperaturas son de celda.',
    'PR es rendimiento FV AC equivalente antes del almacenamiento e incluye la conversión FV a AC. El inversor no se aplica de nuevo a la generación directa.',
    `Almacenamiento híbrido DC equivalente: carga η=${formatNumber(etaCharge, 2)}, descarga η=${formatNumber(etaDischarge, 2)}, inversor η=${formatNumber(etaInv, 2)}. Son supuestos editables de simulación, no eficiencias certificadas; la carga parte solo de excedente solar, no de la red.`,
    'El balance usa pasos de una hora y SOC periódico; no se cuenta una carga inicial gratuita. No representa control MPPT, transitorios ni una simulación dinámica del fabricante.',
    'Autonomía: banco útil completo abasteciendo la demanda crítica constante; no garantiza igual tiempo con otras cargas, temperatura, envejecimiento o arranques.',
    'Ahorro: energía efectivamente autoconsumida del día lectivo × días lectivos × tarifa editable. No se pagan excedentes ni se contabiliza energía de vacaciones como ahorro.',
    'Producción anual FV es potencial del día representativo × 365; autoconsumo anual usa únicamente días lectivos. La batería almacena energía, no genera electricidad adicional.',
    'Presupuesto preliminar: cada partida conserva su precio observado por unidad o lote y se normaliza a la base de IVA del selector. Un precio por lote compra lotes completos: las unidades compradas pueden exceder las instaladas.',
    'IVA desconocido: se interpreta provisionalmente según el selector global, como hipótesis explícita; no equivale a confirmar el tratamiento fiscal del proveedor. Los registros antiguos sin cotización conservan la aritmética global y se marcan como origen no documentado.',
    'Importes completos no equivalen a una cotización comercial documentada: se requieren origen de proveedor, nombre, enlace, fecha de consulta y tratamiento de IVA por partida. La aplicación conserva esos datos declarados y no autentica una página ni su vigencia automáticamente.',
    'Incluye únicamente conceptos visibles; mantenimiento solo según entrada; recuperación simple sin financiamiento, inflación, reemplazos ni valor residual. Instalación y otros conceptos son importes del usuario salvo documentación explícita.',
    'Es un dimensionamiento y cotización preliminares para fines académicos, no un proyecto ejecutivo autorizado para construcción. Comprobaciones pendientes no equivalen a compatibilidad aprobada.'
  ];
  return result;
}

export function formatNumber(value, decimals = 2) {
  return finite(value) ? new Intl.NumberFormat('es-MX', { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(Number(value)) : 'Dato no disponible';
}
export function formatMoney(value) {
  return finite(value) ? new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 }).format(Number(value)) : 'Dato no disponible';
}
export const formatters = { number: formatNumber, money: formatMoney };
