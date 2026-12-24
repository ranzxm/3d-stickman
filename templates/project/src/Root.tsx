import React from "react";
import { Composition } from "remotion";
import { FilmShort, FILM_FRAMES, FILM_W, FILM_H, FILM_FPS } from "./videos/active/Film";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Film"
    component={FilmShort}
    durationInFrames={FILM_FRAMES}
    fps={FILM_FPS}
    width={FILM_W}
    height={FILM_H}
    defaultProps={{
      post: { comp: true, ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false },
    }}
  />
);
