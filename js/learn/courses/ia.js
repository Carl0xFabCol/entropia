import { info, pick, multi, num, slide, order, match, sort, sim, L, U, course } from '../dsl.js';
import { fmt } from '../figures.js';

const APPLES = [[1.5, 7.5], [2.5, 8.5], [3, 6.5], [4.5, 8.7], [2, 5.5]];
const PEARS = [[6, 2], [7.5, 3.5], [8.5, 5], [5.5, 1.2], [8.8, 2.4]];
const misses = (m, n) => APPLES.filter(([x, y]) => y <= m * x + n).length + PEARS.filter(([x, y]) => y >= m * x + n).length;
const softmax = (z, t) => { const e = z.map((x) => Math.exp(x / t)); const s = e.reduce((a, b) => a + b, 0); return e.map((x) => (x / s) * 100); };

export const redes = course(
  { id: 'redes', area: 'ia', level: 2, icon: 'net', name: 'Redes neuronales', desc: 'Ajusta pesos con tus manos hasta que la máquina aprenda.' },
  U('Una neurona',
    L('neurona', 'Sumar y decidir', 'Pesos y sesgo', [
      num('Una neurona multiplica cada entrada por su peso y lo suma todo. ¿Cuánto da?', 5, '2 × 1 + 1 × 3 = 5. Como es mayor que 0, se activa.', { fig: ['draw', { h: 120, els: [['circle', 40, 30, 18, 's', 'l'], ['circle', 40, 90, 18, 's', 'l'], ['circle', 220, 60, 30, 'soft', 'c'], ['line', 60, 32, 190, 56, 'c', 3], ['line', 60, 88, 190, 64, 'c', 5], ['text', 40, 30, '2'], ['text', 40, 90, '1'], ['text', 120, 30, '× 1', 'm'], ['text', 120, 94, '× 3', 'm'], ['text', 220, 60, '?']] }] }),
      slide('Esta neurona decide si vas a la playa. Haz que diga «No» aunque haga sol (1) cuando hay viento (1).', { vars: [{ k: 'a', min: -3, max: 3, step: 0.5, v: 2, label: 'Peso del sol' }, { k: 'b', min: -3, max: 3, step: 0.5, v: 0, label: 'Peso del viento' }], live: (v) => ['neuron', { x: [1, 1], w: [v.a, v.b], b: 0 }], goal: (v) => v.a > 0 && v.a + v.b <= 0, sol: { a: 2, b: -3 }, out: (v) => `Solo sol: ${v.a > 0 ? 'Sí' : 'No'} · sol y viento: ${v.a + v.b > 0 ? 'Sí' : 'No'}` }, 'El sol suma y el viento resta más. Un peso negativo es una razón en contra.', { h: 'Con solo sol tiene que seguir diciendo «Sí».' }),
      slide('El sesgo es lo que cuesta convencerla. Ajústalo para que solo se active si las dos entradas están a 1.', { vars: [{ k: 'b', min: -3, max: 1, step: 0.5, v: 0, label: 'Sesgo' }], live: (v) => ['neuron', { x: [1, 1], w: [1, 1], b: v.b }], goal: (v) => 1 + v.b <= 0 && 2 + v.b > 0, sol: { b: -1.5 }, out: (v) => `Una entrada: ${1 + v.b > 0 ? 'Sí' : 'No'} · las dos: ${2 + v.b > 0 ? 'Sí' : 'No'}` }, 'Con sesgo entre −1 y −2, una sola no basta. Acabas de construir una puerta lógica Y.'),
      slide('Separa manzanas (arriba) de peras (abajo) con una recta.', { vars: [{ k: 'm', min: -2, max: 3, step: 0.25, v: -1, label: 'Inclinación' }, { k: 'n', min: -4, max: 10, step: 0.5, v: 9, label: 'Altura' }], live: (v) => ['classes', { a: APPLES, b: PEARS, m: v.m, n: v.n }], goal: (v) => misses(v.m, v.n) === 0, sol: { m: 1, n: 0 }, out: (v) => `Mal clasificadas: **${misses(v.m, v.n)}**` }, 'Eso es exactamente lo que hace una neurona: trazar una frontera. Cambiar pesos la gira; cambiar el sesgo la mueve.'),
      pick('¿Qué no puede hacer una sola neurona?', ['Separar grupos que no se dividen con una recta', 'Sumar', 'Usar tres entradas'], 'El caso famoso es la O exclusiva. La solución: juntar varias neuronas en capas.', { fig: ['classes', { a: [[2, 2], [8, 8]], b: [[2, 8], [8, 2]] }] }),
    ]),
    L('capas', 'Neuronas en equipo', 'Capas', [
      num('¿Cuántas conexiones hay entre una capa de 3 y otra de 4?', 12, 'Cada una con todas: 3 × 4. Y cada conexión es un peso que ajustar.', { fig: ['net', { layers: [3, 4] }] }),
      num('¿Cuántos pesos tiene esta red entera? (sin sesgos)', 20, '3 × 4 + 4 × 2 = 12 + 8.', { fig: ['net', { layers: [3, 4, 2] }] }),
      info('Cada capa combina lo que vio la anterior.\n\nEn una red que mira fotos: la primera detecta **bordes**, la siguiente **formas**, y otra más adelante **ojos o ruedas**. Nadie se lo programa: lo encuentra al entrenar.', ['net', { layers: [4, 5, 4, 2], hl: [1] }]),
      order('Ordena de lo que detecta la primera capa a la última.', ['Bordes y manchas', 'Texturas y curvas', 'Ojos y orejas', 'Un gato'], 'De lo simple a lo complejo, apilando.'),
      pick('Una red lee cifras escritas a mano en imágenes de 28 × 28. ¿Cuántas entradas y salidas tiene?', ['784 y 10', '28 y 28', '784 y 1', '56 y 10'], 'Un número por píxel (28 × 28 = 784) y una salida por cada cifra, del 0 al 9.'),
    ])),
  U('Aprender',
    L('descenso', 'Bajar la montaña con niebla', 'Descenso de gradiente', [
      info('Aprender es **reducir el error**.\n\nImagina el error como un paisaje. No ves el valle, pero notas la inclinación bajo tus pies: da un paso cuesta abajo y repite.'),
      sim('Da varios pasos. Luego prueba con un paso muy pequeño y otro enorme.', 'descent', 6),
      pick('¿Qué pasa si el paso es demasiado grande?', ['Salta de un lado a otro y puede alejarse', 'Llega antes, siempre', 'No se mueve'], 'Al tamaño del paso se le llama *tasa de aprendizaje*. Elegirla bien es la mitad del oficio.'),
      num('El error es (peso − 3)². Si el peso vale 5, ¿cuál es el error?', 4, '(5 − 3)² = 4. El mínimo está en 3.'),
      pick('Con el peso en 5 y el mínimo en 3, ¿hacia dónde hay que moverlo?', ['Hacia abajo, a menos de 5', 'Hacia arriba', 'Da igual'], 'La pendiente ahí es positiva: 2 × (5 − 3) = 4. Se avanza en sentido contrario a la pendiente.'),
      order('Ordena una vuelta de entrenamiento.', ['Pasar un ejemplo por la red', 'Medir el error', 'Calcular cómo influye cada peso', 'Mover un poco cada peso'], 'Se repite millones de veces. El tercer paso se llama retropropagación.'),
    ]),
    L('memorizar', 'Aprender no es memorizar', 'Sobreajuste', [
      pick('¿Qué curva predecirá mejor un punto nuevo?', [{ fig: ['plane', { x: [0, 10], y: [0, 10], h: 170, w: 230, noNums: true, pts: [[1, 2], [3, 3.2], [5, 5.6], [7, 6.4], [9, 8.8]].map(([x, y]) => ({ x, y, c: 'c2', r: 5 })), fns: [{ f: (x) => 0.85 * x + 0.95 }] }], t: 'Sencilla' }, { fig: ['plane', { x: [0, 10], y: [0, 10], h: 170, w: 230, noNums: true, pts: [[1, 2], [3, 3.2], [5, 5.6], [7, 6.4], [9, 8.8]].map(([x, y]) => ({ x, y, c: 'c2', r: 5 })), fns: [{ f: (x) => { const P = [[1, 2], [3, 3.2], [5, 5.6], [7, 6.4], [9, 8.8]]; return P.reduce((s, [a, b], i) => s + b * P.reduce((p, [c], j) => (i === j ? p : (p * (x - c)) / (a - c)), 1), 0) + 2.6 * Math.sin(Math.PI * (x - 1) / 2); } }] }], t: 'Pasa por todos' }], 'La segunda se aprendió hasta el ruido. A eso se le llama **sobreajuste**.', { h: 'Imagina un punto nuevo entre dos de los que ves.' }),
      pick('¿Cómo sabes si un modelo ha entendido o ha memorizado?', ['Probándolo con datos que no ha visto', 'Mirando si acierta los del entrenamiento', 'Preguntándoselo'], 'Como en un examen: si las preguntas son las mismas del libro, no mides comprensión.'),
      sort('Con datos de entrenamiento y de prueba, ¿qué diagnóstico es?', ['Sobreajuste', 'Le falta aprender', 'Va bien'], [['99 % entrenando, 60 % en prueba', 0], ['55 % entrenando, 54 % en prueba', 1], ['93 % entrenando, 91 % en prueba', 2]], 'La distancia entre los dos números es la señal.'),
      multi('¿Qué ayuda contra el sobreajuste?', ['Más datos variados', 'Un modelo más simple', 'Parar a tiempo'], ['Repetir los mismos ejemplos más veces'], 'Todo lo que obliga a quedarse con el patrón y no con la anécdota.'),
      pick('Una red distingue lobos de perros con un 95 % de acierto, pero solo mira si hay nieve. ¿Dónde está el problema?', ['En los datos: los lobos salían siempre en la nieve', 'En que tiene pocas capas', 'En que no hay problema'], 'Aprende el atajo más fácil que funcione en tus datos. Pasó de verdad en un estudio conocido de 2016, preparado a propósito para enseñarlo.'),
    ])),
);

