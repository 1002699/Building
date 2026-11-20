import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { ARCHITECTURAL_LEXICON, calculateTowerAudit } from '../three/parametricMath';
import {
  CAMERA_PRESETS,
  computeTowerMetrics,
  LIGHTING_PRESETS,
  PROJECTION_MODES,
  SceneConfig,
} from '../types/scene';

interface SpecDrawerProps {
  open: boolean;
  config: SceneConfig;
  onClose: () => void;
}

export const SpecDrawer: React.FC<SpecDrawerProps> = ({ open, config, onClose }) => {
  const [tab, setTab] = useState<'audit' | 'lexicon'>('audit');
  const [filterCat, setFilterCat] = useState<string>('All');

  const audit = useMemo(() => calculateTowerAudit(), []);

  if (!open) return null;

  const metrics = computeTowerMetrics(config.useExactFloorHeight);
  const camSpec = CAMERA_PRESETS[config.cameraPreset];
  const projSpec = PROJECTION_MODES[config.projectionMode];
  const lightSpec = LIGHTING_PRESETS[config.lightingPreset];

  const rows = [
    {
      tier: 'Podium Lobby & Mastaba (Fl 1–2)',
      footprint: '150 × 106 ft',
      elevation: `0.0 – ${metrics.tierElevations.podiumLobbyTop.toFixed(1)} ft`,
      notes: 'High-subdivision displaced coquina mastaba & piers, 3D triangulated space-frame canopy, 3000K RectAreaLight coffers & mural',
    },
    {
      tier: 'Podium Upper (Fl 3–4)',
      footprint: '138 × 94 ft',
      elevation: `${metrics.tierElevations.podiumLobbyTop.toFixed(1)} – ${metrics.tierElevations.podiumUpperTop.toFixed(1)} ft`,
      notes: 'Tapered superellipse plates, laminated glass terrace balustrade with stainless spider stanchions & champagne-bronze handrail',
    },
    {
      tier: 'Main Tower Tier 1 (Fl 5–70)',
      footprint: '122 × 82 ft',
      elevation: `${metrics.tierElevations.podiumUpperTop.toFixed(1)} – ${metrics.tierElevations.tier1Top.toFixed(1)} ft`,
      notes: '66 stories, brushed champagne-titanium exoskeleton ribs, satin anodized aluminum mullions, panel-varied IOR 1.52 refractive glass',
    },
    {
      tier: 'Setback Tier 2 (Fl 71–90)',
      footprint: '100 × 66 ft',
      elevation: `${metrics.tierElevations.tier1Top.toFixed(1)} – ${metrics.tierElevations.tier2Top.toFixed(1)} ft`,
      notes: '20 stories, Floor 70 cantilevered sky-terrace glass railing, brushed champagne-bronze string-course ribbons',
    },
    {
      tier: 'Setback Tier 3 (Fl 91–100)',
      footprint: '80 × 52 ft',
      elevation: `${metrics.tierElevations.tier2Top.toFixed(1)} – ${metrics.tierElevations.tier3Top.toFixed(1)} ft`,
      notes: '10 stories, Floor 90 laminated glass terrace collar, 30° cumulative aerodynamic torsion',
    },
    {
      tier: 'Crown, Kibosh & Helipad',
      footprint: '46 × 31 ft / Ø43 ft',
      elevation: `${metrics.tierElevations.tier3Top.toFixed(1)} – ${(metrics.helipadTopZ + 24.8).toFixed(1)} ft`,
      notes: 'Open cantilevered oculus halo, 4 wing-arches, NW dorsal kibosh spire, 2048px ICAO helipad deck, safety-net outriggers & Fresnel beacons',
    },
  ];

  const categories = [
    'All',
    'Projection & Optics',
    'Differential & Algebra',
    'Parametric Tectonics',
    'Site & Ornament',
  ];

  const filteredLexicon =
    filterCat === 'All'
      ? ARCHITECTURAL_LEXICON
      : ARCHITECTURAL_LEXICON.filter((item) => item.category === filterCat);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spec-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-lg bg-[#11151d] border border-white/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10">
          <div>
            <h2 id="spec-modal-title" className="text-base font-semibold text-white">
              Architectural Audit &amp; Geometric Lexicon
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              One Meridian Tower · Differential Geometry &amp; Tectonic Schedule
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#181e29] border border-white/8">
              <button
                type="button"
                onClick={() => setTab('audit')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                  tab === 'audit' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Massing &amp; Audit
              </button>
              <button
                type="button"
                onClick={() => setTab('lexicon')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                  tab === 'lexicon' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Lexicon Mapping
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close specification sheet"
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-white/8 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {tab === 'audit' ? (
            <>
              {/* Differential & Algebraic Audit Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-white/10">
                <div>
                  <div className="text-xs text-slate-400">Total Floor Area</div>
                  <div className="text-base font-semibold font-mono-tabular text-white mt-0.5">
                    {audit.totalAreaSqFt.toLocaleString()} sq ft
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Mean / Max Plate</div>
                  <div className="text-base font-semibold font-mono-tabular text-amber-400 mt-0.5">
                    {audit.meanFloorAreaSqFt.toLocaleString()} / {audit.maxFloorAreaSqFt.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Peak Curvature / Strain</div>
                  <div className="text-base font-semibold font-mono-tabular text-white mt-0.5">
                    κ {audit.maxDifferentialCurvature} · {audit.peakStrainIndex}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Lot Coverage (420×360)</div>
                  <div className="text-base font-semibold font-mono-tabular text-slate-200 mt-0.5">
                    {audit.lotCoveragePct}% · Bay {audit.modeBaySpanFt} ft
                  </div>
                </div>
              </div>

              {/* Massing Schedule Table */}
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-3">
                  Tier Massing &amp; Tectonic Breakdown
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Section</th>
                        <th className="py-2 pr-3 font-medium">Footprint</th>
                        <th className="py-2 pr-3 font-medium">Elevation</th>
                        <th className="py-2 font-medium">Parametric &amp; Tectonic Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {rows.map((r) => (
                        <tr key={r.tier} className="text-slate-200">
                          <td className="py-2.5 pr-3 font-medium whitespace-nowrap">
                            {r.tier}
                          </td>
                          <td className="py-2.5 pr-3 font-mono-tabular text-slate-300 whitespace-nowrap">
                            {r.footprint}
                          </td>
                          <td className="py-2.5 pr-3 font-mono-tabular text-amber-300/90 whitespace-nowrap">
                            {r.elevation}
                          </td>
                          <td className="py-2.5 text-slate-400">{r.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10 text-xs text-slate-400">
                <div>
                  <div className="text-slate-200 font-medium mb-1">
                    Active Projection &amp; Optics
                  </div>
                  <p className="leading-relaxed">
                    {projSpec.description}. {config.projectionMode === 'perspective' ? camSpec.description : ''}
                    {config.blueprintMode ? ' Blueprint Cyanotype Edges active.' : ''}
                    {config.stereoscopyMode ? ' Anaglyph Stereoscopy active.' : ''}
                  </p>
                </div>
                <div>
                  <div className="text-slate-200 font-medium mb-1">
                    Site Precinct &amp; Atmosphere
                  </div>
                  <p className="leading-relaxed">
                    {lightSpec.label} ({lightSpec.kelvin}K solar illumination) across the L-shaped
                    shopping precinct annex, coquina amphitheater, mirror fountain, and lofted
                    context skyline.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCat(cat)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                      filterCat === cat
                        ? 'bg-white text-slate-950'
                        : 'bg-[#181e29] text-slate-300 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Lexicon Terms</th>
                      <th className="py-2 pr-3 font-medium">Domain</th>
                      <th className="py-2 font-medium">3D Scene &amp; Math Realization</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {filteredLexicon.map((item) => (
                      <tr key={item.term} className="text-slate-200">
                        <td className="py-2.5 pr-3 font-medium text-amber-300/95">
                          {item.term}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="py-2.5 text-slate-300">{item.realization}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
