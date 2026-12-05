import { createDemoState } from './engine.js';
/** Editable classroom assumptions and separately documented commercial references. */
export function createPricedDemoState() {
  const state = createDemoState();
  state.equipment = {models:[], selected:{}};
  state.prices = { panel: 3645.13, inverter: 81936, battery: 29590 };
  state.priceOrigins = { panel: 'proveedor', inverter: 'proveedor', battery: 'proveedor' };
  state.quotes = {
    panel: { origin: 'supplier', quotedAmountMxn: 3645.13, taxTreatment: 'included', supplier: 'Link Energy', url: 'https://linkenergy.mx/products/242558', consultedAt: '2026-12-04', saleMode: 'unit', unitsPerLot: 1 },
    inverter: { origin: 'supplier', quotedAmountMxn: 81936, taxTreatment: 'excluded', supplier: 'SS Jagarter', url: 'https://www.ssjagarter.com.mx/Inversor-Hibrido-para-Interconexi-n-a-la-Red-El-ctrica-de-CFE-de-8-kW-con-Salida-de-220-Vca-,220459_66419', consultedAt: '2026-12-04', saleMode: 'unit', unitsPerLot: 1 },
    battery: { origin: 'supplier', quotedAmountMxn: 29590, taxTreatment: 'included', supplier: 'Enertik México', url: 'https://enertik.com/mx/tienda/sistemas-de-almacenamiento/baterias-de-litio/bateria-de-litio-pylontech-48v-4800wh-us5000/', consultedAt: '2026-12-04', saleMode: 'unit', unitsPerLot: 1 }
  };
  Object.assign(state.settings, { pvSeries: 10, pvParallel: 1, inverterEfficiency: .95, installation: 12000, extras: 8000, annualMaintenance: 1200 });
  state.metadata.location = 'Aula hipotética · instalación de 120/240 V, 60 Hz';
  state.metadata.catalogRevision = 'solar-commercial-2026-12-04';
  return state;
}
