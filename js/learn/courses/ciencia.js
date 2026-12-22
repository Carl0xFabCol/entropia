import { info, pick, multi, num, slide, order, match, sort, cells, sim, game, L, U, course } from '../dsl.js';
import { fmt } from '../figures.js';

export const entropia = course(
  { id: 'entropia', area: 'ciencia', level: 1, icon: 'flame', name: 'Entropía', desc: 'Por qué el café se enfría, el tiempo avanza y los datos se comprimen.', star: true },
  U('Contar maneras',
    L('desorden', 'Más formas de estar así', 'Microestados', [
      sim('Todas las partículas están a la izquierda. Quita la pared y espera unos segundos.', 'gas'),
      pick('¿Por qué no vuelven solas todas a la izquierda?', ['Podrían, pero es increíblemente improbable', 'Una fuerza las reparte', 'Está prohibido por las leyes del movimiento'], 'Ninguna partícula sabe dónde están las demás. Hay muchísimas más formas de estar repartidas que de estar juntas.'),
      num('Con 4 partículas, ¿de cuántas formas pueden colocarse entre izquierda y derecha?', 16, 'Cada una tiene 2 opciones: 2 × 2 × 2 × 2 = 16.', { h: 'Cada partícula elige lado por su cuenta.' }),
      num('De esas 16, ¿en cuántas hay 2 a cada lado?', 6, 'Hay 6 formas de elegir qué dos van a la izquierda. Con las 4 juntas a la izquierda solo hay una.', { fig: ['hist', { vals: [1, 4, 6, 4, 1], labels: ['0', '1', '2', '3', '4'], hl: [2] }], h: 'Elige 2 de entre A, B, C y D: AB, AC…' }),
      slide('Aumenta las partículas. ¿Cuándo es menos de 1 entre 1000 encontrarlas todas a la izquierda?', { vars: [{ k: 'n', min: 1, max: 20, v: 4, label: 'Partículas' }], live: (v) => ['gas', { n: v.n, left: v.n }], goal: (v) => v.n === 10, sol: { n: 10 }, out: (v) => `1 entre **${fmt(2 ** v.n)}**` }, '2¹⁰ = 1024. En una habitación hay unas 10²⁷ moléculas: que el aire se vaya solo a una esquina no va a pasar.'),
      info('**La entropía cuenta maneras**: de cuántas formas distintas se puede ver algo igual por fuera.\n\nLos sistemas acaban en lo que tiene más maneras, simplemente porque hay más.'),
    ]),
    L('flecha', 'La flecha del tiempo', 'Segunda ley', [
      sort('Si vieras el vídeo al revés, ¿lo notarías?', ['Sí', 'No'], [['Un huevo que se rompe', 0], ['Leche mezclándose con café', 0], ['Una bola de billar que choca con otra', 1], ['Un péndulo sin rozamiento', 1]], 'Las leyes del movimiento funcionan igual en los dos sentidos. Lo que nos da la dirección del tiempo es que la entropía crece.'),
      pick('Dejas un café caliente en la mesa. ¿Qué ocurre?', ['El calor se reparte entre el café y el aire', 'El café absorbe el frío', 'El calor desaparece'], 'La energía no se pierde: se reparte entre muchísimas más moléculas. Repartida hay más maneras.', { fig: ['gas', { n: 40, left: 20, hot: 1 }] }),
      pick('Un frigorífico enfría su interior. ¿Rompe la segunda ley?', ['No: calienta la cocina más de lo que enfría dentro', 'Sí', 'Solo cuando está apagado'], 'La entropía puede bajar en un sitio si sube más en otro. Por eso la parte de atrás está caliente.', { h: 'Toca la parte de atrás de una nevera encendida.' }),
      pick('Los seres vivos son muy ordenados. ¿Cómo es posible?', ['Usan energía y sueltan calor: aumentan la entropía de fuera', 'La vida no cumple la segunda ley', 'Solo parecen ordenados'], 'Comes energía concentrada y la devuelves dispersa, como calor. El Sol paga la factura de toda la vida en la Tierra.'),
      order('Ordena de menor a mayor entropía.', ['Hielo', 'Agua líquida', 'Vapor de agua'], 'En el hielo cada molécula tiene su sitio. En el vapor puede estar en cualquier parte: muchas más maneras.', { ends: ['Menor', 'Mayor'] }),
      pick('Ordenar tu cuarto, ¿va contra la segunda ley?', ['No: tu cuerpo gasta energía y calienta el aire', 'Sí, es un milagro doméstico'], 'Mantener algo en orden cuesta energía, siempre. Lo que no se cuida, se dispersa. **Tú decides de qué color**.'),
    ])),
  U('Entropía e información',
    L('sorpresa', 'Medir la sorpresa', 'Bits de información', [
      num('Pienso un número del 1 al 8. ¿Cuántas preguntas de sí o no necesitas como mucho, preguntando bien?', 3, 'Cada pregunta parte en dos: 8 → 4 → 2 → 1. Eso son 3 **bits** de información.', { h: '¿Es mayor que 4?' }),
      order('Ordena de menos a más informativo.', ['Mañana saldrá el sol', 'Mañana lloverá', 'Mañana lloverá en el desierto de Atacama'], 'Cuanto más improbable, más sorprende y más información lleva.', { ends: ['Menos', 'Más'] }),
      num('¿Cuántos bits de información da el resultado de una moneda justa?', 1, 'Dos opciones iguales: una sola pregunta de sí o no.'),
      slide('Una moneda trucada. ¿Con qué probabilidad de cara es más impredecible?', { vars: [{ k: 'p', min: 1, max: 99, v: 90, label: 'Cara', unit: ' %' }], live: (v) => { const H = (x) => { const p = x / 100; return p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)); }; return ['plane', { x: [0, 100], y: [0, 1.1], sx: 25, sy: 0.5, h: 200, xl: '% de cara', yl: 'bits', fns: [{ f: H }], pts: [{ x: v.p, y: H(v.p), c: 'c2' }] }]; }, goal: (v) => v.p === 50, sol: { p: 50 }, out: (v) => { const p = v.p / 100; return `**${fmt(-(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)))}** bits por tirada`; } }, 'Al 50 % no puedes anticipar nada: 1 bit. Al 90 %, solo 0,47: casi siempre sabes lo que va a salir.'),
      info('Claude Shannon llamó **entropía** a la sorpresa media de un mensaje, en 1948. La fórmula es la misma que la de los gases.\n\nEs también el mínimo de bits a los que se puede comprimir algo.'),
      pick('¿Qué mensaje tiene más entropía?', ['x7Qp2LmZ', 'aaaaaaaa', 'abababab'], 'En el primero no puedes adivinar la letra siguiente. Por eso también es mejor contraseña.'),
    ]),
    L('pesadas', 'Exprimir cada pregunta', 'Información en la práctica', [
      num('Una balanza da tres resultados: izquierda, derecha o igual. ¿Entre cuántas monedas puedes hallar la falsa con 2 pesadas?', 9, 'Cada pesada multiplica por 3 lo que puedes distinguir: 3 × 3 = 9.', { h: 'Con preguntas de sí o no sería 2 × 2.' }),
      game('Demuéstralo: 9 monedas, 2 pesadas.', 'moneda', { cfg: { n: 9, w: 2, bad: 6 }, h: 'Que los tres resultados sean igual de probables: 3, 3 y 3 fuera.', why: 'Una pesada de 4 contra 4 desperdicia información: el resultado «igual» casi nunca sale.' }),
      pick('Juegas a «¿Quién es quién?» con 24 caras. ¿Qué primera pregunta es mejor?', ['Una que cumplan 12 caras', 'Una que cumpla una sola cara', 'Una que cumplan 22'], 'La mitad y la mitad: 1 bit completo. Preguntar por una cara concreta casi siempre recibe un «no» que apenas informa.'),
      num('En español la letra que sigue a la «q» es casi siempre la misma. ¿Cuánta información aporta esa «u»? (en bits, redondea)', 0, 'Si ya la esperabas, no te dice nada. Por eso se puede escribir «q» en un móvil y se entiende.'),
    ])),
);

