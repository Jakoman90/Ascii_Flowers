# 🎛️ UI Panel, Gift Flow, Sprites & Localization

<p>
  <img src="https://img.shields.io/badge/Theme-Dark%20Herbarium-12110f?style=flat-square" alt="Dark Herbarium Theme" />
  <img src="https://img.shields.io/badge/Fonts-Self--Hosted%20WOFF2-7da884?style=flat-square" alt="Self-Hosted WOFF2 Fonts" />
  <img src="https://img.shields.io/badge/Share-Binary%20Deflate%20%23token-e56b63?style=flat-square" alt="Binary Deflate Hash Token" />
  <img src="https://img.shields.io/badge/i18n-IT%20%7C%20ENG-efe9de?style=flat-square&labelColor=1c1a17" alt="IT | ENG" />
</p>

The `src/ui/` and `src/styles/` directories implement the bouquet composition overlay, gift composer and postcard modal, recipient sealed-envelope reveal overlay, compact `#<token>` URL codec, pixel-art sprites, self-hosted typography, and live `IT` / `ENG` localization.

## Modules

| File | Responsibility |
| :--- | :--- |
| `src/ui/bouquetPanel.ts` | `createBouquetPanel` builds the collapsible left-side herbarium composition panel (`Principali` / `Primary`, `Secondari` / `Secondary`, `Riempitivi` / `Fillers`), herbarium book header sprite, quantity selectors, live species counter, empty-selection guard, and sticky `Seed` + shuffle/generate footer. |
| `src/ui/giftModal.ts` | `createGiftComposer` builds the floating bottom action bar (quick-shuffle dice button + gift composer trigger) and the gift modal with `To` / `From` / `Message` fields, live `9:16` Story / `4:5` Post postcard preview, mobile `Write` / `Preview` tabs, PNG download / Web Share, and compact `#<token>` link copy. |
| `src/ui/giftOverlay.ts` | `createGiftOverlay` renders the recipient gift-opening flow: full-screen pixel-art sealed envelope (`envelope-sealed.png`), radial ASCII reveal trigger, and cream florist enclosure card with botanical stamp (`botanical-stamp.png`), typewriter message animation, minimize/dismiss controls, and `Save Postcard` hand-off. |
| `src/ui/giftUrl.ts` | Compact v1 binary + `deflate-raw` (`CompressionStream` / `DecompressionStream`) + base64url `#<token>` encoder/decoder (`encodeSharedBouquetToken`, `decodeSharedBouquetToken`, `buildShareableGiftUrl`, `parseSharedStateFromLocation`), input normalization/limits (`MAX_RECIPIENT_LENGTH = 40`, `MAX_SENDER_LENGTH = 40`, `MAX_MESSAGE_LENGTH = 200`), and `sessionStorage` active shared session persistence (`ascii-flowers.active-shared-gift.v1`). |
| `src/ui/i18n.ts` | `createLanguageToggle` (top-right `IT` / `ENG` switcher), `MESSAGES` UI dictionary, `SPECIES_LABELS` for all 14 species, and `localStorage` persistence (`ascii-flowers.language.v1`). |
| `src/styles/fonts.css` | Local `@font-face` rules for `Instrument Sans` (`400–700`), `Instrument Serif` (`400` normal & italic), and `IBM Plex Mono` (`400`, `500`) from `src/assets/fonts/*.woff2`. |
| `src/styles/style.css` | Warm dark herbarium design system (`#12110f` surface, `#efe9de` primary ink, `#7da884` moss accent, 4px spatial grid), responsive desktop/mobile layout, gift modal / sealed envelope / enclosure-card styling, `tabular-nums`, and `prefers-reduced-motion` support. |

## Key Behaviors

- **Event Isolation**: All overlay surfaces (`.bouquet-panel`, `.lang-toggle`, `.gift-bar`, `.gift-modal`, `.gift-envelope`, and `.gift-note`) intercept `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `wheel`, `dblclick`, `touchstart`, and `touchmove` with `stopPropagation()` so interacting with controls never rotates or zooms the 3D bouquet behind them.
- **🌼 Unboxed Pixel-Art Sprites**: Each flower row renders its `32 × 32` sprite from `getSpeciesSprite(species)` (`src/flowers/catalog.ts`) directly next to the localized species name, dimming and desaturating when unchecked. Custom UI pixel-art sprites live in `src/assets/sprites/` (`herbarium-book-icon.png`, `dice-icon.png`, `letter-icon.png`, `envelope-sealed.png`, and `botanical-stamp.png`).
- **🌐 Live Language Switching**: Calling `panel.setLanguage(lang)`, `giftComposer.setLanguage(lang)`, and `giftOverlay.setLanguage(lang)` updates all headings, flower names, `Auto` option labels, gift modal/overlay copy, aria-labels, and active species counts in place without resetting the user's current bouquet selection or scroll position.
