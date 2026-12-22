import diceIconUrl from "../assets/sprites/dice-icon.png";
import herbariumBookIconUrl from "../assets/sprites/herbarium-book-icon.png";
import {
  ADAPTIVE_MAX_FIXED_COUNT,
  ADAPTIVE_MIN_FIXED_COUNT,
  FILLER_SPECIES,
  HERO_MAX_COUNT,
  HERO_MIN_COUNT,
  HERO_SPECIES,
  SECONDARY_SPECIES,
  cloneBouquetSelection,
  hasSelectedFlowers,
  type BouquetSelection,
  type FillerSpecies,
  type HeroSpecies,
  type SecondarySpecies,
} from "../flowers/bouquet/selection.ts";
import { getSpeciesSprite } from "../flowers/catalog.ts";
import type { FlowerSpeciesId } from "../flowers/core/types.ts";
import {
  getLocalizedSpeciesLabel,
  getMessages,
  type Language,
} from "./i18n.ts";

export interface BouquetPanelCallbacks {
  onChange?: (selection: BouquetSelection) => void;
  onGenerate: (selection: BouquetSelection) => void;
  onNewSeed: (selection: BouquetSelection) => void;
}

export interface BouquetPanelController {
  element: HTMLElement;
  setSeed: (seed: number) => void;
  setSelection: (selection: BouquetSelection) => void;
  setLanguage: (language: Language) => void;
  setVisible: (visible: boolean) => void;
  destroy: () => void;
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

const CHEVRON_ICON = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 6.5L8 10L11.5 6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function createBouquetPanel(
  initialSelection: BouquetSelection,
  initialSeed: number,
  callbacks: BouquetPanelCallbacks,
  initialLanguage: Language = "it",
): BouquetPanelController {
  const isMobileViewport = (): boolean =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 768px)").matches;

  let state = cloneBouquetSelection(initialSelection);
  let collapsed = true;
  let language: Language = initialLanguage;

  const panel = document.createElement("aside");
  panel.className = "bouquet-panel";

  const stopEvent = (event: Event): void => {
    event.stopPropagation();
  };
  for (const eventName of ISOLATED_EVENTS) {
    panel.addEventListener(eventName, stopEvent);
  }

  // === HEADER ===
  const header = document.createElement("header");
  header.className = "bouquet-panel__header";

  const headerMeta = document.createElement("div");
  headerMeta.className = "bouquet-panel__header-meta";

  const headerSprite = document.createElement("img");
  headerSprite.className = "bouquet-panel__header-sprite";
  headerSprite.src = herbariumBookIconUrl;
  headerSprite.alt = "";
  headerSprite.width = 29;
  headerSprite.height = 18;
  headerSprite.draggable = false;

  const title = document.createElement("h2");
  title.className = "bouquet-panel__title";

  const activeSummary = document.createElement("span");
  activeSummary.className = "bouquet-panel__summary";

  headerMeta.append(headerSprite, title, activeSummary);

  const toggleCollapseBtn = document.createElement("button");
  toggleCollapseBtn.type = "button";
  toggleCollapseBtn.className = "bouquet-panel__collapse-btn";
  toggleCollapseBtn.setAttribute("aria-expanded", "true");
  toggleCollapseBtn.innerHTML = CHEVRON_ICON;

  header.append(headerMeta, toggleCollapseBtn);
  panel.appendChild(header);

  // === SCROLLABLE BODY ===
  const body = document.createElement("div");
  body.className = "bouquet-panel__body";
  panel.appendChild(body);

  // Controls map for syncing state & language -> DOM
  const heroControls = new Map<
    HeroSpecies,
    {
      checkbox: HTMLInputElement;
      select: HTMLSelectElement;
      row: HTMLDivElement;
      nameSpan: HTMLSpanElement;
    }
  >();
  const secondaryControls = new Map<
    SecondarySpecies,
    {
      checkbox: HTMLInputElement;
      select: HTMLSelectElement;
      row: HTMLDivElement;
      nameSpan: HTMLSpanElement;
      autoOption: HTMLOptionElement;
    }
  >();
  const fillerControls = new Map<
    FillerSpecies,
    {
      checkbox: HTMLInputElement;
      select: HTMLSelectElement;
      row: HTMLDivElement;
      nameSpan: HTMLSpanElement;
      autoOption: HTMLOptionElement;
    }
  >();

