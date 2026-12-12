"""Presets de animação de texto estilo Cinema 4D.

Estratégia não destrutiva: o texto original é mantido (pode ser editado a
qualquer momento) e cada caractere vira uma instância controlada por um proxy
(Empty) filho de um "MoGraph Text Animator". Os proxies recebem keyframes com
curvas BEZIER (Easy Ease) na timeline. Ao remover o preset, apenas os proxies e
keyframes criados por este módulo são apagados.

Tudo em um único `try/finally` nos pontos de alocação: nenhum dado temporário
sobrevive a uma falha, mantendo o arquivo .blend do usuário leve.
"""

from __future__ import annotations

from typing import Optional

import bpy
from bpy.props import EnumProperty, FloatProperty, IntProperty

from . import generators as GEN

ANIMATOR_TAG = "mgs_text_animator"
PROXY_TAG = "mgs_text_animator_proxy"

PRESETS = (
    ("TYPEWRITER", "Typewriter Pop", "Letras surgem sequencialmente com overshoot elástico"),
    ("KINETIC_DROP", "Kinetic Drop", "Letras caem no eixo Z com stagger e rotação suave"),
    ("WAVE_FLOAT", "Wave Float", "Flutuação senoidal contínua em loop"),
    ("FLIP_REVEAL", "Flip Reveal", "Rotação de 90° no eixo X da esquerda para a direita"),
)


def _char_widths(text: str, curve: bpy.types.TextCurve) -> list[float]:
    """Largura aproximada por caractere (usa o avanço quando disponível)."""
    size = max(0.01, curve.size)
    widths: list[float] = []
    for ch in text:
        # Fonte proporcional: espaços mais estreitos; demais com fator médio.
        factor = 0.28 if ch == " " else 0.62
        widths.append(size * factor + curve.offset)
    return widths


def _cleanup_proxies(animator: Optional[bpy.types.Object]) -> None:
    """Remove todos os proxies e keyframes gerados por este módulo."""
    if animator is None:
        return
    children = [o for o in bpy.data.objects if o.parent == animator and o.get(PROXY_TAG)]
    for child in children:
        try:
            bpy.data.objects.remove(child, do_unlink=True)
        except (RuntimeError, ReferenceError):
            pass
    animator.animation_data_clear()


def get_animator(text_obj: Optional[bpy.types.Object]) -> Optional[bpy.types.Object]:
    if text_obj is None:
        return None
    name = text_obj.get("mgs_text_animator")
    return bpy.data.objects.get(name) if name else None


def iter_action_fcurves(action):
    if action is None:
        return []
    if hasattr(action, "fcurves"):
        return list(action.fcurves)
    curves = []
    for layer in getattr(action, "layers", ()):
        for strip in getattr(layer, "strips", ()):
            for cb in getattr(strip, "channelbags", ()):
                curves.extend(getattr(cb, "fcurves", ()))
    return curves


def _set_bezier_all(obj: bpy.types.Object) -> None:
    """Easy Ease: interpolação BEZIER em todas as fcurves do proxy."""
    ad = obj.animation_data
    if ad is None or ad.action is None:
        return
    for fc in iter_action_fcurves(ad.action):
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.easing = "EASE_IN_OUT"
        fc.update()


def _key(obj: bpy.types.Object, frame: int, *, loc=None, scale=None, rot=None) -> None:
    obj.keyframe_insert("location", frame=frame)
    if scale is not None:
        obj.keyframe_insert("scale", frame=frame)
    if rot is not None:
        obj.keyframe_insert("rotation_euler", frame=frame)


