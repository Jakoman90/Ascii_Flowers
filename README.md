# Ascii_Flowers

Generatore procedurale di un papavero ASCII organico su sfondo nero, costruito
con una pipeline separata in rendering diretto Pillow e post-processing ASCII.

## Installazione con `venv`

Da PowerShell, nella cartella del progetto:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

Le dipendenze sono dichiarate in [requirements.txt](requirements.txt). La
cartella `.venv` è esclusa dal controllo versione.

## Utilizzo

```powershell
python ascii_art.py
```

Il comando genera e salva automaticamente `fiore_3d_ascii.png`. La Fase 1
crea un pixel buffer Pillow nero da 800x800, disegna quattro petali pieni con
contorni polari irregolari, gradienti radiali rosso/arancio neon, un gambo
curvo verde brillante e un centro con dettagli gialli e arancioni. La Fase 2
ridimensiona quel buffer sulla griglia ASCII da 220 colonne e 155 righe, quindi
dipinge ogni carattere con `ImageDraw.text` su una tela nera da 1980x2015
pixel, usando celle compatte da 9x13 pixel per un effetto scanline fitto.

Il rumore sinusoidale deforma radialmente i bordi dei petali; il gradiente
mantiene il centro cremisi e porta i bordi verso rosa e bianco brillante. La
Fase 2 usa la luminanza per scegliere caratteri densi (`@`, `#`, `W`) nelle
ombre e caratteri leggeri (`.`, `,`, `-`, `*`) nelle zone illuminate,
mantenendo il colore RGB del pixel renderizzato.

La logica è divisa in moduli per facilitare l'aggiunta di altri fiori:

- `ascii_renderer.py`: conversione del pixel buffer in ASCII colorata;
- `poppy.py`: forme Pillow, gradienti neon, gambo, centro e pixel buffer;
- `ascii_art.py`: punto di ingresso e salvataggio del PNG.