  const buildSection = (): {
    section: HTMLElement;
    headingEl: HTMLHeadingElement;
    countLabel: HTMLSpanElement;
    list: HTMLDivElement;
  } => {
    const section = document.createElement("section");
    section.className = "bouquet-panel__section";

    const sectionHeader = document.createElement("div");
    sectionHeader.className = "bouquet-panel__section-header";

    const headingEl = document.createElement("h3");
    headingEl.className = "bouquet-panel__section-title";

    const countLabel = document.createElement("span");
    countLabel.className = "bouquet-panel__section-count";

    sectionHeader.append(headingEl, countLabel);

    const list = document.createElement("div");
    list.className = "bouquet-panel__list";

    section.append(sectionHeader, list);
    return { section, headingEl, countLabel, list };
  };

  const buildFlowerToggle = (
    species: FlowerSpeciesId,
    role: "hero" | "secondary" | "filler",
  ): {
    label: HTMLLabelElement;
    checkbox: HTMLInputElement;
    nameSpan: HTMLSpanElement;
  } => {
    const label = document.createElement("label");
    label.className = "bouquet-panel__toggle";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "bouquet-panel__checkbox";
    checkbox.dataset.role = role;
    checkbox.dataset.species = species;

    const spriteBox = document.createElement("span");
    spriteBox.className = "bouquet-panel__sprite-box";

    const spriteImg = document.createElement("img");
    spriteImg.className = "bouquet-panel__sprite";
    spriteImg.src = getSpeciesSprite(species);
    spriteImg.alt = "";
    spriteImg.width = 32;
    spriteImg.height = 32;
    spriteImg.loading = "lazy";
    spriteImg.decoding = "async";
    spriteImg.draggable = false;
    spriteBox.appendChild(spriteImg);

    const nameSpan = document.createElement("span");
    nameSpan.className = "bouquet-panel__name";

    label.append(checkbox, spriteBox, nameSpan);
    return { label, checkbox, nameSpan };
  };

  const emitChange = (): void => {
    syncValidationAndRows();
    callbacks.onChange?.(cloneBouquetSelection(state));
  };

  // === HERO SECTION ===
  const hero = buildSection();
  for (const species of HERO_SPECIES) {
    const row = document.createElement("div");
    row.className = "bouquet-panel__row";

    const { label, checkbox, nameSpan } = buildFlowerToggle(species, "hero");

    const select = document.createElement("select");
    select.className = "bouquet-panel__select";
    select.dataset.role = "hero";
    select.dataset.species = species;

    for (let count = HERO_MIN_COUNT; count <= HERO_MAX_COUNT; count += 1) {
      const option = document.createElement("option");
      option.value = String(count);
      option.textContent = String(count);
      select.appendChild(option);
    }

    checkbox.addEventListener("change", () => {
      const current = state.hero[species];
      if (checkbox.checked) {
        const nextCount =
          current.count && current.count >= 1 ? current.count : 1;
        state.hero[species] = { enabled: true, count: nextCount };
      } else {
        state.hero[species] = { enabled: false, count: 0 };
      }
      emitChange();
    });

    select.addEventListener("change", () => {
      const count = Number.parseInt(select.value, 10);
      if (count <= 0) {
        state.hero[species] = { enabled: false, count: 0 };
      } else {
        state.hero[species] = { enabled: true, count };
      }
      emitChange();
    });

    row.append(label, select);
    hero.list.appendChild(row);
    heroControls.set(species, { checkbox, select, row, nameSpan });
  }
  body.appendChild(hero.section);

  // Helper for Secondary / Filler sections
  const buildAdaptiveSelect = (): {
    select: HTMLSelectElement;
    autoOption: HTMLOptionElement;
  } => {
    const select = document.createElement("select");
    select.className = "bouquet-panel__select";

    const autoOption = document.createElement("option");
    autoOption.value = "auto";
    select.appendChild(autoOption);

    for (
      let count = ADAPTIVE_MIN_FIXED_COUNT;
      count <= ADAPTIVE_MAX_FIXED_COUNT;
      count += 1
    ) {
      const option = document.createElement("option");
      option.value = String(count);
      option.textContent = String(count);
      select.appendChild(option);
    }

    return { select, autoOption };
  };

  // === SECONDARY SECTION ===
  const secondary = buildSection();
  for (const species of SECONDARY_SPECIES) {
    const row = document.createElement("div");
    row.className = "bouquet-panel__row";

    const { label, checkbox, nameSpan } = buildFlowerToggle(
      species,
      "secondary",
    );

    const { select, autoOption } = buildAdaptiveSelect();
    select.dataset.role = "secondary";
    select.dataset.species = species;

    checkbox.addEventListener("change", () => {
      const current = state.secondary[species];
      state.secondary[species] = {
        enabled: checkbox.checked,
        ...(current.count !== undefined ? { count: current.count } : {}),
      };
      emitChange();
    });

    select.addEventListener("change", () => {
      const nextCount =
        select.value === "auto" ? undefined : Number.parseInt(select.value, 10);
      state.secondary[species] = {
        enabled: true,
        ...(nextCount !== undefined ? { count: nextCount } : {}),
      };
      emitChange();
    });

    row.append(label, select);
    secondary.list.appendChild(row);
    secondaryControls.set(species, {
      checkbox,
      select,
      row,
      nameSpan,
      autoOption,
    });
  }
  body.appendChild(secondary.section);

