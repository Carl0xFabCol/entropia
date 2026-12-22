import { info, pick, multi, num, slide, order, match, sort, L, U, course } from '../dsl.js';
import { fmt } from '../figures.js';

const fv = (p, r, t, add = 0) => p * (1 + r) ** t + (r ? add * (((1 + r) ** t - 1) / r) : add * t);

export const dinero = course(
  { id: 'dinero', area: 'vida', level: 0, icon: 'coin', name: 'Dinero que crece', desc: 'Interés, deudas e inflación con las cuentas a la vista.' },
  U('Crecer y encoger',
    L('compuesto', 'Interés sobre interés', 'Interés compuesto', [
      num('Metes 1000 € al 10 % anual. ¿Cuánto hay tras 2 años?', 1210, 'El primer año, 1100. El segundo, el 10 % ya es de 1100: 1210. Esos 10 € de más son interés sobre interés.', { unit: '€', h: 'Calcula primero el año 1. El segundo año parte de ahí.' }),
      slide('Mueve los años y compara con la línea sin interés compuesto. ¿Cuándo se ha duplicado el dinero al 7 %?', { vars: [{ k: 't', min: 1, max: 40, v: 3, label: 'Años' }], live: (v) => ['growth', { p: 1000, r: 0.07, years: v.t, simple: true }], goal: (v) => v.t === 10 || v.t === 11, sol: { t: 10 }, out: (v) => `1000 € → **${fmt(fv(1000, 0.07, v.t), 0)} €**` }, 'Unos 10 años. Atajo, la **regla del 72**: 72 ÷ 7 ≈ 10.'),
      num('Con la regla del 72, ¿en cuántos años se duplica al 4 %?', 18, '72 ÷ 4 = 18.', { unit: 'años' }),
      pick('Ana ahorra 100 € al mes de los 25 a los 35 y para. Luis, de los 35 a los 65. Los dos al 7 % anual. ¿Quién tiene más a los 65?', ['Ana, y puso un tercio', 'Luis, puso el triple', 'Empatan'], 'Ana puso 12 000 € y Luis 36 000 €. A los 65, Ana tiene unos 126 000 y Luis unos 113 000. El tiempo pesa más que la cantidad.', { h: 'El dinero de Ana sigue creciendo solo durante 30 años.' }),
      info('La fórmula: **final = inicial × (1 + r)ᵗ**\n\nEl tiempo está en el exponente. Por eso empezar pronto importa tanto.\n\nLas inversiones reales no dan un porcentaje fijo: suben y bajan, y se puede perder.'),
    ], { gen: ['interest'] }),
    L('inflacion', 'El dinero que se derrite', 'Inflación', [
      num('Algo cuesta 100 € y los precios suben un 3 % al año. ¿Cuánto costará en 10 años? (redondea)', 134, '100 × 1,03¹⁰ ≈ 134 €.', { unit: '€', tol: 2, h: 'Es interés compuesto, pero en tu contra.' }),
      pick('Tu cuenta da un 2 % y la inflación es del 3 %. ¿Qué te pasa?', ['Tienes más euros, pero compras menos', 'Ganas un 2 %', 'Ganas un 5 %'], 'Lo que importa es el interés **real**: aproximadamente 2 − 3 = −1 %.'),
      slide('Mira qué podrán comprar 1000 € guardados en un cajón. ¿Con qué inflación pierden la mitad en 20 años?', { vars: [{ k: 'i', min: 0, max: 8, step: 0.5, v: 2, label: 'Inflación', unit: ' %' }], live: (v) => ['bars', { data: [['hoy', 1000, 'c2'], ['10 años', 1000 / (1 + v.i / 100) ** 10], ['20 años', 1000 / (1 + v.i / 100) ** 20]], max: 1200, h: 180 }], goal: (v) => v.i === 3.5, sol: { i: 3.5 } }, 'Hacia el 3,5 %. También sale con la regla del 72: 72 ÷ 3,5 ≈ 20 años.'),
      num('Te suben el sueldo un 2 % y los precios un 5 %. ¿Cuánto poder de compra pierdes, aproximadamente? (en %)', 3, '5 − 2 = 3 %. Con la cuenta exacta, 2,9 %.', { unit: '%', tol: 0.2 }),
    ])),
  U('Decidir',
    L('deuda', 'Cuando el interés va en contra', 'Deudas', [
      num('Una tarjeta cobra un 24 % anual. ¿En cuántos años se duplica lo que debes si no pagas nada?', 3, '72 ÷ 24 = 3.', { unit: 'años' }),
      slide('Debes 1000 € al 2 % mensual. Busca la cuota mínima con la que la deuda baja en vez de subir.', { vars: [{ k: 'q', min: 0, max: 100, step: 5, v: 10, label: 'Cuota', unit: ' €/mes' }], live: (v) => ['plane', { x: [0, 24], y: [0, 1700], sx: 6, sy: 500, h: 210, xl: 'meses', yl: '€', fns: [{ f: (t) => 1000 * 1.02 ** t - v.q * ((1.02 ** t - 1) / 0.02) }] }], goal: (v) => v.q === 25, sol: { q: 25 } }, 'El interés del primer mes son 20 €. Pagando justo 20 no bajas nunca; con 25 empiezas a salir, aunque muy despacio.', { h: '¿Cuánto interés se genera en un mes?' }),
      order('¿En qué orden conviene pagar para gastar menos en intereses?', ['Tarjeta al 22 %', 'Préstamo personal al 9 %', 'Hipoteca al 3 %'], 'Primero la más cara. A veces se empieza por la más pequeña para motivarse: cuesta algo más, pero a mucha gente le funciona.'),
      pick('Un móvil: 600 € hoy o 24 cuotas de 29 €. ¿Cuánto pagas de más?', ['96 €', '0 €', '29 €', '196 €'], '24 × 29 = 696. La cuota pequeña distrae del total.'),
      multi('¿Qué mirarías antes de firmar un préstamo?', ['La TAE', 'El total que vas a devolver', 'Las comisiones'], ['El color de la tarjeta'], 'La TAE junta intereses y comisiones, así que sirve para comparar.'),
    ]),
    L('riesgo', 'No todos los huevos en la misma cesta', 'Riesgo y diversificación', [
      num('Una inversión pierde un 50 %. ¿Cuánto tiene que subir para volver al principio? (en %)', 100, 'De 100 a 50. Para volver a 100 hay que duplicar: +100 %. Las pérdidas pesan más que las ganancias.', { unit: '%', h: 'Prueba con 100 €.' }),
      pick('¿Qué grupo reparte mejor el riesgo?', ['200 empresas de muchos países y sectores', '10 bancos del mismo país', 'La empresa en la que trabajas'], 'Diversificar funciona si las cosas no caen todas a la vez. Y si tu empresa va mal, no quieres perder el sueldo y el ahorro a la vez.'),
      sort('¿Señal de alarma?', ['Alarma', 'Normal'], [['«Rentabilidad garantizada del 5 % al mes»', 0], ['«Puedes perder parte de lo invertido»', 1], ['«Decídelo hoy o te quedas fuera»', 0], ['Comisiones explicadas por escrito', 1]], 'Un 5 % mensual son casi un 80 % al año. Quien pudiera garantizarlo no necesitaría tu dinero.'),
      num('Un fondo cobra un 2 % anual y otro un 0,2 %. Con 10 000 € que rinden un 6 % antes de comisiones, ¿cuántos miles de euros de diferencia hay en 30 años? (redondea)', 22, 'Al 5,8 %: unos 54 300 €. Al 4 %: unos 32 400 €. Una comisión pequeña también es interés compuesto.', { unit: 'mil €', tol: 1.5, h: 'Compara 10 000 × 1,058³⁰ con 10 000 × 1,04³⁰.' }),
    ])),
);

