import { info, pick, multi, num, order, match, sort, fill, game, robot, switches, bits, graph, L, U, course } from '../dsl.js';

const code = (src) => ['code', { src }];

export const codigo = course(
  { id: 'codigo', area: 'programacion', level: 0, icon: 'code', name: 'Pensar en código', desc: 'Órdenes, bucles y decisiones, primero con un robot y luego en Python.' },
  U('El robot',
    L('ordenes', 'Paso a paso', 'Secuencias', [
      robot('Lleva el robot hasta el círculo. Añade bloques y pulsa Probar.', ['S..G'], ['F'], 3, ['F', 'F', 'F'], 'Un programa es una lista de órdenes que se cumplen una detrás de otra.'),
      robot('Ahora hay una esquina. Al girar no avanza, solo cambia hacia dónde mira.', ['S..', '##.', '##G'], ['F', 'L', 'R'], 5, ['F', 'F', 'R', 'F', 'F'], 'Gira cuando está en la esquina, no antes: el orden importa.', { h: 'Después de dos pasos, el robot mira a la derecha y tiene que ir hacia abajo.' }),
      pick('El robot mira a la derecha. Gira a la izquierda dos veces. ¿Hacia dónde mira?', ['A la izquierda', 'Hacia arriba', 'A la derecha', 'Hacia abajo'], 'Derecha → arriba → izquierda. Dos giros iguales son media vuelta.'),
      robot('Recoge las dos gemas antes de llegar.', ['S*#', '#.#', '#*G'], ['F', 'L', 'R'], 6, ['F', 'R', 'F', 'F', 'L', 'F'], 'El recorrido pasa por las gemas sin desvíos: cada orden hace una sola cosa.'),
      order('Ordena los pasos para hacer un té.', ['Hervir el agua', 'Echar el agua en la taza', 'Dejar la bolsita 3 minutos', 'Sacar la bolsita'], 'Un ordenador no adivina lo obvio: si cambias el orden, el resultado cambia.'),
    ]),
    L('bucles', 'Repetir sin repetirte', 'Bucles', [
      robot('Está lejos, pero solo puedes usar 2 bloques.', ['S......G'], ['F', 'rep'], 2, [['rep', 7, ['F']]], 'Repite 7 veces «avanza». Si hubiera 700 casillas, cambiarías un número.', { h: 'Pon «Repite», mete «Avanza» dentro y ajusta el número.' }),
      robot('Una escalera. ¿Qué se repite?', ['S.##', '#..#', '##..', '###G'], ['F', 'L', 'R', 'rep'], 5, [['rep', 3, ['F', 'R', 'F', 'L']]], 'Cada peldaño es igual: avanza, gira, avanza, gira. Tres peldaños, tres vueltas.', { h: 'Escribe las órdenes de un solo peldaño y mételas en el bucle.' }),
      robot('Un bucle dentro de otro. Recoge las gemas de las esquinas.', ['S..*', '.##.', '.##.', 'G..*'], ['F', 'R', 'rep'], 4, [['rep', 3, [['rep', 3, ['F']], 'R']]], 'El bucle de dentro recorre un lado; el de fuera repite los tres lados.', { h: 'Un lado es «avanza 3 veces y gira». ¿Cuántos lados hay?' }),
      num('Un bucle de 4 vueltas contiene otro de 6 que dibuja un punto. ¿Cuántos puntos salen?', 24, 'Por cada vuelta de fuera se hacen las 6 de dentro: 4 × 6.'),
      pick('¿Qué hace este programa?', ['Escribe 0, 1 y 2', 'Escribe 1, 2 y 3', 'Escribe 3 tres veces', 'Escribe 0, 1, 2 y 3'], '`range(3)` da tres números empezando por el 0.', { fig: code('for i in range(3):\n    print(i)') }),
    ]),
    L('decisiones', 'Si pasa esto…', 'Condiciones', [
      robot('No sabes dónde están las esquinas, pero el robot nota si hay pared delante.', ['S...', '###.', '###.', '###G'], ['F', 'R', 'if', 'while'], 4, [['while', [['if', ['R']], 'F']]], 'Hasta la meta: si hay pared delante, gira; y avanza. Vale para cualquier pasillo que gire a la derecha.', { h: 'Dentro de «Hasta la meta» pon primero la condición y después avanzar.' }),
      robot('Prueba el mismo programa en un pasillo más largo.', ['S....', '####.', 'G###.', '.###.', '.....'], ['F', 'R', 'if', 'while'], 4, [['while', [['if', ['R']], 'F']]], 'El mismo programa resuelve dos mapas distintos: eso es un algoritmo, no una receta para un caso.'),
      pick('¿Qué escribe con edad = 17?', ['No puedes entrar', 'Adelante', 'Las dos cosas', 'Nada'], '17 >= 18 es falso, así que salta a la parte del `else`.', { fig: code('if edad >= 18:\n    print("Adelante")\nelse:\n    print("No puedes entrar")') }),
      pick('¿Y con edad = 18?', ['Adelante', 'No puedes entrar', 'Da error'], '`>=` significa «mayor **o igual**». Los errores en los límites son de los más comunes al programar.'),
      fill('Completa: entra gratis si es menor de 6 o mayor de 65.', 'if edad ___ 6 ___ edad ___ 65:\n    print("Gratis")', ['<', 'or', '>'], 'Basta con que se cumpla una de las dos condiciones, así que se unen con `or`.', { extra: ['and', '=='], mono: true }),
    ])),
  U('Python de verdad',
    L('variables', 'Cajas con nombre', 'Variables', [
      num('¿Qué vale x al final?', 7, 'Se lee de derecha a izquierda: calcula 5 + 2 y lo guarda en x, encima de lo que había.', { fig: code('x = 5\nx = x + 2') }),
      num('¿Y aquí, cuánto vale b?', 3, 'b copió el valor que a tenía en ese momento. Cambiar a después no afecta a b.', { fig: code('a = 3\nb = a\na = 10'), h: 'Ve línea a línea apuntando cuánto vale cada una.' }),
      order('Intercambia lo que hay en a y b. Ordena las líneas.', ['copia = a', 'a = b', 'b = copia'], 'Sin la copia, al hacer `a = b` perderías lo que había en a.', { h: 'Es como intercambiar el contenido de dos vasos: necesitas un tercero.' }),
      num('¿Cuánto vale total?', 10, '0 + 1 + 2 + 3 + 4 = 10. Es un acumulador: empieza en 0 y va sumando en cada vuelta.', { fig: code('total = 0\nfor i in range(5):\n    total = total + i') }),
      fill('Completa para contar cuántos aprobados hay.', 'aprobados = ___\nfor nota in notas:\n    if nota >= 5:\n        aprobados = aprobados + ___', ['0', '1'], 'Un contador empieza en 0 y suma 1 cada vez que se cumple la condición.', { extra: ['nota', '5'], mono: true }),
    ]),
    L('funciones-py', 'Máquinas que haces tú', 'Funciones', [
      num('¿Qué devuelve doble(doble(3))?', 12, 'Primero la de dentro: doble(3) = 6. Luego doble(6) = 12.', { fig: code('def doble(n):\n    return n * 2') }),
      info('Una función recibe datos, hace algo y **devuelve** un resultado.\n\nLa escribes una vez y la usas mil. Si hay un error, lo arreglas en un solo sitio.', code('def precio_final(precio, descuento):\n    return precio - precio * descuento / 100')),
      num('¿Cuánto da precio_final(80, 25)?', 60, '80 − 80 × 25 / 100 = 80 − 20 = 60.'),
      fill('Escribe una función que diga si un número es par.', 'def es_par(n):\n    ___ n ___ 2 == ___', ['return', '%', '0'], '`%` da el resto. Si al dividir entre 2 no sobra nada, es par.', { extra: ['print', '/', '1'], mono: true }),
      num('Una función que se llama a sí misma. ¿Cuánto da f(4)?', 24, '4 × f(3) = 4 × 3 × f(2) = 4 × 3 × 2 × f(1) = 24. Se llama recursión y necesita un caso que la detenga.', { fig: code('def f(n):\n    if n == 1:\n        return 1\n    return n * f(n - 1)'), h: 'Desarrolla: f(4) = 4 × f(3)…' }),
    ], { gen: ['trace'] }),
    L('listas', 'Listas', 'Muchos datos en una variable', [
      pick('¿Qué es frutas[1]?', ['pera', 'manzana', 'uva', 'Da error'], 'Las posiciones empiezan en 0: frutas[0] es manzana y frutas[1], pera.', { fig: code('frutas = ["manzana", "pera", "uva"]') }),
      num('¿Cuánto vale m al terminar?', 9, 'Recorre la lista quedándose con el mayor visto hasta el momento.', { fig: code('m = 0\nfor x in [4, 9, 2, 7]:\n    if x > m:\n        m = x') }),
      pick('Ese código falla con una de estas listas. ¿Cuál?', ['[-5, -2, -8]', '[1, 1, 1]', '[7]', '[0, 3]'], 'Empieza en 0, que es mayor que todos los negativos, y devuelve 0 aunque no esté en la lista. Mejor empezar con el primer elemento.', { h: '¿Qué pasa si ningún número supera el valor inicial?' }),
      num('¿Cuántos números escribe?', 3, 'De 1 a 10, los múltiplos de 3 son 3, 6 y 9.', { fig: code('for n in range(1, 11):\n    if n % 3 == 0:\n        print(n)') }),
      match('Une cada error con su causa.', [['IndexError', 'Pides una posición que no existe'], ['NameError', 'Usas una variable que no has creado'], ['ZeroDivisionError', 'Divides entre 0'], ['Bucle infinito', 'La condición nunca deja de cumplirse']], 'Los mensajes de error no regañan: dicen dónde mirar.'),
    ], { gen: ['trace'] })),
);

