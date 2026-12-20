---
name: advanced-flower-generator
description: "Aggiungere un nuovo fiore al generatore, o portare un fiore esistente (daisy, sunflower, poppy, tulip) allo stesso livello di dettaglio del giglio (lily). Parte da una descrizione e/o da foto dell'utente, ricerca informazioni botaniche su internet, scrive una scheda botanica e poi implementa: palette a 8 ruoli, texture procedurale UV per tepalo, mesh del petalo multi-zona 28x16, verticilli interno/esterno, centro botanico articolato. Usa questa skill ogni volta che l'utente descrive un fiore, manda foto di un fiore, chiede un 'nuovo fiore' (rosa, orchidea, iride, ibisco, peonia, loto, girasole nuovo, ecc.), o dice 'fallo come il giglio', 'più botanico', 'più realistico', 'colori migliori', anche se non nomina il giglio. NON riguarda il posizionamento dei fiori nel bouquet né steli, cupola e inclinazione (per questi vedi botanical-bouquet-architecture)."
---

# Advanced Flower Generator

## Cosa devi ottenere
L'utente descrive un fiore o manda foto. Tu produci un modulo specie **dettagliato come il giglio**, basato su dati botanici reali, non su un fiore generico "colorato". Il progetto separa la mappa deterministica (`generator.ts`), la geometria parametrica (`geometry.ts`) e il builder Three.js specifico della specie (`scene3d.ts`); il modulo viene poi registrato nel catalogo. Non aggiungere un renderer 2D per specie: il bouquet usa mesh Three.js, batching statico e conversione ASCII GPU. Un fiore nuovo deve seguire **tutti e quattro i pilastri** sotto.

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
4. **Implementa** seguendo "Workflow di implementazione del modulo specie" e i quattro pilastri.
5. **Verifica**: `npm.cmd run build`, poi la checklist "Fatto quando". Riporta all'utente cosa è basato su fonti, cosa sulle foto e cosa è un'assunzione.

I numeri del giglio nei pilastri sono un **punto di partenza**, non valori da copiare: ogni specie ha i suoi.

## Workflow di implementazione del modulo specie
Per aggiungere una specie, segui la struttura `src/flowers/species/<id>/`:
1. `preset.json`: `type`, `description` facoltativa, `palette.variants` e `petalStyle` (`count`, `samples`, `edgeNoise`, `curl`, `cup`). I preset attuali **non** hanno un campo `animation`.
2. `geometry.ts`: costanti di riferimento e segmentazione, `computeXTepalLocalPoint` deterministica e `calculateXCrownRadius`, che campiona la stessa geometria parametrica usata dalla mesh.
3. `generator.ts`: `createXMap(seed, preset)` e un `FlowerGenerator` con `type`, `createMap`, `bouquetProfile` e `calculateCrownRadius`. Non aggiungere `render`, `renderLayer` o `bouquetCenterScale`.
4. `scene3d.ts`: texture procedurale, petali, centro e foglie della specie; esporta un `Flower3DBuilder` con `referencePetalLength`, `getNeckOffset`, `createPetals` e `createCenter`, più `createLeaves` quando necessario.
5. `index.ts`: assembla il `FlowerModule` (`type`, `label`, `allowedRoles`, `generator`, `scene3d`, `previewCamera`).
6. `src/flowers/catalog.ts`: importa il modulo e aggiungilo a `FLOWER_CATALOG`; aggiungi anche lo sprite a `SPECIES_SPRITES`. Se la specie è selezionabile nell'interfaccia, aggiorna `FlowerSpeciesId`, i ruoli e le mappe in `bouquet/selection.ts`, le etichette in `ui/i18n.ts` e la selezione iniziale appropriata.

Il renderer risolve il builder dal catalogo tramite `map.type`: non aggiungere rami specifici della specie a `createFlower` o `createStem`. Non modificare la logica di packing per adattare una singola specie.

## Pipeline di rendering ottimizzata
Il flusso runtime è:
`createMap` → `buildBouquetScene`/`Flower3DBuilder` → `ThreeBouquetRenderer.setFlowerMap` → `batchStaticBouquetGroup` → render 3D su `WebGLRenderTarget` MSAA → `GpuAsciiPass` su GPU.

- In `createPetals`, crea **una `CanvasTexture` per fiore** e riusala per tutti i petali di quel fiore. Il batcher deduplica le texture per identità: crearne una per petalo gonfia inutilmente gli atlas.
- Per i petali, riusa `buildBotanicalPetalMesh`: costruisce `position`, `normal`, `uv`, colore per vertice e indici, con un `MeshStandardMaterial`.
- Per rientrare nel percorso batchato, preferisci un singolo `MeshStandardMaterial` opaco, senza `transparent`, `alphaTest`, `flatShading` o mappe aggiuntive (normal, roughness, metalness, emissive, AO, alpha o displacement). La texture colore deve avere un'immagine valida non superiore a `1024×1024`.
- Le mesh con materiali non supportati restano nel gruppo come fallback, ma non vengono fuse: il fiore può ancora apparire, però perde parte del vantaggio prestazionale. Mantieni quindi petali, centro, foglie e steli compatibili con il batching quando possibile.
- Il batcher costruisce atlas con padding, fonde geometrie statiche e trasferisce colore/emissive/roughness/metalness negli attributi per vertice. Non implementare un secondo merge dentro la specie e non conservare riferimenti alle geometrie/materiali sorgente dopo `setFlowerMap`.
- La conversione live in ASCII è già gestita da `GpuAsciiPass`: non aggiungere `renderX` 2D né readback `getImageData` per ogni frame. La generazione iniziale della texture su Canvas è invece parte del builder 3D.