export const movimiento = course(
  { id: 'movimiento', area: 'ciencia', level: 1, icon: 'rocket', name: 'Movimiento y fuerzas', desc: 'Empuja, lanza y frena: las reglas de todo lo que se mueve.' },
  U('Moverse',
    L('velocidad', 'Rápido y más rápido', 'Velocidad y aceleración', [
      num('Un tren sale a 80 km/h y otro, desde 300 km, va hacia él a 120 km/h. ¿En cuántas horas se cruzan?', 1.5, 'Se acercan a 200 km/h: 300 ÷ 200 = 1,5 h.', { unit: 'h', h: '¿Cuántos kilómetros se acercan entre los dos cada hora?' }),
      num('Vas a 60 km/h la mitad del camino y a 30 km/h la otra mitad. Son 60 km. ¿Cuál es tu velocidad media?', 40, 'Tardas 0,5 h y 1 h: 60 km en 1,5 h son 40 km/h. No es 45 porque pasas más tiempo yendo despacio.', { unit: 'km/h', h: 'Calcula cuánto tardas en cada mitad.' }),
      info('La **aceleración** es cuánto cambia la velocidad cada segundo.\n\nAl caer, en la Tierra ganas unos **10 m/s cada segundo** (9,8 exactamente).', ['bars', { data: [['1 s', 10], ['2 s', 20], ['3 s', 30], ['4 s', 40]], unit: ' m/s', h: 160 }]),
      num('Sueltas una piedra en un pozo y tarda 3 segundos. ¿Cuántos metros tiene? (usa 10 m/s²)', 45, 'Llega a 30 m/s, así que de media fue a 15: 15 × 3 = 45 m.', { unit: 'm', h: 'Empieza a 0 y acaba a 30 m/s. ¿Cuál es la velocidad media?' }),
      pick('Sin aire, ¿qué cae antes: una pluma o un martillo?', ['Caen a la vez', 'El martillo', 'La pluma'], 'El martillo pesa más, pero también cuesta más moverlo, justo en la misma proporción. Lo probaron en la Luna en 1971, en el Apolo 15.'),
    ]),
    L('fuerzas', 'Empujar', 'Las leyes de Newton', [
      pick('Una caja se mueve a velocidad constante. ¿Qué fuerza total actúa sobre ella?', ['Ninguna: están equilibradas', 'Una hacia delante', 'Una hacia atrás'], 'Las fuerzas no hacen falta para moverse, sino para **cambiar** el movimiento.', { fig: ['forces', { l: 30, r: 30, label: 'v →' }] }),
      num('¿Cuál es la fuerza total sobre la caja?', 20, '50 − 30 = 20 N hacia la derecha.', { unit: 'N', fig: ['forces', { l: 30, r: 50 }] }),
      slide('La caja tiene 5 kg. Ajusta el empuje para que acelere a 4 m/s², con un rozamiento de 10 N.', { vars: [{ k: 'f', min: 0, max: 50, step: 5, v: 10, label: 'Empuje', unit: ' N' }], live: (v) => ['forces', { l: 10, r: v.f, label: '5 kg' }], goal: (v) => v.f === 30, sol: { f: 30 }, out: (v) => `Fuerza total ${v.f - 10} N · acelera a **${fmt((v.f - 10) / 5)} m/s²**` }, 'Fuerza = masa × aceleración: 5 × 4 = 20 N. Más los 10 del rozamiento, 30.'),
      pick('Empujas una pared con 100 N. ¿Qué hace la pared?', ['Te empuja a ti con 100 N', 'Nada, porque no se mueve', 'Te empuja con menos'], 'Toda acción tiene una reacción igual y contraria. Si llevaras patines, saldrías hacia atrás.'),
      pick('En un ascensor que arranca hacia arriba, una báscula marca…', ['Más de lo normal', 'Lo normal', 'Menos de lo normal'], 'El suelo tiene que sostenerte **y** además acelerarte. Cuando sube a velocidad constante vuelve a marcar lo de siempre.'),
      sort('¿Qué ley explica cada cosa?', ['Inercia', 'F = m·a', 'Acción y reacción'], [['Sales hacia delante al frenar el autobús', 0], ['Un carrito vacío acelera más que uno lleno', 1], ['Un cohete en el vacío', 2], ['Quitar el mantel sin tirar los platos', 0]], 'El cohete no empuja el aire: expulsa gas hacia atrás y el gas lo empuja hacia delante.'),
    ]),
    L('proyectiles', 'Lanzar', 'Tiro parabólico', [
      slide('Acierta en la diana cambiando solo el ángulo.', { vars: [{ k: 'a', min: 10, max: 80, v: 70, label: 'Ángulo', unit: '°' }], live: (v) => ['shot', { v: 20, ang: v.a, target: 35, max: 50 }], goal: (v) => Math.abs((400 * Math.sin((2 * v.a * Math.PI) / 180)) / 9.8 - 35) < 1.2, sol: { a: 30 } }, 'Hay dos ángulos que valen: uno bajo (cerca de 30°) y otro alto (cerca de 60°). Suman 90°.'),
      slide('Ahora llega lo más lejos posible con la misma fuerza.', { vars: [{ k: 'a', min: 10, max: 80, v: 20, label: 'Ángulo', unit: '°' }], live: (v) => ['shot', { v: 22, ang: v.a, max: 60 }], goal: (v) => Math.abs(v.a - 45) <= 1, sol: { a: 45 }, out: (v) => `Alcance: **${fmt((484 * Math.sin((2 * v.a * Math.PI) / 180)) / 9.8, 1)} m**` }, '45° reparte lo justo entre ir hacia arriba (tiempo en el aire) y hacia delante (distancia). Con aire, el mejor ángulo es algo menor.'),
      pick('Disparas una bala en horizontal y a la vez dejas caer otra desde la misma altura. ¿Cuál toca antes el suelo?', ['Las dos a la vez', 'La que cae', 'La disparada'], 'Moverse hacia delante no cambia la caída. Los dos movimientos son independientes (sin contar el aire ni la curvatura de la Tierra).'),
      pick('¿Qué le pasa al alcance si lanzas al doble de velocidad?', ['Se multiplica por 4', 'Se duplica', 'Aumenta la mitad'], 'Va el doble de rápido y además pasa el doble de tiempo en el aire.'),
    ])),
  U('Energía',
    L('energia', 'La energía cambia de forma', 'Conservación', [
      pick('En una montaña rusa sin motor, ¿puede la segunda cima ser más alta que la primera?', ['No', 'Sí, si va muy rápido', 'Sí, si es corta'], 'La altura es energía guardada. No puedes subir a más de lo que tenías al empezar.', { fig: ['draw', { h: 130, els: [['path', 'M10 20C60 20 70 115 120 115S170 45 210 45S250 100 310 100', 'c', 4], ['circle', 14, 14, 7, 'c2'], ['text', 210, 32, '?']] }] }),
      sort('¿Qué tipo de energía tiene?', ['Movimiento', 'Guardada'], [['Un coche a 100 km/h', 0], ['Agua en lo alto de una presa', 1], ['Un arco tensado', 1], ['El viento', 0], ['Una batería cargada', 1]], 'La energía no se crea ni se destruye: pasa de una forma a otra.'),
      num('A 100 km/h un coche tiene cierta energía. ¿Por cuánto se multiplica a 200 km/h?', 4, 'La energía de movimiento depende de la velocidad al cuadrado: ½·m·v².'),
      num('Una bombilla LED de 10 W encendida 100 horas, ¿cuántos kWh gasta?', 1, '10 × 100 = 1000 Wh = 1 kWh. Un horno gasta eso en media hora.', { unit: 'kWh' }),
      pick('Un péndulo se va parando. ¿Dónde está su energía?', ['En el aire y el eje, un poco más calientes', 'Ha desaparecido', 'En la gravedad'], 'La energía sigue ahí, pero dispersa en forma de calor. Es otra vez la entropía.'),
    ])),
);

