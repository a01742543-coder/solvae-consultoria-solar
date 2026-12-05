import { designDecision, recoveryLabel, storageComparison, calculationSteps } from './study.js?v=estudio3';
/* SOLVAE: the PDF is generated from the same state and calculation result as the UI.
 * jsPDF is locally vendored; no network service receives student or case data.
 */
import {classroomSummary, backupSummary, campusAssumption, comparisonRows} from './proposal.js?v=estudio3';

const BRAND = { wine:'#7A0D0D', red:'#C62828', cream:'#F5EDE6', graphite:'#1F1F1F', white:'#FFFFFF', muted:'#655E5A', line:'#DED5CE' };
const PAGE = { width:210, height:297, margin:18, bottom:276 };
const f = (v, decimals=2) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? new Intl.NumberFormat('es-MX',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(Number(v)) : 'Dato no disponible';
const kw = v => Number.isFinite(v) ? v / 1000 : null;
const money = v => Number.isFinite(v) ? '$'+f(v,2)+' MXN' : 'Pendiente de cotizar';
const taxLabel = value => ({included:'IVA incluido',excluded:'IVA no incluido',unknown:'IVA no especificado'})[value]||'IVA no especificado';
const originLabel = value => ({supplier:'Precio de proveedor',estimate:'Estimación académica',user:'Dato capturado por el usuario'})[value]||'Origen sin documentar';
const safeHttpUrl = value => {try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}};
const clean = v => String(v??'Dato no disponible').replace(/[\u2011\u2013\u2014]/g,'-').replace(/→/g,' a ').replace(/[✓✔]/g,'Cumple').replace(/[✗✕]/g,'No cumple').replace(/φ/g,'phi').replace(/η/g,'eta').replace(/√/g,'raiz ');
const toBase64 = bytes => {
  let str=''; for(let i=0;i<bytes.length;i+=32768) str+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(str);
};
let assetsPromise;
async function assets(){
  if(!assetsPromise) assetsPromise=Promise.all(['Montserrat-400.ttf','Montserrat-600.ttf','Montserrat-700.ttf','logo-solvae.png'].map(async name=>{
    const response=await fetch(new URL('./assets/'+name,import.meta.url));
    if(!response.ok) throw new Error('No se pudo cargar el recurso local del reporte: '+name);
    return new Uint8Array(await response.arrayBuffer());
  })).catch(error=>{assetsPromise=null;throw error;});
  return assetsPromise;
}

