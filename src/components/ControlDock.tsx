import React, { useState } from 'react';
import {
  Aperture,
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileCode2,
  Layers,
  RotateCw,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  PROJECTION_MODES,
  ProjectionMode,
  RenderStatus,
  SceneConfig,
} from '../types/scene';

interface ControlDockProps {
  config: SceneConfig;
  renderStatus: RenderStatus;
  isRendering4K: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onChange: (updater: (prev: SceneConfig) => SceneConfig) => void;
  onRender4K: () => void;
}

type DockTab = 'camera' | 'projection' | 'massing' | 'atmosphere' | 'render';

const SAMPLE_OPTIONS = [32, 64, 128];

export const ControlDock: React.FC<ControlDockProps> = ({
  config,
  renderStatus,
  isRendering4K,
  collapsed,
  onToggleCollapse,
  onChange,
  onRender4K,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('camera');

  const handleCameraSelect = (id: CameraPresetId) => {
    onChange((prev) => ({
      ...prev,
      projectionMode: 'perspective',
      cameraPreset: id,
    }));
  };

  const handleProjectionSelect = (mode: ProjectionMode) => {
    onChange((prev) => ({
      ...prev,
      projectionMode: mode,
      stereoscopyMode: mode === 'perspective' ? prev.stereoscopyMode : false,
    }));
  };

  const handleLightingSelect = (id: LightingPresetId) => {
    const spec = LIGHTING_PRESETS[id];
    onChange((prev) => ({
      ...prev,
      lightingPreset: id,
      sunAzimuth: spec.sunAzimuth,
      sunAltitude: spec.sunAltitude,
    }));
  };

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
      style={{ maxWidth: 'min(980px, 95vw)', width: '100%' }}
    >
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show controls (H)' : 'Hide controls (H)'}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium text-slate-200 bg-[#0e1117]/95 border border-white/12 hover:bg-[#161b24] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-amber-400" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      <div
        className={`w-full pointer-events-auto rounded-lg bg-[#0e1117]/95 border border-white/12 shadow-2xl transition-all duration-200 ease-out ${
          collapsed
            ? 'translate-y-[130%] opacity-0 pointer-events-none h-0 overflow-hidden border-0'
            : 'translate-y-0 opacity-100 p-3'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label="Scene control sections"
            className="flex items-center gap-1 p-1 rounded-md bg-[#161b24] border border-white/8 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'camera'}
              onClick={() => setActiveTab('camera')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'camera'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Views</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'projection'}
              onClick={() => setActiveTab('projection')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'projection'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>Projections</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'massing'}
              onClick={() => setActiveTab('massing')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'massing'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Massing</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'atmosphere'}
              onClick={() => setActiveTab('atmosphere')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'atmosphere'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Lighting</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'render'}
              onClick={() => setActiveTab('render')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'render'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Render</span>
            </button>
          </div>

          {activeTab === 'camera' && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-1">
                {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => {
                  const preset = CAMERA_PRESETS[id];
                  const active =
                    config.projectionMode === 'perspective' &&
                    config.cameraPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleCameraSelect(id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-slate-950'
                          : 'bg-[#171c26] text-slate-300 hover:bg-[#1f2633] hover:text-white border border-white/8'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({ ...prev, dofEnabled: !prev.dofEnabled }))
                }
                aria-pressed={config.dofEnabled}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  config.dofEnabled
                    ? 'bg-amber-500/18 text-amber-300 border-amber-500/40'
                    : 'bg-[#171c26] text-slate-300 border-white/8 hover:text-white'
                }`}
              >
                <Aperture className="w-3.5 h-3.5" />
                <span>DoF</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({ ...prev, autoRotate: !prev.autoRotate }))
                }
                aria-pressed={config.autoRotate}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  config.autoRotate
                    ? 'bg-amber-500/18 text-amber-300 border-amber-500/40'
                    : 'bg-[#171c26] text-slate-300 border-white/8 hover:text-white'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Orbit</span>
              </button>
            </div>
          )}

          {activeTab === 'projection' && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5 min-w-0">
              {(Object.keys(PROJECTION_MODES) as ProjectionMode[]).map((mode) => {
                const spec = PROJECTION_MODES[mode];
                const active = config.projectionMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleProjectionSelect(mode)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-950'
                        : 'bg-[#171c26] text-slate-300 hover:bg-[#1f2633] hover:text-white border border-white/8'
                    }`}
                  >
                    {spec.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    blueprintMode: !prev.blueprintMode,
                  }))
                }
                aria-pressed={config.blueprintMode}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  config.blueprintMode
                    ? 'bg-sky-500/25 text-sky-200 border-sky-400/50'
                    : 'bg-[#171c26] text-slate-300 border-white/8 hover:text-white'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Blueprint</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    projectionMode: 'perspective',
                    stereoscopyMode: !prev.stereoscopyMode,
                  }))
                }
                aria-pressed={config.stereoscopyMode}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  config.stereoscopyMode
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-[#171c26] text-slate-300 border-white/8 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Stereo 3D</span>
              </button>
            </div>
          )}

          {activeTab === 'massing' && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-4 min-w-0">
              <div className="flex items-center gap-1 p-1 rounded-md bg-[#161b24] border border-white/8 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({ ...prev, useExactFloorHeight: false }))
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    !config.useExactFloorHeight
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  450 ft Constrained
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({ ...prev, useExactFloorHeight: true }))
                  }
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    config.useExactFloorHeight
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  814 ft (8 ft/fl)
                </button>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-300 shrink-0">
                <span className="whitespace-nowrap">Explode Tiers</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={config.explodedFactor}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onChange((prev) => ({ ...prev, explodedFactor: val }));
                  }}
                  className="arch-slider w-28"
                />
                <span className="font-mono-tabular text-slate-200 w-9 text-right">
                  {Math.round(config.explodedFactor * 100)}%
                </span>
              </label>
            </div>
          )}

          {activeTab === 'atmosphere' && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-3 min-w-0">
              <div className="flex items-center gap-1 shrink-0">
                {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((id) => {
                  const preset = LIGHTING_PRESETS[id];
                  const active = config.lightingPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleLightingSelect(id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-slate-950'
                          : 'bg-[#171c26] text-slate-300 hover:bg-[#1f2633] hover:text-white border border-white/8'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
                <span className="whitespace-nowrap">Azimuth</span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={1}
                  value={config.sunAzimuth}
                  onChange={(e) => {
                    const az = parseFloat(e.target.value);
                    onChange((prev) => ({ ...prev, sunAzimuth: az }));
                  }}
                  className="arch-slider w-24"
                />
                <span className="font-mono-tabular text-slate-200 w-9 text-right">
                  {Math.round(config.sunAzimuth)}°
                </span>
              </label>
            </div>
          )}

          {activeTab === 'render' && (
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-0">
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    dofEnabled: !prev.dofEnabled,
                  }))
                }
                aria-pressed={config.dofEnabled}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  config.dofEnabled
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                    : 'bg-[#171c26] text-slate-300 border-white/8 hover:text-white'
                }`}
              >
                <Aperture className="w-3.5 h-3.5" />
                <span>Depth of Field</span>
              </button>

              {config.dofEnabled && (
                <>
                  <label className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
                    <span className="whitespace-nowrap">Aperture</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={config.dofAperture}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        onChange((prev) => ({ ...prev, dofAperture: val }));
                      }}
                      className="arch-slider w-20"
                    />
                    <span className="font-mono-tabular text-slate-200 w-10 text-right">
                      f/{(1.4 + (1 - config.dofAperture) * 6.6).toFixed(1)}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
                    <span className="whitespace-nowrap">Focus</span>
                    <input
                      type="range"
                      min={-140}
                      max={220}
                      step={5}
                      value={config.dofFocusOffset}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        onChange((prev) => ({ ...prev, dofFocusOffset: val }));
                      }}
                      className="arch-slider w-20"
                    />
                    <span className="font-mono-tabular text-slate-200 w-12 text-right">
                      {config.dofFocusOffset === 0
                        ? 'Auto'
                        : `${config.dofFocusOffset > 0 ? '+' : ''}${config.dofFocusOffset}ft`}
                    </span>
                  </label>
                </>
              )}

              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    pathTraceAccumulation: !prev.pathTraceAccumulation,
                  }))
                }
                aria-pressed={config.pathTraceAccumulation}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  config.pathTraceAccumulation
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                    : 'bg-[#171c26] text-slate-300 border-white/8 hover:text-white'
                }`}
              >
                Path-Trace
              </button>

              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({ ...prev, aiDenoiser: !prev.aiDenoiser }))
                }
                aria-pressed={config.aiDenoiser}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  config.aiDenoiser
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                    : 'bg-[#171c26] text-slate-300 border-white/8 hover:text-white'
                }`}
              >
                AI Denoiser
              </button>

              <div className="flex items-center gap-1 p-1 rounded-md bg-[#161b24] border border-white/8 shrink-0">
                {SAMPLE_OPTIONS.map((spp) => (
                  <button
                    key={spp}
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({ ...prev, targetSamples: spp }))
                    }
                    className={`px-2 py-1 rounded text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 ${
                      config.targetSamples === spp
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {spp} spp
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isRendering4K}
                onClick={onRender4K}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {isRendering4K
                    ? renderStatus.mode === 'denoising'
                      ? 'Denoising 4K...'
                      : `Rendering ${renderStatus.currentSample}/${renderStatus.targetSamples}`
                    : 'Render 4K ACEScg'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
