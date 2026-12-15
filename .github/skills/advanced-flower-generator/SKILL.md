---
name: advanced-flower-generator
description: "Aggiungere un nuovo fiore al generatore, o portare un fiore esistente (daisy, sunflower, poppy, tulip) allo stesso livello di dettaglio del giglio (lily). Parte da una descrizione e/o da foto dell'utente, ricerca informazioni botaniche su internet, scrive una scheda botanica e poi implementa: palette a 8 ruoli, texture procedurale UV per tepalo, mesh del petalo multi-zona 28x16, verticilli interno/esterno, centro botanico articolato. Usa questa skill ogni volta che l'utente descrive un fiore, manda foto di un fiore, chiede un 'nuovo fiore' (rosa, orchidea, iride, ibisco, peonia, loto, girasole nuovo, ecc.), o dice 'fallo come il giglio', 'più botanico', 'più realistico', 'colori migliori', anche se non nomina il giglio. NON riguarda il posizionamento dei fiori nel bouquet né steli, cupola e inclinazione (per questi vedi botanical-bouquet-architecture)."
---

# Advanced Flower Generator

## Cosa devi ottenere
L'utente descrive un fiore o manda foto. Tu produci un fiore **dettagliato come il giglio** (lily.ts + geometry.ts + threeBouquetScene.ts), basato su dati botanici reali, non su un fiore generico "colorato". Daisy, sunflower e poppy usano il petalo generico (`createPetal`, mesh 18x8, gradiente base→main→tip per vertice) e un centro a sfera con puntini Fibonacci; il tulipano (24x12) è solo un passo intermedio. Un fiore nuovo deve avere **tutti e quattro i pilastri** sotto.

## Flusso (segui l'ordine)
1. **Raccogli l'input.** Descrizione, foto, o entrambe.
   - Foto: guardale per prime. Ricava i colori dominanti per ruolo (base, corpo, punta, gola, macchie, centro) come hex, il numero di petali e di verticilli, la forma del petalo, i segni, la posa del centro. Per i colori le foto prevalgono sulla ricerca.
   - Solo testo: passa alla ricerca.
   - Se manca il nome della specie e le foto non bastano, fai **una** domanda breve.
2. **Cerca informazioni botaniche su internet** (strumenti di ricerca web e, se disponibile, ricerca immagini per riferimento visivo). Query brevi, in inglese, con il nome scientifico. Cerca:
   - nome scientifico, famiglia, forma del fiore (campana, coppa, piatto, imbuto, composito)
   - numero e disposizione di petali/tepali/sepali (quanti verticilli, fusi o liberi)
   - forma del petalo (ovato, lanceolato, spatolato), margini (lisci, ondulati, frangiati), curvature (cupping, recurve), nervature
   - varietà e cultivar reali con il colore tipico e la frequenza relativa, per costruire le varianti e i pesi
   - segni: macchie, strisce, occhio, guide del nettare, bordo di colore diverso
   - anatomia riproduttiva: ovario, stilo, stigma (forma, lobi), numero degli stami, filamenti, antere, colore del polline; nei compositi disco e fiori del raggio
   - proporzioni: larghezza/lunghezza del petalo, altezza del fiore, foglie
   
   Fonti da preferire: giardini botanici e società orticole (RHS, Missouri Botanical Garden, Kew/POWO, università), Wikipedia per la sintesi. Controlla ogni dato importante su due fonti. Riassumi con parole tue, non copiare testo né immagini. Se le fonti si contraddicono, scegli la più botanica e dichiaralo. Se non hai ricerca web, usa la tua conoscenza, **dichiara le assunzioni** e chiedi foto.
3. **Scrivi la scheda botanica** nella risposta, breve, prima di programmare. Non aspettare conferma, salvo ambiguità sostanziale:
   - specie, numero di petali, verticilli e differenze tra i giri
   - 4–6 termini di deformazione del petalo (nome e effetto)
   - 3+ varianti di colore con pesi e i 8 ruoli
   - 4+ strati della texture
   - parti del centro e loro numero
   - roughness del materiale e se servono foglie
4. **Implementa** seguendo "Dove mettere le mani" e i quattro pilastri.
5. **Verifica**: `npm.cmd run build`, poi la checklist "Fatto quando". Riporta all'utente cosa è basato su fonti, cosa sulle foto e cosa è un'assunzione.

I numeri del giglio nei pilastri sono un **punto di partenza**, non valori da copiare: ogni specie ha i suoi.

