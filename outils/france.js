// Fabrique app/src/main/assets/france/ : toutes les stations de la base nationale IRVE, découpées en carrés d'un demi-degré.
//   france/index.json : { date, pas, n, z:{clé:[n, ≥22, ≥50, ≥100, ≥150, ≥200, ≥250, ≥300, ≥400, lat, lon]}, ops:[[réseau, stations, kW max]] } (compte toutes les stations, celles de bornes.json comprises)
//   france/villes.json : [[ville, département, lat, lon, stations]]
//   france/<clé>.json : stations du carré absentes de bornes.json (même forme ; c : code postal s'il n'est pas dans l'adresse ;
//   ax : adresse absente de la base, remplacée par la plus proche connue, à ax mètres)
//   NOYAU=<fichier> : stations françaises de bornes.json complétées par la base nationale (adresse, ville, points de charge…)
const fs = require("fs"), path = require("path"), { Readable } = require("stream");
const A = process.env.ASSETS || path.join(__dirname, "../app/src/main/assets/"), D = require(A + "donnees.js"), S = process.env.SORTIE || A + "france/", PAS = 0.5, SEUILS = [0, 22, 50, 100, 150, 200, 250, 300, 400];
const URLS = ["https://www.data.gouv.fr/api/1/datasets/r/4ca78c71-4ea4-475d-bd3a-d4aef88f7bf8", "https://proxy.transport.data.gouv.fr/resource/consolidation-nationale-irve-statique", D.STA + "csv/"];
const COL = ["nom_amenageur", "nom_operateur", "nom_enseigne", "id_station_itinerance", "nom_station", "adresse_station", "id_pdc_itinerance", "puissance_nominale", "prise_type_ef", "prise_type_2", "prise_type_combo_ccs", "prise_type_chademo", "gratuit", "paiement_cb", "tarification", "condition_acces", "horaires", "observations", "date_maj", "consolidated_longitude", "consolidated_latitude", "code_insee_commune", "deduplication_status"];
const ZONES = [[41.2, 51.2, -5.4, 9.8], [15.7, 18.2, -63.2, -60.9], [14.3, 15, -61.3, -60.7], [2, 6, -54.7, -51.5], [-21.5, -20.8, 55.1, 55.9], [-13.1, -12.6, 44.9, 45.4]]; // métropole et Corse, Antilles, Guyane, Réunion, Mayotte
const enFrance = (a, o) => ZONES.some(z => a >= z[0] && a <= z[1] && o >= z[2] && o <= z[3]);
const cle = (a, o) => Math.floor((a + 90) / PAS) + "_" + Math.floor((o + 180) / PAS);
async function lignes(url) {
  const t0 = Date.now(), r = await fetch(url, { headers: { "User-Agent": "BornesVE/1.0 (appli perso Eric8383)" }, redirect: "follow" });
  console.log("SOURCE", url, "HTTP", r.status, r.headers.get("content-type"), r.headers.get("content-length"), "→", r.url.slice(0, 160));
  if (!r.ok) throw new Error("HTTP " + r.status);
  let tete = null, idx, champ = "", ligne = [], cite = false, avantCite = false, n = 0, octets = 0; const out = [];
  const fin = () => { ligne.push(champ); champ = ""; if (!tete) { tete = ligne.map(x => x.replace(/^\ufeff/, "")); console.log("COLONNES", tete.join(" ")); idx = COL.map(c => tete.indexOf(c)); if (idx[19] < 0 || idx[6] < 0) throw new Error("colonnes inattendues"); } else if (ligne.length > 5) { n++; const la = +ligne[idx[20]], lo = +ligne[idx[19]]; if (enFrance(la, lo)) { const o = {}; COL.forEach((c, i) => o[c] = idx[i] < 0 ? "" : ligne[idx[i]]); out.push(o); } } ligne = []; };
  const dec = new TextDecoder("utf-8");
  for await (const m of Readable.fromWeb(r.body)) {
    octets += m.length; const t = dec.decode(m, { stream: true });
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (avantCite) { avantCite = false; if (c === '"') { champ += '"'; continue; } cite = false; }
      if (cite) { if (c === '"') avantCite = true; else champ += c; continue; }
      if (c === '"') cite = true; else if (c === ",") { ligne.push(champ); champ = ""; } else if (c === "\n") fin(); else if (c !== "\r") champ += c;
    }
  }
  if (champ || ligne.length) fin();
  console.log("LUES", n, "lignes,", out.length, "en France,", (octets / 1e6).toFixed(1), "Mo,", Math.round((Date.now() - t0) / 1000), "s"); return out;
}
(async () => {
  let L = null; for (const u of URLS) { try { L = await lignes(u); if (L.length > 100000) break; console.log("trop court"); } catch (e) { console.log("ÉCHEC", u, e.message); } }
  if (!L || L.length < 100000) throw new Error("base nationale illisible ou incomplète");
  L.sort((a, b) => (b.date_maj || "").localeCompare(a.date_maj || "")); // un point publié deux fois : le plus récent gagne
  const ded = {}; L.forEach(r => ded[r.deduplication_status] = (ded[r.deduplication_status] || 0) + 1); console.log("DOUBLONS", JSON.stringify(ded));
  // Commune officielle d'après le code INSEE (paquet @etalab/decoupage-administratif, dossier donné par COMMUNES)
  const nv = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte").trim();
  const com = {}, noms = {}, post = {}, cpDe = {}; try { JSON.parse(fs.readFileSync(process.env.COMMUNES, "utf8")).forEach(c => { if (!com[c.code] || c.type === "commune-actuelle") com[c.code] = c.nom; if (c.type === "commune-actuelle") { (noms[nv(c.nom)] = noms[nv(c.nom)] || []).push([c.code, c.nom]); cpDe[c.code] = c.codesPostaux || []; (c.codesPostaux || []).forEach(x => (post[x] = post[x] || []).push([c.code, c.nom])); } }); } catch (e) { console.log("Communes illisibles :", e.message); }
  const med = l => { const x = l.slice().sort((a, b) => a - b); return x[x.length >> 1]; }, milieu = {}, mD = {};
  L.forEach(r => { const i = String(r.code_insee_commune || "").trim(); if (!/^[0-9AB]{5}$/.test(i)) return; const d = i.slice(0, /^9[78]/.test(i) ? 3 : 2); (milieu[i] = milieu[i] || [[], []])[0].push(+r.consolidated_latitude); milieu[i][1].push(+r.consolidated_longitude); (mD[d] = mD[d] || [[], []])[0].push(+r.consolidated_latitude); mD[d][1].push(+r.consolidated_longitude); });
  [milieu, mD].forEach(m => Object.keys(m).forEach(k => m[k] = [med(m[k][0]), med(m[k][1])]));
  const deDep = i => i.slice(0, /^9[78]/.test(i) ? 3 : 2);
  const cp = {}; L.forEach(r => { const k = (+r.consolidated_latitude).toFixed(5) + "," + (+r.consolidated_longitude).toFixed(5), i = String(r.code_insee_commune || "").trim(); if (i && !cp[k]) cp[k] = i; });
  const irve = D.depuisIrve(L); console.log("STATIONS avant regroupement", irve.length);
  /* Ville : celle de l'adresse si c'est une vraie commune ; sinon le code officiel, s'il colle avec la position (certains réseaux y mettent le code postal) ; sinon le code postal. */
  const rue = r => { const v = nv(r.v); let a = " " + nv(r.a).replace(/\b\d{5}\b/g, " ").replace(/\bfrance\b/g, " ") + " "; if (v) a = a.replace(" " + v + " ", " "); return /[a-z]/.test(a); };
  let loin = 0; const garde = [], cles = Object.keys(noms).sort();
  function debut(r) { // « Font Romeu » pour Font-Romeu-Odeillo-Via : commune tout près dont le nom commence pareil
    const q = nv(r.v) + " "; if (q.length < 6) return [];
    let a = 0, b = cles.length; while (a < b) { const m = (a + b) >> 1; if (cles[m] < q) a = m + 1; else b = m; }
    const l = []; for (; a < cles.length && cles[a].startsWith(q); a++) noms[cles[a]].forEach(x => { const c = milieu[x[0]]; if (c && D.metres(c[0], c[1], r.lat, r.lon) < 9000) l.push(x); }); return l;
  }
  const sur = {}; irve.forEach(r => { const a = (/\b(\d{5})\b/.exec(r.a) || [])[1], n = (noms[nv(r.v)] || []).filter(x => a && deDep(x[0]) === deDep(a)); if (n.length === 1) (sur[n[0][0]] = sur[n[0][0]] || [[], []]).forEach((t, k) => t.push(k ? r.lon : r.lat)); });
  Object.keys(sur).forEach(k => sur[k] = [med(sur[k][0]), med(sur[k][1])]);
  irve.forEach(r => {
    const i = cp[r.lat.toFixed(5) + "," + r.lon.toFixed(5)] || "", adr = (/\b(\d{5})\b/.exec(r.a) || [])[1] || "", dep = adr ? deDep(adr) : i ? deDep(i) : "", m = mD[dep] || mD[deDep(i)];
    if (m && D.metres(m[0], m[1], r.lat, r.lon) > 140000) { loin++; return; } // position fausse : en mer ou à l'étranger
    let o = null; const n = noms[nv(r.v)] || debut(r);
    if (n.length) o = n.find(x => deDep(x[0]) === dep) || (n.length === 1 ? n[0] : null);
    if (!o && com[i] && post[i] && !post[i].some(x => x[0] === i)) { // ce code existe des deux côtés : la commune dont le centre sûr est le plus près
      const loinDe = c => sur[c] ? D.metres(sur[c][0], sur[c][1], r.lat, r.lon) : 1e9, l = [[i, com[i]]].concat(post[i]).sort((a, b) => loinDe(a[0]) - loinDe(b[0]));
      if (loinDe(l[0][0]) < 15000) o = l[0];
    }
    if (!o && com[i] && i !== adr && milieu[i] && D.metres(milieu[i][0], milieu[i][1], r.lat, r.lon) < 12000 && !(post[i] && !noms[nv(com[i])])) o = [i, com[i]];
    if (!o && post[adr] && post[adr].length === 1) o = post[adr][0];
    if (!o && post[i] && post[i].length === 1) o = post[i][0];
    if (o) r.v = o[1]; else if (/^[\d\W]*$/.test(r.v)) r.v = ""; r._cp = o ? o[0] : adr || i;
    const q = o && cpDe[o[0]] || []; if (!adr && q.length) r.c = q.length === 1 ? q[0] : q.includes(i) ? i : ""; else if (adr && !rue(r)) r.c = adr;
    if (!rue(r)) r.a = ""; // « 20230 San-Nicolao », « 2 , » : ce n'est pas une adresse
    r.rm = (r.rm || "").slice(0, 120); r.tf = (r.tf || "").slice(0, 120); garde.push(r);
  });
  irve.length = 0; garde.forEach(r => irve.push(r)); console.log("POSITIONS FAUSSES écartées", loin);
  const noyau = JSON.parse(fs.readFileSync(A + "bornes.json", "utf8")).r.filter(r => r.p === "FR");
  // Les stations du noyau n'ont pas de code de commune : la commune du même nom la plus proche, pour ranger les villes par département.
  noyau.forEach(r => { let m = null, dm = 40000; (noms[nv(r.v)] || debut(r)).forEach(x => { const c = milieu[x[0]], d = c ? D.metres(c[0], c[1], r.lat, r.lon) : 39000; if (d < dm) { dm = d; m = x; } }); if (m) { r._cp = m[0]; r._v = m[1]; } });
  const g = {}, c10 = r => Math.floor(r.lat * 10) + "|" + Math.floor(r.lon * 10);
  irve.forEach(r => (g[c10(r)] = g[c10(r)] || { n: [], i: [] }).i.push(r)); noyau.forEach(r => (g[c10(r)] = g[c10(r)] || { n: [], i: [] }).n.push(r));
  const idN = new Set(noyau.map(r => r.id)), ptN = new Set(noyau.flatMap(r => r.d || [])), tout = [], complet = {};
  Object.values(g).forEach(x => D.reunir(x.n, x.i, []).forEach(r => { if (idN.has(r.id)) complet[r.id] = r; else if (!(r.d || []).some(p => ptN.has(p))) tout.push(r); }));
  const vus = new Set(idN); tout.forEach(r => { while (vus.has(r.id)) r.id += "_"; vus.add(r.id); });
  /* Encore sans rue ou sans ville : adresse connue la plus proche (Base Adresse Nationale). Si le service ne répond pas, la liste sort quand même. */
  const attendre = ms => new Promise(f => setTimeout(f, ms)), bilan = { rue: 0, ville: 0, rien: 0, erreurs: 0 };
  for (const r of Object.values(complet).concat(tout)) {
    if (r.a && r.v || bilan.erreurs > 15) continue;
    try {
      const x = await fetch("https://data.geopf.fr/geocodage/reverse?limit=1&lon=" + r.lon + "&lat=" + r.lat, { signal: AbortSignal.timeout(15000) }); if (!x.ok) throw new Error("HTTP " + x.status);
      const f = (((await x.json()).features || [])[0] || {}).properties; if (!f || !(f.distance < 3000)) { bilan.rien++; continue; }
      if (!r.v && f.city) { r.v = f.city; r._cp = r._cp || f.citycode; bilan.ville++; }
      if (!r.a && f.name) { r.a = f.name; r.ax = Math.max(1, Math.round(f.distance)); bilan.rue++; }
      if (!/\b\d{5}\b/.test(r.a || "") && f.postcode && nv(f.city) === nv(r.v)) r.c = f.postcode;
    } catch (e) { bilan.erreurs++; console.log("ADRESSE", r.id, e.message); await attendre(1000); }
    await attendre(60);
  }
  console.log("ADRESSES", JSON.stringify(bilan), "noyau sans rue", noyau.filter(r => !(complet[r.id] || {}).a).length, "autres sans rue", tout.filter(r => !r.a).length);
  if (process.env.NOYAU) { const l = {}; noyau.forEach(r => { const c = complet[r.id]; if (c) { const o = {}; ["a", "v", "c", "ax", "d", "ac", "h", "tf", "rm", "pr", "x", "cb", "gr", "t", "k"].forEach(k => { if (c[k] != null && c[k] !== "" && !(Array.isArray(c[k]) && !c[k].length)) o[k] = c[k]; }); l[r.id] = o; } }); fs.writeFileSync(process.env.NOYAU, JSON.stringify(l)); }
  fs.rmSync(S, { recursive: true, force: true }); fs.mkdirSync(S, { recursive: true });
  const z = {}, ops = {}, villes = {}, fic = {};
  noyau.concat(tout).forEach(r => {
    const k = cle(r.lat, r.lon), t = z[k] = z[k] || SEUILS.map(() => 0).concat([0, 0]); SEUILS.forEach((s, i) => { if (!s || r.k >= s) t[i]++; }); t[9] += r.lat; t[10] += r.lon;
    const o = D.reseau(r.o) || r.o || ""; (ops[o] = ops[o] || [o, 0, 0])[1]++; ops[o][2] = Math.max(ops[o][2], r.k || 0);
    if (r.v && r.v.length < 45) { const dep = (r._cp || "").slice(0, /^9[78]/.test(r._cp || "") ? 3 : 2), q = nv(r._v || r.v) + "|" + dep, v = villes[q] = villes[q] || [r._v || r.v, dep, 0, 0, 0]; v[2] += r.lat; v[3] += r.lon; v[4]++; }
  });
  Object.values(z).forEach(t => { t[9] = +(t[9] / t[0]).toFixed(3); t[10] = +(t[10] / t[0]).toFixed(3); });
  tout.forEach(r => { delete r._cp; delete r.p; delete r.s; Object.keys(r).forEach(k => { if (r[k] === "" || r[k] == null || (k === "gr" && !r[k]) || (k === "cb" && r[k] === -1) || (k === "f" && !r[k]) || (k === "d" && !r[k].length)) delete r[k]; }); if (r.ac === "Accès libre") delete r.ac; if (r.pr === String(r.k)) delete r.pr; (fic[cle(r.lat, r.lon)] = fic[cle(r.lat, r.lon)] || []).push(r); });
  Object.keys(z).forEach(k => fic[k] = fic[k] || []); // carré qui ne contient que des stations du trajet : fichier vide
  let oct = 0; Object.keys(fic).forEach(k => { const t = JSON.stringify(fic[k]); oct += t.length; fs.writeFileSync(S + k + ".json", t); });
  const date = new Date().toISOString().slice(0, 10), vl = Object.values(villes).map(v => [v[0], v[1], +(v[2] / v[4]).toFixed(4), +(v[3] / v[4]).toFixed(4), v[4]]).sort((a, b) => b[4] - a[4]).filter((v, i, l) => v[1] || !l.some(x => x[1] && nv(x[0]) === nv(v[0])));
  fs.writeFileSync(S + "index.json", JSON.stringify({ date, pas: PAS, seuils: SEUILS, n: noyau.length + tout.length, z, ops: Object.values(ops).filter(o => o[1] >= 3).sort((a, b) => b[1] - a[1]) }));
  fs.writeFileSync(S + "villes.json", JSON.stringify(vl));
  const c = D.compte(tout.map(r => ({ ...r, p: "FR" }))); console.log("FRANCE", JSON.stringify({ total: noyau.length + tout.length, noyau: noyau.length, ajoutees: tout.length, compte: c, carres: Object.keys(z).length, plusGros: Math.max(...Object.values(z).map(t => t[0])), villes: vl.length, reseaux: Object.keys(ops).length, Mo: +(oct / 1e6).toFixed(1), sansVille: tout.filter(r => !r.v).length, sansPoints: tout.filter(r => !r.d).length }));
  console.log("RESEAUX", Object.values(ops).sort((a, b) => b[1] - a[1]).slice(0, 60).map(o => o[0] + ":" + o[1]).join(" | "));
  console.log("EXEMPLES", tout.filter((r, i) => i % Math.floor(tout.length / 8) === 0).map(r => JSON.stringify(r)).join("\n"));
  if (tout.length < 20000) throw new Error("liste France trop courte : " + tout.length);
})().catch(e => { console.error(e); process.exit(1); });