export const algoritmos = course(
  { id: 'algoritmos', area: 'programacion', level: 2, icon: 'sortbars', name: 'Algoritmos', desc: 'Buscar, ordenar y encontrar rutas haciendo el menor trabajo posible.' },
  U('Buscar y ordenar',
    L('busqueda', 'La mitad cada vez', 'Búsqueda binaria', [
      game('Encuentra el número con 6 intentos.', 'busca', { cfg: { max: 60, n: 41, tries: 6 }, h: 'Prueba siempre el del medio.', why: 'Partir por la mitad deja 60 → 30 → 15 → 7 → 3 → 1.' }),
      num('¿Cuántos intentos bastan para 1000 números?', 10, '2¹⁰ = 1024. Diez mitades reducen mil candidatos a uno.', { h: '¿Cuántas veces puedes partir 1000 entre 2 hasta llegar a 1?', fig: ['bars', { data: [[1, 1000], [2, 500], [3, 250], [4, 125], [5, 62], [6, 31], [7, 15]], h: 170 }] }),
      num('¿Y para un millón?', 20, 'Un millón es mil veces mil: diez mitades más. Multiplicar por mil los datos solo suma 10 pasos.'),
      pick('¿Qué necesita la búsqueda binaria para funcionar?', ['Que los datos estén ordenados', 'Que haya pocos datos', 'Que no haya repetidos'], 'Sin orden, mirar el del medio no dice en qué mitad está lo que buscas.'),
      sort('¿Dónde sirve?', ['Sirve', 'No sirve'], [['Una palabra en el diccionario', 0], ['Una carta en una baraja mezclada', 1], ['El cambio de código que metió un fallo', 0], ['Una llave en un cajón', 1]], 'Lo del fallo es real: `git bisect` prueba la versión del medio y decide si el error entró antes o después.'),
    ]),
    L('ordenar', 'Ordenar', 'Unos métodos trabajan más que otros', [
      order('Ordena de menor a mayor. Fíjate en qué estrategia usas.', ['12', '27', '31', '44', '58', '63'], 'Mucha gente busca el menor, lo pone delante y repite: es la ordenación por selección.'),
      num('Para encontrar el menor de 6 números comparando de dos en dos, ¿cuántas comparaciones hacen falta?', 5, 'Cada comparación descarta uno. Para quedarte con uno de 6, descartas 5.'),
      num('Después buscas el menor de los 5 que quedan, luego de 4… ¿Cuántas comparaciones son en total?', 15, '5 + 4 + 3 + 2 + 1 = 15. Con 1000 números serían casi medio millón.', { h: 'Suma 5 + 4 + 3 + 2 + 1.' }),
      num('Mezclar dos listas ya ordenadas es fácil: comparas las dos primeras. ¿Cuál es el tercer número de la mezcla?', 5, 'Sale el 2, luego el 3 y luego el 5.', { fig: ['array', { vals: [2, 5, 9, '|', 3, 7, 8], hl: [0, 1, 2], hl2: [4, 5, 6] }] }),
      info('**Ordenar por mezcla**: parte la lista por la mitad, ordena cada mitad igual y mézclalas.\n\nPara 1000 números necesita unas 10 000 comparaciones en vez de 500 000.', ['bars', { data: [['selección', 499500, 'c2'], ['mezcla', 10000]], h: 170 }]),
      pick('Un método tarda n² y otro n × log n. Con 10 veces más datos, ¿cuánto más tarda el primero?', ['100 veces más', '10 veces más', '20 veces más'], '(10n)² = 100n². Por eso importa más elegir bien el algoritmo que comprar un ordenador más rápido.'),
    ]),
    L('complejidad', 'Cómo crece el trabajo', 'Notación O grande', [
      match('Une cada tarea con cómo crece su trabajo al crecer n.', [['Mirar el primer elemento', 'No crece'], ['Búsqueda binaria', 'Un paso más al duplicar n'], ['Leer una lista entera', 'Se duplica al duplicar n'], ['Comparar todos con todos', 'Se cuadruplica al duplicar n']], 'Son O(1), O(log n), O(n) y O(n²).'),
      num('En una reunión de 10 personas todas se dan la mano una vez. ¿Cuántos apretones?', 45, 'Cada una da 9, pero así se cuentan dos veces: 10 × 9 / 2 = 45. Es un crecimiento de tipo n².'),
      pick('¿Cuánto trabajo hace?', ['Crece con n²', 'Crece con n', 'Crece con 2n'], 'Por cada i recorre todas las j: n × n vueltas.', { fig: code('for i in range(n):\n    for j in range(n):\n        print(i, j)') }),
      pick('Una contraseña de 4 cifras tiene 10 000 combinaciones. ¿Y una de 8?', ['100 millones', '20 000', '80 000'], 'Cada cifra multiplica por 10. Crecer así, exponencialmente, es malo para un algoritmo y estupendo para una contraseña.'),
      order('Ordena de más rápido a más lento cuando n es enorme.', ['log n', 'n', 'n²', '2ⁿ'], 'Con n = 50: unos 6, 50, 2500 y más de mil billones.'),
    ])),
  U('Rutas y tesoros',
    L('grafos', 'El camino más corto', 'Dijkstra', [
      graph('path', 'Encuentra la ruta más barata de A a F.', { from: 'A', to: 'F', nodes: [{ id: 'A', x: 5, y: 50 }, { id: 'B', x: 35, y: 10 }, { id: 'C', x: 35, y: 90 }, { id: 'D', x: 68, y: 10 }, { id: 'E', x: 68, y: 90 }, { id: 'F', x: 97, y: 50 }], edges: [['A', 'B', 4], ['A', 'C', 2], ['B', 'C', 1], ['B', 'D', 5], ['C', 'E', 8], ['D', 'E', 2], ['D', 'F', 3], ['E', 'F', 6]] }, 'A → C → B → D → F cuesta 2 + 1 + 5 + 3 = 11. Ir directo de A a B cuesta 4, pero pasando por C solo 3.', { h: 'A veces dar un rodeo por un punto cercano sale más barato.' }),
      info('El algoritmo de **Dijkstra** va siempre al punto alcanzable más barato que aún no ha cerrado, y mejora el coste de sus vecinos.\n\nEs la base de cómo un navegador calcula rutas.'),
      graph('path', 'Otra vez, de S a T.', { from: 'S', to: 'T', nodes: [{ id: 'S', x: 5, y: 50 }, { id: 'P', x: 32, y: 8 }, { id: 'Q', x: 32, y: 92 }, { id: 'R', x: 60, y: 50 }, { id: 'U', x: 78, y: 5 }, { id: 'T', x: 96, y: 75 }], edges: [['S', 'P', 3], ['S', 'Q', 6], ['P', 'R', 4], ['Q', 'R', 1], ['P', 'U', 9], ['R', 'U', 2], ['U', 'T', 2], ['R', 'T', 7], ['Q', 'T', 9]] }, 'S → P → R → U → T: 3 + 4 + 2 + 2 = 11. También vale por Q: 6 + 1 + 2 + 2 = 11.'),
      pick('Quieres conectar 5 pueblos con el mínimo cable, no ir de uno a otro. ¿Qué buscas?', ['Un árbol que los una a todos', 'El camino más corto', 'Un recorrido circular'], 'Es el árbol de expansión mínima: 4 cables para 5 pueblos, sin ningún ciclo.'),
      num('Un repartidor tiene que visitar 10 ciudades en el orden que quiera. ¿Cuántos millones de rutas posibles hay? (redondea)', 3.6, '10 × 9 × 8 × … × 1 = 3 628 800. Con 20 ciudades hay más de dos trillones: nadie conoce un método que sea rápido siempre.', { unit: 'millones', tol: 0.4, h: 'La primera ciudad se elige entre 10, la segunda entre 9…' }),
    ]),
    L('voraz', 'Elegir lo mejor ahora', 'Algoritmos voraces y sus límites', [
      num('Da 63 céntimos con las menos monedas (50, 20, 10, 5, 2, 1). ¿Cuántas usas?', 4, '50 + 10 + 2 + 1. Coger siempre la más grande que cabe funciona con los euros.'),
      num('Ahora solo hay monedas de 1, 3 y 4. ¿Cuántas hacen falta, como mínimo, para 6?', 2, '3 + 3. Cogiendo la más grande primero saldría 4 + 1 + 1, que son tres.', { h: 'No empieces por la de 4.' }),
      info('Un algoritmo **voraz** toma en cada paso lo que parece mejor. Es rápido y a veces óptimo, pero **no siempre**.'),
      game('Mueve la torre a la derecha. Aquí, lo que parece un paso atrás es necesario.', 'hanoi', { cfg: { n: 3 }, h: 'Para mover el disco grande, los dos pequeños tienen que estar juntos en el centro.', why: 'Mueve 2 discos al centro (3 pasos), el grande a la derecha (1) y los 2 encima (3): 7 en total.' }),
      num('Con 4 discos, ¿cuántos movimientos hacen falta?', 15, 'Mover 3 (7 pasos), el grande (1) y otra vez 3 (7): 15. En general, 2ⁿ − 1.', { h: 'Usa lo que sabes de 3 discos: 7 movimientos.' }),
    ])),
);

