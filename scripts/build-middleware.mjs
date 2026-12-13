/**
 * Rewrite the generated block inside middleware.ts from src/*.ts.
 *
 * Why this exists: the Vercel nodejs runtime compiles middleware.ts to
 * /var/task/middleware.js without emitting its local dependencies, so the
 * middleware cannot `import` src/sha3-hmac.ts, src/decrypt.ts or
 * src/reseller.ts — it has to carry a copy. This script keeps that copy
 * honest, and `bun run build` runs it, so a stale copy can never ship.
 *
 *   bun run build:middleware
 *
 * The hand-written half of middleware.ts lives below the `generated:end`
 * marker and is never touched here.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const START = "// >>> generated:start";
const END = "// <<< generated:end";
const START_BLOCK = [
  "// >>> generated:start — rewritten from src/sha3-hmac.ts, src/decrypt.ts and",
  "// src/reseller.ts by `bun run build:middleware`. Do not edit this block.",
].join("\n");

const sources = [
  {
    file: "src/sha3-hmac.ts",
    remove: [
      "// @ts-ignore – js-sha3 ships its own types\nimport { sha3_512 } from \"js-sha3\";",
    ],
  },
  { file: "src/decrypt.ts", remove: ['import { hmacSha3_512 } from "./sha3-hmac";\n\n'] },
  { file: "src/reseller.ts", remove: [] },
];

const read = (file) => readFileSync(join(root, file), "utf8");

const middlewarePath = join(root, "middleware.ts");
const middleware = read("middleware.ts");
const nl = middleware.includes("\r\n") ? "\r\n" : "\n";

const section = (title, body) =>
  [
    "// ═══════════════════════════════════════════════════════════",
    `//  Copied from ${title}`,
    "// ═══════════════════════════════════════════════════════════",
    "",
    body,
  ].join(nl);

const blocks = sources.map(({ file, remove }) => {
  let body = read(file).trimEnd();
  for (const needle of remove) {
    const normalized = body.replace(/\r\n/g, "\n");
    if (!normalized.includes(needle.replace(/\r\n/g, "\n"))) {
      throw new Error(`${file}: expected to find ${JSON.stringify(needle)}`);
    }
    body = normalized.replace(needle, "");
  }
  return section(file, body.trimEnd());
});

const block = [
  START_BLOCK,
  ...blocks.flatMap((text, index) =>
    index === 0 ? [text] : ["", text],
  ),
  END,
].join(nl);

const start = middleware.indexOf(START);
const end = middleware.indexOf(END);
if (start < 0 || end < 0 || end < start) {
  throw new Error(`middleware.ts is missing the ${START} / ${END} markers`);
}

const next =
  middleware.slice(0, start) + block + middleware.slice(end + END.length);

if (next === middleware) {
  console.log("middleware.ts already up to date");
} else {
  writeFileSync(middlewarePath, next);
  console.log("middleware.ts regenerated from src/sha3-hmac.ts, src/decrypt.ts, src/reseller.ts");
}
