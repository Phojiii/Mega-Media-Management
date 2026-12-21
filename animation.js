import protobuf from "protobufjs";
import { inflateSync } from "node:zlib";
import { DOMParser } from "@xmldom/xmldom";
// Relevant wire fields from github.com/svga/SVGA-Format/blob/master/proto/svga.proto
export const movie = protobuf
  .parse(
    `syntax="proto3";
message Params {float width=1;float height=2;int32 fps=3;int32 frames=4;}
message Layout {float width=3;float height=4;} message Matrix {float a=1;float d=4;} message Frame {float alpha=1;Layout layout=2;Matrix transform=3;}
message Sprite {string key=1; repeated Frame frames=2;}
message Movie {string version=1;Params params=2;map<string,bytes> images=3;repeated Sprite sprites=4;}
`,
  )
  .root.lookupType("Movie");
export function svgaSize(bytes) {
  const data = movie.decode(
    inflateSync(bytes, { maxOutputLength: 64 * 1024 ** 2 }),
  );
  const { width, height, fps, frames } = data.params;
  if (
    !/^2(\.\d+)+$/.test(data.version) ||
    !(fps > 0 && frames > 0) ||
    !data.sprites.some((s) => s.frames.length > 0)
  )
    throw Error();
  return { width, height };
}
export function checkSvg(buf) {
  const xml = new TextDecoder("utf8", { fatal: true }).decode(buf);
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml)) throw Error();
  const doc = new DOMParser({
    onError() {
      throw Error();
    },
  }).parseFromString(xml, "image/svg+xml");
  if (
    doc.documentElement.localName !== "svg" ||
    doc.documentElement.namespaceURI !== "http://www.w3.org/2000/svg"
  )
    throw Error();
  for (const node of Array.from(doc.getElementsByTagName("*"))) {
    if (
      /^(script|foreignObject|iframe|object|embed|audio|video|set|animate.*|discard)$/i.test(
        node.localName,
      )
    )
      throw Error();
    function css(s) {
      if (/@import|url\(\s*['"]?\s*[^#'"\s]|\\/i.test(s)) throw Error();
    }
    if (node.localName === "style") css(node.textContent);
    for (const a of Array.from(node.attributes)) {
      if (/^on/i.test(a.localName) || a.localName === "base") throw Error();
      if (
        /^(href|src)$/i.test(a.localName) &&
        !/^(#|data:image\/(png|jpeg|gif|webp);base64,)/i.test(a.value)
      )
        throw Error();
      css(a.value);
    }
  }
}
