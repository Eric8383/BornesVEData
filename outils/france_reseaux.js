// Nombre de stations par réseau et par carré, pour que les ronds de la carte suivent le choix des opérateurs.
// Lit la liste déjà fabriquée (scripts/france.js) et écrit france/reseaux.json : {clé du réseau: {carré: [nombre par seuil de puissance]}}
const fs = require("fs"), A = process.env.ASSETS || __dirname + "/../app/src/main/assets/", D = require(A + "donnees.js"), F = require(A + "france.js"), S = process.env.SORTIE || A + "france/";
const J = JSON.parse(fs.readFileSync(S + "index.json", "utf8")), o = {}; F.poser(J);
const un = r => { const c = D.net(r.o ? D.reseau(r.o) || r.o : "Opérateur non indiqué"), k = F.cle(r.lat, r.lon), t = (o[c] = o[c] || {})[k] = o[c][k] || J.seuils.map(() => 0); J.seuils.forEach((s, i) => { if (!s || r.k >= s) t[i]++; }); };
JSON.parse(fs.readFileSync(A + "bornes.json", "utf8")).r.filter(r => r.p === "FR").forEach(un);
fs.readdirSync(S).filter(f => /^\d+_\d+\.json$/.test(f)).forEach(f => JSON.parse(fs.readFileSync(S + f, "utf8")).forEach(un));
Object.values(o).forEach(z => Object.keys(z).forEach(k => { while (z[k].length > 1 && !z[k][z[k].length - 1]) z[k].pop(); })); // zéros de la fin retirés
fs.writeFileSync(S + "reseaux.json", JSON.stringify(o)); console.log("RESEAUX", Object.keys(o).length, "réseaux,", Math.round(fs.statSync(S + "reseaux.json").size / 1024), "Ko");
