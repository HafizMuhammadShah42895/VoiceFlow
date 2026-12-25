"""Nonactivating macOS dictation HUD, driven by pywebview's Cocoa main loop."""

import time
from voiceflow_core.safe_logging import log
from voiceflow_core.hud_icons import ANIMATION_FRAMES, icon_for_state, icon_png


def display_text(owner):
    if owner.current_state == "notification" and time.time() > owner.transient_end_time:
        owner.current_state = owner._resume_state
        owner.message_text = ""
    state = owner.current_state
    if state in {"idle", "error"}:
        return ""
    if state == "notification":
        return owner.message_text
    return {"listening": "Listening", "processing": "Transcribing", "ai_edit": "Writing"}.get(state, "")


class CocoaHUD:
    def __init__(self, owner, cocoa, helper):
        self.owner, self.cocoa, self.helper = owner, cocoa, helper
        self.visible = False
        self.images = {}
        self.frame_count = 0
        frame = cocoa.NSMakeRect(0, 0, 360, 64)
        self.panel = cocoa.NSPanel.alloc().initWithContentRect_styleMask_backing_defer_(
            frame, cocoa.NSWindowStyleMaskBorderless | cocoa.NSWindowStyleMaskNonactivatingPanel,
            cocoa.NSBackingStoreBuffered, False,
        )
        self.panel.setLevel_(cocoa.NSFloatingWindowLevel)
        self.panel.setHidesOnDeactivate_(False)
        self.panel.setIgnoresMouseEvents_(True)
        self.panel.setCollectionBehavior_(
            cocoa.NSWindowCollectionBehaviorCanJoinAllSpaces | cocoa.NSWindowCollectionBehaviorFullScreenAuxiliary
        )
        self.panel.setBackgroundColor_(cocoa.NSColor.colorWithCalibratedRed_green_blue_alpha_(0.063, 0.11, 0.125, 0.98))
        self.icon = cocoa.NSImageView.alloc().initWithFrame_(cocoa.NSMakeRect(16, 16, 32, 32))
        self.panel.contentView().addSubview_(self.icon)
        self.label = cocoa.NSTextField.alloc().initWithFrame_(cocoa.NSMakeRect(60, 10, 284, 44))
        self.label.setEditable_(False)
        self.label.setSelectable_(False)
        self.label.setBezeled_(False)
        self.label.setDrawsBackground_(False)
        self.label.setTextColor_(cocoa.NSColor.whiteColor())
        self.label.setFont_(cocoa.NSFont.systemFontOfSize_(14))
        self.label.setAlignment_(cocoa.NSTextAlignmentCenter)
        self.panel.contentView().addSubview_(self.label)

    def tick(self):
        self.frame_count += 1
        text = display_text(self.owner)
        if text:
            self.label.setStringValue_(text)
            kind = icon_for_state(self.owner.current_state, self.owner.message_text)
            phase = (self.frame_count // 2) % ANIMATION_FRAMES if kind == "processing" else 0
            key = (kind, phase)
            if key not in self.images:
                from Foundation import NSData
                png = icon_png(kind, phase)
                data = NSData.dataWithBytes_length_(png, len(png))
                self.images[key] = self.cocoa.NSImage.alloc().initWithData_(data)
            self.icon.setImage_(self.images[key])
            if not self.visible:
                area = self.cocoa.NSScreen.mainScreen().visibleFrame()
                self.panel.setFrameOrigin_((area.origin.x + (area.size.width - 360) / 2, area.origin.y + 48))
                self.panel.orderFrontRegardless()  # Never make the HUD the key window.
                self.visible = True
        elif self.visible:
            self.panel.orderOut_(None)
            self.visible = False
        self.helper.callLater(0.05, self.tick)


def start_overlay(owner):
    """Safe to call from the agent worker; all AppKit work is queued to main."""
    try:
        import AppKit
        from PyObjCTools import AppHelper

        def create():
            try:
                owner._mac_hud = CocoaHUD(owner, AppKit, AppHelper)
                owner._mac_hud.tick()
            except Exception:
                log("Could not start the macOS recording indicator.")

        AppHelper.callAfter(create)
    except ImportError:
        log("The macOS recording indicator needs PyObjC (installed with pywebview).")
