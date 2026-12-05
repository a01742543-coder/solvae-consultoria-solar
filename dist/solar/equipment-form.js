import { types, fieldsByType } from './equipment.js';

function field(form, name, label, options = {}) {
  const wrap = document.createElement('label');
  wrap.className = 'field';
  wrap.textContent = label;
  const control = document.createElement(options.choices ? 'select' : 'input');
  control.name = name;
  if (options.choices) {
    for (const [value, text] of options.choices) control.add(new Option(text, value));
  } else {
    control.type = options.type || 'text';
    if (control.type === 'number') {
      control.step = options.step || 'any';
      control.min = options.min ?? '0.000001';
    }
    if (control.type === 'text' || control.type === 'url') control.maxLength = control.type === 'url' ? 2048 : 140;
  }
  control.required = !options.optional;
  if (options.placeholder) control.placeholder = options.placeholder;
  if (options.value) control.value = options.value;
  wrap.append(control);
  form.append(wrap);
}

export function openEquipmentForm(type, onSave, existing = null) {
  const dialog = document.getElementById('equipment-dialog');
  const form = dialog.querySelector('form');
  form.reset();
  dialog.querySelector('h2').textContent = (existing ? 'Editar ' : 'Registrar ') + types[type].toLowerCase();
  const common = form.querySelector('[data-identity]');
  const specs = form.querySelector('[data-specs]');
  const offer = form.querySelector('[data-offer]');
  [common,specs,offer].forEach(section=>section.replaceChildren());
  field(common,'manufacturer','Marca');
  field(common,'model','Modelo exacto');
  field(common,'sourceUrl','Enlace a la ficha técnica',{type:'url', placeholder:'https://…'});
  const hint = dialog.querySelector('[data-spec-hint]');
  hint.textContent = type === 'inverter' ? 'En cada lista escribe los valores en el orden de los seguidores, separados por comas. Para decimales usa punto.'
    : type === 'panel' ? 'Usa las especificaciones STC. Si la ficha omite un coeficiente térmico, deja el campo vacío.' : 'Introduce los límites que admite el fabricante. Si solo permite conexión en paralelo, escribe 1 en módulos en serie.';
  for (const [name, label, kind] of fieldsByType[type]) {
    if (kind === 'list' || kind === 'counts') field(specs,name,label,{placeholder:name==='acVoltageOptions'?'Ej. 120, 240':'Un valor por seguidor'});
    else field(specs,name,label + (kind === 'coefficient' ? ' · opcional' : ''),{type:'number',step:kind==='count'?'1':'any',min:kind==='coefficient'?'-2':undefined,optional:kind==='coefficient'});
  }
  field(offer,'supplier','Proveedor');
  field(offer,'supplierUrl','Enlace del proveedor',{type:'url',placeholder:'https://…'});
  field(offer,'priceMxn','Precio por unidad en MXN · opcional',{type:'number',min:'0',optional:true});
  field(offer,'taxTreatment','IVA del precio',{choices:[['unknown','Sin especificar'],['included','IVA incluido'],['excluded','Más IVA']]});
  field(offer,'consultationDate','Fecha de consulta',{type:'date'});
  if (existing) for (const control of form.elements) {
    if (control.name && Object.hasOwn(existing,control.name)) {
      const value=existing[control.name];
      control.value=Array.isArray(value) ? value.join(', ') : value ?? '';
    }
  }
  const error = form.querySelector('[role=alert]');
  error.textContent='';
  form.onsubmit = event => {
    event.preventDefault();
    try {
      onSave({id:existing?.id || 'local-'+crypto.randomUUID(),type,...Object.fromEntries(new FormData(form))});
      dialog.close();
    } catch (err) {
      error.textContent=err.message;
      error.focus();
    }
  };
  form.querySelector('[data-dismiss]').onclick = () => dialog.close();
  dialog.showModal();
}

