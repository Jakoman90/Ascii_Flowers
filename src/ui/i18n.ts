import type { FlowerSpeciesId } from "../flowers/core/types.ts";

export type Language = "it" | "en";

const LANGUAGE_STORAGE_KEY = "ascii-flowers.language.v1";

export interface UiMessages {
  panelAriaLabel: string;
  title: string;
  formatSpeciesCount: (count: number) => string;
  collapsePanel: string;
  expandPanel: string;
  sectionPrimary: string;
  sectionSecondary: string;
  sectionFiller: string;
  autoOption: string;
  formatHeroQuantityAria: (speciesName: string) => string;
  formatRoleQuantityAria: (speciesName: string, sectionName: string) => string;
  emptyWarning: string;
  seedLabel: string;
  generateButton: string;
  newSeedTitle: string;
  newSeedAria: string;
  languageSwitchAria: string;
  // Gift & Postcard UI
  giftBarButton: string;
  giftBarAria: string;
  quickShuffleAria: string;
  giftModalTitle: string;
  giftModalPostcardOnlyTitle: string;
  giftModalModeHint: string;
  giftCopyLinkTitle: string;
  giftDownloadTitle: string;
  giftModalCloseAria: string;
  giftTabWrite: string;
  giftTabPreview: string;
  giftToLabel: string;
  giftToPlaceholder: string;
  giftMessageLabel: string;
  giftMessagePlaceholder: string;
  giftFromLabel: string;
  giftFromPlaceholder: string;
  giftFormatLabel: string;
  giftFormatStory: string;
  giftFormatPost: string;
  giftShareButton: string;
  giftCopyLinkButton: string;
  giftCopiedButtonLabel: string;
  giftDownloadButton: string;
  giftCopiedFeedback: string;
  giftCopyFailedFeedback: string;
  giftDownloadedFeedback: string;
  giftSharedFeedback: string;
  giftShareTitle: string;
  formatShareText: (to: string, from: string) => string;
  // Envelope & Received Note
  envelopeDefaultHeader: string;
  formatEnvelopeTo: (to: string) => string;
  formatEnvelopeFrom: (from: string) => string;
  envelopeOpenButton: string;
  noteCollapseAria: string;
  noteExpandAria: string;
  noteSavePostcardButton: string;
  noteReplyButton: string;
  rotateHint: string;
  recipeButtonLabel: string;
  recipeTitle: string;
}

