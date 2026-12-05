import { readEquipment } from './equipment.js';
import { validateState } from './engine.js';

const REVISION = 'solar-commercial-2026-12-04';
const COMPONENTS = ['panel', 'inverter', 'battery'];
const METADATA_FIELDS = ['studentName', 'studentId', 'group', 'caseName', 'location', 'caseType', 'migrationNote', 'clientName', 'proposalRef'];
const DOCUMENT_FIELDS = ['supplier', 'url', 'consultedAt', 'quotedAmountMxn', 'taxTreatment', 'saleMode', 'unitsPerLot'];
const ELECTRICAL_SELECTION = new Set([
  'pvSeries', 'pvParallel', 'batterySeries', 'batteryParallel', 'gridVoltage', 'frequency',
  'inverterEfficiency', 'batteryChargeEfficiency', 'batteryDischargeEfficiency'
]);
const has = (value, key) => value !== null && typeof value === 'object' && Object.hasOwn(value, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function text(value, limit, label) {
  if (typeof value !== 'string') throw new Error(`${label}: se esperaba texto.`);
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, limit);
}

function amount(value, label, nullable = true) {
  if (nullable && value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`${label}: importe inválido.`);
  return value;
}

function sourceUrl(value) {
  if (value === '' || value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u0020\u007F]/.test(value)) throw new Error('La URL de la cotización no es válida.');
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('La URL de la cotización debe ser absoluta y usar http o https.'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) throw new Error('La URL de la cotización debe usar http o https, sin credenciales.');
  // Preserve the literal public URL so an exact trusted quotation round-trip does
  // not silently rewrite its evidence; the UI must still escape HTML attributes.
  return value;
}

function date(value) {
  if (value === '' || value === undefined || value === null) return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Fecha de consulta inválida; utiliza AAAA-MM-DD.');
  const parsed = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error('La fecha de consulta no existe.');
  return value;
}

function quote(raw, price) {
  if (raw !== undefined && raw !== null && !record(raw)) throw new Error('La cotización tiene un formato inválido.');
  const q = raw || {};
  const taxTreatment = has(q, 'taxTreatment') ? q.taxTreatment : 'unknown';
  const saleMode = has(q, 'saleMode') ? q.saleMode : 'unit';
  const unitsPerLot = has(q, 'unitsPerLot') ? q.unitsPerLot : 1;
  if (!['included', 'excluded', 'unknown'].includes(taxTreatment)) throw new Error('Tratamiento de IVA inválido.');
  if (!['unit', 'lot'].includes(saleMode)) throw new Error('Presentación comercial inválida.');
  if (typeof unitsPerLot !== 'number' || !Number.isSafeInteger(unitsPerLot) || unitsPerLot < 1 || unitsPerLot > 1000000) throw new Error('Las unidades por lote deben ser un entero positivo admitido.');
  return {
    origin: 'user',
    quotedAmountMxn: has(q, 'quotedAmountMxn') ? amount(q.quotedAmountMxn, 'Importe de referencia') : price,
    taxTreatment,
    supplier: has(q, 'supplier') ? text(q.supplier, 180, 'Proveedor') : '',
    url: sourceUrl(q.url),
    consultedAt: date(q.consultedAt),
    saleMode,
    unitsPerLot
  };
}

/**
 * Import only known fields. Public supplier attribution is retained solely for
 * an unchanged quotation already present in this application revision. Other
 * evidence remains available as user-supplied information, never re-verified
 * merely because a JSON file labels it "supplier".
 *
 * Pass the current priced demo factory as createDemoState. `catalog` is accepted
 * as context; a source file cannot replace the application's technical catalog.
 */
