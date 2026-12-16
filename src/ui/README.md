# 🎛️ UI Panel, Sprites & Localization

<p>
  <img src="https://img.shields.io/badge/Theme-Dark%20Herbarium-12110f?style=flat-square" alt="Dark Herbarium Theme" />
  <img src="https://img.shields.io/badge/Fonts-Self--Hosted%20WOFF2-7da884?style=flat-square" alt="Self-Hosted WOFF2 Fonts" />
  <img src="https://img.shields.io/badge/i18n-IT%20%7C%20ENG-efe9de?style=flat-square&labelColor=1c1a17" alt="IT | ENG" />
</p>

The `src/ui/` and `src/styles/` directories implement the bouquet composition overlay, pixel-art flower sprites, self-hosted typography, and live `IT` / `ENG` localization.

## Modules

| File | Responsibility |
| :--- | :--- |
| `src/ui/bouquetPanel.ts` | `createBouquetPanel` builds the collapsible left-side composition panel (`Principali` / `Primary`, `Secondari` / `Secondary`, `Riempitivi` / `Fillers`), quantity selectors, live species counter, empty-selection guard, and sticky `Seed` + action footer. |
| `src/ui/i18n.ts` | `createLanguageToggle` (top-right `IT` / `ENG` switcher), `MESSAGES` UI dictionary, `SPECIES_LABELS` for all 14 species, and `localStorage` persistence (`ascii-flowers.language.v1`). |
| `src/styles/fonts.css` | Local `@font-face` rules for `Instrument Sans` (`400–700`) and `IBM Plex Mono` (`400`, `500`) from `src/assets/fonts/*.woff2`. |
| `src/styles/style.css` | Warm dark herbarium design system (`#12110f` surface, `#efe9de` primary ink, `#7da884` moss accent, 4px spatial grid, `tabular-nums`, `prefers-reduced-motion` support). |

## Key Behaviors

- **Event Isolation**: Both `.bouquet-panel` and `.lang-toggle` intercept `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `wheel`, `dblclick`, `touchstart`, and `touchmove` with `stopPropagation()` so interacting with controls never rotates or zooms the 3D bouquet behind them.
- **🌼 Unboxed Pixel-Art Sprites**: Each flower row renders its `32 × 32` sprite from `getSpeciesSprite(species)` (`src/flowers/catalog.ts`) directly next to the localized species name, dimming and desaturating when unchecked.
- **🌐 Live Language Switching**: Calling `panel.setLanguage(lang)` updates all headings, flower names, `Auto` option labels, aria-labels, and active species counts in place without resetting the user's current bouquet selection or scroll position.
