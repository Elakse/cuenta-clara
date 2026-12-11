import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
let failed = false;
for (const dir of ["src", "demo", "scripts", "test"])
  for (const name of await readdir(new URL(`../${dir}/`, import.meta.url))) {
    if (!/\.(?:m?js)$/.test(name)) continue;
    const result = spawnSync(
      process.execPath,
      ["--check", `${root}${dir}/${name}`],
      { encoding: "utf8" },
    );
    if (result.status) {
      failed = true;
      console.error(result.stderr);
    }
  }
const manifest = JSON.parse(
  await readFile(new URL("../manifest.json", import.meta.url), "utf8"),
);
if (
  manifest.permissions.some((p) =>
    ["cookies", "debugger", "webRequest", "tabs", "scripting"].includes(p),
  )
)
  throw new Error("Permiso no previsto");
if (failed) process.exitCode = 1;
else
  console.log(
    "Sintaxis y manifiesto: OK. La extensión no requiere compilación ni dependencias de ejecución.",
  );
