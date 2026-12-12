import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { VfxSettings } from '../types/studio';

export const DEFAULT_VFX_SETTINGS: VfxSettings = {
  enabled: false,
  bloomEnabled: true,
  bloomStrength: 0.42,
  bloomRadius: 0.55,
  bloomThreshold: 0.82,
  dofEnabled: false,
  dofFocus: 3.4,
  dofAperture: 0.00022,
  dofMaxBlur: 0.008,
  chromaticAberration: 0.0012,
  vignetteStrength: 0.22,
  filmGrain: 0.035,
};

const MographFilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uChromatic: { value: 0.0012 },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.035 },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uTime;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - vec2(0.5);
      vec2 off = dir * uChromatic;
      float r = texture2D(tDiffuse, clamp(vUv + off, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - off, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      float dist = length(dir);
      float vig = smoothstep(0.85, 0.25, dist * (0.85 + uVignette));
      col *= mix(1.0, vig, clamp(uVignette * 2.2, 0.0, 0.85));

      float grain = (rand(vUv + fract(uTime)) - 0.5) * uGrain;
      col += vec3(grain);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class MographVfxPass {
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bokehPass: BokehPass | null = null;
  private filmPass: ShaderPass | null = null;
  private activeCamera: THREE.Camera | null = null;
  private isSoftwareGl: boolean;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    isSoftwareGl = false,
  ) {
    this.isSoftwareGl = isSoftwareGl;
    this.activeCamera = camera;
    if (!this.isSoftwareGl) {
      this.initComposer(camera, Math.max(1, width), Math.max(1, height));
    }
  }

  private initComposer(camera: THREE.Camera, width: number, height: number): void {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      DEFAULT_VFX_SETTINGS.bloomStrength,
      DEFAULT_VFX_SETTINGS.bloomRadius,
      DEFAULT_VFX_SETTINGS.bloomThreshold,
    );
    this.composer.addPass(this.bloomPass);

    this.bokehPass = new BokehPass(this.scene, camera, {
      focus: DEFAULT_VFX_SETTINGS.dofFocus,
      aperture: DEFAULT_VFX_SETTINGS.dofAperture,
      maxblur: DEFAULT_VFX_SETTINGS.dofMaxBlur,
    });
    this.bokehPass.enabled = false;
    this.composer.addPass(this.bokehPass);

    this.filmPass = new ShaderPass(MographFilmShader);
    this.composer.addPass(this.filmPass);
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  }

  public updateSettings(settings: VfxSettings, timeSec = 0): void {
    if (this.bloomPass) {
      this.bloomPass.enabled = settings.enabled && settings.bloomEnabled;
      this.bloomPass.strength = settings.bloomStrength;
      this.bloomPass.radius = settings.bloomRadius;
      this.bloomPass.threshold = settings.bloomThreshold;
    }
    if (this.bokehPass) {
      this.bokehPass.enabled = settings.enabled && settings.dofEnabled;
      const uniforms = (this.bokehPass as unknown as { uniforms?: Record<string, { value: number }> }).uniforms;
      if (uniforms) {
        if (uniforms.focus) uniforms.focus.value = settings.dofFocus;
        if (uniforms.aperture) uniforms.aperture.value = settings.dofAperture;
        if (uniforms.maxblur) uniforms.maxblur.value = settings.dofMaxBlur;
      }
    }
    if (this.filmPass) {
      const hasFilm =
        settings.enabled &&
        (settings.chromaticAberration > 0.0001 ||
          settings.vignetteStrength > 0.01 ||
          settings.filmGrain > 0.001);
      this.filmPass.enabled = hasFilm;
      this.filmPass.uniforms.uChromatic.value = settings.chromaticAberration;
      this.filmPass.uniforms.uVignette.value = settings.vignetteStrength;
      this.filmPass.uniforms.uGrain.value = settings.filmGrain;
      this.filmPass.uniforms.uTime.value = timeSec;
    }
  }

  public render(camera: THREE.Camera, settings: VfxSettings, timeSec = 0): void {
    if (this.isSoftwareGl || !settings.enabled || !this.composer) {
      this.renderer.render(this.scene, camera);
      return;
    }
    if (this.activeCamera !== camera) {
      this.activeCamera = camera;
      if (this.renderPass) this.renderPass.camera = camera;
      if (this.bokehPass) this.bokehPass.camera = camera;
    }
    this.updateSettings(settings, timeSec);
    this.composer.render();
  }

  public dispose(): void {
    this.bloomPass?.dispose();
    this.bokehPass?.dispose();
    this.filmPass?.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.bokehPass = null;
    this.filmPass = null;
  }
}
