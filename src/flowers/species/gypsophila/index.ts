import type { FlowerModule } from "../../core/types.ts";
import { gypsophilaGenerator } from "./generator.ts";
import { gypsophila3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const gypsophilaModule: FlowerModule = {
  type: "gypsophila",
  label: "Gipsofila",
  allowedRoles: ["filler"],
  generator: gypsophilaGenerator,
  scene3d: gypsophila3DBuilder,
  previewCamera: {
    distance: 7.8,
    elevation: 0.44,
    targetY: 0.52,
  },
};
