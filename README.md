# Ascii_Flowers

Generatore procedurale di un fiore 3D in ASCII art a colori su sfondo nero.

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

Il comando genera e salva automaticamente `fiore_3d_ascii.png` su una tela
nera da 4000x4000 pixel. La tela viene suddivisa in una griglia rigida con
celle monospaziate da 10x18 pixel: ogni carattere è posizionato in una cella,
mai su coordinate continue.

I sei petali sono superfici ellittiche 3D con altezza Z, sovrapposizione e
normali illuminate da una sorgente in alto a sinistra. Il colore usa shading
Lambert con un riflesso speculare Phong semplificato: le zone in luce sono
rosse e brillanti, mentre le rientranze diventano rosso scuro. Il centro
contiene stami gialli, arancioni e bianchi; il gambo è spesso e verde, con una
curva di Bézier e luce laterale.

La logica è divisa in moduli per facilitare l'aggiunta di altri fiori:

- `ascii_renderer.py`: griglia, font, depth buffer, shading e rendering;
- `poppy.py`: superfici 3D, petali sovrapposti, stami e gambo;
- `ascii_art.py`: punto di ingresso e salvataggio del PNG.
