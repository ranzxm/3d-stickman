// Centralized format, framerate, and visual style types for 3D Stickman v3.0.
export type Format = "9:16" | "16:9";
export type VisualStyle = "stylized3d" | "toon2d";

export const FPS = 30;

export function dimensionsFor(format: Format): { W: number; H: number; ASPECT: number } {
  const W = format === "9:16" ? 1080 : 1920;
  const H = format === "9:16" ? 1920 : 1080;
  return { W, H, ASPECT: W / H };
}
