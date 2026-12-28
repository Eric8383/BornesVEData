/* Liste des bornes de recharge : base vérifiée + base nationale IRVE (France) + OpenStreetMap (Andorre, Espagne, compléments).
   Même code pour la fabrication (scripts/donnees.js, sur GitHub) et pour « Mettre à jour la liste » dans l'appli.
   Une station = {id, n:nom, o:réseau, a:adresse, v:ville, p:"FR"|"ES"|"AD", lat, lon, k:puissance max (kW, 0 = inconnue),
     t:nombre de points (0 = inconnu), f:points rapides, pr:"300/50/22", x:prises (C = CCS, 2 = type 2, H = CHAdeMO, E = prise domestique),
     ac:accès, h:horaires, cb:1|0|-1, gr:1 gratuit, tf:tarif, rm:remarque, s:source (v vérifiée, n relevé Nice, i IRVE, o OpenStreetMap, c Open Charge Map), pv:1 réservé aux clients,
     d:[identifiants des points, pour la disponibilité], na / nn : [accès, texte] sur les trajets vers Nice} */
(function (racine) {
  "use strict";
  var CADRE = { s: 42.35, o: 1.38, n: 42.95, e: 3.15 }; // autour du trajet Le Boulou → Pas de la Case → Andorre
  var ECART = 15; // km de part et d'autre de la route
  var API = "https://tabular-api.data.gouv.fr/api/resources/";
  var STA = API + "4ca78c71-4ea4-475d-bd3a-d4aef88f7bf8/data/";

  function metres(a, b, c, d) {
    var r = Math.PI / 180, x = Math.pow(Math.sin((c - a) * r / 2), 2) + Math.cos(a * r) * Math.cos(c * r) * Math.pow(Math.sin((d - b) * r / 2), 2);
    return 12742000 * Math.asin(Math.sqrt(x));
  }
  function net(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  function oui(v) { return v === true || v === 1 || /^(true|1|oui|yes)$/i.test(String(v == null ? "" : v)); }
  function kw(v) { var p = parseFloat(String(v == null ? "" : v).replace(",", ".")) || 0; return p >= 1000 ? p / 1000 : p; }
  function propre(s) { s = String(s == null ? "" : s).replace(/\s+/g, " ").replace(/ ?\| ?[A-Z]{2}\*[A-Z0-9]+$/, "").trim(); return /^(null|none|nan|undefined|non concern[ée]|inconnu|n\/a|-)$/i.test(s) ? "" : s; }

  // Noms de réseaux ramenés à une seule écriture : le premier motif trouvé gagne.
  var RESEAUX = [[/electra/, "Electra"], [/ionity/, "Ionity"], [/fastned/, "Fastned"], [/tesla/, "Tesla"], [/total ?energies|total marketing|^total$/, "TotalEnergies"],
    [/power ?dot/, "Power Dot"], [/izivia/, "Izivia"], [/lidl/, "Lidl"], [/reveo|revéo/, "Révéo"], [/^aqui/, "AQUÍ"], [/bouygues|^alize/, "Alizé"], [/^regard/, "reGARD"], [/plenitude|be charge/, "Plenitude"], [/allego/, "Allego"],
    [/atlante/, "Atlante"], [/engie|vianeo/, "Engie Vianeo"], [/freshmile/, "Freshmile"], [/iberdrola|bp pulse/, "Iberdrola | bp pulse"], [/green charging/, "Green Charging"],
    [/feda|mou te|forces electriques/, "FEDA"], [/eranovum/, "Eranovum"], [/e ?flux|^road$/, "Road"], [/citeos/, "Citeos"], [/50five/, "50five"], [/^aldi/, "ALDI"], [/ze ?watt/, "Ze-Watt"], [/endesa|enel x/, "Endesa X"], [/driveco/, "Driveco"], [/greenspot/, "Greenspot"], [/chargeguru/, "ChargeGuru"], [/shell/, "Shell Recharge"],
    [/leclerc/, "E.Leclerc"], [/easy charge/, "Easy Charge"], [/milence/, "Milence"], [/dream energy/, "Dream Energy"], [/bump/, "Bump"], [/zunder/, "Zunder"], [/wenea/, "Wenea"], [/^e ?totem/, "E-Totem"], [/^repsol/, "Repsol"], [/^parera/, "Parera Mobilité"], [/etecnic/, "eTecnic"], [/^r3( |$)/, "R3"]];
  function reseau() {
    for (var i = 0; i < arguments.length; i++) { var n = code(arguments[i]) ? "" : net(arguments[i]); if (!n) continue; for (var j = 0; j < RESEAUX.length; j++) if (RESEAUX[j][0].test(n)) return RESEAUX[j][1]; }
    for (i = 0; i < arguments.length; i++) { var p = code(arguments[i]) ? "" : propre(arguments[i]); if (p) return p.length > 40 ? p.slice(0, 39) + "…" : p; }
    return "";
  }

  // Bouygues exploite plusieurs réseaux publics : le début du numéro de station dit lequel.
  function parId(id, o) { return o !== "AQUÍ" && o !== "Alizé" ? o : /^FR\*?AQI/.test(id) ? "AQUÍ" : /^FR\*?S30/.test(id) ? "reGARD" : /^FR\*?S(34|66|11)/.test(id) ? "Révéo" : /^FR\*?P01/.test(id) ? "EFFIA" : "Alizé"; }

  function code(s) { return /^[A-Z]{2}\*|[0-9a-f]{16,}|[0-9a-f]{8}-[0-9a-f]{4}-|\/[A-Z0-9]{8,}$|^LFR\d+EVCP|\/[a-z]?\d{4,}$/.test(String(s || "")); }
  function casse(s) { // tout en majuscules → écriture normale
    if (!s || s !== s.toUpperCase() || !/[A-Z]{4}/.test(s)) return s;
    return s.toLowerCase().split(/([\s'’\-(\/]+)/).map(function (m, i) { return i && /^(de|du|des|la|le|les|et|sur|d|l|au|aux)$/.test(m) ? m : m.charAt(0).toUpperCase() + m.slice(1); }).join("");
  }
  function commune(a) { // « Rue X, 66000 Perpignan » ou « Rue X, Perpignan 66000 France »
    var m = /\b\d{5}\b[\s,]+(?!france)([^,\d]+?)\s*(?:,|\bfrance|$)/i.exec(a || "") || /,\s*([^,]+?)\s+\d{5}\b/.exec(a || ""); return m ? casse(m[1].trim()) : "";
  }
  /* Beaucoup de réseaux publient un code illisible à la place du nom : on affiche alors réseau + rue. */
  function nommer(n, o, a, v) {
    n = propre(n).replace(/\s*[-–]?\s*powered by driveco/i, ""); o = o || ""; var illisible = code(n) || n.length < 3; n = casse(n.replace(/\s*\/\s*\d+$/, ""));
    var rue = casse(propre(a)).split(",")[0].replace(/\s*\b\d{5}\b.*$/, "").trim(); if (rue.length > 42) rue = rue.slice(0, 41) + "…";
    if (illisible || net(n) === net(v) || net(n) === net(o) || net(reseau(n)) === net(o) && /s\.? ?l\.?$/i.test(n) || /^station( de recharge)?$/i.test(n)) return [o || "Borne", rue || v].filter(Boolean).join(" – ");
    return n;
  }

  /* ---- Base nationale IRVE ---- */
  function pages(lire, url, max) {
    var out = [];
    function une(u, n) {
      return lire(u).then(function (t) {
        var j = JSON.parse(t); out = out.concat(j.data || []);
        var s = j.links && j.links.next;
        if (s && n >= max) throw new Error("trop de réponses");
        return s ? une(s, n + 1) : out;
      });
    }
    return une(url, 1);
  }
  function boite(lire, b, kwMin) { // toutes les lignes (un point de charge = une ligne) d'un rectangle
    return pages(lire, STA + "?page_size=200" + (kwMin ? "&puissance_nominale__greater=" + (kwMin - 1) : "") +
      "&consolidated_latitude__greater=" + b.s.toFixed(5) + "&consolidated_latitude__less=" + b.n.toFixed(5) +
      "&consolidated_longitude__greater=" + b.o.toFixed(5) + "&consolidated_longitude__less=" + b.e.toFixed(5), 60);
  }
  function autour(lat, lon, km) { var dy = km / 110.6, dx = km / (111.3 * Math.cos(lat * Math.PI / 180)); return { s: lat - dy, n: lat + dy, o: lon - dx, e: lon + dx }; }
  function boitesTrajet(pts, km) { // un rectangle par tronçon d'environ 25 km
    var l = [], b = null, d = 0;
    pts.forEach(function (p, i) {
      if (i) d += metres(pts[i - 1][0], pts[i - 1][1], p[0], p[1]) / 1000;
      if (!b) b = { s: p[0], n: p[0], o: p[1], e: p[1] };
      b.s = Math.min(b.s, p[0]); b.n = Math.max(b.n, p[0]); b.o = Math.min(b.o, p[1]); b.e = Math.max(b.e, p[1]);
      if (d >= 25 || i === pts.length - 1) { l.push(b); b = { s: p[0], n: p[0], o: p[1], e: p[1] }; d = 0; }
    });
    return l.map(function (z) { var a = autour(z.s, z.o, km), c = autour(z.n, z.e, km); return { s: a.s, o: a.o, n: c.n, e: c.e }; });
  }
  /* Réseaux ouverts à tous qui déclarent pourtant presque toutes leurs bornes « Accès réservé » (28/12/2026 : Electra 393 sur 397,
     Ionity 172 sur 189, Plenitude et Shell toutes) : chez eux, cette mention ne veut rien dire. Même liste dans Bornes.kt. */
  var OUVERTS = /^(electra|ionity|plenitude|shell recharge|fastned|modulo)( |$)/;
  function acces(o, ac) { return /réserv/i.test(ac || "") && OUVERTS.test(net(o)) ? "Réseau ouvert à tous" : ac || ""; }
  function depuisIrve(lignes) {
    var vus = {}, g = {}, ordre = [];
    lignes.forEach(function (r, i) {
      var la = +r.consolidated_latitude, lo = +r.consolidated_longitude; if (!la || !lo) return;
      var pdc = propre(r.id_pdc_itinerance) || "?" + i; if (vus[pdc]) return; vus[pdc] = 1;
      var st = propre(r.id_station_itinerance), k = st || la.toFixed(4) + "," + lo.toFixed(4) + "|" + net(r.nom_station);
      // Même numéro de station pour des points éloignés (certains réseaux n'en donnent qu'un pour toute une ville) : une station par endroit.
      if (g[k] && metres(g[k].la, g[k].lo, la, lo) > 400) k += "@" + la.toFixed(3) + "," + lo.toFixed(3);
      if (!g[k]) { g[k] = []; g[k].la = la; g[k].lo = lo; ordre.push(k); } g[k].push(r);
    });
    return ordre.map(function (k) {
      var l = g[k], r = l.slice().sort(function (a, b) { return kw(b.puissance_nominale) - kw(a.puissance_nominale); })[0], ps = l.map(function (x) { return Math.round(kw(x.puissance_nominale)); });
      function un(c) { for (var i = 0; i < l.length; i++) { var v = propre(l[i][c]); if (v) return v; } return ""; }
      function a(c) { return l.some(function (x) { return oui(x[c]); }); }
      var km = Math.max.apply(null, ps), cb = un("paiement_cb"), o = parId(k, reseau(r.nom_enseigne, r.nom_operateur, r.nom_amenageur));
      return { id: k.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60), n: nommer(un("nom_station"), o, un("adresse_station"), commune(un("adresse_station"))), o: o, a: casse(un("adresse_station")), v: commune(un("adresse_station")), p: "FR",
        lat: +(+r.consolidated_latitude).toFixed(5), lon: +(+r.consolidated_longitude).toFixed(5), k: km, t: l.length, f: ps.filter(function (x) { return x >= 50; }).length,
        pr: ps.filter(function (x, i) { return x && ps.indexOf(x) === i; }).sort(function (x, y) { return y - x; }).join("/"),
        x: (a("prise_type_combo_ccs") ? "C" : "") + (a("prise_type_2") ? "2" : "") + (a("prise_type_chademo") ? "H" : "") + (a("prise_type_ef") ? "E" : ""),
        ac: acces(o, un("condition_acces")), h: un("horaires").replace(/^Mo-Su 00:00-(23:5\d|24:00|00:00)$/, "24/7"), cb: cb === "" ? -1 : oui(cb) ? 1 : 0, gr: a("gratuit") ? 1 : 0, tf: un("tarification").slice(0, 160), rm: un("observations").slice(0, 200), s: "i",
        d: l.map(function (x) { return propre(x.id_pdc_itinerance); }).filter(Boolean) };
    });
  }

  /* ---- OpenStreetMap ---- */
  function depuisOsm(json) {
    return ((json && json.elements) || []).filter(function (e) { var t = e.tags || {}; return t.amenity === "charging_station" && t.motorcar !== "no" && !/^(private|no)$/.test(t.access || "") && !(t.bicycle === "yes" && t.motorcar !== "yes" && !Object.keys(t).some(function (k) { return /^socket:(type2|chademo|tesla)/.test(k); })); }).map(function (e) {
      var t = e.tags, ps = [], n = 0, x = "";
      [["type2_combo", "C"], ["tesla_supercharger_ccs", "C"], ["tesla_supercharger", "C"], ["type2", "2"], ["type2_cable", "2"], ["chademo", "H"], ["schuko", "E"], ["typee", "E"], ["type3c", ""]].forEach(function (d) {
        var c = t["socket:" + d[0]]; if (!c || c === "no") return;
        if (x.indexOf(d[1]) < 0) x += d[1];
        n += parseInt(c, 10) || 0; var w = kw(String(t["socket:" + d[0] + ":output"] || "").replace(/;.*/, "").replace(/ ?kva?w?/i, "")); if (w) ps.push(Math.round(w));
      });
      [t["charging_station:output"], t.maxpower, t.output].forEach(function (w) { w = kw(String(w || "").replace(/ ?kw/i, "")); if (w) ps.push(Math.round(w)); });
      ps = ps.filter(function (w) { return w >= 2 && w <= 1000; });
      var k = ps.length ? Math.max.apply(null, ps) : 0, c = parseInt(t.capacity, 10) || 0, cb = t["payment:credit_cards"] || t["payment:contactless"] || t["payment:debit_cards"];
      if (!k) { var q = /(\d+(?:[.,]\d+)?) ?kw/i.exec(t.name || ""); if (q) k = Math.round(kw(q[1])); }
      return { id: e.type.charAt(0) + e.id, n: propre(t.name) || propre(t.operator) || propre(t.brand) || propre(t.network) || "Borne de recharge", o: reseau(t.brand, t.network, t.operator), a: [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" "), v: propre(t["addr:city"]), p: t._p || "",
        lat: +(e.lat != null ? e.lat : e.center.lat).toFixed(5), lon: +(e.lon != null ? e.lon : e.center.lon).toFixed(5), k: k, t: c || n, f: k >= 50 ? c || n : 0,
        pr: ps.filter(function (w, i) { return ps.indexOf(w) === i; }).sort(function (a, b) { return b - a; }).join("/"), x: x, ac: t.access === "customers" ? "Réservé aux clients" : t.access === "permissive" || t.access === "yes" ? "Accès libre" : "",
        h: propre(t.opening_hours), cb: cb === "yes" ? 1 : cb === "no" ? 0 : -1, gr: t.fee === "no" ? 1 : 0, tf: propre(t.charge).slice(0, 160), rm: "", s: "o" };
    });
  }

  /* ---- Réunion : une seule fiche par station ---- */
  function completer(g, r) { // g gardée, r apporte ce qui manque
    ["a", "v", "c", "ac", "h", "tf", "rm", "pr", "o"].forEach(function (c) { if (!g[c] && r[c]) g[c] = r[c]; });
    if (g.cb === -1) g.cb = r.cb; if (!g.k) g.k = r.k; if (!g.gr && !g.tf) g.gr = r.gr;
    (r.x || "").split("").forEach(function (c) { if ((g.x || "").indexOf(c) < 0) g.x = (g.x || "") + c; });
    if (r.d && r.d.length) g.d = (g.d || []).concat(r.d.filter(function (x) { return (g.d || []).indexOf(x) < 0; }));
  }
  function proche(liste, r, dm, test) { var m = null, best = dm; liste.forEach(function (g) { if (Math.abs(g.lat - r.lat) > 0.003) return; var d = metres(g.lat, g.lon, r.lat, r.lon); if (d <= best && test(g)) { best = d; m = g; } }); return m; }
  function puissances(a, b) { var l = (a + "/" + b).split("/").map(function (x) { return Math.round(parseFloat(x)); }).filter(Boolean); return l.filter(function (x, i) { return l.indexOf(x) === i; }).sort(function (x, y) { return y - x; }).join("/"); }
  function reunir(base, irve, osm) {
    var out = [], par = {}, nb;
    base.forEach(function (r) { // vérifiées d'abord ; une station du relevé « Nice » déjà vérifiée ne fait qu'une fiche
      var o = {}; Object.keys(r).forEach(function (c) { o[c] = r[c]; }); if (o.o) o.o = parId(o.id, reseau(o.o));
      var g = o.s === "n" && proche(out, o, 60, function (x) { return x.o === o.o || (x.k >= 150 && x.k === o.k); });
      if (g) { completer(g, o); if (o.na && !g.na) g.na = o.na; if (o.nn && !g.nn) g.nn = o.nn; g.t = Math.max(g.t || 0, o.t || 0); g.k = Math.max(g.k || 0, o.k || 0); return; }
      out.push(o); par[o.id] = o;
    });
    nb = out.length;
    var fixes = out.slice();
    irve.forEach(function (r) {
      var meme = function (g) { return !g.o || !r.o || reseau(g.o) === reseau(r.o) || (g.k >= 100 && g.k === r.k); };
      var g = par[r.id] || proche(fixes, r, 60, meme);
      if (g) { completer(g, r); g.t = Math.max(g.t || 0, (g.d || []).length); g.pr = puissances(g.pr, r.pr); return; }
      // La même station est parfois découpée (une ligne par borne) : même réseau à moins de 40 m = une seule fiche.
      g = proche(out.slice(nb), r, 40, meme);
      if (g) { completer(g, r); g.t = (g.d || []).length || g.t + r.t; g.f += r.f; g.k = Math.max(g.k, r.k); g.pr = puissances(g.pr, r.pr); return; }
      out.push(r); par[r.id] = r;
    });
    osm.forEach(function (r) {
      var g = proche(out, r, 40, function () { return true; }) || proche(out, r, 180, function (x) { return x.o && r.o && reseau(x.o) === reseau(r.o); });
      if (g) { completer(g, r); if (!g.t) g.t = r.t; if (g.pr && r.pr) g.pr = puissances(g.pr, r.pr); return; }
      if (!par[r.id]) { out.push(r); par[r.id] = r; }
    });
    return out;
  }

  function distRoute(pts, lat, lon) { // km
    var best = 1e9, kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
    for (var j = 0; j < pts.length - 1; j++) {
      var ax = (pts[j][1] - lon) * kx, ay = (pts[j][0] - lat) * ky, dx = (pts[j + 1][1] - lon) * kx - ax, dy = (pts[j + 1][0] - lat) * ky - ay, L2 = dx * dx + dy * dy;
      var t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0; best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return best;
  }

  /* ---- Mise à jour depuis l'appli : la base nationale est relue, le reste (vérifié, OpenStreetMap) est gardé ---- */
  function maj(lire, j, avance) {
    var bs = boitesTrajet(j.traj.pts, ECART), lignes = [], i = 0;
    function suite() { if (i >= bs.length) return Promise.resolve(); if (avance) avance(i, bs.length); return boite(lire, bs[i++]).then(function (l) { lignes = lignes.concat(l); return suite(); }); }
    return suite().then(function () {
      var irve = depuisIrve(lignes).filter(function (r) { return distRoute(j.traj.pts, r.lat, r.lon) <= ECART; });
      var base = j.r.filter(function (r) { return r.s === "v" || r.s === "n"; }).map(function (r) { var o = JSON.parse(JSON.stringify(r)); delete o.d; return o; });
      var avant = j.r.filter(function (r) { return r.s === "i"; }).length;
      if (irve.length < 50 || irve.length < avant * 0.7) throw new Error("liste incomplète, refusée");
      return reunir(base, irve, j.r.filter(function (r) { return r.s === "o" || r.s === "c"; }));
    });
  }

  /* ---- Disponibilité en direct ---- */
  var DIRECT = "https://proxy.transport.data.gouv.fr/resource/consolidation-nationale-irve-dynamique";
  /* Occupation en direct. lire(points) → texte CSV du fichier national (ou seulement les lignes de ces points), ou null si rien n'a changé.
     Ne pas utiliser l'API tabulaire pour cela : elle ne donne qu'une copie faite une fois par jour. */
  function dispo(lire, stations) { // → {idStation:{l:libres, o:occupés, h:hors service, u:inconnus, q:date la plus récente}} ou null
    var ids = [], res = {}, dyn = {}, veut = {};
    stations.forEach(function (s) { (s.d || []).forEach(function (x) { ids.push(x); veut[x] = 1; }); });
    return Promise.resolve(lire(ids)).then(function (txt) {
      if (txt == null) return null;
      var li = String(txt).split(/\r?\n/), c = li[0].replace(/"/g, "").split(","), I = c.indexOf("id_pdc_itinerance"), E = c.indexOf("etat_pdc"), O = c.indexOf("occupation_pdc"), H = c.indexOf("horodatage");
      if (I < 0 || O < 0 || H < 0) throw new Error("fichier inattendu");
      for (var k = 1; k < li.length; k++) {
        if (!li[k]) continue; var v = li[k].replace(/"/g, "").split(","); if (!veut[v[I]]) continue;
        var q = String(v[H] || "").replace(" ", "T"), p = dyn[v[I]];
        if (!p || !(Date.parse(p.horodatage) >= Date.parse(q))) dyn[v[I]] = { etat_pdc: v[E], occupation_pdc: v[O], horodatage: q }; // un point peut être publié deux fois : le plus récent gagne
      }
      stations.forEach(function (s) {
        if (!s.d || !s.d.length) return;
        var o = { l: 0, o: 0, h: 0, u: 0, q: "" };
        s.d.forEach(function (x) {
          var r = dyn[x]; if (!r) { o.u++; return; }
          var q = r.horodatage, age = Date.now() - Date.parse(q); if (!o.q || Date.parse(q) > Date.parse(o.q)) o.q = q;
          var e = String(r.etat_pdc || "");
          if (/hors/.test(e)) o.h++;
          else if (!(age < 7 * 864e5)) o.u++; // relevé trop vieux : on ne l'affiche pas comme un état actuel
          else if (r.occupation_pdc === "libre") o.l++; else if (/occupe|reserve/.test(r.occupation_pdc)) o.o++; else o.u++;
        });
        res[s.id] = o;
      });
      return res;
    });
  }

  function compte(l) {
    var c = { total: l.length, FR: 0, AD: 0, ES: 0, lentes: 0, rapides: 0, ultra: 0, inconnue: 0, points: 0 };
    l.forEach(function (r) { c[r.p]++; c.points += r.t || 0; !r.k ? c.inconnue++ : r.k < 50 ? c.lentes++ : r.k < 150 ? c.rapides++ : c.ultra++; });
    return c;
  }
  /* Autour du trajet principal (Andorre et Espagne comprises), par opposition aux stations de la route de Nice. */
  function locale(r, pts) { return r.p !== "FR" || distRoute(pts, r.lat, r.lon) <= ECART; }
  var api = { locale: locale, acces: acces, CADRE: CADRE, ECART: ECART, metres: metres, net: net, reseau: reseau, casse: casse, nommer: nommer, parId: parId, commune: commune, completer: completer, boite: boite, boitesTrajet: boitesTrajet, autour: autour, depuisIrve: depuisIrve, depuisOsm: depuisOsm, reunir: reunir, distRoute: distRoute, maj: maj, DIRECT: DIRECT, dispo: dispo, compte: compte, pages: pages, STA: STA };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else racine.Donnees = api;
})(this);
