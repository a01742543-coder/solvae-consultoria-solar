import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { readModel, readEquipment, activeCatalog, registerModel, applyModel } from '../dist/solar/equipment.js';
import { createPricedDemoState as demo } from '../dist/solar/demo.js';
import { safeImportCase } from '../dist/solar/case-io.js';
import { calculate } from '../dist/solar/engine.js';

const base=JSON.parse(fs.readFileSync(new URL('../dist/solar/catalog.json',import.meta.url)));
const record=type=>({...base[type],type,id:'local-'+type,model:'Ensayo '+type,manufacturer:'Pruebas',
  taxTreatment:'included',priceMxn:3000,sourceUrl:'https://example.org/ficha',supplier:'Referencia de prueba',
  supplierUrl:'https://example.org/oferta',maxSeries:1,maxChargeA:base[type].maxChargeA||50});
const options={catalog:base,createDemoState:demo};
function use(state, input) {
  const model=registerModel(state.equipment,input,base);
  applyModel(state,base,model.type,model.id,demo());
  return activeCatalog(base,state.equipment);
}

test('el modelo seleccionado determina generación, cotización y fuentes al guardar, abrir y restablecer',()=>{
  const state=demo(), initial=calculate(state,base);
  const catalog=use(state,{...record('panel'),pmpW:420,betaVocPct:null,betaVmpPct:null});
  const result=calculate(state,catalog);
  assert.equal(result.metrics.pvKw,4.2);
  assert.ok(Math.abs(result.metrics.investmentMxn-(initial.metrics.investmentMxn-10*(3645.13-3000)))<1e-6);
  assert.equal(result.metrics.coldVoc,null);
  assert.equal(result.budget[0].commerciallyDocumented,false);
  assert.ok(catalog.sources.some(s=>s.url==='https://example.org/ficha'));
  assert.ok(!catalog.sources.some(s=>s.id==='longi-2025'));
  const restored=safeImportCase(JSON.parse(JSON.stringify(state)),options);
  assert.deepEqual(restored.equipment,state.equipment);
  assert.equal(calculate(restored,activeCatalog(base,restored.equipment)).metrics.investmentMxn,result.metrics.investmentMxn);
  applyModel(restored,base,'panel',base.panel.id,demo());
  assert.deepEqual(calculate(restored,activeCatalog(base,restored.equipment)).metrics,initial.metrics);
  assert.equal(restored.equipment.models.length,1);
});

test('cambiar el inversor desvincula el protocolo del par preinstalado y revisa los nuevos límites',()=>{
  const state=demo();
  const c=use(state,{...record('inverter'),acW:1000});
  const result=calculate(state,c);
  assert.equal(result.checks.find(q=>q.id==='inverter-load').status,'fail');
  assert.match(result.checks.find(q=>q.id==='battery-protocol').detail,/lista oficial/);
  assert.ok(!c.battery.sources.some(s=>s.id==='pylon-compat'));
  assert.ok(!c.sources.some(s=>s.id==='deye-2026'));
});

test('la batería registrada determina energía y límite en serie sin reclamar una referencia comercial verificada',()=>{
  const state=demo();state.settings.batterySeries=3;
  const c=use(state,{...record('battery'),maxSeries:2,usableKwh:3,priceMxn:null});
  const r=calculate(state,c);
  assert.equal(r.metrics.batteryUsableDcKwh,18);
  assert.equal(r.checks.find(q=>q.id==='battery-series').status,'fail');
  assert.equal(r.metrics.investmentMxn,null);
  assert.ok(!c.sources.some(s=>s.id==='pylon-compat'));
});

test('valida las fichas guardadas y no permite importar una acreditación de proveedor para modelos propios',()=>{
  assert.throws(()=>readModel({...record('panel'),vocV:20}),/Voc/);
  assert.throws(()=>readModel({...record('inverter'),operatingCurrentA:'26'}),/seguidor/);
  assert.throws(()=>readModel({...record('panel'),sourceUrl:'file:///cotizacion'}),/enlace/);
  assert.throws(()=>readEquipment({models:[],selected:{battery:'local-a'}},base),/falta/);
  const s=demo();use(s,record('panel'));
  s.prices.panel=demo().prices.panel;s.quotes.panel=demo().quotes.panel;
  assert.equal(safeImportCase(s,options).quotes.panel.origin,'user');
  const legacy=demo();delete legacy.equipment;
  assert.deepEqual(safeImportCase(legacy,options).equipment,{models:[],selected:{}});
});


test('corregir una ficha mantiene su selección y aplica el nuevo precio y la nueva potencia',()=>{
  const state=demo(), model=record('panel');
  use(state,model);
  const corrected=registerModel(state.equipment,{...model,pmpW:460,priceMxn:2800},base,model.id);
  applyModel(state,base,'panel',corrected.id,demo());
  assert.equal(state.equipment.models.length,1);
  const result=calculate(state,activeCatalog(base,state.equipment));
  assert.equal(result.metrics.pvKw,4.6);
  assert.equal(result.budget[0].total,28000);
});
