/* TV Lite - IPTV: M3U, grupos, favoritos, reproductor AVPlay (HLS) con respaldo <video> en escritorio. */
(function (TL) {
  "use strict";
  var $ = TL.$, cfg = TL.cfg;
  var channels = [], groups = [], favSet = {}, loaded = false, loadedAt = 0, loading = false;
  var pane = 0, gl, cl, status = "", epgNote = "", epgFor = "";

  function key(c) { return c.name + "|" + (c.tvgId || ""); }
  favSet = (function () { var a = TL.load("tvl.fav", []), o = {}, i; for (i = 0; i < a.length; i++) { o[a[i]] = 1; } return o; })();
  function saveFav() { var a = [], k; for (k in favSet) { if (favSet.hasOwnProperty(k)) { a.push(k); } } TL.save("tvl.fav", a); }

  /* ---- M3U ---- */
  function parseM3U(text, out) {
    var lines = text.split(/\r?\n/), i, l, cur = null, grpExt = "", m, re = /([A-Za-z0-9_-]+)="([^"]*)"/g, comma, a, rest;
    for (i = 0; i < lines.length; i++) {
      l = lines[i].replace(/^\s+|\s+$/g, "");
      if (!l) { continue; }
      if (l.indexOf("#EXTINF") === 0) {
        cur = { name: "", group: "", logo: "", tvgId: "", url: "" };
        a = {}; re.lastIndex = 0;
        while ((m = re.exec(l))) { a[m[1].toLowerCase()] = m[2]; }
        rest = l.substring(l.lastIndexOf("\"") + 1);
        comma = rest.indexOf(",");
        if (l.lastIndexOf("\"") < 0) { comma = l.indexOf(","); rest = l; }
        cur.name = comma >= 0 ? rest.substring(comma + 1).replace(/^\s+|\s+$/g, "") : "";
        cur.group = a["group-title"] || grpExt || "";
        cur.logo = a["tvg-logo"] || ""; cur.tvgId = a["tvg-id"] || "";
        if (!cur.name) { cur.name = a["tvg-name"] || "Canal"; }
      } else if (l.indexOf("#EXTGRP:") === 0) { grpExt = l.substring(8); if (cur && !cur.group) { cur.group = grpExt; } }
      else if (l.charAt(0) !== "#") {
        if (cur) { cur.url = l.split("|")[0]; if (/^https?:\/\//i.test(cur.url)) { out.push(cur); } cur = null; }
      }
    }
  }
  TL.parseM3U = function (t) { var o = []; parseM3U(t, o); return o; };

  function buildGroups() {
    var map = {}, order = [], k, c, g, favs = [], list = [];
    for (k = 0; k < channels.length; k++) {
      c = channels[k]; g = c.group || "Sin grupo";
      if (!map[g]) { map[g] = []; order.push(g); }
      map[g].push(c);
      if (favSet[key(c)]) { favs.push(c); }
    }
    if (favs.length) { list.push({ name: "Favoritos", list: favs }); }
    list.push({ name: "Todos", list: channels });
    for (k = 0; k < order.length; k++) { list.push({ name: order[k], list: map[order[k]] }); }
    groups = list;
  }

  function playlists() {
    var out = [], k, u;
    for (k = 0; k < cfg.playlists.length; k++) { u = (cfg.playlists[k] || "").replace(/^\s+|\s+$/g, ""); if (u) { out.push(u); } }
    return out.length ? out : [TL.DEFAULT_PLAYLIST];
  }

  function setStatus(s) { status = s; $("istatus").textContent = s + (epgNote ? "  ·  " + epgNote : ""); }

  function loadEpg() {
    var url = (cfg.epg || "").replace(/^\s+|\s+$/g, ""), wanted = {}, k;
    if (!url) { TL.epgClear(); epgNote = ""; setStatus(status); return; }
    for (k = 0; k < channels.length; k++) { if (channels[k].tvgId) { wanted[channels[k].tvgId] = true; } }
    epgNote = "EPG cargando…"; setStatus(status);
    TL.epgLoad(url, wanted, function (err, n) {
      epgNote = err ? "EPG: " + err : "EPG: " + n + " programas";
      epgFor = err ? "" : url;
      setStatus(status);
      if (pane >= 0 && $("iptv").className.indexOf("hidden") < 0) { cl.paint(); }
    });
  }

  function load(force) {
    var urls = playlists(), left = urls.length, all = [], errs = [], k;
    if (loading) { return; }
    loading = true; setStatus("Cargando listas…");
    function fin() {
      loading = false; loaded = true; loadedAt = Date.now();
      channels = all; buildGroups();
      gl.set(groups, 0); cl.set(groups[0] ? groups[0].list : [], 0);
      setStatus(channels.length + " canales" + (errs.length ? " · " + errs.length + " lista(s) con error: " + errs[0] : ""));
      if (!channels.length) { TL.toast("No se cargó ningún canal: " + (errs[0] || "lista vacía"), 5000); }
      if (cfg.epg && (force || epgFor !== cfg.epg)) { loadEpg(); }
    }
    function one(u, n) {
      TL.xhr(u, null, 25000, function (txt) {
        var tmp = [];
        try { parseM3U(txt, tmp); } catch (e) { errs.push("formato"); }
        if (!tmp.length) { errs.push("sin canales en " + u); }
        all[n] = tmp;
        if (--left === 0) { merge(); }
      }, function (e) { errs.push(u + " (" + e + ")"); all[n] = []; if (--left === 0) { merge(); } });
    }
    function merge() {
      var flat = [], j;
      for (j = 0; j < all.length; j++) { flat = flat.concat(all[j] || []); }
      all = flat; fin();
    }
    for (k = 0; k < urls.length; k++) { one(urls[k], k); }
  }

  /* ---- listas ---- */
  function t2(ms) { var d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m; }
  function init() {
    if (gl) { return; }
    gl = new TL.VList($("glist"), 12, function (g) { return { a: g.name, b: String(g.list.length) }; });
    cl = new TL.VList($("clist"), 12, function (c, i) {
      var e = TL.epgNow(c.tvgId), nm = e && e.now ? e.now.t : "";
      return { a: (i + 1) + "  " + c.name, b: nm, cls: favSet[key(c)] ? "fav" : "" };
    });
  }
  function setPane(p) {
    pane = p; gl.active = p === 0; cl.active = p === 1;
    gl.paint(); cl.paint();
  }
  function selectGroup() { var g = gl.cur(); cl.set(g ? g.list : [], 0); }

  function toggleFav() {
    var c = cl.cur(), keep, gname;
    if (!c) { return; }
    gname = gl.cur() && gl.cur().name;
    if (favSet[key(c)]) { delete favSet[key(c)]; TL.toast("Quitado de favoritos"); } else { favSet[key(c)] = 1; TL.toast("Añadido a favoritos"); }
    saveFav();
    keep = { g: gl.idx, c: cl.idx };
    buildGroups();
    /* si estamos en Favoritos y desaparece el ultimo, el grupo 0 cambia de sitio */
    var gi = 0, k;
    for (k = 0; k < groups.length; k++) { if (groups[k].name === gname) { gi = k; } }
    gl.set(groups, gi);
    cl.set(groups[gi].list, Math.min(keep.c, groups[gi].list.length - 1));
    if (pane === 1) { cl.active = true; gl.active = false; gl.paint(); cl.paint(); }
  }

  /* ---- reproductor ---- */
  var PL = { list: [], idx: 0, on: false, gen: 0, bannerTimer: null, startTimer: null, prepTimer: null };
  var av = window.webapis && window.webapis.avplay;

  function stopMedia() {
    var v = $("pv");
    PL.gen++;
    clearTimeout(PL.startTimer); clearTimeout(PL.prepTimer);
    if (av) {
      try { av.stop(); } catch (e) {}
      try { av.close(); } catch (e2) {}
    }
    try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e3) {}
  }
  function showErr(msg) { $("spin").className = "hidden"; $("perr").textContent = msg; $("perr").className = ""; }
  /* Tizen 5.0's AVPlay refuses some HLS master playlists (several audio/subtitle groups, as RTVE's), while one of
     their variants plays (checked on a UE43RU7092). Pick the best variant up to 1080p whose audio is muxed in. */
  function absUrl(base, u) {
    if (/^https?:\/\//i.test(u)) { return u; }
    var m = base.match(/^(https?:\/\/[^\/]+)(\/[^?#]*)?/i);
    if (!m) { return u; }
    if (u.charAt(0) === "/") { return m[1] + u; }
    return m[1] + (m[2] || "/").replace(/[^\/]*$/, "") + u;
  }
  TL.pickVariant = function (text, base) {
    var lines = text.split(/\r?\n/), i, l, a, best = null, sep = {}, re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g, m, h, bw, grp, cand = [];
    for (i = 0; i < lines.length; i++) {
      l = lines[i];
      /* An audio group is "separate" (audio not inside the video variant) unless one of its entries has no URI. */
      if (l.indexOf("#EXT-X-MEDIA:") === 0 && /TYPE=AUDIO/.test(l)) {
        a = l.match(/GROUP-ID="([^"]*)"/);
        if (a) { if (/URI="/.test(l)) { if (sep[a[1]] !== 0) { sep[a[1]] = 1; } } else { sep[a[1]] = 0; } }
      }
    }
    for (i = 0; i < lines.length; i++) {
      l = lines[i];
      if (l.indexOf("#EXT-X-STREAM-INF:") !== 0) { continue; }
      a = {}; re.lastIndex = 0;
      while ((m = re.exec(l))) { a[m[1]] = m[2].replace(/^"|"$/g, ""); }
      h = a.RESOLUTION ? parseInt(a.RESOLUTION.split("x")[1], 10) : 0;
      bw = parseInt(a.BANDWIDTH || "0", 10); grp = a.AUDIO || "";
      while (i + 1 < lines.length && (!lines[i + 1] || lines[i + 1].charAt(0) === "#")) { i++; }
      if (i + 1 < lines.length) { cand.push({ url: absUrl(base, lines[i + 1].replace(/^\s+|\s+$/g, "")), h: h, bw: bw, sep: sep[grp] === 1 }); }
    }
    for (i = 0; i < cand.length; i++) {
      a = cand[i];
      if (a.sep || a.h > 1080) { continue; }
      if (!best || a.h > best.h || (a.h === best.h && a.bw > best.bw)) { best = a; }
    }
    return best ? best.url : null;
  };
  /* mode: "probe" (read the playlist first), "variant" (best quality picked from it), "master" (the channel URL as
     given), "final" (last try). On this TV AVPlay starts an HLS master at its lowest quality and stays there (La 1:
     640x360 after 25 s, 1280x720 when its 720p variant is opened directly), so the best variant goes first. */
  function startMedia(urlOverride, mode) {
    var c = PL.list[PL.idx];
    mode = mode || "probe";
    if (mode === "probe" && av) {
      var g = ++PL.gen;
      $("perr").className = "hidden"; $("spin").className = "";
      TL.xhr(c.url, "", 6000, function (text) {
        if (g !== PL.gen) { return; }
        var best = text && text.indexOf("#EXT-X-STREAM-INF") >= 0 ? TL.pickVariant(text, c.url) : null;
        if (best && best !== c.url) { startMedia(best, "variant"); } else { startMedia(c.url, "master"); }
      }, function () { if (g === PL.gen) { startMedia(c.url, "master"); } });
      return;
    }
    var gen = ++PL.gen, v = $("pv"), url = urlOverride || c.url, retried = mode !== "master";
    $("perr").className = "hidden"; $("spin").className = "";
    function fail(m) {
      clearTimeout(PL.prepTimer);
      /* Channels whose stream this TV's AVPlay cannot play (fMP4 HLS) but that have an official app here. */
      if (/^\u00c0 Punt$/.test(c.name)) {
        showErr("Abriendo la app oficial de \u00c0 Punt\u2026");
        TL.launchApp("L8m2v7V61v.Punt", { hub: "3202306031239" }, function (ok) { if (!ok) { showErr("No se pudo abrir la app de \u00c0 Punt"); } });
        return;
      }
      showErr("No se pudo reproducir: " + c.name + (m ? " (" + m + ")" : ""));
    }
    function bad(m) {
      if (gen !== PL.gen) { return; }
      if (mode === "variant") { clearTimeout(PL.prepTimer); startMedia(c.url, "final"); return; }
      if (retried || !av) { fail(m); return; }
      retried = true; clearTimeout(PL.prepTimer);
      TL.xhr(c.url, "", 10000, function (text) {
        if (gen !== PL.gen) { return; }
        var alt = text && text.indexOf("#EXT-X-STREAM-INF") >= 0 ? TL.pickVariant(text, c.url) : null;
        if (alt && alt !== c.url) { startMedia(alt, "final"); } else { fail(m); }
      }, function () { if (gen === PL.gen) { fail(m); } });
    }
    function good() { if (gen === PL.gen) { clearTimeout(PL.prepTimer); $("spin").className = "hidden"; } }
    PL.prepTimer = setTimeout(function () { if (gen === PL.gen) { bad("tiempo agotado"); try { if (av) { av.stop(); av.close(); } } catch (e) {} } }, 20000);
    if (av) {
      try {
        try { av.stop(); } catch (e) {}
        try { av.close(); } catch (e1) {}
        av.open(url);
        av.setListener({
          onbufferingstart: function () { if (gen === PL.gen) { $("spin").className = ""; } },
          onbufferingprogress: function () {},
          onbufferingcomplete: good,
          onstreamcompleted: function () { bad("fin de la emisión"); },
          oncurrentplaytime: function () {},
          onerror: function (t) { bad(String(t)); },
          onevent: function () {}, onsubtitlechange: function () {}, ondrmevent: function () {}
        });
        av.setDisplayRect(0, 0, 1920, 1080);
        try { av.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX"); } catch (e2) {}
        av.prepareAsync(function () { if (gen !== PL.gen) { return; } try { av.play(); good(); } catch (e3) { bad(e3.message); } },
          function (e4) { bad(e4 && e4.message ? e4.message : String(e4 || "")); });
      } catch (e5) { bad(e5.message); }
    } else {
      v.onplaying = good; v.oncanplay = good;
      v.onerror = function () { bad("el navegador no reproduce este formato"); };
      v.src = url;
      try { var p = v.play(); if (p && p["catch"]) { p["catch"](function () {}); } } catch (e6) { bad(e6.message); }
    }
  }
  function banner(show) {
    clearTimeout(PL.bannerTimer);
    var c = PL.list[PL.idx], e, el = $("banner");
    if (!show) { el.className = "hidden"; return; }
    $("bnum").textContent = String(PL.idx + 1);
    $("bname").textContent = c.name;
    $("bfav").textContent = favSet[key(c)] ? "FAV" : "";
    e = TL.epgNow(c.tvgId);
    $("bnow").textContent = e && e.now ? t2(e.now.s) + "–" + t2(e.now.e) + "  " + e.now.t : (c.group || "");
    $("bnext").textContent = e && e.next ? "Después: " + t2(e.next.s) + "  " + e.next.t : (e ? "" : (cfg.epg ? "Sin guía para este canal" : ""));
    $("bbar").style.width = (e && e.now ? Math.max(0, Math.min(100, (Date.now() - e.now.s) * 100 / (e.now.e - e.now.s))) : 0) + "%";
    el.className = "";
    PL.bannerTimer = setTimeout(function () { el.className = "hidden"; }, 4500);
  }
  function openPlayer(list, idx) {
    PL.list = list; PL.idx = idx; PL.on = true;
    document.documentElement.className = "playing";
    $("iptv").className = "screen hidden";
    $("player").className = "";
    $("pv").style.display = av ? "none" : "block";
    banner(true); startMedia();
  }
  function closePlayer() {
    stopMedia(); PL.on = false; banner(false);
    $("perr").className = "hidden"; $("spin").className = "hidden";
    $("player").className = "hidden";
    document.documentElement.className = "";
    $("iptv").className = "screen";
    cl.idx = PL.idx; cl.clamp(); cl.paint();
  }
  function zap(d) {
    var n = PL.list.length;
    if (!n) { return; }
    PL.idx = (PL.idx + d + n) % n;
    stopMedia(); $("perr").className = "hidden"; $("spin").className = "";
    banner(true);
    /* debounce: si el usuario sigue zapeando, solo se abre el ultimo canal */
    PL.startTimer = setTimeout(startMedia, 350);
  }
  TL.pauseMedia = function () { if (PL.on) { stopMedia(); } };
  TL.resumeMedia = function () { if (PL.on) { startMedia(); } };

  TL.iptv = {
    show: function () {
      init();
      $("iptv").className = "screen";
      if (!loaded || TL.iptvDirty || Date.now() - loadedAt > 30 * 60000) { TL.iptvDirty = false; load(true); }
      setPane(pane);
    },
    hide: function () {
      if (PL.on) { closePlayer(); }
      $("iptv").className = "screen hidden";
    },
    inPlayer: function () { return PL.on; },
    /* devuelve true si consumio BACK dentro del reproductor */
    key: function (c) {
      var g;
      if (PL.on) {
        if (c === 38 || c === 427) { zap(1); }
        else if (c === 40 || c === 428) { zap(-1); }
        else if (c === 13) { banner($("banner").className.indexOf("hidden") >= 0); }
        else if (c === 405) { var cur = PL.list[PL.idx]; if (favSet[key(cur)]) { delete favSet[key(cur)]; } else { favSet[key(cur)] = 1; } saveFav(); buildGroups(); gl.set(groups, gl.idx || 0); banner(true); }
        else if (c === 413 || c === 10009) { closePlayer(); }
        return;
      }
      if (c === 38) { (pane ? cl : gl).move(-1); if (!pane) { selectGroup(); } }
      else if (c === 40) { (pane ? cl : gl).move(1); if (!pane) { selectGroup(); } }
      else if (c === 427) { (pane ? cl : gl).move(-10); if (!pane) { selectGroup(); } }
      else if (c === 428) { (pane ? cl : gl).move(10); if (!pane) { selectGroup(); } }
      else if (c === 39 && !pane && cl.data.length) { setPane(1); }
      else if (c === 37 && pane) { setPane(0); }
      else if (c === 406) { load(true); }
      else if (c === 405 && pane) { toggleFav(); }
      else if (c === 13) {
        if (!pane) { if (cl.data.length) { setPane(1); } }
        else if (cl.cur()) { openPlayer(cl.data, cl.idx); }
      }
    },
    longOk: function () { if (!PL.on && pane) { toggleFav(); } },
    canLong: function () { return !PL.on && pane === 1; }
  };
})(window.TL);
