import type { FlowerModule } from "../../core/types.ts";
import { lavenderGenerator } from "./generator.ts";
import { lavender3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const lavenderModule: FlowerModule = {
  type: "lavender",
  label: "Lavanda",
  allowedRoles: ["filler"],
  generator: lavenderGenerator,
  scene3d: lavender3DBuilder,
  previewCamera: {
    distance: 9.2,
    elevation: 0.36,
    targetY: 0.55,
  },
};
