#!/usr/bin/env python3
"""Empaqueta TV Lite en dist/TVLite-unsigned.wgt (zip sin firmar). Solo biblioteca estandar.

Valida antes de empaquetar:
  - ES5: escanea los .js buscando let, const, =>, class y comillas invertidas (ignora comentarios y cadenas).
  - config.xml: id de app, paquete de 10 caracteres, required_version.
  - tamano total < 300 KB.
No firma nada: la firma se hace aparte (certificado de Samsung / TizenBrew Installer).
"""
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, 'app')
DIST = os.path.join(ROOT, 'dist')
OUT = os.path.join(DIST, 'TVLite-unsigned.wgt')
LIMIT = 300 * 1024
FORBIDDEN = [
    ('let', re.compile(r'\blet\b')),
    ('const', re.compile(r'\bconst\b')),
    ('=>', re.compile(r'=>')),
    ('class', re.compile(r'\bclass\b')),
    ('`', re.compile(r'`')),
]


def strip_js(src):
    """Quita comentarios y contenido de cadenas/regex sencillas para no dar falsos positivos."""
    out, i, n = [], 0, len(src)
    prev = ''  # ultimo caracter significativo, para distinguir regex de division
    while i < n:
        c = src[i]
        if c == '/' and src[i:i + 2] == '//':
            while i < n and src[i] != '\n':
                i += 1
        elif c == '/' and src[i:i + 2] == '/*':
            j = src.find('*/', i + 2)
            i = n if j < 0 else j + 2
        elif c in '"\'':
            q, i = c, i + 1
            while i < n and src[i] != q:
                i += 2 if src[i] == '\\' else 1
            i += 1
            out.append('""'); prev = '"'
        elif c == '/' and prev in '(,=:[!&|?{};+-*%<>~^' or (c == '/' and prev == ''):
            i += 1  # literal regex
            incls = False
            while i < n and (src[i] != '/' or incls):
                if src[i] == '\\':
                    i += 1
                elif src[i] == '[':
                    incls = True
                elif src[i] == ']':
                    incls = False
                i += 1
            i += 1
            out.append('/r/'); prev = '/'
        else:
            out.append(c)
            if not c.isspace():
                prev = c
            i += 1
    return ''.join(out)


def check_js(path):
    with open(path, encoding='utf-8') as f:
        code = strip_js(f.read())
    problems = []
    for lineno, line in enumerate(code.split('\n'), 1):
        for name, rx in FORBIDDEN:
            if rx.search(line):
                problems.append('%s:%d: ES5 no permite "%s": %s' % (os.path.basename(path), lineno, name, line.strip()[:80]))
    return problems


def check_config():
    with open(os.path.join(APP, 'config.xml'), encoding='utf-8') as f:
        xml = f.read()
    m = re.search(r'<tizen:application id="([^"]+)" package="([^"]+)" required_version="([^"]+)"', xml)
    errs = []
    if not m:
        return ['config.xml: falta <tizen:application>']
    app_id, pkg, req = m.groups()
    if len(pkg) != 10:
        errs.append('config.xml: package "%s" debe tener 10 caracteres' % pkg)
    if not app_id.startswith(pkg + '.'):
        errs.append('config.xml: id "%s" debe empezar por "%s."' % (app_id, pkg))
    if req != '2.3':
        errs.append('config.xml: required_version %s (se esperaba 2.3)' % req)
    return errs


def main():
    files = []
    for base, dirs, names in os.walk(APP):
        dirs.sort()
        for n in sorted(names):
            if n.startswith('.'):
                continue
            files.append(os.path.join(base, n))
    problems = check_config()
    for p in files:
        if p.endswith('.js'):
            problems += check_js(p)
    if problems:
        print('FALLO de validacion:')
        for p in problems:
            print('  ' + p)
        return 1
    total = sum(os.path.getsize(p) for p in files)
    if total >= LIMIT:
        print('FALLO: el paquete pesa %d bytes (limite %d)' % (total, LIMIT))
        return 1
    os.makedirs(DIST, exist_ok=True)
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
        for p in files:
            info = zipfile.ZipInfo(os.path.relpath(p, APP).replace(os.sep, '/'), (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(p, 'rb') as f:
                z.writestr(info, f.read())
    print('OK: %s (%d bytes, contenido sin comprimir %d bytes, %d ficheros)' % (OUT, os.path.getsize(OUT), total, len(files)))
    print('Sin firmar: firmalo aparte antes de instalar.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
