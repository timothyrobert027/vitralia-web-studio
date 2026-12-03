# Vitralia Web Studio — ESTADO (1 dic 2026)

## Qué es
Web 3D (three.js r160, sin framework) de una agencia suiza que vende webs a negocios locales. Objetivo del dueño: que "parezca una web de 100.000 $", cinematográfica, con Liquid Glass tipo iPhone.

## Dónde está todo
- Código: carpeta `vitralia-web-studio/` del repo `djibal68/PAGINAS-WEBS`, rama `claude/youthful-noether-ishauw`.
- Enlace de prueba (Netlify, se publica solo unos minutos después de cada push a esa rama): https://vitralia-web-studio-prueba.netlify.app (privado; el asistente no puede abrirlo).
- Tras cada cambio: `npm install` (una vez), `npm run build`, subir el número `?v=` en `index.html`, commit y push a esa rama.
- Parámetros de prueba: `?q=ultra|high|medium|low`, `?scena=lancio`, `?noglass`, `?lang=`. En consola, `window.__tu = 0.4` congela el vuelo del túnel en ese punto.

## Hecho y aprobado por el usuario
- Liquid Glass negro espacial con estrellas en paneles, botones y cuadros de las salas; textos nítidos por encima.
- Portal en la V, V plana en la cúpula, sin rover, sin anillos, sin espejo de suelo en móvil.
- Túnel "agujero negro": paredes cerradas con forma de V, venas de energía, disco negro que oculta la salida. Duración 3,8 s. Le gusta.
- Exploración libre fase 1 + regalo oculto (código VITRALIA-EXPLORA).
- Modelos 3D de Higgsfield: cohete, sofá, mesa, silla, planta, columna, nave.

## Pendiente de confirmar por el usuario en iPhone
- Que ya no se bloquea al entrar (se bajó la resolución en móvil a ×2,5 y a ×1,7 durante el túnel). Causa supuesta: memoria; no reproducible sin iPhone real.
- Duración del túnel (3,8 s), salida a la Luna sin deslumbrar, fluidez.

## Tarea actual: laboratorio realista "de cine", por dentro y por fuera
Decidido con el usuario: **A y luego B**.
- **Fase A (3D):** materiales con texturas fotográficas, luz y sombras precalculadas, reflejos de entorno, detalle en fachada, cúpula y suelo lunar cercano. Las texturas las genera OTRA PERSONA en su cuenta de Higgsfield con `PROMPTS-HIGGSFIELD.md`; el usuario las devolverá en un zip. Mientras llegan, se puede avanzar la parte de código (luz, sombras, detalle geométrico) y dejar los materiales listos para recibir las texturas.
- **Fase B (vídeo):** clips cortos (3–5 s) solo en llegada exterior y entrada. Se generan DESPUÉS de A, partiendo de capturas reales de la web, con el mismo acabado de color/grano, cortes escondidos en destellos/fundidos y último fotograma igual a la cámara 3D. Requisito del usuario: coherencia total entre vídeo y 3D; si un clip desentona, se descarta.
- Personajes y cohete: de momento no son prioridad.

### Fase A — hecho el 1 dic (pendiente de que el usuario lo vea en el enlace)
- Las 13 imágenes de Higgsfield están en `assets/tex/` (2K y versión `-m` de 1K para móvil; pantallas a 1280 y 768).
- Conectadas: suelo del laboratorio, zócalo de pared, estructura de cúpula y montantes (titanio oscuro), casco cerámico en basamento, cornisa y módulos, metal oscuro en contrafuertes y base, tejido, 4 pantallas de webs reales en los monitores, panorama como reflejos de entorno (`entorno-lab`, adaptado de 21:9).
- Detalle nuevo en fachada: cornisa bajo la cúpula, travesaño, 8 contrafuertes con línea de luz, dintel y marco de entrada.
- Suelo lunar fino cerca del laboratorio (se funde con el lejano) y huellas delante de la entrada.
- Sombra precalculada en el perímetro del suelo interior.
- Código: `labTex()`, `screenPhoto()`, `cropScreens()` en `js/world.js`.
- Comprobado con capturas en navegador sin tarjeta gráfica (calidad high y medium): carga sin errores. NO comprobado: fluidez, nitidez real e iPhone.
- Falta en fase A: ver de cerca las huellas y la fachada, ajustar brillo/color según opinión del usuario; la pantalla grande del salón sigue dibujada en código.

## Portada (1 dic, pendiente de visto bueno del usuario)
- Nombre VITRALIA / WEB STUDIO arriba, con el estilo de la pantalla final (elemento `#hero`); el nombre 3D bajo la V queda oculto.
- Botón «Ir directo» junto a «Entra en la V»: salta túnel y llegada y abre el configurador (`direct()` en `js/app.js`). Decisión del usuario: priorizar ganancia → atajo al configurador, no al pago.
- Quien ya ha llegado una vez al laboratorio (se guarda `vitralia-seen` en su navegador) ve el atajo resaltado.
- La frase del precio de la portada es pulsable y abre la tabla de precios.