## Dove mettere le mani (non esiste un registry)
Il dispatch 3D è hardcoded su `map.type`. Per un fiore nuovo tocca sempre:
1. `flower-presets.json`: nuova voce con `description` in italiano, `palette.variants` (nome nel formato `"Nome inglese (Descrizione italiana)"`, `weight` con somma 1), `petalStyle` (count, samples, edgeNoise, curl, cup), `animation`. Il giglio ha 4 varianti x 8 ruoli, samples 64.
2. `types.ts`: aggiungi i nuovi colori come campi **opzionali** in `FlowerColorVariant` e `FlowerMap` (come `throatColor`/`petalThroatColor`, `spotColor`/`petalSpotColor`, `stigmaColor`).
3. `flowers/<specie>.ts`: `createXMap(seed, preset)`, `renderX` (2D) e `xGenerator: FlowerGenerator` con `bouquetProfile` e `bouquetCenterScale` (giglio: scale 0.82, role "hero", visualWeight 3, spacingMultiplier 1.05, heightOffset 0.12; poppy: 0.64, "secondary", 1, 0.95, 0). Scegli valori sensati e non occuparti di altro sul piazzamento.
4. `geometry.ts`: costanti `X_PETAL_REFERENCE_LENGTH`, `X_PETAL_AXIAL_SEGMENTS`, `X_PETAL_ACROSS_SEGMENTS`; `computeXTepalLocalPoint`; `calculateXCrownRadius`; un ramo nuovo in `updateFlowerBoundingRadius`.
5. `threeBouquetScene.ts`: `createXTepalTexture`, `createXTepal`, `createXCenter`, eventuale `createXLeaf`, i rami `map.type === "x"` in `createFlower` e il `neckOffset` in `createStem` (bouquet e fiore singolo; giglio 0.34 · lilyScale).
6. Aggiungi il fiore tra quelli generabili e provalo.

## createXMap: schema da copiare da lily.ts
- `SeededRandom(seed)`, mai `Math.random`. Variante con `random.weightedChoice(variants)`.
- Se manca un colore obbligatorio: `throw new Error` con il nome della variante.
- `brightnessFactor = random.range(0.95, 1.04)` su **tutti** i colori (`adjustHexBrightness`), poi `hexToRgb` per validarli.
- `hue`/`saturation` da `rgbToHsl(petalBase)`.
- Petali come `PetalParameters`; verticillo = `index % 2 === 1`.
- `boundingRadius` dalla funzione crown radius della specie, non da quella generica.

## Pilastro 1: colore e superficie
- **8 ruoli**: `petalBase`, `petalMain`, `petalTip`, `throatColor`, `spotColor`, `centerCore`, `centerStamen`, `stigmaColor`. Rinomina per specie, ma non meno di 8 e con coerenza botanica (contrasto gola/lembo, antere staccate dalla gola). I colori vengono da foto e fonti, non inventati.
- **Texture 256x256, una per fiore**, creata in `createFlower` e condivisa dai suoi petali (non per variante: le macchie dipendono da `map.seed`). RNG indipendente con XOR (`map.seed ^ 0x51a7c3` texture, `^ 0x3b91a2` centro): una costante nuova per ogni sottosistema.
- **Spazio colore**: ciclo pixel con `Color` di three, `working.getRGB(out, SRGBColorSpace)`; `texture.colorSpace = SRGBColorSpace`, `flipY = false`, `ClampToEdgeWrapping`. UV: `u = (across+1)/2`, `v = axial`.
- **Maschere del giglio** (con `smoothRange(e0, e1, x)`):
  1. Margine/punta → `petalTip`: `smoothRange(0.54, 0.88, |across|)` e `smoothRange(0.7, 0.94, axial)`.
  2. Fiamma → `petalBase`: `flameHalfWidth = 0.62 · max(0, 1 − axial^1.1) + 0.08`, assiale `smoothRange(0.02, 0.14) · (1 − smoothRange(0.52, 0.86))`.
  3. Vena: `exp(−(|across|/0.036)²)` verso `midribTint` (base schiarita 0.28), peso 0.26, sottile.
  4. Gola → `throatColor`: `(1 − smoothRange(0.04, 0.24, axial)) · (1 − smoothRange(0.12, 0.44, |across|))`, ×1.1.
  5. 58 macchie con `ellipse` seed: axial 0.14–0.64, alpha 0.75–0.96, raggi 1.6–3.2 x 2.4–4.8, rotazione `across · 0.2`.
- Almeno **4 strati distinti**, scelti sui segni reali della specie (rosa: sfumatura radiale + blush ai bordi; orchidea: macchia del labello + reticolo di venature; ibisco: occhio scuro + strie radiali).
- **AO per vertice** (grigio, moltiplica la texture): `throatShade = 0.78 + 0.24 · smoothstep(min(1, axial/0.35))`, `rimLift = 1 + |across|^2.2 · 0.06`, `depthShade = 0.92 + 0.08 · petal.depth`, tetto 1.08. Materiale con `map` + `vertexColors: true`.
- **Materiale**: roughness 0.36, metalness 0.02, `DoubleSide`, emissive = `petalColor` con intensità `variant.emissiveIntensity` (0.05). Riferimenti: generico 0.58 (con `polygonOffset`), tulipano 0.42. Cerosi/setosi bassi, vellutati alti.
- Il render finale è ASCII: separa le zone per **luminanza**, non solo per tonalità.