## createXMap: schema da seguire in generator.ts
- `SeededRandom(seed)`, mai `Math.random`. Variante con `random.weightedChoice(variants)`.
- Se manca un colore obbligatorio: `throw new Error` con il nome della variante.
- `brightnessFactor = random.range(0.95, 1.04)` su **tutti** i colori (`adjustHexBrightness`), poi `hexToRgb` per validarli.
- `hue`/`saturation` da `rgbToHsl(petalBase)`.
- Petali come `PetalParameters`; verticillo = `index % 2 === 1`.
- `boundingRadius` dalla funzione crown radius della specie, non da quella generica.

## Pilastro 1: colore e superficie
- **8 ruoli**: `petalBase`, `petalMain`, `petalTip`, `throatColor`, `spotColor`, `centerCore`, `centerStamen`, `stigmaColor`. Rinomina per specie, ma non meno di 8 e con coerenza botanica (contrasto gola/lembo, antere staccate dalla gola). I colori vengono da foto e fonti, non inventati.
- **Texture 256x256, una per fiore**, creata in `scene3d.ts` dal builder e condivisa dai suoi petali (non per variante: le macchie dipendono da `map.seed`). RNG indipendente con XOR (`map.seed ^ 0x51a7c3` texture, `^ 0x3b91a2` centro): una costante nuova per ogni sottosistema.
- **Spazio colore**: scrivi i pixel con `writeLinearColorToRgba` e finalizza con `finalizeCanvasTexture`; il helper imposta `SRGBColorSpace`, `flipY = false` e `ClampToEdgeWrapping`. UV: `u = (across+1)/2`, `v = axial`.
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
- Con più di due verticilli (rosa, peonia) generalizza il flag a indice di verticillo e sfasa gli angoli tra i giri. La specie non ha un renderer 2D separato.

## Pilastro 4: centro
`createXCenter(head, map, scale)` con RNG seed dedicato e **parti vere**, secondo la scheda. Giglio, tutto ×`lilyScale`:
- ovario: `CylinderGeometry(0.044, 0.06, 0.24, 8)`, y = −0.24, colore `centerCore`;
- stilo: `TubeGeometry` su Bézier cubica con la classe `THREECurve` del file, 12 segmenti, raggio 0.022, inclinazione seed, colore `throatColor`;
- stigma: 3 sfere 0.044, scala (1, 0.78, 1), colore `stigmaColor`;
- 6 stami: angolo = angolo del petalo i, filamento `TubeGeometry` r 0.015, antera `SphereGeometry(0.062)` scala (0.65, 2.35, 0.58), rotazioni con jitter seed, `emissiveIntensity` 0.26, colore `centerStamen`.
- Numero e forma delle parti vengono dalla specie (rosa: anello fitto di stami corti; iris: 3 stami sotto i bracci dello stilo). Sfera + punti Fibonacci solo per veri compositi. Foglie solo se `!isBouquet`.

## Limiti
- **Una sola fonte di verità per la geometria**: `calculateXCrownRadius` campiona la stessa `computeXTepalLocalPoint` della mesh (`max hypot(radial, lateral) / 0.01`), come `calculateLilyCrownRadius`; assegnala a `generator.calculateCrownRadius` perché il layout la usi per il packing. Niente copie della matematica del renderer.
- Usa i ganci esistenti del petalo (`tuckBend`, `corollaClosure`, default giglio 0.55). Niente deformazioni anti-collisione dentro il fiore.
- Non modificare l'algoritmo di packing, cupola o steli per una singola specie. Se la nuova specie deve comparire nell'interfaccia, aggiorna solo i tipi, le selezioni, le etichette e il catalogo necessari; la geometria del bouquet è nella skill botanical-bouquet-architecture.
- Solo modifiche locali, **nessuna scrittura git** (no commit, add, push, reset, stash). Non riscrivere il giglio.

## Fatto quando
- [ ] Scheda botanica scritta, con fonti/foto/assunzioni dichiarate
- [ ] 8 ruoli colore, 3+ varianti con pesi che sommano a 1, campi opzionali in `types.ts`
- [ ] Texture 256x256 con 4+ strati, seed dedicato, spazio sRGB corretto
- [ ] Mesh petalo 28x16+ con 4–6 termini nominati in `geometry.ts`
- [ ] Almeno 2 verticilli con larghezza, altezza e origine diversi
- [ ] Centro con parti articolate fedeli alla specie
- [ ] `calculateXCrownRadius` dalla stessa funzione della mesh e collegata a `generator.calculateCrownRadius`
- [ ] `Flower3DBuilder` esportato dal modulo e `FlowerModule` registrato nel catalogo; selezione/i18n aggiornate se la specie è visibile nell'interfaccia
- [ ] Una texture condivisa dai petali del fiore e materiali compatibili con `batchStaticBouquetGroup`
- [ ] Contrasto di luminanza forte per l'ASCII, `npm.cmd run build` pulito e preview verificata
