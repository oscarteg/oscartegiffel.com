import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// Vite bundles the worker separately. Use a fresh URL for browsers that cached
// the previous same-origin-only policy on the worker for a year.
setWorkerUrl(`${workerUrl}?tiles=1`);