export const mente = course(
  { id: 'mente', area: 'vida', level: 0, icon: 'eye', name: 'Trampas de la mente', desc: 'Atajos que usa tu cabeza y cómo se cuelan los errores.' },
  U('Atajos',
    L('sistema', 'Rápido y lento', 'Dos maneras de pensar', [
      num('Un bate y una pelota cuestan 1,10 €. El bate cuesta 1 € más que la pelota. ¿Cuántos céntimos cuesta la pelota?', 5, 'Si costara 10, el bate valdría 1,10 y juntos 1,20. Son 5 y 105. La respuesta rápida, 10, se cuela sola.', { unit: 'cént.', fb: (n) => (n === 10 ? 'Es lo primero que se le ocurre a casi todo el mundo. Compruébalo: ¿cuánto costaría el bate?' : ''), h: 'Comprueba tu respuesta sumando las dos cosas.' }),
      num('5 máquinas hacen 5 piezas en 5 minutos. ¿Cuántos minutos tardan 100 máquinas en hacer 100 piezas?', 5, 'Cada máquina tarda 5 minutos en hacer una pieza, sean cuantas sean.', { unit: 'min', h: '¿Cuánto tarda una sola máquina en hacer una pieza?' }),
      info('El psicólogo Daniel Kahneman los llamó **sistema 1** (rápido, automático) y **sistema 2** (lento, con esfuerzo).\n\nEl rápido acierta casi siempre. El truco es notar cuándo toca parar.'),
      sort('¿Qué sistema usas?', ['Rápido', 'Lento'], [['Reconocer una cara', 0], ['17 × 24', 1], ['Frenar ante un balón', 0], ['Comparar dos hipotecas', 1]], 'Con práctica, cosas lentas se vuelven rápidas: así leíste esta frase.'),
    ]),
    L('anclas', 'El primer número manda', 'Anclaje y marcos', [
      pick('Una camisa «antes 80 €, ahora 40 €» parece mejor compra que la misma a 40 €. ¿Por qué?', ['El 80 hace de ancla', 'Porque es de mejor calidad', 'Porque es más barata'], 'Juzgamos por comparación con el primer número que vemos, aunque no signifique nada.'),
      pick('Un yogur «90 % sin grasa» y otro «10 % de grasa». ¿Cuál es más sano?', ['Son iguales', 'El primero', 'El segundo'], 'Es el efecto marco: la misma información, contada de otra forma, cambia lo que elegimos.'),
      pick('Un cine vende palomitas pequeñas a 3 €, medianas a 6,50 € y grandes a 7 €. ¿Para qué sirve la mediana?', ['Para que la grande parezca una ganga', 'Para quien tiene hambre media', 'Para nada'], 'Es un señuelo: casi nadie la compra, pero empuja hacia la grande.', { h: '¿Quién elegiría la mediana, por solo 50 céntimos menos?' }),
      pick('Vas a vender algo de segunda mano. ¿Qué te conviene?', ['Decir tú el primer precio, si conoces el mercado', 'Esperar a que ofrezcan', 'Decir que no tienes prisa'], 'Quien pone el ancla mueve la negociación. Si no conoces el valor, primero infórmate.'),
    ])),
  U('Sesgos',
    L('confirmacion', 'Ver lo que esperas', 'Sesgo de confirmación', [
      pick('Regla secreta: 2, 4, 6 la cumple. Crees que es «números pares seguidos». ¿Qué trío te enseña más?', ['1, 2, 3', '8, 10, 12', '20, 22, 24'], 'Los otros solo confirman lo que ya crees. La regla real era «cualquier trío que suba», y solo lo descubres intentando **romper** tu idea.', { h: '¿Qué prueba podría demostrar que te equivocas?' }),
      pick('Lees un horóscopo y «acierta». ¿Qué pasa?', ['Es tan general que vale para cualquiera, y recuerdas los aciertos', 'Los astros influyen', 'Es una coincidencia rarísima'], 'Efecto Forer: en su experimento, los estudiantes puntuaron con 4,3 sobre 5 una descripción «personal» que era la misma para todos.'),
      match('Une cada sesgo con su ejemplo.', [['Coste hundido', '«Ya he pagado la entrada, así que me trago la película»'], ['Disponibilidad', 'Temer al avión tras ver un accidente en las noticias'], ['Exceso de confianza', 'Casi todos creen conducir mejor que la media'], ['Efecto rebaño', 'Entrar en el restaurante que está lleno']], 'Tener un nombre para cada uno ayuda a cazarlos a tiempo.'),
      pick('Llevas una hora de una película malísima y ya la pagaste. ¿Qué cuenta para decidir si te quedas?', ['Solo si lo que queda merece tu tiempo', 'Lo que costó la entrada', 'La hora que ya has pasado'], 'Lo gastado no vuelve, hagas lo que hagas. Solo puedes elegir el futuro.'),
    ]),
    L('aprender', 'Aprender a aprender', 'Lo que funciona de verdad', [
      order('Ordena de menos a más eficaz para recordar dentro de un mes.', ['Subrayar y releer', 'Resumir con tus palabras', 'Ponerte a prueba varios días'], 'Recordar algo con esfuerzo lo fija mejor que volver a verlo. Por eso aquí hay problemas y no vídeos.', { ends: ['Menos', 'Más'] }),
      pick('Tienes 3 horas para un examen que es dentro de una semana. ¿Cómo las repartes?', ['30 minutos cada día', '3 horas la víspera', '3 horas hoy'], 'El **espaciado** gana: dejar que se olvide un poco y recuperarlo es lo que hace durar el recuerdo.'),
      slide('La curva del olvido. ¿Cuántos repasos hacen falta para recordar más del 80 % a los 30 días?', { vars: [{ k: 'n', min: 0, max: 5, v: 0, label: 'Repasos' }], live: (v) => { const at = [0, 1, 3, 7, 14, 22].slice(0, v.n + 1); const f = (t) => { let k = 0; while (k + 1 < at.length && at[k + 1] <= t) k++; const s = 3.2 * 2.2 ** k; return 100 * Math.exp(-(t - at[k]) / s); }; return ['plane', { x: [0, 30], y: [0, 105], sx: 5, sy: 25, h: 210, xl: 'días', yl: '% que recuerdas', fns: [{ f }] }]; }, goal: (v) => v.n >= 4, sol: { n: 4 } }, 'Cada repaso hace que el olvido vaya más despacio, así que se pueden ir separando. (La curva es un modelo simplificado.) El repaso de esta app funciona así.', { h: 'Mira dónde acaba la línea en el día 30.' }),
      pick('Fallas una pregunta y luego ves la explicación. ¿Has perdido el tiempo?', ['No: intentarlo antes hace que la explicación cale más', 'Sí, mejor leerla directamente'], 'Se llama efecto de pretest. Fallar primero prepara el terreno, siempre que después veas la solución.'),
      multi('¿Qué ayuda a mantener un hábito?', ['Hacerlo pequeño', 'Atarlo a algo que ya haces', 'Ver tu progreso'], ['Esperar a tener ganas'], 'Un día suelto que falla no rompe nada. Lo que cuenta es volver al siguiente.'),
    ])),
);

export default [dinero, mente];
