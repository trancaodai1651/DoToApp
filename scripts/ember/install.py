"""Install the optional Print Farm preset onto an existing Ember node."""
from pathlib import Path
import json
import os
import shutil
import subprocess
import tempfile

BASE = Path("/opt/doto-screen")
SRC = Path(__file__).resolve().parent
UNIT = Path("/etc/systemd/system")
SERVICE = "doto-farm-display"
CACHE = Path("/run/doto-farm-display")


def replace(text, before, after):
    if after in text:
        return text
    if text.count(before) != 1:
        raise ValueError("Ember version does not match installer")
    return text.replace(before, after)


def patch(base):
    py = (base / "ember_themes.py").read_text()
    py = replace(py, '"terminal")', '"terminal", "printfarm")')
    py = replace(py, "        for _, w in layers(name, layout or {}):",
                 '        if name == "printfarm":\n'
                 '            from farm_theme import render_farm\n'
                 '            render_farm(draw, lambda n: typeface("DejaVu Sans", n, True))\n'
                 '        for _, w in layers(name, layout or {}):')
    js = (base / "web/app.js").read_text()
    js = replace(js, "const descriptions = {", 'const descriptions = {printfarm:"Tiến độ in, máy nghỉ và lỗi. Tự chuyển trang mỗi 8 giây.",')
    compile(py, "ember_themes.py", "exec")
    theme = (SRC / "printfarm.json").read_text()
    json.loads(theme)
    module = (SRC / "farm_theme.py").read_text()
    compile(module, "farm_theme.py", "exec")
    return {base/"themes/printfarm.json": theme, base/"farm_theme.py": module,
            base/"ember_themes.py": py, base/"web/app.js": js}


def run(*args):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE).stdout


def main():
    if os.getuid() != 0:
        raise SystemExit("Run as root")
    roles = [(n, role) for n, role in (("01", "central"), ("02", "edge"))
             if Path("/etc/doto-farm/server" + n + ".env").is_file()]
    if len(roles) != 1:
        raise SystemExit("Expected one farm role")
    n, role = roles[0]
    container = f"doto-farm-{n}-{role}-1"
    cmd = ["/usr/bin/docker", "exec", container, "node", "apps/screen.js", role]
    snapshot = json.loads(run(*cmd))
    files = patch(BASE)
    files[UNIT/f"{SERVICE}.service"] = f"""[Unit]
Description=Refresh printer status for Ember
After=docker.service

[Service]
Type=oneshot
UMask=0027
TimeoutStartSec=12
RuntimeDirectory=doto-farm-display
RuntimeDirectoryMode=0750
RuntimeDirectoryPreserve=yes
Group=doto-screen
ExecStart=/bin/sh -ec '{" ".join(cmd)} > {CACHE}/next && mv {CACHE}/next {CACHE}/status.json'
"""
    files[UNIT/f"{SERVICE}.timer"] = f"""[Unit]
Description=Refresh Ember printer status

[Timer]
OnBootSec=10
OnUnitActiveSec=10
AccuracySec=1

[Install]
WantedBy=timers.target
"""
    backup = Path(tempfile.mkdtemp(prefix="doto-ember-", dir="/var/backups"))
    for path in files:
        if path.is_symlink():
            raise ValueError("Unexpected symbolic link")
        if path.exists():
            shutil.copy2(path, backup/path.name)
    print("Backup:", backup)
    services = ["doto-screen-agent"]
    if subprocess.call(["systemctl", "is-active", "--quiet", "doto-screen-web"]) == 0:
        services.append("doto-screen-web")
    def restart():
        run("systemctl", "daemon-reload")
        run("systemctl", "restart", *services)
        run("systemctl", "is-active", *services)
    timer = SERVICE + ".timer"
    try:
        for path, content in files.items():
            temp = path.with_suffix(path.suffix + ".new")
            with temp.open("x") as f:
                f.write(content)
            temp.chmod(0o644)
            temp.replace(path)
        run("systemctl", "daemon-reload")
        run("systemctl", "enable", "--now", timer)
        run("systemctl", "start", SERVICE + ".service")
        run("runuser", "-u", "doto-screen", "--", "test", "-r", str(CACHE/"status.json"))
        run("runuser", "-u", "doto-screen", "--", "python3", "-B", "-c",
            "import sys; sys.path.insert(0,'/opt/doto-screen'); from ember_themes import Renderer; Renderer().render('printfarm',{})")
        restart()
    except Exception:
        subprocess.call(["systemctl", "disable", "--now", timer])
        for path in files:
            saved = backup/path.name
            if saved.exists():
                shutil.copy2(saved, path)
            else:
                path.unlink(missing_ok=True)
        restart()
        raise
    print("Ember Print Farm ready:", len(snapshot["printers"]), "printers")


if __name__ == "__main__":
    main()
