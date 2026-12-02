// Prueba del inflate/gzip propio contra zlib de Node: bloques stored, fijos y dinamicos.
var zlib = require("zlib"), assert = require("assert");
global.window = { TL: {} };
global.TextDecoder = require("util").TextDecoder;
require("../app/epg.js");
var TL = window.TL, cases = [], i, left;
function rnd(n) { var b = Buffer.alloc(n); for (var k = 0; k < n; k++) { b[k] = (k * 7919 + (k >> 3)) & 255; } return b; }
cases.push(["vacio", Buffer.alloc(0), 6]);
cases.push(["corto fijo", Buffer.from("hola hola hola"), 6]);
cases.push(["stored", rnd(70000), 0]);
cases.push(["dinamico", Buffer.from(new Array(20000).join("<programme>Texto &amp; mas</programme>\n")), 9]);
cases.push(["mixto", Buffer.concat([rnd(5000), Buffer.from(new Array(3000).join("abcabcabd "))]), 1]);
left = cases.length;
cases.forEach(function (c) {
  var gz = zlib.gzipSync(c[1], { level: c[2] });
  TL._gunzip(new Uint8Array(gz), function (err, out) {
    assert.ifError(err);
    assert.strictEqual(Buffer.compare(Buffer.from(out), c[1]), 0, c[0]);
    console.log("PASS inflate " + c[0] + " (" + c[1].length + " bytes)");
    if (--left === 0) { console.log("OK"); }
  });
});
