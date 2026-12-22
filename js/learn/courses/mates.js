import { info, pick, multi, num, slide, order, match, sort, fill, cells, balance, point, L, U, course } from '../dsl.js';
import { fmt } from '../figures.js';

export const fracciones = course(
  { id: 'fracciones', area: 'matematicas', level: 0, icon: 'pie', name: 'Fracciones con los ojos', desc: 'Repartir, comparar y sumar partes sin memorizar reglas.' },
  U('Partes iguales',
    L('partes', 'Partes de un todo', 'Qué significa cada número', [
      cells('Pinta tres cuartos de la tableta.', 2, 4, 6, 'La tableta tiene 8 onzas. Un cuarto son 2, así que tres cuartos son 6. No importa cuáles pintes: importa cuántas.', { h: 'Parte las 8 onzas en 4 grupos iguales. ¿Cuántas hay en cada grupo?', count: (n) => `Pintadas: **${n}** de 8` }),
      info('Una fracción dice dos cosas:\n\n- El número de **abajo**, en cuántas partes iguales se corta.\n- El de **arriba**, cuántas de esas partes tomas.', ['bar', { rows: [{ n: 3, d: 4, label: '3/4' }] }]),
      pick('¿Qué parte del círculo está pintada?', ['3/8', '3/5', '5/8', '8/3'], 'Hay 8 porciones iguales y 3 pintadas. Contar 3 pintadas y 5 sin pintar lleva a 3/5, que es otra cosa: compara partes entre sí, no con el total.', { fig: ['pie', { n: 3, d: 8 }], fb: { 1: 'Has comparado las pintadas con las que no lo están. ¿Cuántas porciones hay en total?' } }),
      pick('¿En cuál de estas barras está pintado un medio?', [{ fig: ['bar', { rows: [{ n: 3, d: 6 }] }] }, { fig: ['bar', { rows: [{ n: 2, d: 5 }] }] }, { fig: ['bar', { rows: [{ n: 4, d: 6 }] }] }], 'Un medio es la mitad del total: 3 de 6. Da igual en cuántos trozos esté cortado.'),
      num('Una clase tiene 24 personas y 3/4 vienen andando. ¿Cuántas vienen andando?', 18, 'Un cuarto de 24 es 6. Tres cuartos son 3 × 6 = 18.', { h: 'Primero calcula cuánto es un solo cuarto.', unit: 'personas' }),
    ], { gen: ['fracOf'] }),
    L('equivalentes', 'La misma cantidad', 'Fracciones que valen igual', [
      slide('Cambia los cortes de la barra de abajo hasta que lo pintado mida lo mismo que 2/3.', { vars: [{ k: 'n', min: 1, max: 12, v: 3, label: 'Pintadas' }, { k: 'd', min: 4, max: 12, v: 8, label: 'Partes' }], live: (v) => ['bar', { rows: [{ n: 2, d: 3, label: '2/3' }, { n: Math.min(v.n, v.d), d: v.d, label: `${v.n}/${v.d}`, c: 'c2' }] }], goal: (v) => v.n * 3 === v.d * 2, sol: { n: 6, d: 9 } }, 'Sirven 4/6, 6/9 y 8/12. Todas pintan el mismo trozo: solo cambian los cortes.', { h: 'Corta cada tercio en dos. ¿Cuántas partes hay? ¿Cuántas pintadas?' }),
      info('Si multiplicas **arriba y abajo por lo mismo**, cortas cada trozo en más trozos, pero la cantidad no cambia.', ['bar', { rows: [{ n: 1, d: 2, label: '1/2' }, { n: 2, d: 4, label: '2/4' }, { n: 4, d: 8, label: '4/8' }] }]),
      num('Completa: 3/5 = ?/20', 12, 'De 5 a 20 se multiplica por 4, así que 3 también: 3 × 4 = 12.', { h: '¿Por cuánto hay que multiplicar 5 para llegar a 20?' }),
      multi('¿Cuáles valen lo mismo que 1/3?', ['2/6', '5/15', '10/30'], ['3/6', '4/9'], 'En las tres, abajo hay el triple que arriba. Eso es exactamente lo que significa un tercio.'),
      pick('Simplifica 18/24 todo lo que puedas.', ['3/4', '9/12', '6/8', '2/3'], 'Los dos se dividen entre 6: 18 ÷ 6 = 3 y 24 ÷ 6 = 4. 9/12 y 6/8 valen lo mismo, pero aún se pueden reducir más.', { h: 'Busca el número más grande que divida a 18 y a 24.' }),
    ], { gen: ['fracEq'] }),
    L('comparar', '¿Cuál es mayor?', 'Comparar sin calculadora', [
      pick('¿Qué trozo de pizza es más grande?', ['1/3', '1/4', 'Son iguales'], 'Cuantos más comensales, menos toca a cada uno. Repartir entre 3 deja trozos más grandes que repartir entre 4.', { fig: ['draw', { h: 40, els: [['text', 160, 20, '1/3   ó   1/4', 't', 24]] }] }),
      order('Ordena de menor a mayor.', ['1/8', '1/4', '1/2', '3/4'], 'En octavos: 1/8, 2/8, 4/8 y 6/8. Con el mismo tamaño de trozo, comparar es contar.', { ends: ['Menor', 'Mayor'] }),
      pick('¿Cuál está más cerca de 1?', ['7/8', '5/6', '3/4'], 'A cada una le falta un trozo para llegar a 1: 1/8, 1/6 y 1/4. El hueco más pequeño es 1/8.', { h: '¿Cuánto le falta a cada una para completar la unidad?', fig: ['bar', { rows: [{ n: 7, d: 8, label: '7/8' }, { n: 5, d: 6, label: '5/6' }, { n: 3, d: 4, label: '3/4' }] }] }),
      sort('Clasifica usando la mitad como referencia.', ['Menos de 1/2', 'Más de 1/2'], [['3/7', 0], ['5/8', 1], ['4/9', 0], ['6/11', 1], ['2/5', 0]], 'Mira si arriba hay más o menos que la mitad de abajo. La mitad de 7 es 3,5: 3/7 se queda corta.'),
      pick('En una rebaja, ¿qué te ahorra más en unas zapatillas?', ['Un descuento de 3/8', 'Un descuento de 1/3', 'Lo mismo'], 'Con 24 partes: 3/8 = 9/24 y 1/3 = 8/24. Gana 3/8, por muy poco.'),
    ], { gen: ['fracCmp'] })),
  U('Operar',
    L('sumar', 'Sumar trozos', 'El mismo tamaño de trozo', [
      pick('Comes 1/2 de una pizza y luego 1/4 de la misma pizza. ¿Cuánto has comido?', ['3/4', '2/6', '2/4', '1/6'], '1/2 son 2 cuartos. 2 cuartos más 1 cuarto son 3 cuartos. 2/6 sería menos que la mitad que ya te habías comido.', { fig: ['pie', { n: 3, d: 4 }], fb: { 1: 'Fíjate: 2/6 es menos de la mitad, y tú ya te habías comido media.' } }),
      info('No se pueden sumar trozos de **tamaños distintos** contando.\n\nPrimero se cortan todos al mismo tamaño y luego se cuentan.', ['bar', { rows: [{ n: 1, d: 3, label: '1/3' }, { n: 2, d: 6, label: '2/6' }] }]),
      slide('¿En cuántas partes hay que cortar para sumar 1/3 + 1/4? Busca el menor número en el que caben las dos.', { vars: [{ k: 'd', min: 5, max: 24, v: 7, label: 'Partes' }], live: (v) => ['bar', { rows: [{ n: Math.floor(v.d / 3), d: v.d, label: '1/3', c: v.d % 3 ? 'l' : 'c' }, { n: Math.floor(v.d / 4), d: v.d, label: '1/4', c: v.d % 4 ? 'l' : 'c2' }] }], goal: (v) => v.d === 12, sol: { d: 12 }, out: (v) => `1/3 ${v.d % 3 ? 'no cabe justo' : `= ${v.d / 3}/${v.d}`} · 1/4 ${v.d % 4 ? 'no cabe justo' : `= ${v.d / 4}/${v.d}`}` }, '12 es el primer número que se puede partir en 3 y en 4. Entonces 1/3 + 1/4 = 4/12 + 3/12 = 7/12.'),
      fill('Completa la suma 2/3 + 1/6.', '2/3 = ___/6, así que ___/6 + 1/6 = ___/6', ['4', '4', '5'], 'Un tercio son dos sextos, así que dos tercios son 4 sextos. Más uno, 5/6.', { extra: ['2', '3', '6'] }),
      num('Un depósito tiene 3/4 y gastas 1/3 del depósito entero. ¿Cuántos doceavos quedan?', 5, '3/4 = 9/12 y 1/3 = 4/12. 9 − 4 = 5 doceavos.', { unit: '/ 12', h: 'Pasa las dos fracciones a doceavos.' }),
    ], { gen: ['fracAdd'] }),
    L('multiplicar', 'Partes de partes', 'Multiplicar es tomar una parte', [
      cells('Pinta la mitad de un tercio del cuadro. El primer tercio son las dos columnas de la izquierda.', 2, 6, [0, 1], '1/2 de 1/3: el tercio son 4 casillas y su mitad, 2. De 12 en total es 2/12 = 1/6.', { start: [], h: 'El primer tercio son 4 casillas. Quédate con la fila de arriba.', count: (n) => `**${n}** de 12 casillas` }),
      info('«De» se traduce por **multiplicar**: 1/2 de 1/3 es 1/2 × 1/3.\n\nArriba con arriba y abajo con abajo: 1/6. Tomar una parte de una parte siempre deja **menos**.', ['grid', { r: 2, c: 3, on: [0], on2: [3] }]),
      pick('¿Cuánto es 2/3 × 3/4?', ['1/2', '5/7', '6/7', '1/4'], '(2 × 3) / (3 × 4) = 6/12 = 1/2. También se ve antes de operar: los treses se cancelan y queda 2/4.'),
      num('Una receta para 4 pide 3/4 de kilo de harina. ¿Cuántos gramos usas para 2 personas?', 375, 'La mitad de 750 g. O con fracciones: 1/2 × 3/4 = 3/8 de kilo = 375 g.', { unit: 'g' }),
      pick('¿Cuántos vasos de 1/4 de litro salen de 2 litros?', ['8', '1/2', '6', '4'], 'Dividir entre 1/4 es preguntar cuántos cuartos caben. En cada litro caben 4, en dos litros 8. Por eso dividir entre 1/4 es multiplicar por 4.'),
    ], { gen: ['fracMul'] }),
    L('porcentajes', 'Porcentajes', 'Fracciones de cien', [
      slide('Coloca la barra en el 35 % de 80 €.', { vars: [{ k: 'p', min: 0, max: 100, step: 5, v: 60, label: 'Porcentaje', unit: ' %' }], live: (v) => ['bar', { rows: [{ n: v.p / 5, d: 20 }] }], goal: (v) => v.p === 35, sol: { p: 35 }, out: (v) => `${v.p} % de 80 € = **${fmt(0.8 * v.p)} €**` }, 'El 10 % de 80 es 8. Tres veces 8 son 24, más la mitad de 8 (el 5 %), 28 €.', { h: 'Fíjate en el 10 %: son 8 €. Construye el 35 % a partir de ahí.' }),
      num('Una chaqueta de 60 € tiene un 25 % de descuento. ¿Cuánto pagas?', 45, 'El 25 % es un cuarto: 15 €. 60 − 15 = 45 €.', { unit: '€' }),
      pick('Un precio sube un 10 % y después baja un 10 %. ¿Cómo queda?', ['Más bajo que al principio', 'Igual que al principio', 'Más alto que al principio'], 'De 100 pasa a 110. El 10 % de 110 son 11, así que queda en 99. El segundo porcentaje se calcula sobre una cantidad mayor.', { fig: ['bars', { data: [['inicio', 100, 'c2'], ['+10 %', 110], ['−10 %', 99]], max: 125, zero: 60 }], h: 'Prueba con 100 €.' }),
      num('El 8 % de 50 es lo mismo que el 50 % de 8. ¿Cuánto es?', 4, 'La mitad de 8 es 4. Los porcentajes se pueden dar la vuelta porque 8/100 × 50 = 50/100 × 8.'),
      match('Une cada porcentaje con su fracción.', [['50 %', '1/2'], ['25 %', '1/4'], ['20 %', '1/5'], ['75 %', '3/4']], 'Saber estas de memoria convierte la mayoría de las cuentas con porcentajes en una división corta.'),
    ], { gen: ['percent'] })),
);

