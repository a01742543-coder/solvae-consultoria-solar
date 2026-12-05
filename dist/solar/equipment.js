export const types = { panel: 'Panel', inverter: 'Inversor', battery: 'Batería' };

// Input names deliberately match the electrical quantities used by the calculation.
export const fieldsByType = {
  panel: [
    ['pmpW','Potencia nominal (Wp)'], ['vmpV','Tensión de máxima potencia (Vmp, V)'],
    ['impA','Corriente de máxima potencia (Imp, A)'], ['vocV','Tensión en circuito abierto (Voc, V)'],
    ['iscA','Corriente de cortocircuito (Isc, A)'], ['betaVocPct','Coeficiente de Voc (%/°C)','coefficient'],
    ['betaVmpPct','Coeficiente de Vmp (%/°C)','coefficient']
  ],
  inverter: [
    ['acW','Potencia continua AC (W)'], ['maxPvW','Potencia FV máxima (W)'],
    ['maxDcV','Tensión FV máxima (V)'], ['startV','Tensión de arranque FV (V)'],
    ['mpptMinV','Tensión MPPT mínima (V)'], ['mpptMaxV','Tensión MPPT máxima (V)'],
    ['mpptCount','Número de seguidores MPPT','count'],
    ['operatingCurrentA','Corriente operativa por MPPT (A)','list'],
    ['shortCircuitA','Corriente de cortocircuito por MPPT (A)','list'],
    ['maxStringsByMppt','Cadenas máximas por MPPT','counts'],
    ['batteryMinV','Tensión de batería mínima (V)'], ['batteryMaxV','Tensión de batería máxima (V)'],
    ['maxChargeA','Corriente de carga máxima (A)'], ['maxDischargeA','Corriente de descarga máxima (A)'],
    ['acVoltageOptions','Tensiones de salida AC (V)','list'], ['frequencyHz','Frecuencia AC (Hz)']
  ],
  battery: [
    ['nominalV','Tensión nominal (V)'], ['capacityAh','Capacidad nominal (Ah)'],
    ['usableKwh','Energía útil por módulo (kWh)'], ['dischargeMinV','Tensión mínima de descarga (V)'],
    ['chargeMaxV','Tensión máxima de carga (V)'], ['maxChargeA','Corriente máxima de carga (A)'],
    ['maxContinuousA','Corriente continua de descarga (A)'], ['maxParallel','Máximo de ramas en paralelo','count'],
    ['maxSeries','Máximo de módulos por rama en serie','count']
  ]
};

const maxModels = 60;
function fail(message) { throw new Error(message); }
function shortText(value, label, max = 140) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f\x7f]/.test(value)) fail('Revisa el campo «' + label + '».');
  return value.trim();
}
function webUrl(value, label) {
  const text = shortText(value, label, 2048);
  try {
    const url = new URL(text);
    if (['https:', 'http:'].includes(url.protocol) && url.hostname && !url.username && !url.password && !/\s/.test(text)) return text;
  } catch {}
  fail('Usa un enlace web válido en «' + label + '».');
}
function numeric(value, label, kind = '') {
  const optional = kind === 'coefficient' || kind === 'price';
  if (value == null || value === '') {
    if (optional) return null;
    fail('Falta «' + label + '».');
  }
  if (typeof value !== 'number' && typeof value !== 'string') fail('Valor inválido en «' + label + '».');
  if (typeof value === 'string' && !value.trim()) fail('Valor vacío en «' + label + '».');
  const n = Number(value);
  const valid = Number.isFinite(n) && (kind === 'coefficient' ? n >= -2 && n <= 2 : kind === 'price' ? n >= 0 : n > 0);
  if (!valid || Math.abs(n) > 1e10 || (kind === 'count' && (!Number.isSafeInteger(n) || n > 100))) fail('Revisa el valor de «' + label + '».');
  return n;
}
function list(value, label, kind) {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',').map(v => v.trim()) : [];
  if (!parts.length || parts.length > 100) fail('Revisa la lista de «' + label + '».');
  return parts.map(v => numeric(v, label, kind === 'counts' ? 'count' : ''));
}

export function readModel(input) {
  if (!input || !Object.hasOwn(types, input.type) || !/^local-[\w-]{1,70}$/.test(input.id)) fail('Identificador de equipo inválido.');
  const row = { id: input.id, type:input.type, manufacturer:shortText(input.manufacturer, 'Marca'), model:shortText(input.model, 'Modelo'),
    sourceUrl:webUrl(input.sourceUrl,'Ficha técnica'), supplier:shortText(input.supplier,'Proveedor'),
    supplierUrl:webUrl(input.supplierUrl,'Enlace del proveedor'), consultationDate:shortText(input.consultationDate,'Fecha',10),
    taxTreatment:input.taxTreatment, priceMxn:numeric(input.priceMxn, 'Precio por unidad', 'price') };
  const day = new Date(row.consultationDate + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.consultationDate) || !Number.isFinite(day.getTime()) || day.toISOString().slice(0,10) !== row.consultationDate) fail('Fecha de consulta inválida.');
  if (!['included','excluded','unknown'].includes(row.taxTreatment)) fail('Indica el tratamiento de IVA.');
  for (const [key,label,kind] of fieldsByType[row.type]) row[key] = kind === 'list' || kind === 'counts' ? list(input[key],label,kind) : numeric(input[key],label,kind);
  if (row.type === 'panel' && (row.vocV <= row.vmpV || row.iscA < row.impA)) fail('Revisa la ficha: Voc debe superar Vmp e Isc debe ser mayor o igual a Imp.');
  if (row.type === 'inverter') {
    if (!(row.mpptMinV < row.mpptMaxV && row.mpptMaxV <= row.maxDcV && row.startV <= row.maxDcV && row.batteryMinV < row.batteryMaxV)) fail('Revisa las ventanas de tensión del inversor.');
    for (const key of ['operatingCurrentA','shortCircuitA','maxStringsByMppt']) if (row[key].length !== row.mpptCount) fail('Introduce un valor por seguidor MPPT en las tres listas, separado por comas.');
    if (row.operatingCurrentA.some((v,i)=>v>row.shortCircuitA[i])) fail('La corriente operativa supera el límite de cortocircuito de un seguidor.');
  }
  if (row.type === 'battery') {
    if (!(row.dischargeMinV <= row.nominalV && row.nominalV <= row.chargeMaxV && row.dischargeMinV < row.chargeMaxV)) fail('Revisa las tensiones mínima, nominal y máxima de la batería.');
    if (row.usableKwh > row.nominalV * row.capacityAh / 1000 + 1e-8) fail('La energía útil excede la capacidad nominal calculada con V y Ah.');
  }
  return row;
}

