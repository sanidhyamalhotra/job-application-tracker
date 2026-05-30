import { writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const iconsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "icons");
mkdirSync(iconsDir, { recursive: true });

const PNGS = {
  16: "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAHUlEQVQ4T2NkYGD4z0ABYBw1gGE0DBhGwwAGBgYAAG0AAV5h7kQAAAAASUVORK5CYII=",
  48: "iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAANElEQVRoge3OMQEAAAjDMMC/52ECvhBI0d3d3d3d3d3d3d3d3d0dAADgZwMB0QAB8n8v8QAAAABJRU5ErkJggg==",
  128: "iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAAANElEQVRoge3BAQ0AAADCoPVPbQ0PoAAAAAAAAAAAAAAAAAAAAAAAAAAA4G8D0AAB8n8v8QAAAABJRU5ErkJggg==",
};

for (const size of [16, 48, 128]) {
  writeFileSync(join(iconsDir, `icon${size}.png`), Buffer.from(PNGS[size], "base64"));
  console.log(`icon${size}.png`);
}
