import type { MotionObjectNode, ObjectEvent, ObjectState } from '../types/studio';

export interface ActiveStateTransition {
  objectId: string;
  from: ObjectState;
  to: ObjectState;
  elapsed: number;
  duration: number;
  easing: 'linear' | 'easeInOut' | 'elastic';
}

function easeValue(t: number, easing: 'linear' | 'easeInOut' | 'elastic'): number {
  const x = Math.max(0, Math.min(1, t));
  if (easing === 'linear') return x;
  if (easing === 'elastic') {
    if (x === 0 || x === 1) return x;
    return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  }
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export class InteractiveEventsRuntime {
  private transitions = new Map<string, ActiveStateTransition>();
  private continuousSpins = new Map<string, { axis: [number, number, number]; speed: number; angle: number }>();
  private floatLoops = new Map<string, { speed: number; amplitude: number; elapsed: number }>();

  public clear(): void {
    this.transitions.clear();
    this.continuousSpins.clear();
    this.floatLoops.clear();
  }

  public triggerStartEvents(
    objects: MotionObjectNode[],
    callbacks?: { onPlayTimeline?: () => void; onSwitchCamera?: (cameraId: string) => void },
  ): void {
    for (const obj of objects) {
      const startEvents = (obj.events ?? []).filter((e) => e.trigger === 'onStart');
      for (const ev of startEvents) {
        this.executeEvent(obj, ev, callbacks);
      }
    }
  }

  public triggerObjectEvent(
    obj: MotionObjectNode,
    trigger: ObjectEvent['trigger'],
    key?: string,
    callbacks?: { onPlayTimeline?: () => void; onSwitchCamera?: (cameraId: string) => void },
  ): boolean {
    const matched = (obj.events ?? []).filter(
      (e) => e.trigger === trigger && (!e.key || !key || e.key.toLowerCase() === key.toLowerCase()),
    );
    if (matched.length === 0) return false;
    for (const ev of matched) {
      this.executeEvent(obj, ev, callbacks);
    }
    return true;
  }

  private executeEvent(
    obj: MotionObjectNode,
    ev: ObjectEvent,
    callbacks?: { onPlayTimeline?: () => void; onSwitchCamera?: (cameraId: string) => void },
  ): void {
    if (ev.action === 'playTimeline') {
      callbacks?.onPlayTimeline?.();
      return;
    }
    if (ev.action === 'switchCamera' && ev.targetCameraId) {
      callbacks?.onSwitchCamera?.(ev.targetCameraId);
      return;
    }
    if (ev.action === 'continuousRotate') {
      this.continuousSpins.set(obj.id, {
        axis: ev.spinAxis ?? [0, 1, 0],
        speed: ev.speed ?? 45,
        angle: 0,
      });
      return;
    }
    if (ev.action === 'floatLoop') {
      this.floatLoops.set(obj.id, {
        speed: ev.speed ?? 1.5,
        amplitude: 0.14,
        elapsed: 0,
      });
      return;
    }
    if (ev.action === 'transitionState' && ev.targetStateId) {
      const targetState = (obj.states ?? []).find((s) => s.id === ev.targetStateId);
      if (!targetState) return;
      const from: ObjectState = {
        id: '__current__',
        name: 'Current',
        position: [...obj.position] as [number, number, number],
        rotation: [...obj.rotation] as [number, number, number],
        scale: [...obj.scale] as [number, number, number],
        color: obj.material.color,
      };
      this.transitions.set(obj.id, {
        objectId: obj.id,
        from,
        to: targetState,
        elapsed: 0,
        duration: Math.max(0.05, ev.duration ?? 0.55),
        easing: ev.easing ?? 'easeInOut',
      });
    }
  }

  public step(
    dt: number,
  ): Map<string, { position?: [number, number, number]; rotation?: [number, number, number]; scale?: [number, number, number] }> {
    const out = new Map<
      string,
      { position?: [number, number, number]; rotation?: [number, number, number]; scale?: [number, number, number] }
    >();

    for (const [objId, tr] of this.transitions.entries()) {
      tr.elapsed += dt;
      const raw = Math.min(1, tr.elapsed / tr.duration);
      const k = easeValue(raw, tr.easing);
      out.set(objId, {
        position: [
          tr.from.position[0] + (tr.to.position[0] - tr.from.position[0]) * k,
          tr.from.position[1] + (tr.to.position[1] - tr.from.position[1]) * k,
          tr.from.position[2] + (tr.to.position[2] - tr.from.position[2]) * k,
        ],
        rotation: [
          tr.from.rotation[0] + (tr.to.rotation[0] - tr.from.rotation[0]) * k,
          tr.from.rotation[1] + (tr.to.rotation[1] - tr.from.rotation[1]) * k,
          tr.from.rotation[2] + (tr.to.rotation[2] - tr.from.rotation[2]) * k,
        ],
        scale: [
          tr.from.scale[0] + (tr.to.scale[0] - tr.from.scale[0]) * k,
          tr.from.scale[1] + (tr.to.scale[1] - tr.from.scale[1]) * k,
          tr.from.scale[2] + (tr.to.scale[2] - tr.from.scale[2]) * k,
        ],
      });
      if (raw >= 1) this.transitions.delete(objId);
    }

    for (const [objId, spin] of this.continuousSpins.entries()) {
      spin.angle += spin.speed * dt;
      const prev = out.get(objId) ?? {};
      out.set(objId, {
        ...prev,
        rotation: [
          spin.axis[0] * spin.angle,
          spin.axis[1] * spin.angle,
          spin.axis[2] * spin.angle,
        ],
      });
    }

    for (const [objId, fl] of this.floatLoops.entries()) {
      fl.elapsed += dt;
      const prev = out.get(objId) ?? {};
      const dy = Math.sin(fl.elapsed * fl.speed * Math.PI * 2) * fl.amplitude;
      if (prev.position) {
        prev.position[1] += dy;
      } else {
        out.set(objId, { ...prev, position: [0, dy, 0] });
      }
    }

    return out;
  }
}

export const sharedInteractiveRuntime = new InteractiveEventsRuntime();
