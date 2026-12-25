"""Stable desktop identity shared by source, portable and Debian Linux builds."""
from __future__ import annotations

import ast
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

DESKTOP_ID = 'voiceflow'
WINDOW_CLASS = 'VoiceFlow'
# Keep the launcher/window IDs stable so existing dock pins survive a rename.
DISPLAY_NAME = 'VoiceFlow Desk'


def configure_linux_identity() -> None:
    """Set toolkit metadata before pywebview creates its application/windows.

    Static Qt setters do not create a QApplication or choose a webview renderer.
    GTK remains supported when available; neither toolkit is required on other OSes.
    """
    if not sys.platform.startswith('linux'):
        return
    try:
        from qtpy.QtCore import QCoreApplication
        from qtpy.QtGui import QGuiApplication
        QCoreApplication.setApplicationName(WINDOW_CLASS)
        QGuiApplication.setApplicationDisplayName(DISPLAY_NAME)
        QGuiApplication.setDesktopFileName(DESKTOP_ID)
    except (ImportError, RuntimeError):
        pass
    try:
        import gi
        gi.require_version('Gdk', '3.0')
        from gi.repository import GLib, Gdk
        GLib.set_prgname(DESKTOP_ID)
        GLib.set_application_name(DISPLAY_NAME)
        Gdk.set_program_class(WINDOW_CLASS)
    except (ImportError, ValueError, RuntimeError):
        pass


def _value(value: str) -> str:
    value = str(value)
    if any(character in value for character in ('\n', '\r', '\x00')):
        raise ValueError('Desktop entry values must not contain line breaks or NUL.')
    return value.replace('\\', '\\\\')


def _argument(value: str) -> str:
    # Exec quoting is not shell quoting. Escape the Exec argument first, then
    # the desktop-file string layer. %% is a literal percent, not a field code.
    text = str(value)
    _value(text)
    for character in ('\\', '"', '`', '$'):
        text = text.replace(character, '\\' + character)
    return '"' + text.replace('%', '%%').replace('\\', '\\\\') + '"'


def desktop_entry_content(command: list[str], icon: str) -> str:
    if not command:
        raise ValueError('A launcher needs an executable.')
    return (
        f'[Desktop Entry]\nType=Application\nName={DISPLAY_NAME}\n'
        'Comment=Free speech dictation and AI writing\n'
        f'Exec={" ".join(_argument(part) for part in command)}\n'
        f'TryExec={_value(command[0])}\nIcon={_value(icon)}\n'
        'Terminal=false\nCategories=Utility;Accessibility;\n'
        f'StartupWMClass={WINDOW_CLASS}\nStartupNotify=true\n'
        'X-VoiceFlow-Managed=true\n'
    )


def _atomic_write(path: Path, data: bytes) -> None:
    descriptor, temporary = tempfile.mkstemp(prefix='.voiceflow-', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'wb') as stream:
            stream.write(data)
        os.chmod(temporary, 0o644)
        os.replace(temporary, path)
    finally:
        try:
            os.unlink(temporary)
        except FileNotFoundError:
            pass


def _owned_launcher(path: Path) -> bool:
    try:
        values = dict(line.split('=', 1) for line in path.read_text().splitlines()
                      if '=' in line and not line.startswith('#'))
    except (OSError, ValueError):
        return False
    return values.get('Name') in {'VoiceFlow', DISPLAY_NAME} and (
        values.get('X-VoiceFlow-Managed') == 'true'
        or any(name in values.get('Exec', '').lower() for name in ('voiceflow', 'app.py'))
    )


def _retire_launcher(path: Path) -> None:
    """Keep an old app-owned launcher recoverable, outside desktop-menu scans."""
    backup = path.with_name(path.name + '.disabled')
    suffix = 1
    while backup.exists():
        backup = path.with_name(f'{path.name}.{suffix}.disabled')
        suffix += 1
    path.replace(backup)


def migrate_gnome_favorite() -> None:
    """Preserve a pre-existing pin when retiring the old capitalized launcher ID."""
    if 'gnome' not in os.environ.get('XDG_CURRENT_DESKTOP', '').lower():
        return
    try:
        result = subprocess.run(['gsettings', 'get', 'org.gnome.shell', 'favorite-apps'],
                                capture_output=True, text=True, check=True, timeout=3)
        old = ast.literal_eval(result.stdout.removeprefix('@as ').strip())
        if not isinstance(old, list) or not all(isinstance(item, str) for item in old):
            return
        if 'VoiceFlow.desktop' not in old:
            return
        new = list(dict.fromkeys('voiceflow.desktop' if item == 'VoiceFlow.desktop' else item for item in old))
        subprocess.run(['gsettings', 'set', 'org.gnome.shell', 'favorite-apps', json.dumps(new)],
                       capture_output=True, check=True, timeout=3)
    except (OSError, ValueError, SyntaxError, subprocess.SubprocessError):
        # Other desktops or unavailable session buses must not prevent startup.
        return


def install_desktop_entry(base_dir: str, *, data_home: Path | None = None,
                          executable: str | None = None, script: str | None = None,
                          frozen: bool | None = None,
                          system_apps: Path = Path('/usr/share/applications')) -> Path:
    """Refresh app-owned launchers without changing a package's system files."""
    executable = executable or sys.executable
    frozen = getattr(sys, 'frozen', False) if frozen is None else frozen
    user_install = data_home is None
    data_home = Path(data_home or os.environ.get('XDG_DATA_HOME') or Path.home() / '.local/share')
    apps = data_home / 'applications'
    desktop = apps / f'{DESKTOP_ID}.desktop'
    legacy = apps / 'VoiceFlow.desktop'
    system_entry = system_apps / f'{DESKTOP_ID}.desktop'
    if frozen and os.path.realpath(executable) == '/opt/voiceflow/VoiceFlow' and system_entry.is_file():
        # A user launcher takes precedence over the same desktop ID installed by
        # dpkg. Retire our portable/source launchers so a dock pin cannot keep
        # opening the old download after the Debian package is installed.
        if desktop.exists() and not _owned_launcher(desktop):
            raise ValueError('An unrelated application already uses voiceflow.desktop.')
        for previous in (desktop, legacy):
            if _owned_launcher(previous):
                _retire_launcher(previous)
        if user_install:
            migrate_gnome_favorite()
        return system_entry
    icons = data_home / 'icons'
    apps.mkdir(parents=True, exist_ok=True)
    icons.mkdir(parents=True, exist_ok=True)
    if desktop.exists() and not _owned_launcher(desktop):
        raise ValueError('An unrelated application already uses voiceflow.desktop.')
    icon = icons / 'voiceflow.png'
    icon_source = Path(base_dir) / 'static/img/logo_final.png'
    command = [os.path.abspath(executable)]
    if not frozen:
        command.append(os.path.abspath(script or sys.argv[0]))
    _atomic_write(icon, icon_source.read_bytes())
    _atomic_write(desktop, desktop_entry_content(command, str(icon)).encode('utf-8'))
    if _owned_launcher(legacy):
        # On case-insensitive filesystems this spelling can alias the canonical
        # file just written. Never retire the new launcher through that alias.
        if not legacy.samefile(desktop):
            _retire_launcher(legacy)
        if user_install:
            migrate_gnome_favorite()
    return desktop