## Entrada rediseñada (1 dic, pendiente de visto bueno del usuario)
- Barra limpia en portada: solo V, idioma compacto (se abre al tocarlo) y Audio. «Precios» y «Saltar» vuelven al salir de la portada.
- Apertura con coreografía: de oscuro a luz (~3,4 s), nombre letra a letra, luego frase, precio, botón y atajo.
- Frase nueva (`lead` en `js/i18n.js`): «Ponemos tu negocio en órbita» + línea pequeña de precio pulsable (`pitchShort`).
- Un solo botón («Entra en la V») y «Ir directo ›» como enlace debajo (`#direct`).
- Destello tras el borde de la Tierra (`flare` en `js/app.js`), nubes sin quemar, y la escena se mueve un poco con el dedo/ratón.
- Fuentes consultadas: fichas de Awwwards (intros/preloaders) y guías de diseño de webs de lujo (HubSpot, Wix Studio, Digital Silk…): navegación mínima, poco texto, una sola acción.
- No comprobado: movimiento y fluidez reales, iPhone, y los textos en IT/FR/DE en pantalla.

## Vista exterior rediseñada (1 dic, pendiente de visto bueno del usuario)
- Cámara de llegada baja y cercana (`OVER` en `js/app.js`): el laboratorio llena el encuadre y la Tierra asoma tras la cúpula; la cámara deriva despacio.
- Bordes en móvil: estructura más gruesa y suavizado ligero en el filtro final (`fxaa` en el shader `lens`), solo donde no hay antialiasing real.
- Luz: resplandor del interior sobre el suelo, luz cálida ante la puerta, sombra del laboratorio pintada (solo móvil), halo de contraluz y destello en el borde de la Tierra.
- Tres astronautas junto a la entrada para dar escala; luces de pista algo mayores.
- Barra: «Saltar» solo durante el túnel; en móvil el idioma va plegado.
- No comprobado: fluidez y bordes reales en iPhone (riesgo: el suavizado añade trabajo gráfico; si baja la fluidez, la resolución se reduce sola).

## Aviso: «versión ligera» en el iPhone (1 dic)
- El usuario vio la web sin Liquid Glass y pixelada: es la versión ligera (`goLite` en `js/app.js`), que se activa si falla la gráfica (se pierde el contexto 3D, normalmente por memoria, o un efecto no compila). Antes quedaba guardada PARA SIEMPRE en ese navegador (y en la dirección `?lite`).
- Arreglado: ahora solo vale para la versión (`?v=`) en que ocurrió; cada actualización reintenta la gráfica completa. Se guarda el motivo; se ve añadiendo `?diag` a la dirección.
- Causa real NO identificada (no reproducible sin iPhone). Sospechosos: memoria al llegar al laboratorio, o el suavizado de bordes nuevo (`fxaa`). Aligerado en móvil: 4 texturas a 512 (`-s`) y sin textura de tejido.
- Si vuelve a pasar: pedir al usuario captura con `?diag`.

## Liquid Glass en movimiento (1 dic, pendiente de visto bueno del usuario)
- Referencia del usuario: grabación de la barra de WhatsApp en iOS (la pastilla activa se vuelve gota de cristal, viaja, hace de lupa, borde arcoíris, se estira y rebota).
- Hecho en `js/liquid.js`: `liquidMove()` (gota que viaja entre opciones) y `liquidPress()` (destello al pulsar cualquier botón de cristal). Estilos al final de `css/style.css` (`.lg-drop`, `.lg-rim`, `.lg-press`).
- Aplicado en: fichas de sector del configurador y selector de idioma. Las piezas de las salas son 3D y siguen con su animación propia (la pieza que vuela).
- Comprobado solo con fotogramas congelados en navegador de prueba (fichas). NO comprobado: el movimiento real, el iPhone y el cambio de idioma.

## Límites conocidos
- iPhone: memoria justa. Máximo 4–6 modelos nuevos, comprimidos; texturas a 2K como mucho (1K en móvil).
- El entorno de pruebas del asistente no tiene tarjeta gráfica: no puede juzgar movimiento ni nitidez real; eso lo comprueba el usuario.

## Reglas del usuario
Español, breve y sin tecnicismos. No publicar nada sin permiso (el push a esta rama para el enlace de prueba sí está autorizado). No gastar créditos ni dinero sin confirmación. No pedir contraseñas. Preguntas con botones. Pasos del usuario de uno en uno («Paso X de Y»). Modelo: Fable 5.2 para 3D; Sonnet para textos y retoques simples.