export function readEquipment(raw, base) {
  if (raw === undefined) return { models:[], selected:{} };
  if (!raw || !Array.isArray(raw.models) || raw.models.length > maxModels || !raw.selected || typeof raw.selected !== 'object' || Array.isArray(raw.selected)) fail('El catálogo del caso tiene un formato inválido.');
  const models = raw.models.map(readModel);
  if (new Set(models.map(m=>m.id)).size !== models.length) fail('El catálogo contiene identificadores repetidos.');
  const selected = {};
  for (const type of Object.keys(types)) {
    const id = raw.selected[type];
    if (!id || id === base?.[type]?.id) continue;
    if (!models.some(p=>p.type===type && p.id===id)) fail('El caso selecciona un modelo que falta en el catálogo.');
    selected[type] = id;
  }
  return {models,selected};
}

export function registerModel(equipment, input, base, editId = null) {
  const index = editId ? equipment.models.findIndex(p=>p.id===editId && p.type===input.type) : -1;
  if (editId && (index < 0 || input.id !== editId)) fail('No se encontró la ficha que deseas editar.');
  if (index < 0 && equipment.models.length >= maxModels) fail('El caso admite hasta 60 fichas.');
  const model = readModel(input);
  const name = p => (p.manufacturer+' '+p.model).toLocaleLowerCase('es-MX');
  if ([base[model.type],...equipment.models.filter(p=>p.type===model.type && p.id!==editId)].some(p=>name(p)===name(model))) fail('Ya existe una ficha de esta marca y modelo.');
  if (index < 0) equipment.models.push(model);
  else equipment.models[index] = model;
  return model;
}

export function activeCatalog(base, equipment = {}) {
  const current = {...base};
  for (const type of Object.keys(types)) {
    const model = equipment.models?.find(p=>p.type===type && p.id===equipment.selected?.[type]);
    if (!model) continue;
    const source = {institution:model.manufacturer,title:'Ficha técnica de '+model.model,url:model.sourceUrl,consultationDate:model.consultationDate};
    current[type] = {...model, custom:true, brand:model.manufacturer, name:model.manufacturer+' '+model.model,
      priceVerified:false, priceTaxIncluded:{included:true,excluded:false}[model.taxTreatment], sources:[source],
      limitations:['Ficha y referencia comercial capturadas por el usuario. Confirmar revisión y vigencia con el proveedor.']};
    if (type === 'battery') Object.assign(current.battery,{nominalKwh:model.nominalV*model.capacityAh/1000,seriesAllowed:model.maxSeries>1});
  }
  if (current.inverter.custom || current.battery.custom) {
    current.compatibility = {};
    current.battery = {...current.battery, compatibilityVerified:false, compatibilityDocumented:false, compatibilityNote:''};
  }
  if (Object.keys(types).some(type=>current[type].custom)) {
    const sources = Object.keys(types).flatMap(type=>current[type].sources || []);
    current.sources = [...new Map(sources.filter(s=>s.id!=='pylon-compat' || current.compatibility.protocol).map(s=>[s.url,s])).values()];
    if (!current.compatibility.protocol) for (const type of ['inverter','battery']) {
      current[type] = {...current[type],sources:current[type].sources.filter(s=>s.id!=='pylon-compat')};
    }
  }
  return current;
}

export function applyModel(state, base, type, id, defaults) {
  if (!Object.hasOwn(types,type)) fail('Tipo de equipo inválido.');
  const model = state.equipment.models.find(p=>p.id===id && p.type===type);
  if (!model && id !== base[type].id) fail('Modelo no disponible.');
  if (model) state.equipment.selected[type]=id;
  else delete state.equipment.selected[type];
  state.prices[type] = model ? model.priceMxn : defaults.prices[type];
  state.quotes[type] = model ? {origin:'user',supplier:model.supplier,url:model.supplierUrl,consultedAt:model.consultationDate,
    quotedAmountMxn:model.priceMxn,taxTreatment:model.taxTreatment,saleMode:'unit',unitsPerLot:1} : structuredClone(defaults.quotes[type]);
  state.priceOrigins[type] = model ? 'usuario' : defaults.priceOrigins[type];
}

