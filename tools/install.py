#!/usr/bin/env python3
"""Instala TV Lite firmada en una Samsung en modo desarrollador: install.py <ip> [paquete.wgt]
El cliente SDB es de free-my-tv (MIT): third_party/free-my-tv/."""
import os, re, sys, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "third_party", "free-my-tv"))
import sdb_install

if len(sys.argv) < 2:
    sys.exit(__doc__)
wgt = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "signed", "TVLite-unsigned.wgt")
if not os.path.exists(wgt):
    sys.exit("No existe " + wgt + ": construye y firma antes (README).")
with zipfile.ZipFile(wgt) as z:
    if "author-signature.xml" not in z.namelist():
        sys.exit("El paquete no esta firmado: la tele no lo aceptara.")
try:
    sdb = sdb_install.Sdb(sys.argv[1])
except OSError as e:
    sys.exit("No conecto con la tele (%s). Revisa modo desarrollador y Host PC IP; si ya estan bien, reintenta en 20 s." % e)
caps = sdb.capabilities()
remote = caps.get("sdk_toolpath", "/home/owner/share/tmp/sdk_tools").rstrip("/") + "/TVLite.wgt"
with open(wgt, "rb") as f:
    sdb.push(remote, f.read())
out = sdb.shell("0 vd_appinstall TVLiteHome " + remote, r"spend time", 120)
if not re.search("install completed", out):
    sys.exit("La tele no termino la instalacion:\n" + out.strip()[-500:])
sdb.shell("0 was_execute TVLiteHome.TVLite", r"launched|spend time", 20)
print("Instalada y abierta.")
