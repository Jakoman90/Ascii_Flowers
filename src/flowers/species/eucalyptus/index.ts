import type { FlowerModule } from "../../core/types.ts";
import { eucalyptusGenerator } from "./generator.ts";
import { eucalyptus3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const eucalyptusModule: FlowerModule = {
  type: "eucalyptus",
  label: "Eucalipto",
  allowedRoles: ["filler"],
  generator: eucalyptusGenerator,
  scene3d: eucalyptus3DBuilder,
  previewCamera: {
    distance: 8.8,
    elevation: 0.34,
    targetY: 0.68,
  },
};
