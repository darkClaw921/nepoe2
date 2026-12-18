// Dedicated worker. Only the bundled Lua code is loaded. Builds arrive as data.
async function boot() {
  const module = await createCalculator({ print: () => {} });
  const compressed = new Uint8Array((packedSources.length / 4) * 3);
  let compressedSize = 0;
  // Keep the base64 decoder bounded on mobile Safari.
  for (let i = 0; i < packedSources.length; i += 65536) {
    const chunk = atob(packedSources.slice(i, i + 65536));
    for (let j = 0; j < chunk.length; j++)
      compressed[compressedSize++] = chunk.charCodeAt(j);
  }
  // An opaque file: origin in WebKit cannot read a blob stream created by
  // a blob worker. Pass bytes through a stream directly in both distributions.
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(compressed.subarray(0, compressedSize));
      controller.close();
    },
  });
  packedSources = "";
  const bytes = new Uint8Array(
    await new Response(
      stream.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );
  const decoder = new TextDecoder();
  let offset = 0;
  while (offset < bytes.length) {
    const nl = bytes.indexOf(10, offset);
    if (nl < 0) throw new Error("Bad PoB package");
    const [path, size] = decoder.decode(bytes.subarray(offset, nl)).split("\t");
    offset = nl + 1;
    if (path.includes("/"))
      module.FS.mkdirTree(path.slice(0, path.lastIndexOf("/")));
    module.FS.writeFile(path, bytes.subarray(offset, offset + Number(size)));
    offset += Number(size);
  }
  const error = module.ccall("start_engine", "string", [], []);
  if (error) throw new Error(error);
  return function run(value) {
    const request = JSON.stringify(value);
    if (request.length > 180000) throw new Error("Oversize build");
    const result = module.ccall("calculate", "string", ["string"], [request]);
    if (!result || result[0] !== "{")
      throw new Error((result || "No data").slice(0, 1200));
    return JSON.parse(result);
  };
}
if (typeof WorkerGlobalScope !== "undefined") {
  const engine = boot();
  engine.then(
    () => postMessage({ ready: true }),
    (e) => postMessage({ failure: String(e) }),
  );
  self.onmessage = async ({ data: { id, value } }) => {
    try {
      const run = await engine;
      postMessage({ id, result: run(value) });
    } catch (e) {
      postMessage({ id, failure: String(e) });
    }
  };
} else if (typeof module === "object") module.exports = boot;
