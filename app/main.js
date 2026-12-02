/* TV Lite - arranque, teclas, navegacion entre pantallas, reloj. */
(function (TL) {
  "use strict";
  var $ = TL.$;
  var screens = { home: TL.home, config: TL.config, iptv: TL.iptv };
  var cur = "home", okTimer = null, okDown = false, okFired = false, lastBack = 0;
  var DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  TL.go = function (name) {
    screens[cur].hide();
    cur = name;
    screens[cur].show();
  };

  function clock() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    $("clock").textContent = (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
    $("date").textContent = DAYS[d.getDay()].charAt(0).toUpperCase() + DAYS[d.getDay()].slice(1) + ", " + d.getDate() + " de " + MONTHS[d.getMonth()] + " de " + d.getFullYear();
  }

  function back() {
    var now = new Date().getTime();
    if (now - lastBack < 80) { return; } /* keydown + tizenhwkey: una sola vez */
    lastBack = now;
    if (cur === "home") { return; } /* en inicio no se sale */
    if (cur === "iptv" && TL.iptv.inPlayer()) { TL.iptv.key(10009); return; }
    TL.go("home");
  }

  var MAP = { 8: 10009, 33: 427, 34: 428, 82: 403, 71: 404, 89: 405, 66: 406, 27: 10009 };

  function onKeyDown(e) {
    var c = e.keyCode, a = document.activeElement;
    if (a && a.tagName === "INPUT") {
      if (c === 13 || c === 65376 || c === 65385 || c === 10009 || c === 27) { a.blur(); e.preventDefault(); }
      return;
    }
    if (TL.PREVIEW_KEYS && MAP[c]) { c = MAP[c]; }
    if (c === 10009) { e.preventDefault(); back(); return; }
    if (c === 13) {
      e.preventDefault();
      if (okDown) { return; }
      okDown = true; okFired = false;
      if (screens[cur].canLong && screens[cur].canLong()) {
        okTimer = setTimeout(function () { okFired = true; screens[cur].longOk(); }, 700);
      } else { screens[cur].key(13); okFired = true; }
      return;
    }
    if (c >= 37 && c <= 40 || c === 427 || c === 428 || c >= 403 && c <= 406 || c === 413) {
      e.preventDefault();
      screens[cur].key(c);
    }
  }
  function onKeyUp(e) {
    if (e.keyCode === 13 && okDown) {
      okDown = false; clearTimeout(okTimer);
      if (!okFired) { okFired = true; screens[cur].key(13); }
    }
  }

  function registerKeys() {
    var names = ["ChannelUp", "ChannelDown", "ColorF0Red", "ColorF1Green", "ColorF2Yellow", "ColorF3Blue", "MediaStop", "MediaPlay", "MediaPause", "MediaPlayPause"], i;
    for (i = 0; i < names.length; i++) {
      try { window.tizen.tvinputdevice.registerKey(names[i]); } catch (e) {}
    }
  }

  function fit() {
    if (!window.TL_PREVIEW) { return; }
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    $("app").style.transform = "scale(" + s + ")";
  }

  function start() {
    TL.PREVIEW_KEYS = !!window.TL_PREVIEW;
    registerKeys();
    clock(); setInterval(clock, 15000);
    fit(); window.onresize = fit;
    document.addEventListener("keydown", onKeyDown, false);
    document.addEventListener("keyup", onKeyUp, false);
    document.addEventListener("tizenhwkey", function (e) { if (e.keyName === "back") { back(); } }, false);
    window.addEventListener("pagehide", function () { TL.pauseMedia(); }, false);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { TL.pauseMedia(); } else { TL.resumeMedia(); clock(); }
    }, false);
    TL.homeBuild();
    TL.home.show();
    TL.homeScan(function () { TL.homeBuild(); });
  }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start, false); } else { start(); }
})(window.TL);