export const quimica = course(
  { id: 'quimica', area: 'ciencia', level: 1, icon: 'atom', name: 'Átomos y enlaces', desc: 'Construye átomos, ajusta reacciones y entiende la materia.' },
  U('El átomo',
    L('atomo', 'Montar un átomo', 'Protones, neutrones, electrones', [
      slide('Construye un átomo de carbono neutro: 6 protones, 6 neutrones y los electrones que hagan falta.', { vars: [{ k: 'p', min: 1, max: 10, v: 1, label: 'Protones' }, { k: 'n', min: 0, max: 10, v: 0, label: 'Neutrones' }, { k: 'e', min: 0, max: 10, v: 1, label: 'Electrones' }], live: (v) => ['atom', { ...v, name: ['', 'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne'][v.p] }], goal: (v) => v.p === 6 && v.n === 6 && v.e === 6, sol: { p: 6, n: 6, e: 6 }, out: (v) => `Carga: **${v.p - v.e > 0 ? '+' : ''}${v.p - v.e}** · masa: **${v.p + v.n}**` }, 'Es neutro cuando hay tantos electrones (−) como protones (+).'),
      pick('¿Qué número decide de qué elemento se trata?', ['El de protones', 'El de neutrones', 'El de electrones', 'La masa'], 'Con 6 protones siempre es carbono. Si cambian los neutrones, es otro isótopo; si cambian los electrones, un ion.'),
      num('El sodio tiene 11 protones y masa 23. ¿Cuántos neutrones tiene?', 12, 'Masa = protones + neutrones: 23 − 11 = 12.'),
      pick('Si un átomo fuera un estadio, ¿qué tamaño tendría el núcleo?', ['Un guisante en el centro', 'Todo el campo', 'El círculo central'], 'Casi todo es espacio vacío. Y aun así el núcleo tiene más del 99,9 % de la masa.'),
      num('Un átomo pierde 2 electrones. ¿Qué carga le queda?', 2, 'Se van dos cargas negativas, así que sobran dos positivas: +2.', { pre: '+' }),
    ]),
    L('tabla', 'La tabla con sentido', 'Capas y columnas', [
      info('Los electrones se colocan en **capas**: en la primera caben 2, en la segunda 8.\n\nLa última capa decide con quién reacciona el átomo.', ['atom', { p: 11, n: 12, name: 'Na' }]),
      num('El oxígeno tiene 8 electrones. ¿Cuántos hay en su última capa?', 6, '2 en la primera y 6 en la segunda. Le faltan 2 para llenarla.', { fig: ['atom', { p: 8, n: 8, name: 'O' }] }),
      pick('¿Por qué el helio y el neón no reaccionan casi con nada?', ['Tienen la última capa llena', 'Son muy ligeros', 'No tienen electrones'], 'No ganan nada compartiendo ni cediendo. Por eso el helio de los globos es seguro.'),
      match('Une cada familia con su costumbre.', [['Litio, sodio, potasio', 'Ceden su único electrón externo'], ['Flúor, cloro, bromo', 'Quieren un electrón más'], ['Helio, neón, argón', 'No reaccionan'], ['Hierro, cobre, oro', 'Conducen la electricidad']], 'Los elementos de la misma columna se parecen porque su última capa tiene los mismos electrones.'),
      game('Ronda rápida de símbolos.', 'elementos', { level: 1, h: 'Fe viene de ferrum, Na de natrium, K de kalium.', why: 'Reconocer unos 20 símbolos basta para leer casi cualquier fórmula.' }),
    ])),
  U('Combinarse',
    L('enlaces', 'Compartir o ceder', 'Enlaces', [
      num('El oxígeno necesita 2 electrones y cada hidrógeno puede compartir 1. ¿Cuántos hidrógenos se unen a un oxígeno?', 2, 'Por eso el agua es H₂O.', { fig: ['draw', { h: 130, els: [['circle', 160, 55, 34, 'soft', 'c'], ['circle', 108, 96, 22, 'soft2', 'c2'], ['circle', 212, 96, 22, 'soft2', 'c2'], ['text', 160, 55, 'O', 't', 20], ['text', 108, 96, 'H', 't', 16], ['text', 212, 96, 'H', 't', 16]] }] }),
      num('El carbono necesita 4. ¿Cuántos hidrógenos hay en el metano, CHₓ?', 4, 'CH₄: cuatro enlaces, uno por cada hueco.'),
      sort('¿Cómo se unen?', ['Comparten electrones', 'Se los ceden'], [['Agua (H₂O)', 0], ['Sal (NaCl)', 1], ['Oxígeno del aire (O₂)', 0], ['Óxido de magnesio (MgO)', 1]], 'Dos no metales suelen compartir. Un metal y un no metal: el metal cede.'),
      pick('¿Por qué el hielo flota?', ['Sus moléculas quedan más separadas que en el líquido', 'Porque tiene aire dentro', 'Porque está frío'], 'Al congelarse forman una red con huecos. Es rarísimo: casi todo lo demás se encoge al solidificarse. Gracias a eso los lagos se hielan por arriba y hay vida debajo.'),
      pick('El diamante y el grafito son carbono puro. ¿Qué los hace tan distintos?', ['Cómo están conectados los átomos', 'Que uno tiene más protones', 'El color'], 'En el diamante cada átomo se une a 4 en todas direcciones; en el grafito forman láminas que resbalan. Por eso tu lápiz escribe.'),
    ]),
    L('reacciones', 'Ajustar la cuenta', 'Reacciones', [
      slide('Ajusta la reacción: ?H₂ + ?O₂ → ?H₂O. Tiene que haber los mismos átomos en los dos lados.', { vars: [{ k: 'a', min: 1, max: 4, v: 1, label: 'H₂' }, { k: 'b', min: 1, max: 4, v: 1, label: 'O₂' }, { k: 'c', min: 1, max: 4, v: 1, label: 'H₂O' }], live: (v) => ['table', { head: ['', 'Antes', 'Después'], rows: [['H', 2 * v.a, 2 * v.c], ['O', 2 * v.b, v.c]] }], goal: (v) => v.a === v.c && 2 * v.b === v.c, sol: { a: 2, b: 1, c: 2 }, out: (v) => `${v.a} H₂ + ${v.b} O₂ → ${v.c} H₂O` }, '2 H₂ + O₂ → 2 H₂O. Los átomos no aparecen ni desaparecen: solo cambian de compañero.', { h: 'El O₂ trae dos oxígenos, así que tienen que salir dos aguas.' }),
      num('Quemas 12 g de carbono con 32 g de oxígeno. ¿Cuántos gramos de CO₂ salen?', 44, 'La masa se conserva: 12 + 32 = 44 g. Que no lo veas no significa que haya desaparecido.', { unit: 'g' }),
      multi('¿Qué hace que una reacción vaya más rápido?', ['Más temperatura', 'Trocear los reactivos', 'Un catalizador'], ['Más silencio'], 'Más choques, o choques que funcionan mejor. Por eso la nevera conserva la comida: frena las reacciones.'),
      order('Ordena de más ácido a más básico.', ['Jugo gástrico (pH 1,5)', 'Limón (pH 2)', 'Agua (pH 7)', 'Lejía (pH 12)'], 'Cada punto de pH multiplica por 10. El limón es unas 100 000 veces más ácido que el agua pura.', { ends: ['Ácido', 'Básico'] }),
      sort('¿Cambio físico o químico?', ['Físico', 'Químico'], [['Se derrite un helado', 0], ['Se oxida un clavo', 1], ['Se disuelve azúcar', 0], ['Se hace un huevo frito', 1]], 'Es químico cuando aparecen sustancias nuevas.'),
    ])),
);

