"""Pacote de UI do MoGraph Studio C4D-Flow."""

from __future__ import annotations

from . import inspector_panel, top_bar

__all__ = ["inspector_panel", "top_bar", "register", "unregister"]


def register() -> None:
    top_bar.register()
    inspector_panel.register()


def unregister() -> None:
    inspector_panel.unregister()
    top_bar.unregister()
