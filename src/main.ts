import { DebugOverlay } from './engine/debug/DebugOverlay';
import { runParityHarness } from './engine/debug/ParityHarness';
import { PerformanceMonitor } from './engine/debug/PerformanceMonitor';
import { GameLoop } from './engine/GameLoop';
import { GameState, type GamePhase } from './engine/GameState';
import { PipelineManager } from './engine/gpu/PipelineManager';
import { Renderer } from './engine/gpu/Renderer';
import { ShaderManager } from './engine/gpu/ShaderManager';
import { WebGPUDeviceManager, WebGPUUnavailableError } from './engine/gpu/WebGPUDeviceManager';
import { InputManager } from './engine/input/InputManager';
import { pickObject } from './engine/input/Picking';
import type { Camera } from './engine/scene/Camera';
import { loadLevel } from './engine/scene/LevelLoader';
import type { Scene } from './engine/scene/Scene';
import type { Vec3 } from './math/Vec3';
import { AudioCues } from './game/AudioCues';
import { traceBeam, type BeamResult } from './game/BeamSimulator';
import { HUD } from './game/HUD';
import { chamber01 } from './game/levels/chamber01';
import { PuzzleSystem } from './game/PuzzleSystem';
import { WinSequence } from './game/WinSequence';
import {
  HOTSPOT_LENGTH,
  MAX_DPR,
  NEAR_MISS_DISTANCE,
} from './math/constants';

interface DevHandle {
  renderer: Renderer;
  camera: Camera;
  scene: Scene;
  /** Last gameplay beam result (null when the level has no emitter). */
  beam: () => BeamResult | null;
  phase: () => GamePhase;
  /** Select + rotate by mirror index — DevTools-driven verification path. */
  rotateMirror: (mirrorIndex: number, steps: number) => void;
  restart: () => void;
}

declare global {
  interface Window {
    /** Dev/verification handle (selftest, DevTools checks). Not a public API. */
    mirrorforge?: DevHandle;
  }
}

const params = new URLSearchParams(window.location.search);

function showFailScreen(detail: string): void {
  const el = document.getElementById('fail');
  if (!el) return;
  el.hidden = false;
  el.replaceChildren();

  const card = document.createElement('div');
  card.className = 'fail-card';

  const title = document.createElement('h1');
  title.textContent = 'MirrorForge requires WebGPU';

  const why = document.createElement('p');
  why.textContent =
    'This demo renders with compute-shader ray tracing and needs a browser with WebGPU support.';

  const how = document.createElement('p');
  how.append('Known-good: ');
  const chrome = document.createElement('code');
  chrome.textContent = 'Chrome 113+';
  const edge = document.createElement('code');
  edge.textContent = 'Edge 113+';
  how.append(chrome, ' or ', edge, ' on desktop, with hardware acceleration enabled.');

  const detailEl = document.createElement('p');
  detailEl.className = 'fail-detail';
  detailEl.textContent = detail;

  card.append(title, why, how, detailEl);
  el.append(card);
}

async function runSelftest(renderer: Renderer, beam: () => BeamResult | null): Promise<void> {
  // Let the loop produce a healthy number of frames first.
  await new Promise((resolve) => setTimeout(resolve, 500));
  const checks: Array<[string, boolean]> = [];
  checks.push(['frames rendered', renderer.frameCount > 10]);
  let nonBlack = false;
  try {
    nonBlack = await renderer.readCenterPixelNonBlack();
  } catch {
    nonBlack = false;
  }
  checks.push(['center pixel non-black', nonBlack]);
  // Beam sim on the live level returns a result (PLAN.md §14).
  const beamResult = beam();
  checks.push(['beam sim returns segments', beamResult !== null && beamResult.segments.length > 0]);

  const pass = checks.every(([, ok]) => ok);
  const lines = checks.map(([name, ok]) => `${ok ? 'PASS' : 'FAIL'} ${name}`).join('\n');
  console.log(`[MirrorForge selftest]\n${lines}\n${pass ? 'SELFTEST PASS' : 'SELFTEST FAIL'}`);

  const banner = document.createElement('div');
  banner.className = 'selftest';
  banner.textContent = pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  document.getElementById('hud')?.appendChild(banner);
}

