// node test/epg-race.js. Una lectura grande cede el turno y otra termina primero.
var assert = require("assert");
var gzip = require("zlib").gzipSync;
global.window = { TL: {} };
require("../app/epg.js");
var TL = window.TL;
var passed = 0, total = 0;
var now = Date.now();
function stamp(t) {
  return new Date(t).toISOString().slice(0, 19).replace(/[-T:]/g, "") + " +0000";
}
function guide(name, big, zipped) {
  var text = '<tv><programme channel="c" start="' + stamp(now - 60000) + '" stop="' + stamp(now + 60000) +
    '"><title>' + name + '</title></programme>' + (big ? " ".repeat(310000) : "") + "</tv>";
  return zipped ? gzip(text) : Buffer.from(text);
}
function check(label, actual, expected) {
  total++;
  try {
    assert.deepStrictEqual(actual, expected);
    console.log("PASS", label);
    passed++;
  } catch (e) {
    console.error("FAIL", label, JSON.stringify(actual), "expected", JSON.stringify(expected));
  }
}
function scenario(zipped, action) {
  var tag = (zipped ? "gzip" : "xml") + " " + action;
  var tasks = [], calls = [], original = global.setTimeout;
  var files = { base: guide("Inicial"), old: guide("Anterior", true, zipped), fresh: guide("Nueva") };
  TL.xhr = function (url, type, timeout, ok, fail) {
    if (files[url]) { ok(files[url]); } else { fail("simulado"); }
  };
  function load(id) {
    TL.epgLoad(id, { c: true }, function (err, count) { calls.push([id, err || count]); });
  }
  function title() {
    var entry = TL.epgNow("c", now);
    return entry && entry.now && entry.now.t;
  }
  TL.epgClear();
  try {
    // Solo se controla la cola de fragmentos del decodificador en este proceso de prueba.
    global.setTimeout = function (fn) { tasks.push(fn); };
    load("base");
    load("old");
    check(tag + " lectura pendiente", tasks.length > 0 && title() === "Inicial", true);
    if (action === "clear") { TL.epgClear(); }
    else if (action !== "solo") { load(action); }
    while (tasks.length) { tasks.shift()(); }
  } finally { global.setTimeout = original; }
  var expected = [["base", 1]];
  if (action !== "clear") { expected.push([action === "solo" ? "old" : action, action === "error" ? "simulado" : 1]); }
  check(tag + " avisos", calls, expected);
  check(tag + " visible", title(), { solo: "Anterior", clear: null, fresh: "Nueva", error: "Inicial" }[action]);
}
["solo", "clear", "fresh", "error"].forEach(function (action) {
  scenario(false, action);
  scenario(true, action);
});
console.log("RESUMEN", passed, "DE", total);
if (passed !== total) { process.exitCode = 1; }
