# Ficha de la tienda — Español

## Nombre (máx. 45 caracteres)

LinkedIn Networking Search — selección

## Resumen (máx. 132 caracteres)

Encuentra conexiones por su cargo y organízalas con estado y notas. Gratis, sin suscripción, sin contraseña y 100% local.

## Descripción larga

Las personas correctas ya están en tu red de LinkedIn. Lo difícil es
encontrar quién es quién entre cientos de conexiones sin desplazar la
pantalla durante una hora.

LinkedIn Networking Search lo resuelve: escribe un nicho, por ejemplo
`devops, sre -junior`, y la extensión escanea tus conexiones (o la
búsqueda de personas), puntúa cada cargo contra tu nicho y te entrega
una lista organizada para trabajar de verdad.

Lo que obtienes:

- **Una lista priorizada** por afinidad (0–100%), sin abrir perfil
  tras perfil.
- **Busca a tu manera**: la coma separa alternativas (O) y `-término`
  excluye a quien no encaja, como junior, pasante o cualquier palabra.
- **Un mini-CRM en el panel**: **etiquetas de colores con filtro**,
  **recordatorios de seguimiento con fecha** en la fila de acción de
  hoy por vencimiento (vencidos primero), **acciones en lote locales**,
  **búsquedas guardadas** de ejecución manual, importación del
  **Connections.csv oficial** de LinkedIn (nombre, URL y fecha; el
  archivo no trae correo, empresa ni cargo) y marcas de **nuevos /
  cambio de titular** desde el último escaneo de la misma búsqueda.
  Estado por contacto (Nuevo, Contactado,
  Follow-up, Calificado), notas personales y una fila de acción de hoy
  con quién merece atención.
- **Exportación** en CSV y JSON, copia de enlaces de perfil y respaldo
  de estados y notas en un archivo para restaurar en otra computadora.
- **Gratis, sin suscripción, sin contraseña y sin cuenta**: nada que suscribir,
  ningún perfil que crear.
- **100% local**: la puntuación, los estados y las notas quedan en tu
  navegador. Ningún dato se envía a ningún servidor: no hay servidor.
- **Código abierto** (Apache-2.0): cualquiera puede auditar lo que hace
  la extensión.

Cómo funciona, sin letra pequeña: la extensión lee solo lo que tu propia
sesión iniciada en LinkedIn ya puede ver: primero los perfiles de la
propia página, desplazándose con calma. La consulta interna que usa la
propia aplicación web de LinkedIn solo entra como complemento opcional
cuando la página rinde poco; si falla, el escaneo termina con la lectura
de la página. Pausas entre páginas y un tope de 20 consultas por minuto
para no sobrecargar tu cuenta. Una vez por sesión del panel, la
extensión pregunta a LinkedIn quién eres (la misma dirección `/in/me`
del navegador), para que no aparezcas como tu propio contacto; si eso
no te identifica, hace una consulta de identidad más a tu propia
sesión. Las dos cuentan en el mismo tope y nada sale de tu navegador. Un escaneo lee hasta 500 perfiles (Red) o 12–14 páginas de
resultados (Mercado) y avisa claramente cuando el resultado es parcial:
en ese tope o cuando la lista deja de cargar antes de cubrir el total
que muestra la página.
Los resultados aparecen a medida que avanza la lectura, con contadores
en vivo, y el botón Detener conserva lo que ya apareció como resultado
parcial: una red grande nunca es una espera a ciegas.

Uso responsable, impuesto por la extensión para proteger tu cuenta:
después de un escaneo grande (300+ perfiles) o un Mercado completo,
espera 15 minutos antes del siguiente; si LinkedIn señala un límite
o muestra verificación/captcha, se detiene al instante y espera
24 horas. Escanea de vez en cuando, sin encadenar escaneos, y usa
el Mercado con moderación.

Lo que nunca hace: enviar mensajes, invitaciones de conexión ni nada en
tu nombre. Tú decides a quién contactar; ella solo organiza la lista.

Nota: el panel de la extensión está en portugués e inglés.

Instálala, haz clic en el icono, escribe tu nicho y encuentra a quien
buscabas.

## Categoría sugerida

Herramientas / Productividad (Chrome: "Tools"; Edge: "Productivity";
Firefox: categoría de herramientas según el formulario).

## Propósito único (single purpose)

Seleccionar y organizar contactos de LinkedIn por palabra clave en el
cargo, con estado, notas y exportación, todo localmente en el navegador.

## Justificaciones de permisos

- **scripting**: mostrar el panel de la extensión sobre la página de
  LinkedIn cuando el usuario hace clic en el icono. Sin esto no hay interfaz.
- **storage**: guardar localmente estados, notas y preferencias del
  usuario (`chrome.storage.local`). Nada sale del navegador.
- **host `https://www.linkedin.com/*`**: leer, en la sesión del propio
  usuario, las conexiones y resultados de búsqueda que ya puede ver, y
  mostrar el panel en esas páginas. No se accede a ningún otro sitio.

## Privacidad y soporte

- Política de privacidad: https://perciocastelo.com.br/projetos/linkedin-network-search/privacidade.html
- Página del proyecto: https://perciocastelo.com.br/projetos/en/linkedin-network-search.html
- Soporte: contato@perciocastelo.com.br
- Código fuente: https://github.com/sr00t3d/linkedin-network-search

## Declaración de datos (formularios de las tiendas)

- Recopilación de datos: **ninguna**. Sin telemetría, sin analítica,
  sin servidor.
- Datos personales tratados solo localmente: nombre/cargo/URL pública de
  los perfiles visibles en la sesión del usuario, estados y notas que
  él mismo escribe.
- Venta o uso compartido de datos: ninguno.

## Novedades de la versión 0.3.0 (texto para la tienda)

Organización local: etiquetas de colores con filtro, recordatorios
con fecha en la fila de hoy (vencidos primero), búsquedas guardadas
manuales, acciones en lote locales, importación del Connections.csv
oficial y marcas de nuevos/cambio de titular. Todo en tu navegador,
sin acción en tu cuenta.

## Novedades de la versión 0.2.0 (texto para la tienda)

Relanzamiento profesional: pausas de seguridad entre páginas y tope de
consultas por minuto, aviso honesto cuando el escaneo se detiene en el
límite, búsqueda avanzada con alternativas y exclusiones
(`devops, sre -junior`), respaldo de estados y notas, guía de primer
uso, errores en lenguaje simple y nombre y descripción en portugués,
inglés y español.

## Aviso

Extensión independiente, sin afiliación con LinkedIn ni Microsoft.
LinkedIn es una marca de sus respectivos dueños.
