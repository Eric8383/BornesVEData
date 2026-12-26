/* Toute la France, découpée en carrés d'un demi-degré (environ 55 × 40 km) : seuls les carrés utiles sont ouverts.
   L'index (france/index.json) donne le nombre de stations de chaque carré par puissance : de loin, la carte montre ces totaux. */
(function (racine) {
  "use strict";
  var PAS = 0.5, J = null, RES = null, CH = null; // J : index ; RES : totaux par réseau ; CH : réseaux choisis (null = tous)
  function poser(j) { J = j && j.z ? j : null; if (J) PAS = J.pas || 0.5; return J; }
  function index() { return J; }
  function poserReseaux(j) { RES = j || null; }
  function choisir(cles) { CH = cles && cles.length ? cles : null; } // réseaux dont les totaux comptent
  function nb(k, r) { // stations du carré k à partir du seuil r, pour les réseaux choisis
    if (!CH || !RES) return J.z[k] ? J.z[k][r] : 0;
    return CH.reduce(function (n, c) { var t = RES[c] && RES[c][k]; return n + ((t && t[r]) || 0); }, 0);
  }
  function cle(lat, lon) { return Math.floor((lat + 90) / PAS) + "_" + Math.floor((lon + 180) / PAS); }
  function carre(k) { var p = k.split("_"), s = p[0] * PAS - 90, o = p[1] * PAS - 180; return { s: s, o: o, n: s + PAS, e: o + PAS }; }
  function dans(b) { // carrés connus qui touchent le rectangle
    if (!J) return [];
    var l = [], i0 = Math.floor((b.s + 90) / PAS), i1 = Math.floor((b.n + 90) / PAS), j0 = Math.floor((b.o + 180) / PAS), j1 = Math.floor((b.e + 180) / PAS);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 2000) return Object.keys(J.z).filter(function (k) { var c = carre(k); return c.n > b.s && c.s < b.n && c.e > b.o && c.o < b.e; });
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) if (J.z[i + "_" + j]) l.push(i + "_" + j);
    return l;
  }
  function boite(lat, lon, km) { var dy = km / 110.6, dx = km / (111.3 * Math.cos(lat * Math.PI / 180)); return { s: lat - dy, n: lat + dy, o: lon - dx, e: lon + dx }; }
  function autour(lat, lon, km) { return dans(boite(lat, lon, km)); }
  function leLong(pts, km) {
    var vu = {}, a = null;
    pts.forEach(function (p, i) { if (a && i < pts.length - 1 && Math.abs(p[0] - a[0]) < 0.03 && Math.abs(p[1] - a[1]) < 0.04) return; a = p; autour(p[0], p[1], km + 3).forEach(function (k) { vu[k] = 1; }); });
    return Object.keys(vu);
  }
  function rang(kw) { var s = J.seuils, r = 0; for (var i = 0; i < s.length; i++) if (s[i] <= kw) r = i; return r; }
  function compte(cles, kw) { if (!J) return 0; var r = rang(kw || 0); return (cles || Object.keys(J.z)).reduce(function (n, k) { return n + nb(k, r); }, 0); }
  /* Ronds avec un total : carrés réunis par 4 ou 16 quand la carte est loin. autres : stations hors de France, comptées avec. */
  function ronds(b, zoom, kw, autres) {
    if (!J) return [];
    var f = zoom <= 5 ? 4 : zoom <= 6 ? 2 : 1, r = rang(kw || 0), g = {};
    function mettre(i, j, n, lat, lon) { if (!n) return; var q = Math.floor(i / f) + "_" + Math.floor(j / f), x = g[q] = g[q] || { n: 0, a: 0, o: 0, s: 90, nn: -90, w: 180, e: -180 }; x.n += n; x.a += n * lat; x.o += n * lon; x.s = Math.min(x.s, i * PAS - 90); x.nn = Math.max(x.nn, i * PAS - 90 + PAS); x.w = Math.min(x.w, j * PAS - 180); x.e = Math.max(x.e, j * PAS - 180 + PAS); }
    dans(b).forEach(function (k) { var z = J.z[k], p = k.split("_"); mettre(+p[0], +p[1], nb(k, r), z[9], z[10]); });
    (autres || []).forEach(function (s) { if (kw && !(s.k >= kw)) return; if (s.lat < b.s || s.lat > b.n || s.lon < b.o || s.lon > b.e) return; var p = cle(s.lat, s.lon).split("_"); mettre(+p[0], +p[1], 1, s.lat, s.lon); });
    return Object.keys(g).map(function (q) { var x = g[q]; return { n: x.n, lat: x.a / x.n, lon: x.o / x.n, b: [[x.s, x.w], [x.nn, x.e]] }; });
  }
  var api = { poser: poser, index: index, poserReseaux: poserReseaux, choisir: choisir, parReseau: function () { return !CH || !!RES; }, cle: cle, carre: carre, dans: dans, autour: autour, leLong: leLong, compte: compte, ronds: ronds };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else racine.France = api;
})(this);