export const algebra = course(
  { id: 'algebra', area: 'matematicas', level: 1, icon: 'scale', name: 'Álgebra con balanzas', desc: 'Encuentra lo desconocido manteniendo el equilibrio.' },
  U('El equilibrio',
    L('balanza', 'La caja misteriosa', 'Quitar lo mismo de los dos lados', [
      balance('¿Cuánto pesa la caja? Quita lo mismo de los dos lados hasta dejarla sola.', [1, 3], [0, 8], 'Al quitar 3 bolas de cada lado la balanza sigue nivelada: la caja pesa lo mismo que 5 bolas.', { h: 'La caja tiene 3 bolas al lado. ¿Qué puedes quitar de los dos platos?' }),
      info('Una ecuación es una balanza en equilibrio. **Haz lo mismo en los dos lados** y seguirá equilibrada.\n\nEl objetivo es dejar la x sola.', ['balance', { l: { x: 1, n: 3 }, r: { x: 0, n: 8 } }]),
      balance('Ahora hay tres cajas iguales.', [3, 0], [0, 12], 'Si 3 cajas pesan 12, una pesa 12 ÷ 3 = 4. Dividir los dos lados también mantiene el equilibrio.'),
      balance('Aquí hacen falta dos pasos.', [2, 3], [0, 11], 'Primero se quitan las 3 bolas sueltas: 2x = 8. Después se divide entre 2: x = 4.', { h: 'Quita antes las bolas sueltas y reparte después.' }),
      num('Resuelve mentalmente: x + 9 = 15', 6, 'Quita 9 de los dos lados: x = 15 − 9 = 6.', { pre: 'x =' }),
      num('Y esta: 5x = 35', 7, 'Divide entre 5: x = 7.', { pre: 'x =' }),
    ], { gen: ['eq1'] }),
    L('dos-lados', 'Cajas en los dos lados', 'Agrupar las incógnitas', [
      balance('Hay cajas en los dos platos. Sigue valiendo quitar lo mismo de cada lado.', [3, 2], [1, 10], 'Quita una caja de cada lado: 2x + 2 = 10. Quita 2: 2x = 8. Divide: x = 4.', { h: 'Una caja pesa lo mismo que otra: puedes quitar una de cada plato.' }),
      balance('Otra vez, con más cajas.', [5, 1], [2, 13], '−2x: 3x + 1 = 13. −1: 3x = 12. ÷3: x = 4.'),
      order('Ordena los pasos para resolver 4x + 5 = 2x + 17.', ['4x + 5 = 2x + 17', '2x + 5 = 17', '2x = 12', 'x = 6'], 'Primero se juntan las x en un lado, luego los números en el otro, y al final se divide.'),
      pick('Alguien pasa de 3x + 6 = 21 a 3x = 27. ¿Qué ha hecho mal?', ['Sumó 6 a la derecha pero lo restó a la izquierda', 'Tenía que dividir primero', 'No hay ningún error'], 'Para quitar el +6 hay que **restar** 6 en los dos lados: 3x = 15 y x = 5.'),
      num('7x − 4 = 5x + 10', 7, '−5x: 2x − 4 = 10. +4: 2x = 14. x = 7.', { pre: 'x =', h: 'Quita 5x de los dos lados. Después suma 4.' }),
    ], { gen: ['eq2'] }),
    L('expresiones', 'Traducir a álgebra', 'De las palabras a la x', [
      match('Une cada frase con su expresión.', [['El doble de un número', '2x'], ['Un número más dos', 'x + 2'], ['La mitad de un número', 'x / 2'], ['El doble, menos uno', '2x − 1']], 'La x es «un número que todavía no sé». Lo demás es describir qué le pasa.'),
      pick('Una entrada cuesta 8 € y cada refresco 3 €. ¿Cuánto pagas con x refrescos?', ['8 + 3x', '11x', '3 + 8x', '8 × 3 + x'], 'La entrada se paga una vez (8) y el refresco, x veces (3x). 11x serían x entradas con refresco.', { fb: { 1: 'Con 11x pagarías una entrada nueva por cada refresco.' } }),
      num('Con ese precio pagaste 20 €. ¿Cuántos refrescos fueron?', 4, '8 + 3x = 20, así que 3x = 12 y x = 4.', { h: 'Escribe 8 + 3x = 20 y resuélvela como una balanza.' }),
      num('Ana tiene el triple de años que Leo. Entre los dos suman 48. ¿Cuántos años tiene Leo?', 12, 'Leo es x y Ana 3x. Juntos 4x = 48, así que x = 12 y Ana tiene 36.', { unit: 'años', h: 'Llama x a la edad de Leo. ¿Cómo escribes la de Ana?' }),
      pick('Piensa un número, súmale 5, multiplícalo por 2 y resta 10. ¿Qué sale siempre?', ['El doble del número', 'El mismo número', 'Siempre 10', 'Depende'], '2(x + 5) − 10 = 2x + 10 − 10 = 2x. El álgebra explica los trucos de magia.', { h: 'Haz la cuenta con x en lugar de un número.' }),
    ])),
  U('Más de una incógnita',
    L('sistemas', 'Dos pistas, dos incógnitas', 'Sistemas de ecuaciones', [
      num('Un café y un cruasán cuestan 4 €. Dos cafés y un cruasán, 5,50 €. ¿Cuánto cuesta el café?', 1.5, 'La única diferencia entre las dos cuentas es un café: 5,50 − 4 = 1,50 €.', { unit: '€', h: 'Compara las dos cuentas. ¿Qué tiene una que no tenga la otra?' }),
      info('Con dos incógnitas hacen falta **dos pistas**. Si restas una de otra, puedes hacer desaparecer una incógnita.\n\nc + z = 4\n2c + z = 5,50\n\nAl restar, la z se va.', ['table', { head: ['', 'cafés', 'cruasanes', 'total'], rows: [['Pista 1', 1, 1, '4,00 €'], ['Pista 2', 2, 1, '5,50 €'], ['Diferencia', 1, 0, '1,50 €']], hl: 2 }]),
      num('x + y = 10 y x − y = 4. ¿Cuánto vale x?', 7, 'Al sumar las dos, la y desaparece: 2x = 14, x = 7. Entonces y = 3.', { h: '¿Qué pasa con la y si sumas las dos ecuaciones?' }),
      point('Las dos rectas son x + y = 6 e y = x + 2. Marca el punto que cumple las dos.', { x: [0, 7], y: [0, 7], fns: [{ f: (x) => 6 - x }, { f: (x) => x + 2, c: 'c2' }] }, [2, 4], 'En (2, 4) se cruzan: 2 + 4 = 6 y 4 = 2 + 2. Resolver un sistema es encontrar el cruce.'),
      num('En una granja hay gallinas y conejos: 10 cabezas y 28 patas. ¿Cuántos conejos hay?', 4, 'Si todos fueran gallinas habría 20 patas. Sobran 8, y cada conejo aporta 2 de más: 4 conejos.', { h: 'Imagina que los 10 fueran gallinas. ¿Cuántas patas faltan?' }),
    ]),
    L('patrones', 'Patrones que crecen', 'Encontrar la regla', [
      num('Las figuras tienen 4, 7, 10 y 13 cerillas. ¿Cuántas tendrá la décima?', 31, 'Cada figura suma 3. La regla es 3n + 1: 3 × 10 + 1 = 31.', { fig: ['draw', { h: 70, els: [0, 1, 2].flatMap((f) => { const x0 = [10, 70, 170][f]; const k = 34; const out = [['line', x0, 15, x0, 15 + k, 'c', 4]]; for (let i = 0; i <= f; i++) out.push(['line', x0 + i * k, 15, x0 + (i + 1) * k, 15, 'c', 4], ['line', x0 + i * k, 15 + k, x0 + (i + 1) * k, 15 + k, 'c', 4], ['line', x0 + (i + 1) * k, 15, x0 + (i + 1) * k, 15 + k, 'c', 4]); return out; }) }], h: 'El primer cuadrado usa 4. Cada cuadrado nuevo aprovecha un lado.' }),
      pick('¿Qué regla da 5, 8, 11, 14…?', ['3n + 2', 'n + 3', '5n', '3n + 5'], 'Crece de 3 en 3, así que empieza por 3n. Con n = 1 da 3 y hace falta 5: se suma 2.'),
      num('1 + 2 + 3 + … + 100. Busca el atajo.', 5050, 'Empareja 1 con 100, 2 con 99… Son 50 parejas que suman 101: 50 × 101 = 5050. Se cuenta que Gauss lo vio de niño.', { h: '¿Cuánto suman el primero y el último? ¿Y el segundo y el penúltimo?' }),
      num('Los números cuadrados son 1, 4, 9, 16… ¿Cuánto es 1 + 3 + 5 + 7 + 9 + 11?', 36, 'Sumar los primeros impares da siempre un cuadrado: seis impares, 6² = 36. Cada impar es una «L» que agranda el cuadrado.', { fig: ['grid', { r: 4, c: 4, size: 26, on: [0, 2, 6, 10, 9, 8], on2: [1, 4, 5, 3, 7, 11, 15, 14, 13, 12] }] }),
      pick('Un patrón va 2, 4, 8, 16… y otro 10, 20, 30, 40… ¿Cuál gana a la larga?', ['El que se duplica', 'El que suma 10', 'Van siempre igualados'], 'En el paso 10 uno vale 1024 y el otro 100. Duplicar siempre acaba ganando a sumar.'),
    ], { gen: ['seq'] })),
);

