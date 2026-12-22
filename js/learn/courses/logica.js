import { info, pick, multi, num, order, match, sort, game, roles, switches, graph, L, U, course } from '../dsl.js';

export const logica = course(
  { id: 'logica', area: 'logica', level: 0, icon: 'brain', name: 'Lógica y deducción', desc: 'Veraces, mentirosos y conclusiones que no se pueden negar.' },
  U('Verdad y mentira',
    L('veraces', 'La isla de los mentirosos', 'Suponer y comprobar', [
      info('En esta isla solo hay dos tipos de personas:\n\n- Los **veraces** siempre dicen la verdad.\n- Los **mentirosos** siempre mienten.'),
      roles('¿Quién es quién?', [['Alba', 'Los dos somos mentirosos.', (r) => !r[0] && !r[1]], ['Bruno', '…', (r) => r[1]]], 'Si Alba fuera veraz, su frase la haría mentirosa: imposible. Así que miente, y entonces no son los dos mentirosos: Bruno es veraz.', { h: 'Supón que Alba dice la verdad. ¿Qué diría eso de ella misma?' }),
      roles('Otra pareja.', [['Carla', 'Diego es un mentiroso.', (r) => !r[1]], ['Diego', 'Los dos somos veraces.', (r) => r[0] && r[1]]], 'Si Diego dijera la verdad, Carla sería veraz, pero ella lo acusa: contradicción. Diego miente y Carla dice la verdad.', { h: 'Prueba a creer a Diego y busca la contradicción.' }),
      pick('Un isleño dice: «Soy un mentiroso». ¿Qué es?', ['Nadie de la isla puede decir eso', 'Un veraz', 'Un mentiroso'], 'Un veraz no puede decirlo porque sería falso; un mentiroso tampoco, porque sería verdad.'),
      roles('Ahora son tres.', [['Eva', 'Fede es un mentiroso.', (r) => !r[1]], ['Fede', 'Gala es una mentirosa.', (r) => !r[2]], ['Gala', 'Eva y Fede son mentirosos.', (r) => !r[0] && !r[1]]], 'Si Gala dijera la verdad, Eva mentiría al llamar mentiroso a Fede, así que Fede sería veraz: contradicción. Gala miente, Fede dice la verdad y Eva miente.', { h: 'Empieza por Gala, que afirma lo más arriesgado.' }),
    ]),
    L('conectores', 'Y, o, no', 'Combinar condiciones', [
      switches('Enciende la luz. La puerta Y pide que las dos entradas estén encendidas.', ['A', 'B'], ['and', 'A', 'B'], 'Con «Y» hace falta que se cumplan las dos a la vez.'),
      switches('Esta tiene un NO en medio.', ['A', 'B'], ['and', 'A', ['not', 'B']], 'A encendido y B apagado: el NO le da la vuelta a B.'),
      sort('El cartel dice: «Descuento si eres estudiante **o** mayor de 65». ¿Quién lo tiene?', ['Descuento', 'Sin descuento'], [['Estudiante de 20', 0], ['Jubilada de 70', 0], ['Estudiante de 68', 0], ['Oficinista de 40', 1]], 'En lógica, «o» incluye el caso en que se cumplen las dos.'),
      pick('Lo contrario de «llueve **y** hace frío» es…', ['No llueve o no hace frío', 'No llueve y no hace frío', 'Llueve y no hace frío'], 'Basta con que falle una de las dos. Es una ley de De Morgan: al negar, la «y» se convierte en «o».', { h: '¿Qué tiene que pasar para que la frase original sea falsa?' }),
      switches('Esta luz tiene más de una solución. Encuentra una.', ['A', 'B', 'C'], ['and', ['or', 'A', 'B'], ['not', ['and', 'A', 'C']]], 'Sirve, por ejemplo, encender solo B, o A sin C. La segunda parte prohíbe A y C juntos.'),
    ]),
    L('condicionales', 'Si… entonces…', 'Lo que se puede concluir', [
      pick('Si llueve, el suelo se moja. El suelo está mojado. ¿Ha llovido?', ['No se puede saber', 'Sí', 'No'], 'Alguien pudo regar. «Si A, entonces B» no dice nada sobre qué más puede causar B.', { fb: { 1: '¿Hay otras cosas que mojen el suelo?' } }),
      pick('Si llueve, el suelo se moja. El suelo está **seco**. ¿Ha llovido?', ['No', 'Sí', 'No se puede saber'], 'Si hubiera llovido estaría mojado. Esta forma de razonar, el contrarrecíproco, siempre es válida.'),
      multi('Regla: «si una carta tiene vocal, detrás tiene un número par». ¿Qué cartas hay que girar para comprobarla?', ['A', '7'], ['K', '4'], 'La A, por si detrás hay un impar. El 7, por si detrás hay una vocal. El 4 no puede romper la regla. En el experimento original de Wason acertó menos del 10 %.', { h: '¿Qué carta podría demostrar que la regla es falsa?' }),
      multi('Ahora: «si bebes alcohol, tienes 18 o más». ¿A quién hay que comprobar?', ['Quien bebe cerveza', 'Quien tiene 16 años'], ['Quien bebe agua', 'Quien tiene 25 años'], 'Es el mismo problema de antes, pero con normas sociales casi todo el mundo lo resuelve.'),
      match('Une cada frase con su equivalente.', [['Si es gato, es mamífero', 'Si no es mamífero, no es gato'], ['Si apruebo, lo celebro', 'Si no lo celebro, no he aprobado'], ['Si hay fuego, hay humo', 'Si no hay humo, no hay fuego']], 'Dar la vuelta y negar las dos partes no cambia el significado.'),
    ])),
  U('Argumentos',
    L('silogismos', 'Todos, algunos, ninguno', 'Conclusiones con conjuntos', [
      pick('Todos los poetas son soñadores. Algunos soñadores son ricos. ¿Hay poetas ricos?', ['No se puede saber', 'Sí', 'No'], 'Los soñadores ricos podrían ser todos no poetas.', { fig: ['draw', { h: 160, els: [['circle', 130, 80, 70, 'soft', 'c'], ['circle', 105, 90, 32, 'bg', 'c2'], ['circle', 205, 80, 45, 'none', 'm'], ['text', 105, 90, 'poetas', 't', 12], ['text', 130, 30, 'soñadores', 't', 12], ['text', 222, 80, 'ricos', 't', 12]] }], h: 'Dibuja los tres grupos. ¿Puedes hacer que ricos y poetas no se toquen?' }),
      pick('Ningún reptil tiene pelo. Todas las serpientes son reptiles. Entonces…', ['Ninguna serpiente tiene pelo', 'Algunas serpientes tienen pelo', 'Todo lo que no tiene pelo es una serpiente'], 'Las serpientes están dentro de los reptiles, y ese grupo entero está separado de lo que tiene pelo.'),
      sort('¿La conclusión se sigue de verdad?', ['Válida', 'No válida'], [['Todo A es B. x es A. → x es B', 0], ['Todo A es B. x es B. → x es A', 1], ['Ningún A es B. x es B. → x no es A', 0], ['Algún A es B. x es A. → x es B', 1]], 'Un argumento es válido si, siempre que las premisas son ciertas, la conclusión también lo es.'),
      num('En un grupo de 30, 18 hablan inglés, 12 francés y 7 las dos. ¿Cuántos no hablan ninguna?', 7, '18 + 12 cuenta dos veces a los 7 que hablan ambas: 18 + 12 − 7 = 23. Quedan 7.', { fig: ['venn', { a: 'Inglés', b: 'Francés', na: 11, nab: 7, nb: 5, out: '?' }], h: 'Rellena primero el centro del diagrama.' }),
    ]),
    L('falacias', 'Trampas al discutir', 'Falacias', [
      match('Une cada falacia con su ejemplo.', [['Atacar a la persona', '«¿Qué vas a saber tú, si no acabaste la carrera?»'], ['Falso dilema', '«O estás conmigo o contra mí»'], ['Pendiente resbaladiza', '«Si dejo que faltes hoy, no volverás nunca»'], ['Hombre de paja', '«¿Quieres menos coches? O sea, que vayamos a pie a todas partes»']], 'Reconocerlas por su nombre ayuda a responder al argumento y no al truco.'),
      pick('«Todo el mundo lo compra, así que es bueno.» ¿Qué falla?', ['Que algo sea popular no lo hace cierto', 'Nada, es buena razón', 'Es un ataque personal'], 'Es la apelación a la mayoría. La popularidad puede ser una pista, pero no una prueba.'),
      pick('«Nadie ha demostrado que no existan, luego existen.»', ['Falta de pruebas en contra no es prueba a favor', 'Es un razonamiento válido', 'Es un falso dilema'], 'Quien afirma algo es quien debe aportar la prueba.'),
      sort('¿Argumento o falacia?', ['Argumento', 'Falacia'], [['El puente es viejo y la inspección halló grietas: hay que cerrarlo', 0], ['Lo dijo un actor famoso, así que esta crema funciona', 1], ['Siempre se ha hecho así, así que está bien', 1], ['En tres ensayos con 5000 personas redujo el riesgo', 0]], 'La diferencia está en si la razón tiene que ver con la conclusión.'),
    ])),
);