export function safeImportCase(raw, { catalog, createDemoState } = {}) {
  if (typeof createDemoState !== 'function') throw new Error('Falta la configuración inicial del catálogo actual.');
  if (!record(raw) || !record(raw.metadata) || !record(raw.settings) || !Array.isArray(raw.loads) || raw.loads.length > 100) throw new Error('El archivo no contiene un caso SOLVAE válido de hasta 100 equipos.');
  const defaults = createDemoState();
  if (!record(defaults) || !record(defaults.metadata) || !record(defaults.settings)) throw new Error('La configuración inicial del catálogo no es válida.');
  const state = structuredClone(defaults);
  const revision = defaults.metadata.catalogRevision || catalog?.revision || REVISION;
  const sameCatalog = raw.metadata.catalogRevision === revision;

  for (const key of METADATA_FIELDS) if (has(raw.metadata, key)) state.metadata[key] = text(raw.metadata[key], key === 'migrationNote' ? 500 : 180, `Dato ${key}`);
  state.metadata.catalogRevision = revision;

  for (const key of Object.keys(defaults.settings)) {
    if (!has(raw.settings, key) || (!sameCatalog && ELECTRICAL_SELECTION.has(key))) continue;
    const value = raw.settings[key], expected = typeof defaults.settings[key];
    if (!['number', 'boolean'].includes(expected) || typeof value !== expected || (expected === 'number' && !Number.isFinite(value))) throw new Error(`Parámetro ${key}: formato inválido.`);
    state.settings[key] = value;
  }

  state.loads = raw.loads.map((row, index) => {
    if (!record(row)) throw new Error(`Equipo ${index + 1}: formato inválido.`);
    const load = {
      id: has(row, 'id') && (typeof row.id === 'string' || typeof row.id === 'number') ? String(row.id).slice(0, 80) : String(index),
      name: has(row, 'name') ? text(row.name, 100, `Nombre del equipo ${index + 1}`) : `Equipo ${index + 1}`,
      critical: has(row, 'critical') ? row.critical : false
    };
    if (typeof load.critical !== 'boolean') throw new Error(`Equipo ${index + 1}: la selección de carga crítica debe ser booleana.`);
    for (const key of ['qty', 'watts', 'hours', 'start']) {
      if (typeof row[key] !== 'number' || !Number.isFinite(row[key])) throw new Error(`Equipo ${index + 1}: ${key} debe ser numérico.`);
      load[key] = row[key];
    }
    return load;
  });

  state.equipment = readEquipment(sameCatalog ? raw.equipment : undefined, catalog);
  if (sameCatalog) {
    state.prices = {};
    state.quotes = {};
    state.priceOrigins = {};
    if (raw.prices !== undefined && !record(raw.prices)) throw new Error('La sección de precios no es válida.');
    if (raw.quotes !== undefined && !record(raw.quotes)) throw new Error('La sección de cotizaciones no es válida.');
    for (const id of COMPONENTS) {
      const price = has(raw.prices, id) ? amount(raw.prices[id], `Precio de ${id}`) : null;
      const original = defaults.quotes?.[id];
      const imported = raw.quotes?.[id];
      const cleaned = quote(imported, price);
      const trusted = !state.equipment.selected[id] && imported?.origin === 'supplier' && original?.origin === 'supplier' &&
        typeof price === 'number' && price === defaults.prices?.[id] &&
        DOCUMENT_FIELDS.every(key => has(imported, key) && imported[key] === original[key] && cleaned[key] === original[key]);
      cleaned.origin = trusted ? 'supplier' : 'user';
      state.prices[id] = price;
      state.quotes[id] = cleaned;
      state.priceOrigins[id] = trusted ? 'proveedor' : 'importado';
    }
  } else {
    state.metadata.migrationNote = 'Caso actualizado al catálogo comercial actual: se conservaron el inventario, los datos del responsable y los parámetros del escenario. La selección eléctrica, los precios y sus referencias se restablecieron a los componentes actuales; revisa el dimensionamiento antes de usar los resultados.';
  }

  const errors = validateState(state);
  if (errors.length) throw new Error(errors[0]);
  return state;
}
