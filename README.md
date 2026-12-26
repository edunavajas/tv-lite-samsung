# TV Lite para Samsung (Tizen)

Un menú ligero para teles Samsung: tus apps con su logo, IPTV con las listas que tú pongas y, si tienes un equipo
siempre encendido, arranque automático. Sin root y sin tocar el sistema.

![Vista previa en el ordenador (en la tele salen los logos reales)](docs/home-preview.png)

**Probado solo en una UE43RU7092 (2019, Tizen 5.0).** En otros modelos puede fallar.

## Qué hace

- Abre tus apps. En la tele de prueba se abrieron las 14, una por una.
- Reproduce IPTV. De 84 canales probados el 1-12-2026, funcionaron 75.
- Elige la mejor calidad de cada canal, hasta 1080p. Sin esto, La 1 se quedaba en 640×360; ahora va a 1280×720.
- Usa unos 10 MB de memoria de JavaScript.

## Qué no hace

- No sustituye Smart Hub: el botón Home sigue abriendo el menú de Samsung.
- No borra apps de fábrica ni quita el rastreo. Eso se apaga en los ajustes de la tele
  ([guía](https://cleanyour.tv/not-android)).
- No reproduce canales HLS en formato fMP4: el reproductor de esta tele no los acepta.
- No incluye canales. Por defecto carga la lista pública de [TDTChannels](https://github.com/LaQuay/TDTChannels).

## Instalar

Necesitas Python 3 y la CLI de [Tizen Studio](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html).

1. **En la tele:** Apps → `1 2 3 4 5` → Developer mode **On** → Host PC IP: la IP de tu ordenador → reinicia la tele.
2. **Certificado** (una vez): `bash tools/make-cert.sh`. Guarda la contraseña: las actualizaciones necesitan el mismo.
   En teles de 2023 o posteriores hace falta un certificado de Samsung.
3. **Construir:** `python3 build.py`
4. **Firmar:** `tizen package -t wgt -s tvlite -o "$PWD/signed" -- "$PWD/dist/TVLite-unsigned.wgt"`
5. **Instalar:** `python3 tools/install.py <IP de la tele>`

Las apps se cambian en `app/home.js` (tabla `TILES`): los identificadores varían según modelo y país.
Las listas IPTV se cambian en la propia tele, en **Configurar**.

## Que se abra al encender

Esta tele no abre sola las apps de desarrollador. Un equipo Linux siempre encendido en tu red puede hacerlo:

```sh
mkdir -p ~/.local/share/tvlite-autostart ~/.config/systemd/user
cp autostart/tvlite-autostart.py ~/.local/share/tvlite-autostart/
cp autostart/tvlite-autostart.service ~/.config/systemd/user/   # edita TV_IP dentro
systemctl --user daemon-reload
systemctl --user enable --now tvlite-autostart
loginctl enable-linger "$USER"
```

Si la tele lleva un rato apagada puede tardar alrededor de un minuto, porque primero tiene que volver a la red.

## Seguridad

- Cuando termines, **apaga el modo desarrollador**.
- `tools/remote.py` guarda el permiso del mando en `tools/.token`. No lo compartas. Necesita `pip install websocket-client` y `TV_IP=<IP de la tele>`.
- TV Lite solo contacta con las listas y la guía que configures y con la propia tele.

## Pruebas

`node test/inflate.js` comprueba la descompresión. `node test/epg-race.js` comprueba que una lectura antigua de la guía no sobrescriba una recarga o un vaciado. Ambas pruebas usan datos inventados y funcionan sin red.

`python3 test/headless.py` prueba la interfaz con Playwright y Chrome.

## Créditos

- [free-my-tv](https://github.com/simbasjungles/free-my-tv) (MIT): cliente SDB, lanzamiento de apps y cambio a TV.
- Referencias: [hack-tv](https://github.com/GuillemCortesOvide/hack-tv), [TizenBrew](https://github.com/reisxd/TizenBrew).
- Para Android TV: [cleanyourtv](https://github.com/Gathin23/cleanyourtv).

Proyecto personal, sin relación con Samsung. Las marcas son de sus dueños. Licencia MIT.
