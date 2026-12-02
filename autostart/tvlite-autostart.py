#!/usr/bin/env python3
"""Open TV Lite as soon as the Samsung TV turns on.

2019 Samsung TVs don't reopen Developer Mode apps at power-on, so this runs on an always-on machine on the same
network. Two signals, whichever comes first:
- the TV's SSDP "alive" multicast, sent the moment it rejoins the network (no waiting for the next poll);
- a poll of the TV's local API (port 8001) every second.
When PowerState goes to "on" it asks the TV to open TV Lite (POST, no token), retrying a few times in the first
seconds because Smart Hub may still be starting and can push TV Lite back behind its own screen.
Every state change is logged with a timestamp, so the delay can be measured. Stdlib only, LAN only.
"""
import json, os, socket, struct, subprocess, sys, threading, time, urllib.request

TV = os.environ.get("TV_IP") or sys.exit("Define TV_IP con la IP de tu tele")
APP = os.environ.get("TV_APP", "TVLiteHome.TVLite")
POLL = float(os.environ.get("POLL_SECONDS", "1"))
# Launch at these offsets (s) after "on": early for speed, later ones in case Smart Hub covered it.
LAUNCH_AT = [float(x) for x in os.environ.get("LAUNCH_AT", "0").split(",")]

wake = threading.Event()

def log(*a):
    print(time.strftime("%F %T"), *a, flush=True)

def state():
    """'on', 'standby' or 'off' (no answer)."""
    try:
        with urllib.request.urlopen(f"http://{TV}:8001/api/v2/", timeout=1.5) as r:
            return json.load(r).get("device", {}).get("PowerState") or "on"
    except Exception:
        return "off"

def pingable():
    return subprocess.run(["ping", "-c", "1", "-W", "1", TV], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0

def net_logger():
    """Log when the TV starts/stops answering ping, to tell Wi-Fi rejoin time from TV boot time."""
    up = pingable()
    while True:
        now = pingable()
        if now != up:
            log("ping", "up" if now else "down")
            up = now
        time.sleep(0.5)

def launch():
    req = urllib.request.Request(f"http://{TV}:8001/api/v2/applications/{APP}", method="POST", data=b"")
    # Right after power-on the TV runs the launch but answers only after it (>5 s); wait for that answer.
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read().decode(errors="ignore").strip()

def ssdp_listener():
    """Wake the main loop when the TV announces itself on the network."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(("", 1900))
        s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP,
                     struct.pack("4sl", socket.inet_aton("239.255.255.250"), socket.INADDR_ANY))
    except OSError as e:
        log("ssdp listener off:", e)
        return
    while True:
        try:
            data, addr = s.recvfrom(2048)
        except OSError:
            continue
        if addr[0] == TV and b"ssdp:alive" in data:
            wake.set()

def main():
    threading.Thread(target=ssdp_listener, daemon=True).start()
    threading.Thread(target=net_logger, daemon=True).start()
    prev = state()   # if the TV is already on when this starts, don't open anything
    log(f"watching {TV}, state={prev}")
    while True:
        cur = state()
        if cur != prev:
            log(f"state {prev} -> {cur}")
            if cur == "on":
                t0 = time.time()
                for at in LAUNCH_AT:
                    delay = t0 + at - time.time()
                    if delay > 0:
                        time.sleep(delay)
                    try:
                        log(f"open {APP} (+{time.time() - t0:.1f}s):", launch())
                    except socket.timeout:
                        log("launch sent, no answer in 25 s (the TV usually opens it anyway)")
                    except Exception as e:
                        log("launch failed:", e)
            prev = cur
        wake.wait(POLL)
        wake.clear()

if __name__ == "__main__":
    main()
