import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as cols from "../src/lib/cols.ts";

const PRIVATE = /\b(helius_at|helius_src|cg_at|cg_t|lag_ms|first_source|rx_at|seen_at|helius_first|coingecko_first)\b/;
const root = path.join(import.meta.dirname, "../src");
const files = fs.readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));

test("browser column lists carry no provider timing columns", () => {
  for (const [k, v] of Object.entries(cols)) assert.doesNotMatch(v, PRIVATE, k);
});

test("web source never selects whole rows or provider timing columns", () => {
  for (const f of files) {
    if (f === path.join("lib", "health.ts")) continue; // the filter that names them
    const src = fs.readFileSync(path.join(root, f), "utf8");
    assert.doesNotMatch(src, PRIVATE, f);
    assert.doesNotMatch(src, /select=\*|\.select\(\s*("\*"\s*)?\)/, f);
  }
});

test("every Realtime postgres_changes subscription limits its columns", () => {
  for (const f of files) {
    const src = fs.readFileSync(path.join(root, f), "utf8");
    for (const m of src.matchAll(/"postgres_changes",\s*\{(.*)/g)) assert.match(m[1], /\bselect:/, `${f}: ${m[1]}`);
  }
});
