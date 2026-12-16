# RaM Tants 15 fotogalerii

Staatiline, mobiilisõbralik fotogalerii, mis sobib GitHub Pagesi jaoks ja avaneb ka `index.html`-i otse arvutist. Pildinimekiri laetakse `photos.js`-ist, et brauser ei peaks `file://` aadressilt blokeeritud `fetch()` päringut tegema. Avalikuks kasutuseks mõeldud JPG-id asuvad kaustas `images/`; täissuuruses originaalid säilivad kaustas `originaalid/`, mis on `.gitignore`-is välja jäetud. Kasutatav kärbitud logo asub kaustas `assets/`; algsed kujundusfailid jäävad töökausta ja on samuti Gitist välja jäetud.

## Piltide uuendamine

Lisa originaalfailid ühte neist kaustadest:

- `originaalid/urituse/` — päris üritus
- `originaalid/labimangu/` — läbimäng

Seejärel käivita macOS-is (vaja on `sips`, `swiftc` ja Vision raamistikku):

```sh
python3 scripts/build_gallery.py
```

Skript ei muuda originaale. See teeb galeriile kuni 2200 piksli pikkuse külje ja 88% kvaliteediga JPEG-id ning teravamaks eelvaateks 1200 piksli pikkuse külje ja 88% kvaliteediga JPEG-id. Vision leiab fotodel inimfiguurid ning galerii kasutab neid kärpimisel fookuspunktina. Leht laob pildid eri mõõdus vabaks kollaažiks ja laadib eelvaateid kerimise järgi; allalaadimisnupp annab kätte optimeeritud täissuuruses JPEG-i.

## GitHub Pages

Lükka veebilehe failid ja `images/` kaust reposse ning vali **Settings → Pages → Deploy from a branch → main → /(root)**. Suured originaalid jäävad sinu arvutisse ega lähe veebireposse.
# RAMTANTS-VEEB
