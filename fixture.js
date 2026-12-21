import { movie } from "./animation.js";
import { deflateSync } from "node:zlib";
import sharp from "sharp";
export async function sample(version = "2.0") {
  const image = await sharp({
    create: { width: 300, height: 300, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  return deflateSync(
    movie
      .encode({
        version,
        params: { width: 300, height: 300, fps: 10, frames: 2 },
        images: { test: image },
        sprites: [
          {
            key: "test",
            frames: [1, 0.75].map((alpha) => ({
              alpha,
              layout: { width: 300, height: 300 },
              transform: { a: 1, d: 1 },
            })),
          },
        ],
      })
      .finish(),
  );
}