  // === FILLER SECTION ===
  const filler = buildSection();
  for (const species of FILLER_SPECIES) {
    const row = document.createElement("div");
    row.className = "bouquet-panel__row";

    const { label, checkbox, nameSpan } = buildFlowerToggle(species, "filler");

    const { select, autoOption } = buildAdaptiveSelect();
    select.dataset.role = "filler";
    select.dataset.species = species;

    checkbox.addEventListener("change", () => {
      const current = state.filler[species];
      state.filler[species] = {
        enabled: checkbox.checked,
        ...(current.count !== undefined ? { count: current.count } : {}),
      };
      emitChange();
    });

    select.addEventListener("change", () => {
      const nextCount =
        select.value === "auto" ? undefined : Number.parseInt(select.value, 10);
      state.filler[species] = {
        enabled: true,
        ...(nextCount !== undefined ? { count: nextCount } : {}),
      };
      emitChange();
    });

    row.append(label, select);
    filler.list.appendChild(row);
    fillerControls.set(species, {
      checkbox,
      select,
      row,
      nameSpan,
      autoOption,
    });
  }
  body.appendChild(filler.section);

  // === VALIDATION MESSAGE ===
  const warningEl = document.createElement("div");
  warningEl.className = "bouquet-panel__warning";
  warningEl.setAttribute("role", "alert");
  panel.appendChild(warningEl);

  // === FOOTER: SEED + ACTIONS ===
  const footer = document.createElement("footer");
  footer.className = "bouquet-panel__footer";

  const seedRow = document.createElement("div");
  seedRow.className = "bouquet-panel__seed";

  const seedLabel = document.createElement("span");
  seedLabel.className = "bouquet-panel__seed-label";

  const seedValue = document.createElement("code");
  seedValue.className = "bouquet-panel__seed-value";
  seedValue.textContent = `n° ${initialSeed}`;

  seedRow.append(seedLabel, seedValue);

  const actions = document.createElement("div");
  actions.className = "bouquet-panel__actions";

  const generateBtn = document.createElement("button");
  generateBtn.type = "button";
  generateBtn.className = "bouquet-panel__btn bouquet-panel__btn--primary";

  const newSeedBtn = document.createElement("button");
  newSeedBtn.type = "button";
  newSeedBtn.className = "bouquet-panel__btn bouquet-panel__btn--icon";

  const diceSprite = document.createElement("img");
  diceSprite.className = "bouquet-panel__dice-sprite";
  diceSprite.src = diceIconUrl;
  diceSprite.alt = "";
  diceSprite.width = 20;
  diceSprite.height = 22;
  diceSprite.draggable = false;
  newSeedBtn.appendChild(diceSprite);

  generateBtn.addEventListener("click", () => {
    if (!hasSelectedFlowers(state)) return;
    callbacks.onGenerate(cloneBouquetSelection(state));
    if (isMobileViewport()) {
      setCollapsed(true);
    }
  });

  newSeedBtn.addEventListener("click", () => {
    if (!hasSelectedFlowers(state)) return;
    callbacks.onNewSeed(cloneBouquetSelection(state));
  });

  actions.append(generateBtn, newSeedBtn);
  footer.append(seedRow, actions);
  panel.appendChild(footer);

  const syncCollapseLabel = (): void => {
    const msg = getMessages(language);
    const labelText = collapsed ? msg.expandPanel : msg.collapsePanel;
    toggleCollapseBtn.setAttribute("aria-label", labelText);
    toggleCollapseBtn.title = labelText;
  };

  // Collapse / expand toggle
  const setCollapsed = (nextCollapsed: boolean): void => {
    collapsed = nextCollapsed;
    panel.classList.toggle("bouquet-panel--collapsed", collapsed);
    toggleCollapseBtn.setAttribute("aria-expanded", String(!collapsed));
    syncCollapseLabel();
  };

  header.addEventListener("click", (event) => {
    if (toggleCollapseBtn.contains(event.target as Node)) return;
    setCollapsed(!collapsed);
  });

