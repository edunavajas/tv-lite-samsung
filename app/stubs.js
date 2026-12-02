/* Stubs solo para vista previa en navegador de escritorio. En la tele (tizen presente) no hacen nada. */
(function () {
  "use strict";
  if (window.tizen) { return; }
  window.TL_PREVIEW = true;
  var apps = [
    { id: "RN1MCdNq8t.Netflix", name: "Netflix" },
    { id: "9Ur5IzDKqV.TizenYouTube", name: "YouTube" },
    { id: "MCmYXNxgcu.DisneyPlus", name: "Disney+" },
    { id: "xvvl3S1bvH.TizenBrewStandalone", name: "TizenBrew" },
    { id: "com.samsung.tv.store", name: "Apps" }
  ];
  function log(m) { try { console.log("[stub] " + m); } catch (e) {} }
  window.tizen = {
    application: {
      getAppsInfo: function (ok) { setTimeout(function () { ok(apps); }, 10); },
      launch: function (id, ok) { log("launch " + id); if (ok) { ok(); } },
      launchAppControl: function (c, id, ok) { log("launchAppControl " + id); if (ok) { ok(); } },
      getCurrentApplication: function () {
        return { appInfo: { id: "TVLiteHome.TVLite" }, exit: function () { log("exit"); }, hide: function () {} };
      }
    },
    ApplicationControl: function (op, a, b, c, data) { this.operation = op; this.data = data; },
    ApplicationControlData: function (k, v) { this.key = k; this.value = v; },
    tvinputdevice: { registerKey: function (k) { log("registerKey " + k); } },
    tvwindow: { setSource: function (s, ok) { log("setSource"); if (ok) { ok(); } } },
    systeminfo: { getPropertyValue: function (n, ok) { ok({ connected: [{ type: "TV", number: 1 }], disconnected: [] }); } }
  };
})();
