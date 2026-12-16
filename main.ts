// SPDX-License-Identifier: MIT
// Flatten a JSON array of objects into a dotted-column CSV table.
//
// Nested plain objects are flattened with "."-joined keys; arrays
// stay compact JSON text; null and missing fields are empty cells;
// an empty object names no column. Columns are every name any row
// has, sorted with JavaScript's default string order (UTF-16 code
// units, whole names). A field is quoted exactly when it holds a
// comma, a double quote, LF or CR, with inner quotes doubled.
// Every line, header included, ends with one LF. Node stdlib only.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

function cellText(value) {
  if (value === null) return "";
  const kind = typeof value;
  if (kind === "string") return value;
  if (kind === "number" || kind === "boolean") return String(value);
  return JSON.stringify(value); // arrays keep their compact JSON form
}

const NEEDS_QUOTE = /[",\n\r]/;

function quote(field) {
  // One scan for any of the four quoting triggers; most fields in a
  // typical table need no quotes and pass through untouched.
  if (NEEDS_QUOTE.test(field)) {
    return '"' + field.replaceAll('"', '""') + '"';
  }
  return field;
}

function flatten(rows) {
  const columnSet = new Set();
  const flatRows = new Array(rows.length);
  for (let r = 0; r < rows.length; r++) {
    const cells = [];
    // Explicit stack of [prefix, object]; keys are visited in the
    // object's own order, which does not matter: columns are sorted
    // afterwards and each row's cells are placed by column index.
    const stack = [["", rows[r]]];
    while (stack.length > 0) {
      const [prefix, obj] = stack.pop();
      for (const key of Object.keys(obj)) {
        const name = prefix === "" ? key : prefix + "." + key;
        const value = obj[key];
        if (value !== null && typeof value === "object" &&
            !Array.isArray(value)) {
          stack.push([name, value]);
        } else {
          columnSet.add(name);
          cells.push(name, cellText(value));
        }
      }
    }
    flatRows[r] = cells;
  }

  const columns = [...columnSet].sort();
  const index = new Map();
  for (let i = 0; i < columns.length; i++) index.set(columns[i], i);

  const lines = new Array(flatRows.length + 1);
  lines[0] = columns.map(quote).join(",");
  const width = columns.length;
  for (let r = 0; r < flatRows.length; r++) {
    const cells = flatRows[r];
    if (cells.length === 0) {
      lines[r + 1] = width === 0 ? "" : ",".repeat(width - 1);
      continue;
    }
    const row = new Array(width).fill("");
    for (let i = 0; i < cells.length; i += 2) {
      row[index.get(cells[i])] = quote(cells[i + 1]);
    }
    lines[r + 1] = row.join(",");
  }
  return lines.join("\n") + "\n";
}

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(inDir)) {
  if (!name.endsWith(".in")) continue;
  const rows = JSON.parse(readFileSync(join(inDir, name), "utf8"));
  writeFileSync(join(outDir, name.slice(0, -3) + ".out"), flatten(rows));
}