export const geometria = course(
  { id: 'geometria', area: 'matematicas', level: 1, icon: 'triangle', name: 'Geometría visual', desc: 'Ángulos, áreas y Pitágoras demostrados con dibujos.' },
  U('Ángulos y áreas',
    L('angulos', 'Medir giros', 'Ángulos', [
      slide('Abre el ángulo hasta un cuarto de vuelta más 30 grados.', { vars: [{ k: 'a', min: 0, max: 180, step: 5, v: 40, label: 'Ángulo', unit: '°' }], live: (v) => ['angle', { deg: v.a }], goal: (v) => v.a === 120, sol: { a: 120 } }, 'Un cuarto de vuelta son 90°. Más 30, 120°.'),
      num('Las manecillas marcan las 4 en punto. ¿Qué ángulo forman?', 120, 'La vuelta completa son 360° en 12 horas: 30° por hora. Cuatro horas, 120°.', { unit: '°', h: '¿Cuántos grados hay entre dos horas seguidas?' }),
      num('En un triángulo, dos ángulos miden 50° y 60°. ¿Cuánto mide el tercero?', 70, 'Los tres suman siempre 180°. 180 − 50 − 60 = 70.', { unit: '°', fig: ['draw', { h: 150, els: [['poly', [[50, 130], [270, 130], [150, 20]], 'soft', 'c'], ['text', 84, 116, '50°'], ['text', 232, 116, '60°'], ['text', 152, 50, '?']] }] }),
      info('¿Por qué 180°? Recorta las tres esquinas de cualquier triángulo de papel y júntalas: siempre forman una **línea recta**, media vuelta.', ['draw', { h: 110, els: [['line', 20, 90, 300, 90, 'l'], ['path', 'M160 90L60 90A100 100 0 0 1 96 13Z', 'c', 2, 'soft'], ['path', 'M160 90L96 13A100 100 0 0 1 224 13Z', 'c2', 2, 'soft2'], ['path', 'M160 90L224 13A100 100 0 0 1 260 90Z', 'c', 2, 'soft']] }]),
      num('Un pentágono se corta en triángulos desde una esquina. ¿Cuánto suman sus ángulos?', 540, 'Salen 3 triángulos: 3 × 180 = 540°. Con n lados salen n − 2 triángulos.', { unit: '°', fig: ['draw', { h: 170, els: [['poly', [[160, 15], [245, 77], [213, 155], [107, 155], [75, 77]], 'soft', 'c'], ['dash', 160, 15, 213, 155, 'c2'], ['dash', 160, 15, 107, 155, 'c2']] }] }),
    ], { gen: ['triAngle'] }),
    L('areas', 'Cortar y recolocar', 'Áreas sin fórmulas de memoria', [
      num('¿Cuántos cuadraditos ocupa el triángulo?', 12, 'Es la mitad exacta del rectángulo de 6 × 4: 24 ÷ 2 = 12.', { fig: ['plane', { x: [0, 7], y: [0, 5], h: 230, poly: [[0, 0], [6, 0], [6, 4]], segs: [[0, 0, 0, 4, 'm', 1], [0, 4, 6, 4, 'm', 1]] }], h: 'Completa el rectángulo. ¿Qué parte ocupa el triángulo?' }),
      pick('El paralelogramo tiene base 6 y altura 4. ¿Qué área tiene?', ['24', '12', '20', 'Falta el lado inclinado'], 'Corta el triángulo que sobresale por un lado y pégalo en el otro: queda un rectángulo de 6 × 4.', { fig: ['plane', { x: [0, 9], y: [0, 5], h: 200, poly: [[0, 0], [6, 0], [8, 4], [2, 4]], segs: [[2, 0, 2, 4, 'c2', 1]] }] }),
      slide('Con 24 metros de valla, encierra el rectángulo con más área.', { vars: [{ k: 'a', min: 1, max: 11, v: 2, label: 'Ancho', unit: ' m' }], live: (v) => ['plane', { x: [0, 12], y: [0, 12], h: 260, poly: [[0, 0], [v.a, 0], [v.a, 12 - v.a], [0, 12 - v.a]] }], goal: (v) => v.a === 6, sol: { a: 6 }, out: (v) => `${v.a} × ${12 - v.a} = **${v.a * (12 - v.a)} m²**` }, 'El cuadrado de 6 × 6 da 36 m². Entre todos los rectángulos con el mismo perímetro, gana el cuadrado.'),
      num('Si duplicas el lado de un cuadrado, ¿por cuánto se multiplica su área?', 4, 'Caben 4 cuadrados pequeños en el grande: 2 de ancho por 2 de alto.', { fig: ['grid', { r: 2, c: 2, on: [0], size: 50 }] }),
      pick('¿Qué pizza da más comida por persona?', ['Prácticamente lo mismo', 'Una de 40 cm entre 2', 'Dos de 28 cm entre 2'], 'El área depende del radio al cuadrado: 20² = 400 y 2 × 14² = 392. Una pizza de 40 equivale a dos de 28.', { h: 'Compara radio × radio en cada caso.' }),
    ], { gen: ['area'] })),
  U('Pitágoras y el círculo',
    L('pitagoras', 'Tres cuadrados', 'El teorema de Pitágoras', [
      num('Los cuadrados sobre los lados cortos miden 9 y 16. ¿Cuánto mide el grande?', 25, 'En un triángulo rectángulo, los dos pequeños llenan exactamente el grande: 9 + 16 = 25.', { fig: ['pyth', { a: 3, b: 4, q: '?' }] }),
      num('Si el cuadrado grande tiene área 25, ¿cuánto mide su lado?', 5, '5 × 5 = 25. Por eso el triángulo de lados 3, 4 y 5 tiene un ángulo recto.', { fig: ['pyth', { a: 3, b: 4, squares: false, q: '?' }] }),
      info('**a² + b² = c²**\n\nVale solo si hay un ángulo recto. c es el lado opuesto a ese ángulo, el más largo.', ['pyth', { a: 3, b: 4 }]),
      num('Una escalera de 13 m se apoya a 5 m de la pared. ¿A qué altura llega?', 12, '13² − 5² = 169 − 25 = 144, y la raíz de 144 es 12.', { unit: 'm', h: 'Ahora conoces el lado largo. ¿Qué cuadrado te falta?', fig: ['draw', { h: 170, els: [['line', 90, 10, 90, 150, 't', 4], ['line', 60, 150, 280, 150, 'm', 3], ['line', 90, 24, 150, 150, 'c', 5], ['text', 138, 78, '13 m'], ['text', 120, 164, '5 m'], ['text', 72, 90, '?']] }] }),
      slide('Mueve el vértice para que el ángulo sea recto: consigue a² + b² = c² con c = 10.', { vars: [{ k: 'a', min: 1, max: 12, v: 3 }, { k: 'b', min: 1, max: 12, v: 4 }], live: (v) => ['bars', { data: [['a² + b²', v.a ** 2 + v.b ** 2], ['c²', 100, 'c2']], max: 220, h: 170 }], goal: (v) => v.a ** 2 + v.b ** 2 === 100, sol: { a: 6, b: 8 } }, '6² + 8² = 36 + 64 = 100. Es el triángulo 3-4-5 al doble de tamaño.'),
      multi('¿Qué tríos forman un triángulo rectángulo?', ['5, 12, 13', '9, 12, 15'], ['4, 5, 6', '7, 8, 9'], '25 + 144 = 169 y 81 + 144 = 225 cuadran. 16 + 25 = 41 no es 36, y 49 + 64 = 113 no es 81.'),
    ], { gen: ['pyth'] }),
    L('circulo', 'Qué es pi', 'Círculos', [
      slide('¿Cuántas veces cabe el diámetro alrededor del círculo?', { vars: [{ k: 'n', min: 0, max: 4, step: 0.02, v: 1, label: 'Diámetros' }], live: (v) => { const f = Math.min(1, v.n / Math.PI) * 359.9; const a = (f * Math.PI) / 180; const x = 160 + 70 * Math.cos(-Math.PI / 2 + a); const y = 90 + 70 * Math.sin(-Math.PI / 2 + a); return ['draw', { h: 180, els: [['circle', 160, 90, 70, 's', 'l'], ['line', 90, 90, 230, 90, 'c2', 4], ...(f > 0 ? [['path', `M160 20A70 70 0 ${f > 180 ? 1 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)}`, 'c', 7]] : [])] }]; }, goal: (v) => Math.abs(v.n - Math.PI) < 0.05, sol: { n: 3.14 } }, 'Cabe 3 veces y un poco más: 3,14159… Eso es π, y es lo mismo para una moneda que para un planeta.', { h: 'Son más de tres diámetros. Afina despacio.' }),
      num('Una rueda tiene 60 cm de diámetro. ¿Cuántos centímetros avanza en una vuelta? (π ≈ 3,14)', 188.4, 'Una vuelta avanza su circunferencia: 3,14 × 60 = 188,4 cm.', { unit: 'cm', tol: 1 }),
      info('Corta un círculo en muchas porciones y ponlas alternadas: se parecen a un rectángulo.\n\nMide media circunferencia (**π × r**) de largo y **r** de alto. Por eso el área es **π × r²**.', ['draw', { h: 110, els: Array.from({ length: 10 }, (_, i) => ['poly', i % 2 ? [[20 + i * 26, 20], [72 + i * 26 - 26 + 26, 20], [46 + i * 26, 90]] : [[20 + i * 26, 90], [72 + i * 26, 90], [46 + i * 26, 20]], i % 2 ? 'soft2' : 'soft', i % 2 ? 'c2' : 'c']) }]),
      pick('El radio pasa de 10 a 20 cm. ¿Qué le pasa al área?', ['Se multiplica por 4', 'Se duplica', 'Aumenta en 10', 'Se multiplica por 8'], 'El radio está al cuadrado: (2r)² = 4r².'),
      num('Rodeas la Tierra con una cuerda y quieres levantarla 1 metro en todas partes. ¿Cuántos metros de cuerda hay que añadir? (redondea)', 6, 'π × (d + 2) − π × d = 2π ≈ 6,28 m. No depende del tamaño: para una pelota harían falta los mismos.', { unit: 'm', tol: 0.5, h: 'La circunferencia es π × diámetro. ¿Cuánto crece el diámetro?' }),
    ])),
);

