import { calculate, formatMoney, formatNumber } from './engine.js?v=estudio3';

export function designDecision(result) {
  if (!result.valid) return {title:'Completa los datos del aula', text:result.errors[0], tab:'aula', action:'Revisar entradas'};
  const blocked = result.operatingBlockers || [];
  if (blocked.length) return {title:'El diseño requiere corrección eléctrica', text:blocked.map(c => c.label).join(' · ') + '. Se conserva el presupuesto. El balance operativo, el ahorro y el retorno quedan pendientes hasta corregir el diseño.', tab:'validacion', action:'Ver incompatibilidades'};
  const target = result.checks.find(c => c.status === 'fail');
  if (target) return {title:'El sistema queda por debajo del objetivo', text:target.detail, tab:'sistema', action:'Ajustar el sistema'};
  if (!result.economics.amountsComplete) return {title:'Falta completar el presupuesto', text:'Captura los importes pendientes para obtener la inversión y el periodo de recuperación.', tab:'economia', action:'Completar importes'};
  const pending = result.checks.filter(c => c.status === 'pending').length;
  if (pending) return {title:'Propuesta preliminar con verificaciones pendientes', text:`El caso cubre los objetivos calculados. Quedan ${pending} comprobaciones técnicas por documentar antes de recomendar la instalación.`, tab:'validacion', action:'Consultar pendientes'};
  return {title:'Diseño preliminar evaluado', text:'Las comprobaciones del modelo se cumplen. La revisión en sitio y la cotización final completan la propuesta.', tab:'validacion', action:'Ver comprobaciones'};
}

export function recoveryLabel(result) {
  if (result.operatingBlockers?.length) return 'Revisar diseño';
  if (Number.isFinite(result.metrics.paybackYears)) return formatNumber(result.metrics.paybackYears) + ' años';
  if (Number.isFinite(result.metrics.annualNetSavingsMxn) && result.metrics.annualNetSavingsMxn <= 0) return 'Sin recuperación';
  return 'Por determinar';
}

export function storageComparison(state, result, catalog) {
  if (!result.valid || !result.metrics.batteryCount) return null;
  const without = calculate({...state, settings:{...state.settings, batteryParallel:0}}, catalog);
  const row = (label, render) => [label, render(result), render(without)];
  const hours = r => Number.isFinite(r.metrics.autonomyHours) ? formatNumber(r.metrics.autonomyHours) + ' h' : 'Por verificar';
  return [
    row('Inversión estimada', r => formatMoney(r.metrics.investmentMxn)),
    row('Respaldo con banco lleno', hours),
    row('Red evitada en un año', r => Number.isFinite(r.metrics.annualSelfConsumedKwh) ? formatNumber(r.metrics.annualSelfConsumedKwh) + ' kWh' : 'Por verificar'),
    row('Beneficio neto por año', r => formatMoney(r.metrics.annualNetSavingsMxn)),
    row('Recuperación simple', recoveryLabel)
  ];
}

export function calculationSteps(state, result, catalog) {
  if (!result.valid) return [];
  const m = result.metrics, s = state.settings;
  const f = formatNumber, steps = [];
  const load = state.loads.find(r => r.qty * r.watts * r.hours > 0);
  if (load) steps.push(['Un equipo del inventario', `${load.name}: ${load.qty} × ${load.watts} W × ${load.hours} h / 1,000 = ${f(load.qty * load.watts * load.hours / 1000, 3)} kWh/día.`]);
  steps.push(['Consumo anual del aula', `${f(m.dailyKwh,3)} kWh/día × ${s.schoolDays} días = ${f(m.annualLoadKwh)} kWh/año.`]);
  if (Number.isFinite(m.minPanels)) steps.push(['Módulos mínimos por energía', `${f(m.dailyKwh,3)} / (${f(catalog.panel.pmpW / 1000,3)} kW × ${f(s.hsp)} h × ${f(s.pr)}) = ${f(m.dailyKwh / (catalog.panel.pmpW / 1000 * s.hsp * s.pr))}. Redondeo hacia arriba: ${m.minPanels} módulos.`]);
  if (Number.isFinite(m.coldVoc)) steps.push(['Tensión de la cadena en frío', `${s.pvSeries} × ${f(catalog.panel.vocV)} V × [1 + (${f(catalog.panel.betaVocPct / 100,5)}) × (${s.minCellTemp} − 25)] = ${f(m.coldVoc)} V.`]);
  if (m.criticalW > 0 && Number.isFinite(m.autonomyHours)) steps.push(['Autonomía del banco elegido', `${f(m.batteryUsableAcKwh,3)} kWh útiles AC / ${f(m.criticalW / 1000,3)} kW críticos = ${f(m.autonomyHours)} h con carga completa.`]);
  if (Number.isFinite(m.annualSavingsMxn)) {
    steps.push(['Balance diario del aula', `${f(m.directDailyKwh,3)} solar directa + ${f(m.batteryDailyKwh,3)} de batería + ${f(m.gridDailyKwh,3)} de red = ${f(m.dailyKwh,3)} kWh.`]);
    steps.push(['Del autoconsumo al beneficio neto', `${f(m.annualSelfConsumedKwh)} kWh/año × ${formatMoney(s.tariff)}/kWh − ${formatMoney(s.annualMaintenance)} de mantenimiento = ${formatMoney(m.annualNetSavingsMxn)}/año.`]);
  }
  if (Number.isFinite(m.paybackYears)) steps.push(['Recuperación simple', `${formatMoney(m.investmentMxn)} / ${formatMoney(m.annualNetSavingsMxn)} por año = ${f(m.paybackYears)} años.`]);
  return steps;
}
