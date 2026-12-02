/**
 * LISTA DE RETOS DEL JUEGO
 *
 * Propiedades de cada reto:
 *
 *   id                   Identificador único (se usa para no repetir reto en una
 *                        misma ronda).
 *   text                 Título de la carta.
 *   icon                 Clase(s) de Font Awesome. TODAS las pantallas pintan
 *                        `fa-solid ${icon}`, así que solo valen iconos SOLID
 *                        (nada de fa-brands). Se pueden añadir clases extra,
 *                        como `icon-prohibido` (ver PROHIBIDO_COLORES).
 *   description          Texto de la carta. Marcadores admitidos:
 *                          {playerName}  ->  otro jugador al azar
 *                          {colorList}   ->  color prohibido (va en el título)
 *   exclusivoIndividual  1 = reto que solo tiene sentido en solitario, así que
 *                        NUNCA sale en LA MAQUINITA (ese modo siempre empareja
 *                        a dos jugadores). 0 = puede salir en cualquier modo.
 *                        Por defecto todos a 0: se marcan a mano.
 *   tiempo               Duración del reto EN SEGUNDOS. 0 = reto de hacerlo y
 *                        listo, sin cuenta atrás. Si es > 0, el reto se queda
 *                        activo en el marcador del jugador con su cuenta atrás
 *                        (máximo 6 a la vez; el séptimo echa al que le quede
 *                        menos tiempo, ver js/utils/efectos.js). Si la
 *                        descripción menciona la duración, que cuadre con esto.
 *   dinamico             (opcional) El reto se concreta al salir:
 *                          'color'  ->  elige un color prohibido al azar
 *   efecto               (opcional) Efecto especial al salir la carta:
 *                          'extra_time'  ->  duplica el tiempo restante de los
 *                                            retos activos de TODOS los
 *                                            jugadores, no solo del que la saca
 *   dificultad           1 (Normal, +0), 2 (Cabrón, +1) o 3 (Mortal, +2) para
 *                        los modificadores de edificios en Monopoly Reta2.
 */

/** Colores que puede prohibir la carta PROHIBIDO EL COLOR. */
export const PROHIBIDO_COLORES = [
    { name: 'ROJO',     hex: '#e01b24' },
    { name: 'AZUL',     hex: '#1a5fd4' },
    { name: 'VERDE',    hex: '#17a34a' },
    { name: 'NEGRO',    hex: '#141414' },
    { name: 'BLANCO',   hex: '#ffffff' },
    { name: 'AMARILLO', hex: '#f5c518' },
    { name: 'ROSA',     hex: '#ff69b4' },
    { name: 'GRIS',     hex: '#8a8a8a' }
];