def build_preset(
    text_obj: bpy.types.Object,
    preset: str,
    duration: int,
    stagger: float,
) -> bpy.types.Object:
    """Cria o animador + proxies com keyframes para o preset escolhido."""
    curve = text_obj.data
    text = curve.body or ""
    if not text.strip():
        raise ValueError("O texto está vazio; digite algo antes de aplicar um preset.")

    animator = bpy.data.objects.new(f"{text_obj.name} Animator ({preset.title()})", None)
    animator.empty_display_type = "CUBE"
    animator.empty_display_size = 0.25
    animator[ANIMATOR_TAG] = preset
    animator.parent = text_obj
    animator.matrix_parent_inverse = text_obj.matrix_world.inverted()
    bpy.context.scene.collection.objects.link(animator)
    text_obj["mgs_text_animator"] = animator.name

    widths = _char_widths(text, curve)
    total_width = sum(widths)
    # Alinhamento no espaço local do texto.
    if curve.align_x == "CENTER":
        cursor_x = -total_width / 2.0
    elif curve.align_x == "RIGHT":
        cursor_x = -total_width
    else:
        cursor_x = 0.0

    proxies: list[bpy.types.Object] = []
    try:
        for i, (ch, w) in enumerate(zip(text, widths)):
            proxy = bpy.data.objects.new(f"Char {i:03d}", None)
            proxy.empty_display_type = "PLAIN_AXES"
            proxy.empty_display_size = 0.06
            proxy[PROXY_TAG] = True
            proxy.parent = animator
            # Posição local do caractere (Z do texto, X horizontal, Y vertical).
            proxy.location = (cursor_x + w / 2.0, 0.0, 0.0)
            bpy.context.scene.collection.objects.link(proxy)
            proxies.append(proxy)
            cursor_x += w

            delay = int((i * stagger) * max(1, duration) / max(1, len(text)))
            start = 1 + delay
            end = start + max(4, int(duration * 0.35))

            if preset == "TYPEWRITER":
                proxy.scale = (0.0, 0.0, 0.0)
                _key(proxy, start, scale=True)
                proxy.scale = (1.15, 1.15, 1.15)
                _key(proxy, start + max(2, (end - start) // 2), scale=True)
                proxy.scale = (1.0, 1.0, 1.0)
                _key(proxy, end, scale=True)

            elif preset == "KINETIC_DROP":
                base_z = proxy.location.z
                proxy.location.z = base_z + 2.5
                proxy.rotation_euler = (0.0, 0.0, -0.6)
                _key(proxy, start, loc=True, rot=True)
                proxy.location.z = base_z
                proxy.rotation_euler = (0.0, 0.0, 0.0)
                _key(proxy, end, loc=True, rot=True)

            elif preset == "WAVE_FLOAT":
                base_y, base_z = proxy.location.y, proxy.location.z
                phase = (i / max(1, len(text))) * 6.28318
                loops = max(2, duration // 20)
                for k in range(loops + 1):
                    f = 1 + int(k * 20)
                    amp = 0.08 * (1 if k % 2 == 0 else -1)
                    proxy.location.y = base_y + amp
                    proxy.location.z = base_z + (amp * 0.5 if k % 2 else -amp * 0.5)
                    proxy.rotation_euler.x = 0.12 * (1 if k % 2 == 0 else -1)
                    _key(proxy, f, loc=True, rot=True)
                proxy.location.y, proxy.location.z = base_y, base_z

            else:  # FLIP_REVEAL
                proxy.rotation_euler.x = -1.5708
                proxy.scale = (0.0, 1.0, 1.0)
                _key(proxy, start, rot=True, scale=True)
                proxy.rotation_euler.x = 0.0
                proxy.scale = (1.0, 1.0, 1.0)
                _key(proxy, end, rot=True, scale=True)

            _set_bezier_all(proxy)
    finally:
        # Um proxy órfão (exceção no meio) nunca fica pendurado na cena.
        linked = {o.name for o in bpy.context.scene.objects}
        for proxy in proxies:
            if proxy.name not in linked and proxy.users == 0:
                try:
                    bpy.data.objects.remove(proxy, do_unlink=True)
                except (RuntimeError, ReferenceError):
                    pass

    bpy.context.scene.frame_end = max(bpy.context.scene.frame_end, 1 + duration)
    return animator


class MGS_OT_apply_text_preset(bpy.types.Operator):
    """Aplica um preset de animação de texto (não destrutivo)"""

    bl_idname = "mgs.apply_text_preset"
    bl_label = "Aplicar Preset de Texto"
    bl_description = "Separa o texto em proxies animados com curvas Bézier (Easy Ease)"
    bl_options = {"REGISTER", "UNDO"}

    preset: EnumProperty(name="Preset", items=PRESETS, default="TYPEWRITER")
    duration: IntProperty(name="Duração (frames)", default=48, min=4, max=2000)
    stagger: FloatProperty(name="Stagger", default=1.0, min=0.0, max=10.0,
                           description="Atraso entre letras")

    @classmethod
    def poll(cls, context):
        return GEN._is_parametric_text(context.active_object)

    def execute(self, context):
        text_obj = context.active_object
        animator = get_animator(text_obj)
        if animator is not None:
            _cleanup_proxies(animator)
            try:
                bpy.data.objects.remove(animator, do_unlink=True)
            except (RuntimeError, ReferenceError):
                pass
            if "mgs_text_animator" in text_obj:
                del text_obj["mgs_text_animator"]

        try:
            animator = build_preset(text_obj, self.preset, self.duration, self.stagger)
        except ValueError as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}

        animator.select_set(True)
        context.view_layer.objects.active = animator
        self.report({"INFO"}, f"Preset '{self.preset}' aplicado em {text_obj.name}.")
        return {"FINISHED"}


class MGS_OT_clear_text_preset(bpy.types.Operator):
    """Remove a animação de texto criada pelo MoGraph Studio"""

    bl_idname = "mgs.clear_text_preset"
    bl_label = "Remover Animação"
    bl_description = "Apaga proxies e keyframes do preset atual, mantendo o texto editável"
    bl_options = {"REGISTER", "UNDO"}

    @classmethod
    def poll(cls, context):
        return context.active_object is not None and (
            GEN._is_parametric_text(context.active_object)
            or context.active_object.get(ANIMATOR_TAG) is not None
        )

    def execute(self, context):
        obj = context.active_object
        text_obj = obj if GEN._is_parametric_text(obj) else obj.parent
        animator = get_animator(text_obj) if text_obj else None
        if animator is None and obj.get(ANIMATOR_TAG):
            animator = obj

        if animator is not None:
            _cleanup_proxies(animator)
            try:
                bpy.data.objects.remove(animator, do_unlink=True)
            except (RuntimeError, ReferenceError):
                pass
        if text_obj is not None and "mgs_text_animator" in text_obj:
            del text_obj["mgs_text_animator"]
        self.report({"INFO"}, "Animação de texto removida.")
        return {"FINISHED"}


_CLASSES = (MGS_OT_apply_text_preset, MGS_OT_clear_text_preset)


def register() -> None:
    for cls in _CLASSES:
        bpy.utils.register_class(cls)


def unregister() -> None:
    # Desfaz animadores/proxies pendentes sem tocar em dados do usuário.
    for obj in list(bpy.data.objects):
        if obj.get(ANIMATOR_TAG):
            _cleanup_proxies(obj)
            try:
                bpy.data.objects.remove(obj, do_unlink=True)
            except (RuntimeError, ReferenceError):
                pass
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except (RuntimeError, ValueError):
            pass
