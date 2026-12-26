/* TV Lite - EPG XMLTV. Incluye un inflate/gzip minimo (algoritmo tipo "puff", escrito aqui, sin librerias)
   que trabaja por porciones para no congelar la interfaz. Solo guarda los programas de los canales de la lista
   y de las proximas 12 horas. */
(function (TL) {
  "use strict";
  var LBASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
  var LEXT = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  var DBASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
  var DEXT = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  var ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
  var AHEAD = 12 * 3600 * 1000;

  function build(lengths, n) {
    var count = new Uint16Array(16), symbol = new Uint16Array(n), offs = new Uint16Array(16), i;
    for (i = 0; i < n; i++) { count[lengths[i]]++; }
    for (i = 1; i < 15; i++) { offs[i + 1] = offs[i] + count[i]; }
    for (i = 0; i < n; i++) { if (lengths[i]) { symbol[offs[lengths[i]]++] = i; } }
    return { count: count, symbol: symbol };
  }

  /* src: Uint8Array con el deflate crudo desde off; cap: tamano de salida estimado. */
  function Inflater(src, off, cap) {
    var pos = off, bitbuf = 0, bitcnt = 0, out = new Uint8Array(cap), op = 0;
    var mode = 0, last = 0, lcode = null, dcode = null, fixedL = null, fixedD = null;
    var self = this;
    this.error = null;

    function bits(n) {
      var v = 0, i, b;
      for (i = 0; i < n; i++) {
        if (bitcnt === 0) {
          if (pos >= src.length) { throw new Error("gzip truncado"); }
          bitbuf = src[pos++]; bitcnt = 8;
        }
        b = bitbuf & 1; bitbuf >>= 1; bitcnt--;
        v |= b << i;
      }
      return v;
    }
    function decode(h) {
      var code = 0, first = 0, index = 0, len, count;
      for (len = 1; len <= 15; len++) {
        if (bitcnt === 0) {
          if (pos >= src.length) { throw new Error("gzip truncado"); }
          bitbuf = src[pos++]; bitcnt = 8;
        }
        code |= bitbuf & 1; bitbuf >>= 1; bitcnt--;
        count = h.count[len];
        if (code - count < first) { return h.symbol[index + (code - first)]; }
        index += count; first += count; first <<= 1; code <<= 1;
      }
      throw new Error("codigo huffman invalido");
    }
    function grow(need) {
      if (op + need <= out.length) { return; }
      var n = new Uint8Array(Math.max(out.length * 2, op + need));
      n.set(out.subarray(0, op));
      out = n;
    }
    function fixed() {
      var l = new Uint8Array(288), i;
      if (!fixedL) {
        for (i = 0; i < 144; i++) { l[i] = 8; }
        for (; i < 256; i++) { l[i] = 9; }
        for (; i < 280; i++) { l[i] = 7; }
        for (; i < 288; i++) { l[i] = 8; }
        fixedL = build(l, 288);
        var d = new Uint8Array(30);
        for (i = 0; i < 30; i++) { d[i] = 5; }
        fixedD = build(d, 30);
      }
      lcode = fixedL; dcode = fixedD;
    }
    function dynamic() {
      var nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4, lengths = new Uint8Array(320), i, sym, rep, prev, h;
      for (i = 0; i < ncode; i++) { lengths[ORDER[i]] = bits(3); }
      h = build(lengths, 19);
      lengths = new Uint8Array(320);
      i = 0;
      while (i < nlen + ndist) {
        sym = decode(h);
        if (sym < 16) { lengths[i++] = sym; }
        else {
          prev = 0;
          if (sym === 16) { if (i === 0) { throw new Error("gzip corrupto"); } prev = lengths[i - 1]; rep = 3 + bits(2); }
          else if (sym === 17) { rep = 3 + bits(3); }
          else { rep = 11 + bits(7); }
          while (rep--) { lengths[i++] = prev; }
        }
      }
      lcode = build(lengths.subarray(0, nlen), nlen);
      dcode = build(lengths.subarray(nlen, nlen + ndist), ndist);
    }
    /* Devuelve true al terminar. budget = simbolos por porcion. */
    this.run = function (budget) {
      var type, len, sym, dist, ext;
      while (budget > 0) {
        if (mode === 0) {
          if (last) { return true; }
          last = bits(1); type = bits(2);
          if (type === 0) {
            bitbuf = 0; bitcnt = 0;
            len = src[pos] | (src[pos + 1] << 8); pos += 4;
            grow(len);
            out.set(src.subarray(pos, pos + len), op);
            op += len; pos += len; budget -= (len >> 3) + 1;
          } else if (type === 1) { fixed(); mode = 1; }
          else if (type === 2) { dynamic(); mode = 1; }
          else { throw new Error("bloque deflate invalido"); }
        } else {
          while (budget-- > 0) {
            sym = decode(lcode);
            if (sym < 256) { if (op >= out.length) { grow(1); } out[op++] = sym; }
            else if (sym === 256) { mode = 0; break; }
            else {
              sym -= 257;
              if (sym >= 29) { throw new Error("longitud invalida"); }
              len = LBASE[sym] + bits(LEXT[sym]);
              sym = decode(dcode);
              if (sym >= 30) { throw new Error("distancia invalida"); }
              dist = DBASE[sym] + bits(DEXT[sym]);
              if (dist > op) { throw new Error("distancia fuera de rango"); }
              grow(len);
              while (len--) { out[op] = out[op - dist]; op++; }
            }
          }
        }
      }
      return false;
    };
    this.result = function () { return out.subarray(0, op); };
  }

  /* gzip -> Uint8Array por porciones. cb(err, bytes) */
  function gunzip(u8, cb) {
    var p = 10, flg = u8[3], cap, inf;
    try {
      if (flg & 4) { p += 2 + (u8[p] | (u8[p + 1] << 8)); }
      if (flg & 8) { while (u8[p++]) {} }
      if (flg & 16) { while (u8[p++]) {} }
      if (flg & 2) { p += 2; }
      var n = u8.length;
      cap = (u8[n - 4] | (u8[n - 3] << 8) | (u8[n - 2] << 16) | (u8[n - 1] << 24)) >>> 0;
      if (!cap || cap > 96 * 1048576) { cap = u8.length * 6; }
      inf = new Inflater(u8, p, cap);
    } catch (e) { cb(String(e.message || e)); return; }
    (function tick() {
      var done;
      try { done = inf.run(250000); } catch (e) { cb(String(e.message || e)); return; }
      if (done) { cb(null, inf.result()); } else { setTimeout(tick, 0); }
    })();
  }

  /* ---- XMLTV ---- */
  function unesc(s) {
    return s.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, function (m, g) {
      if (g === "amp") { return "&"; } if (g === "lt") { return "<"; } if (g === "gt") { return ">"; }
      if (g === "quot") { return "\""; } if (g === "apos") { return "'"; }
      return String.fromCharCode(g.charAt(1) === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10));
    });
  }
  /* "20261201203000 +0100" -> ms UTC */
  function xt(s) {
    var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?/.exec(s || "");
    if (!m) { return 0; }
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    if (m[7]) {
      var sg = m[7].charAt(0) === "-" ? -1 : 1;
      t -= sg * (parseInt(m[7].substr(1, 2), 10) * 60 + parseInt(m[7].substr(3, 2), 10)) * 60000;
    }
    return t;
  }
  function attr(s, name) {
    var m = new RegExp("\\b" + name + "=\"([^\"]*)\"").exec(s);
    return m ? m[1] : "";
  }

  var data = {};
  var state = { text: "", ok: false };
  var token = 0;

  /* bytes de XML (Uint8Array) -> data, por porciones. */
  function parseXml(u8, wanted, cb) {
    var my = token;
    var dec = null, carry = "", p = 0, CH = 262144, now = Date.now(), out = {}, count = 0;
    try { dec = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null; } catch (e) { dec = null; }
    function text(sub, more) {
      if (dec) { return dec.decode(sub, { stream: more }); }
      var s = "", i, step = 8192;
      for (i = 0; i < sub.length; i += step) { s += String.fromCharCode.apply(null, sub.subarray(i, i + step)); }
      try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
    }
    function handle(block) {
      var gt = block.indexOf(">"), head = block.substring(0, gt), ch = attr(head, "channel"), s, e, m;
      if (!wanted[ch]) { return; }
      e = xt(attr(head, "stop")); s = xt(attr(head, "start"));
      if (!e || e < now || s > now + AHEAD) { return; }
      m = /<title[^>]*>([\s\S]*?)<\/title>/.exec(block);
      (out[ch] = out[ch] || []).push({ s: s, e: e, t: m ? unesc(m[1]).replace(/^\s+|\s+$/g, "") : "" });
      count++;
    }
    (function tick() {
      var more = p + CH < u8.length, pos = 0, a, b;
      /* Una recarga o un vaciado entre fragmentos invalida la lectura, no solo el aviso. */
      if (my !== token) { return; }
      try {
        carry += text(u8.subarray(p, Math.min(p + CH, u8.length)), more);
        while (true) {
          a = carry.indexOf("<programme", pos);
          if (a < 0) { carry = carry.slice(-12); break; }
          b = carry.indexOf("</programme>", a);
          if (b < 0) { carry = carry.slice(a); break; }
          handle(carry.substring(a, b));
          pos = b + 12;
        }
      } catch (e) { cb(String(e.message || e)); return; }
      p += CH;
      if (p < u8.length) { setTimeout(tick, 0); return; }
      var k;
      for (k in out) { if (out.hasOwnProperty(k)) { out[k].sort(function (x, y) { return x.s - y.s; }); } }
      data = out;
      cb(null, count);
    })();
  }

  /* Carga el EPG. wanted: {tvgId:true}. cb(err, nProgramas). Puede ser .xml o .xml.gz (se detecta por la firma 1f 8b). */
  TL.epgLoad = function (url, wanted, cb) {
    var my = ++token;
    function done(err, n) { if (my === token) { cb(err, n); } }
    TL.xhr(url, "arraybuffer", 60000, function (buf) {
      if (my !== token) { return; }
      var u8 = new Uint8Array(buf);
      if (u8.length > 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
        gunzip(u8, function (err, raw) {
          if (my !== token) { return; }
          if (err) { done("gzip: " + err); return; }
          parseXml(raw, wanted, done);
        });
      } else { parseXml(u8, wanted, done); }
    }, function (e) { done(e); });
  };
  TL.epgClear = function () { token++; data = {}; };
  /* {now:{t,s,e}, next:{t,s,e}} o null */
  TL.epgNow = function (id, at) {
    var l = data[id], i, t = at || Date.now(), r = {};
    if (!l) { return null; }
    for (i = 0; i < l.length; i++) {
      if (l[i].s <= t && l[i].e > t) { r.now = l[i]; r.next = l[i + 1]; break; }
      if (l[i].s > t) { r.next = l[i]; break; }
    }
    return r.now || r.next ? r : null;
  };
  TL._gunzip = gunzip; /* para pruebas */
  TL._parseXml = parseXml;
})(window.TL);
