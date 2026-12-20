/**
 * Validação estrutural do pacote: manifest, locales, versões e
 * arquivos de runtime. Roda local e no CI, sem dependências.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const errors = [];

function readJson(rel) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
  } catch (error) {
    errors.push(`${rel}: JSON inválido ou ausente (${error.message})`);
    return null;
  }
}

const manifest = readJson("manifest.json");
const pkg = readJson("package.json");

if (manifest) {
  if (manifest.manifest_version !== 3) errors.push("manifest_version precisa ser 3");
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version || "")) {
    errors.push(`version fora do padrão x.y.z: ${manifest.version}`);
  }
  if (pkg && pkg.version !== manifest.version) {
    errors.push(`package.json ${pkg.version} != manifest ${manifest.version}`);
  }
  const permissions = [...(manifest.permissions || [])].sort();
  if (JSON.stringify(permissions) !== JSON.stringify(["scripting", "storage"])) {
    errors.push(`permissões inesperadas: ${permissions.join(", ")}`);
  }
  const hosts = manifest.host_permissions || [];
  if (JSON.stringify(hosts) !== JSON.stringify(["https://www.linkedin.com/*"])) {
    errors.push(`host_permissions inesperadas: ${hosts.join(", ")}`);
  }
  if (!manifest.default_locale) errors.push("default_locale ausente");
  if (!manifest.homepage_url) errors.push("homepage_url ausente");
}

for (const locale of ["pt_BR", "en", "es"]) {
  const messages = readJson(`_locales/${locale}/messages.json`);
  if (!messages) continue;
  for (const key of ["appName", "appDesc"]) {
    const message = messages[key]?.message || "";
    if (!message) errors.push(`_locales/${locale}: ${key} vazio`);
    if (key === "appName" && message.length > 45) {
      errors.push(`_locales/${locale}: appName com ${message.length} caracteres (máx. 45)`);
    }
    if (key === "appDesc" && message.length > 132) {
      errors.push(`_locales/${locale}: appDesc com ${message.length} caracteres (máx. 132)`);
    }
  }
}

const runtimeFiles = [
  "background.js",
  "shared.js",
  "contentScript.js",
  "contentScript.css",
  "icon16.png",
  "icon48.png",
  "icon128.png",
  "LICENSE",
  "README.md",
  "README-ptbr.md",
];
for (const file of runtimeFiles) {
  const full = path.join(root, file);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    errors.push(`arquivo de runtime ausente ou vazio: ${file}`);
  }
}

if (errors.length > 0) {
  console.error("Validação FALHOU:");
  for (const error of errors) console.error(" -", error);
  process.exit(1);
}
console.log(`Validação OK: manifest v${manifest.version}, locales pt_BR/en/es, permissões mínimas.`);
