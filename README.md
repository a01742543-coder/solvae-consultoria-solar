# SOLVAE | Consultoría Solar

Aplicación académica de TE1020 — Análisis de Circuitos Eléctricos.

**Responsable:** Roberto Armenta Sarabia · A01742543 · Grupo 302.

## Aplicación

El simulador permite editar un inventario de aula, calcular consumo y demanda, dimensionar un arreglo fotovoltaico, revisar un inversor híbrido y banco de baterías, comparar costos y generar una propuesta técnico-comercial PDF desde el navegador. El Atlas Eléctrico del primer avance se conserva en `dist/atlas.html` con sus cinco módulos y datos documentales originales.

La interfaz y el reporte usan el logotipo original de SOLVAE, Montserrat y la paleta #7A0D0D, #C62828, #F5EDE6, #1F1F1F y blanco.

## Ejemplo editable

- Aula hipotética: 12 luminarias, 20 computadoras portátiles, un proyector, dos ventiladores y un equipo de aire acondicionado. No son mediciones de un aula real.
- Potencia conectada y demanda según horarios: 3,756 W. Consumo: 20.336 kWh por día lectivo; 220 días/año como supuesto.
- Recurso solar supuesto: 5 HSP/día y PR 0.80; no se atribuye a una localidad ni a una fuente oficial.
- Arreglo: 12 Trina TSM-450NEG9R.28, 6S por 2 cadenas, 5.4 kWp.
- Inversor: Deye SUN-6K-SG01LP1-US. Banco: dos Pylontech US5000 en paralelo, 9.6 kWh nominales.
- Tarifa de prueba: 3.50 MXN/kWh. No es una tarifa CFE consultada.
- Panel a 2,500 MXN e inversor a 35,000 MXN son PRECIOS HIPOTÉTICOS. Instalación 12,000, accesorios 8,000 y mantenimiento 1,200 MXN/año también son supuestos.
- Referencia de batería: 29,900 MXN publicada por Orum Energía, consulta 2026-12-04; IVA pendiente de confirmar.
- Bajo esos supuestos: inversión 144,800 MXN, beneficio neto anual 14,458.72 MXN y recuperación simple aproximada de 10.01 años. No constituyen una oferta real.

## Uso

1. Abrir la URL pública y entrar a **Consumo del aula**. Cambiar cantidad, potencia, horas u horario; los resultados se actualizan al escribir/confirmar.
2. Ajustar HSP, rendimiento, series/paralelos y almacenamiento en **Sistema solar**.
3. Consultar **Verificación eléctrica**. Una configuración incompatible genera una alerta; un dato faltante sigue pendiente.
4. Editar costos y tarifa en **Presupuesto y ahorro**. Se muestran subtotal, descuentos, contingencia, IVA y total.
5. En **Propuesta PDF**, descargar o abrir el documento para imprimir. El reporte usa una copia coherente de las entradas y los resultados actuales.
6. **Guardar caso** exporta un JSON. **Abrir caso** recupera sus entradas. **Restablecer** vuelve a la demostración.

Los cálculos y la generación del PDF ocurren en el navegador, sin base de datos ni servicios externos de cálculo. Las entradas se guardan localmente en el navegador; el JSON permite trasladarlas. Fuentes, logotipo, biblioteca PDF y fichas descargadas están incluidas en la aplicación. Los enlaces externos a fabricantes/proveedores requieren conexión.

## Fuentes y pendientes

`dist/solar/catalog.json` conserva URLs, instituciones, año/página disponibles y fecha de consulta. Los valores técnicos proceden de Trina, Deye y Pylontech. El precio de batería procede del proveedor indicado. No se utilizan datos de tiendas para reemplazar las especificaciones del fabricante.

Antes de considerar una propuesta para un caso real deben completarse:

- Cotizaciones verificables en MXN para panel e inversor; confirmación de IVA, disponibilidad, instalación y accesorios.
- Coeficiente o curva oficial de Vmp para validar temperatura alta; no se sustituye por el coeficiente Voc.
- Confirmación de firmware y comunicación CAN/BMS del conjunto Deye/Pylontech.
- Reparto de cargas por ramal de 120 V, factores de potencia, arranques, temperatura y límites reales de operación.
- Estudio solar del sitio, sombras, orientación, protecciones, conductores, estructura y requisitos de instalación/interconexión.

El PDF conserva la palabra **BORRADOR** cuando hay verificaciones pendientes o fallidas. Esta es una propuesta preliminar académica, no un proyecto ejecutivo autorizado para construcción.

## Comprobación técnica

```bash
node --test tests/solar-engine.test.mjs
node tests/generate-demo-pdf.mjs dist/solar/catalog.json /tmp/SOLVAE_Demo.pdf
```

Las 14 pruebas del motor verifican energía/potencia, horarios fraccionarios, MPPT, temperatura, baterías, balance horario, límites de potencia, precios ausentes, IVA y recuperación. El balance usa SOC periódico y no regala carga inicial de batería ni remunera excedentes. El generador de prueba es el mismo que utiliza el navegador.

La interfaz también fue comprobada en navegador: edición de equipos y recálculo, alertas de configuración, descarga PDF y vistas de 390 y 810 px. Esto no sustituye la prueba del alumno desde incógnito y otro dispositivo físico.

## Publicar en GitHub Pages

El repositorio incluye `.github/workflows/pages.yml`, que publica `dist/` sin compilación y sin credenciales de terceros. En GitHub, seleccionar **Settings → Pages → Source: GitHub Actions** y ejecutar **Publicar SOLVAE en GitHub Pages**. El enlace definitivo debe tomarse de la ejecución exitosa y verificarse antes de entregar.

Guía oficial: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages

Se entregan la URL pública de GitHub Pages y la URL de este repositorio, además de nombre, matrícula, grupo y marca. No dar por terminada la entrega mientras la publicación no esté verificada.

## Organización

```text
dist/index.html           Interfaz principal
dist/solar/app.js         Controles y visualizaciones
dist/solar/engine.js      Motor de cálculo independiente
dist/solar/demo.js        Supuestos iniciales de demostración
dist/solar/catalog.json   Componentes y fuentes verificables
dist/solar/report.js      PDF automático
dist/solar/assets/        Marca, fuentes y fichas técnicas
dist/solar/vendor/        jsPDF y licencia
dist/atlas.html           Atlas del primer avance
dist/datos/               Geometrías estatales del Atlas
tests/                   Comprobaciones del motor y PDF
```

Montserrat se distribuye con su licencia OFL. jsPDF se distribuye con su licencia MIT. Los documentos y logotipos de terceros mantienen sus derechos y procedencia.
