# SOLVAE | Consultoría Solar

Aplicación académica TE1020 — Análisis de Circuitos Eléctricos.

**Roberto Armenta Sarabia · A01742543 · Grupo 302**

- Aplicación: https://a01742543-coder.github.io/solvae-consultoria-solar/
- Código fuente: https://github.com/a01742543-coder/solvae-consultoria-solar
- Publicación previa, actualizada con la misma demostración: https://solvae-atlas-electrico-mexico.jauntydog2048.chatgpt.site/

## Qué contiene

Simulador de consumo del aula, dimensionamiento FV, comprobaciones eléctricas, banco de baterías, presupuesto, ahorro y generación automática de propuesta PDF. El Atlas del primer avance conserva sus cinco módulos en `dist/atlas.html`.

La aplicación y el PDF conservan el logotipo original de SOLVAE, Montserrat y la paleta #7A0D0D, #C62828, #F5EDE6, #1F1F1F y blanco. Photon Labs es el escenario académico, no sustituye la marca del alumno.

## Demostración editable y comprobación manual

El aula es hipotética: 12 luminarias, 20 portátiles, un proyector, dos ventiladores y aire acondicionado. Inventario, horarios, 220 días lectivos, HSP de 5, PR 0.80 y tarifa de 3.50 MXN/kWh son supuestos editables, no mediciones ni una tarifa CFE consultada.

| Resultado | Valor del ejemplo |
| --- | ---: |
| Potencia conectada y máxima simultánea según horarios | 3,756 W |
| Consumo por día lectivo | 20.336 kWh |
| Consumo anual, 220 días | 4,473.92 kWh |
| Arreglo | 10 LONGi LR7-60HVHL-540M, 10S × 1P |
| Potencia FV | 5.40 kWp |
| Vmp / Imp STC por cadena | 371.10 V / 14.55 A |
| Voc STC / Voc a celda de 0 °C | 448.80 V / 471.24 V |
| Inversor | Deye SUN-8K-SG01LP1-US, 8 kW |
| Banco | 2 Pylontech US5000 en paralelo, sin serie |
| Energía nominal / útil DC del banco | 9.60 / 9.12 kWh |
| Autonomía con banco lleno y carga crítica constante | 5.49 h |
| Inversión con el escenario de IVA del 16% | 210,677.06 MXN |
| Beneficio neto anual con mantenimiento supuesto | 14,458.72 MXN |
| Recuperación simple | 14.57 años |

Comprobaciones independientes:

- Consumo: suma de cantidad × W × h / 1,000 = 20.336 kWh/día.
- Potencia FV: 10 × 540 W = 5,400 Wp.
- Voc frío: 10 × 44.88 × [1 + (−0.002) × (0 − 25)] = 471.24 V, menor que 500 V del inversor.
- Presupuesto: 10 × 3,645.13 + 81,936 × 1.16 + 2 × 29,590 + 12,000 + 8,000 = 210,677.06 MXN.
- Beneficio neto: 4,473.92 × 3.50 − 1,200 = 14,458.72 MXN/año.

El modelo no asigna a Vmp el coeficiente de Voc. La autonomía parte de banco lleno y no equivale al estado de carga garantizado durante un corte real.

En **Sistema solar**, el simulador recomienda el mínimo de baterías para las cargas críticas según la energía solicitada y la corriente continua. El botón de aplicación actualiza el banco y su costo. Un respaldo de 3 h con la carga crítica inicial requiere 5.25 kWh nominales y 2 módulos. Con 6 h, requiere 10.50 kWh y 3 módulos.

En **Presupuesto y ahorro**, el caso base del aula se compara con otros espacios bajo el mismo medidor. La potencia diurna adicional es un supuesto editable. La comparación usa el excedente horario disponible después de atender el aula y su banco. En días sin clases contempla únicamente generación simultánea aprovechable por otras cargas. El PDF incluye ambos escenarios, la recomendación de respaldo y, cuando se capturan, el cliente y el folio.

## Referencias comerciales

Precios observados el **4 de diciembre de 2026**, sujetos a confirmación del proveedor. No son una orden de compra ni una oferta irrevocable de SOLVAE.