export const funciones = course(
  { id: 'funciones', area: 'matematicas', level: 2, icon: 'curve', name: 'Funciones y gráficas', desc: 'Lee y mueve curvas: rectas, parábolas y crecimientos.' },
  U('Rectas',
    L('coordenadas', 'Un mapa con dos números', 'El plano', [
      point('Coloca el punto (3, −2).', { x: [-5, 5], y: [-4, 4] }, [3, -2], 'El primer número va en horizontal (3 a la derecha) y el segundo en vertical (2 hacia abajo).'),
      point('Tres esquinas de un rectángulo son (−3, 1), (2, 1) y (2, 3). Marca la cuarta.', { x: [-5, 5], y: [-4, 4], pts: [{ x: -3, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 3 }] }, [-3, 3], 'Comparte la x con (−3, 1) y la y con (2, 3).'),
      num('¿Cuánto hay entre (−2, 1) y (4, 1)?', 6, 'Están a la misma altura: 4 − (−2) = 6.', { fig: ['plane', { x: [-5, 5], y: [-2, 3], h: 180, pts: [{ x: -2, y: 1 }, { x: 4, y: 1 }] }] }),
      num('¿Y en línea recta entre (0, 0) y (3, 4)?', 5, 'Con Pitágoras: 3² + 4² = 25 y su raíz es 5.', { h: 'Dibuja un triángulo rectángulo con esa línea como lado largo.', fig: ['plane', { x: [-1, 5], y: [-1, 5], pts: [{ x: 0, y: 0 }, { x: 3, y: 4 }], segs: [[0, 0, 3, 4], [0, 0, 3, 0, 'm', 1], [3, 0, 3, 4, 'm', 1]] }] }),
    ]),
    L('pendiente', 'La pendiente', 'Cuánto sube por cada paso', [
      slide('Haz pasar la recta por los dos puntos.', { vars: [{ k: 'm', min: -3, max: 3, step: 0.5, v: 0, label: 'Pendiente (m)' }, { k: 'b', min: -3, max: 3, v: 0, label: 'Altura inicial (b)' }], live: (v) => ['plane', { x: [-4, 4], y: [-4, 6], pts: [{ x: 0, y: 1 }, { x: 2, y: 5 }], fns: [{ f: (x) => v.m * x + v.b }] }], goal: (v) => v.m === 2 && v.b === 1, sol: { m: 2, b: 1 }, out: (v) => `y = **${fmt(v.m)}**x ${v.b < 0 ? '−' : '+'} **${Math.abs(v.b)}**` }, 'Corta el eje vertical en 1, así que b = 1. De x = 0 a x = 2 sube 4: sube 2 por cada paso, m = 2.', { h: 'Fija primero la altura en x = 0. Luego inclina.' }),
      info('En **y = mx + b**:\n\n- **b** es dónde empieza (la altura cuando x = 0).\n- **m** es cuánto sube por cada paso a la derecha. Si es negativa, baja.', ['plane', { x: [-1, 5], y: [-1, 6], fns: [{ f: (x) => x + 1 }], segs: [[1, 2, 2, 2, 'c2'], [2, 2, 2, 3, 'c2']] }]),
      pick('Un taxi cobra 3 € al subir y 2 € por kilómetro. ¿Qué recta es?', ['y = 2x + 3', 'y = 3x + 2', 'y = 5x', 'y = 2x − 3'], 'Con 0 km ya debes 3 €: ese es b. Cada kilómetro suma 2: esa es la pendiente.'),
      num('Una recta pasa por (1, 4) y (3, 10). ¿Cuál es su pendiente?', 3, 'Sube 6 mientras avanza 2: 6 ÷ 2 = 3.', { h: 'Cuánto sube, dividido entre cuánto avanza.' }),
      match('Une cada recta con su descripción.', [['y = 3x', 'Sube rápido y pasa por el origen'], ['y = −x + 4', 'Baja'], ['y = 5', 'Es horizontal'], ['y = 0,5x + 2', 'Sube despacio']], 'El signo y el tamaño de m lo dicen todo sobre la inclinación.'),
    ], { gen: ['slope'] }),
    L('leer', 'Leer una gráfica', 'Qué historia cuenta', [
      pick('Esta gráfica es la distancia a casa durante un paseo. ¿Qué pasa en el tramo plano?', ['Está parado', 'Camina a velocidad constante', 'Vuelve a casa', 'Camina por terreno llano'], 'Pasa el tiempo y la distancia no cambia: está quieto.', { fig: ['plane', { x: [0, 60], y: [0, 5], h: 200, xl: 'minutos', yl: 'km', segs: [[0, 0, 20, 3], [20, 3, 35, 3], [35, 3, 60, 0]] }] }),
      num('En ese mismo paseo, ¿a cuántos km/h va al principio, si hace 3 km en 20 minutos?', 9, '20 minutos es un tercio de hora: 3 × 3 = 9 km/h. La pendiente de una gráfica distancia-tiempo es la velocidad.', { unit: 'km/h' }),
      pick('¿Qué recta representa ir más rápido?', ['La más inclinada', 'La más larga', 'La que empieza más arriba', 'La horizontal'], 'Más inclinada es más distancia en el mismo tiempo.'),
      sort('¿Qué relación hay cuando crece lo primero?', ['Sube', 'Baja'], [['Km recorridos → gasolina gastada', 0], ['Km recorridos → gasolina que queda', 1], ['Altitud → presión del aire', 1], ['Lado del cuadrado → área', 0]], 'La pendiente positiva o negativa es solo eso: si al avanzar una cosa, la otra acompaña o se resta.'),
    ])),
  U('Curvas',
    L('parabola', 'La parábola', 'Subir, frenar y caer', [
      slide('Cuela el balón en la canasta.', { vars: [{ k: 'a', min: 1, max: 9, step: 0.5, v: 3, label: 'Altura máxima' }], live: (v) => ['plane', { x: [0, 10], y: [0, 10], h: 250, fns: [{ f: (x) => v.a - (v.a - 2) * ((x - 5) / 5) ** 2 }], pts: [{ x: 8, y: 5.2, c: 'c2', r: 9 }, { x: 0, y: 2, r: 5 }] }], goal: (v) => Math.abs(v.a - (v.a - 2) * 0.36 - 5.2) < 0.17, sol: { a: 7 } }, 'Con altura máxima 7 pasa por la canasta. La curva es simétrica: baja igual que sube.'),
      info('Las parábolas salen de elevar al cuadrado. En **y = x²**, al duplicar x la altura se **cuadruplica**.', ['plane', { x: [-3, 3], y: [0, 9], fns: [{ f: (x) => x * x }], pts: [{ x: 1, y: 1 }, { x: 2, y: 4 }] }]),
      slide('Mueve la parábola para que su punto más bajo caiga en (2, −1).', { vars: [{ k: 'h', min: -3, max: 3, v: 0, label: 'h' }, { k: 'k', min: -3, max: 3, v: 0, label: 'k' }], live: (v) => ['plane', { x: [-4, 5], y: [-4, 6], fns: [{ f: (x) => (x - v.h) ** 2 + v.k }], pts: [{ x: 2, y: -1, open: true }] }], goal: (v) => v.h === 2 && v.k === -1, sol: { h: 2, k: -1 }, out: (v) => `y = (x − ${fmt(v.h)})² + ${fmt(v.k)}` }, 'y = (x − 2)² − 1. Dentro del paréntesis se mueve en horizontal, y al revés de lo que parece: x − 2 va a la derecha.'),
      num('x² − 5x + 6 = 0 tiene dos soluciones: una es 2. ¿Cuál es la otra?', 3, 'Se factoriza como (x − 2)(x − 3). Dos números que suman 5 y multiplican 6.', { h: 'Busca dos números que sumen 5 y multiplicados den 6.' }),
      pick('Duplicas la velocidad de un coche. ¿Qué le pasa a la distancia de frenado?', ['Se multiplica por 4', 'Se duplica', 'Aumenta un poco'], 'Depende de la velocidad al cuadrado. Por eso la diferencia entre 50 y 100 km/h es tan peligrosa.'),
    ]),
    L('exponencial', 'Crecer sobre lo crecido', 'Exponenciales', [
      num('Un nenúfar duplica su tamaño cada día y tarda 30 días en cubrir el lago. ¿Qué día cubre la mitad?', 29, 'Si cada día se duplica, el día anterior al lleno estaba a la mitad.', { unit: '', h: 'Ve hacia atrás desde el día 30.' }),
      slide('Doblas un papel de 0,1 mm. ¿Cuántos dobleces hacen falta para superar los 10 cm?', { vars: [{ k: 'n', min: 0, max: 14, v: 3, label: 'Dobleces' }], live: (v) => ['bars', { data: [['grosor (cm)', 0.01 * 2 ** v.n], ['10 cm', 10, 'c2']], max: Math.max(12, 0.011 * 2 ** v.n), h: 180 }], goal: (v) => v.n === 10, sol: { n: 10 }, out: (v) => `2^${v.n} = ${fmt(2 ** v.n)} capas` }, '2¹⁰ = 1024 capas × 0,1 mm ≈ 10,2 cm. Con 42 dobleces llegaría más allá de la Luna.'),
      pick('¿Qué curva es exponencial?', [{ fig: ['plane', { x: [0, 5], y: [0, 20], h: 150, w: 220, noNums: true, fns: [{ f: (x) => 1.8 ** x }] }] }, { fig: ['plane', { x: [0, 5], y: [0, 20], h: 150, w: 220, noNums: true, fns: [{ f: (x) => 4 * x }] }] }, { fig: ['plane', { x: [0, 5], y: [0, 20], h: 150, w: 220, noNums: true, fns: [{ f: (x) => 8 * Math.sqrt(x) }] }] }], 'Empieza casi plana y se dispara: cada paso multiplica en vez de sumar.'),
      num('¿Cuántas veces hay que multiplicar 2 por sí mismo para llegar a 64?', 6, '2⁶ = 64. Esa pregunta (¿qué exponente?) es un logaritmo: log₂ 64 = 6.'),
      sort('¿Cómo crece cada cosa?', ['Sumando', 'Multiplicando'], [['Ahorrar 50 € al mes', 0], ['Una cuenta con interés compuesto', 1], ['Un vídeo que cada persona envía a 3', 1], ['Leer 20 páginas al día', 0]], 'Si lo que crece depende de lo que ya hay, crece multiplicando.'),
    ])),
);