export const allChallenges = {
    // Cartas fijas de beber: sin reto, las más frecuentes del juego
    'beber': [
        { id: 'beber_1', text: 'TE TOCA BEBER', icon: 'fa-beer-mug-empty', description: 'Simplemente te toca beber. ¡Que aproveche!', exclusivoIndividual: 0, tiempo: 0, dificultad: 1 },
        { id: 'beber_2', text: '¡A BEBER!', icon: 'fa-beer-mug-empty', description: 'Bebe un trago, te lo mereces.', exclusivoIndividual: 0, tiempo: 0, dificultad: 2 },
        { id: 'beber_3', text: 'SALUD', icon: 'fa-champagne-glasses', description: 'Brinda con {playerName} y bebed los dos.', exclusivoIndividual: 0, tiempo: 0, dificultad: 3 },
 ],

    'sencillos': [
        {
            id: 'sencillos_2', text: 'MÍMICA', icon: 'fa-masks-theater',
            description: 'Haz un gesto, el jugador de tu derecha debe imitarlo y añadir otro gesto, así sucesivamente, ¡Quien se equivoque bebe!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_3', text: 'ABUEL@', icon: 'fa-person-cane',
            description: 'Bebe el jugador que más años tenga',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_4', text: 'INGLÉS', icon: 'fa-language',
            description: 'Debes hablar en inglés durante 4 minutos. ¡Si te equivocas bebes!',
            exclusivoIndividual: 0, tiempo: 240, dificultad: 2
        },
        {
            id: 'sencillos_5', text: 'REAL OR FAKE', icon: 'fa-user-secret',
            description: 'Debes contar una anécdota sobre ti, el resto debe tratar de adivinar si es real o falsa. ¡Quien se equivoque bebe!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_6', text: 'PIEDRA, PAPEL O TIJERA', icon: 'fa-hand-scissors',
            description: 'Piedra, papel o tijeras contra {playerName}. ¡El perdedor bebe!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_7', text: 'PISTOLEROS', icon: 'fa-gun',
            description: 'Todos los jugadores deben cerrar los ojos, a la cuenta de 3 los abren y buscan la mirada de otro jugador. Los que miren a alguien que NO les mira, se salvan. ¡Quienes coincidan miradas beben!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'sencillos_8', text: 'RULETA RUSA', icon: 'fa-whiskey-glass',
            description: 'Prepara un vaso para cada jugador, todos con agua excepto uno que tendrá vodka. ¡Mézclalos y que escojan!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        },
        {
            id: 'sencillos_9', text: 'MIRADA FIJA', icon: 'fa-eye',
            description: 'Mantén la mirada fija con {playerName}. Cerrad los ojos, y a la de 3 abridlos. ¡El primero en reírse bebe!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_10', text: 'CALLADITO ESTÁS MÁS GUAP@', icon: 'fa-comment-slash',
            description: 'No puedes hablar durante 3 minutos. ¡Si hablas, bebes!',
            exclusivoIndividual: 0, tiempo: 180, dificultad: 2
        },
        {
            id: 'sencillos_11', text: 'EL RAPERO', icon: 'fa-microphone-lines',
            description: 'Habla haciendo rimas durante 3 minutos. ¡Si no rima, bebes!',
            exclusivoIndividual: 0, tiempo: 180, dificultad: 3
        },
        {
            id: 'sencillos_12', text: 'PROHIBIDO DECIR NO', icon: 'fa-ban',
            description: 'No puedes decir "NO" durante 3 minutos. ¡Si lo haces, bebes!',
            exclusivoIndividual: 0, tiempo: 180, dificultad: 2
        },
        {
            id: 'sencillos_13', text: 'PALABRAS ENCADENADAS', icon: 'fa-link',
            description: 'Di una palabra aleatoria, el jugador a tu derecha debe decir una palabra que empiece por la misma letra que la que acaba tu palabra. ¡Quien se quede en blanco bebe!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_14', text: 'COMPARTIR ES VIVIR', icon: 'fa-hand-holding-droplet',
            description: 'Dale un trago a la bebida de {playerName}. Recuerda darle las gracias :)',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'sencillos_15', text: 'CHAVALILL@', icon: 'fa-baby',
            description: 'Bebe el jugador que menos años tenga',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_16', text: 'CARA O CRUZ', icon: 'fa-coins',
            description: 'Lanza una moneda al aire, si sale cara beben chicos, si sale cruz beben chicas',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_17', text: 'TOCA BEBER', icon: 'fa-wine-bottle',
            description: 'Simplemente te toca beber ¡Que aproveche!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'sencillos_19', text: 'EMPIEZA POR LA LETRA...', icon: 'fa-arrow-down-a-z',
            description: 'Debes escoger una letra, a la cuenta de 3 el resto de jugadores deben traerte un objeto que empiece por esa letra ¡El último bebe!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'sencillos_20', text: 'VOZ EN ECO', icon: 'fa-volume-high',
            description: 'Tienes que repetir todo lo que diga {playerName} en voz alta. ¡Si no lo haces o hablas por tu cuenta, bebes!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        },
        {
            id: 'sencillos_21', text: 'IMITADOR ALCOHÓLICO', icon: 'fa-clone',
            description: 'Durante 2 minutos, cada vez que {playerName} beba, tú también tendrás que hacerlo.',
            exclusivoIndividual: 0, tiempo: 120, dificultad: 2
        },
        {
            id: 'sencillos_22', text: 'TU PROPIO COMENTARISTA', icon: 'fa-comment-dots',
            description: 'Debes hablar en tercera persona durante 3 minutos.',
            exclusivoIndividual: 0, tiempo: 180, dificultad: 2
        },
        {
            id: 'sencillos_24', text: 'SOLO YO', icon: 'fa-fingerprint',
            description: 'Di algo que hayas hecho tú y creas que nadie más del grupo ha hecho. Si alguien lo ha hecho también, bebes tú. ¡Si no lo ha hecho nadie, beben todos los demás!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 2
        },
        {
            // PROHIBIDO DECIR NO, pero la prohibición cae sobre TODO el grupo
            id: 'sencillos_25', text: 'PALABRA MALDITA', icon: 'fa-book-skull',
            description: 'Elige una palabra de lo más normal (vaso, hielo, sí...). Durante 3 minutos NADIE puede decirla, tú incluido. ¡Quien la diga bebe!',
            exclusivoIndividual: 1, tiempo: 180, dificultad: 3
        },
        {
            id: 'sencillos_26', text: 'CATEGORÍAS', icon: 'fa-list-check',
            description: 'Elige una categoría (marcas de coche, países, futbolistas...). Empezando por tu derecha, cada jugador dice algo de esa categoría sin repetir. ¡El primero que repita o se quede en blanco bebe!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 2
        },
        {
            id: 'sencillos_27', text: 'EL ÚLTIMO EN LA MESA', icon: 'fa-hand-point-down',
            description: 'Sin avisar y sin decir nada, pon un dedo en la mesa. El resto tiene que darse cuenta e imitarte. ¡El último en poner el dedo bebe!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 3
        }
    ],

    'hot': [
        {
            id: 'hot_2', text: 'EL CUARTO OSCURO', icon: 'fa-right-left',
            description: 'Intercambia tu ropa con {playerName}. Debéis hacerlo en una habitación lo más oscura posible. ¡Si salís de ahí con la ropa al revés o mal puesta se tiene que quedar así!',
            exclusivoIndividual: 0, tiempo: 900, dificultad: 3
        },
        {
            id: 'hot_3', text: 'TRAGO ÍNTIMO', icon: 'fa-martini-glass-citrus',
            description: 'Pon tu pajita en la bebida de {playerName} y bebed juntos mientras os miráis a los ojos',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'hot_4', text: 'PROHIBIDO EL COLOR {colorList}', icon: 'fa-shirt icon-prohibido',
            description: '¡Color prohibido! Se ha prohibido el color indicado a TODOS los jugadores del grupo',
            exclusivoIndividual: 0, tiempo: 900, dinamico: 'color', dificultad: 2
        },
        {
            id: 'hot_5', text: 'ESPOSADO', icon: 'fa-handcuffs',
            description: 'Espósate de brazos con {playerName}. Puedes utilizar un cinturón, un trapo, una cuerda...',
            exclusivoIndividual: 0, tiempo: 600, dificultad: 2
        },
        {
            id: 'hot_6', text: '¿QUÉ ELIGES?', icon: 'fa-scale-balanced',
            description: '¿DOS chupitos seguidos o quitarse una prenda permanentemente? Tú eliges',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'hot_7', text: 'CARTA DE CANJEO', icon: 'fa-ticket',
            description: 'Tienes la oportunidad de canjear una prenda de ropa a cambio de poder añadir un modificador extra al próximo reto. P.E: Al siguiente jugador le sale el reto: "Haz un calvo". Modificador aplicado: Haz un calvo durante 10 segundos. ¡El límite lo ponéis vosotros, puedes negociar los límites antes de canjear la prenda!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 1
        },
        {
            id: 'hot_8', text: 'GEMI2', icon: 'fa-face-tired',
            description: 'Haz un gemido cada vez que salga una carta nueva durante 2 minutos. ¡Si no lo haces bebes!',
            exclusivoIndividual: 0, tiempo: 120, dificultad: 1
        },
        {
            id: 'hot_9', text: 'SORTEO DE LA ROPA', icon: 'fa-note-sticky',
            description: 'Coge un papel y haz un pedacito por cada jugador (tú incluido), escribe una prenda de ropa o un chupito y mezcla los papeles. Cada jugador debe coger un papelito (tú eliges último), si toca prenda; te la quitas. ¡Si toca chupito; bebes!',
            exclusivoIndividual: 0, tiempo: 1080, dificultad: 3
        },
        {
            id: 'hot_10', text: 'PHOTOSHOOT', icon: 'fa-camera',
            description: 'Debes hacerle la foto más sexy posible a {playerName}, deberéis enseñar el resultado al resto de jugadores, quienes decidirán darle una nota del 1 al 10. ¡Menos de un 8 bebéis los dos!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'hot_11', text: 'CALVO', icon: 'fa-moon',
            description: '¡Haz un calvo al resto de jugadores!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'hot_12', text: 'LA PAREJITA', icon: 'fa-people-arrows',
            description: 'El resto del grupo debe decidir un reto que debes hacer con {playerName}',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'hot_13', text: 'S3ND NUD3S', icon: 'fa-mobile-screen-button',
            description: 'Ve al baño y hazte una foto "nude", deberás enseñarla al resto. ¡Cada segundo es 1 chupito para el resto! (Se permite 0,5 segundos, lo cual equivale a medio chupito)',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        },
        {
            id: 'hot_14', text: 'EL ESCONDITE', icon: 'fa-user-ninja',
            description: 'Tienes que quitarte una prenda de ropa de tu elección y esconderla en una zona que delimitéis. El resto de jugadores debe buscarla sin tener esa misma prenda puesta. Quien la encuentre puede ponérsela. Si pasan más de 5 minutos sin encontrarla habrás ganado tú y podrás recuperar tu prenda, el resto se quedarán sin.',
            exclusivoIndividual: 0, tiempo: 1200, dificultad: 3
        },
        {
            id: 'hot_15', text: 'A LA FRESCA', icon: 'fa-vest',
            description: 'Bebe el jugador que tenga menos ropa puesta. Si hay empate, le toca quitársela al jugador que le haya salido ésta carta ¡Para desempatar!',
            exclusivoIndividual: 0, tiempo: 720, dificultad: 1
        },
        {
            id: 'hot_16', text: 'PIEDRA, PAPEL O PRENDA', icon: 'fa-hand-back-fist',
            description: 'Piedra, papel o tijeras contra {playerName}. Al mejor de 3. El ganador elige qué prenda debe quitarse el perdedor',
            exclusivoIndividual: 0, tiempo: 1200, dificultad: 2
        },
        {
            id: 'hot_17', text: 'ESPOSADO DE PIES', icon: 'fa-shoe-prints',
            description: 'Espósate de pies/piernas con {playerName}. Puedes utilizar un cinturón, un trapo, una cuerda...',
            exclusivoIndividual: 0, tiempo: 600, dificultad: 2
        },
        {
            id: 'hot_18', text: 'PROHIBIDO EL COLOR {colorList}', icon: 'fa-shirt icon-prohibido',
            description: '¡Color prohibido! Se ha prohibido el color indicado a TODOS los jugadores del grupo',
            exclusivoIndividual: 0, tiempo: 900, dinamico: 'color', dificultad: 1
        },
        {
            id: 'hot_20', text: 'LA PAREJITA', icon: 'fa-people-arrows',
            description: 'El resto del grupo debe decidir un reto que debes hacer con {playerName}',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'hot_21', text: 'CONFESIÓN', icon: 'fa-heart',
            description: 'Bebe si te gusta alguien del grupo',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'hot_22', text: 'EXTRA TIME', icon: 'fa-hourglass-half',
            description: '¡Se DUPLICA el tiempo restante de los retos activos de todos los jugadores!',
            exclusivoIndividual: 0, tiempo: 0, efecto: 'extra_time', dificultad: 2
        },
        {
            id: 'hot_23', text: 'EXTRA TIME', icon: 'fa-hourglass-half',
            description: '¡Se DUPLICA el tiempo restante de los retos activos de todos los jugadores!',
            exclusivoIndividual: 0, tiempo: 0, efecto: 'extra_time', dificultad: 3
        },
        {
            id: 'hot_24', text: 'CHICOS MANDAN', icon: 'fa-mars',
            description: 'Los chicos eligen un reto que deberán hacer las chicas',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'hot_25', text: 'CHICAS MANDAN', icon: 'fa-venus',
            description: 'Las chicas eligen un reto que deberán hacer los chicos',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'hot_27', text: '¿QUIÉN ES QUIÉN?', icon: 'fa-person-half-dress',
            description: 'Debes vendarte los ojos, el resto del grupo decidirá una parte del cuerpo, debes adivinar quién es quién. ¡Por cada fallo, bebes!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 2
        },
        {
            id: 'hot_29', text: 'HACE CALOR', icon: 'fa-fire',
            description: 'Te toca quitarte una prenda de ropa',
            exclusivoIndividual: 0, tiempo: 1200, dificultad: 1
        },
        {
            id: 'hot_30', text: 'HACE MUCHA CALOR', icon: 'fa-temperature-high',
            description: 'Te toca quitarte DOS prendas de ropa',
            exclusivoIndividual: 0, tiempo: 900, dificultad: 3
        },
        {
            id: 'hot_31', text: 'SUBASTA DE PRENDAS', icon: 'fa-gavel',
            description: 'Saca a subasta una prenda que lleves puesta: el resto puja en chupitos. Quien más puje se bebe su puja y se queda la prenda puesta encima de su ropa. ¡Si nadie puja, te la quitas y la pierdes!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 2
        },
        {
            // HACE CALOR del revés: en vez de quitarte ropa, te la pones
            id: 'hot_32', text: 'HACE FRÍO', icon: 'fa-mitten',
            description: 'Pídele una prenda a {playerName} y póntela encima de tu ropa. La llevas puesta durante 10 minutos.',
            exclusivoIndividual: 0, tiempo: 780, dificultad: 1
        },
        {
            id: 'hot_35', text: 'LA POSTURA', icon: 'fa-child-reaching',
            description: 'El resto del grupo decide una postura para ti y {playerName}. Tenéis que aguantarla durante 1 minuto. ¡El primero que se mueva se bebe dos chupitos!',
            exclusivoIndividual: 0, tiempo: 60, dificultad: 2
        },
		{
            id: 'hot_36', text: 'LA BOMBA HOT', icon: 'fa-solid fa-bomb',
            description: 'El clásico juego de la bomba, coged un objeto que represente la bomba, cuando le déis a "Listo", empezará a sonar una música, que se parará de forma aleatoria. Mientras tanto tenéis que pasaros la bomba entre vosotros, cuando se pare la música, la bomba explota, a quién le explote, se tiene que quitar UNA prenda de ropa',
            exclusivoIndividual: 0, tiempo: 1200, dificultad: 3
        },
		{
            id: 'hot_37', text: 'NEGOCIACIÓN HOT', icon: 'fa-business-time',
            description: 'Es tu oportunidad para negociar con {playerName}. Pídele lo que quieras, pero ofrecele algo que pueda ineteresarle. Tienes hasta 3 ofertas. Si las rechaza todas, no hay trato y te toca beber!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
		{
		    id: 'hot_38', text: 'S3ND NUD3S', icon: 'fa-mobile-screen-button',
            description: 'Ve al baño y hazte una foto "nude", deberás enseñarla al resto. ¡Cada segundo es 1 chupito para el resto! (Se permite 0,5 segundos, lo cual equivale a medio chupito)',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        }
    ],

    'extremo': [
        {
            id: 'extremos_2', text: '¿GOURMET O INTOXICACIÓN?', icon: 'fa-biohazard',
            description: '{playerName} irá a la cocina a por algún alimento de su elección, deberás comértelo.\n(RETA2 no se hace cargo de posibles intoxicaciones)',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        },
        {
            id: 'extremos_3', text: 'LA MEZCLA', icon: 'fa-martini-glass',
            description: 'Bebe un trago de la bebida que te prepararán los demás jugadores',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'extremos_4', text: 'HIELO EN EL CULO', icon: 'fa-snowflake',
            description: 'Ponte un hielo en el culo durante 3 minutos. ¡Si no lo aguantas bebes chupito!',
            exclusivoIndividual: 0, tiempo: 180, dificultad: 2
        },
        {
            id: 'extremos_5', text: '¡DESPIERTA!', icon: 'fa-shower',
            description: '{playerName} te tirará un vaso de agua fría por la espalda.\n¡Qué bien, así te despiertas!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        },
        {
            id: 'extremos_6', text: 'SIN MANOS', icon: 'fa-hands-bound',
            description: 'Bebe un chupito sin usar las manos. ¡Demuestra tu habilidad!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'extremos_7', text: 'TIKTOK', icon: 'fa-music',
            description: 'Abre TikTok, el primer vídeo de un baile debes imitarlo',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'extremos_8', text: 'DE UNA', icon: 'fa-beer-mug-empty',
            description: '¡Acábate el cubata!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        },
        {
            id: 'extremos_11', text: '¿AMIGOS O ENEMIGOS?', icon: 'fa-users',
            description: 'Todo el grupo debe ponerse de acuerdo para hacerte un reto personalizado',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'extremos_12', text: '¿QUIÉN ES QUIÉN?', icon: 'fa-eye-slash',
            description: 'Tápate los ojos. El resto de jugadores decidirán una parte del cuerpo. Tendrás que tocar esa parte y adivinar quién es quién. ¡Por cada fallo bebes, si aciertas todo beben ellos!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 2
        },
        {
            id: 'extremos_13', text: 'DE CARAS A LA GALERÍA', icon: 'fa-images',
            description: '{playerName} debe elegir una fecha. Tú tienes que mostrar la foto más cercana a esa fecha. ¡Si no apareces tú, bebes!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'extremos_15', text: '¿QUÉ SERÁ?', icon: 'fa-eye-low-vision',
            description: 'Tienes que vendarte los ojos. El resto de jugadores elegirán algo que ponerte delante, deberás adivinar qué es. ¡Si fallas bebes!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'extremos_16', text: 'LA GALLINA CIEGA', icon: 'fa-mask',
            description: 'El clásico juego de la gallina ciega. Tienes que vendarte los ojos y dentro de una zona establecida, pillar al resto de jugadores. ¡El último se salva, el resto bebe!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 2
        },
        {
            id: 'extremos_17', text: 'ESTATUA', icon: 'fa-hand',
            description: 'Durante la ronda en curso, tienes el poder de gritar "ESTATUA". En ese momento, todo el mundo debe quedarse quieto durante 3 segundos ¡Quien se mueva bebe!',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 1
        },
        {
            id: 'extremos_18', text: '¿AMIGOS O ENEMIGOS?', icon: 'fa-users',
            description: 'Todo el grupo debe ponerse de acuerdo para hacerte un reto personalizado',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        },
        {
            id: 'extremos_19', text: 'EXTRA TIME', icon: 'fa-hourglass-half',
            description: '¡Se DUPLICA el tiempo restante de los retos activos de todos los jugadores!',
            exclusivoIndividual: 0, tiempo: 0, efecto: 'extra_time', dificultad: 3
        },
        {
            // LA MEZCLA del revés: la preparas tú, pero la bebéis todos (tú el doble)
            id: 'extremos_20', text: 'EL CATADOR', icon: 'fa-blender',
            description: 'Prepara una mezcla con lo que quieras, cada jugador deberá beber un trago... pero tú beberás el doble que ellos.',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 2
        },
        {
            id: 'extremos_21', text: 'CUENTA ATRÁS', icon: 'fa-stopwatch',
            description: 'El grupo cuenta en voz alta hasta 10. Tienes que acabarte lo que te quede en el vaso antes de que lleguen. ¡Si no llegas, te lo vuelven a llenar!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 1
        },
        {
            id: 'extremos_24', text: 'EL ESLABÓN DÉBIL', icon: 'fa-square-poll-vertical',
            description: 'A la de tres, todos señaláis a la vez al jugador que creáis que aguanta menos bebiendo. El más señalado se bebe un chupito.',
            exclusivoIndividual: 1, tiempo: 0, dificultad: 1
        },
		{
            id: 'extremos_25', text: 'LA BOMBA', icon: 'fa-solid fa-bomb',
            description: 'El clásico juego de la bomba, coged un objeto que represente la bomba, cuando le déis a "Listo", empezará a sonar una música, que se parará de forma aleatoria. Mientras tanto tenéis que pasaros la bomba entre vosotros, cuando se pare la música, la bomba explota, a quién le explote ¡chupito!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 3
        },
		{
			id: 'extremos_26', text: 'NEGOCIEMOS', icon: 'fa-business-time',
            description: 'Es tu oportunidad para negociar con {playerName}. Pídele lo que quieras, pero ofrecele algo que pueda ineteresarle. Tienes hasta 3 ofertas. Si las rechaza todas, no hay trato y te toca beber!',
            exclusivoIndividual: 0, tiempo: 0, dificultad: 2
        }
    ]
};

/**
 * Concreta un reto dinámico justo cuando sale. Devuelve una COPIA con los
 * marcadores ya resueltos; a los retos normales los devuelve tal cual (así
 * conservan su identidad y `categoryOf` sigue funcionando por referencia).
 *
 * Para el reto del color prohibido, además del nombre en el título se guarda
 * `iconColor`: el icono de la camiseta se pinta de ese color (con el símbolo de
 * prohibido encima, que lo añade la clase CSS `icon-prohibido`).
 */
export function resolveChallenge(challenge) {
    if (!challenge || !challenge.dinamico) return challenge;

    if (challenge.dinamico === 'color') {
        const color = PROHIBIDO_COLORES[Math.floor(Math.random() * PROHIBIDO_COLORES.length)];
        return {
            ...challenge,
            text: challenge.text.replace('{colorList}', color.name),
            colorName: color.name,
            iconColor: color.hex
        };
    }

    return challenge;
}
