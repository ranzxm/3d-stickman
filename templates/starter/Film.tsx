// Starter Film Entry (binds StarterWorld + story timeline to reusable engine/FilmRoot).
import React, { useCallback } from "react";
import { FilmRoot } from "../../engine/FilmRoot";
import type { GLBKit } from "../../engine/glb";
import { W, H, FPS, STYLE } from "./format";
import { TOTAL, SHOTS, layersAt, dofAt, flashAlphaAt, fadeBlackAlphaAt, irisAt } from "./story";
import { StarterWorld, loadStarterAssets } from "./world";

export const FILM_FRAMES = TOTAL;
export const FILM_W = W;
export const FILM_H = H;
export const FILM_FPS = FPS;

export const FilmShort: React.FC = () => {
  const createWorld = useCallback((kit: GLBKit) => new StarterWorld(kit), []);
  const lightForShot = useCallback((id: number) => SHOTS[id - 1].light, []);

  return (
    <FilmRoot
      style={STYLE}
      width={W}
      height={H}
      loadAssets={loadStarterAssets}
      createWorld={createWorld}
      lightForShot={lightForShot}
      layersAt={layersAt}
      dofAt={dofAt}
      flashAlphaAt={flashAlphaAt}
      fadeBlackAlphaAt={fadeBlackAlphaAt}
      irisAt={irisAt}
    />
  );
};
