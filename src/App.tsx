import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, FileText } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import { SpecDrawer } from './components/SpecDrawer';
import { SkyscraperSceneController } from './three/SkyscraperSceneController';
import { computeTowerMetrics, SceneConfig } from './types/scene';

const INITIAL_CONFIG: SceneConfig = {
  useExactFloorHeight: false,
  cameraPreset: 'lowAngle24mm',
  projectionMode: 'perspective',
  lightingPreset: 'goldenHour',
  sunAzimuth: 240,
  sunAltitude: 45,
  explodedFactor: 0,
  autoRotate: false,
  blueprintMode: false,
  stereoscopyMode: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SkyscraperSceneController | null>(null);

  const [config, setConfig] = useState<SceneConfig>(INITIAL_CONFIG);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [specOpen, setSpecOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Initialize Three.js Scene Once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const controller = new SkyscraperSceneController(
      mount,
      INITIAL_CONFIG,
      (lost) => setContextLost(lost)
    );
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Sync SceneConfig updates into controller without tearing down canvas
  useEffect(() => {
    controllerRef.current?.updateConfig(config);
  }, [config]);

  // Keyboard shortcuts: 'H' toggles Cinema/Zen HUD, 'Escape' closes modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSpecOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCaptureSnapshot = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const dataUrl = controller.captureSnapshot();
    const link = document.createElement('a');
    link.download = `one-meridian-tower-${config.useExactFloorHeight ? '814ft' : '450ft'}.png`;
    link.href = dataUrl;
    link.click();
  }, [config.useExactFloorHeight]);

  const metrics = computeTowerMetrics(config.useExactFloorHeight);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0d1015] select-none">
      {/* Isolated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Interactive 3D architectural visualization of One Meridian Tower"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0d1015]/95 p-6">
          <div className="max-w-md rounded-lg bg-[#151a24] border border-white/12 p-6 text-center">
            <h2 className="text-base font-semibold text-white">
              Graphics Context Interrupted
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              The WebGL rendering context was temporarily suspended by the browser.
              Restoring the 100-story architectural scene automatically.
            </p>
          </div>
        </div>
      )}

      {/* Top-Left Minimal Architectural Title & Unboxed Metadata */}
      <header className="fixed top-4 left-5 z-20 pointer-events-none">
        <div className="pointer-events-auto inline-block rounded-md bg-[#0e1117]/88 border border-white/10 px-4 py-2.5">
          <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white">
            One Meridian Tower
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5 font-mono-tabular">
            <span>100 Stories</span>
            <span aria-hidden="true">·</span>
            <span>Parametric Exoskeleton</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.helipadTopZ.toFixed(0)} ft Crown</span>
          </div>
        </div>
      </header>

      {/* Top-Right Compact Utility Actions */}
      <div className="fixed top-4 right-5 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSpecOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium text-slate-200 bg-[#0e1117]/90 border border-white/12 hover:bg-[#171c26] hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="w-3.5 h-3.5 text-amber-400" />
          <span>Specs</span>
        </button>

        <button
          type="button"
          onClick={handleCaptureSnapshot}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium text-slate-950 bg-amber-500 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Snapshot</span>
        </button>
      </div>

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        config={config}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onChange={setConfig}
      />

      {/* Architectural Schedule & Scene Telemetry Modal */}
      <SpecDrawer
        open={specOpen}
        config={config}
        onClose={() => setSpecOpen(false)}
      />
    </div>
  );
}
