import { render } from "hono/jsx/dom";
import { App } from "./App";

const ds = document.body.dataset;
const boot = {
  targetLang: ds.targetLang || "pt-BR",
  manifestUrl: ds.manifestUrl || `${window.location.origin}/manifest.json`,
  concurrency: Number(ds.concurrency || "4"),
  batchSize: Number(ds.batchSize || "160"),
};

const root = document.getElementById("root");
if (root) {
  render(<App boot={boot} />, root);
}
