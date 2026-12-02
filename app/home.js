/* TV Lite - pantalla de inicio y panel Configurar. */
(function (TL) {
  "use strict";
  var $ = TL.$, cfg = TL.cfg;
  var BREW_ID = "xvvl3S1bvH.TizenBrewStandalone";
  var TIZENTUBE_MODULE = "@foxreis/tizentube";

  /* Tabla de apps conocidas. ids: alternativas (Tizen 5.0 primero); nombre: regex alternativo contra el nombre
     que devuelve getAppsInfo; dial/hub: respaldo por REST local de la tele (ver core.js).
     action: app propia sin id (siempre visible salvo que dependa de otra app). */
  var TILES = [
    { id: "tv", name: "TV", ini: "TV", color: "#2563eb", action: "tv", glyph: "tv" },
    { id: "netflix", name: "Netflix", ini: "N", color: "#b20710", dial: "Netflix", hub: "11101200001", icon: "3201907018807",
      ids: ["org.tizen.netflix-app", "RN1MCdNq8t.Netflix", "11101200001.Netflix"], re: /^netflix$/i },
    { id: "youtube", name: "YouTube", ini: "YT", color: "#c4302b", dial: "YouTube", icon: "111299001912",
      ids: ["9Ur5IzDKqV.TizenYouTube", "111299001912.YouTube"], re: /^youtube$/i },
    { id: "tizentube", name: "TizenTube", ini: "TT", color: "#7a1fa2", action: "tizentube", glyph: "play", needs: [BREW_ID] },
    { id: "prime", name: "Prime Video", ini: "P", color: "#146eb4", dial: "Amazon", icon: "3201512006785",
      ids: ["evKhCgZelL.AmazonIgnitionLauncher2", "org.tizen.primevideo", "111299001578.Amazon_Video"], re: /^(amazon )?(instant |prime )?video$/i },
    { id: "disney", name: "Disney+", ini: "D+", color: "#0b2a7a", hub: "3201901017640",
      ids: ["MCmYXNxgcu.DisneyPlus"], re: /^disney\+?$/i },
    { id: "stremio", name: "Stremio", ini: "S", color: "#4b3a9a", hub: "3202306031311",
      ids: ["IkWsFHtOY9.Stremio", "com.stremio.one"] },
    /* Ids leidos de esta tele con `0 vd_applist` (UE43RU7092, Tizen 5.0, 2026-12-01). */
    { id: "apunt", name: "À Punt", ini: "AP", color: "#e30613", hub: "3202306031239", ids: ["L8m2v7V61v.Punt"] },
    { id: "rtve", name: "RTVE Play", ini: "RT", color: "#d1121a", hub: "3201904018214", ids: ["ubrNshqKcU.ALaCarta"] },
    { id: "atres", name: "Atresplayer", ini: "A3", color: "#f07c00", hub: "11101300901", ids: ["Y7yjOduDyF.Atresplayer"] },
    { id: "mitele", name: "Mitele", ini: "MT", color: "#1d4ed8", hub: "3201511006564", ids: ["BTqpJutesE.Mitele"] },
    { id: "hbo", name: "HBO Max", ini: "HB", color: "#5b21b6", hub: "3201601007230", ids: ["cj37Ni3qXM.HBONow"] },
    { id: "tres", name: "3Cat", ini: "3C", color: "#111827", hub: "3201902017785", ids: ["PzkKxRdFT6.TV3"] },
    { id: "spotify", name: "Spotify", ini: "Sp", color: "#15803d", hub: "3201606009684", ids: ["rJeHak5zRg.Spotify"] },
    { id: "crunchy", name: "Crunchyroll", ini: "CR", color: "#ea580c", hub: "3202302030097", ids: ["OGLLvqej7u.CrunchyrollWebApp"] },
    { id: "twitch", name: "Twitch", ini: "Tw", color: "#6d28d9", hub: "3202203026841", ids: ["Jz7aUrV2Q4.Twitch"] },
    { id: "stremiok", name: "StremioK", ini: "SK", color: "#3a2f78", ids: [], re: /stremio ?k/i },
    { id: "iptv", name: "IPTV", ini: "IP", color: "#0f766e", action: "iptv", glyph: "broadcast" },
    { id: "tizenbrew", name: "TizenBrew", ini: "TB", color: "#9a3412", glyph: "code", ids: [BREW_ID], re: /tizenbrew/i },
    { id: "ajustes", name: "Ajustes", ini: "Aj", color: "#475569", action: "settings", glyph: "gear" },
    { id: "apps", name: "Apps", ini: "Ap", color: "#334155", glyph: "grid", ids: ["com.samsung.tv.store"], re: /^(apps|samsung apps|app store)$/i }
  ];
  var CONFIG_TILE = { id: "config", name: "Configurar", ini: "Cf", color: "#4b5d7a", action: "config", glyph: "sliders", fixed: true };
  var byId = {}, i;
  for (i = 0; i < TILES.length; i++) { byId[TILES[i].id] = TILES[i]; }

  /* Favoritas: primera fila (en el orden configurado). El resto va a "Todas las apps". */
  var FAV = { tv: 1, iptv: 1, youtube: 1, tizentube: 1, netflix: 1, prime: 1, disney: 1, stremio: 1 };
  var ICON_BASE = "file:///opt/share/webappservice/apps_icon/Panel/";
  var STEP = 288, VIEW_W = 1728; /* 260 de tarjeta + 28 de hueco; zona visible entre margenes de 96 */
  var G_ATTR = " class=\"glyph\" viewBox=\"0 0 64 64\" width=\"64\" height=\"64\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"";
  var GLYPHS = {
    tv: "<rect x=\"8\" y=\"12\" width=\"48\" height=\"32\" rx=\"5\"/><path d=\"M22 54h20M32 44v10\"/>",
    broadcast: "<circle cx=\"32\" cy=\"34\" r=\"4\" fill=\"#fff\"/><path d=\"M23 25a13 13 0 0 0 0 18M41 25a13 13 0 0 1 0 18M15 17a24 24 0 0 0 0 34M49 17a24 24 0 0 1 0 34\"/>",
    play: "<rect x=\"6\" y=\"14\" width=\"52\" height=\"36\" rx=\"10\"/><path d=\"M26 23l16 9-16 9z\" fill=\"#fff\"/>",
    gear: "<circle cx=\"32\" cy=\"32\" r=\"14\"/><circle cx=\"32\" cy=\"32\" r=\"5\"/><path d=\"M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4 4M45 45l4 4M49 15l-4 4M19 45l-4 4\" stroke-width=\"6\"/>",
    grid: "<rect x=\"11\" y=\"11\" width=\"18\" height=\"18\" rx=\"5\"/><rect x=\"35\" y=\"11\" width=\"18\" height=\"18\" rx=\"5\"/><rect x=\"11\" y=\"35\" width=\"18\" height=\"18\" rx=\"5\"/><rect x=\"35\" y=\"35\" width=\"18\" height=\"18\" rx=\"5\"/>",
    sliders: "<path d=\"M10 16h44M10 32h44M10 48h44\"/><circle cx=\"22\" cy=\"16\" r=\"5\" fill=\"#fff\"/><circle cx=\"42\" cy=\"32\" r=\"5\" fill=\"#fff\"/><circle cx=\"28\" cy=\"48\" r=\"5\" fill=\"#fff\"/>",
    code: "<path d=\"M22 20L10 32l12 12M42 20l12 12-12 12M36 16l-8 32\"/>"
  };

  var installed = null; /* {ids:{}, names:[{id,name}]} o null si no se pudo leer */
  var shown = [], idx = 0, nodes = [], n0 = 0, offs = [0, 0];

  function orderedIds() {
    var out = [], seen = {}, k, id;
    for (k = 0; k < cfg.order.length; k++) { id = cfg.order[k]; if (byId[id] && !seen[id]) { seen[id] = 1; out.push(id); } }
    for (k = 0; k < TILES.length; k++) { if (!seen[TILES[k].id]) { out.push(TILES[k].id); } }
    return out;
  }

  /* id real instalado para una tile, o "" */
  function resolve(t) {
    var k, n;
    if (!installed) { return t.ids && t.ids.length ? t.ids[0] : ""; }
    for (k = 0; t.ids && k < t.ids.length; k++) { if (installed.ids[t.ids[k]]) { return t.ids[k]; } }
    if (t.re) { for (k = 0; k < installed.names.length; k++) { n = installed.names[k]; if (t.re.test(n.name)) { return n.id; } } }
    return "";
  }
  function isPresent(t) {
    var k;
    if (t.needs) { for (k = 0; k < t.needs.length; k++) { if (installed && !installed.ids[t.needs[k]] && !cfg.forceAll) { return false; } } return true; }
    if (t.action) { return true; }
    if (!installed || cfg.forceAll) { return true; }
    return !!resolve(t);
  }

  TL.homeScan = function (done) {
    try {
      window.tizen.application.getAppsInfo(function (list) {
        var ids = {}, names = [], k, a;
        for (k = 0; k < list.length; k++) { a = list[k]; if (a.id) { ids[a.id] = 1; names.push({ id: a.id, name: a.name || "" }); } }
        installed = { ids: ids, names: names };
        done();
      }, function () { installed = null; done(); });
    } catch (e) { installed = null; done(); }
  };

  function rowOf(k) { return k < n0 ? 0 : 1; }
  function rowStart(r) { return r ? n0 : 0; }
  function rowEnd(r) { return r ? shown.length - 1 : n0 - 1; }

  /* Oscurece un color #rrggbb multiplicando cada canal por f. */
  function shade(hex, f) {
    var v = parseInt(hex.slice(1), 16), r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
    return "rgb(" + Math.round(r * f) + "," + Math.round(g * f) + "," + Math.round(b * f) + ")";
  }
  function ensureVisible() {
    var r = rowOf(idx), p = idx - rowStart(r), cnt = rowEnd(r) - rowStart(r) + 1;
    var o = offs[r], left = p * STEP, right = (p + 1) * STEP - 28;
    if (left < o) { o = left; }
    if (right - o > VIEW_W) { o = right - VIEW_W; }
    o = Math.max(0, Math.min(o, cnt * STEP - 28 - VIEW_W));
    offs[r] = o;
    $("strip" + r).style.webkitTransform = $("strip" + r).style.transform = "translateX(" + (-o) + "px)";
  }
  function paintFocus() {
    var k;
    for (k = 0; k < nodes.length; k++) { nodes[k].className = "tile" + (k === idx ? " focus" : ""); }
    ensureVisible();
  }
  function mkNode(t) {
    var n = document.createElement("div"), card, ini, img, id;
    n.className = "tile";
    n.innerHTML = "<div class=\"card\"></div><div class=\"ring\"></div><div class=\"nm\"></div>";
    card = n.firstChild;
    card.style.background = "linear-gradient(145deg," + shade(t.color, 0.62) + "," + shade(t.color, 0.3) + ")";
    n.lastChild.textContent = t.name;
    if (t.glyph) {
      card.innerHTML = "<svg xmlns=\"http://www.w3.org/2000/svg\"" + G_ATTR + ">" + GLYPHS[t.glyph] + "</svg>";
    } else {
      id = t.icon || t.hub;
      ini = document.createElement("div");
      ini.className = id ? "ini off" : "ini";
      ini.textContent = t.ini;
      card.appendChild(ini);
      if (id) {
        img = document.createElement("img");
        img.className = "logo";
        img.setAttribute("width", "112"); img.setAttribute("height", "112");
        img.onerror = function () { if (img.parentNode) { img.parentNode.removeChild(img); } ini.className = "ini"; };
        img.src = ICON_BASE + id + "/250x250.png";
        card.appendChild(img);
      }
    }
    return n;
  }
  TL.homeBuild = function () {
    var ids = orderedIds(), strips = [$("strip0"), $("strip1")], k, t, n, prevId = shown[idx] && shown[idx].id, a = [], b = [];
    for (k = 0; k < ids.length; k++) {
      t = byId[ids[k]];
      if (!cfg.hidden[t.id] && isPresent(t)) { (FAV[t.id] ? a : b).push(t); }
    }
    b.push(CONFIG_TILE);
    n0 = a.length; shown = a.concat(b); offs = [0, 0];
    strips[0].innerHTML = ""; strips[1].innerHTML = ""; nodes = [];
    for (k = 0; k < shown.length; k++) {
      n = mkNode(shown[k]);
      strips[k < n0 ? 0 : 1].appendChild(n); nodes.push(n);
    }
    $("sec0").style.display = n0 ? "" : "none";
    $("stat").textContent = "TV Lite \u00b7 " + shown.length + " apps";
    idx = 0;
    for (k = 0; k < shown.length; k++) { if (shown[k].id === prevId) { idx = k; } }
    paintFocus();
  };

  function activate(t) {
    function res(ok) { if (!ok) { TL.toast(t.name + ": no se pudo abrir"); } }
    if (t.action === "tv") { TL.toast("Cambiando a TV…"); TL.switchToTV(function (ok) { if (!ok) { TL.toast("No se pudo cambiar a TV"); } }); }
    else if (t.action === "iptv") { TL.go("iptv"); }
    else if (t.action === "config") { TL.go("config"); }
    else if (t.action === "settings") { TL.launchSettings(res); }
    else if (t.action === "tizentube") { TL.launchBrew(BREW_ID, TIZENTUBE_MODULE, res); }
    else {
      var id = resolve(t) || (t.ids && t.ids[0]);
      if (!id) { res(false); return; }
      TL.launchApp(id, t, res);
    }
  }
  TL.home = {
    show: function () { $("home").className = "screen"; paintFocus(); },
    hide: function () { $("home").className = "screen hidden"; },
    key: function (c) {
      var r = rowOf(idx);
      if (c === 37 && idx > rowStart(r)) { idx--; paintFocus(); }
      else if (c === 39 && idx < rowEnd(r)) { idx++; paintFocus(); }
      else if (c === 38 && r === 1 && n0 > 0) { idx = Math.min(idx - n0, n0 - 1); paintFocus(); }
      else if (c === 40 && r === 0) { idx = n0 + Math.min(idx, shown.length - n0 - 1); paintFocus(); }
      else if (c === 13) { activate(shown[idx]); }
      /* BACK en inicio: no hace nada (no salir) */
    }
  };

  /* ---------- Configurar ---------- */
  var rows = [], ri = 0, ci = 0;

  function mkCell(text, cls) {
    var s = document.createElement("span");
    s.className = "cell" + (cls ? " " + cls : "");
    s.textContent = text;
    return s;
  }
  function addRow(model) {
    var el = document.createElement("div"), t;
    el.className = model.sec ? "sec" : "crow";
    model.el = el; model.cells = [];
    if (model.sec) { el.textContent = model.label; }
    else {
      t = document.createElement("span"); t.className = "t"; t.textContent = model.label || ""; el.appendChild(t);
      if (model.kind === "tile") {
        model.cells = [mkCell(""), mkCell("▲ subir"), mkCell("▼ bajar")];
      } else if (model.kind === "toggle" || model.kind === "button") {
        model.cells = [mkCell("")];
      } else if (model.kind === "input") {
        var w = document.createElement("span"), inp = document.createElement("input");
        w.className = "iw"; inp.type = "text"; inp.value = model.get(); inp.placeholder = model.ph || "";
        inp.setAttribute("autocomplete", "off");
        w.appendChild(inp); el.appendChild(w);
        model.input = inp; model.wrap = w; model.cells = [];
        inp.onblur = function () { model.set(inp.value.replace(/^\s+|\s+$/g, "")); TL.saveCfg(); };
      }
      var k;
      for (k = 0; k < model.cells.length; k++) { el.appendChild(model.cells[k]); }
    }
    $("cfglist").appendChild(el);
    rows.push(model);
  }
  function tileModels() {
    var ids = orderedIds(), out = [], k;
    for (k = 0; k < ids.length; k++) { out.push(ids[k]); }
    return out;
  }
  function rebuild() {
    var order = tileModels(), k;
    $("cfglist").innerHTML = ""; rows = [];
    addRow({ sec: true, label: "Mosaicos de inicio (OK muestra/oculta, ▲▼ reordena)" });
    for (k = 0; k < order.length; k++) { addRow({ kind: "tile", id: order[k], label: byId[order[k]].name }); }
    addRow({ sec: true, label: "Detección de apps" });
    addRow({ kind: "toggle", id: "forceAll", label: "Mostrar apps no detectadas" });
    addRow({ sec: true, label: "IPTV: listas M3U (OK para editar con el teclado)" });
    for (k = 0; k < 3; k++) {
      (function (n) {
        addRow({ kind: "input", label: "Lista " + (n + 1), ph: n ? "(vacío = sin usar)" : TL.DEFAULT_PLAYLIST,
          get: function () { return cfg.playlists[n] || ""; }, set: function (v) { cfg.playlists[n] = v; TL.iptvDirty = true; } });
      })(k);
    }
    addRow({ kind: "input", label: "EPG XMLTV (.xml o .xml.gz)", ph: TL.DEFAULT_EPG,
      get: function () { return cfg.epg; }, set: function (v) { cfg.epg = v; TL.iptvDirty = true; } });
    addRow({ kind: "button", id: "reset", label: "Restablecer todo" });
    paintCfg();
  }
  function focusables(r) { return r.kind === "input" ? 1 : r.cells.length; }
  function paintCfg() {
    var k, r, c, t;
    for (k = 0; k < rows.length; k++) {
      r = rows[k];
      if (r.sec) { continue; }
      if (r.kind === "tile") {
        t = !cfg.hidden[r.id];
        r.cells[0].textContent = t ? "Visible" : "Oculta";
        r.cells[0].className = "cell " + (t ? "on" : "off");
      } else if (r.kind === "toggle") {
        r.cells[0].textContent = cfg.forceAll ? "Sí" : "No";
        r.cells[0].className = "cell " + (cfg.forceAll ? "on" : "off");
      } else if (r.kind === "button") { r.cells[0].textContent = "Restablecer"; r.cells[0].className = "cell"; }
      if (r.kind === "input") { r.wrap.className = "iw" + (k === ri ? " focus" : ""); }
      else {
        for (c = 0; c < r.cells.length; c++) {
          r.cells[c].className = r.cells[c].className.replace(/ ?focus/g, "") + (k === ri && c === ci ? " focus" : "");
        }
      }
    }
    var y = ri * 60 - 300;
    $("cfglist").style.top = (-Math.max(0, y)) + "px";
  }
  function moveRow(d) {
    var n = ri + d;
    while (n >= 0 && n < rows.length && rows[n].sec) { n += d; }
    if (n < 0 || n >= rows.length) { return; }
    ri = n; if (ci >= focusables(rows[ri])) { ci = 0; } paintCfg();
  }
  function swap(id, d) {
    var order = orderedIds(), p = order.indexOf(id), q = p + d, tmp;
    if (q < 0 || q >= order.length) { return; }
    tmp = order[p]; order[p] = order[q]; order[q] = tmp;
    cfg.order = order; TL.saveCfg();
    rebuild();
    for (var k = 0; k < rows.length; k++) { if (rows[k].id === id && rows[k].kind === "tile") { ri = k; } }
    paintCfg();
  }
  TL.config = {
    show: function () {
      ri = 1; ci = 0; rebuild(); moveRow(0);
      $("config").className = "screen";
    },
    hide: function () {
      if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); }
      $("config").className = "screen hidden";
      TL.homeBuild();
    },
    key: function (c) {
      var r = rows[ri];
      if (c === 38) { moveRow(-1); }
      else if (c === 40) { moveRow(1); }
      else if (c === 37 && ci > 0) { ci--; paintCfg(); }
      else if (c === 39 && ci < focusables(r) - 1) { ci++; paintCfg(); }
      else if (c === 13) {
        if (r.kind === "tile") {
          if (ci === 0) { if (cfg.hidden[r.id]) { delete cfg.hidden[r.id]; } else { cfg.hidden[r.id] = 1; } TL.saveCfg(); paintCfg(); }
          else { swap(r.id, ci === 1 ? -1 : 1); }
        } else if (r.kind === "toggle") { cfg.forceAll = !cfg.forceAll; TL.saveCfg(); paintCfg(); }
        else if (r.kind === "input") { r.input.focus(); }
        else if (r.kind === "button") {
          cfg.order = []; cfg.hidden = {}; cfg.forceAll = false; cfg.playlists = [TL.DEFAULT_PLAYLIST, "", ""]; cfg.epg = TL.DEFAULT_EPG;
          TL.iptvDirty = true; TL.saveCfg(); rebuild(); TL.toast("Configuración restablecida");
        }
      }
    }
  };
})(window.TL);
