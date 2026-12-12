/**
 * AnimationEngine — motor de Motion Design Theatre-like (sem dependências).
 *
 * Conceitos (inspirados no Theatre.js, implementação própria, licença livre para uso no produto):
 *  - Project: contêiner global de estado + serialização JSON.
 *  - Sheet: uma sequência animável (linha do tempo própria, com range In/Out).
 *  - TheatreSheetObject: objeto registrado que expõe propriedades tipadas
 *    (number / string / boolean / rgba / enum / compound), animáveis por keyframes.
 *
 * O loop de avaliação escreve diretamente nos alvos (objetos Three.js ou valores
 * arbitrários) resolvendo paths como "position.x" ou "material.color" — sem
 * re-renderização React. React observa apenas `sheet.revision` (useSyncExternalStore).
 */

export interface RgbaValue {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type AnimLeafValue = number | string | boolean | RgbaValue;
export type AnimValue = AnimLeafValue | { [key: string]: AnimValue };

export interface NumberSchema {
  kind: 'number';
  min?: number;
  max?: number;
  precision?: number;
  default?: number;
}
export interface StringSchema {
  kind: 'string';
  default?: string;
}
export interface BooleanSchema {
  kind: 'boolean';
  default?: boolean;
}
export interface RgbaSchema {
  kind: 'rgba';
  default?: RgbaValue;
}
export interface EnumSchema {
  kind: 'enum';
  values: readonly string[];
  default?: string;
}
export interface CompoundSchema<Shape extends Record<string, PropSchema> = Record<string, PropSchema>> {
  kind: 'compound';
  shape: Shape;
}

export type PropSchema =
  | NumberSchema
  | StringSchema
  | BooleanSchema
  | RgbaSchema
  | EnumSchema
  | CompoundSchema;

export type InferProp<S extends PropSchema> =
  S extends NumberSchema ? number
  : S extends StringSchema ? string
  : S extends BooleanSchema ? boolean
  : S extends RgbaSchema ? RgbaValue
  : S extends EnumSchema ? string
  : S extends CompoundSchema<infer Shape> ? { [K in keyof Shape]: InferProp<Shape[K]> }
  : AnimValue;

export type InferProps<S extends Record<string, PropSchema>> = {
  [K in keyof S]: InferProp<S[K]>;
};

export const types = {
  number(opts: { min?: number; max?: number; precision?: number; default?: number } = {}): NumberSchema {
    return { kind: 'number', ...opts };
  },
  string(opts: { default?: string } = {}): StringSchema {
    return { kind: 'string', ...opts };
  },
  boolean(opts: { default?: boolean } = {}): BooleanSchema {
    return { kind: 'boolean', ...opts };
  },
  rgba(opts: { default?: RgbaValue } = {}): RgbaSchema {
    return { kind: 'rgba', ...opts };
  },
  enum(values: readonly string[], opts: { default?: string } = {}): EnumSchema {
    return { kind: 'enum', values: [...values], default: opts.default ?? values[0] };
  },
  compound<Shape extends Record<string, PropSchema>>(shape: Shape): CompoundSchema<Shape> {
    return { kind: 'compound', shape };
  },
} as const;

/* ------------------------------------------------------------------ */
/* Easing / Bézier                                                     */
/* ------------------------------------------------------------------ */

export type EasingName =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'smooth'
  | 'elastic'
  | 'bounce'
  | 'step';

export interface BezierHandles {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type Easing =
  | ({ kind: 'bezier' } & BezierHandles)
  | { kind: 'preset'; name: EasingName };

export const EASING_PRESETS: Record<EasingName, { label: string; bezier?: BezierHandles }> = {
  linear: { label: 'Linear', bezier: { x1: 0, y1: 0, x2: 1, y2: 1 } },
  easeIn: { label: 'Ease In', bezier: { x1: 0.42, y1: 0, x2: 1, y2: 1 } },
  easeOut: { label: 'Ease Out', bezier: { x1: 0, y1: 0, x2: 0.58, y2: 1 } },
  easeInOut: { label: 'Ease In/Out', bezier: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  smooth: { label: 'Smooth (F9)', bezier: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 } },
  elastic: { label: 'Elastic' },
  bounce: { label: 'Bounce' },
  step: { label: 'Step' },
};

export const EASING_ORDER: EasingName[] = [
  'linear', 'easeIn', 'easeOut', 'easeInOut', 'smooth', 'elastic', 'bounce', 'step',
];

export function easingFromPreset(name: EasingName): Easing {
  const preset = EASING_PRESETS[name];
  if (preset.bezier) return { kind: 'bezier', ...preset.bezier };
  return { kind: 'preset', name };
}

function cubicBezierComponent(t: number, p1: number, p2: number): number {
  const c = 3 * p1;
  const b = 3 * (p2 - p1) - c;
  const a = 1 - c - b;
  return ((a * t + b) * t + c) * t;
}

function cubicBezierDerivative(t: number, p1: number, p2: number): number {
  const c = 3 * p1;
  const b = 3 * (p2 - p1) - c;
  const a = 1 - c - b;
  return (3 * a * t + 2 * b) * t + c;
}

/** Avalia cubic-bezier(x1,y1,x2,y2) para um x normalizado (Newton + bisseção). */
export function bezierEasingValue(h: BezierHandles, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = cubicBezierComponent(t, h.x1, h.x2) - x;
    if (Math.abs(err) < 1e-6) return cubicBezierComponent(t, h.y1, h.y2);
    const deriv = cubicBezierDerivative(t, h.x1, h.x2);
    if (Math.abs(deriv) < 1e-6) break;
    t -= err / deriv;
  }
  let lo = 0;
  let hi = 1;
  t = x;
  for (let i = 0; i < 40; i++) {
    const v = cubicBezierComponent(t, h.x1, h.x2);
    if (Math.abs(v - x) < 1e-7) break;
    if (v < x) lo = t; else hi = t;
    t = (lo + hi) / 2;
  }
  return cubicBezierComponent(t, h.y1, h.y2);
}

function elasticEasing(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
}

function bounceEasing(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}

export function applyEasing(easing: Easing, t: number): number {
  if (easing.kind === 'bezier') return bezierEasingValue(easing, t);
  switch (easing.name) {
    case 'linear': return t;
    case 'elastic': return elasticEasing(t);
    case 'bounce': return bounceEasing(t);
    case 'step': return t >= 1 ? 1 : 0;
    default: {
      const preset = EASING_PRESETS[easing.name];
      return preset.bezier ? bezierEasingValue(preset.bezier, t) : t;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Keyframes / tracks                                                  */
/* ------------------------------------------------------------------ */

export interface Keyframe {
  id: string;
  /** Posição na sequência, em segundos. */
  position: number;
  value: AnimLeafValue;
  /** Easing do segmento que SAI deste keyframe. */
  easing: Easing;
}

export interface SerializedKeyframe extends Keyframe {}

export interface TrackInfo {
  /** Path foliar completo, ex.: "position.x". */
  path: string;
  schema: PropSchema;
  keyframes: Keyframe[];
}

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

const EPS = 1e-4;

export function isRgbaValue(v: unknown): v is RgbaValue {
  return (
    typeof v === 'object' && v !== null &&
    'r' in v && 'g' in v && 'b' in v &&
    typeof (v as RgbaValue).r === 'number'
  );
}

export function clampNumberSchema(v: number, schema: NumberSchema): number {
  let out = Number.isFinite(v) ? v : (schema.default ?? 0);
  if (schema.min !== undefined) out = Math.max(schema.min, out);
  if (schema.max !== undefined) out = Math.min(schema.max, out);
  return out;
}

export function defaultLeafValue(schema: PropSchema): AnimLeafValue {
  switch (schema.kind) {
    case 'number': return schema.default ?? 0;
    case 'string': return schema.default ?? '';
    case 'boolean': return schema.default ?? false;
    case 'rgba': return schema.default ? { ...schema.default } : { r: 1, g: 1, b: 1, a: 1 };
    case 'enum': return schema.default ?? schema.values[0] ?? '';
    case 'compound': return 0;
  }
}

/** Achata um schema em folhas: path ("position.x") → schema foliar. */
export function flattenSchema(
  schema: Record<string, PropSchema>,
  prefix = '',
  out = new Map<string, PropSchema>(),
): Map<string, PropSchema> {
  for (const [key, prop] of Object.entries(schema)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (prop.kind === 'compound') flattenSchema(prop.shape, path, out);
    else out.set(path, prop);
  }
  return out;
}

export function isLeafPath(schema: Record<string, PropSchema>, path: string): boolean {
  return flattenSchema(schema).has(path);
}

function schemaAtPath(schema: Record<string, PropSchema>, path: string): PropSchema | undefined {
  const parts = path.split('.');
  let current: Record<string, PropSchema> = schema;
  for (let i = 0; i < parts.length; i++) {
    const prop = current[parts[i]];
    if (!prop) return undefined;
    if (i === parts.length - 1) return prop;
    if (prop.kind !== 'compound') return undefined;
    current = prop.shape;
  }
  return undefined;
}

function interpolateLeaf(a: AnimLeafValue, b: AnimLeafValue, t: number, schema: PropSchema): AnimLeafValue {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (isRgbaValue(a) && isRgbaValue(b)) {
    return {
      r: a.r + (b.r - a.r) * t,
      g: a.g + (b.g - a.g) * t,
      b: a.b + (b.b - a.b) * t,
      a: a.a + (b.a - a.a) * t,
    };
  }
  void schema;
  return t >= 1 ? b : a;
}

function cloneLeaf(v: AnimLeafValue): AnimLeafValue {
  return isRgbaValue(v) ? { ...v } : v;
}

/* ------------------------------------------------------------------ */
/* Leitura/escrita em alvos (Three.js ou objetos simples)              */
/* ------------------------------------------------------------------ */

export function readValueAtPath(target: unknown, path: string): AnimLeafValue | undefined {
  let node: unknown = target;
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  if (isRgbaValue(node)) return { r: node.r, g: node.g, b: node.b, a: node.a ?? 1 };
  if (typeof node === 'number' || typeof node === 'string' || typeof node === 'boolean') return node;
  if (node && typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    if (typeof rec.r === 'number' && typeof rec.g === 'number' && typeof rec.b === 'number') {
      return { r: rec.r, g: rec.g, b: rec.b, a: typeof rec.a === 'number' ? rec.a : 1 };
    }
  }
  return undefined;
}

export function writeValueAtPath(target: unknown, path: string, value: AnimLeafValue): boolean {
  if (target === null || typeof target !== 'object') return false;
  const parts = path.split('.');
  let node = target as Record<string, unknown>;
  for (let i = 0; i < parts.length - 1; i++) {
    const next = node[parts[i]];
    if (next === null || typeof next !== 'object') return false;
    node = next as Record<string, unknown>;
  }
  const key = parts[parts.length - 1];
  const leaf: unknown = node[key];

  if (isRgbaValue(value) && leaf !== null && typeof leaf === 'object') {
    const rec = leaf as Record<string, unknown> & { setRGB?: (r: number, g: number, b: number) => void };
    if (typeof rec.setRGB === 'function') {
      rec.setRGB(value.r, value.g, value.b);
      if ('a' in rec && typeof rec.a === 'number') rec.a = value.a;
      return true;
    }
    rec.r = value.r;
    rec.g = value.g;
    rec.b = value.b;
    if ('a' in rec) rec.a = value.a;
    return true;
  }

  if (
    leaf !== null && typeof leaf === 'object' &&
    value !== null && typeof value === 'object' && !isRgbaValue(value) &&
    'x' in value && 'y' in value
  ) {
    const rec = leaf as Record<string, unknown>;
    const v = value as unknown as Record<string, number>;
    if (typeof rec.x === 'number') rec.x = v.x;
    if (typeof rec.y === 'number') rec.y = v.y;
    if (typeof rec.z === 'number' && typeof v.z === 'number') rec.z = v.z;
    return true;
  }

  node[key] = value;
  return true;
}

function flattenValuesTree(
  schema: Record<string, PropSchema>,
  values: AnimValue | undefined,
  prefix: string,
  out: Map<string, AnimLeafValue>,
): void {
  for (const [key, prop] of Object.entries(schema)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const raw = values && typeof values === 'object' && !isRgbaValue(values)
      ? (values as Record<string, AnimValue>)[key]
      : undefined;
    if (prop.kind === 'compound') {
      flattenValuesTree(prop.shape, raw as AnimValue | undefined, path, out);
    } else if (raw !== undefined) {
      out.set(path, cloneLeaf(raw as AnimLeafValue));
    }
  }
}

function valuesTreeFromLeaves(
  schema: Record<string, PropSchema>,
  leaves: Map<string, AnimLeafValue>,
  prefix = '',
): Record<string, AnimValue> {
  const out: Record<string, AnimValue> = {};
  for (const [key, prop] of Object.entries(schema)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (prop.kind === 'compound') {
      out[key] = valuesTreeFromLeaves(prop.shape, leaves, path);
    } else {
      const v = leaves.get(path);
      out[key] = v !== undefined ? cloneLeaf(v) : defaultLeafValue(prop);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Serialização                                                        */
/* ------------------------------------------------------------------ */

export interface SerializedSheetObject {
  schema: Record<string, PropSchema>;
  props: Record<string, AnimValue>;
  tracks: Record<string, SerializedKeyframe[]>;
}

export interface SerializedSheet {
  sequence: { length: number; fps: number; rangeStart: number; rangeEnd: number };
  objects: Record<string, SerializedSheetObject>;
}

export interface ProjectState {
  id: string;
  version: 1;
  sheets: Record<string, SerializedSheet>;
}

/* ------------------------------------------------------------------ */
/* SheetObject                                                         */
/* ------------------------------------------------------------------ */

export interface SheetObjectOptions<S extends Record<string, PropSchema>> {
  props?: InferProps<S>;
  target?: unknown;
}

export class TheatreSheetObject<S extends Record<string, PropSchema> = Record<string, PropSchema>> {
  readonly name: string;
  readonly schema: S;
  private sheetRef: TheatreSheet;
  private leaves = new Map<string, AnimLeafValue>();
  private trackMap = new Map<string, Keyframe[]>();
  private targetRef: unknown;
  readonly props: InferProps<S>;

  constructor(
    sheet: TheatreSheet,
    name: string,
    schema: S,
    options: SheetObjectOptions<S> = {},
  ) {
    this.sheetRef = sheet;
    this.name = name;
    this.schema = schema;
    this.targetRef = options.target;

    const flats = flattenSchema(schema);
    const fromProps = new Map<string, AnimLeafValue>();
    if (options.props) flattenValuesTree(schema, options.props as AnimValue, '', fromProps);

    for (const [path, leafSchema] of flats) {
      let initial: AnimLeafValue | undefined = fromProps.get(path);
      if (initial === undefined && this.targetRef !== undefined) {
        initial = readValueAtPath(this.targetRef, path);
        if (initial !== undefined && leafSchema.kind === 'number') {
          initial = clampNumberSchema(initial as number, leafSchema);
        }
      }
      this.leaves.set(path, initial !== undefined ? cloneLeaf(initial) : defaultLeafValue(leafSchema));
    }

    this.props = this.buildPropsProxy(schema, '') as InferProps<S>;
  }

  /* Proxy tipado estilo Theatre: obj.props.position.x = 1 */
  private buildPropsProxy(schemaNode: Record<string, PropSchema>, prefix: string): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, prop] of Object.entries(schemaNode)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (prop.kind === 'compound') {
        out[key] = this.buildPropsProxy(prop.shape, path);
      } else {
        Object.defineProperty(out, key, {
          enumerable: true,
          get: () => this.leaves.get(path),
          set: (v: AnimLeafValue) => this.set(path, v as never),
        });
      }
    }
    return out;
  }

  getTarget(): unknown {
    return this.targetRef;
  }

  bindTarget(target: unknown): void {
    this.targetRef = target;
    /* Re-lê os valores atuais do novo alvo quando ainda não há tracks. */
    if (this.trackMap.size === 0) {
      for (const [path, leafSchema] of flattenSchema(this.schema)) {
        const read = readValueAtPath(target, path);
        if (read !== undefined) {
          this.leaves.set(path, leafSchema.kind === 'number' ? clampNumberSchema(read as number, leafSchema) : cloneLeaf(read));
        }
      }
    }
    this.applyToTarget();
  }

  get<P extends string>(path: P): AnimValue | undefined {
    const schema = schemaAtPath(this.schema, path);
    if (!schema) return undefined;
    if (schema.kind === 'compound') {
      let node: AnimValue = valuesTreeFromLeaves(this.schema, this.leaves) as AnimValue;
      for (const part of path.split('.')) {
        if (node === null || typeof node !== 'object' || isRgbaValue(node)) return undefined;
        node = (node as Record<string, AnimValue>)[part];
      }
      return node;
    }
    const v = this.leaves.get(path);
    return v !== undefined ? cloneLeaf(v) : undefined;
  }

  snapshot(): InferProps<S> {
    return valuesTreeFromLeaves(this.schema, this.leaves) as InferProps<S>;
  }

  set<P extends string>(path: P, value: AnimValue): void {
    const schema = schemaAtPath(this.schema, path);
    if (!schema) return;
    if (schema.kind === 'compound') {
      const lastKey = path.split('.').pop() as string;
      const flat = new Map<string, AnimLeafValue>();
      flattenValuesTree({ [lastKey]: schema }, { [lastKey]: value }, '', flat);
      for (const [sub, v] of flat) {
        const fullPath = `${path}.${sub.slice(lastKey.length + 1)}`;
        this.setLeaf(fullPath, v, schemaAtPath(this.schema, fullPath));
      }
      return;
    }
    this.setLeaf(path, value as AnimLeafValue, schema);
  }

  private setLeaf(path: string, value: AnimLeafValue, schema: PropSchema | undefined): void {
    let v = cloneLeaf(value);
    if (schema?.kind === 'number' && typeof v === 'number') v = clampNumberSchema(v, schema);
    if (schema?.kind === 'rgba' && isRgbaValue(v)) {
      v = {
        r: Math.min(1, Math.max(0, v.r)),
        g: Math.min(1, Math.max(0, v.g)),
        b: Math.min(1, Math.max(0, v.b)),
        a: Math.min(1, Math.max(0, v.a ?? 1)),
      };
    }
    this.leaves.set(path, v);
    if (this.sheetRef.autoKey) {
      this.upsertKeyframe(path, this.sheetRef.position, v);
    }
    if (this.targetRef !== undefined) writeValueAtPath(this.targetRef, path, v);
    this.sheetRef.notify(false);
  }

  /* ---- Keyframes ---- */

  upsertKeyframe(path: string, position: number, value?: AnimLeafValue, easing?: Easing): Keyframe {
    const leafSchema = schemaAtPath(this.schema, path);
    if (!leafSchema || leafSchema.kind === 'compound') {
      throw new Error(`Path "${path}" não é uma propriedade foliar de "${this.name}".`);
    }
    const pos = Math.max(0, position);
    const val = value !== undefined ? cloneLeaf(value) : cloneLeaf(this.leaves.get(path) ?? defaultLeafValue(leafSchema));
    const track = this.trackMap.get(path) ?? [];
    const existing = track.find((k) => Math.abs(k.position - pos) < EPS);
    if (existing) {
      existing.value = val;
      if (easing) existing.easing = easing;
      this.trackMap.set(path, track);
      this.sheetRef.notify(false);
      return existing;
    }
    const prev = [...track].filter((k) => k.position < pos).sort((a, b) => b.position - a.position)[0];
    const kf: Keyframe = {
      id: nextId('kf'),
      position: pos,
      value: val,
      easing: easing ?? prev?.easing ?? easingFromPreset('linear'),
    };
    track.push(kf);
    track.sort((a, b) => a.position - b.position);
    this.trackMap.set(path, track);
    this.sheetRef.notify(false);
    return kf;
  }

  removeKeyframe(keyframeId: string): boolean {
    for (const [path, track] of this.trackMap) {
      const idx = track.findIndex((k) => k.id === keyframeId);
      if (idx >= 0) {
        track.splice(idx, 1);
        if (track.length === 0) this.trackMap.delete(path);
        this.sheetRef.notify(false);
        return true;
      }
    }
    return false;
  }

  removeKeyframeAt(path: string, position: number): boolean {
    const track = this.trackMap.get(path);
    if (!track) return false;
    const idx = track.findIndex((k) => Math.abs(k.position - position) < EPS);
    if (idx < 0) return false;
    const [removed] = track.splice(idx, 1);
    if (track.length === 0) this.trackMap.delete(path);
    void removed;
    this.sheetRef.notify(false);
    return true;
  }

  toggleKeyframe(path: string, position: number): boolean {
    if (this.hasKeyframeAt(path, position)) {
      this.removeKeyframeAt(path, position);
      return false;
    }
    this.upsertKeyframe(path, position);
    return true;
  }

  hasKeyframeAt(path: string, position: number): boolean {
    const track = this.trackMap.get(path);
    return !!track?.some((k) => Math.abs(k.position - position) < EPS);
  }

  keyframeAt(path: string, position: number): Keyframe | undefined {
    return this.trackMap.get(path)?.find((k) => Math.abs(k.position - position) < EPS);
  }

  setKeyframeEasing(keyframeId: string, easing: Easing): void {
    for (const track of this.trackMap.values()) {
      const kf = track.find((k) => k.id === keyframeId);
      if (kf) {
        kf.easing = easing;
        this.sheetRef.notify(true);
        return;
      }
    }
  }

  moveKeyframe(keyframeId: string, newPosition: number, newValue?: AnimLeafValue): void {
    for (const track of this.trackMap.values()) {
      const kf = track.find((k) => k.id === keyframeId);
      if (kf) {
        kf.position = Math.max(0, newPosition);
        if (newValue !== undefined) kf.value = cloneLeaf(newValue);
        track.sort((a, b) => a.position - b.position);
        this.sheetRef.notify(true);
        return;
      }
    }
  }

  getTrack(path: string): Keyframe[] {
    return [...(this.trackMap.get(path) ?? [])].sort((a, b) => a.position - b.position);
  }

  tracks(): TrackInfo[] {
    const out: TrackInfo[] = [];
    for (const [path, keyframes] of this.trackMap) {
      const schema = schemaAtPath(this.schema, path);
      if (schema) out.push({ path, schema, keyframes: [...keyframes].sort((a, b) => a.position - b.position) });
    }
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  /* ---- Avaliação ---- */

  valueAt(path: string, position: number): AnimLeafValue {
    const track = this.trackMap.get(path);
    const current = this.leaves.get(path);
    if (!track || track.length === 0) return current !== undefined ? cloneLeaf(current) : 0;
    const sorted = [...track].sort((a, b) => a.position - b.position);
    if (position <= sorted[0].position) return cloneLeaf(sorted[0].value);
    const last = sorted[sorted.length - 1];
    if (position >= last.position) return cloneLeaf(last.value);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (position >= a.position && position <= b.position) {
        const span = b.position - a.position;
        const u = span <= 0 ? 1 : (position - a.position) / span;
        const eased = applyEasing(a.easing, u);
        const schema = schemaAtPath(this.schema, path) as PropSchema;
        return interpolateLeaf(a.value, b.value, eased, schema);
      }
    }
    return cloneLeaf(last.value);
  }

  /** Avalia todas as tracks em `position` e escreve no alvo. Retorna true se algo mudou. */
  evaluateAt(position: number): boolean {
    let changed = false;
    for (const path of this.trackMap.keys()) {
      const v = this.valueAt(path, position);
      const prev = this.leaves.get(path);
      const same = isRgbaValue(v) && isRgbaValue(prev)
        ? v.r === prev.r && v.g === prev.g && v.b === prev.b && v.a === prev.a
        : v === prev;
      if (!same) changed = true;
      this.leaves.set(path, v);
      if (this.targetRef !== undefined) writeValueAtPath(this.targetRef, path, v);
    }
    return changed;
  }

  applyToTarget(): void {
    if (this.targetRef === undefined) return;
    for (const [path, v] of this.leaves) writeValueAtPath(this.targetRef, path, v);
  }

  serialize(): SerializedSheetObject {
    const tracks: Record<string, SerializedKeyframe[]> = {};
    for (const [path, kfs] of this.trackMap) {
      tracks[path] = kfs.map((k) => ({
        id: k.id,
        position: k.position,
        value: cloneLeaf(k.value),
        easing: { ...k.easing },
      }));
    }
    return {
      schema: this.schema as Record<string, PropSchema>,
      props: this.snapshot() as Record<string, AnimValue>,
      tracks,
    };
  }

  restoreTracks(tracks: Record<string, SerializedKeyframe[]>): void {
    this.trackMap.clear();
    for (const [path, kfs] of Object.entries(tracks)) {
      this.trackMap.set(path, kfs.map((k) => ({
        id: k.id,
        position: k.position,
        value: cloneLeaf(k.value),
        easing: { ...k.easing } as Easing,
      })));
    }
  }
}

/* ------------------------------------------------------------------ */
/* Sheet                                                               */
/* ------------------------------------------------------------------ */

export interface SequenceOptions {
  length?: number;
  fps?: number;
}

export class TheatreSheet {
  readonly name: string;
  length: number;
  fps: number;
  rangeStart = 0;
  rangeEnd: number;
  position = 0;
  playing = false;
  loop = true;
  autoKey = false;
  revision = 0;

  private objectsMap = new Map<string, TheatreSheetObject>();
  private listeners = new Set<() => void>();

  constructor(name: string, options: SequenceOptions = {}) {
    this.name = name;
    this.length = options.length ?? 10;
    this.fps = options.fps ?? 30;
    this.rangeEnd = this.length;
  }

  object<S extends Record<string, PropSchema>>(
    name: string,
    schema: S,
    options: SheetObjectOptions<S> = {},
  ): TheatreSheetObject<S> {
    const existing = this.objectsMap.get(name) as TheatreSheetObject<S> | undefined;
    if (existing) {
      if (options.target !== undefined && options.target !== existing.getTarget()) {
        existing.bindTarget(options.target);
      }
      return existing;
    }
    const created = new TheatreSheetObject<S>(this, name, schema, options);
    this.objectsMap.set(name, created as TheatreSheetObject);
    created.applyToTarget();
    this.notify(true);
    return created;
  }

  getObject(name: string): TheatreSheetObject | undefined {
    return this.objectsMap.get(name);
  }

  objects(): TheatreSheetObject[] {
    return [...this.objectsMap.values()];
  }

  removeObject(name: string): boolean {
    const removed = this.objectsMap.delete(name);
    if (removed) this.notify(true);
    return removed;
  }

  setRange(start: number, end: number): void {
    this.rangeStart = Math.max(0, Math.min(start, end));
    this.rangeEnd = Math.max(this.rangeStart, end);
    if (this.position < this.rangeStart) this.position = this.rangeStart;
    if (this.position > this.rangeEnd) this.position = this.rangeEnd;
    this.evaluate();
    this.notify(true);
  }

  seek(position: number): void {
    this.position = Math.max(0, position);
    this.evaluate();
    this.notify(true);
  }

  play(): void {
    this.playing = true;
    this.notify(true);
  }

  pause(): void {
    this.playing = false;
    this.notify(true);
  }

  /** Avança o playhead (dt em segundos). Chamado por rAF na camada React. */
  advance(dt: number): void {
    if (!this.playing) return;
    let next = this.position + Math.max(0, dt);
    if (next > this.rangeEnd) {
      if (this.loop) {
        const span = this.rangeEnd - this.rangeStart;
        next = span > 0 ? this.rangeStart + ((next - this.rangeStart) % span) : this.rangeStart;
      } else {
        next = this.rangeEnd;
        this.playing = false;
      }
    }
    this.position = next;
    const changed = this.evaluate();
    if (changed || !this.playing) this.notify(true);
  }

  evaluate(): boolean {
    let changed = false;
    for (const obj of this.objectsMap.values()) {
      if (obj.evaluateAt(this.position)) changed = true;
    }
    return changed;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** @internal chamado pelos SheetObjects */
  notify(_force: boolean): void {
    this.revision += 1;
    for (const fn of this.listeners) fn();
  }

  serialize(): SerializedSheet {
    const objects: Record<string, SerializedSheetObject> = {};
    for (const [name, obj] of this.objectsMap) objects[name] = obj.serialize();
    return {
      sequence: { length: this.length, fps: this.fps, rangeStart: this.rangeStart, rangeEnd: this.rangeEnd },
      objects,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Project                                                             */
/* ------------------------------------------------------------------ */

export type TargetBinder = (sheet: TheatreSheet, object: TheatreSheetObject) => unknown;

export class TheatreProject {
  readonly id: string;
  private sheetsMap = new Map<string, TheatreSheet>();

  constructor(id = 'nexus-actions-project') {
    this.id = id;
  }

  sheet(name: string, options: SequenceOptions = {}): TheatreSheet {
    const existing = this.sheetsMap.get(name);
    if (existing) return existing;
    const created = new TheatreSheet(name, options);
    this.sheetsMap.set(name, created);
    return created;
  }

  getSheet(name: string): TheatreSheet | undefined {
    return this.sheetsMap.get(name);
  }

  sheets(): TheatreSheet[] {
    return [...this.sheetsMap.values()];
  }

  serialize(): ProjectState {
    const sheets: Record<string, SerializedSheet> = {};
    for (const [name, sheet] of this.sheetsMap) sheets[name] = sheet.serialize();
    return { id: this.id, version: 1, sheets };
  }

  toJSON(): string {
    return JSON.stringify(this.serialize(), null, 2);
  }

  static fromJSON(json: string, binder?: TargetBinder): TheatreProject {
    const state = JSON.parse(json) as ProjectState;
    return TheatreProject.deserialize(state, binder);
  }

  static deserialize(state: ProjectState, binder?: TargetBinder): TheatreProject {
    const project = new TheatreProject(state.id);
    for (const [sheetName, sheetState] of Object.entries(state.sheets)) {
      const sheet = project.sheet(sheetName, {
        length: sheetState.sequence.length,
        fps: sheetState.sequence.fps,
      });
      sheet.rangeStart = sheetState.sequence.rangeStart;
      sheet.rangeEnd = sheetState.sequence.rangeEnd;
      for (const [objName, objState] of Object.entries(sheetState.objects)) {
        const handle = sheet.object(
          objName,
          objState.schema,
          { props: objState.props as never },
        );
        handle.restoreTracks(objState.tracks);
        const target = binder?.(sheet, handle);
        if (target !== undefined) handle.bindTarget(target);
        handle.applyToTarget();
      }
      sheet.evaluate();
    }
    return project;
  }
}

/* ------------------------------------------------------------------ */
/* Utilidades de tempo                                                 */
/* ------------------------------------------------------------------ */

export function secToFrame(sec: number, fps: number): number {
  return Math.round(sec * fps);
}

export function frameToSec(frame: number, fps: number): number {
  return fps > 0 ? frame / fps : 0;
}

/** Formata segundos como "MM:SS:FF" (minutos:segundos:frames) respeitando o fps da sequência. */
export function formatTimecode(sec: number, fps: number): string {
  const totalFrames = Math.max(0, Math.round(sec * fps));
  const frames = totalFrames % fps;
  const totalSeconds = Math.floor(totalFrames / fps);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(minutes)}:${pad(seconds)}:${pad(frames)}`;
}

export { flattenSchema as flattenSchemaForInspector };