export const calculo = course(
  { id: 'calculo', area: 'matematicas', level: 3, icon: 'integral', name: 'Cálculo intuitivo', desc: 'Velocidades y acumulaciones: la idea antes que la fórmula.' },
  U('El cambio',
    L('instante', 'La velocidad de un instante', 'La derivada', [
      num('Un coche recorre 100 km en 2 horas. ¿Cuál es su velocidad media?', 50, '100 ÷ 2 = 50 km/h. Pero eso no dice qué marcaba el velocímetro en cada momento.', { unit: 'km/h' }),
      slide('Acerca el segundo punto al primero todo lo que puedas y mira la pendiente.', { vars: [{ k: 'h', min: 0.05, max: 2, step: 0.05, v: 2, label: 'Separación' }], live: (v) => { const m = ((1 + v.h) ** 2 - 1) / v.h; return ['plane', { x: [-0.5, 3.5], y: [-1, 9], fns: [{ f: (x) => x * x }, { f: (x) => 1 + m * (x - 1), c: 'c2' }], pts: [{ x: 1, y: 1 }, { x: 1 + v.h, y: (1 + v.h) ** 2, c: 'c2' }] }]; }, goal: (v) => v.h <= 0.1, sol: { h: 0.05 }, out: (v) => `Pendiente: **${fmt(((1 + v.h) ** 2 - 1) / v.h)}**` }, 'La pendiente se acerca a 2. Ese valor límite es la derivada de x² en x = 1: la pendiente de la curva justo ahí.'),
      info('La **derivada** es la pendiente de una curva en un punto.\n\nSe obtiene midiendo entre dos puntos y acercándolos hasta casi tocarse.'),
      point('Marca el punto de la curva donde la pendiente es cero.', { x: [-1, 7], y: [-1, 6], fns: [{ f: (x) => -0.5 * (x - 3) ** 2 + 4.5 }] }, [3, 4], 'En la cima deja de subir y aún no baja: la pendiente es 0. Así se buscan máximos.', { ok: (x, y) => x === 3 && y >= 4 && y <= 5, h: 'Busca dónde la curva está completamente plana.' }),
      match('Une cada función con lo que mide su derivada.', [['Posición', 'Velocidad'], ['Velocidad', 'Aceleración'], ['Dinero en la cuenta', 'Lo que ganas o gastas al día'], ['Altura de una planta', 'Ritmo de crecimiento']], 'La derivada siempre responde a «¿a qué ritmo cambia?».'),
    ]),
    L('derivar', 'La forma de la derivada', 'De la curva a su ritmo', [
      pick('La curva es x². ¿Qué le pasa a su pendiente al ir hacia la derecha?', ['Crece de manera constante', 'Es siempre la misma', 'Disminuye'], 'En 0 vale 0, en 1 vale 2, en 2 vale 4, en 3 vale 6: siempre el doble de x. La derivada de x² es 2x.', { fig: ['plane', { x: [0, 3.5], y: [0, 10], fns: [{ f: (x) => x * x }], segs: [[0.5, 0, 1.5, 2, 'c2'], [1.5, 2, 2.5, 6, 'c2'], [2.6, 6.6, 3.4, 11.4, 'c2']] }] }),
      num('Si la derivada de x² es 2x, ¿cuál es la pendiente en x = 5?', 10, '2 × 5 = 10.'),
      info('El patrón: baja el exponente a multiplicar y réstale uno.\n\nx² → 2x\nx³ → 3x²\nx⁴ → 4x³', ['draw', { h: 130, els: [['rect', 90, 20, 90, 90, 'soft', 'c', 0], ['rect', 180, 20, 12, 90, 'c2', 'none', 0], ['rect', 90, 110, 90, 12, 'c2', 'none', 0], ['text', 135, 65, 'x²'], ['text', 206, 65, 'x'], ['text', 135, 10, 'x']] }]),
      pick('¿Cuál es la derivada de x³?', ['3x²', 'x²', '3x', '2x³'], 'El 3 baja multiplicando y el exponente pasa a 2.'),
      pick('En el dibujo del cuadrado, ¿por qué sale 2x?', ['Al crecer un poco, se añaden dos tiras de largo x', 'Porque tiene dos diagonales', 'Es una casualidad'], 'Un cuadrado de lado x que crece un pelo gana dos tiras finas, cada una de largo x. La esquina es tan pequeña que no cuenta.'),
      slide('Fabricar una lata cuesta C = x² + 16/x. Busca el x con menor coste.', { vars: [{ k: 'x', min: 0.5, max: 5, step: 0.5, v: 4, label: 'x' }], live: (v) => ['plane', { x: [0, 6], y: [0, 35], sy: 10, fns: [{ f: (x) => x * x + 16 / x, a: 0.4, b: 6 }], pts: [{ x: v.x, y: v.x ** 2 + 16 / v.x, c: 'c2' }] }], goal: (v) => v.x === 2, sol: { x: 2 }, out: (v) => `Coste: **${fmt(v.x ** 2 + 16 / v.x)}**` }, 'En x = 2 el coste es 12 y la curva es plana: la derivada, 2x − 16/x², vale 4 − 4 = 0.'),
    ])),
  U('La acumulación',
    L('area-curva', 'Sumar rebanadas', 'La integral', [
      num('Conduces 2 horas a 60 km/h y 1 hora a 90 km/h. ¿Cuántos kilómetros haces?', 210, '120 + 90 = 210. En la gráfica de velocidad, es el área de los dos rectángulos.', { unit: 'km', fig: ['plane', { x: [0, 3], y: [0, 100], sx: 1, sy: 30, h: 200, xl: 'h', yl: 'km/h', rects: [[0, 0, 2, 60], [2, 0, 3, 90]] }] }),
      slide('Aumenta las rebanadas hasta que el error sea menor que 0,3.', { vars: [{ k: 'n', min: 1, max: 60, v: 2, label: 'Rebanadas' }], live: (v) => ['plane', { x: [0, 3], y: [0, 9], h: 230, fns: [{ f: (x) => x * x }], rects: Array.from({ length: v.n }, (_, i) => { const w = 3 / v.n; return [i * w, 0, (i + 1) * w, (i * w) ** 2]; }) }], goal: (v) => { const w = 3 / v.n; let s = 0; for (let i = 0; i < v.n; i++) s += (i * w) ** 2 * w; return 9 - s < 0.3; }, sol: { n: 50 }, out: (v) => { const w = 3 / v.n; let s = 0; for (let i = 0; i < v.n; i++) s += (i * w) ** 2 * w; return `Área sumada **${fmt(s)}** · área real 9`; } }, 'Cuantas más rebanadas, más se ajustan a la curva. Con infinitas, el error desaparece: eso es la integral.', { h: 'Hacen falta muchas. No tengas miedo de llevarlo al extremo.' }),
      info('**Derivar** es preguntar a qué ritmo cambia.\n**Integrar** es sumar todos esos cambios.\n\nSon operaciones inversas: es el teorema fundamental del cálculo.'),
      pick('Tienes la gráfica del agua que entra en una bañera por minuto. ¿Qué es el área bajo la curva?', ['Los litros totales', 'La velocidad del agua', 'El tiempo que tarda'], 'Litros por minuto × minutos = litros.'),
      sort('¿Derivada o integral?', ['Derivada', 'Integral'], [['De la posición a la velocidad', 0], ['De la velocidad a la distancia', 1], ['Del consumo por hora a la factura del mes', 1], ['La inclinación de una cuesta en un punto', 0]], 'Ritmo de cambio: derivada. Total acumulado: integral.'),
    ])),
);

