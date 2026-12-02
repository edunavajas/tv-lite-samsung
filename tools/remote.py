#!/usr/bin/env python3
"""Samsung Tizen local remote (port 8002, TLS). Pairing shows an Allow prompt on the TV once; the token is kept
in tools/.token (local only). Usage:
  remote.py pair                 connect and wait for the Allow prompt, save the token
  remote.py apps                 list installed apps (id, name)
  remote.py key KEY_HOME [...]   send remote keys (0.6 s apart)
  remote.py launch <appId>       open an app
"""
import base64, json, os, ssl, sys, time
import websocket
IP = os.environ.get("TV_IP") or sys.exit("Define TV_IP con la IP de tu tele")
HERE = os.path.dirname(os.path.abspath(__file__))
TOK = os.path.join(HERE, ".token")
NAME = base64.b64encode(b"TV Remote Mac").decode()

def connect(timeout=40):
    tok = open(TOK).read().strip() if os.path.exists(TOK) else ""
    url = f"wss://{IP}:8002/api/v2/channels/samsung.remote.control?name={NAME}" + (f"&token={tok}" if tok else "")
    ws = websocket.create_connection(url, timeout=timeout, sslopt={"cert_reqs": ssl.CERT_NONE})
    msg = json.loads(ws.recv())
    if msg.get("event") != "ms.channel.connect":
        raise SystemExit(f"TV answered: {msg.get('event')} (prompt declined or timed out?)")
    t = (msg.get("data") or {}).get("token")
    if t:
        open(TOK, "w").write(t); os.chmod(TOK, 0o600)
    return ws

def send(ws, method, params):
    ws.send(json.dumps({"method": method, "params": params}))

def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "pair"
    ws = connect()
    if cmd == "pair":
        print("paired, token saved" if os.path.exists(TOK) else "connected without token")
    elif cmd == "apps":
        send(ws, "ms.channel.emit", {"event": "ed.installedApp.get", "to": "host"})
        end = time.time() + 10
        while time.time() < end:
            m = json.loads(ws.recv())
            if m.get("event") == "ed.installedApp.get":
                for a in sorted(m["data"]["data"], key=lambda x: x.get("name", "")):
                    print(f"{a.get('appId')}\t{a.get('name')}\tapp_type={a.get('app_type')}")
                break
    elif cmd == "key":
        for k in sys.argv[2:]:
            send(ws, "ms.remote.control", {"Cmd": "Click", "DataOfCmd": k, "Option": "false", "TypeOfRemote": "SendRemoteKey"})
            time.sleep(0.6)
    elif cmd == "launch":
        send(ws, "ms.channel.emit", {"event": "ed.apps.launch", "to": "host",
             "data": {"appId": sys.argv[2], "action_type": "DEEP_LINK"}})
        time.sleep(1)
    ws.close()

if __name__ == "__main__":
    main()
