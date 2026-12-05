import { formatMoney, formatNumber } from './engine.js';

export function classroomSummary(state, result) {
  if (!result.valid) return 'Corrige las entradas del caso para consultar su recomendación.';
  const m = result.metrics;
  const rows = state.loads.map(load => ({
    name: load.name,
    energy: load.qty * load.watts * load.hours / 1000
  }));
  const top = rows.reduce((best, row) => row.energy > best.energy ? row : best, { energy: 0 });
  const total = `El aula consume ${formatNumber(m.dailyKwh)} kWh por día lectivo.`;
  if (!top.energy) return total + ' Agrega equipos y sus horas de uso para dimensionar el sistema.';
  const share = formatNumber(100 * top.energy / m.dailyKwh, 0);
  return total + ` El equipo con mayor consumo es «${top.name}» (${share} %). El arreglo seleccionado tiene ${formatNumber(m.pvCount, 0)} paneles y una potencia de ${formatNumber(m.pvKw)} kWp.`;
}

export function backupSummary(state, result) {
  const bank = result.backup;
  if (!bank) return 'Corrige las entradas para calcular el respaldo.';
  if (bank.reason) return bank.reason;
  const m = result.metrics;
  const equipment = bank.count === 1 ? 'se recomienda 1 batería' : `se recomiendan ${bank.count} baterías en paralelo`;
  return `Para respaldar ${formatNumber(m.criticalW / 1000)} kW durante ${formatNumber(state.settings.autonomyHours, 1)} h se requieren ${formatNumber(m.requiredBatteryKwh)} kWh nominales por energía. Considerando también la corriente continua, ${equipment}. Con ese banco recomendado y completamente cargado, la autonomía estimada es de ${formatNumber(bank.hours)} h.`;
}

export const campusAssumption = 'El aula y las demás cargas comparten medidor. Se supone una demanda adicional constante entre las 06:00 y las 18:00 los 365 días. El aula y su batería tienen prioridad durante los días lectivos. Los demás espacios solo aprovechan energía solar simultánea dentro del límite del inversor. Los excedentes sin consumir valen cero.';

export function comparisonRows(result) {
  if (!result.campus) return [];
  const m = result.metrics, c = result.campus;
  const years = (value, net) => Number.isFinite(value) ? formatNumber(value) + ' años'
    : net <= 0 ? 'Sin recuperación' : 'Falta inversión';
  return [
    ['Compra de red evitada al año', formatNumber(m.annualSelfConsumedKwh) + ' kWh', formatNumber(c.avoidedKwh) + ' kWh'],
    ['Ahorro bruto anual', formatMoney(m.annualSavingsMxn), formatMoney(c.gross)],
    ['Beneficio neto anual', formatMoney(m.annualNetSavingsMxn), formatMoney(c.net)],
    ['Recuperación simple', years(m.paybackYears, m.annualNetSavingsMxn), years(c.payback, c.net)]
  ];
}
