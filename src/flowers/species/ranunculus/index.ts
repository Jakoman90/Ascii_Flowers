import type { FlowerModule } from "../../core/types.ts";
import { ranunculusGenerator } from "./generator.ts";
import { ranunculus3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const ranunculusModule: FlowerModule = {
  type: "ranunculus",
  label: "Ranuncolo",
  allowedRoles: ["secondary"],
  generator: ranunculusGenerator,
  scene3d: ranunculus3DBuilder,
  previewCamera: {
    distance: 6.4,
    elevation: 0.92,
    targetY: 0.25,
  },
};