  toggleCollapseBtn.addEventListener("click", () => {
    setCollapsed(!collapsed);
  });

  const syncLanguage = (): void => {
    const msg = getMessages(language);
    panel.setAttribute("aria-label", msg.panelAriaLabel);
    title.textContent = msg.title;
    hero.headingEl.textContent = msg.sectionPrimary;
    secondary.headingEl.textContent = msg.sectionSecondary;
    filler.headingEl.textContent = msg.sectionFiller;
    warningEl.textContent = msg.emptyWarning;
    seedLabel.textContent = msg.seedLabel;
    generateBtn.textContent = msg.generateButton;
    newSeedBtn.title = msg.newSeedTitle;
    newSeedBtn.setAttribute("aria-label", msg.newSeedAria);
    syncCollapseLabel();

    for (const [species, ctrl] of heroControls) {
      const label = getLocalizedSpeciesLabel(species, language);
      ctrl.nameSpan.textContent = label;
      ctrl.nameSpan.title = label;
      ctrl.select.setAttribute("aria-label", msg.formatHeroQuantityAria(label));
    }

    for (const [species, ctrl] of secondaryControls) {
      const label = getLocalizedSpeciesLabel(species, language);
      ctrl.nameSpan.textContent = label;
      ctrl.nameSpan.title = label;
      ctrl.autoOption.textContent = msg.autoOption;
      ctrl.select.setAttribute(
        "aria-label",
        msg.formatRoleQuantityAria(label, msg.sectionSecondary),
      );
    }

    for (const [species, ctrl] of fillerControls) {
      const label = getLocalizedSpeciesLabel(species, language);
      ctrl.nameSpan.textContent = label;
      ctrl.nameSpan.title = label;
      ctrl.autoOption.textContent = msg.autoOption;
      ctrl.select.setAttribute(
        "aria-label",
        msg.formatRoleQuantityAria(label, msg.sectionFiller),
      );
    }
  };

  const syncValidationAndRows = (): void => {
    let heroActive = 0;
    for (const [species, ctrl] of heroControls) {
      const item = state.hero[species];
      const active = item.enabled && (item.count ?? 0) >= 1;
      if (active) heroActive += 1;
      ctrl.checkbox.checked = active;
      ctrl.select.value = String(active ? (item.count ?? 1) : 0);
      ctrl.row.classList.toggle("bouquet-panel__row--disabled", !active);
    }

    let secondaryActive = 0;
    for (const [species, ctrl] of secondaryControls) {
      const item = state.secondary[species];
      if (item.enabled) secondaryActive += 1;
      ctrl.checkbox.checked = item.enabled;
      ctrl.select.value = item.count === undefined ? "auto" : String(item.count);
      ctrl.row.classList.toggle("bouquet-panel__row--disabled", !item.enabled);
    }

    let fillerActive = 0;
    for (const [species, ctrl] of fillerControls) {
      const item = state.filler[species];
      if (item.enabled) fillerActive += 1;
      ctrl.checkbox.checked = item.enabled;
      ctrl.select.value = item.count === undefined ? "auto" : String(item.count);
      ctrl.row.classList.toggle("bouquet-panel__row--disabled", !item.enabled);
    }

    const totalActive = heroActive + secondaryActive + fillerActive;
    hero.countLabel.textContent = `${heroActive}/${HERO_SPECIES.length}`;
    secondary.countLabel.textContent = `${secondaryActive}/${SECONDARY_SPECIES.length}`;
    filler.countLabel.textContent = `${fillerActive}/${FILLER_SPECIES.length}`;
    activeSummary.textContent =
      getMessages(language).formatSpeciesCount(totalActive);

    const valid = hasSelectedFlowers(state);
    warningEl.hidden = valid;
    generateBtn.disabled = !valid;
    newSeedBtn.disabled = !valid;
  };

  setCollapsed(collapsed);
  syncLanguage();
  syncValidationAndRows();

  return {
    element: panel,
    setSeed: (seed: number) => {
      seedValue.textContent = `n° ${seed}`;
    },
    setSelection: (next: BouquetSelection) => {
      state = cloneBouquetSelection(next);
      syncValidationAndRows();
    },
    setLanguage: (next: Language) => {
      language = next;
      syncLanguage();
      syncValidationAndRows();
    },
    setVisible: (visible: boolean) => {
      panel.hidden = !visible;
      if (!visible) {
        setCollapsed(true);
      }
    },
    destroy: () => {
      for (const eventName of ISOLATED_EVENTS) {
        panel.removeEventListener(eventName, stopEvent);
      }
      panel.remove();
    },
  };
}
