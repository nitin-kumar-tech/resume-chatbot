// Loads a small open-source sentence model in the browser. Free, no API key:
// about 23 MB on the first visit, then served from the browser's cache.
const LIBRARY = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
const MODEL = "Xenova/all-MiniLM-L6-v2";
const REVISION = "751bff37182d3f1213fa05d7196b954e230abad9";

export async function loadEmbedder() {
  const { pipeline } = await import(LIBRARY);
  const extract = await pipeline("feature-extraction", MODEL, { dtype: "q8", device: "wasm", revision: REVISION });
  return async (texts) => (await extract(texts, { pooling: "mean", normalize: true })).tolist();
}
