// Emit the pinned SVGA parser as a standalone worker so protobuf code generation
// can be scoped to its response, without enabling dynamic code on portal pages.
export default {
  plugins: [
    {
      name: "svga-worker",
      enforce: "pre",
      transform(code, id) {
        if (!id.endsWith("/svga/dist/index.esm.min.js")) return;
        const marker = "INLINE_WORKER_FLAG=";
        const start = code.indexOf(marker) + marker.length;
        const end = code.indexOf(",Parser=function()", start);
        const inline =
          "new Worker(window.URL.createObjectURL(new Blob([INLINE_WORKER_FLAG])))";
        if (end < start || !code.includes(inline))
          throw Error("Review SVGA worker packaging before upgrading");
        this.emitFile({
          type: "asset",
          fileName: "svga-worker.js",
          source: JSON.parse(code.slice(start, end)),
        });
        return (code.slice(0, start) + '""' + code.slice(end)).replace(
          inline,
          'new Worker("/svga-worker.js")',
        );
      },
    },
  ],
};
