export const categories = {
  Frame: [[300, 300]],
  Badge: [[300, 300]],
  "Entry Strip": [[300, 60]],
  "User Tag": [[300, 60]],
  "Profile Background": [[1024, 1540]],
  "Room Frame - Part": [[350, 500]],
  "Lucky Gift": [[150, 150]],
  "Business Card": [[1024, 325]],
  "Room Frame - HOT": [
    [500, 500],
    [250, 250],
  ],
  Seat: [[300, 300]],
  "Room Background": [[850, 1900]],
};
export const extensions = [
  "svga",
  "gif",
  "webp",
  "webm",
  "mov",
  "mp4",
  "png",
  "jpg",
  "jpeg",
  "svg",
];
export function extension(mime) {
  return mime
    .split("/")[1]
    .replace("quicktime", "mov")
    .replace("svg+xml", "svg");
}
export function dimensions(category) {
  return categories[category]
    .map(([w, h]) => w + " × " + h + " px")
    .join(" or ");
}
// The exact size a file is shown at, and resized to when it is a still image.
export function targetSize(category, size) {
  if (typeof category !== "string" || !Object.hasOwn(categories, category))
    return;
  const sizes = categories[category];
  if (!size?.width) return sizes[0];
  return (
    sizes.find(([w, h]) => w === size.width && h === size.height) ||
    sizes.findLast(([w, h]) => size.width <= w && size.height <= h) ||
    sizes[0]
  );
}
export function mismatch(category, size) {
  if (typeof category !== "string" || !Object.hasOwn(categories, category))
    return "Select a valid media category.";
  if (!size?.width) return "Upload the file again to verify its dimensions.";
  if (
    !categories[category].some(
      ([w, h]) => w === size.width && h === size.height,
    )
  )
    return (
      category +
      " requires " +
      dimensions(category) +
      ". This file is " +
      size.width +
      " × " +
      size.height +
      " px."
    );
}