const MESSAGES: Record<Language, UiMessages> = {
  it: {
    panelAriaLabel: "Composizione del bouquet",
    title: "Bouquet",
    formatSpeciesCount: (count) =>
      count === 1 ? "1 specie" : `${count} specie`,
    collapsePanel: "Comprimi pannello",
    expandPanel: "Espandi pannello",
    sectionPrimary: "Principali",
    sectionSecondary: "Secondari",
    sectionFiller: "Riempitivi",
    autoOption: "Auto",
    formatHeroQuantityAria: (name) => `Quantità di ${name}`,
    formatRoleQuantityAria: (name, section) => `Quantità di ${name} (${section})`,
    emptyWarning: "Seleziona almeno un fiore per comporre il bouquet",
    seedLabel: "Seed",
    generateButton: "Genera bouquet",
    newSeedTitle: "Nuovo seed",
    newSeedAria: "Genera con un nuovo seed",
    languageSwitchAria: "Seleziona lingua",
    giftBarButton: "Regala",
    giftBarAria: "Scrivi un biglietto o crea una cartolina",
    quickShuffleAria: "Nuovo bouquet casuale",
    giftModalTitle: "Regala questo bouquet",
    giftModalPostcardOnlyTitle: "Cartolina del bouquet",
    giftModalModeHint:
      "Il link invia il bouquet 3D con busta animata · La cartolina è un'immagine PNG.",
    giftCopyLinkTitle:
      "Copia il link al bouquet 3D interattivo con busta animata",
    giftDownloadTitle: "Scarica la cartolina come immagine PNG",
    giftModalCloseAria: "Chiudi",
    giftTabWrite: "Biglietto",
    giftTabPreview: "Cartolina",
    giftToLabel: "Per",
    giftToPlaceholder: "Giulia",
    giftMessageLabel: "Dedica",
    giftMessagePlaceholder: "Scrivi qualche riga da allegare ai fiori…",
    giftFromLabel: "Da",
    giftFromPlaceholder: "Il tuo nome",
    giftFormatLabel: "Formato cartolina",
    giftFormatStory: "Storie 9:16",
    giftFormatPost: "Post 4:5",
    giftShareButton: "Condividi",
    giftCopyLinkButton: "Copia link",
    giftCopiedButtonLabel: "Copiato ✓",
    giftDownloadButton: "Salva cartolina",
    giftCopiedFeedback: "Link copiato negli appunti",
    giftCopyFailedFeedback: "Impossibile copiare il link",
    giftDownloadedFeedback: "Cartolina salvata",
    giftSharedFeedback: "Condiviso",
    giftShareTitle: "C'è un regalo per te",
    formatShareText: (to, from) => {
      if (to && from) return `C'è un regalo per ${to}, da ${from}`;
      if (to) return `C'è un regalo per ${to}`;
      if (from) return `C'è un regalo per te, da ${from}`;
      return "C'è un regalo per te";
    },
    envelopeDefaultHeader: "Un bouquet per te",
    formatEnvelopeTo: (to) => `Per ${to}`,
    formatEnvelopeFrom: (from) => `da ${from}`,
    envelopeOpenButton: "Apri il bouquet",
    noteCollapseAria: "Chiudi biglietto",
    noteExpandAria: "Riapri biglietto",
    noteSavePostcardButton: "Salva cartolina",
    noteReplyButton: "Crea il tuo",
    rotateHint: "Trascina per ruotare",
    recipeButtonLabel: "Fiori",
    recipeTitle: "Fiori in questo bouquet",
  },
  en: {
    panelAriaLabel: "Bouquet composition",
    title: "Bouquet",
    formatSpeciesCount: (count) =>
      count === 1 ? "1 species" : `${count} species`,
    collapsePanel: "Collapse panel",
    expandPanel: "Expand panel",
    sectionPrimary: "Primary",
    sectionSecondary: "Secondary",
    sectionFiller: "Fillers",
    autoOption: "Auto",
    formatHeroQuantityAria: (name) => `Quantity of ${name}`,
    formatRoleQuantityAria: (name, section) => `Quantity of ${name} (${section})`,
    emptyWarning: "Select at least one flower to compose the bouquet",
    seedLabel: "Seed",
    generateButton: "Generate bouquet",
    newSeedTitle: "New seed",
    newSeedAria: "Generate with a new seed",
    languageSwitchAria: "Select language",
    giftBarButton: "Gift",
    giftBarAria: "Write a card or save a postcard",
    quickShuffleAria: "New random bouquet",
    giftModalTitle: "Gift this bouquet",
    giftModalPostcardOnlyTitle: "Bouquet postcard",
    giftModalModeHint:
      "The link sends the 3D bouquet with an animated envelope · The postcard is a PNG image.",
    giftCopyLinkTitle:
      "Copy link to the interactive 3D bouquet with animated envelope",
    giftDownloadTitle: "Download the postcard as a PNG image",
    giftModalCloseAria: "Close",
    giftTabWrite: "Card",
    giftTabPreview: "Postcard",
    giftToLabel: "For",
    giftToPlaceholder: "Clara",
    giftMessageLabel: "Message",
    giftMessagePlaceholder: "Write a few lines to tuck into the bouquet…",
    giftFromLabel: "From",
    giftFromPlaceholder: "Your name",
    giftFormatLabel: "Postcard format",
    giftFormatStory: "Stories 9:16",
    giftFormatPost: "Post 4:5",
    giftShareButton: "Share",
    giftCopyLinkButton: "Copy link",
    giftCopiedButtonLabel: "Copied ✓",
    giftDownloadButton: "Save postcard",
    giftCopiedFeedback: "Link copied to clipboard",
    giftCopyFailedFeedback: "Could not copy link",
    giftDownloadedFeedback: "Postcard saved",
    giftSharedFeedback: "Shared",
    giftShareTitle: "There's a gift for you",
    formatShareText: (to, from) => {
      if (to && from) return `There's a gift for ${to}, from ${from}`;
      if (to) return `There's a gift for ${to}`;
      if (from) return `There's a gift for you, from ${from}`;
      return "There's a gift for you";
    },
    envelopeDefaultHeader: "A bouquet for you",
    formatEnvelopeTo: (to) => `For ${to}`,
    formatEnvelopeFrom: (from) => `from ${from}`,
    envelopeOpenButton: "Open bouquet",
    noteCollapseAria: "Fold card",
    noteExpandAria: "Open card",
    noteSavePostcardButton: "Save postcard",
    noteReplyButton: "Create yours",
    rotateHint: "Drag to rotate",
    recipeButtonLabel: "Flowers",
    recipeTitle: "Flowers in this bouquet",
  },
};