async function boot(): Promise<void> {
  const canvas = document.getElementById('gfx') as HTMLCanvasElement;

  if (params.has('nogpu')) {
    showFailScreen('WebGPU detection bypassed via the ?nogpu test flag.');
    return;
  }

  let dm: WebGPUDeviceManager;
  try {
    dm = await WebGPUDeviceManager.create(canvas, (info) => {
      if (info.reason !== 'destroyed') {
        showFailScreen(`GPU device lost: ${info.message}`);
      }
    });
  } catch (err) {
    if (err instanceof WebGPUUnavailableError) {
      showFailScreen(err.message);
      return;
    }
    throw err;
  }

  console.log(
    `[MirrorForge] adapter: ${dm.adapterName} | timestamp-query: ${dm.hasTimestampQuery}`,
  );

  const shaders = new ShaderManager(dm.device);
  const pipelines = await new PipelineManager().build(dm.device, shaders, dm.format);
  const renderer = new Renderer(dm, pipelines);
  const { scene, camera, emitter, game } = loadLevel(chamber01);

  // Procedural audio (decision log M8): lazy ctx on first gesture, no assets.
  const audio = new AudioCues();
  const onGesture = (): void => audio.ensure();
  window.addEventListener('pointerdown', onGesture);
  window.addEventListener('keydown', onGesture);

  // Near-miss feedback (§7): receiver flickers when the beam dies close by.
  const receiverPrim =
    game?.receiverIndex !== undefined ? scene.objects[game.receiverIndex].prim : null;
  const receiverMatIdx =
    game?.receiverIndex !== undefined ? scene.objects[game.receiverIndex].materialIdx : null;
  const receiverDarkEmissive =
    receiverMatIdx !== null ? scene.materials[receiverMatIdx].emissiveStrength : 0;
  let nearMiss = false;

  // Gameplay beam (PLAN.md §6.7): re-trace only on invalidation, never per frame.
  let lastBeam: BeamResult | null = null;
  const retraceBeam = (): void => {
    if (!emitter) return;
    lastBeam = traceBeam(scene, emitter, game?.rules.maxBeamBounces);

    // Hit hot-spot (§7): a fat glow stub along the terminal surface normal.
    let hotspot: { a: Vec3; b: Vec3 } | null = null;
    if (lastBeam.terminationReason === 'absorbed' && lastBeam.endNormal) {
      const end = lastBeam.segments[lastBeam.segments.length - 1].b;
      hotspot = {
        a: end.addScaled(lastBeam.endNormal, 0.005),
        b: end.addScaled(lastBeam.endNormal, 0.005 + HOTSPOT_LENGTH),
      };
    }
    scene.setBeam(lastBeam.segments, hotspot);

    // Near-miss: terminal point within 1 m of the receiver SURFACE (§7).
    const wasNearMiss = nearMiss;
    nearMiss = false;
    if (!lastBeam.hitReceiver && receiverPrim?.kind === 'sphere') {
      const end = lastBeam.segments[lastBeam.segments.length - 1].b;
      nearMiss = end.distanceTo(receiverPrim.center) - receiverPrim.radius < NEAR_MISS_DISTANCE;
    }
    if (wasNearMiss && !nearMiss && receiverMatIdx !== null) {
      scene.materials[receiverMatIdx].emissiveStrength = receiverDarkEmissive;
      scene.markDirty();
    }

    // Beam hum gain follows total beam length (§7) — event-driven, like the sim.
    let length = 0;
    for (const s of lastBeam.segments) length += s.b.distanceTo(s.a);
    audio.setBeamLength(length);
  };
  retraceBeam();

  // Game systems (PLAN.md §13 M6): FSM, win debounce, win presentation, HUD.
  const state = new GameState();
  const puzzle = new PuzzleSystem(game?.rules.winHoldMs);
  const winSeq = game ? new WinSequence(scene, camera, game) : null;
  let playStartedAt = performance.now();

  const beginPlay = (): void => {
    if (!state.transition('playing')) return;
    playStartedAt = performance.now();
    hud.showPlaying();
  };

  const restart = (): void => {
    if (state.phase === 'solved' && !state.transition('playing')) return;
    winSeq?.reset();
    puzzle.reset();
    scene.selectedMirror = null;
    scene.resetMirrors();
    retraceBeam();
    playStartedAt = performance.now();
    hud.showPlaying();
  };

  const hud = new HUD(document.getElementById('hud') as HTMLElement, {
    begin: beginPlay,
    restart,
  });
  state.transition('title');
  hud.showTitle();

  const rotateSelected = (steps: number): void => {
    if (state.phase !== 'playing') return;
    if (scene.selectedMirror === null) return;
    if (!scene.mirrors[scene.selectedMirror].rotatable) return;
    scene.rotateMirror(scene.selectedMirror, steps);
    audio.detentClick();
    retraceBeam();
  };

  window.mirrorforge = {
    renderer,
    camera,
    scene,
    beam: () => lastBeam,
    phase: () => state.phase,
    rotateMirror: (mirrorIndex, steps) => {
      scene.selectedMirror = mirrorIndex;
      rotateSelected(steps);
    },
    restart,
  };

  new InputManager(canvas, {
    orbit: (dx, dy) => camera.orbit(-dx * 0.25, -dy * 0.25),
    zoom: (deltaY) => camera.zoom(Math.exp(deltaY * 0.001)),
    pick: (x, y, w, h) => {
      if (state.phase !== 'playing') return;
      const idx = pickObject(camera, scene, x, y, w, h);
      const mirrorIndex = idx !== null ? scene.objects[idx].mirrorIndex : undefined;
      scene.selectedMirror = mirrorIndex ?? null;
    },
    rotate: rotateSelected,
    reset: () => {
      if (state.phase === 'playing' || state.phase === 'solved') restart();
    },
    toggleOverlay: () => overlay.toggle(),
    togglePerfMode: () => renderer.setPerformanceMode(!renderer.performanceMode),
    toggleBloom: () => renderer.setBloomEnabled(!renderer.bloomEnabled),
    toggleMute: () => hud.setMuted(audio.toggleMute()),
  });

  // Observability (PLAN.md §13 M7): rolling stats, overlay, FPS watchdog.
  const monitor = new PerformanceMonitor();
  const overlay = new DebugOverlay(
    document.getElementById('hud') as HTMLElement,
    dm.adapterName,
    renderer,
    scene,
    monitor,
    () => lastBeam,
  );

  const applySize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      renderer.setSize(w, h);
    }
  };
  applySize();
  window.addEventListener('resize', applySize);

  const loop = new GameLoop((dtMs) => {
    scene.updateMirrors(dtMs); // detent lerp (no-op when settled)
    if (state.phase === 'playing') {
      const won = puzzle.update(dtMs, lastBeam?.hitReceiver ?? false);
      if (won && state.transition('solved')) {
        hud.showWin(performance.now() - playStartedAt, lastBeam?.bounces ?? 0);
        winSeq?.start();
        audio.winChime();
      }
      // Near-miss flicker (§7): warmer/colder steering without any UI.
      if (nearMiss && receiverMatIdx !== null) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.012);
        scene.materials[receiverMatIdx].emissiveStrength = receiverDarkEmissive + 0.6 * pulse;
        scene.markDirty();
      }
    } else if (state.phase === 'solved') {
      winSeq?.update(dtMs);
    }
    renderer.renderFrame(camera, scene);
    // Watchdog suggests; the player decides (§6.8). Paused frames are skipped
    // renders at full rAF cadence — never a false low-FPS signal.
    const suggest = renderer.accumulationPaused
      ? false
      : monitor.sample(dtMs, performance.now());
    if (suggest && !renderer.performanceMode) {
      hud.toast('Performance is low — press P for performance mode');
    }
    overlay.update(dtMs);
  });
  loop.start();

  // Boot fade-in (M8): the canvas eases in once the first frame is queued.
  requestAnimationFrame(() => canvas.classList.add('ready'));

  if (params.has('selftest')) {
    void runSelftest(renderer, () => lastBeam);
  }
  if (params.has('parity')) {
    void runParity(dm.device);
  }
}

async function runParity(device: GPUDevice): Promise<void> {
  const report = await runParityHarness(device);
  const headline = `PARITY ${report.pass ? 'PASS' : 'FAIL'} (${report.passed}/${report.total})`;
  console.log(`[MirrorForge parity]\n${report.lines.join('\n')}\n${headline}`);
  const banner = document.createElement('div');
  banner.className = 'selftest';
  banner.style.top = '44px';
  banner.textContent = headline;
  document.getElementById('hud')?.appendChild(banner);
}

void boot();
