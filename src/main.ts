import { GameLoop } from './engine/GameLoop';
import { PipelineManager } from './engine/gpu/PipelineManager';
import { Renderer } from './engine/gpu/Renderer';
import { ShaderManager } from './engine/gpu/ShaderManager';
import { WebGPUDeviceManager, WebGPUUnavailableError } from './engine/gpu/WebGPUDeviceManager';
import { MAX_DPR } from './math/constants';

declare global {
  interface Window {
    /** Dev/verification handle (selftest, DevTools checks). Not a public API. */
    mirrorforge?: { renderer: Renderer };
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

async function runSelftest(renderer: Renderer): Promise<void> {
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
  window.mirrorforge = { renderer };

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

  const loop = new GameLoop(() => renderer.renderFrame());
  loop.start();

  if (params.has('selftest')) {
    void runSelftest(renderer);
  }
}

void boot();
