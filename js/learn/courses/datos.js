import { info, pick, multi, num, slide, order, match, sort, cells, sim, L, U, course } from '../dsl.js';
import { fmt } from '../figures.js';

export const probabilidad = course(
  { id: 'probabilidad', area: 'datos', level: 1, icon: 'dice', name: 'Probabilidad y azar', desc: 'Dados, puertas y cumpleaños: el azar tiene reglas.' },
  U('Contar posibilidades',
    L('contar', 'Favorables entre posibles', 'Qué mide la probabilidad', [
      num('Tiras un dado. ¿Qué probabilidad hay de sacar más de 4? (en fracción o decimal)', 1 / 3, 'Sirven el 5 y el 6: 2 de 6, es decir, 1/3.', { tol: 0.01, fig: ['dice', { vals: [5, 6] }], h: '¿Cuántas caras sirven? ¿Cuántas hay?' }),
      cells('Marca todas las tiradas de dos dados que suman 7. Filas: primer dado. Columnas: segundo.', 6, 6, [5, 10, 15, 20, 25, 30], 'Hay 6 formas de sumar 7 entre 36: 1/6. Ninguna otra suma tiene tantas.', { labels: Array.from({ length: 36 }, (_, i) => Math.floor(i / 6) + (i % 6) + 2), h: 'Forman una diagonal.' }),
      sim('Compruébalo tirando muchas veces. ¿Qué suma sale más?', 'dice2', 2),
      pick('¿Qué es más probable: sumar 2 o sumar 6?', ['Sumar 6', 'Sumar 2', 'Lo mismo'], 'El 2 solo sale con 1+1. El 6, de cinco formas: 1+5, 2+4, 3+3, 4+2 y 5+1.'),
      num('Una caja tiene 3 bolas rojas y 5 azules. ¿Qué probabilidad hay de NO sacar roja? (en %)', 62.5, '5 de 8 = 0,625. También 1 − 3/8: a veces es más fácil calcular lo contrario.', { unit: '%', tol: 0.6 }),
    ], { gen: ['prob'] }),
    L('independencia', 'La moneda no tiene memoria', 'Sucesos independientes', [
      pick('Han salido 5 caras seguidas. ¿Qué es más probable ahora?', ['Cara y cruz, igual', 'Cruz, ya toca', 'Cara, está en racha'], 'La moneda no recuerda nada. Creer que «ya toca» es la falacia del jugador.', { fig: ['coins', { seq: 'CCCCC?' }] }),
      num('¿Qué probabilidad hay de sacar 3 caras seguidas? (en %)', 12.5, '1/2 × 1/2 × 1/2 = 1/8. Cuando tienen que pasar las dos cosas y son independientes, se multiplica.', { unit: '%', tol: 0.6 }),
      sim('Lanza miles y mira la línea: el porcentaje se calma, aunque cada tirada siga siendo impredecible.', 'coins', 3),
      info('Eso es la **ley de los grandes números**: con muchas repeticiones, la proporción se acerca a la probabilidad.\n\nNo porque el azar compense, sino porque las rarezas del principio se diluyen.'),
      num('¿Qué probabilidad hay de sacar al menos un 6 en 4 tiradas? (en %, redondea)', 52, 'No sacar ninguno: (5/6)⁴ ≈ 48 %. Lo contrario, 52 %. En el siglo XVII ya se ganaba dinero apostando a esto.', { unit: '%', tol: 1.5, h: 'Calcula la probabilidad de que NO salga ningún 6 y réstala de 100.' }),
    ])),
  U('El azar engaña',
    L('cumple', 'La paradoja del cumpleaños', 'Cuántas parejas hay', [
      pick('¿Cuántas personas hacen falta para que sea más probable que no que dos compartan cumpleaños?', ['23', '183', '100', '57'], 'Con 23 ya pasa el 50 %. Parece poco porque pensamos en *nuestro* cumpleaños, no en cualquier pareja.'),
      sim('No te lo creas: compruébalo.', 'birthday', 2, { size: 23 }),
      num('¿Cuántas parejas distintas se pueden formar con 23 personas?', 253, '23 × 22 / 2 = 253 oportunidades de coincidir.', { h: 'Cada persona se empareja con otras 22. Pero así cuentas cada pareja dos veces.' }),
      slide('Mueve el tamaño del grupo hasta que la probabilidad pase del 90 %, con el menor número posible.', { vars: [{ k: 'n', min: 5, max: 60, v: 23, label: 'Personas' }], live: (v) => ['plane', { x: [0, 60], y: [0, 100], sy: 25, sx: 10, h: 210, xl: 'personas', yl: '%', fns: [{ f: (x) => { let p = 1; for (let i = 0; i < Math.round(x); i++) p *= (365 - i) / 365; return (1 - p) * 100; } }], pts: [{ x: v.n, y: (() => { let p = 1; for (let i = 0; i < v.n; i++) p *= (365 - i) / 365; return (1 - p) * 100; })(), c: 'c2' }] }], goal: (v) => v.n === 41, sol: { n: 41 }, out: (v) => { let p = 1; for (let i = 0; i < v.n; i++) p *= (365 - i) / 365; return `Con ${v.n} personas: **${fmt((1 - p) * 100, 1)} %**`; } }, 'Con 41 personas se llega al 90,3 %. En una clase de 40 casi seguro que hay coincidencia.'),
    ]),
    L('monty', 'Las tres puertas', 'Monty Hall', [
      sim('Juega unas partidas. ¿Te quedas o cambias?', 'monty', 2),
      pick('¿Qué conviene hacer?', ['Cambiar: ganas 2 de cada 3', 'Quedarse', 'Da igual, es 50-50'], 'Tu primera elección acierta 1 de cada 3. En los otros 2 casos, la puerta que te dejan es la del coche.', { h: '¿Qué probabilidad tenías de acertar a la primera? ¿Ha cambiado al abrir una puerta?' }),
      num('Con 100 puertas eliges una y el presentador abre 98 con cabras. ¿Qué probabilidad tienes si cambias? (en %)', 99, 'Solo pierdes si acertaste a la primera, que era 1 de 100.', { unit: '%' }),
      pick('¿Y si el presentador no supiera dónde está el coche y abriera una cabra por casualidad?', ['Entonces sí sería 50-50', 'Seguiría conviniendo cambiar'], 'Lo que da ventaja es su información: él evita el coche a propósito. Si abre al azar, su puerta no te dice nada.'),
    ]),
    L('bayes', 'Cambiar de opinión con números', 'Bayes', [
      num('Una enfermedad afecta a 1 de cada 100. La prueba detecta a todos los enfermos, pero da positivo falso al 5 % de los sanos. De 100 personas, ¿cuántos positivos esperas en total? (redondea)', 6, '1 enfermo + 5 % de 99 sanos ≈ 5 falsos positivos.', { h: '¿Cuánto es el 5 % de los 99 sanos?', fig: ['dots', { n: 100, k: 1, cols: 20 }] }),
      pick('Tu prueba sale positiva. ¿Qué probabilidad tienes de estar enfermo?', ['Alrededor del 17 %', 'El 95 %', 'El 5 %', 'El 50 %'], '1 enfermo de unos 6 positivos: 1/6 ≈ 17 %. La enfermedad es tan rara que los falsos positivos ganan.', { fig: ['dots', { n: 100, k: 1, k2: 5, cols: 20 }], h: 'Mira solo los puntos de color: ¿cuántos son enfermos de verdad?' }),
      slide('¿Y si la enfermedad fuera más común? Busca a partir de qué porcentaje un positivo es fiable al 80 % o más.', { vars: [{ k: 'p', min: 1, max: 60, v: 1, label: 'Enfermos', unit: ' %' }], live: (v) => { const a = v.p; const b = Math.round((100 - v.p) * 0.05); return ['dots', { n: 100, k: a, k2: b, cols: 20 }]; }, goal: (v) => { const x = v.p / (v.p + (100 - v.p) * 0.05); return x >= 0.8 && v.p <= 20; }, sol: { p: 17 }, out: (v) => `Un positivo acierta el **${fmt((v.p / (v.p + (100 - v.p) * 0.05)) * 100, 0)} %** de las veces` }, 'Hacia el 17 %. La misma prueba significa cosas distintas según a quién se la hagas: por eso importa el punto de partida.'),
      info('**Bayes en una frase**: lo que crees después depende de lo que creías antes y de lo fuerte que sea la prueba.\n\nUna prueba buena mueve la aguja, pero no parte de cero.'),
      pick('Un segundo test independiente también sale positivo. ¿Qué pasa con tu 17 %?', ['Sube a cerca del 80 %', 'Se queda igual', 'Sube al 34 %'], 'Ahora partes del 17 %, no del 1 %. De 100 como tú, 17 enfermos y unos 4 falsos: 17/21 ≈ 80 %.'),
    ])),
);

