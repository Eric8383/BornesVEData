// Range la liste contrôlée dans un seul fichier france.zip, avec version.json (date, nombre, taille, empreinte) lu par l'appli.
// node outils/publier.js <version précédente> <dossier de sortie>
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), { createHash } = require("crypto");
const S = path.join(process.env.ASSETS, "france"), avant = fs.existsSync(process.argv[2]) ? JSON.parse(fs.readFileSync(process.argv[2], "utf8")) : null, P = process.argv[3];
const J = JSON.parse(fs.readFileSync(path.join(S, "index.json"), "utf8"));
// Une base nationale à moitié vide ne doit jamais remplacer une bonne liste.
if (avant && J.n < avant.n * 0.93) throw new Error("liste trop courte : " + J.n + " stations, contre " + avant.n + " la dernière fois");
fs.rmSync(P, { recursive: true, force: true }); fs.mkdirSync(P, { recursive: true });
const zip = path.resolve(P, "france.zip"), noms = fs.readdirSync(S).filter(f => f.endsWith(".json")).sort();
execFileSync("zip", ["-q", "-9", "-X", zip].concat(noms), { cwd: S });
const o = fs.readFileSync(zip), v = { format: 1, date: J.date, n: J.n, carres: Object.keys(J.z).length, fichiers: noms.length, taille: o.length, sha256: createHash("sha256").update(o).digest("hex") };
fs.writeFileSync(path.join(P, "version.json"), JSON.stringify(v) + "\n"); console.log("PUBLIÉ", JSON.stringify(v));
