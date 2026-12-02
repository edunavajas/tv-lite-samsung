#!/usr/bin/env python3
"""Prueba headless (Playwright de Python ya instalado): sirve app/ en local, simula el mando con el teclado,
fabrica una lista M3U y un EPG .xml.gz (mas de 8 MB descomprimido) y comprueba inicio, Configurar, IPTV y EPG."""
import gzip, http.server, json, os, sys, threading, time, functools, random
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('SHOTS', os.path.join(ROOT, 'test', 'shots'))
os.makedirs(OUT, exist_ok=True)

def fmt(t):
    return time.strftime('%Y%m%d%H%M%S', time.gmtime(t)) + ' +0000'

def make_m3u(n):
    lines = ['#EXTM3U']
    for i in range(n):
        lines.append('#EXTINF:-1 tvg-id="ch%d" tvg-logo="http://x/l%d.png" group-title="Grupo %d",Canal %d, HD' % (i, i, i % 7, i))
        lines.append('http://tv.test/stream%d.m3u8' % i)
    return '\n'.join(lines)

def make_epg(n_ch, per):
    now = time.time()
    parts = ['<?xml version="1.0" encoding="UTF-8"?><tv>']
    for c in range(n_ch):
        parts.append('<channel id="ch%d"><display-name>Canal %d</display-name></channel>' % (c, c))
    random.seed(1)
    for c in range(n_ch):
        t = now - 3 * 3600
        for p in range(per):
            d = random.choice([1800, 2700, 3600])
            parts.append('<programme start="%s" stop="%s" channel="ch%d"><title lang="es">Programa %d &amp; co &#241;</title><desc lang="es">%s</desc></programme>'
                         % (fmt(t), fmt(t + d), c, p, ''.join(random.choices('abcdefghij klmnopqrstuvwxyz', k=300))))
            t += d
    parts.append('</tv>')
    return ''.join(parts).encode('utf-8')

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = 'http://127.0.0.1:%d/app/index.html' % port
    m3u = make_m3u(3000).encode()
    xml = make_epg(200, 120)
    gz = gzip.compress(xml, 6)
    print('EPG: %.1f MB xml, %.1f MB gz' % (len(xml) / 1e6, len(gz) / 1e6))
    fails = []
    def check(name, ok, extra=''):
        print(('PASS ' if ok else 'FAIL ') + name + (' ' + str(extra) if extra != '' else ''))
        if not ok: fails.append(name)

    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and '404' not in m.text and 'local resource' not in m.text else None)
        page.route('http://tv.test/list.m3u', lambda r: r.fulfill(status=200, body=m3u, content_type='audio/x-mpegurl', headers={'access-control-allow-origin': '*'}))
        page.route('http://tv.test/epg.xml.gz', lambda r: r.fulfill(status=200, body=gz, content_type='application/gzip', headers={'access-control-allow-origin': '*'}))
        page.route('http://tv.test/epg.xml', lambda r: r.fulfill(status=200, body=xml, content_type='text/xml', headers={'access-control-allow-origin': '*'}))
        page.route('http://tv.test/stream*', lambda r: r.fulfill(status=404, body='no'))
        page.add_init_script("""if(!localStorage.getItem('tvl.cfg')){localStorage.setItem('tvl.cfg',JSON.stringify({playlists:['http://tv.test/list.m3u','',''],epg:'http://tv.test/epg.xml.gz'}));}""")
        page.goto(base)
        page.wait_for_timeout(500)
        tiles = page.eval_on_selector_all('#row .tile .nm', 'e=>e.map(x=>x.textContent)')
        check('inicio: tiles detectados', tiles == ['TV', 'Netflix', 'YouTube', 'TizenTube', 'Disney+', 'IPTV', 'TizenBrew', 'Ajustes', 'Apps', 'Configurar'], tiles)
        check('inicio: reloj', bool(page.inner_text('#clock').count(':')))
        check('inicio: fecha es-ES', ' de ' in page.inner_text('#date'), page.inner_text('#date'))
        page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowRight')
        foc = page.eval_on_selector('#row .tile.focus .nm', 'e=>e.textContent')
        check('inicio: foco con D-pad', foc == 'YouTube', foc)
        page.keyboard.press('Backspace')
        check('inicio: BACK no hace nada', page.is_visible('#home'))
        page.screenshot(path=OUT + '/home.png')

        # Configurar: ocultar Netflix, subir YouTube
        page.keyboard.press('ArrowDown')
        r2 = page.eval_on_selector('#row .tile.focus .nm', 'e=>e.textContent')
        check('inicio: abajo cambia de fila', r2 == 'Apps', r2)
        page.keyboard.press('ArrowUp')
        up = page.eval_on_selector('#row .tile.focus .nm', 'e=>e.textContent')
        check('inicio: arriba vuelve (misma columna)', up == 'YouTube', up)
        page.keyboard.press('ArrowDown')
        page.wait_for_timeout(400)
        page.screenshot(path=OUT + '/home-redesign.png')
        for _ in range(9): page.keyboard.press('ArrowRight')
        page.keyboard.press('Enter'); page.wait_for_timeout(100)
        check('config abre', page.is_visible('#config'))
        page.keyboard.press('ArrowDown')  # Netflix (fila 2)
        page.keyboard.press('Enter')      # ocultar
        page.keyboard.press('ArrowDown'); page.keyboard.press('ArrowRight'); page.keyboard.press('Enter')  # YouTube sube
        page.screenshot(path=OUT + '/config.png')
        page.keyboard.press('Backspace'); page.wait_for_timeout(100)
        tiles = page.eval_on_selector_all('#row .tile .nm', 'e=>e.map(x=>x.textContent)')
        order = page.evaluate("JSON.parse(localStorage.getItem('tvl.cfg')).order")
        check('config: ocultar + reordenar', 'Netflix' not in tiles and order.index('youtube') < order.index('netflix'), order[:3])
        page.reload(); page.wait_for_timeout(400)
        tiles2 = page.eval_on_selector_all('#row .tile .nm', 'e=>e.map(x=>x.textContent)')
        check('config: persiste tras recargar', tiles2 == tiles, tiles2)

        # IPTV
        i = tiles2.index('IPTV')
        for _ in range(i): page.keyboard.press('ArrowRight')
        page.keyboard.press('Enter')
        t0 = time.time()
        page.wait_for_function("document.getElementById('istatus').textContent.indexOf('3000 canales')>=0", timeout=20000)
        check('iptv: 3000 canales parseados', True)
        page.wait_for_function("document.getElementById('istatus').textContent.indexOf('EPG:')>=0 && document.getElementById('istatus').textContent.indexOf('cargando')<0", timeout=90000)
        st = page.inner_text('#istatus')
        print('   EPG %.1f s -> %s' % (time.time() - t0, st))
        check('iptv: EPG gzip descomprimido y leido', 'programas' in st, st)
        rows = page.eval_on_selector_all('#glist .row', 'e=>e.filter(x=>x.style.display!="none").map(x=>x.textContent)')
        check('iptv: grupos', rows[0].startswith('3000Todos') or 'Todos' in rows[0], rows[:3])
        page.keyboard.press('ArrowDown'); page.keyboard.press('ArrowDown')
        page.wait_for_timeout(100)
        page.keyboard.press('ArrowRight')
        nrows = page.eval_on_selector_all('#clist .row', 'e=>e.filter(x=>x.style.display!="none").length')
        check('iptv: lista virtual (12 filas DOM para miles)', nrows == 12, nrows)
        txt = page.inner_text('#clist .row.focus')
        check('iptv: EPG en la lista', 'Programa' in txt, txt)
        page.screenshot(path=OUT + '/iptv.png')
        page.keyboard.press('y'); page.wait_for_timeout(100)   # favorito (amarillo)
        fav = page.evaluate("localStorage.getItem('tvl.fav')")
        check('iptv: favorito persiste', fav and fav != '[]', fav)
        page.keyboard.press('Enter'); page.wait_for_timeout(200)
        check('iptv: reproductor abre', page.is_visible('#player'))
        page.wait_for_timeout(600)
        check('iptv: error visible si el canal falla', page.is_visible('#perr'), page.inner_text('#perr'))
        n1 = page.inner_text('#bname')
        page.keyboard.press('ArrowUp'); page.wait_for_timeout(100)
        n2 = page.inner_text('#bname')
        check('iptv: zapping arriba', n1 != n2, (n1, n2))
        page.screenshot(path=OUT + '/player.png')
        page.keyboard.press('Backspace'); page.wait_for_timeout(100)
        check('iptv: BACK vuelve a lista', page.is_visible('#iptv') and not page.is_visible('#player'))
        page.keyboard.press('ArrowLeft'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp')
        grp = page.inner_text('#glist .row.focus')
        check('iptv: grupo Favoritos', 'Favoritos' in grp, grp)
        page.keyboard.press('Backspace'); page.wait_for_timeout(150)
        check('iptv: BACK vuelve a inicio', page.is_visible('#home'))
        check('sin errores JS', not errors, errors[:3])
        b.close()
    print('\n%d fallo(s)' % len(fails))
    return 1 if fails else 0

if __name__ == '__main__':
    sys.exit(main())