export async function generateReport(state,result,catalog,{download=true,now=new Date()}={}){
  const Constructor = globalThis.jspdf?.jsPDF;
  if(!Constructor) throw new Error('No está disponible la biblioteca local del PDF. Recarga la aplicación.');
  const [regular,semi,bold,logo]=await assets();
  const doc=new Constructor({unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true});
  [[regular,'normal'],[semi,'semibold'],[bold,'bold']].forEach(([bytes,style])=>{
    const name='Montserrat-'+style+'.ttf';doc.addFileToVFS(name,toBase64(bytes));doc.addFont(name,'Montserrat',style);
  });
  doc.setFont('Montserrat','normal');doc.setFontSize(12);
  doc.setProperties({title:'SOLVAE | Propuesta técnico-comercial académica preliminar',subject:'Demostración académica editable - TE1020',author:clean(state.metadata?.studentName),creator:'SOLVAE | Consultoría Solar'});
  const m=result.metrics||{}, settings=state.settings||{}, meta=state.metadata||{};
  const econ=result.economics||{}, budget=result.budget||[];
  const checks=result.checks||[], errors=result.errors||[];
  const failed=checks.filter(c=>c.status==='fail').length;
  const pending=checks.filter(c=>c.status==='pending').length;
  const amountsComplete=econ.amountsComplete??econ.complete??Number.isFinite(m.investmentMxn);
  const taxComplete=econ.taxComplete??(budget.length>0&&budget.every(row=>row.taxKnown===true));
  const commerciallyDocumented=econ.commerciallyDocumented??(budget.length>0&&budget.every(row=>row.commerciallyDocumented===true));
  const equipmentRows=budget.filter(row=>['panel','inverter','battery'].includes(row.id)&&row.installedQuantity!==0);
  const referencedEquipment=equipmentRows.filter(row=>row.commerciallyDocumented===true).length;
  const draft=!result.valid||failed>0||pending>0||!amountsComplete||!taxComplete||!commerciallyDocumented;
  const date=new Intl.DateTimeFormat('es-MX',{dateStyle:'long',timeZone:'America/Mazatlan'}).format(new Date(now));
  const status='PROPUESTA TÉCNICO-COMERCIAL ACADÉMICA PRELIMINAR';
  let y=30;
  function font(style='normal',size=12,color=BRAND.graphite){doc.setFont('Montserrat',style);doc.setFontSize(size);doc.setTextColor(color);}
  function header(){
    doc.setFillColor(BRAND.wine);doc.rect(0,0,PAGE.width,4,'F');
    doc.addImage(logo,'PNG',PAGE.margin,10,12,10.47);
    font('bold',12,BRAND.wine);doc.text('SOLVAE | CONSULTORÍA SOLAR',34,15);
    font('normal',9,BRAND.muted);doc.text('Propuesta técnico-comercial académica preliminar',34,21);
    doc.setDrawColor(BRAND.line);doc.line(PAGE.margin,25,192,25);y=34;
  }
  function newPage(){doc.addPage();header();}
  function room(height){if(y+height>PAGE.bottom)newPage();}
  function p(text,{size=12,color=BRAND.graphite,bold=false,gap=3,width=174}={}){
    font(bold?'bold':'normal',size,color);
    const lines=doc.splitTextToSize(clean(text),width);
    const leading=size*.46;
    for(const line of lines){room(leading);font(bold?'bold':'normal',size,color);doc.text(line,PAGE.margin,y);y+=leading;}
    y+=gap;
  }
  function title(text,subtitle){room(20);font('bold',22,BRAND.wine);const lines=doc.splitTextToSize(clean(text),174);doc.text(lines,PAGE.margin,y);y+=lines.length*9+4;if(subtitle)p(subtitle,{color:BRAND.muted});}
  function h(text){room(16);y+=2;font('semibold',14,BRAND.wine);doc.text(clean(text),PAGE.margin,y);y+=8;}
  function note(text){
    font('normal',12);const lines=doc.splitTextToSize(clean(text),164);const height=lines.length*5.2+10;
    if(height>220){p(text,{size:12,color:BRAND.muted});return;}
    room(height+4);doc.setFillColor(BRAND.cream);doc.roundedRect(PAGE.margin,y-3,174,height,2,2,'F');
    font('normal',12);doc.text(lines,PAGE.margin+5,y+3);y+=height+4;
  }
  function rows(items){
    for(const [label,value] of items){
      font('normal',12);const labels=doc.splitTextToSize(clean(label),86), values=doc.splitTextToSize(clean(value),79);
      const height=Math.max(labels.length,values.length)*5.7+6;room(height);
      font('normal',12,BRAND.muted);doc.text(labels,PAGE.margin,y);
      font('semibold',12);doc.text(values,PAGE.margin+93,y);
      y+=height-3;doc.setDrawColor(BRAND.line);doc.line(PAGE.margin,y-1,192,y-1);y+=3;
    }
  }
  function table(headers,data,widths){
    const drawHead=()=>{room(14);doc.setFillColor(BRAND.wine);doc.rect(PAGE.margin,y-5,174,12,'F');let x=PAGE.margin+2;font('semibold',12,BRAND.white);headers.forEach((v,i)=>{doc.text(doc.splitTextToSize(clean(v),widths[i]-4),x,y);x+=widths[i];});y+=12;};
    drawHead();
    for(let ri=0;ri<data.length;ri++){
      font('normal',12);const lines=data[ri].map((v,i)=>doc.splitTextToSize(clean(v),widths[i]-4));
      const height=Math.max(...lines.map(v=>v.length))*5.1+5;
      if(y+height>PAGE.bottom){newPage();drawHead();}
      if(ri%2===0){doc.setFillColor(BRAND.cream);doc.rect(PAGE.margin,y-4,174,height,'F');}
      let x=PAGE.margin+2; font('normal',12); lines.forEach((v,i)=>{doc.text(v,x,y);x+=widths[i];});y+=height;
    }
    y+=5;
  }
  function barChart(data,unit,maxOverride){
    const maximum=maxOverride||Math.max(1,...data.map(v=>Number(v[1])||0));
    room(data.length*17+15);
    data.forEach(([label,value],i)=>{
      font('normal',12);doc.text(clean(label),PAGE.margin,y);
      font('semibold',12);doc.text(Number.isFinite(value)?f(value,2)+' '+unit:'Dato no disponible',192,y,{align:'right'});
      y+=4;doc.setFillColor(BRAND.cream);doc.rect(PAGE.margin,y,174,5,'F');doc.setFillColor(i%2?BRAND.red:BRAND.wine);doc.rect(PAGE.margin,y,Number.isFinite(value)?Math.max(0,Math.min(174,value/maximum*174)):0,5,'F');y+=13;
    });
  }
  function hourlyChart(){
    const data=result.hourly||[];if(!data.length)return;
    room(95);const top=y+8,left=PAGE.margin+11,w=161,height=52;
    const max=Math.max(.1,...data.flatMap(r=>[r.loadKw||0,r.pvKw||0]));
    doc.setDrawColor(BRAND.line);doc.setLineWidth(.2);for(let i=0;i<5;i++){const yy=top+height-i*height/4;doc.line(left,yy,left+w,yy);font('normal',9,BRAND.muted);doc.text(f(max*i/4,1),left-2,yy+1,{align:'right'});}
    for(const [key,color,dashed]of [['pvKw',BRAND.red,false],['loadKw',BRAND.graphite,true]]){
      doc.setDrawColor(color);doc.setLineWidth(.7);doc.setLineDashPattern(dashed?[2,1]:[],0);
      for(let i=1;i<data.length;i++)doc.line(left+(i-1)/23*w,top+height-(data[i-1][key]||0)/max*height,left+i/23*w,top+height-(data[i][key]||0)/max*height);
    }
    doc.setLineDashPattern([],0);font('normal',10,BRAND.muted);[0,6,12,18,23].forEach(hour=>doc.text(String(hour)+' h',left+hour/23*w,top+height+7,{align:'center'}));
    font('normal',12);doc.text('Potencia media horaria (kW)',PAGE.margin,top-2);
    y=top+height+17;font('semibold',12,BRAND.red);doc.text('Solar estimada',PAGE.margin,y);font('normal',12,BRAND.graphite);doc.text('Carga del aula (línea discontinua)',PAGE.margin+61,y);y+=11;
  }
  function cashflowChart(){
    if(!Number.isFinite(m.investmentMxn)||!Number.isFinite(m.annualNetSavingsMxn)||m.annualNetSavingsMxn<=0)return;
    room(100);const years=Math.max(10,Math.min(30,Math.ceil((m.paybackYears||10)*1.25)));
    const values=Array.from({length:years+1},(_,i)=>i*m.annualNetSavingsMxn-m.investmentMxn);
    const min=Math.min(0,...values),max=Math.max(1,...values),span=max-min;
    const left=PAGE.margin+29,top=y+8,w=145,height=58;
    const pointY=value=>top+height-(value-min)/span*height;
    font('normal',11,BRAND.muted);doc.text('Flujo acumulado simple (miles de MXN)',PAGE.margin,y);
    for(let i=0;i<5;i++){const value=min+i*span/4,yy=pointY(value);doc.setDrawColor(BRAND.line);doc.setLineWidth(.2);doc.line(left,yy,left+w,yy);font('normal',10,BRAND.muted);doc.text(f(value/1000,0),left-3,yy+1,{align:'right'});}
    doc.setDrawColor(BRAND.graphite);doc.setLineDashPattern([2,1],0);doc.line(left,pointY(0),left+w,pointY(0));doc.setLineDashPattern([],0);
    doc.setDrawColor(BRAND.red);doc.setLineWidth(.8);for(let i=1;i<values.length;i++)doc.line(left+(i-1)/years*w,pointY(values[i-1]),left+i/years*w,pointY(values[i]));
    font('normal',10,BRAND.muted);[0,Math.floor(years/2),years].forEach(year=>doc.text('Año '+year,left+year/years*w,top+height+7,{align:'center'}));
    y=top+height+18;p('Flujo acumulado = - inversión inicial + años × beneficio neto anual. El cruce de cero representa la recuperación simple estimada.',{size:12,color:BRAND.muted});
  }
  // Cover
  doc.setFillColor(BRAND.cream);doc.rect(0,0,210,297,'F');
  doc.setFillColor(BRAND.wine);doc.rect(0,0,210,8,'F');
  doc.addImage(logo,'PNG',18,21,42,36.64);
  font('bold',27,BRAND.wine);doc.text('SOLVAE',69,35);
  font('semibold',13);doc.text('CONSULTORÍA SOLAR',69,45);
  font('normal',12,BRAND.muted);doc.text('Transformamos la energía solar',69,55);doc.text('en decisiones inteligentes.',69,61);
  y=90;font('bold',31,BRAND.wine);doc.text(['Propuesta','técnico-comercial'],18,y);y+=32;
  font('normal',19);doc.text('Académica preliminar · Sistema fotovoltaico',18,y,{maxWidth:174});y+=20;
  p(meta.caseName||'Aula escolar - demostración editable',{size:16,bold:true});
  p(meta.location||'Ubicación no definida',{size:12,color:BRAND.muted});
  y=Math.max(y,165);note('DEMOSTRACIÓN ACADÉMICA EDITABLE. El inventario, horarios, recurso solar y parámetros de diseño son supuestos del caso, salvo los datos comerciales que cuenten con una referencia explícita.');
  y=Math.max(y,194);rows([
    ...(meta.clientName ? [['Preparada para', meta.clientName]] : []),
    ...(meta.proposalRef ? [['Folio', meta.proposalRef]] : []),
    ['Responsable',meta.studentName||'Roberto Armenta Sarabia'],['Matrícula / grupo',(meta.studentId||'A01742543')+' / '+(meta.group||'302')],['Unidad de formación','TE1020 - Análisis de Circuitos Eléctricos'],['Fecha',date]
  ]);
  // Executive + inventory
  newPage();title('La propuesta, en una mirada');
  p(classroomSummary(state, result));
  rows([['Consumo del aula',f(m.dailyKwh)+' kWh por día de operación'],['Arreglo fotovoltaico',f(m.pvKw)+' kWp / '+f(m.pvCount,0)+' módulos'],['Almacenamiento nominal',f(m.batteryNominalKwh)+' kWh'],['Inversión calculada',money(m.investmentMxn)],['Beneficio neto estimado por año',Number.isFinite(m.annualNetSavingsMxn)?money(m.annualNetSavingsMxn):'Por verificar'],['Recuperación simple',recoveryLabel(result)],['Respaldo del banco elegido',Number.isFinite(m.autonomyHours)?f(m.autonomyHours)+' h con carga completa':'Por verificar']]);
  note((!result.valid?'Entradas inválidas. ':'')+'Técnica: '+failed+' incumplimientos, '+pending+' pendientes. Equipos: '+referencedEquipment+'/'+equipmentRows.length+' referenciados. Servicios: estimados. IVA: '+(taxComplete?'tratamiento identificado':'por confirmar')+'.'+(!amountsComplete?' Importes incompletos.':''));
  const decision = designDecision(result);
  h('Decisión para el cliente');p(decision.title,{bold:true});p(decision.text);
  newPage();title('Inventario eléctrico del aula');
  table(['Equipo','Uds.','W/u','Inicio','h/día','Crítica','kWh/día'],(state.loads||[]).map(l=>[l.name,f(l.qty,0),f(l.watts,0),Number.isFinite(l.start)?String(Math.floor(l.start)).padStart(2,'0')+':'+String(Math.round((l.start%1)*60)).padStart(2,'0'):'N/D',f(l.hours,1),l.critical?'Sí':'No',f(l.qty*l.watts*l.hours/1000)]),[52,14,18,20,18,20,32]);
  rows([['Potencia conectada',f(kw(m.connectedW))+' kW'],['Días de operación al año',f(settings.schoolDays,0)+' días'],['Consumo anual del aula',f(m.annualLoadKwh)+' kWh/año']]);
  p('Consumo = suma(n × W × h) / 1,000. La demanda sigue los horarios; las cargas críticas definen el respaldo.',{size:12,color:BRAND.muted});
  // PV
  newPage();title('Generación y arreglo solar');
  rows([['Módulo seleccionado',catalog.panel?.manufacturer+' '+catalog.panel?.model],['Horas solares pico',f(settings.hsp)+' h/día - supuesto editable'],['Factor global PR',f(settings.pr*100)+' %'],['Mínimo por balance de energía',f(m.minPanels,0)+' módulos'],['Configuración elegida',f(settings.pvSeries,0)+' en serie × '+f(settings.pvParallel,0)+' cadenas'],['Potencia DC instalada',f(m.pvKw)+' kWp'],['Vmp del arreglo / Imp total',f(m.pvVmp)+' V / '+f(m.pvImp)+' A'],['Voc STC / Voc en frío',f(m.pvVoc)+' V / '+f(m.coldVoc)+' V'],['Vmp en temperatura alta',Number.isFinite(m.hotVmp)?f(m.hotVmp)+' V':'Pendiente: coeficiente no documentado']]);
  h('Producción y uso de energía');
  barChart([['Consumo del aula',m.dailyKwh],['Producción solar potencial',m.estimatedPvDailyKwh],['Energía de red evitada',m.selfConsumedDailyKwh],['Excedentes sin remunerar',m.surplusDailyKwh]],'kWh/día');
  p('Paneles mínimos = techo[energía diaria / (potencia del módulo en kW × HSP × PR)]. El arreglo elegido debe superar además las comprobaciones de voltaje, corriente y asignación a los MPPT.',{size:12,color:BRAND.muted});
  // Inverter and battery
  newPage();title('Conversión y almacenamiento');
  h('Inversor');
  rows([['Modelo',catalog.inverter?.manufacturer+' '+catalog.inverter?.model],['Potencia AC nominal',f(kw(catalog.inverter?.acW))+' kW'],['Tensión AC del caso',f(settings.gridVoltage,0)+' V / '+f(settings.frequency,0)+' Hz'],['Ventana MPPT documentada',f(catalog.inverter?.mpptMinV,0)+' a '+f(catalog.inverter?.mpptMaxV,0)+' V'],['Número de MPPT',f(catalog.inverter?.mpptCount,0)]]);
  h('Banco de baterías');
  rows([['Modelo',catalog.battery?.manufacturer+' '+catalog.battery?.model],['Configuración',f(settings.batterySeries,0)+' en serie × '+f(settings.batteryParallel,0)+' en paralelo'],['Número de baterías',f(m.batteryCount,0)],['Capacidad nominal / útil AC',f(m.batteryNominalKwh)+' / '+f(m.batteryUsableAcKwh)+' kWh'],['Carga crítica simultánea',f(kw(m.criticalW))+' kW'],['Autonomía calculada',f(m.autonomyHours)+' h'],['Respaldo solicitado',f(settings.autonomyHours)+' h']]);
  note(backupSummary(state, result));
  // Hourly
  newPage();title('Un día de operación');
  p('El perfil solar es una aproximación horaria normalizada a las HSP y al PR. La coincidencia temporal con el consumo y el estado de carga limitan el ahorro.');
  if (result.operatingBlockers?.length) note(decision.text);
  hourlyChart();
  rows([['Autoconsumo solar directo',f(m.directDailyKwh)+' kWh/día'],['Descarga útil de batería',f(m.batteryDailyKwh)+' kWh/día'],['Compra estimada a la red',f(m.gridDailyKwh)+' kWh/día'],['Carga crítica diaria',f(m.criticalDailyKwh)+' kWh/día'],['Producción solar anual modelada',f(m.annualPvKwh)+' kWh/año'],['Energía anual de red evitada',f(m.annualSelfConsumedKwh)+' kWh/año']]);
  note('Los días sin clases no aportan ahorro al aula si los excedentes no se remuneran. La curva utiliza una jornada representativa; no sustituye una simulación meteorológica anual ni una medición del consumo.');
  // Budget and economy
  newPage();title('Presupuesto de la propuesta');
  p('Moneda: pesos mexicanos. Los importes se presentan '+(settings.pricesIncludeVAT?'con IVA incluido':'sin IVA antes de agregar el impuesto')+'. El motor normaliza cada oferta documentada a esta base.');
  note((taxComplete?'Se identifica si los precios registrados incluyen o excluyen IVA.':'Hay importes con tratamiento de IVA sin especificar; su cálculo es provisional.')+' '+(commerciallyDocumented?'Las referencias comerciales registradas acompañan el presupuesto.':'Los equipos referenciados y los servicios estimados se distinguen en Referencias comerciales.'));
  table(['Concepto','Compra','Precio base','Importe'],budget.map(r=>[r.label,f(r.quantity,0)+(r.saleMode==='lot'?' lotes':' uds.'),Number.isFinite(r.unitPrice)?'$'+f(r.unitPrice):'Pendiente',Number.isFinite(r.total)?'$'+f(r.total):'Pendiente']),[61,25,44,44]);
  const adjusted=amountsComplete?econ.subtotalMxn-econ.discountMxn+econ.contingencyMxn:null;
  const beforeVat=Number.isFinite(adjusted)?(econ.vatIncluded?adjusted-econ.vatMxn:adjusted):null;
  rows([
    [amountsComplete?'Subtotal de partidas':'Subtotal conocido',money(amountsComplete?econ.subtotalMxn:econ.knownSubtotalMxn)],
    ['Descuento ('+f(settings.discountPct,1)+' %)',Number.isFinite(econ.discountMxn)?'- '+money(econ.discountMxn):'Pendiente'],
    ['Contingencia ('+f(settings.contingencyPct,1)+' %)',Number.isFinite(econ.contingencyMxn)?'+ '+money(econ.contingencyMxn):'Pendiente'],
    ['Base sin IVA',money(beforeVat)],
    ['IVA '+(settings.pricesIncludeVAT?'incluido':'agregado')+' ('+f(settings.vatPct,1)+' %)',money(econ.vatMxn)],
    ['Inversión total estimada',money(m.investmentMxn)]
  ]);
  p('Tasa de IVA del escenario: '+f(settings.vatPct,1)+' % (parámetro editable). '+(settings.pricesIncludeVAT?'Las partidas se presentan con IVA incluido; se separa el impuesto contenido sin sumarlo de nuevo.':'Las partidas se presentan sin IVA; el impuesto se agrega después del descuento y la contingencia.'),{size:11,color:BRAND.muted});
  // Economics uses the exact same totals and benefit shown in the simulator.
  newPage();title('Evaluación económica');
  if (result.operatingBlockers?.length) note(decision.text);
  rows([['Inversión total estimada',money(m.investmentMxn)],['Tarifa editable',money(settings.tariff).replace(' MXN',' MXN/kWh')],['Energía anual de red evitada',f(m.annualSelfConsumedKwh)+' kWh/año'],['Ahorro bruto estimado',Number.isFinite(m.annualSavingsMxn)?money(m.annualSavingsMxn)+' / año':'Por verificar'],['Costos anuales incluidos',money(settings.annualMaintenance)+' / año'],['Beneficio neto anual',Number.isFinite(m.annualNetSavingsMxn)?money(m.annualNetSavingsMxn)+' / año':'Por verificar'],['Recuperación simple',Number.isFinite(m.paybackYears)?f(m.paybackYears)+' años':(econ.paybackReason||'Sin recuperación calculable bajo estos supuestos')]]);
  h('¿Cuándo se recuperaría la inversión?');
  cashflowChart();
  p('Escenario lineal sin inflación, financiamiento ni reposiciones. El ahorro depende del perfil de uso y de los parámetros declarados; los precios quedan sujetos a las condiciones de cada proveedor.',{size:12,color:BRAND.muted});
  if (result.campus) {
    newPage();
    title('Dos formas de aprovechar la energía');
    p('La propuesta base considera únicamente el consumo del aula. La comparación estima cuánto cambiaría el resultado con otras cargas en el mismo medidor.');
    rows([['Demanda adicional de 06:00 a 18:00', f(result.campus.loadKw) + ' kW'],
          ['Energía adicional aprovechada al año', f(result.campus.annualExtraKwh) + ' kWh']]);
    table(['Resultado', 'Solo aula', 'Aula y campus'], comparisonRows(result), [72, 49, 53]);
    note(campusAssumption);
    p('Los dos escenarios conservan la misma inversión, tarifa y mantenimiento. El consumo real de otros edificios debe comprobarse antes de atribuirles ese ahorro.');
  }
  const alternatives = storageComparison(state,result,catalog);
  if (alternatives) {
    newPage();title('El valor del respaldo');
    p('Se compara el banco elegido con un sistema conectado a red sin baterías. Ambos usan el mismo arreglo, inversor, horario, tarifa y costos de servicio.');
    table(['Indicador','Con banco','Sin banco'], alternatives, [72,51,51]);
    note('El valor principal del respaldo es mantener cargas críticas durante una interrupción. El presupuesto expresa su costo y la autonomía se estima en horas. Solo se asigna un ahorro monetario a los kWh de red evitados.');
  }
  const steps = calculationSteps(state,result,catalog);
  if (steps.length) {
    newPage();title('Comprobación de los cálculos');
    p('Estas operaciones usan las entradas de esta propuesta. Se muestran cifras redondeadas; el simulador conserva la precisión en los cálculos.',{size:11});
    for (const [label,line] of steps) { room(25);p(label,{bold:true,size:12,gap:1});p(line,{size:11,gap:3}); }
  }
  // Commercial provenance is kept separate from the technical checks.
  newPage();title('Referencias comerciales');
  p('Se conserva el precio observado o capturado, su origen y su tratamiento fiscal. El importe normalizado del presupuesto puede diferir del precio observado al convertir entre bases de IVA.');
  for(const row of budget.filter(item=>['panel','inverter','battery'].includes(item.id))){
    const quote=state.quotes?.[row.id]||{}, product=catalog[row.id]||{};
    const entered=Number.isFinite(row.enteredUnitPrice)?row.enteredUnitPrice:row.unitPrice;
    const supplierReference=quote.origin==='supplier'||row.origin==='supplier';
    const observed=supplierReference?(Number.isFinite(row.quotedAmountMxn)?row.quotedAmountMxn:Number.isFinite(quote.quotedAmountMxn)?quote.quotedAmountMxn:null):null;
    const mode=row.saleMode||quote.saleMode||'unit';
    const lotSize=row.unitsPerLot??quote.unitsPerLot??1;
    const treatment=row.taxTreatment||quote.taxTreatment||'unknown';
    const origin=row.origin||quote.origin;
    const supplier=row.supplier||quote.supplier||'No registrado';
    const url=safeHttpUrl(row.url||quote.url||row.sourceUrl);
    const consultedAt=row.consultedAt||quote.consultedAt||'No registrada';
    room(55);h(row.label||product.model||row.id);
    const sameObserved=Number.isFinite(observed)&&Number.isFinite(entered)&&Math.abs(observed-entered)<0.000001&&origin==='supplier';
    p('Origen: '+originLabel(origin)+'. '+(sameObserved?'Precio observado / capturado: ':'Precio capturado: ')+money(entered)+(mode==='lot'?' por lote de '+f(lotSize,0)+' unidades':' por unidad')+'. '+taxLabel(treatment)+'.',{size:12,gap:1});
    if(Number.isFinite(observed)&&!sameObserved)p('Precio de la referencia original registrada: '+money(observed)+'. El importe actual no se atribuye automáticamente al proveedor.',{size:11,color:BRAND.muted,gap:1});
    if(Number.isFinite(row.installedQuantity)||Number.isFinite(row.purchasedQuantity))p('Instalar: '+f(row.installedQuantity,0)+' unidades. Comprar: '+f(row.quantity,0)+(mode==='lot'?' lotes':' unidades')+'; suministro total: '+f(row.purchasedQuantity??row.quantity,0)+' unidades.',{size:12,gap:1});
    p('Proveedor: '+supplier+'. Consulta: '+consultedAt+'.',{size:12,gap:1});
    if(url){const label='Fuente comercial: '+new URL(url).hostname+' (enlace seleccionable)';font('normal',11);const height=doc.splitTextToSize(clean(label),174).length*5.1+4;room(height);const top=y;p(label,{size:11,color:BRAND.wine,gap:2});doc.link(18,top-4,174,y-top,{url});}
    else p('Enlace comercial: no registrado.',{size:11,color:BRAND.muted,gap:2});
    if(treatment==='unknown')p('IVA pendiente: la base efectiva de cálculo ('+taxLabel(row.effectiveTaxTreatment|| (settings.pricesIncludeVAT?'included':'excluded'))+') es un supuesto, no una confirmación del proveedor.',{size:11,color:BRAND.wine,gap:2});
    if(url&&url===safeHttpUrl(product.supplierUrl))for(const condition of product.limitations||[]){
      if(/disponibilidad publicada/i.test(condition))p(condition.split('.')[0]+'. Necesidad del escenario: '+f(row.purchasedQuantity??row.quantity,0)+' unidades; confirmar suministro.',{size:11,color:BRAND.muted,gap:1});
      else if(/flete|SKU comercial|proveedor titula|promedio de un pallet/i.test(condition))p('Condición de la referencia: '+condition,{size:11,color:BRAND.muted,gap:1});
    }
  }
  p('Flete no cotizado. Instalación, accesorios y mantenimiento son partidas independientes; cuando carecen de una referencia comercial se mantienen identificados como estimaciones del caso.',{size:12,color:BRAND.muted});
  // Verification
  newPage();title('Verificación del diseño');
  p('Cada comprobación distingue cumplimiento, incumplimiento y datos pendientes. La verificación permanece condicionada a las fichas y parámetros disponibles.');
  for(const check of checks){
    room(24);font('semibold',12,check.status==='pass'?BRAND.graphite:BRAND.wine);
    const tag=check.status==='pass'?'CUMPLE':check.status==='fail'?'NO CUMPLE':'PENDIENTE';
    p(tag+' - '+check.label,{bold:true,gap:1});p(check.detail,{size:12,color:BRAND.muted,gap:4});
  }
  if(errors.length){h('Entradas que requieren corrección');errors.forEach(e=>p(e,{size:12}));}
  // Catalog and sources
  newPage();title('Componentes y referencias');
  const keyLabels={pmpW:'Potencia del módulo (Wp)',vmpV:'Vmp STC (V)',impA:'Imp STC (A)',vocV:'Voc STC (V)',iscA:'Isc STC (A)',betaVocPct:'Coeficiente Voc (%/°C)',betaVmpPct:'Coeficiente Vmp (%/°C)',acW:'Potencia nominal AC (W)',surgeW:'Potencia de pico (W)',maxPvW:'Potencia FV máxima (W)',maxDcV:'Tensión DC máxima (V)',startV:'Tensión de arranque (V)',batteryMinV:'Tensión mínima de batería (V)',batteryMaxV:'Tensión máxima de batería (V)',maxDischargeA:'Corriente máxima de descarga (A)',nominalV:'Tensión nominal (V)',capacityAh:'Capacidad (Ah)',nominalKwh:'Energía nominal (kWh)',usableKwh:'Energía utilizable documentada (kWh)',recommendedA:'Corriente recomendada (A)',maxContinuousA:'Corriente continua máxima (A)',maxParallel:'Máximo en paralelo'};
  for(const [name,product]of [['Panel solar',catalog.panel],['Inversor',catalog.inverter],['Batería',catalog.battery]]){
    if(!product)continue;
    h(name+' - '+(product.manufacturer||'')+' '+(product.model||''));
    const relevant=Object.entries(keyLabels).filter(([key])=>Object.prototype.hasOwnProperty.call(product,key));
    p(relevant.map(([key,label])=>label+': '+(Number.isFinite(product[key])?f(product[key],['maxParallel'].includes(key)?0:2):'Dato no disponible')).join('; ')+'.',{size:12});
    if(product.operatingCurrentA)p('Límites por MPPT: corriente operativa '+product.operatingCurrentA.map(v=>f(v,0)).join(' / ')+' A; cortocircuito '+(product.shortCircuitA||[]).map(v=>f(v,0)).join(' / ')+' A.',{size:12});
    if(product.sourceUrl){room(12);const top=y;p(product.custom?'Ficha técnica aportada para este caso (enlace seleccionable)':'Ficha técnica del fabricante (enlace seleccionable)',{size:11,color:BRAND.wine});doc.link(18,top-4,174,y-top,{url:product.sourceUrl});}
    if(product.supplierUrl){room(12);const top=y;p('Proveedor: '+(product.supplier||new URL(product.supplierUrl).hostname)+' (enlace)',{size:11,color:BRAND.wine});doc.link(18,top-4,174,y-top,{url:product.supplierUrl});}
    if(product.custom)p('Datos técnicos y precio capturados por el usuario.',{size:11,color:BRAND.muted});
    p('Consulta documental: '+(product.consultationDate||catalog.consultationDate||'Fecha no registrada')+'. Precios y condiciones en Referencias comerciales.',{size:11,color:BRAND.muted});
    if(product.notes)p(Array.isArray(product.notes)?product.notes.join(' '):product.notes,{size:12,color:BRAND.muted});
  }
  const sources=[...(catalog.sources||[]),...[catalog.panel,catalog.inverter,catalog.battery].flatMap(p=>p?.sources||[])];
  if(sources.length){h('Fuentes documentales');p('Los títulos contienen enlaces seleccionables a las fuentes completas.',{size:11,color:BRAND.muted});const seen=new Set();for(const source of sources){const key=typeof source==='string'?source:source.url||source.title;if(!seen.has(key)){seen.add(key);const text=typeof source==='string'?source:[source.institution,source.title,source.year,source.page?'p. '+source.page:null].filter(Boolean).join(' - ');font('normal',11);const height=doc.splitTextToSize(clean(text),174).length*5.1+4;room(height);const top=y;p(text,{size:11,color:BRAND.wine,gap:1});if(source.url)doc.link(18,top-4,174,y-top,{url:source.url});}}}
  h('Supuestos y alcance');
  const assumptions=[...(result.assumptions||[])];
  assumptions.forEach(a=>p(a,{size:12,color:BRAND.muted,gap:1}));
  // Page footers are applied only after all pagination has finished.
  const pageCount=doc.getNumberOfPages();
  for(let page=1;page<=pageCount;page++){
    doc.setPage(page);doc.setDrawColor(BRAND.line);doc.line(18,281,192,281);font('normal',9,BRAND.muted);
    doc.text('SOLVAE - TE1020 - '+clean(meta.studentId||'A01742543'),18,286);
    doc.text(page+' / '+pageCount,192,286,{align:'right'});
    font('semibold',8,BRAND.wine);doc.text(status,18,292);
  }
  const filename='SOLVAE_Propuesta_'+clean(meta.studentId||'A01742543').replace(/[^A-Za-z0-9_-]/g,'')+'.pdf';
  const bytes=new Uint8Array(doc.output('arraybuffer'));
  const blob=new Blob([bytes],{type:'application/pdf'});
  if(download){
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  return {blob,bytes,filename,pageCount,draft};
}

export async function printReport(state,result,catalog,options={}){
  // Open immediately during the user's click, then navigate after the PDF is ready.
  const popup=window.open('about:blank','_blank');
  if(!popup) throw new Error('Permite la ventana del reporte o utiliza Descargar PDF y ábrelo para imprimir.');
  try{
    const report=await generateReport(state,result,catalog,{...options,download:false});
    const url=URL.createObjectURL(report.blob);popup.location.href=url;
    // Native PDF viewers provide their own print control; no uncontrolled print dialog.
    setTimeout(()=>URL.revokeObjectURL(url),300000);
    return report;
  }catch(error){popup.close();throw error;}
}
