// Starter film format & visual style configuration (default 9:16 portrait + stylized3d Hybrid GLB).
import { dimensionsFor, FPS, type Format, type VisualStyle } from "../../engine/format";

export const FORMAT: Format = "9:16";
export const STYLE: VisualStyle = "stylized3d"; // "stylized3d" (Blender-EEVEE PBR + GLB) | "toon2d" (Vasa ink)
export const { W, H, ASPECT } = dimensionsFor(FORMAT);
export { FPS };
