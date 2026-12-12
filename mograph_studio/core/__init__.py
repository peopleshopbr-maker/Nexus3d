"""Pacote core do MoGraph Studio C4D-Flow.

Reexporta o que a UI precisa para montar menus e painéis sem importar cada
módulo individualmente. Nenhuma inicialização global, nenhum side effect no
`import`: tudo acontece em `register()`/`unregister()` do pacote raiz.
"""

from __future__ import annotations

from . import cloners, effectors, generators, ng_utils, text_presets, web_exporter

__all__ = [
    "cloners",
    "effectors",
    "generators",
    "ng_utils",
    "text_presets",
    "web_exporter",
    "register",
    "unregister",
]


def register() -> None:
    """Ordem importa: cloners primeiro (define props/árvore), effectors depois."""
    cloners.register()
    effectors.register()
    generators.register()
    text_presets.register()
    web_exporter.register()


def unregister() -> None:
    """Desfaz na ordem inversa; cada módulo é idempotente e só remove o seu."""
    web_exporter.unregister()
    text_presets.unregister()
    generators.unregister()
    effectors.unregister()
    cloners.unregister()
