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
LAYERS = "        for _, w in layers(name, layout or {}):"
DESCRIPTIONS = "const descriptions = {"
LEGACY_RENDER = (
    '        if name == "printfarm":\n'
    '            from farm_theme import render_farm\n'
    '            render_farm(draw, lambda n: typeface("DejaVu Sans", n, True))\n'
)
RENDER = (
    '        if name == "printfarm":\n'
    '            from farm_theme import render_farm\n'
    '            render_farm(draw, lambda n, bold: typeface("DejaVu Sans", n, bold),\n'
    '                        clock=clock, rotation=values.get("farmRotationSeconds"))\n'
)
LEGACY_DESCRIPTION = 'printfarm:"Tiến độ in, máy nghỉ và lỗi. Tự chuyển trang mỗi 8 giây.",'
DESCRIPTION = 'printfarm:"Tiến độ và trạng thái từng máy in. Tuỳ chỉnh thời gian chuyển ở bên dưới.",'
SAVE_CONTROL = """    if (id === "printfarm") {
      const form = document.createElement("form");
      form.className = "farm-rotation";
      const label = document.createElement("label");
      label.textContent = "Giây mỗi máy";
      const seconds = document.createElement("input");
      seconds.type = "number";
      seconds.name = "seconds";
      seconds.min = "3";
      seconds.max = "120";
      seconds.step = "1";
      seconds.required = true;
      label.append(seconds);
      const submit = document.createElement("button");
      submit.type = "submit";
      submit.textContent = "Lưu thời gian";
      form.append(label, submit);
      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (form.dataset.saving || !form.reportValidity()) return;
        form.dataset.saving = "true";
        submit.disabled = true;
        try {
          await save(target, {farmRotationSeconds: seconds.valueAsNumber});
        } catch {
          // save displays the error for the selected node.
        } finally {
          delete form.dataset.saving;
          if (node === target) renderGallery();
        }
      });
      card.append(form);
    }
"""
SYNC_CONTROL = """      const rotation = card.querySelector(".farm-rotation");
      if (rotation) {
        const settings = status[target]?.settings;
        const seconds = rotation.elements.seconds;
        seconds.disabled = !status[target]?.online;
        const saved = String(settings?.farmRotationSeconds ?? 8);
        if (seconds.dataset.saved !== saved && document.activeElement !== seconds) {
          seconds.value = saved;
          seconds.dataset.saved = saved;
        }
        rotation.querySelector('button[type="submit"]').disabled =
          seconds.disabled || !!rotation.dataset.saving;
      }
"""


def replace(text, before, after):
    if after in text:
        return text
    if text.count(before) != 1:
        raise ValueError("Ember version does not match installer")
    return text.replace(before, after)


def patch(base):
    py = (base / "ember_themes.py").read_text(encoding="utf-8")
    py = replace(py, '"terminal")', '"terminal", "printfarm")')
    py = replace(py.replace(LEGACY_RENDER + LAYERS, LAYERS), LAYERS, RENDER + LAYERS)
    js = (base / "web/app.js").read_text(encoding="utf-8")
    js = replace(js.replace(DESCRIPTIONS + LEGACY_DESCRIPTION, DESCRIPTIONS),
                 DESCRIPTIONS, DESCRIPTIONS + DESCRIPTION)
    js = replace(js, "    card.append(image,title,description,button);\n",
                 "    card.append(image,title,description,button);\n" + SAVE_CONTROL)
    sync = '      card.querySelector("button").textContent = active ? "Đang dùng" : "Áp dụng";\n'
    js = replace(js, sync, sync + SYNC_CONTROL)
    css = (base / "web/style.css").read_text(encoding="utf-8")
    card = ".theme-card button { justify-self:start; }\n"
    css = replace(css, card, card +
                  ".farm-rotation { display:flex; align-items:end; flex-wrap:wrap; gap:8px; border-top:1px solid var(--line); padding-top:8px; }\n"
                  ".farm-rotation label { display:grid; gap:4px; color:var(--sub); font-size:12px; }\n"
                  ".farm-rotation input { width:6ch; padding:6px; }\n")
    screen = (base / "screen.py").read_text(encoding="utf-8")
    screen = replace(screen, '{"layouts", "calibration"}',
                     '{"layouts", "calibration", "farmRotationSeconds"}')
    layout = '    layouts = settings.get("layouts", {})'
    screen = replace(screen, layout,
                     '    if "farmRotationSeconds" in settings:\n'
                     '        from farm_theme import valid_rotation\n'
                     '        if not valid_rotation(settings["farmRotationSeconds"]):\n'
                     '            raise ValueError("Thời gian chuyển máy phải từ 3 đến 120 giây.")\n'
                     + layout)
    for line in ('        return png(Renderer().render(preset, values,',
                 '                image = renderer.render(preset, values,'):
        indent = line[:len(line) - len(line.lstrip())]
        screen = replace(screen, line,
                         indent + 'if preset == "printfarm":\n'
                         + indent + '    values = dict(values, farmRotationSeconds=settings.get("farmRotationSeconds"))\n'
                         + line)
    compile(py, "ember_themes.py", "exec")
    compile(screen, "screen.py", "exec")
    theme = (SRC / "printfarm.json").read_text(encoding="utf-8")
    json.loads(theme)
    module = (SRC / "farm_theme.py").read_text(encoding="utf-8")
    compile(module, "farm_theme.py", "exec")
    return {base/"themes/printfarm.json": theme, base/"farm_theme.py": module,
            base/"ember_themes.py": py, base/"screen.py": screen,
            base/"web/app.js": js, base/"web/style.css": css}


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
    timer = SERVICE + ".timer"
    timer_enabled = subprocess.call(["systemctl", "is-enabled", "--quiet", timer]) == 0
    timer_active = subprocess.call(["systemctl", "is-active", "--quiet", timer]) == 0
    services = ["doto-screen-agent"]
    if subprocess.call(["systemctl", "is-active", "--quiet", "doto-screen-web"]) == 0:
        services.append("doto-screen-web")
    def restart():
        run("systemctl", "daemon-reload")
        run("systemctl", "restart", *services)
        run("systemctl", "is-active", *services)
    try:
        for path, content in files.items():
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent,
                                             delete=False) as f:
                temp = Path(f.name)
                try:
                    f.write(content)
                    f.close()
                    temp.chmod(0o644)
                    temp.replace(path)
                finally:
                    temp.unlink(missing_ok=True)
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
        if timer_enabled:
            run("systemctl", "enable", timer)
        if timer_active:
            run("systemctl", "start", timer)
        raise
    print("Ember Print Farm ready:", len(snapshot["printers"]), "printers")


if __name__ == "__main__":
    main()