export const numeros = course(
  { id: 'numeros', area: 'matematicas', level: 2, icon: 'infinity', name: 'Números sorprendentes', desc: 'Primos, relojes que guardan secretos e infinitos de distinto tamaño.' },
  U('Los átomos de los números',
    L('primos', 'Primos', 'Los números que no se rompen', [
      cells('Marca todos los primos del 2 al 13.', 2, 6, [0, 1, 3, 5, 9, 11], '2, 3, 5, 7, 11 y 13 solo se dividen entre 1 y ellos mismos. El 9 engaña: es 3 × 3.', { labels: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], h: 'Tacha los múltiplos de 2, luego los de 3.' }),
      info('Todo número se construye multiplicando primos, y **de una única forma**.\n\n60 = 2 × 2 × 3 × 5\n\nPor eso se les llama los átomos de los números.'),
      fill('Descompón 84 en primos.', '84 = 2 × ___ × ___ × ___', ['2', '3', '7'], '84 = 2 × 42 = 2 × 2 × 21 = 2 × 2 × 3 × 7.', { extra: ['5', '6'], alts: [['2', '7', '3'], ['3', '2', '7'], ['3', '7', '2'], ['7', '2', '3'], ['7', '3', '2']] }),
      pick('¿Hay un primo que sea el mayor de todos?', ['No, siempre hay otro mayor', 'Sí, pero nadie lo conoce', 'Sí, tiene millones de cifras'], 'Euclides lo demostró hace 2300 años: multiplica todos los que creas tener y suma 1. El resultado no se divide entre ninguno de ellos, así que falta alguno.'),
      num('¿Hasta qué número hay que probar divisores para saber si 97 es primo?', 9, 'Basta con llegar a la raíz de 97, que es 9,8. Si tuviera un divisor mayor, su pareja sería menor y ya habría salido.', { h: 'Si 97 = a × b, ¿pueden ser los dos mayores que 10?', tol: 1 }),
    ], { gen: ['factor'] }),
    L('reloj', 'Aritmética de reloj', 'Contar en círculo', [
      num('Son las 9. ¿Qué hora será dentro de 200 horas? (reloj de 12)', 5, '200 = 16 × 12 + 8. Solo cuentan las 8 que sobran: 9 + 8 = 17, que son las 5.', { h: 'Las vueltas completas no cambian la hora. ¿Cuántas horas sobran?' }),
      info('En aritmética **modular** solo importa el resto. En un reloj de 12, 17 y 5 son lo mismo.\n\nSe escribe 17 ≡ 5 (mód 12).'),
      num('Hoy es martes. ¿Qué día será dentro de 100 días? (lunes = 1, domingo = 7)', 4, '100 = 14 × 7 + 2. Dos días después del martes es jueves: 4.', { h: '¿Cuántas semanas enteras hay en 100 días?' }),
      num('¿En qué cifra termina 7 multiplicado por sí mismo 100 veces (7¹⁰⁰)?', 1, 'Las cifras finales se repiten: 7, 9, 3, 1, 7, 9, 3, 1… Cada 4. Como 100 es múltiplo de 4, termina en 1.', { h: 'Calcula las últimas cifras de 7, 7², 7³, 7⁴ y busca el ciclo.' }),
      num('El cifrado César mueve cada letra 3 puestos (A→D). Un mensaje cifrado dice «KROD». La primera letra original es la H. ¿Cuántas letras tiene que retroceder la D para dar la A?', 3, 'Se retrocede lo mismo que se avanzó. KROD es HOLA en el alfabeto de 26 letras. La criptografía moderna usa la misma idea con relojes de cientos de cifras.'),
    ], { gen: ['mod'] }),
    L('infinito', 'Contar hasta el infinito', 'El hotel de Hilbert', [
      pick('Un hotel tiene infinitas habitaciones y todas están llenas. Llega alguien más. ¿Cabe?', ['Sí: cada huésped pasa a la habitación siguiente', 'No, está lleno', 'Solo si se va alguien'], 'El de la 1 a la 2, el de la 2 a la 3… Todos tienen sitio y la 1 queda libre. En lo infinito, «lleno» no significa «no cabe más».'),
      pick('Ahora llega un autobús con infinitas personas. ¿Qué haces?', ['Mover a cada uno al doble de su número', 'Moverlos a todos una habitación', 'Es imposible'], 'El de la n va a la 2n. Quedan libres todas las impares, que son infinitas.', { h: 'Necesitas liberar infinitas habitaciones de golpe.' }),
      pick('¿Qué hay más: números naturales o números pares?', ['La misma cantidad', 'Naturales, el doble', 'Pares'], 'Cada natural se empareja con su doble: 1–2, 2–4, 3–6… Nadie se queda sin pareja, así que hay los mismos.', { fig: ['table', { head: ['n', '2n'], rows: [[1, 2], [2, 4], [3, 6], ['…', '…']] }] }),
      info('Cantor demostró algo aún más raro: los **decimales** entre 0 y 1 no se pueden emparejar con los naturales. Siempre sobran.\n\nHay infinitos **más grandes que otros**.'),
      pick('¿Cuánto vale 0,999…, con infinitos nueves?', ['Exactamente 1', 'Un poco menos que 1', 'No es un número'], '1/3 = 0,333… Multiplica por 3: 1 = 0,999… Son dos formas de escribir lo mismo.', { h: '¿Cuánto es 1/3 en decimales? ¿Y el triple?' }),
    ])),
);

export default [fracciones, algebra, geometria, funciones, calculo, numeros];
