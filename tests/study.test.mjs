import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {calculate} from '../dist/solar/engine.js';
import {createPricedDemoState} from '../dist/solar/demo.js';
import {designDecision, storageComparison, calculationSteps, recoveryLabel} from '../dist/solar/study.js';

const catalog = JSON.parse(readFileSync(new URL('../dist/solar/catalog.json', import.meta.url)));
for (const [series, blocker] of [[2,'pv-start'],[12,'pv-cold-voc']]) {
  test('una cadena de '+series+' módulos conserva el presupuesto y bloquea la proyección', () => {
    const state = createPricedDemoState();
    state.settings.pvSeries = series;
    const r = calculate(state,catalog);
    assert.ok(r.operatingBlockers.some(c => c.id === blocker));
    assert.equal(r.hourly.length,0);
    assert.equal(r.metrics.annualSelfConsumedKwh,null);
    assert.equal(r.metrics.annualNetSavingsMxn,null);
    assert.equal(r.metrics.paybackYears,null);
    assert.ok(r.metrics.investmentMxn > 0);
    assert.equal(r.campus,undefined);
    assert.equal(recoveryLabel(r),'Revisar diseño');
    assert.equal(designDecision(r).tab,'validacion');
  });
}
test('sin almacenamiento indica cero horas y señala el objetivo sin bloquear el ahorro de red', () => {
  const state = createPricedDemoState();state.settings.batteryParallel = 0;
  const r = calculate(state,catalog);
  assert.equal(r.metrics.autonomyHours,0);
  assert.equal(r.checks.find(c=>c.id==='battery-autonomy').status,'fail');
  assert.ok(r.metrics.annualSavingsMxn > 0);
  assert.equal(storageComparison(state,r,catalog),null);
  state.settings.autonomyHours = 0;
  assert.equal(calculate(state,catalog).checks.some(c=>c.id==='battery-autonomy'),false);
});
test('el comparativo conserva el caso y muestra el costo y respaldo de cada alternativa', () => {
  const state=createPricedDemoState(), original=structuredClone(state), r=calculate(state,catalog);
  const rows=storageComparison(state,r,catalog);
  assert.deepEqual(state,original);
  assert.deepEqual(rows[0],['Inversión estimada','$210,677.06','$151,497.06']);
  assert.deepEqual(rows[1],['Respaldo con banco lleno','5.49 h','0.00 h']);
  assert.match(calculationSteps(state,r,catalog).at(-1)[1],/14.57 años/);
  assert.equal(designDecision(r).tab,'validacion');
});
