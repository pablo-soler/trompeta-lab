# Trompeta Lab

[Abrir Trompeta Lab](https://pablo-soler.github.io/trompeta-lab/) · [Descargar la web para otro alojamiento](https://github.com/pablo-soler/trompeta-lab/releases/latest/download/Trompeta-Lab-Hostinger.zip)

Herramienta de práctica para trompeta en Si bemol. Escucha una nota o una frase, consulta la digitación y repítela a tu ritmo. Incluye piano, partitura, afinador, metrónomo y ejercicios de oído.

## Usar la aplicación

Abre el enlace y selecciona un ejercicio. Puedes practicar manualmente en los modos que permiten avanzar por notas. En las frases guiadas, la aplicación comprueba la afinación y el orden de las notas con el micrófono. También puedes responder con la voz.

El audio se analiza en el navegador. Los ajustes y ejercicios favoritos se guardan en el navegador de cada dispositivo y dirección web. Si cambias de dominio, la nueva dirección empieza con sus propios ajustes.

## Piano y repertorio

En **Piano**, abre el control que muestra el sonido y la duración para cambiar el timbre, el volumen y la distribución del teclado. La duración predeterminada es **Hasta soltar**. El piano se apaga poco a poco aunque mantengas la tecla pulsada. Las notas graves resuenan más que las agudas. La trompeta, el órgano y el tono puro mantienen el volumen hasta que sueltes cada tecla del acorde. También puedes elegir una duración fija. La ficha de digitación sigue la última nota pulsada que todavía esté sonando.

| Registro inicial | Teclas blancas | Teclas negras |
| --- | --- | --- |
| Grave | Z X C V B N M | S D G H J |
| Agudo | Q W E R T Y U I O P y las dos teclas siguientes | 2 3 5 6 7 9 0 y la tecla a la izquierda de retroceso |

En la distribución española, las últimas dos blancas corresponden al acento grave y a +. La última negra corresponde a ¡. También puedes elegir el teclado estadounidense o el clásico de A a K. Las flechas desplazan el piano y los atajos por octavas. Desliza las teclas horizontalmente para cambiar la zona visible.

[El manisero](https://pablo-soler.github.io/trompeta-lab/#manisero) de Moisés Simons combina ocho compases adaptados a Fa de concierto con cuatro de respuesta de metales creados para la práctica. Puedes consultar la [partitura de referencia](https://media.virtualsheetmusic.com/dwnflpr/HL-18611.pdf) y escuchar la [versión de Louis Armstrong](https://www.youtube.com/watch?v=WTveDmyftXU).

En **Ampliar**, usa **−** y **+** para cambiar el tamaño de los compases y **Ajustar** para recuperar el tamaño automático. La partitura se reorganiza al girar el móvil.

## Publicar una copia

Los siete archivos de [docs](docs/) forman la web completa. Se pueden servir directamente, sin instalar dependencias ni mantener un backend.

- **GitHub Pages.** Este repositorio publica la carpeta `/docs` de la rama `main` [desde una rama de GitHub](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). Conserva las rutas relativas.
- **Hostinger.** Descarga el ZIP de la versión publicada y extráelo con el [administrador de archivos](https://www.hostinger.com/support/4548688-basic-actions-in-the-file-manager-in-hostinger/) en la carpeta que vayas a servir. Si ya hay otra web en el dominio, utiliza una carpeta independiente, por ejemplo `public_html/trompeta-lab/`. El archivo `index.html` debe quedar directamente en esa carpeta junto a los seis archivos JavaScript.
- **Micrófono.** Sirve la web por HTTPS y concede permiso al navegador para [usar el micrófono](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). Prueba el afinador desde la URL final del alojamiento.

## Desarrollo

Desde la raíz, ejecuta las pruebas con Node.js 22.

```sh
node --test tests/*.test.cjs
```

Para una vista previa local con Python 3, ejecuta `python -m http.server 8000 --bind 127.0.0.1 --directory docs` y abre [localhost](http://localhost:8000/). Las [notas de verificación originales](VERIFICATION.md) documentan el alcance de las pruebas anteriores.

El ZIP de descarga corresponde a la última versión etiquetada. Si actualizas los archivos de la web, genera un ZIP nuevo desde la raíz con `git archive --format=zip --output=Trompeta-Lab-Hostinger.zip HEAD:docs` y adjúntalo a la nueva versión.
