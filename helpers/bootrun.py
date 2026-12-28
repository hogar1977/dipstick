import os
import shlex
import shutil
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))

from common import emit, read_text

LAUNCHER = "omarchy-launch-floating-terminal-with-presentation"
WAIT_SECONDS = 1800


def used_bytes(mount):
    info = os.statvfs(mount)
    return (info.f_blocks - info.f_bfree) * info.f_frsize


def wrap(command, marker):
    # The EXIT trap also fires on Ctrl-C and when the terminal is closed. "$?" can be 0 there,
    # so the code stays 130 until the command has really finished.
    record = f"printf '%s\\n' \"$dipstick_code\" > {shlex.quote(marker)}"
    return f"( dipstick_code=130; trap {shlex.quote(record)} EXIT; ( {command} ); dipstick_code=$?; exit $dipstick_code )"


def wait_for(marker, seconds=WAIT_SECONDS, step=0.3):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        text = read_text(marker, 16)
        if text.isdigit():
            return int(text)
        time.sleep(step)
    return None


def run(mount, command, launcher=LAUNCHER, seconds=WAIT_SECONDS):
    before = used_bytes(mount)
    folder = tempfile.mkdtemp(prefix="dipstick-", dir=os.environ.get("XDG_RUNTIME_DIR"))
    try:
        marker = os.path.join(folder, "exit")
        subprocess.Popen(
            [launcher, wrap(command, marker)], start_new_session=True,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        code = wait_for(marker, seconds)
        return {"v": 1, "code": code, "before": before, "after": used_bytes(mount)}
    finally:
        shutil.rmtree(folder, ignore_errors=True)


if __name__ == "__main__":
    emit(run(sys.argv[1], sys.argv[2]))