const SPECIES_LABELS: Record<Language, Record<FlowerSpeciesId, string>> = {
  it: {
    cornflower: "Fiordaliso",
    craspedia: "Craspedia",
    daisy: "Margherita",
    eucalyptus: "Eucalipto",
    gypsophila: "Gipsofila",
    lavender: "Lavanda",
    lily: "Giglio",
    peony: "Peonia",
    poppy: "Papavero",
    ranunculus: "Ranuncolo",
    rose: "Rosa da giardino",
    snapdragon: "Bocca di leone",
    sunflower: "Girasole",
    tulip: "Tulipano",
  },
  en: {
    cornflower: "Cornflower",
    craspedia: "Craspedia",
    daisy: "Daisy",
    eucalyptus: "Eucalyptus",
    gypsophila: "Baby's breath",
    lavender: "Lavender",
    lily: "Lily",
    peony: "Peony",
    poppy: "Poppy",
    ranunculus: "Ranunculus",
    rose: "Garden rose",
    snapdragon: "Snapdragon",
    sunflower: "Sunflower",
    tulip: "Tulip",
  },
};

export function getMessages(language: Language): UiMessages {
  return MESSAGES[language];
}

export function getLocalizedSpeciesLabel(
  species: FlowerSpeciesId,
  language: Language,
): string {
  return SPECIES_LABELS[language][species];
}

export function loadPersistedLanguage(): Language {
  if (typeof window === "undefined") return "it";
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored === "en" || stored === "it") {
      return stored;
    }
  } catch {
    // Ignore storage access errors.
  }
  return "it";
}

export function saveLanguage(language: Language): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

const ISOLATED_EVENTS = [
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
  "wheel",
  "dblclick",
  "touchstart",
  "touchmove",
] as const;

export interface LanguageToggleController {
  element: HTMLElement;
  setLanguage: (language: Language) => void;
  destroy: () => void;
}

export function createLanguageToggle(
  initialLanguage: Language,
  onChange: (language: Language) => void,
): LanguageToggleController {
  let current = initialLanguage;

  const container = document.createElement("div");
  container.className = "lang-toggle";
  container.setAttribute("role", "group");

  const stopEvent = (event: Event): void => {
    event.stopPropagation();
  };
  for (const eventName of ISOLATED_EVENTS) {
    container.addEventListener(eventName, stopEvent);
  }

  const itBtn = document.createElement("button");
  itBtn.type = "button";
  itBtn.className = "lang-toggle__btn";
  itBtn.textContent = "IT";

  const enBtn = document.createElement("button");
  enBtn.type = "button";
  enBtn.className = "lang-toggle__btn";
  enBtn.textContent = "ENG";

  const sync = (): void => {
    const msg = getMessages(current);
    container.setAttribute("aria-label", msg.languageSwitchAria);
    itBtn.classList.toggle("lang-toggle__btn--active", current === "it");
    enBtn.classList.toggle("lang-toggle__btn--active", current === "en");
    itBtn.setAttribute("aria-pressed", String(current === "it"));
    enBtn.setAttribute("aria-pressed", String(current === "en"));
  };

  itBtn.addEventListener("click", () => {
    if (current === "it") return;
    current = "it";
    sync();
    onChange("it");
  });

  enBtn.addEventListener("click", () => {
    if (current === "en") return;
    current = "en";
    sync();
    onChange("en");
  });

  container.append(itBtn, enBtn);
  sync();

  return {
    element: container,
    setLanguage: (next: Language) => {
      current = next;
      sync();
    },
    destroy: () => {
      for (const eventName of ISOLATED_EVENTS) {
        container.removeEventListener(eventName, stopEvent);
      }
      container.remove();
    },
  };
}
