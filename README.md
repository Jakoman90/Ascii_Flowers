# Ascii_Flowers

Generatore procedurale di un fiore ASCII astratto, organico e dai colori neon
su sfondo nero.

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
nera da 1400x1400 pixel. La tela usa una griglia ASCII da 140 colonne con
celle monospaziate da 10x18 pixel: ogni carattere è posizionato in una cella,
mai su coordinate continue.

I sei petali mantengono profondità e illuminazione, ma hanno bordi fortemente
perturbati da più frequenze sinusoidali. Dimensioni, inclinazioni e palette
variano tra i petali per evitare forme ellittiche artificiali. La palette è
neon: il rosso base è molto luminoso, le ombre restano cremisi e i riflessi
tendono al rosa chiaro. La mappatura usa caratteri densi (`@`, `#`, `W`) nelle
ombre profonde e caratteri più ariosi (`.`, `,`, `-`, `*`) nelle zone
illuminate.

La geometria del fiore occupa intenzionalmente circa metà della tela, lasciando
spazio nero attorno. A ogni esecuzione la corolla usa una sola tinta HSV
casuale tra rosso e oro (`0.0`-`0.16`); varia solo il valore di luminosità
calcolato dallo shading locale. Il gambo resta sempre verde.

Ogni esecuzione crea un nuovo stato casuale tramite `random`: il rumore dei
bordi, la rotazione della corolla, le dimensioni dei petali, la curva e lo
spessore del gambo e i jitter cromatici cambiano senza modificare la griglia,
la risoluzione o il contrasto.

La logica è divisa in moduli per facilitare l'aggiunta di altri fiori:

- `ascii_renderer.py`: griglia, font, depth buffer, shading e rendering;
- `poppy.py`: superfici 3D, petali sovrapposti, stami e gambo;
- `ascii_art.py`: punto di ingresso e salvataggio del PNG.