## Pilastro 2: petalo multi-zona
- Mesh **28x16** (`LILY_PETAL_AXIAL_SEGMENTS`/`ACROSS`). Mai il 18x8 generico, mai sotto il 24x12 del tulipano.
- `computeXTepalLocalPoint(axial, across, petal, whorl, closure)` pura e deterministica, restituisce `{ radial, height, lateral }`; il renderer ruota con `petal.angle` (`x = radial·cos + lateral·sin`, `z = −radial·sin + lateral·cos`).
- **Cinque termini nominati** nel giglio, regolabili uno per uno, tutti ×`lilyScale = petal.length / REFERENCE_LENGTH` (giglio 250):
  - imbuto: `radialProgress = 0.32·a + 0.68·sin(aπ/2)^1.45`, più `funnelLift`;
  - recurve oltre 0.68: `recurve = max(0, (a − 0.68)/0.32)^1.85`, con `tipRecurveDrop` e arretramento radiale `−0.15·recurve`;
  - `crossCup = across² · 0.13 · sin(0.85πa)`;
  - `midribKeel = −exp(−(across/0.14)²) · 0.036 · sin(0.9πa)`;
  - `edgeRuffle = sin(6πa + noiseOffset) · |across|^1.8 · sin(πa) · 0.075 · curl`.
- Scegli per la specie 4–6 termini presi dalla scheda botanica (rosa: bordi arrotolati e sovrapposizione a spirale; iris: "falls" arcuati e "standards" eretti; orchidea: labello arricciato).
- Ingressi da rispettare: `cup`, `curl`, `edgeNoise`, `noiseOffset`, `tuckBend` (max 0.34) e `closure` tramite `closureOffset = (closure − tuck − 0.55) · 0.35`.

## Pilastro 3: verticilli
Almeno due, differenziati. Giglio (`innerWhorl = index % 2 === 1`):
- 3D: larghezza ×1.12 vs ×0.92, `baseRadius` 0.05 vs 0.075, `baseHeight` −0.33 vs −0.38, `funnelLift` ×1.05 vs ×0.97.
- Mappa: lunghezza 248–270 vs 234–254, origine 2D a 14/12 vs 18/16 dal centro, `depth` 1 vs 0.9.
- In 2D disegna prima gli esterni. Con più di due verticilli (rosa, peonia) generalizza il flag a indice di verticillo e sfasa gli angoli tra i giri.

## Pilastro 4: centro
`createXCenter(head, map, scale)` con RNG seed dedicato e **parti vere**, secondo la scheda. Giglio, tutto ×`lilyScale`:
- ovario: `CylinderGeometry(0.044, 0.06, 0.24, 8)`, y = −0.24, colore `centerCore`;
- stilo: `TubeGeometry` su Bézier cubica con la classe `THREECurve` del file, 12 segmenti, raggio 0.022, inclinazione seed, colore `throatColor`;
- stigma: 3 sfere 0.044, scala (1, 0.78, 1), colore `stigmaColor`;
- 6 stami: angolo = angolo del petalo i, filamento `TubeGeometry` r 0.015, antera `SphereGeometry(0.062)` scala (0.65, 2.35, 0.58), rotazioni con jitter seed, `emissiveIntensity` 0.26, colore `centerStamen`.
- Numero e forma delle parti vengono dalla specie (rosa: anello fitto di stami corti; iris: 3 stami sotto i bracci dello stilo). Sfera + punti Fibonacci solo per veri compositi. Foglie solo se `!isBouquet`.

## Limiti
- **Una sola fonte di verità per la geometria**: `calculateXCrownRadius` campiona la stessa `computeXTepalLocalPoint` della mesh (`max hypot(radial, lateral) / 0.01`), come `calculateLilyCrownRadius`. Niente copie della matematica del renderer.
- Usa i ganci esistenti del petalo (`tuckBend`, `corollaClosure`, default giglio 0.55). Niente deformazioni anti-collisione dentro il fiore.
- Non toccare il bouquet: posizionamento e packing stanno solo nel codice (`bouquet.ts`, `bouquetConfig.ts`); steli, cupola e inclinazione sono anche nella skill botanical-bouquet-architecture.
- Solo modifiche locali, **nessuna scrittura git** (no commit, add, push, reset, stash). Non riscrivere il giglio.

## Fatto quando
- [ ] Scheda botanica scritta, con fonti/foto/assunzioni dichiarate
- [ ] 8 ruoli colore, 3+ varianti con pesi che sommano a 1, campi opzionali in `types.ts`
- [ ] Texture 256x256 con 4+ strati, seed dedicato, spazio sRGB corretto
- [ ] Mesh petalo 28x16+ con 4–6 termini nominati in `geometry.ts`
- [ ] Almeno 2 verticilli con larghezza, altezza e origine diversi
- [ ] Centro con parti articolate fedeli alla specie
- [ ] `calculateXCrownRadius` dalla stessa funzione della mesh, ramo in `updateFlowerBoundingRadius`
- [ ] Rami in `createFlower` e `neckOffset` in `createStem`
- [ ] Contrasto di luminanza forte per l'ASCII, build pulita, niente su git
