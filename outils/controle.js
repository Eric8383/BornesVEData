// Liste « Toute la France » : carrés, totaux, villes, et lecture par secteurs.
const fs = require("fs"), A = require("assert"), D = process.env.ASSETS || __dirname + "/../app/src/main/assets/", F = require(D + "france.js"), J = JSON.parse(fs.readFileSync(D + "france/index.json", "utf8")), noyau = JSON.parse(fs.readFileSync(D + "bornes.json", "utf8")).r;
A.equal(F.dans({ s: 40, n: 52, o: -6, e: 10 }).length, 0); // index pas encore ouvert : rien, sans erreur
A.ok(F.poser(J)); A.ok(/^\d{4}-\d\d-\d\d$/.test(J.date));
const fic = fs.readdirSync(D + "france").filter(f => /^\d+_\d+\.json$/.test(f)), ids = new Set(noyau.map(r => r.id)), tot = {}; let n = 0, inconnues = 0;
noyau.filter(r => r.p === "FR").forEach(r => { const k = F.cle(r.lat, r.lon); (tot[k] = tot[k] || []).push(r.k); });
fic.forEach(f => {
  const k = f.slice(0, -5), l = JSON.parse(fs.readFileSync(D + "france/" + f, "utf8")); A.ok(J.z[k], "carré absent de l'index : " + k); 
  l.forEach(r => { n++; A.ok(r.id && !ids.has(r.id), "identifiant répété : " + r.id); ids.add(r.id); A.equal(F.cle(r.lat, r.lon), k); A.ok(r.k >= 0 && r.k <= 1500, r.id + " " + r.k); if (!r.k) inconnues++; (tot[k] = tot[k] || []).push(r.k); });
});
A.equal(n + noyau.filter(r => r.p === "FR").length, J.n); A.ok(J.n > 35000, "liste trop courte : " + J.n); A.equal(Object.keys(tot).length, Object.keys(J.z).length); Object.keys(J.z).forEach(k => A.ok(fic.includes(k + ".json"), "carré sans fichier : " + k));
Object.keys(J.z).forEach(k => J.seuils.forEach((s, i) => A.equal(J.z[k][i], tot[k].filter(w => !s || w >= s).length, k + " ≥ " + s))); // chaque total affiché = le vrai compte
J.seuils.forEach(s => A.equal(F.compte(null, s), Object.values(tot).flat().filter(w => !s || w >= s).length));
// Tout ce qui est dans un cercle est dans les carrés ouverts, et rien n'est compté deux fois par les ronds.
[[48.8566, 2.3522], [45.76, 4.83], [43.7, 7.26], [48.39, -4.49], [50.63, 3.06], [41.92, 8.74]].forEach(p => [5, 20, 60].forEach(km => {
  const c = new Set(F.autour(p[0], p[1], km)); for (let a = 0; a < 360; a += 7) { const la = p[0] + km / 111.3 * Math.sin(a * Math.PI / 180) * .99, lo = p[1] + km / 111.3 / Math.cos(p[0] * Math.PI / 180) * Math.cos(a * Math.PI / 180) * .99, k = F.cle(la, lo); if (J.z[k]) A.ok(c.has(k), p + " " + km + " " + a); }
}));
const tout = { s: -60, n: 60, o: -179, e: 179 }; [4, 5, 6, 7, 9].forEach(z => [0, 150].forEach(kw => A.equal(F.ronds(tout, z, kw, []).reduce((a, r) => a + r.n, 0), F.compte(null, kw))));
F.ronds(tout, 7, 0, []).forEach(r => A.ok(r.lat >= r.b[0][0] && r.lat <= r.b[1][0] && r.lon >= r.b[0][1] && r.lon <= r.b[1][1]));
A.ok(F.leLong([[42.53, 2.83], [43.6, 3.88], [43.7, 7.26]].flatMap((p, i, l) => i ? Array.from({ length: 60 }, (_, j) => [l[i - 1][0] + (p[0] - l[i - 1][0]) * j / 59, l[i - 1][1] + (p[1] - l[i - 1][1]) * j / 59]) : []), 10).length < 45); // une route n'ouvre pas la moitié du pays
const V = JSON.parse(fs.readFileSync(D + "france/villes.json", "utf8")), ville = (nom, dep) => V.find(v => v[0] === nom && v[1] === dep);
A.ok(V.length > 9000); [["Paris", "75", 48.86, 2.34], ["Lyon", "69", 45.76, 4.84], ["Marseille", "13", 43.3, 5.4], ["Saint-Denis", "93", 48.93, 2.36], ["Perpignan", "66", 42.69, 2.89], ["Saint-Maximin-la-Sainte-Baume", "83", 43.45, 5.86]].forEach(q => { const v = ville(q[0], q[1]); A.ok(v && Math.abs(v[2] - q[2]) < .06 && Math.abs(v[3] - q[3]) < .06, q + " " + v); });
console.log("france : OK,", J.n, "stations,", fic.length, "carrés,", V.length, "villes,", inconnues, "de puissance inconnue");
// Un grand réseau presque entièrement « Accès réservé » est sans doute ouvert à tous : à regarder, puis à ajouter à OUVERTS dans donnees.js.
const par = {}; fic.forEach(f => JSON.parse(fs.readFileSync(D + "france/" + f, "utf8")).forEach(r => { const x = par[r.o || "?"] = par[r.o || "?"] || [0, 0]; x[1]++; if (/réserv/i.test(r.ac || "")) x[0]++; }));
console.log("RÉSERVÉES", Object.values(par).reduce((a, x) => a + x[0], 0), "dont réseaux presque entiers :", Object.entries(par).filter(x => x[1][1] >= 60 && x[1][0] > x[1][1] * .8).map(x => x[0] + " " + x[1].join("/")).join(", ") || "aucun");
["Electra", "Ionity"].forEach(o => A.ok(par[o] && par[o][0] === 0, o + " dite réservée"));
