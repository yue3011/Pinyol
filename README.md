# Pinyol · web

Web amb la identitat visual de Pinyol (HTML, CSS i JavaScript, sense dependències) publicada amb GitHub Pages: https://yue3011.github.io/Pinyol/

## Pàgines
- `index.html` · Inici: recorregut amb scroll (`assets/js/story.js`), de la portada a la petició d'informació
- `inici.html` · Redirigeix a `index.html`
- `sobre-nosaltres.html` · Sobre nosaltres
- `els-nostres-kits.html` · Els nostres kits
- `demana-informacio.html` · Demana informació

## On canviar coses
- **Colors i fonts:** a dalt de tot de `assets/css/style.css` (variables `:root`).
- **Logo:** `assets/img/logo-pinyol.svg` (vector original del PDF «Sistema gràfic», gener 2027; a les pàgines va en línia per poder-lo animar).
- **Tipografia:** Poppins Medium (títols) i Poppins Light (text).
- **Combinacions de formes:** `assets/img/formes/`, vectors originals del mateix PDF.
- **Formes:** classes `tone-*` (parelles de color) i `.forma` a `style.css`.
- **Animacions i interaccions:** `assets/js/main.js`.
- **Imatges:** les caixes de color amb una forma (`<div class="ph" ...>`) marquen on aniran les fotos. Per posar-ne una, afegeix dins la caixa `<img src="assets/img/foto.jpg" alt="..." style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`.
- **Foto de la portada:** deseu-la a `assets/img/portada.jpg` i canvieu `--hero-photo` a `style.css`.
- **Formulari:** ara només mostra un missatge de "gràcies". Per rebre els missatges al correu, connecta'l a un servei com Formspree (vegeu el `TODO` a `main.js`).

Els textos surten de les presentacions del projecte. El formulari i el butlletí encara no envien res.
