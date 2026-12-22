"""Manage the current user's macOS login startup entry without launching the app."""

import os
import plistlib
import tempfile
from pathlib import Path
from typing import Optional

LABEL = "io.github.hafizmuhammadshah42895.voiceflow"


def startup_arguments(executable: str, script: str, frozen: bool) -> list[str]:
    """Open packaged apps through Launch Services; run source with its interpreter."""
    executable_path = Path(executable).resolve()
    if frozen:
        for parent in executable_path.parents:
            if parent.suffix.lower() == ".app":
                return ["/usr/bin/open", "-g", "-a", str(parent)]
        return [str(executable_path)]
    return [str(executable_path), str(Path(script).resolve())]


def set_login_startup(
    enabled: bool,
    executable: str,
    script: str,
    frozen: bool = False,
    launch_agents_dir: Optional[Path] = None,
) -> None:
    """Apply at the next login. Never start/stop the currently running VoiceFlow."""
    directory = launch_agents_dir or Path.home() / "Library" / "LaunchAgents"
    path = directory / f"{LABEL}.plist"
    if not enabled:
        path.unlink(missing_ok=True)
        return

    directory.mkdir(parents=True, exist_ok=True)
    entry = {
        "Label": LABEL,
        "ProgramArguments": startup_arguments(executable, script, frozen),
        "RunAtLoad": True,
        "ProcessType": "Interactive",
        "LimitLoadToSessionType": "Aqua",
    }
    descriptor, temporary = tempfile.mkstemp(prefix=".voiceflow-startup-", suffix=".plist", dir=directory)
    try:
        with os.fdopen(descriptor, "wb") as stream:
            plistlib.dump(entry, stream)
        os.chmod(temporary, 0o600)
        os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)
