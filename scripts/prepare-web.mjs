import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const outputDirectory = resolve(projectRoot, "dist")
const appFiles = [
  "index.html",
  "iphone-44.html",
  "minus-34.html",
  "drive-v87.jpg",
  "rave34-ui.css",
  "rave34-upgrade.js",
]
const appDirs = ["styles", "js", "assets"]

rmSync(outputDirectory, { recursive: true, force: true })
mkdirSync(outputDirectory, { recursive: true })

for (const file of appFiles) {
  copyFileSync(resolve(projectRoot, file), resolve(outputDirectory, file))
}

for (const dir of appDirs) {
  const src = resolve(projectRoot, dir)
  if (existsSync(src)) {
    cpSync(src, resolve(outputDirectory, dir), { recursive: true })
  }
}