export const estrategia = course(
  { id: 'estrategia', area: 'logica', level: 1, icon: 'puzzle', name: 'Pensar como estratega', desc: 'Juegos, grafos y decisiones: gana antes de mover.' },
  U('Juegos',
    L('nim', 'Pensar hacia atrás', 'Ganar siempre al Nim', [
      game('Quita 1, 2 o 3 piedras por turno. Gana quien se lleva la última.', 'nim', { cfg: { n: 7, max: 3 }, h: 'Si dejas 4 piedras, quite lo que quite la máquina, tú te llevas el resto.', why: 'Con 7 piedras, quita 3 y deja 4: da igual lo que haga la máquina.' }),
      pick('¿Con cuántas piedras quieres dejar a tu rival?', ['4', '3', '5', '6'], 'Con 4, si quita 1 te llevas 3; si quita 2, te llevas 2; si quita 3, te llevas 1. Es una posición perdedora para quien le toca.'),
      pick('¿Qué números son malos para quien tiene que mover?', ['Los múltiplos de 4', 'Los impares', 'Los mayores que 10'], 'Desde 8 siempre puedes responder para dejar 4, desde 12 para dejar 8… Lo que quite el rival más lo que quites tú suma 4.'),
      game('Partida larga. Usa la regla.', 'nim', { cfg: { n: 14, max: 3 }, h: '¿Cuál es el múltiplo de 4 más cercano por debajo?', why: 'Quita 2 para dejar 12 y después completa siempre hasta 4.' }),
      num('Si se pudieran quitar de 1 a 5 piedras, ¿los múltiplos de qué número serían las posiciones perdedoras?', 6, 'Siempre puedes completar hasta 6: 1 + 5 = 6.', { h: 'Con máximo 3 eran los múltiplos de 4. ¿Por qué 4?' }),
    ]),
    L('dilema', 'El dilema del prisionero', 'Cuando lo mejor para cada uno es peor para todos', [
      pick('Dos cómplices, en salas separadas. Si callas y el otro habla, te caen 10 años. ¿Qué te conviene **a ti**?', ['Hablar, haga lo que haga el otro', 'Callar siempre', 'Depende de lo que haga el otro'], 'Si el otro calla, hablar te da 0 en vez de 1. Si habla, te da 5 en vez de 10. Hablar siempre es mejor para ti.', { fig: ['table', { head: ['Tus años', 'Otro calla', 'Otro habla'], rows: [['Tú callas', 1, 10], ['Tú hablas', 0, 5]] }], h: 'Mira la tabla por columnas.' }),
      num('Si los dos razonan igual, ¿cuántos años le caen a cada uno?', 5, 'Los dos hablan y se quedan en 5, cuando callando habría sido 1. Eso es un **equilibrio de Nash**: nadie mejora cambiando solo.', { unit: 'años' }),
      sort('¿Tiene la forma del dilema?', ['Sí', 'No'], [['Pescar de más en un mar compartido', 0], ['Dos tiendas en guerra de precios', 0], ['Quedar para ir al cine', 1], ['Conducir por la derecha', 1]], 'Hay dilema si a cada uno le tienta fallar aunque a todos les vaya peor. Conducir por el mismo lado es coordinación: a nadie le tienta cambiar.'),
      pick('Si el juego se repite muchas veces con la misma persona, ¿qué estrategia sencilla funciona muy bien?', ['Empezar cooperando y copiar lo último que hizo el otro', 'Traicionar siempre', 'Cooperar pase lo que pase'], 'Es el «toma y daca», que ganó los torneos de Robert Axelrod en 1980: amable, responde al engaño y perdona rápido.'),
    ]),
    L('decidir', 'Valor esperado', 'Decidir con probabilidades', [
      num('Un juego paga 10 € si sale un 6 y nada en otro caso. ¿Cuál es su valor medio por partida, en euros?', 1.67, '10 × 1/6 ≈ 1,67 €. A la larga, cada partida vale eso.', { unit: '€', tol: 0.04 }),
      pick('Si jugar cuesta 2 €, ¿compensa?', ['No: pierdes unos 33 céntimos por partida', 'Sí: puedes ganar 10', 'Da igual'], '1,67 − 2 = −0,33 €. Con suerte ganas una vez, pero cuanto más juegues más pierdes.'),
      num('Una lotería: 1 opción entre 100 000 de ganar 50 000 €. ¿Cuánto vale un billete, en céntimos?', 50, '50 000 / 100 000 = 0,50 €. Si cuesta 2 €, la casa se queda con 1,50 € de media.', { unit: 'cént.' }),
      pick('Un seguro de hogar tiene valor esperado negativo. ¿Es irracional contratarlo?', ['No: evita un golpe que no podrías asumir', 'Sí, siempre se pierde'], 'La media no lo es todo. Perder 200 € al año es asumible; perder la casa, no.'),
    ])),
  U('Mapas y rutas',
    L('konigsberg', 'De un solo trazo', 'Caminos de Euler', [
      graph('euler', 'Recorre todas las líneas sin repetir ninguna.', { nodes: [{ id: 'A', x: 15, y: 90 }, { id: 'B', x: 85, y: 90 }, { id: 'C', x: 85, y: 40 }, { id: 'D', x: 15, y: 40 }, { id: 'E', x: 50, y: 5 }], edges: [['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'A'], ['D', 'E'], ['E', 'C'], ['A', 'C'], ['B', 'D']] }, 'Solo se puede si empiezas en A o en B: son los dos puntos con un número impar de líneas.', { h: 'Empieza por uno de los puntos de abajo.' }),
      num('En ese dibujo, ¿cuántas líneas salen de A?', 3, 'A se une con B, con D y con C.'),
      info('Cada vez que **pasas** por un punto gastas dos líneas: una para entrar y otra para salir.\n\nUn punto con líneas **impares** solo puede ser el principio o el final. Así que como mucho puede haber dos.'),
      pick('Los siete puentes de Königsberg unían cuatro zonas con 3, 3, 3 y 5 puentes. ¿Se podían cruzar todos una sola vez?', ['No: las cuatro son impares', 'Sí, empezando por la de 5', 'Sí, si se acaba donde se empieza'], 'Euler lo demostró en 1736 y de ahí nació la teoría de grafos.'),
      pick('¿Qué figura se dibuja de un trazo acabando donde empezaste?', ['Una con todos los puntos pares', 'Una con dos puntos impares', 'Cualquiera'], 'Si empiezas y acabas en el mismo sitio, ese punto también gasta líneas de dos en dos.'),
    ]),
    L('colores', 'Cuatro colores bastan', 'Colorear mapas y horarios', [
      graph('color', 'Pinta los países con 3 colores. Los que comparten frontera (unidos) no pueden repetir.', { k: 3, nodes: [{ id: 'A', x: 10, y: 50 }, { id: 'B', x: 40, y: 10 }, { id: 'C', x: 40, y: 90 }, { id: 'D', x: 70, y: 50 }, { id: 'E', x: 95, y: 10 }], edges: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D'], ['B', 'C'], ['B', 'E'], ['D', 'E']] }, 'A y D pueden compartir color porque no se tocan.'),
      num('Cuatro países, y cada uno toca a los otros tres. ¿Cuántos colores hacen falta?', 4, 'Todos son vecinos de todos, así que ninguno puede repetir.', { fig: ['graph', { nodes: [{ id: 'A', x: 50, y: 5 }, { id: 'B', x: 5, y: 95 }, { id: 'C', x: 95, y: 95 }, { id: 'D', x: 50, y: 62 }], edges: [['A', 'B'], ['A', 'C'], ['B', 'C'], ['A', 'D'], ['B', 'D'], ['C', 'D']] }] }),
      info('Ningún mapa plano necesita más de **cuatro** colores. Se sospechó en 1852 y se demostró en 1976 con ayuda de un ordenador.'),
      graph('color', 'Cada punto es un examen y cada línea, alguien que tiene los dos. Ponlos en 3 turnos (colores) sin choques.', { k: 3, nodes: [{ id: 'Mat', x: 10, y: 15 }, { id: 'Fís', x: 50, y: 5 }, { id: 'Quí', x: 90, y: 20 }, { id: 'Len', x: 15, y: 85 }, { id: 'His', x: 55, y: 60 }, { id: 'Ing', x: 90, y: 90 }], edges: [['Mat', 'Fís'], ['Fís', 'Quí'], ['Mat', 'Len'], ['Mat', 'His'], ['Fís', 'His'], ['Len', 'His'], ['His', 'Ing'], ['Quí', 'Ing'], ['Quí', 'His']] }, 'Un problema de horarios es un problema de colores: así se reparten también las frecuencias de radio.', { h: 'Empieza por Historia, que choca con casi todos.' }),
    ]),
    L('puzles', 'Acertijos con truco', 'Buscar la pregunta correcta', [
      game('Una de estas 9 monedas pesa más. Encuéntrala en 2 pesadas.', 'moneda', { cfg: { n: 9, w: 2, bad: 4 }, h: 'No las partas por la mitad: haz tres montones de 3.', why: 'Pesa 3 contra 3. Si se equilibran, está en las otras 3. La segunda pesada hace lo mismo con una de cada lado.' }),
      num('Tienes calcetines negros y blancos mezclados a oscuras. ¿Cuántos sacas como mínimo para asegurar una pareja del mismo color?', 3, 'Con dos colores, el tercero repite seguro. Es el principio del palomar.', { h: 'Ponte en el peor caso posible.' }),
      num('Un caracol sube 3 m de día y resbala 2 de noche. ¿Qué día llega arriba de un pozo de 10 m?', 8, 'Tras 7 noches está en 7 m. El octavo día sube 3 y sale antes de resbalar.', { h: 'El último día ya no resbala.' }),
      order('Cuatro personas cruzan un puente de noche, de dos en dos y con una sola linterna. Tardan 1, 2, 5 y 10 minutos. Ordena los viajes para lograrlo en 17.', ['Cruzan 1 y 2', 'Vuelve 1', 'Cruzan 5 y 10', 'Vuelve 2', 'Cruzan 1 y 2 otra vez'], 'La clave es que los dos lentos crucen juntos: 2 + 1 + 10 + 2 + 2 = 17.', { h: 'Los dos más lentos tienen que ir juntos, y no pueden ser los que traen la linterna.' }),
      pick('100 personas en fila deciden si hay algún sombrero rojo. «Todos ven al menos uno.» ¿Cuántos rojos hay como mínimo?', ['2', '1', '100', '50'], 'Si solo hubiera uno, quien lo lleva no vería ninguno. Hacen falta al menos dos.', { h: '¿Qué ve la persona que lleva el único sombrero rojo?' }),
    ])),
);

export default [logica, estrategia];
