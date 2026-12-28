import React, { useEffect, useRef, useState } from "react";
import { categories, dimensions } from "./categories.js";

export function Category({ initial, onPick }) {
  const [selected, set] = useState(
    Object.hasOwn(categories, initial) ? initial : "",
  );
  return (
    <label>
      Category
      <select
        name="category"
        value={selected}
        required
        onChange={(e) => {
          set(e.target.value);
          onPick?.(e.target.value);
        }}
      >
        <option value="" disabled>
          Select a category
        </option>
        {Object.keys(categories).map((name) => (
          <option value={name} key={name}>
            {name} — {dimensions(name)}
          </option>
        ))}
      </select>
      {selected && <small>Required size · {dimensions(selected)}</small>}
    </label>
  );
}
export function Animation({ src }) {
  const ref = useRef(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let player,
      parser,
      cancelled = false;
    async function play() {
      const { Player, Parser } = await import("svga/dist/index.esm.min.js");
      if (cancelled) return;
      parser = new Parser();
      const data = await parser.load(src);
      if (cancelled) return;
      player = new Player(ref.current);
      await player.mount(data);
      if (!cancelled) player.start();
    }
    play().catch((error) => {
      console.error(error);
      if (!cancelled) fail(true);
    });
    return () => {
      cancelled = true;
      player?.destroy();
      parser?.destroy();
    };
  }, [src]);
  return failed ? (
    <span>Unable to preview this SVGA animation</span>
  ) : (
    <canvas ref={ref} aria-label="SVGA animation" />
  );
}
