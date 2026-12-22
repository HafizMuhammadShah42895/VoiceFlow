"""Nonactivating macOS dictation HUD, driven by pywebview's Cocoa main loop."""

import time
from voiceflow_core.safe_logging import log


def display_text(owner):
    if owner.current_state in {"notification", "error"} and time.time() > owner.transient_end_time:
        owner.current_state = owner._resume_state
        owner.message_text = ""
    state = owner.current_state
    if state == "idle":
        return ""
    if state in {"notification", "error"}:
        return owner.message_text
    return {"listening": "Listening…", "processing": "Transcribing…", "ai_edit": "Writing with AI…"}.get(state, state)


class CocoaHUD:
    def __init__(self, owner, cocoa, helper):
        self.owner, self.cocoa, self.helper = owner, cocoa, helper
        self.visible = False
        frame = cocoa.NSMakeRect(0, 0, 420, 64)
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
        self.panel.setBackgroundColor_(cocoa.NSColor.colorWithCalibratedRed_green_blue_alpha_(0.09, 0.09, 0.11, 0.96))
        self.label = cocoa.NSTextField.alloc().initWithFrame_(cocoa.NSMakeRect(12, 8, 396, 48))
        self.label.setEditable_(False)
        self.label.setSelectable_(False)
        self.label.setBezeled_(False)
        self.label.setDrawsBackground_(False)
        self.label.setTextColor_(cocoa.NSColor.whiteColor())
        self.label.setFont_(cocoa.NSFont.systemFontOfSize_(16))
        self.label.setAlignment_(cocoa.NSTextAlignmentCenter)
        self.panel.contentView().addSubview_(self.label)

    def tick(self):
        text = display_text(self.owner)
        if text:
            self.label.setStringValue_(text)
            if not self.visible:
                area = self.cocoa.NSScreen.mainScreen().visibleFrame()
                self.panel.setFrameOrigin_((area.origin.x + (area.size.width - 420) / 2, area.origin.y + 48))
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