export const vida = course(
  { id: 'biologia', area: 'ciencia', level: 1, icon: 'dna', name: 'Genes y evolución', desc: 'Del ADN a las especies, con cruces y simulaciones.' },
  U('Herencia',
    L('adn', 'Un texto de cuatro letras', 'ADN', [
      match('En el ADN cada letra tiene pareja. Únelas para completar la hebra que va con A-T-G-C.', [['A (la primera)', 'T'], ['T (la segunda)', 'A'], ['G (la tercera)', 'C'], ['C (la cuarta)', 'G']], 'A con T y G con C. Con una hebra se reconstruye la otra: así se copia una célula.'),
      num('En un ADN el 30 % de las letras son A. ¿Qué porcentaje son G?', 20, 'También hay 30 % de T. Queda un 40 % a repartir igual entre G y C.', { unit: '%', h: 'Si hay 30 % de A, ¿cuánto hay de T?' }),
      num('Las letras se leen de tres en tres. ¿Cuántas «palabras» distintas hay?', 64, '4 × 4 × 4 = 64 codones, para 20 aminoácidos y la señal de parada. Sobran, así que varios significan lo mismo.'),
      order('Ordena de mayor a menor.', ['Célula', 'Núcleo', 'Cromosoma', 'Gen', 'Letra del ADN'], 'En cada célula hay unos 2 metros de ADN plegados en algo que no ves.', { ends: ['Mayor', 'Menor'] }),
      pick('¿Por qué una neurona y una célula de la piel son distintas si tienen el mismo ADN?', ['Usan genes diferentes', 'La neurona perdió genes', 'Tienen otro número de cromosomas'], 'Es la misma biblioteca, pero cada una lee otros libros.'),
    ]),
    L('mendel', 'Los guisantes de Mendel', 'Dominante y recesivo', [
      info('Cada rasgo tiene **dos copias**: una de cada progenitor.\n\n**A** (amarillo) domina sobre **a** (verde). Basta una A para que el guisante sea amarillo.', ['punnett', { a: 'AA', b: 'aa' }]),
      pick('Cruzas AA con aa. ¿Cómo son los hijos?', ['Todos amarillos', 'Todos verdes', 'Mitad y mitad'], 'Todos son Aa: llevan el verde escondido.', { fig: ['punnett', { a: 'AA', b: 'aa' }] }),
      num('Ahora cruzas dos de esos: Aa × Aa. ¿Qué porcentaje sale verde?', 25, 'Solo aa es verde: una casilla de cuatro. El rasgo escondido reaparece.', { unit: '%', fig: ['punnett', { a: 'Aa', b: 'Aa', hide: true }], h: 'Rellena las cuatro casillas con una letra de cada lado.' }),
      num('¿Y Aa × aa?', 50, 'Dos casillas Aa y dos aa.', { unit: '%', fig: ['punnett', { a: 'Aa', b: 'aa', hide: true }] }),
      pick('Dos personas de ojos marrones tienen un hijo de ojos azules. ¿Es posible?', ['Sí: los dos pueden llevar la copia azul escondida', 'No'], 'En realidad el color de ojos depende de varios genes, pero la idea es la misma.'),
      num('Si una pareja Aa × Aa tiene 4 hijos, ¿qué probabilidad hay de que ninguno sea aa? (en %, redondea)', 32, '(3/4)⁴ ≈ 0,316. El 25 % es una probabilidad para cada hijo, no un reparto garantizado.', { unit: '%', tol: 1.5, h: 'Cada hijo es independiente: 3/4 × 3/4 × …' }),
    ], { gen: ['punnett'] })),
  U('Evolución',
    L('seleccion', 'Selección natural', 'Sin plan ni objetivo', [
      sim('Empieza con un 10 % de polillas oscuras en un bosque de corteza oscura. Los pájaros ven mejor a las claras.', 'moths', 4),
      pick('¿Qué ha cambiado en realidad?', ['La proporción de polillas oscuras en la población', 'Cada polilla se fue oscureciendo', 'Las polillas decidieron adaptarse'], 'Ningún individuo cambia. Las que sobreviven más dejan más hijas parecidas a ellas.'),
      multi('¿Qué hace falta para que haya selección natural?', ['Diferencias entre individuos', 'Que se hereden', 'Que afecten a cuántos descendientes se dejan'], ['Que la especie quiera mejorar'], 'Con esos tres ingredientes ocurre sola, también en programas de ordenador.'),
      pick('Tomas un antibiótico y lo dejas a la mitad. ¿Cuál es el riesgo?', ['Sobreviven las bacterias más resistentes y se multiplican', 'El cuerpo se acostumbra', 'Ninguno'], 'Es selección natural en una semana: el antibiótico hace de pájaro. Sigue siempre la pauta que te dé tu médico.'),
      pick('Un pavo real con la cola enorme huye peor. ¿Por qué existe esa cola?', ['Atrae a las hembras: deja más hijos', 'Le ayuda a volar', 'Es un error'], 'Es la selección sexual. Lo que cuenta es reproducirse, no solo sobrevivir.'),
    ]),
    L('parentesco', 'El árbol de la vida', 'Antepasados comunes', [
      pick('¿Descendemos del chimpancé?', ['No: tenemos un antepasado común hace unos 6 o 7 millones de años', 'Sí', 'No tenemos relación'], 'Somos primos, no nietos.', { fig: ['draw', { h: 150, els: [['line', 160, 140, 160, 100, 'm', 3], ['line', 160, 100, 80, 30, 'c', 3], ['line', 160, 100, 240, 30, 'c2', 3], ['circle', 160, 100, 7, 'amber'], ['text', 80, 16, 'Chimpancé'], ['text', 240, 16, 'Humano'], ['text', 226, 104, 'antepasado común', 'm', 11]] }] }),
      order('Ordena de más a menos parentesco con nosotros.', ['Chimpancé', 'Ratón', 'Gallina', 'Trucha', 'Mosca'], 'Cuanto más reciente es el antepasado común, más ADN se comparte.'),
      sort('¿Mismo origen o parecido por casualidad?', ['Mismo origen', 'Parecido por función'], [['Brazo humano y aleta de ballena', 0], ['Ala de murciélago y ala de mariposa', 1], ['Pata de caballo y mano de topo', 0], ['Forma del delfín y del tiburón', 1]], 'La aleta de una ballena tiene huesos de dedos. El delfín y el tiburón se parecen porque nadar rápido solo se resuelve de unas pocas maneras.'),
      num('Si la historia de la Tierra (4500 millones de años) fuera un día, ¿cuántos segundos llevaría aquí nuestra especie (300 000 años)? (redondea)', 6, '300 000 / 4 500 000 000 × 86 400 s ≈ 5,8 segundos.', { unit: 's', tol: 0.6, h: 'Un día tiene 86 400 segundos.' }),
    ])),
);

