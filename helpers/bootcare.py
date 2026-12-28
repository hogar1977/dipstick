import glob
import os
import re
import shutil
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))

from common import clean_text, emit, read_text

ORDER = re.compile(r"^\s*BOOT_ORDER\s*=\s*[\"']?([^\"'#\n]*)", re.M)
IMAGE = re.compile(r"^/boot/vmlinuz-(\S+)$", re.M)


def pacman(*arguments):
    try:
        result = subprocess.run(
            ["/usr/bin/pacman", *arguments], capture_output=True, text=True, timeout=5,
            env={"LC_ALL": "C", "PATH": "/usr/bin"},
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return result.stdout if result.returncode == 0 else ""


def default_packages(packages):
    files = ["/etc/limine-entry-tool.conf", *sorted(glob.glob("/etc/limine-entry-tool.d/*.conf")), "/etc/default/limine"]
    order = ""
    for path in files:
        matches = ORDER.findall(read_text(path))
        order = matches[-1] if matches else order
    defaults = set()
    for token in re.split(r"[,\s]+", order):
        if token in packages:
            defaults.add(token)
            break
    command = shutil.which("omarchy-kernel")
    if command:
        try:
            answer = subprocess.run([command, "get"], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=3).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            answer = ""
        if answer in packages:
            defaults.add(answer)
    return defaults


def boot_image(package):
    match = IMAGE.search(pacman("-Qlq", package))
    return match[1] if match else None


def module_versions(root="/usr/lib/modules"):
    return sorted(entry.name for entry in os.scandir(root) if entry.is_dir() and not entry.name.startswith("."))


def entry_token():
    return read_text("/etc/kernel/entry-token", 128) or read_text("/etc/machine-id", 128)


def kernels():
    running = os.uname().release
    entries = []
    for directory in sorted(glob.glob("/usr/lib/modules/*")):
        version = os.path.basename(directory)
        package = pacman("-Qqo", f"{directory}/modules.order").strip()
        if package:
            entries.append({"package": package, "version": clean_text(version, 64), "running": version == running})
    names = {entry["package"] for entry in entries}
    defaults = default_packages(names)
    for entry in entries:
        entry["default"] = entry["package"] in defaults
        entry["image"] = boot_image(entry["package"])
        headers = f"{entry['package']}-headers"
        entry["headers"] = headers if pacman("-Qq", headers).strip() == headers else None
        entry["removable"] = len(entries) > 1 and not entry["running"] and not entry["default"]
    return entries


if __name__ == "__main__":
    emit({
        "v": 1,
        "kernels": kernels(),
        "running": os.uname().release,
        "modules": module_versions(),
        "entryToken": entry_token(),
    })
