import {
  ADAPTIVE_MAX_FIXED_COUNT,
  ADAPTIVE_MIN_FIXED_COUNT,
  HERO_MAX_COUNT,
  HERO_MIN_COUNT,
  cloneBouquetSelection,
  hasSelectedFlowers,
  type BouquetSelection,
  type FillerSpecies,
  type HeroSpecies,
  type SecondarySpecies,
} from "../flowers/registry.ts";

export interface BouquetPanelCallbacks {
  onChange: (selection: BouquetSelection) => void;
  onGenerate: (selection: BouquetSelection) => void;
  onNewSeed: (selection: BouquetSelection) => void;
}

export interface BouquetPanelController {
  element: HTMLElement;
  setSeed: (seed: number) => void;
  setSelection: (selection: BouquetSelection) => void;
  destroy: () => void;
}

const HERO_LABELS: Record<HeroSpecies, string> = {
  lily: "Giglio",
  sunflower: "Girasole",
};

const SECONDARY_LABELS: Record<SecondarySpecies, string> = {
  poppy: "Papavero",
  tulip: "Tulipano",
};

const FILLER_LABELS: Record<FillerSpecies, string> = {
  daisy: "Margherita",
  poppy: "Papavero",
  tulip: "Tulipano",
};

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

export function createBouquetPanel(
  initialSelection: BouquetSelection,
  initialSeed: number,
  callbacks: BouquetPanelCallbacks,
): BouquetPanelController {
  let state = cloneBouquetSelection(initialSelection);
  let collapsed = false;

  const panel = document.createElement("aside");
  panel.className = "bouquet-panel";
  panel.setAttribute("aria-label", "Controlli composizione bouquet");

  const stopEvent = (event: Event): void => {
    event.stopPropagation();
  };
  for (const eventName of ISOLATED_EVENTS) {
    panel.addEventListener(eventName, stopEvent);
  }

  // Header
  const header = document.createElement("div");
  header.className = "bouquet-panel__header";

  const title = document.createElement("span");
  title.className = "bouquet-panel__title";
  title.textContent = "COMPOSIZIONE BOUQUET";

  const toggleCollapseBtn = document.createElement("button");
  toggleCollapseBtn.type = "button";
  toggleCollapseBtn.className = "bouquet-panel__collapse-btn";
  toggleCollapseBtn.setAttribute("aria-expanded", "true");
  toggleCollapseBtn.title = "Chiudi pannello";
  toggleCollapseBtn.textContent = "Chiudi [−]";

  header.append(title, toggleCollapseBtn);
  panel.appendChild(header);

  // Body
  const body = document.createElement("div");
  body.className = "bouquet-panel__body";
  panel.appendChild(body);

  // Controls map for syncing state -> DOM
  const heroControls = new Map<
    HeroSpecies,
    { checkbox: HTMLInputElement; select: HTMLSelectElement; row: HTMLDivElement }
  >();
  const secondaryControls = new Map<
    SecondarySpecies,
    { checkbox: HTMLInputElement; select: HTMLSelectElement; row: HTMLDivElement }
  >();
  const fillerControls = new Map<
    FillerSpecies,
    { checkbox: HTMLInputElement; select: HTMLSelectElement; row: HTMLDivElement }
  >();

  const buildSection = (heading: string, subtitle: string): HTMLElement => {
    const section = document.createElement("section");
    section.className = "bouquet-panel__section";

    const sectionHeader = document.createElement("div");
    sectionHeader.className = "bouquet-panel__section-header";

    const h3 = document.createElement("h3");
    h3.className = "bouquet-panel__section-title";
    h3.textContent = heading;

    const note = document.createElement("span");
    note.className = "bouquet-panel__section-note";
    note.textContent = subtitle;

    sectionHeader.append(h3, note);
    section.appendChild(sectionHeader);
    return section;
  };

  const emitChange = (): void => {
    syncValidationAndRows();
    callbacks.onChange(cloneBouquetSelection(state));
  };

  // === HERO SECTION ===
  const heroSection = buildSection("Hero", "0–4 fiori");
  for (const species of ["lily", "sunflower"] as const) {
    const row = document.createElement("div");
    row.className = "bouquet-panel__row";

    const label = document.createElement("label");
    label.className = "bouquet-panel__toggle";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.role = "hero";
    checkbox.dataset.species = species;

    const nameSpan = document.createElement("span");
    nameSpan.textContent = HERO_LABELS[species];

    label.append(checkbox, nameSpan);

    const select = document.createElement("select");
    select.className = "bouquet-panel__select";
    select.setAttribute("aria-label", `Numero di ${HERO_LABELS[species]} (Hero)`);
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
    heroSection.appendChild(row);
    heroControls.set(species, { checkbox, select, row });
  }
  body.appendChild(heroSection);

  // Helper for Secondary / Filler sections
  const buildAdaptiveSelect = (ariaLabel: string): HTMLSelectElement => {
    const select = document.createElement("select");
    select.className = "bouquet-panel__select";
    select.setAttribute("aria-label", ariaLabel);

    const autoOption = document.createElement("option");
    autoOption.value = "auto";
    autoOption.textContent = "Auto";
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

    return select;
  };

  // === SECONDARY SECTION ===
  const secondarySection = buildSection("Secondary", "Auto o 1–12");
  for (const species of ["poppy", "tulip"] as const) {
    const row = document.createElement("div");
    row.className = "bouquet-panel__row";

    const label = document.createElement("label");
    label.className = "bouquet-panel__toggle";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.role = "secondary";
    checkbox.dataset.species = species;

    const nameSpan = document.createElement("span");
    nameSpan.textContent = SECONDARY_LABELS[species];

    label.append(checkbox, nameSpan);

    const select = buildAdaptiveSelect(
      `Modalità conteggio ${SECONDARY_LABELS[species]} (Secondary)`,
    );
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
    secondarySection.appendChild(row);
    secondaryControls.set(species, { checkbox, select, row });
  }
  body.appendChild(secondarySection);

  // === FILLER SECTION ===
  const fillerSection = buildSection("Filler", "Auto o 1–12");
  for (const species of ["daisy", "poppy", "tulip"] as const) {
    const row = document.createElement("div");
    row.className = "bouquet-panel__row";

    const label = document.createElement("label");
    label.className = "bouquet-panel__toggle";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.role = "filler";
    checkbox.dataset.species = species;

    const nameSpan = document.createElement("span");
    nameSpan.textContent = FILLER_LABELS[species];

    label.append(checkbox, nameSpan);

    const select = buildAdaptiveSelect(
      `Modalità conteggio ${FILLER_LABELS[species]} (Filler)`,
    );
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
    fillerSection.appendChild(row);
    fillerControls.set(species, { checkbox, select, row });
  }
  body.appendChild(fillerSection);

  // === VALIDATION MESSAGE ===
  const warningEl = document.createElement("div");
  warningEl.className = "bouquet-panel__warning";
  warningEl.setAttribute("role", "alert");
  warningEl.textContent = "Seleziona almeno un fiore per generare il bouquet.";
  body.appendChild(warningEl);

  // === FOOTER: SEED + ACTIONS ===
  const footer = document.createElement("div");
  footer.className = "bouquet-panel__footer";

  const seedRow = document.createElement("div");
  seedRow.className = "bouquet-panel__seed";

  const seedLabel = document.createElement("span");
  seedLabel.className = "bouquet-panel__seed-label";
  seedLabel.textContent = "Seed";

  const seedValue = document.createElement("code");
  seedValue.className = "bouquet-panel__seed-value";
  seedValue.textContent = String(initialSeed);

  seedRow.append(seedLabel, seedValue);

  const actions = document.createElement("div");
  actions.className = "bouquet-panel__actions";

  const generateBtn = document.createElement("button");
  generateBtn.type = "button";
  generateBtn.className = "bouquet-panel__btn bouquet-panel__btn--primary";
  generateBtn.textContent = "Genera bouquet";

  const newSeedBtn = document.createElement("button");
  newSeedBtn.type = "button";
  newSeedBtn.className = "bouquet-panel__btn";
  newSeedBtn.textContent = "Nuovo seed";

  generateBtn.addEventListener("click", () => {
    if (!hasSelectedFlowers(state)) return;
    callbacks.onGenerate(cloneBouquetSelection(state));
  });

  newSeedBtn.addEventListener("click", () => {
    if (!hasSelectedFlowers(state)) return;
    callbacks.onNewSeed(cloneBouquetSelection(state));
  });

  actions.append(generateBtn, newSeedBtn);
  footer.append(seedRow, actions);
  body.appendChild(footer);

  // Collapse / expand toggle (clicking header or button)
  const setCollapsed = (nextCollapsed: boolean): void => {
    collapsed = nextCollapsed;
    panel.classList.toggle("bouquet-panel--collapsed", collapsed);
    toggleCollapseBtn.setAttribute("aria-expanded", String(!collapsed));
    toggleCollapseBtn.title = collapsed ? "Apri pannello" : "Chiudi pannello";
    toggleCollapseBtn.textContent = collapsed ? "Apri [+]" : "Chiudi [−]";
  };

  header.addEventListener("click", (event) => {
    if (event.target === toggleCollapseBtn) return;
    setCollapsed(!collapsed);
  });

  toggleCollapseBtn.addEventListener("click", () => {
    setCollapsed(!collapsed);
  });

  const syncValidationAndRows = (): void => {
    for (const [species, ctrl] of heroControls) {
      const item = state.hero[species];
      const active = item.enabled && (item.count ?? 0) >= 1;
      ctrl.checkbox.checked = active;
      ctrl.select.value = String(active ? (item.count ?? 1) : 0);
      ctrl.row.classList.toggle("bouquet-panel__row--disabled", !active);
    }

    for (const [species, ctrl] of secondaryControls) {
      const item = state.secondary[species];
      ctrl.checkbox.checked = item.enabled;
      ctrl.select.value = item.count === undefined ? "auto" : String(item.count);
      ctrl.row.classList.toggle("bouquet-panel__row--disabled", !item.enabled);
    }

    for (const [species, ctrl] of fillerControls) {
      const item = state.filler[species];
      ctrl.checkbox.checked = item.enabled;
      ctrl.select.value = item.count === undefined ? "auto" : String(item.count);
      ctrl.row.classList.toggle("bouquet-panel__row--disabled", !item.enabled);
    }

    const valid = hasSelectedFlowers(state);
    warningEl.hidden = valid;
    generateBtn.disabled = !valid;
    newSeedBtn.disabled = !valid;
  };

  syncValidationAndRows();

  return {
    element: panel,
    setSeed: (seed: number) => {
      seedValue.textContent = String(seed);
    },
    setSelection: (next: BouquetSelection) => {
      state = cloneBouquetSelection(next);
      syncValidationAndRows();
    },
    destroy: () => {
      for (const eventName of ISOLATED_EVENTS) {
        panel.removeEventListener(eventName, stopEvent);
      }
      panel.remove();
    },
  };
}
