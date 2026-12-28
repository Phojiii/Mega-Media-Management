import { checkSvg, svgaSize } from "./animation.js";
import { extensions, mismatch, targetSize } from "./categories.js";
import sharp from "sharp";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname } from "node:path";
export const limit = Number(process.env.UPLOAD_MB || 50) * 1024 ** 2;
if (!Number.isSafeInteger(limit) || limit < 1 || limit > 256 * 1024 ** 2)
  throw Error("Invalid UPLOAD_MB (maximum 256)");
export async function validate(file, category) {
  const ext = extname(file.originalname).slice(1).toLowerCase(),
    buf = file.buffer;
  if (!extensions.includes(ext)) throw Error();
  if (ext === "svga") {
    Object.assign(file, svgaSize(buf));
    return "application/svga";
  }
  if (["jpg", "jpeg", "png", "webp", "gif", "svg"].includes(ext)) {
    if (ext === "svg") checkSvg(buf);
    let img = sharp(buf, { limitInputPixels: 40000000, failOn: "warning" });
    const meta = await img.metadata();
    if (meta.format !== (ext === "jpg" ? "jpeg" : ext)) throw Error();
    file.width = meta.autoOrient?.width ?? meta.width;
    file.height = meta.autoOrient?.height ?? meta.height;
    const target = targetSize(category, file);
    if (
      target &&
      mismatch(category, file) &&
      ["jpeg", "png", "webp"].includes(meta.format) &&
      !(meta.pages > 1)
    ) {
      // Fit the whole image inside the category size without cropping it.
      const jpeg = meta.format === "jpeg";
      file.buffer = await img
        .rotate()
        .resize(...target, {
          fit: "contain",
          background: jpeg ? "white" : { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .toFormat(meta.format, meta.format === "png" ? {} : { quality: 95 })
        .toBuffer();
      [file.width, file.height] = target;
      img = sharp(file.buffer);
    }
    file.poster = await img
      .rotate()
      .resize(512, 320, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return ext === "svg" ? "image/svg+xml" : "image/" + meta.format;
  }
  if (!["mp4", "mov", "webm"].includes(ext)) throw Error();
  const dir = await mkdtemp(tmpdir() + "/portal-");
  try {
    const path = dir + "/upload";
    await writeFile(path, buf);
    const { stdout } = await promisify(execFile)(
      process.env.FFPROBE || "ffprobe",
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,matroska,webm",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        path,
      ],
      { timeout: 10000 },
    );
    const { format, streams } = JSON.parse(stdout);
    if (
      !streams.some((s) => s.codec_type === "video" && s.width && s.height) ||
      !(+format.duration > 0)
    )
      throw Error();
    const tracks = streams.filter(
      (s) => s.codec_type === "video" && !s.disposition?.attached_pic,
    );
    if (tracks.length !== 1) throw Error();
    const track = tracks[0];
    const rotation = Number(
      track.side_data_list?.find((d) => d.rotation != null)?.rotation ??
        track.tags?.rotate ??
        0,
    );
    if (rotation % 90 !== 0) throw Error();
    [file.width, file.height] =
      rotation % 180
        ? [track.height, track.width]
        : [track.width, track.height];
    try {
      const frame = await promisify(execFile)(
        process.env.FFMPEG || "ffmpeg",
        [
          "-nostdin",
          "-v",
          "error",
          "-protocol_whitelist",
          "file",
          "-format_whitelist",
          "mov,matroska,webm",
          "-i",
          path,
          "-frames:v",
          "1",
          "-vf",
          "scale=512:320:force_original_aspect_ratio=decrease",
          "-c:v",
          "mjpeg",
          "-f",
          "image2pipe",
          "pipe:1",
        ],
        { timeout: 10000, encoding: "buffer" },
      );
      file.poster = await sharp(frame.stdout).webp().toBuffer();
    } catch {
      /* Browser playback remains available without a generated poster. */
    }
    if (
      ext === "webm" &&
      format.format_name.includes("webm") &&
      buf.subarray(0, 128).includes("webm")
    )
      return "video/webm";
    if (
      ext !== "webm" &&
      format.format_name.includes("mov") &&
      buf.toString("ascii", 4, 8) === "ftyp" &&
      (ext === "mov") === (format.tags?.major_brand?.trim() === "qt")
    )
      return ext === "mov" ? "video/quicktime" : "video/mp4";
    throw Error();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