export const chatbots = course(
  { id: 'chatbots', area: 'ia', level: 1, icon: 'chat', name: 'Cómo piensa un chatbot', desc: 'Qué hay detrás de una IA que escribe, y cuándo no creerla.' },
  U('Escribir palabra a palabra',
    L('siguiente', 'La palabra siguiente', 'Predecir texto', [
      sim('Este modelo de juguete solo ha leído siete frases. Hazle escribir unas cuantas.', 'bigram', 6),
      pick('¿Cómo elige cada palabra?', ['Mira cuáles suelen ir después de la anterior', 'Busca la frase en internet', 'Entiende lo que dice'], 'Cuenta qué siguió a qué en los textos que leyó y sortea según esas cuentas.'),
      info('Un modelo como Claude, GPT o Gemini hace lo mismo en esencia: **predecir lo que sigue**.\n\nPero mira miles de palabras hacia atrás, no una, y tiene miles de millones de pesos ajustados con enormes cantidades de texto.'),
      num('Los modelos no leen palabras, sino trozos llamados *tokens*. En español, un token son unas 3 letras. ¿Cuántos tokens tiene, más o menos, un texto de 600 letras?', 200, '600 ÷ 3 = 200. Lo que pagas al usar una IA se cuenta en tokens.', { unit: 'tokens', tol: 10 }),
      pick('¿Por qué a veces fallan contando las letras de una palabra?', ['Ven trozos, no letras sueltas', 'No saben contar', 'Por pereza'], 'Si «fresa» le llega como «fre» + «sa», las letras no están a la vista.'),
    ]),
    L('temperatura', 'Más o menos atrevido', 'Temperatura', [
      slide('«El cielo es…». Sube y baja la temperatura hasta que «azul» tenga menos del 50 %.', { vars: [{ k: 't', min: 0.2, max: 3, step: 0.1, v: 0.6, label: 'Temperatura' }], live: (v) => { const p = softmax([3, 1.8, 1.2, 0.3], v.t); return ['bars', { data: [['azul', p[0]], ['gris', p[1]], ['inmenso', p[2]], ['queso', p[3], 'c2']], max: 110, unit: ' %', h: 180 }]; }, goal: (v) => softmax([3, 1.8, 1.2, 0.3], v.t)[0] < 50, sol: { t: 2 } }, 'Con más temperatura el reparto se iguala: más variedad, más riesgo de disparate. Es la misma temperatura, y la misma fórmula, que la de la física.'),
      sort('¿Qué temperatura pondrías?', ['Baja', 'Alta'], [['Extraer datos de una factura', 0], ['Ideas para el nombre de un bar', 1], ['Traducir un contrato', 0], ['Escribir un poema raro', 1]], 'Baja cuando hay una respuesta correcta; alta cuando buscas variedad.'),
      pick('Con temperatura casi 0, ¿qué hace el modelo?', ['Elegir siempre lo más probable', 'No responder', 'Responder al azar'], 'Es casi siempre igual, y a menudo más soso.'),
      pick('Si preguntas dos veces lo mismo y responde distinto, ¿qué ha pasado?', ['Hay un sorteo en cada palabra', 'Ha aprendido entre medias', 'Se ha equivocado'], 'El modelo no ha cambiado: ha salido otra bola del bombo.'),
    ])),
  U('Usarlo con cabeza',
    L('alucinar', 'Suena bien, pero ¿es verdad?', 'Alucinaciones', [
      pick('Le pides la biografía de alguien poco conocido y da fechas exactas. ¿Qué haces?', ['Comprobarlo en otra fuente', 'Fiarte, porque son muy concretas', 'Preguntarle si está seguro'], 'Está hecho para sonar plausible. Una fecha inventada suena igual de bien que una real.', { fb: { 2: 'Puede responder que sí con la misma seguridad. Hace falta una fuente de fuera.' } }),
      sort('¿Cuánto riesgo de que invente?', ['Bajo', 'Alto'], [['Resumir un texto que le pegas', 0], ['Citar la página exacta de un libro', 1], ['Explicar qué es una fracción', 0], ['Noticias de esta mañana, sin buscar', 1]], 'Cuanto más dependa de un dato concreto que no tiene delante, más riesgo.'),
      multi('¿Qué reduce las invenciones?', ['Darle el documento con los datos', 'Pedirle que diga cuándo no lo sabe', 'Dejarle buscar y citar fuentes'], ['Escribir en mayúsculas'], 'La idea es que lea en vez de recordar.'),
      pick('¿Qué sabe el modelo de lo que pasó ayer?', ['Nada, salvo que busque o se lo cuentes', 'Todo', 'Lo que salió en las noticias'], 'Su entrenamiento acaba en una fecha. Después no aprende solo.'),
    ]),
    L('pedir', 'Pedir bien', 'Escribir buenas instrucciones', [
      order('Ordena de peor a mejor petición.', ['Hazme un texto', 'Hazme un texto sobre mi bar', 'Escribe 3 frases para Instagram de mi bar de tapas', 'Escribe 3 frases para Instagram de mi bar de tapas en Cádiz, tono cercano, sin emojis; aquí tienes un ejemplo que me gustó'], 'Contexto, formato, tono y un ejemplo. Lo mismo que le contarías a una persona nueva.', { ends: ['Peor', 'Mejor'] }),
      pick('Quieres **aprender** a resolver ecuaciones. ¿Qué le pides?', ['Que te haga preguntas y te deje intentarlo', 'La solución de cada ejercicio', 'Un resumen de 10 páginas'], 'Si hace el esfuerzo por ti, aprende él. Por eso el tutor de esta app no te da la respuesta.'),
      match('Une cada técnica con su efecto.', [['Pedir que razone paso a paso', 'Menos errores en problemas largos'], ['Dar dos o tres ejemplos', 'Copia el formato que quieres'], ['Decir para quién es', 'Ajusta el nivel'], ['Partir la tarea en trozos', 'Puedes revisar cada parte']], 'Ninguna es un truco mágico: todas dan información que faltaba.'),
      pick('¿Qué no deberías pegar en un chatbot cualquiera?', ['Datos médicos de otra persona', 'Una receta de cocina', 'Un poema tuyo'], 'Lo que escribes viaja a un servidor. Con datos ajenos o secretos, mejor no, o quita antes lo que identifique a alguien.'),
    ])),
);

export default [redes, chatbots];
