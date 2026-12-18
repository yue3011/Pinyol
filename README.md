# Pinyol · web

Plantilla bàsica en blanc i negre (HTML, CSS i JavaScript, sense dependències) publicada amb GitHub Pages: https://yue3011.github.io/Pinyol/

## Pàgines
- `index.html` · Portada (només el logo)
- `inici.html` · Inici
- `sobre-nosaltres.html` · Sobre nosaltres
- `els-nostres-kits.html` · Els nostres kits
- `demana-informacio.html` · Demana informació

## On canviar coses
- **Colors i fonts:** a dalt de tot de `assets/css/style.css` (variables `:root`).
- **Animacions i interaccions:** `assets/js/main.js`.
- **Imatges:** les caixes grises (`<div class="ph" ...>`) marquen on aniran les fotos. Per posar-ne una, afegeix dins la caixa `<img src="assets/img/foto.jpg" alt="..." style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`.
- **Formulari:** ara només mostra un missatge de "gràcies". Per rebre els missatges al correu, connecta'l a un servei com Formspree (vegeu el `TODO` a `main.js`).

Els textos són *lorem ipsum* de mostra.