export const ordenador = course(
  { id: 'ordenador', area: 'programacion', level: 1, icon: 'chip', name: 'Del bit al ordenador', desc: 'De un interruptor a la suma, los secretos y la red.' },
  U('Ceros y unos',
    L('binario', 'Contar con dos dedos', 'Sistema binario', [
      bits('Forma el número 13 encendiendo bits.', 4, 13, '8 + 4 + 1 = 13, que se escribe 1101.', { h: '¿Cuál es el valor más grande que cabe en 13? Resta y repite.' }),
      num('¿Qué número es 10110?', 22, '16 + 4 + 2 = 22.', { fig: ['table', { head: [16, 8, 4, 2, 1], rows: [[1, 0, 1, 1, 0]] }] }),
      num('¿Cuál es el número más grande con 8 bits?', 255, '128 + 64 + … + 1 = 255. Contando el 0 hay 256 valores: eso es un byte.', { h: 'Es uno menos que la siguiente potencia de 2.' }),
      num('Si añades un bit, ¿por cuánto se multiplica la cantidad de números posibles?', 2, 'Todo lo que ya tenías, con el bit nuevo a 0, y otra vez con el bit a 1.'),
      bits('Ahora, el 42.', 6, 42, '32 + 8 + 2 = 42: 101010.'),
    ], { gen: ['bin'] }),
    L('codificar', 'Todo es un número', 'Texto, color y sonido', [
      pick('La A es el 65 y la B el 66. ¿Qué dice 67 65 83 65?', ['CASA', 'BASE', 'CAMA', 'DATO'], '67 = C, 65 = A, 83 = S. Un texto es una lista de números y un acuerdo sobre qué significan.', { h: 'La C es la 67. ¿Cuántas letras hay de la A a la S?' }),
      pick('Un color son tres números de 0 a 255: rojo, verde y azul. ¿Cuál es (255, 200, 0)?', ['Ámbar', 'Violeta', 'Turquesa', 'Gris'], 'Mucho rojo, bastante verde y nada de azul: luz ámbar, como la de esta app.'),
      num('¿Cuántos bytes ocupa sin comprimir una foto de 1000 × 1000 píxeles a color? (en millones)', 3, 'Un millón de píxeles × 3 bytes. Por eso se comprimen: un JPEG ocupa unas diez veces menos.', { unit: 'millones' }),
      num('Comprime AAAAAABBB como 6A3B. ¿Cuántos caracteres te ahorras?', 5, 'De 9 a 4. Funciona si hay repeticiones; con un texto normal casi no las hay.'),
      pick('¿Qué se comprime peor?', ['Ruido totalmente al azar', 'Un texto en español', 'Una foto de un cielo azul'], 'Comprimir es aprovechar patrones. En el ruido no hay ninguno: tiene la máxima **entropía**.'),
    ]),
    L('puertas', 'Decidir con electricidad', 'Puertas lógicas', [
      switches('Enciende la luz: puerta O.', ['A', 'B'], ['or', 'A', 'B'], 'Con «O» basta con una entrada.'),
      switches('Esta es O EXCLUSIVA (XO): exactamente una de las dos.', ['A', 'B'], ['xor', 'A', 'B'], 'Es la que hay en una escalera con dos interruptores: cambiar cualquiera cambia la luz.'),
      pick('Sumas dos bits: 0+0=0, 0+1=1, 1+0=1 y 1+1=10. ¿Qué puerta da la cifra de la derecha?', ['O exclusiva', 'Y', 'O'], 'Vale 1 solo cuando las entradas son distintas. La cifra que «te llevas» la da la puerta Y.', { fig: ['table', { head: ['A', 'B', 'Suma'], rows: [[0, 0, '00'], [0, 1, '01'], [1, 0, '01'], [1, 1, '10']] }], h: 'Mira solo la cifra de la derecha: 0, 1, 1, 0.' }),
      switches('Este circuito calcula lo que «te llevas» al sumar tres bits. Actívalo.', ['A', 'B', 'C'], ['or', ['and', 'A', 'B'], ['and', 'C', ['xor', 'A', 'B']]], 'Se enciende cuando al menos dos de las tres están a 1. Encadenando circuitos así se suman números de cualquier tamaño.'),
      num('Un chip moderno tiene unos 20 000 millones de transistores. Si cada puerta usa 4, ¿cuántos miles de millones de puertas caben?', 5, '20 000 ÷ 4 = 5000 millones. Todo lo que hace tu móvil es esto, muchas veces y muy deprisa.', { unit: 'mil millones' }),
    ])),
  U('Conectados',
    L('cifrado', 'Secretos a la vista', 'Criptografía', [
      pick('Descifra «GDWR»: cada letra avanzó 3 puestos.', ['DATO', 'GATO', 'PATO', 'RATO'], 'G→D, D→A, W→T, R→O.', { h: 'Retrocede 3 desde la G: F, E, D.' }),
      pick('¿Por qué es débil el cifrado César?', ['Solo hay 25 claves que probar', 'Porque es antiguo', 'Porque usa letras'], 'Se prueban todas en un momento. Una clave moderna de 128 bits tiene más de 10³⁸ posibilidades.'),
      info('**Clave pública**: publicas un candado abierto y te quedas la llave.\n\nCualquiera puede cerrar una caja con tu candado, pero solo tú la abres. Así puedes comprar en una web sin haber quedado antes con ella.'),
      num('Multiplicar 53 × 61 es fácil. Ve al revés: ¿por qué número hay que multiplicar 47 para obtener 3337?', 71, '47 × 71 = 3337. Con primos de cientos de cifras, deshacer el producto llevaría más que la edad del universo con los métodos conocidos.', { h: 'Divide 3337 entre 47.' }),
      sort('¿Buena o mala costumbre?', ['Buena', 'Mala'], [['Una contraseña distinta en cada web', 0], ['Tu fecha de nacimiento como clave', 1], ['Verificación en dos pasos', 0], ['Mandar la clave por correo', 1]], 'Lo que más protege es no repetir: si roban una web, las demás siguen a salvo.'),
    ]),
    L('red', 'Un mensaje viaja', 'Cómo funciona internet', [
      order('Ordena lo que pasa al abrir una web.', ['Escribes la dirección', 'Un servidor DNS la traduce a un número (IP)', 'Tu navegador pide la página a esa IP', 'El servidor responde en paquetes', 'El navegador la dibuja'], 'Todo esto suele ocurrir en menos de medio segundo.'),
      pick('¿Por qué los datos viajan en paquetes pequeños?', ['Si uno se pierde, solo se reenvía ese', 'Porque pesan menos', 'Por seguridad'], 'Además cada uno puede ir por un camino distinto si hay atasco.'),
      graph('path', 'Encuentra el camino más rápido para el paquete (milisegundos).', { from: 'Tú', to: 'Web', nodes: [{ id: 'Tú', x: 4, y: 50 }, { id: 'R1', x: 33, y: 12 }, { id: 'R2', x: 33, y: 88 }, { id: 'R3', x: 66, y: 12 }, { id: 'R4', x: 66, y: 88 }, { id: 'Web', x: 96, y: 50 }], edges: [['Tú', 'R1', 5], ['Tú', 'R2', 9], ['R1', 'R3', 20], ['R1', 'R4', 7], ['R2', 'R4', 2], ['R3', 'Web', 4], ['R4', 'Web', 8]] }, 'Tú → R2 → R4 → Web: 9 + 2 + 8 = 19. Por R1 y R4 son 5 + 7 + 8 = 20.'),
      num('La luz en la fibra recorre unos 200 000 km/s. ¿Cuántos milisegundos tarda como mínimo en ir de Madrid a Nueva York (6000 km)?', 30, '6000 ÷ 200 000 = 0,03 s. Ninguna conexión puede bajar de ahí: lo impide la física.', { unit: 'ms', h: 'Divide y pasa de segundos a milisegundos.' }),
    ])),
);

export default [codigo, algoritmos, ordenador];