| Equipo exacto | Referencia por pieza | Proveedor y tratamiento |
| --- | ---: | --- |
| LONGi LR7-60HVHL-540M, SKU LR760HVHL540M | 3,645.13 MXN | [Link Energy](https://linkenergy.mx/products/242558), IVA incluido |
| Deye SUN-8K-SG01LP1-US, SKU SUN8KSG01LP1US | 81,936 MXN | [SS Jagarter](https://www.ssjagarter.com.mx/Inversor-Hibrido-para-Interconexi-n-a-la-Red-El-ctrica-de-CFE-de-8-kW-con-Salida-de-220-Vca-,220459_66419), más IVA |
| Pylontech US5000 | 29,590 MXN | [Enertik México](https://enertik.com/mx/tienda/sistemas-de-almacenamiento/baterias-de-litio/bateria-de-litio-pylontech-48v-4800wh-us5000/), IVA incluido |

El proveedor de baterías publicaba una unidad; el banco de dos requiere confirmar plazo y existencias. La tasa de IVA se configura en el escenario. Instalación de 12,000, accesorios de 8,000 y mantenimiento de 1,200 MXN/año son estimaciones editables; flete y conceptos omitidos requieren cotización.

Cada partida conserva importe observado, origen, presentación por pieza/lote, proveedor, URL, fecha y tratamiento de IVA. El motor normaliza importes con/sin IVA antes de sumarlos. Importes completos no implican una cotización completamente documentada. Cambiar un precio o su referencia lo identifica como dato del usuario.

Las seis fotografías recibidas de compañeros se muestran como comparativo documental en el catálogo. Son **pallets completos**: el promedio aritmético por panel no acredita venta individual a ese precio. Fecha de recepción: 2026-12-04; fecha y vigencia de la oferta sin verificar. No se aplican automáticamente a otro modelo ni al presupuesto seleccionado.

## Uso y pruebas de la aplicación

1. En **Consumo del aula**, editar cantidades, W, horas e inicio; se recalculan demanda y energía.
2. En **Sistema solar**, cambiar HSP, PR, series/paralelos y batería. La sugerencia por energía conserva las revisiones pendientes.
3. En **Verificación eléctrica**, revisar valores que cumplen, fallos y datos pendientes. Por ejemplo, aumentar paneles en serie puede rebasar el máximo DC y debe generar un fallo.
4. En **Presupuesto y ahorro**, editar cotizaciones, IVA y tarifa. Una oferta por lote compra lotes completos, con unidades instaladas y adquiridas separadas.
5. En **Propuesta PDF**, descargar o abrir para imprimir. El mismo motor y una copia coherente de los datos actuales alimentan el documento.
6. **Guardar caso**, **Abrir caso** y **Restablecer** permiten conservar, trasladar y comparar escenarios. Casos del catálogo anterior migran el inventario, conservando la nueva selección de equipos para evitar mezclar fichas y precios.
7. Abrir **Explorar Atlas Eléctrico** para consultar el avance original.

Los cálculos, fuentes, logotipo, biblioteca PDF y archivos técnicos incluidos funcionan desde el navegador, sin base de datos. Los enlaces a proveedores y fichas externas requieren conexión. Las copias PDF Deye no están incluidas: el servidor devolvió 403 a la descarga; se conserva el enlace oficial que pudo consultarse.

## Alcance de la validación técnica

Las especificaciones proceden de LONGi, Deye y Pylontech. `dist/solar/catalog.json` conserva institución, documento, año/página disponibles y fecha de consulta. Para los datos eléctricos prevalece la ficha del fabricante sobre el texto comercial.

La propuesta académica es preliminar. Se muestran por separado la documentación comercial y la compatibilidad eléctrica. Siguen condicionadas a una instalación concreta:

- Vmp a alta temperatura: falta coeficiente o curva oficial, sin reemplazarlo por βVoc.
- Balance por ramal de 120 V, factor de potencia y arranques reales de motores.
- Revisión del inversor vendido frente a la ficha actual; firmware y comunicación CAN/BMS Deye/Pylontech según lista oficial.
- Recurso solar del sitio, sombras, orientación, temperatura, protecciones, conductores, estructura e interconexión.
- Confirmación de precios, plazo, flete e instalación. Las fotografías no sustituyen estas verificaciones.

Estos límites no se borran del PDF para aparentar que la instalación está aprobada. Un fallo de configuración o un importe faltante permanece visible. El documento no es un proyecto ejecutivo autorizado para construcción.

## Comprobaciones reproducibles

```bash
node --test tests/*.test.mjs
node tests/generate-demo-pdf.mjs dist/solar/catalog.json /tmp/SOLVAE_Demo.pdf
```

Las pruebas cubren consumo/potencia, horarios fraccionarios, MPPT, temperatura, baterías, balance horario, precios ausentes, IVA mixto, compra por lotes, recuperación y conservación de casos. El balance usa SOC periódico: no regala una carga inicial ni remunera excedentes. La generación de prueba utiliza el mismo generador PDF que el navegador.

El alumno debe comprobar además acceso desde incógnito y otro dispositivo físico; una emulación de pantalla móvil no sustituye esa prueba.

## Publicación y entrega

`.github/workflows/pages.yml` publica `dist/` en GitHub Pages mediante GitHub Actions. El repositorio no necesita compilación ni base de datos.

Para Canvas: nombre, matrícula, grupo, marca **SOLVAE | Consultoría Solar**, URL pública de GitHub Pages y URL del repositorio. El profesor puede modificar el caso y generar el PDF desde la aplicación. El envío de la actividad en Canvas lo realiza el alumno.

## Organización

```text
dist/index.html           Interfaz principal
dist/solar/app.js         Controles y visualizaciones
dist/solar/case-io.js     Importación y validación de casos
dist/solar/engine.js      Motor físico y económico
dist/solar/demo.js        Escenario inicial y referencias comerciales
dist/solar/catalog.json   Componentes y procedencia
dist/solar/report.js      Propuesta PDF automática
dist/solar/assets/        Marca, fuentes, fichas y fotografías de referencia
dist/solar/vendor/        jsPDF y licencia
dist/atlas.html           Atlas del primer avance
dist/datos/               Geometrías estatales del Atlas
tests/                   Comprobaciones reproducibles
```

Montserrat se distribuye con licencia OFL; jsPDF, con licencia MIT. Documentos, marcas y fotografías de terceros conservan su procedencia y derechos.

## Catálogo de cada caso

En el resumen, «Cómo preparar tu propuesta» lleva al inventario, los equipos, las comprobaciones y el PDF. En «Catálogo y fuentes» se puede registrar y seleccionar un panel, inversor híbrido o batería a partir de su ficha. El registro contiene valores técnicos, enlaces, proveedor, fecha e IVA. Seleccionar un modelo carga el precio de su ficha. Los ajustes de la partida se hacen en «Presupuesto y ahorro». Las fichas acompañan al archivo de caso y se conservan en el navegador. Al restablecer la demostración se recupera la selección base y se conservan las fichas registradas en ese caso.
