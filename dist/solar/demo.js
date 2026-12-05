import { createDemoState } from './engine.js';
/** Editable academic inputs. These two product prices are NOT supplier quotes. */
export function createPricedDemoState() {
  const state = createDemoState();
  state.prices = { panel: 2500, inverter: 35000, battery: 29900 };
  state.priceOrigins = { panel: 'demo', inverter: 'demo', battery: 'supplier-tax-unknown' };
  Object.assign(state.settings, { inverterEfficiency: .95, installation: 12000, extras: 8000, annualMaintenance: 1200 });
  state.metadata.location = 'Aula hipotética · instalación de 120/240 V, 60 Hz';
  return state;
}
