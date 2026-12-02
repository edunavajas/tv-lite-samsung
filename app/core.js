/* TV Lite - nucleo: almacenamiento, configuracion, lanzamiento de apps, cambio a TV, lista virtual.
   El lanzamiento (launch / Smart Hub REST / DIAL) y el cambio de fuente estan adaptados de
   free-my-tv (MIT) web/tv.js, probados en Tizen 5.0. */
(function () {
  "use strict";
  var TL = window.TL = {};
  var DEFAULT_PLAYLIST = "https://www.tdtchannels.com/lists/tv.m3u8";
  var DEFAULT_EPG = "https://www.tdtchannels.com/epg/TV.xml.gz";

  TL.$ = function (id) { return document.getElementById(id); };
  TL.load = function (k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  };
  TL.save = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  /* ---- configuracion persistente ---- */
  var cfg = TL.load("tvl.cfg", null) || {};
  if (!cfg.order || !cfg.order.length) { cfg.order = []; }
  if (!cfg.hidden) { cfg.hidden = {}; }
  if (!cfg.playlists || !cfg.playlists.length) { cfg.playlists = [DEFAULT_PLAYLIST, "", ""]; }
  if (typeof cfg.epg !== "string") { cfg.epg = DEFAULT_EPG; }
  cfg.forceAll = !!cfg.forceAll;
  TL.cfg = cfg;
  TL.saveCfg = function () { TL.save("tvl.cfg", cfg); };
  TL.DEFAULT_PLAYLIST = DEFAULT_PLAYLIST;
  TL.DEFAULT_EPG = DEFAULT_EPG;

  /* ---- toast ---- */
  var toastTimer = null;
  TL.toast = function (msg, ms) {
    var el = TL.$("toast");
    el.textContent = msg;
    el.className = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = "hidden"; }, ms || 2500);
  };

  /* ---- http ---- */
  TL.xhr = function (url, type, timeout, ok, fail) {
    var x = new XMLHttpRequest(), over = false;
    function end(good, v) { if (over) { return; } over = true; if (good) { ok(v); } else { fail(v); } }
    try {
      x.open("GET", url, true);
      if (type) { x.responseType = type; }
      x.timeout = timeout;
      x.onload = function () {
        if (x.status === 200 || (x.status === 0 && x.response)) { end(true, type ? x.response : x.responseText); }
        else { end(false, "HTTP " + x.status); }
      };
      x.onerror = function () { end(false, "error de red"); };
      x.ontimeout = function () { end(false, "tiempo agotado"); };
      x.send();
    } catch (e) { end(false, String(e.message || e)); }
  };
  function post(path, timeout, done) {
    var x = new XMLHttpRequest(), over = false;
    function end(ok) { if (!over) { over = true; done(ok); } }
    try {
      x.open("POST", "http://127.0.0.1:8001" + path, true);
      x.timeout = timeout;
      x.onreadystatechange = function () { if (x.readyState === 4) { end(x.status === 200 || x.status === 201); } };
      x.ontimeout = x.onerror = function () { end(false); };
      x.setRequestHeader("Content-Type", "text/plain; charset=utf-8");
      x.send("");
    } catch (e) { end(false); }
  }

  /* ---- lanzar apps ---- */
  var NATIVE = /^\d+(\.|$)/;
  function tryLaunch(id, ok, fail) {
    try { window.tizen.application.launch(id, ok, fail); } catch (e) { fail(); }
  }
  /* tile: {dial, hub}. Orden: launch -> (ids nativos numericos: DIAL primero) -> Smart Hub REST -> DIAL. */
  TL.launchApp = function (id, tile, done) {
    var dial = tile && tile.dial, hub = tile && tile.hub;
    function viaRest() {
      if (hub) {
        post("/api/v2/applications/" + hub, 30000, function (ok) {
          if (ok) { done(true); } else if (dial) { post("/ws/apps/" + dial, 8000, done); } else { done(false); }
        });
      } else if (dial) { post("/ws/apps/" + dial, 8000, done); }
      else { done(false); }
    }
    function viaLaunch() { tryLaunch(id, function () { done(true); }, viaRest); }
    if (dial && NATIVE.test(id)) {
      post("/ws/apps/" + dial, 8000, function (ok) { if (ok) { done(true); } else { viaLaunch(); } });
    } else { viaLaunch(); }
  };

  /* TizenBrew: abre un modulo (TizenTube) por app control. La clave "PAYLOAD" es la convencion de Samsung;
     TizenBrew lee data[0].value[0] como JSON {moduleName, moduleType}. Si falla, abre TizenBrew a secas. */
  TL.launchBrew = function (brewId, moduleName, done) {
    try {
      var t = window.tizen;
      var data = [new t.ApplicationControlData("PAYLOAD", [JSON.stringify({ moduleName: moduleName, moduleType: "npm" })])];
      var ctl = new t.ApplicationControl("http://samsung.com/appcontrol/operation/eden_resume", null, null, null, data);
      t.application.launchAppControl(ctl, brewId, function () { done(true); }, function () { tryLaunch(brewId, function () { done(true); }, function () { done(false); }); });
    } catch (e) { tryLaunch(brewId, function () { done(true); }, function () { done(false); }); }
  };

  /* Ajustes: app control "setting"; si no responde, org.tizen.menu (Tizen 3). */
  TL.launchSettings = function (done) {
    function menu() { tryLaunch("org.tizen.menu", function () { done(true); }, function () { done(false); }); }
    try {
      var c = new window.tizen.ApplicationControl("http://tizen.org/appcontrol/operation/setting", null, null, null, []);
      window.tizen.application.launchAppControl(c, null, function () { done(true); }, menu);
    } catch (e) { menu(); }
  };

  /* Cambiar a la fuente TV: tvwindow.setSource(TV), sintonizar el ultimo canal y abrir el visor de TV. */
  var VIEWER = "org.tizen.tv-viewer";
  function chKey(c) { return c.major + "." + c.minor + "." + c.ptc; }
  function tuneAntenna(done) {
    var sent = false;
    function finish() { if (!sent) { sent = true; done(); } }
    setTimeout(finish, 2500);
    try {
      window.tizen.tvchannel.getChannelList(function (l) {
        if (sent || !l || !l.length) { finish(); return; }
        var last = TL.load("tvl.channel", null), pick = l[0], i;
        for (i = 0; last && i < l.length; i++) { if (chKey(l[i]) === chKey(last)) { pick = l[i]; } }
        var o = { major: pick.major, minor: pick.minor };
        if (pick.ptc) { o.ptc = pick.ptc; }
        if (pick.sourceID) { o.sourceID = pick.sourceID; }
        if (pick.programNumber) { o.programNumber = pick.programNumber; }
        try { window.tizen.tvchannel.tune(o, { onsuccess: finish, onnosignal: finish, onprograminforeceived: function () {} }, finish); }
        catch (e) { finish(); }
      }, finish, "DIGITAL", 0, 2000);
    } catch (e) { finish(); }
  };
  function showViewer(done) {
    tryLaunch(VIEWER, function () { done(true); }, function () {
      try { window.tizen.application.getCurrentApplication().hide(); } catch (e) {}
      done(true);
    });
  }
  TL.switchToTV = function (done) {
    var noTv = !window.tizen || !window.tizen.tvwindow;
    if (noTv) { done(false); return; }
    try {
      window.tizen.systeminfo.getPropertyValue("VIDEOSOURCE", function (v) {
        var all = v && v.connected ? v.connected.concat(v.disconnected || []) : [], src = null, i;
        for (i = 0; i < all.length; i++) { if (all[i].type === "TV" && all[i].number === 1) { src = all[i]; } }
        if (!src) { tuneAntenna(function () { showViewer(done); }); return; }
        try {
          window.tizen.tvwindow.setSource(src, function () { tuneAntenna(function () { showViewer(done); }); },
            function () { tuneAntenna(function () { showViewer(done); }); });
        } catch (e) { showViewer(done); }
      }, function () { tuneAntenna(function () { showViewer(done); }); });
    } catch (e) { showViewer(done); }
  };

  /* ---- lista virtual: pocas filas reutilizadas, sirve para miles de canales ---- */
  /* render(item, index) -> {a, b, cls} */
  function VList(el, rows, render) {
    var i, n;
    this.el = el; this.rows = rows; this.render = render;
    this.data = []; this.idx = 0; this.top = 0; this.active = false;
    this.nodes = [];
    for (i = 0; i < rows; i++) {
      n = document.createElement("div");
      n.className = "row";
      n.innerHTML = "<span class=\"b\"></span><span class=\"a\"></span>";
      el.appendChild(n);
      this.nodes.push(n);
    }
  }
  VList.prototype.set = function (data, idx) {
    this.data = data; this.idx = idx || 0; this.top = 0;
    this.clamp(); this.paint();
  };
  VList.prototype.clamp = function () {
    var n = this.data.length;
    if (this.idx >= n) { this.idx = n - 1; }
    if (this.idx < 0) { this.idx = 0; }
    if (this.idx < this.top) { this.top = this.idx; }
    if (this.idx >= this.top + this.rows) { this.top = this.idx - this.rows + 1; }
    if (this.top < 0) { this.top = 0; }
  };
  VList.prototype.move = function (d) {
    var n = this.data.length;
    if (!n) { return; }
    this.idx += d;
    if (this.idx < 0) { this.idx = Math.abs(d) > 1 ? 0 : n - 1; }
    if (this.idx >= n) { this.idx = Math.abs(d) > 1 ? n - 1 : 0; }
    this.top = Math.max(0, Math.min(this.top, n - this.rows));
    this.clamp(); this.paint();
  };
  VList.prototype.cur = function () { return this.data[this.idx]; };
  VList.prototype.paint = function () {
    var i, d, r, n, ix;
    for (i = 0; i < this.rows; i++) {
      ix = this.top + i; d = this.data[ix]; n = this.nodes[i];
      if (!d) { n.style.display = "none"; continue; }
      r = this.render(d, ix);
      n.style.display = "";
      n.className = "row" + (ix === this.idx ? (this.active ? " focus" : " sel") : "") + (r.cls ? " " + r.cls : "");
      n.lastChild.textContent = r.a;
      n.firstChild.textContent = r.b || "";
    }
  };
  TL.VList = VList;
})();