export const estadistica = course(
  { id: 'estadistica', area: 'datos', level: 1, icon: 'chart', name: 'Datos sin trampas', desc: 'Medias, muestras y gráficos: que no te líen con números.' },
  U('Describir',
    L('media', 'La media no lo es todo', 'Media y mediana', [
      num('Los salarios de una empresa: 1, 1, 1, 1 y 11 mil euros. ¿Cuál es la media?', 3, '15 ÷ 5 = 3. Pero nadie cobra 3: una sola persona tira de la media.', { unit: 'mil €', fig: ['points', { min: 0, max: 12, vals: [1, 1, 1, 1, 11] }] }),
      num('¿Y la mediana, el del medio al ordenarlos?', 1, 'Ordenados, el tercero es 1. La mediana aguanta los valores extremos.', { unit: 'mil €' }),
      slide('Mueve el último dato y mira qué hace cada una. Consigue que la media sea 6.', { vars: [{ k: 'x', min: 4, max: 30, v: 6, label: 'Último dato' }], live: (v) => ['points', { min: 0, max: 30, vals: [2, 3, 4, 5, v.x], marks: [{ v: (14 + v.x) / 5, label: 'media', c: 'c2' }, { v: 4, label: 'mediana' }] }], goal: (v) => v.x === 16, sol: { x: 16 }, out: (v) => `Media **${fmt((14 + v.x) / 5)}** · mediana **4**` }, 'Con 16, la suma es 30 y la media 6. La mediana no se ha movido en todo el rato.'),
      pick('Para decir cuánto cuesta un piso «normal» en una ciudad, ¿qué usarías?', ['La mediana', 'La media', 'El máximo'], 'Unas pocas mansiones suben mucho la media y no dicen nada del piso normal.'),
      num('Sacas 6, 7 y 8. ¿Qué necesitas en el cuarto examen para una media de 7,5?', 9, '7,5 × 4 = 30 y llevas 21. Faltan 9.', { h: '¿Cuánto tienen que sumar las cuatro notas?' }),
    ], { gen: ['mean'] }),
    L('dispersion', 'Cuánto se reparten', 'Variación', [
      pick('Dos autobuses tardan 20 minutos de media. ¿Cuál prefieres para no llegar tarde?', [{ fig: ['points', { min: 10, max: 30, vals: [18, 19, 19, 20, 20, 21, 21, 22] }], t: 'Autobús A' }, { fig: ['points', { min: 10, max: 30, vals: [11, 13, 16, 19, 21, 24, 27, 29] }], t: 'Autobús B' }], 'Misma media, pero el A es de fiar. La desviación típica mide esa diferencia.'),
      sim('Suelta bolas que rebotan al azar a izquierda o derecha.', 'galton', 2),
      info('Cuando muchas pequeñas casualidades se suman, aparece una **campana**: alturas, errores de medida, notas…\n\nAlrededor del **68 %** queda a menos de una desviación típica del centro y el **95 %** a menos de dos.', ['plane', { x: [-3.5, 3.5], y: [0, 1.1], h: 170, noNums: true, fns: [{ f: (x) => Math.exp(-(x * x) / 2) }], fill: { f: (x) => Math.exp(-(x * x) / 2), a: -1, b: 1 } }]),
      num('La altura media es 170 cm y la desviación típica 8. ¿Por encima de qué altura está solo el 2,5 % más alto, aproximadamente?', 186, 'El 95 % queda entre 154 y 186. Del 5 % restante, la mitad está por arriba.', { unit: 'cm', h: 'Suma dos desviaciones típicas.' }),
      pick('Un producto tiene 5,0 estrellas con 3 opiniones y otro 4,7 con 2000. ¿De cuál te fías más?', ['Del de 4,7', 'Del de 5,0', 'Igual'], 'Con 3 opiniones, una casualidad lo cambia todo. Con 2000, la media ya casi no se mueve.'),
    ])),
  U('No te dejes engañar',
    L('muestras', 'Preguntar a unos pocos', 'Muestras y sesgos', [
      sim('El 60 % de la ciudad quiere un parque. Haz encuestas de dos tamaños.', 'samples', 2),
      pick('¿Qué cambia al preguntar a más gente?', ['Los resultados se agrupan cerca del valor real', 'Sale siempre el 60 % exacto', 'Nada'], 'El error baja con la raíz del tamaño: para reducirlo a la mitad hay que preguntar a 4 veces más gente.'),
      pick('En 1936 una revista preguntó a 2,4 millones de personas quién ganaría las elecciones de EE. UU. y falló. ¿Por qué?', ['Usó listas de teléfonos y coches: solo gente con dinero', 'Preguntó a poca gente', 'La gente mintió'], 'Una muestra enorme pero torcida sigue torcida. Gallup acertó con unas 50 000 personas mejor elegidas.'),
      pick('En la guerra, los aviones que volvían tenían agujeros en las alas. ¿Dónde había que reforzar?', ['Donde no tenían agujeros', 'En las alas', 'En todas partes por igual'], 'Los alcanzados en el motor no volvían. Es el **sesgo del superviviente**: lo que falta también informa.', { h: 'Piensa en los aviones que no estás viendo.' }),
      sort('¿Buena muestra para saber qué piensa una ciudad?', ['Razonable', 'Sesgada'], [['1000 vecinos sorteados del padrón', 0], ['Quien responde en la web de un periódico', 1], ['Quien sale del metro a las 8', 1], ['Hogares al azar de todos los barrios', 0]], 'Lo importante es que cualquiera tenga una probabilidad conocida de ser elegido.'),
    ]),
    L('correlacion', 'Van juntos, ¿pero por qué?', 'Correlación y causa', [
      pick('En verano suben las ventas de helado y los ahogamientos. ¿El helado ahoga?', ['No: el calor causa las dos cosas', 'Sí, corta la digestión', 'Es pura casualidad'], 'Es una **causa común**. Que dos cosas vayan juntas no dice cuál provoca cuál.', { fig: ['plane', { x: [0, 10], y: [0, 10], h: 200, noNums: true, xl: 'helados', yl: 'ahogamientos', pts: [[1, 1.4], [2, 2.6], [3, 2.7], [4, 4.6], [5, 4.4], [6, 6.3], [7, 6.4], [8, 8.4], [9, 8.6]].map(([x, y]) => ({ x, y, c: 'c' })) }] }),
      match('Une cada caso con su explicación.', [['Donde hay más bomberos, el incendio es mayor', 'La causa va al revés'], ['Zapatos más grandes, mejor lectura en niños', 'Causa común: la edad'], ['Cigüeñas y nacimientos por país', 'Causa común: el tamaño del país'], ['Películas de un actor y piscinas', 'Casualidad']], 'Antes de creer en una causa, busca estas otras tres opciones.'),
      pick('¿Cómo se demuestra que un medicamento funciona?', ['Repartiendo al azar quién lo toma y quién no', 'Preguntando a quien lo toma si está mejor', 'Mirando si se vende mucho'], 'El sorteo hace que los grupos sean iguales en todo lo demás. Si uno mejora más, es por el medicamento.'),
      slide('Ajusta la recta para que pase lo más cerca posible de los puntos.', { vars: [{ k: 'm', min: -1, max: 2, step: 0.1, v: 0, label: 'Pendiente' }, { k: 'b', min: 0, max: 6, step: 0.5, v: 5, label: 'Altura' }], live: (v) => { const P = [[1, 2.4], [2, 3.4], [3, 3.1], [5, 5], [6, 4.6], [7, 6.2], [9, 6.6]]; return ['plane', { x: [0, 10], y: [0, 9], h: 230, fns: [{ f: (x) => v.m * x + v.b }], pts: P.map(([x, y]) => ({ x, y, c: 'c2' })), segs: P.map(([x, y]) => [x, y, x, v.m * x + v.b, 'm', 1]) }]; }, goal: (v) => [[1, 2.4], [2, 3.4], [3, 3.1], [5, 5], [6, 4.6], [7, 6.2], [9, 6.6]].reduce((s, [x, y]) => s + (v.m * x + v.b - y) ** 2, 0) < 1.3, sol: { m: 0.5, b: 2 }, out: (v) => `Error total: **${fmt([[1, 2.4], [2, 3.4], [3, 3.1], [5, 5], [6, 4.6], [7, 6.2], [9, 6.6]].reduce((s, [x, y]) => s + (v.m * x + v.b - y) ** 2, 0), 1)}**` }, 'La **regresión lineal** busca justo eso: la recta con menos error al cuadrado. Aquí, más o menos y = 0,5x + 2.', { h: 'Pon la altura en 2 y sube la pendiente poco a poco.' }),
    ]),
    L('graficos', 'Gráficos que mienten', 'Leer con cuidado', [
      pick('Los dos gráficos tienen los mismos datos. ¿Qué cambia?', ['El eje del segundo no empieza en cero', 'Los años', 'Nada'], 'Cortar el eje convierte una subida del 4 % en algo que parece el triple.', { fig: ['draw', { h: 170, els: [['rect', 30, 30, 40, 115, 'c'], ['rect', 85, 25, 40, 120, 'c'], ['text', 50, 158, '50'], ['text', 105, 158, '52'], ['text', 78, 12, 'Desde 0', 'm', 12], ['rect', 190, 115, 40, 30, 'c2'], ['rect', 245, 35, 40, 110, 'c2'], ['text', 210, 158, '50'], ['text', 265, 158, '52'], ['text', 238, 12, 'Desde 49', 'm', 12], ['line', 20, 145, 135, 145, 'm'], ['line', 180, 145, 295, 145, 'm']] }] }),
      pick('«Las ventas han subido un 100 %.» ¿Qué preguntas primero?', ['¿De cuánto a cuánto?', '¿En qué ciudad?', '¿Quién lo dice?'], 'De 1 a 2 también es un 100 %. Un porcentaje sin la cantidad de partida no dice casi nada.'),
      num('Un riesgo pasa de 2 a 3 de cada 10 000. El titular dice que «sube un 50 %». ¿Cuántas personas más, de cada 10 000?', 1, 'Las dos cosas son ciertas, pero una asusta y la otra informa.'),
      pick('Un hospital cura un porcentaje menor que otro, tanto de leves como de graves, y aun así su total es mejor. ¿Es posible?', ['Sí, si recibe muchos más casos leves', 'No, es contradictorio'], 'Es la **paradoja de Simpson**: al juntar grupos de tamaños distintos, la conclusión puede darse la vuelta.', { fig: ['table', { head: ['Curados', 'Leves', 'Graves', 'Total'], rows: [['Hospital A', '81/87 (93 %)', '192/263 (73 %)', '78 %'], ['Hospital B', '234/270 (87 %)', '55/80 (69 %)', '83 %']] }] }),
      multi('¿Qué comprobarías siempre en un gráfico?', ['Dónde empieza el eje', 'De dónde salen los datos', 'Qué periodo han elegido'], ['Si los colores son bonitos'], 'Los tres son sitios habituales donde se cuela el engaño, a propósito o sin querer.'),
    ])),
);

export default [probabilidad, estadistica];