export const cielo = course(
  { id: 'cielo', area: 'ciencia', level: 0, icon: 'planet', name: 'El cielo de noche', desc: 'Fases, estaciones y distancias que no caben en la cabeza.' },
  U('Cerca de casa',
    L('luna', 'Las caras de la Luna', 'Fases', [
      slide('Mueve la Luna en su órbita hasta que la veas llena.', { vars: [{ k: 'a', min: 0, max: 350, step: 10, v: 30, label: 'Posición', unit: '°' }], live: (v) => ['moon', { ang: v.a }], goal: (v) => Math.abs(v.a - 180) <= 10, sol: { a: 180 } }, 'La ves llena cuando está al otro lado de la Tierra que el Sol: miras de frente su cara iluminada.', { h: 'Tiene que quedar al lado contrario del Sol.' }),
      pick('¿Qué causa las fases?', ['Cuánta parte iluminada vemos desde aquí', 'La sombra de la Tierra', 'Las nubes'], 'La sombra de la Tierra solo interviene en los eclipses. La mitad de la Luna está siempre iluminada.'),
      slide('Ahora busca un cuarto creciente: media Luna, iluminada por la derecha.', { vars: [{ k: 'a', min: 0, max: 350, step: 10, v: 200, label: 'Posición', unit: '°' }], live: (v) => ['moon', { ang: v.a }], goal: (v) => v.a === 90, sol: { a: 90 } }, 'A un cuarto de vuelta. En el hemisferio sur se ve al revés, iluminada por la izquierda.'),
      num('El ciclo de fases dura unos 29,5 días. Si hoy es luna nueva, ¿en cuántos días será llena, más o menos?', 15, 'La mitad del ciclo: 14,75 días.', { unit: 'días', tol: 1 }),
      pick('¿Por qué vemos siempre la misma cara de la Luna?', ['Gira sobre sí misma al mismo ritmo que alrededor de nosotros', 'Porque no gira', 'Porque la otra está a oscuras'], 'La gravedad de la Tierra la frenó hasta sincronizarla. La cara oculta recibe tanto sol como la otra.'),
    ]),
    L('estaciones', 'Por qué hay verano', 'Estaciones', [
      pick('¿Por qué hace más calor en verano?', ['El eje inclinado hace que el Sol dé más de frente y más horas', 'La Tierra está más cerca del Sol', 'El Sol calienta más esos meses'], 'La Tierra está más cerca del Sol a principios de enero, en pleno invierno del norte.', { h: 'Cuando es verano en España, ¿qué estación es en Argentina?' }),
      slide('Inclina los rayos. ¿Con qué ángulo del Sol cada metro de suelo recibe la mitad de luz?', { vars: [{ k: 'a', min: 10, max: 90, step: 5, v: 90, label: 'Altura del Sol', unit: '°' }], live: (v) => { const r = (v.a * Math.PI) / 180; const w = 46 / Math.sin(r); const dx = 90 / Math.tan(r); return ['draw', { h: 130, els: [['line', 10, 112, 310, 112, 'm', 3], ...[0, 0.25, 0.5, 0.75, 1].map((k) => ['line', 30 + k * Math.min(w, 270) + Math.min(dx, 400), 22, 30 + k * Math.min(w, 270), 110, 'amber', 3]), ['line', 30, 118, 30 + Math.min(w, 270), 118, 'c2', 6]] }]; }, goal: (v) => v.a === 30, sol: { a: 30 }, out: (v) => `Cada metro recibe el **${fmt(Math.sin((v.a * Math.PI) / 180) * 100, 0)} %**` }, 'A 30° de altura la misma luz se reparte en el doble de suelo. Por eso el sol de invierno calienta poco.'),
      num('Cuando en Madrid es verano, ¿en qué mes empieza el invierno en Buenos Aires? (número)', 6, 'En junio: los hemisferios tienen estaciones opuestas.'),
      sort('¿Qué pasaría si el eje no estuviera inclinado?', ['Pasaría', 'No pasaría'], [['Días de 12 horas todo el año', 0], ['Veranos muy calurosos en Madrid', 1], ['Más calor en el ecuador que en los polos', 0], ['Seis meses de noche en el Polo', 1]], 'Sin inclinación no hay estaciones, pero el ecuador seguiría recibiendo el sol de frente.'),
    ])),
  U('Lejos',
    L('distancias', 'Escalas imposibles', 'Distancias', [
      num('La luz tarda 8 minutos en llegar del Sol. Si el Sol se apagara ahora, ¿cuántos minutos tardaríamos en enterarnos?', 8, 'Vemos el Sol como era hace 8 minutos. Mirar lejos es mirar atrás en el tiempo.', { unit: 'min' }),
      order('Ordena de más cerca a más lejos.', ['La Luna', 'Marte', 'Neptuno', 'La estrella más cercana', 'La galaxia de Andrómeda'], 'Luna, 1,3 segundos luz. Marte, minutos. Neptuno, unas 4 horas. Próxima Centauri, 4,2 años. Andrómeda, 2,5 millones de años.'),
      num('Si la Tierra fuera una pelota de 1 cm, ¿a cuántos centímetros estaría la Luna?', 30, 'La Luna está a unas 30 Tierras de distancia. Los dibujos la ponen siempre demasiado cerca.', { unit: 'cm', tol: 2 }),
      match('Une cada distancia con el tiempo que tarda la luz.', [['Madrid – Nueva York', '0,02 segundos'], ['Tierra – Luna', '1,3 segundos'], ['Tierra – Sol', '8 minutos'], ['Cruzar la Vía Láctea', '100 000 años']], 'Un año luz es una distancia, no un tiempo: unos 9,5 billones de kilómetros.'),
      game('Pon a prueba tu sentido de la escala.', 'estima', { level: 1, h: 'Piensa en potencias de 10: ¿miles, millones, miles de millones?', why: 'Acertar el número de ceros es lo que importa en una estimación.' }),
    ]),
    L('estrellas', 'Vida de una estrella', 'Color, tamaño y final', [
      slide('Sube la temperatura hasta que la estrella sea como el Sol (unos 5800 K).', { vars: [{ k: 't', min: 3000, max: 12000, step: 200, v: 3000, label: 'Temperatura', unit: ' K' }], live: (v) => { const c = v.t < 3800 ? '#FF7A4A' : v.t < 5000 ? '#FFB057' : v.t < 6200 ? '#FFE08A' : v.t < 7600 ? '#FFF6E0' : v.t < 10000 ? '#D5E3FF' : '#A9C5FF'; return ['draw', { h: 170, els: [['circle', 160, 85, 62, c], ['text', 160, 160, v.t < 3800 ? 'Roja' : v.t < 5000 ? 'Naranja' : v.t < 6200 ? 'Amarilla' : v.t < 7600 ? 'Blanca' : 'Azulada', 'm', 13]] }]; }, goal: (v) => Math.abs(v.t - 5800) <= 200, sol: { t: 5800 } }, 'Rojo es lo más frío y azul lo más caliente, justo al revés que en los grifos.'),
      pick('Una estrella muy grande, ¿vive más o menos que el Sol?', ['Menos: gasta su combustible mucho más deprisa', 'Más: tiene más combustible', 'Igual'], 'Una estrella de 20 masas solares dura unos 10 millones de años; el Sol, 10 000 millones.'),
      order('Ordena la vida del Sol.', ['Nube de gas', 'Estrella amarilla (ahora)', 'Gigante roja', 'Enana blanca'], 'Está a mitad de camino: lleva 4600 millones de años.'),
      pick('¿De dónde sale el hierro de tu sangre?', ['De estrellas que explotaron antes de nacer el Sol', 'De la Tierra, que lo fabrica', 'Del big bang'], 'El big bang dejó casi solo hidrógeno y helio. Lo demás se cocinó dentro de estrellas.'),
      num('Una estrella está a 640 años luz. ¿En qué año salió la luz que ves en 2026?', 1386, '2026 − 640 = 1386. Betelgeuse está más o menos a esa distancia: podría haber explotado ya y no lo sabríamos.'),
    ])),
);

export default [entropia, movimiento, quimica, vida, cielo];
