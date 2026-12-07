import React, { useMemo, useState } from 'react';
import { geoEqualEarth, geoGraticule, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countries110m from 'world-atlas/countries-110m.json';
import {
  EDITORIAL_PALETTE,
  SEQUENTIAL_RAMP,
  interpolateEditorialRamp,
} from '../lib/editorialTheme';
import { formatSci, formatSciCompact, renderSvgMath } from '../lib/scientificFormat';
import { EnrichedFirmRecord } from '../types/esg';
import { EditorialFigureFrame } from './EditorialFigureFrame';

interface EqualEarthMapFigureProps {
  panel: EnrichedFirmRecord[];
  matchThreshold: number;
  selectedLei?: string | null;
  onSelectFirm?: (lei: string) => void;
}

// ISO Alpha-2 -> ISO 3166-1 Numeric IDs (Natural Earth 110m feature ids)
const ISO2_TO_NUMERIC: Record<string, string> = {
  US: '840',
  DE: '276',
  GB: '826',
  FR: '250',
  JP: '392',
  NL: '528',
  CH: '756',
  SE: '752',
  CA: '124',
  AU: '036',
  KR: '410',
  CN: '156',
  IN: '356',
  BR: '076',
  ZA: '710',
  MX: '484',
  ID: '360',
  SA: '682',
};

type MapRegionPreset = 'global' | 'europe' | 'north_america' | 'asia_pacific' | 'global_south';
type MapDisplayMode = 'clusters' | 'choropleth';

const REGION_PRESETS: Array<{
  id: MapRegionPreset;
  label: string;
  bounds: [[number, number], [number, number]] | null;
}> = [
  { id: 'global', label: 'Global (EPSG:8857)', bounds: null },
  { id: 'europe', label: 'Europe & CBAM', bounds: [[-15, 34], [38, 69]] },
  { id: 'north_america', label: 'North America', bounds: [[-132, 16], [-56, 62]] },
  { id: 'asia_pacific', label: 'Asia-Pacific', bounds: [[68, -40], [156, 54]] },
  { id: 'global_south', label: 'Global South', bounds: [[-82, -38], [126, 32]] },
];

/**
 * Authentic Natural Earth 110m Vector World Map projected in Equal Earth (EPSG:8857)
 * Supports regional bounding-box zoom presets & Proportional Asset Clusters vs. Country Choropleth mode.
 */
export const EqualEarthMapFigure: React.FC<EqualEarthMapFigureProps> = ({
  panel,
  matchThreshold,
  selectedLei = null,
  onSelectFirm,
}) => {
  const [hoveredLei, setHoveredLei] = useState<string | null>(null);
  const [regionPreset, setRegionPreset] = useState<MapRegionPreset>('global');
  const [displayMode, setDisplayMode] = useState<MapDisplayMode>('clusters');

  const width = 880;
  const plotHeight = 474;

  // Build Equal Earth (EPSG:8857) projection fitted to either full Sphere or Regional Bounding Polygon
  const {
    projection,
    spherePath,
    graticulePath,
    goldParallels,
    countryPaths,
    equatorLabelPos,
  } = useMemo(() => {
    const topo = countries110m as unknown as Topology<{
      countries: GeometryCollection<{ name?: string }>;
    }>;
    const allCountries = feature(topo, topo.objects.countries);

    // Exclude Antarctica (ISO numeric id "010")
    const filteredFeatures = allCountries.features.filter(
      (f) => (f.id != null ? String(f.id).padStart(3, '0') : '') !== '010'
    );

    const activePreset = REGION_PRESETS.find((r) => r.id === regionPreset) ?? REGION_PRESETS[0];

    const fitObj = activePreset.bounds
      ? {
          type: 'MultiPoint' as const,
          coordinates: [
            activePreset.bounds[0],
            activePreset.bounds[1],
            [activePreset.bounds[0][0], activePreset.bounds[1][1]],
            [activePreset.bounds[1][0], activePreset.bounds[0][1]],
          ],
        }
      : { type: 'Sphere' as const };

    const proj = geoEqualEarth().fitExtent(
      [
        [24, 6],
        [width - 24, 362],
      ],
      fitObj
    );

    const pathGen = geoPath(proj);
    const sphereD = pathGen({ type: 'Sphere' }) ?? '';

    const grat = geoGraticule()
      .step(activePreset.bounds ? [15, 15] : [30, 30])
      .extent([
        [-180, -60],
        [180, 84],
      ]);
    const gratD = pathGen(grat()) ?? '';

    // Dotted Antique-Gold Equator (0°) & Tropics (±23.436°)
    const parallels = [-23.436, 0, 23.436].map((lat) => {
      const coords: Array<[number, number]> = [];
      for (let lon = -180; lon <= 180; lon += 4) {
        coords.push([lon, lat]);
      }
      return {
        lat,
        d:
          pathGen({
            type: 'LineString',
            coordinates: coords,
          }) ?? '',
      };
    });

    const countries = filteredFeatures.map((f, idx) => {
      const isoId = f.id != null ? String(f.id).padStart(3, '0') : '';
      return {
        key: `${isoId || 'unassigned'}-${idx}`,
        isoId,
        name: f.properties?.name ?? '',
        d: pathGen(f) ?? '',
      };
    });

    const eqPos = proj([-145, 0]) ?? [125, 195];

    return {
      projection: proj,
      spherePath: sphereD,
      graticulePath: gratD,
      goldParallels: parallels,
      countryPaths: countries,
      equatorLabelPos: eqPos,
    };
  }, [regionPreset]);

  // Aggregate country-level mean Δ_GW for Country Choropleth shading
  const countryWedgeMap = useMemo(() => {
    const sums = new Map<string, { sum: number; count: number }>();
    for (const firm of panel) {
      const numId = ISO2_TO_NUMERIC[firm.parentCountryIso2];
      if (!numId) continue;
      const cur = sums.get(numId) ?? { sum: 0, count: 0 };
      cur.sum += firm.gwWedge;
      cur.count += 1;
      sums.set(numId, cur);
    }
    const meanMap = new Map<string, number>();
    for (const [k, v] of sums.entries()) {
      meanMap.set(k, v.sum / v.count);
    }
    return meanMap;
  }, [panel]);

  // Project parent-entity asset centroids via d3-geo Equal Earth
  const markers = useMemo(() => {
    return panel
      .map((firm) => {
        const avgLat =
          firm.assets.reduce((s, a) => s + a.lat, 0) / Math.max(1, firm.assets.length);
        const avgLon =
          firm.assets.reduce((s, a) => s + a.lon, 0) / Math.max(1, firm.assets.length);
        const projected = projection([avgLon, avgLat]);
        if (!projected) return null;
        const [cx, cy] = projected;
        const co2eMt = Math.exp(firm.logCo2eFinal) / 1e6;
        const radius = Math.max(3.4, Math.min(11.0, 3.0 + Math.pow(co2eMt, 0.27) * 1.4));
        const riskNorm = (firm.gwWedge + 1.6) / 4.0;
        const fill = interpolateEditorialRamp(riskNorm);
        return { firm, cx, cy, radius, co2eMt, fill };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [panel, projection]);

  const topWedgeMarker = useMemo(
    () =>
      [...markers]
        .filter((m) => m.cx >= 30 && m.cx <= width - 30 && m.cy >= 10 && m.cy <= 356)
        .sort((a, b) => b.firm.gwWedge - a.firm.gwWedge)[0],
    [markers]
  );

  const topLeaderMarker = useMemo(
    () =>
      [...markers]
        .filter((m) => m.cx >= 30 && m.cx <= width - 30 && m.cy >= 10 && m.cy <= 356)
        .sort((a, b) => a.firm.gwWedge - b.firm.gwWedge)[0],
    [markers]
  );

  const hovered = hoveredLei
    ? markers.find((m) => m.firm.ultimateParentLei === hoveredLei) ?? null
    : null;

  const totalAssets = panel.reduce((s, f) => s + f.nAssets, 0);
  const totalCo2eTonnes = panel.reduce((s, f) => s + Math.exp(f.logCo2eFinal), 0);
  const meanWedge =
    panel.reduce((s, f) => s + f.gwWedge, 0) / Math.max(1, panel.length);

  const activeRegionLabel =
    REGION_PRESETS.find((r) => r.id === regionPreset)?.label ?? 'Global (EPSG:8857)';

  return (
    <div className="space-y-2.5">
      {/* Interactive Cartographic Preset & Layer Switcher (excluded from 300 DPI PNG) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs no-print">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#ded7cc] dark:bg-[#17171b] border border-[#c9c1b4] dark:border-[#28282f] rounded-[3px]">
          {REGION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setRegionPreset(preset.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] transition-colors cursor-pointer ${
                regionPreset === preset.id
                  ? 'bg-[#b91c1c] dark:bg-[#dc2626] text-white font-semibold'
                  : 'text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#ded7cc] dark:bg-[#17171b] border border-[#c9c1b4] dark:border-[#28282f] rounded-[3px]">
          {(
            [
              { id: 'clusters', label: 'Proportional Asset Clusters' },
              { id: 'choropleth', label: 'Country Mean Δ_GW Choropleth' },
            ] as Array<{ id: MapDisplayMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setDisplayMode(mode.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[2px] transition-colors cursor-pointer ${
                displayMode === mode.id
                  ? 'bg-[#141312] dark:bg-[#2a2a32] text-white font-semibold'
                  : 'text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <EditorialFigureFrame
        kicker={`GG-ESG MONOGRAPH  ·  NATURAL EARTH BIOPHYSICAL ATLAS (${activeRegionLabel.toUpperCase()})`}
        title="Global Distribution of Verified Corporate Footprints and Greenwashing Wedges"
        subtitle={`Natural Earth 1:110m vector boundaries in Equal Earth (EPSG:8857; Antarctica excluded) · N = ${formatSci(panel.length, 0)} parent LEIs (${formatSci(totalAssets, 0)} assets, Splink p ≥ ${formatSci(matchThreshold, 2)})`}
        source="Source: Natural Earth 110m Admin-0 Boundaries; GG-ESG Databank (Climate TRACE, GLEIF L1/L2, Sentinel-5P)."
        methodology={`Projection: Equal Earth (EPSG:8857) · Layer: ${displayMode === 'choropleth' ? 'Country Mean Δ_GW Choropleth' : 'Asset Clusters ∝ tCO₂e'}`}
        exportFilename={`fig01_natural_earth_${regionPreset}_300dpi.png`}
        width={width}
        plotHeight={plotHeight}
        toolbarRight={
          hovered
            ? `${hovered.firm.ultimateParentName} (${hovered.firm.parentCountryIso2}) · Δ_GW = ${formatSci(hovered.firm.gwWedge, 2, { signed: true, unit: 'σ' })} · Click to open Scorecard & Audit Dossier`
            : `${activeRegionLabel} · ${displayMode === 'choropleth' ? 'Country Choropleth Mode' : 'Proportional Clusters'} · Click any firm to inspect`
        }
      >
        <defs>
          <clipPath id="natural-earth-sphere-clip">
            {regionPreset === 'global' ? (
              <path d={spherePath} />
            ) : (
              <rect x="24" y="6" width={width - 48} height="356" rx="4" />
            )}
          </clipPath>
          <linearGradient id="editorial-risk-ramp" x1="0%" y1="0%" x2="100%" y2="0%">
            {SEQUENTIAL_RAMP.map((hex, i) => (
              <stop
                key={hex}
                offset={`${(i / (SEQUENTIAL_RAMP.length - 1)) * 100}%`}
                stopColor={hex}
              />
            ))}
          </linearGradient>
        </defs>

        {/* Complete Equal Earth (EPSG:8857) Globe or Regional Frame */}
        <g>
          {regionPreset === 'global' ? (
            <path
              d={spherePath}
              fill={EDITORIAL_PALETTE.oceanPearl}
              stroke={EDITORIAL_PALETTE.spineSlate}
              strokeWidth="0.95"
            />
          ) : (
            <rect
              x="24"
              y="6"
              width={width - 48}
              height="356"
              rx="4"
              fill={EDITORIAL_PALETTE.oceanPearl}
              stroke={EDITORIAL_PALETTE.spineSlate}
              strokeWidth="0.95"
            />
          )}

          <g clipPath="url(#natural-earth-sphere-clip)">
            {/* Subtle Graticules (#cbd5e1) */}
            <path
              d={graticulePath}
              fill="none"
              stroke={EDITORIAL_PALETTE.graticule}
              strokeWidth="0.55"
              strokeOpacity="0.8"
            />

            {/* Dotted Antique-Gold Equator & Tropics (#b08d57) */}
            {goldParallels.map((p) => (
              <path
                key={p.lat}
                d={p.d}
                fill="none"
                stroke={EDITORIAL_PALETTE.hairlineGold}
                strokeWidth={p.lat === 0 ? '0.9' : '0.7'}
                strokeDasharray={p.lat === 0 ? '3 3' : '1.5 3'}
                strokeOpacity="0.85"
              />
            ))}

            {/* Official Natural Earth 110m Country Vector Polygons */}
            {countryPaths.map((country) => {
              const countryMean = country.isoId !== '' ? countryWedgeMap.get(country.isoId) : undefined;
              const isSampled = countryMean !== undefined;
              const fillCol =
                displayMode === 'choropleth' && isSampled
                  ? interpolateEditorialRamp((countryMean + 1.6) / 4.0)
                  : isSampled
                    ? '#e7e1d5'
                    : '#f2efe9';
              return (
                <path
                  key={country.key}
                  d={country.d}
                  fill={fillCol}
                  fillOpacity={displayMode === 'choropleth' && isSampled ? 0.78 : 1}
                  stroke="#ffffff"
                  strokeWidth="0.65"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* Proportional Corporate Asset Clusters */}
            {markers.map((m) => {
              const isHover = hoveredLei === m.firm.ultimateParentLei;
              const isSelected = selectedLei === m.firm.ultimateParentLei;
              const markerRadius =
                displayMode === 'choropleth' ? Math.max(2.6, m.radius * 0.55) : m.radius;
              return (
                <g key={m.firm.ultimateParentLei}>
                  {isSelected && (
                    <circle
                      cx={m.cx}
                      cy={m.cy}
                      r={markerRadius + 5.5}
                      fill="none"
                      stroke={EDITORIAL_PALETTE.hairlineGold}
                      strokeWidth="2"
                    />
                  )}
                  <circle
                    cx={m.cx}
                    cy={m.cy}
                    r={isHover || isSelected ? markerRadius + 2.2 : markerRadius}
                    fill={displayMode === 'choropleth' ? EDITORIAL_PALETTE.obsidian : m.fill}
                    fillOpacity={displayMode === 'choropleth' ? 0.75 : 0.87}
                    stroke={isHover || isSelected ? EDITORIAL_PALETTE.obsidian : '#ffffff'}
                    strokeWidth={isHover || isSelected ? 1.8 : 0.85}
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setHoveredLei(m.firm.ultimateParentLei)}
                    onMouseLeave={() => setHoveredLei(null)}
                    onClick={() => onSelectFirm?.(m.firm.ultimateParentLei)}
                  />
                </g>
              );
            })}
          </g>

          {/* Subtle Equator Label in Global View */}
          {regionPreset === 'global' && (
            <text
              x={equatorLabelPos[0]}
              y={equatorLabelPos[1] - 5}
              fill={EDITORIAL_PALETTE.kickerGold}
              fontSize="7.8"
              fontFamily="'IBM Plex Sans', sans-serif"
              fontStyle="italic"
              paintOrder="stroke"
              stroke={EDITORIAL_PALETTE.oceanPearl}
              strokeWidth="2.5"
            >
              Equator (0°)
            </text>
          )}

        {/* White-Bordered Ocean Callout Pill 1: Peak Greenwashing Wedge */}
        {topWedgeMarker && (
          <g>
            <line
              x1={154}
              y1={276}
              x2={topWedgeMarker.cx}
              y2={topWedgeMarker.cy}
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth="0.95"
            />
            <circle
              cx={topWedgeMarker.cx}
              cy={topWedgeMarker.cy}
              r="3.2"
              fill="#ffffff"
              stroke={EDITORIAL_PALETTE.imperialClaret}
              strokeWidth="1.6"
            />
            <rect
              x="44"
              y="264"
              width="196"
              height="36"
              rx="4"
              fill="#ffffff"
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth="0.9"
            />
            <text
              x="52"
              y="278"
              fill={EDITORIAL_PALETTE.imperialClaret}
              fontSize="8.0"
              fontWeight="700"
              fontFamily="'IBM Plex Sans', sans-serif"
            >
              PEAK WEDGE · {topWedgeMarker.firm.ticker} ({topWedgeMarker.firm.parentCountryIso2})
            </text>
            <text
              x="52"
              y="291"
              fill={EDITORIAL_PALETTE.obsidian}
              fontSize="7.9"
              fontFamily="'IBM Plex Mono', monospace"
            >
              {renderSvgMath(`Δ_GW = ${formatSciCompact(topWedgeMarker.firm.gwWedge, 2, true, 'σ')} · ${formatSciCompact(topWedgeMarker.firm.costOfDebtBps, 0, false, 'bps')}`)}
            </text>
          </g>
        )}

        {/* White-Bordered Ocean Callout Pill 2: Lowest Wedge Biophysical Leader */}
        {topLeaderMarker && (
          <g>
            <line
              x1={686}
              y1={286}
              x2={topLeaderMarker.cx}
              y2={topLeaderMarker.cy}
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth="0.95"
            />
            <circle
              cx={topLeaderMarker.cx}
              cy={topLeaderMarker.cy}
              r="3.2"
              fill="#ffffff"
              stroke={EDITORIAL_PALETTE.emeraldTeal}
              strokeWidth="1.6"
            />
            <rect
              x="634"
              y="278"
              width="202"
              height="36"
              rx="4"
              fill="#ffffff"
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth="0.9"
            />
            <text
              x="642"
              y="292"
              fill={EDITORIAL_PALETTE.emeraldTeal}
              fontSize="8.0"
              fontWeight="700"
              fontFamily="'IBM Plex Sans', sans-serif"
            >
              VERIFIED LEADER · {topLeaderMarker.firm.ticker} ({topLeaderMarker.firm.parentCountryIso2})
            </text>
            <text
              x="642"
              y="305"
              fill={EDITORIAL_PALETTE.obsidian}
              fontSize="7.9"
              fontFamily="'IBM Plex Mono', monospace"
            >
              {renderSvgMath(`Δ_GW = ${formatSciCompact(topLeaderMarker.firm.gwWedge, 2, true)}σ · η ${formatSciCompact(topLeaderMarker.firm.ecoTechEff, 2)}`)}
            </text>
          </g>
        )}
      </g>

      {/* ================= 3-MODULE BOTTOM DOCK ================= */}
      <g transform="translate(32, 378)">
        {/* Module 1: Slim Horizontal Sequential Colorbar */}
        <g>
          <text
            x="0"
            y="14"
            fill={EDITORIAL_PALETTE.obsidian}
            fontSize="9"
            fontWeight="700"
            fontFamily="Georgia, 'Source Serif 4', serif"
          >
            {renderSvgMath('Greenwashing Wedge (Δ_GW)')}
          </text>
          <rect
            x="0"
            y="24"
            width="236"
            height="10"
            rx="2"
            fill="url(#editorial-risk-ramp)"
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth="0.7"
          />
          <text x="0" y="48" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.2" fontFamily="'IBM Plex Mono', monospace">
            −1.6σ
          </text>
          <text x="118" y="48" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.2" fontFamily="'IBM Plex Mono', monospace">
            0.0σ
          </text>
          <text x="236" y="48" textAnchor="end" fill={EDITORIAL_PALETTE.imperialClaret} fontSize="8.2" fontFamily="'IBM Plex Mono', monospace">
            +2.4σ
          </text>
        </g>

        {/* Module 2: Proportional Bubble Size Legend */}
        <g transform="translate(268, 0)">
          <text
            x="0"
            y="14"
            fill={EDITORIAL_PALETTE.obsidian}
            fontSize="9"
            fontWeight="700"
            fontFamily="Georgia, 'Source Serif 4', serif"
          >
            Verified Footprint (tCO₂e · yr⁻¹)
          </text>
          {[
            { label: '5.0×10⁶', r: 4.2, x: 24 },
            { label: '4.0×10⁷', r: 7.2, x: 84 },
            { label: '1.5×10⁸', r: 10.6, x: 148 },
          ].map((b) => (
            <g key={b.label}>
              <circle
                cx={b.x}
                cy={34}
                r={b.r}
                fill="#ffffff"
                stroke={EDITORIAL_PALETTE.obsidian}
                strokeWidth="1.2"
              />
              <text
                x={b.x}
                y={56}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.footerSlate}
                fontSize="7.8"
                fontFamily="'IBM Plex Mono', monospace"
              >
                {b.label}
              </text>
            </g>
          ))}
        </g>

        {/* Module 3: Warm Alabaster Ivory 3-Metric KPI Card (#f9f8f4, #d6d3cb border) */}
        <g transform="translate(464, 0)">
          <rect
            x="0"
            y="0"
            width="352"
            height="68"
            rx="5"
            fill={EDITORIAL_PALETTE.alabaster}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth="0.9"
          />
          <line x1="117" y1="12" x2="117" y2="56" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.8" />
          <line x1="235" y1="12" x2="235" y2="56" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.8" />

          {/* KPI 1 */}
          <text x="12" y="21" fill={EDITORIAL_PALETTE.kickerGold} fontSize="7.4" fontWeight="700" letterSpacing="0.7" fontFamily="'IBM Plex Sans', sans-serif">
            MAPPED ASSETS
          </text>
          <text x="12" y="42" fill={EDITORIAL_PALETTE.obsidian} fontSize="13.2" fontWeight="700" fontFamily="'IBM Plex Mono', monospace">
            {formatSciCompact(totalAssets, 0)}
          </text>
          <text x="12" y="56" fill={EDITORIAL_PALETTE.footerSlate} fontSize="7.4" fontFamily="'IBM Plex Mono', monospace">
            N = {formatSciCompact(panel.length, 0)} LEIs
          </text>

          {/* KPI 2 */}
          <text x="129" y="21" fill={EDITORIAL_PALETTE.kickerGold} fontSize="7.4" fontWeight="700" letterSpacing="0.7" fontFamily="'IBM Plex Sans', sans-serif">
            SCOPE 1 (tCO₂e)
          </text>
          <text x="129" y="42" fill={EDITORIAL_PALETTE.prussianBlue} fontSize="13.2" fontWeight="700" fontFamily="'IBM Plex Mono', monospace">
            {formatSciCompact(totalCo2eTonnes, 2)}
          </text>
          <text x="129" y="56" fill={EDITORIAL_PALETTE.footerSlate} fontSize="7.4" fontFamily="'IBM Plex Sans', sans-serif">
            Ownership-weighted
          </text>

          {/* KPI 3 */}
          <text x="247" y="21" fill={EDITORIAL_PALETTE.kickerGold} fontSize="7.4" fontWeight="700" letterSpacing="0.7" fontFamily="'IBM Plex Sans', sans-serif">
            {renderSvgMath('MEAN PANEL Δ_GW')}
          </text>
          <text x="247" y="42" fill={meanWedge >= 0 ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.emeraldTeal} fontSize="13.2" fontWeight="700" fontFamily="'IBM Plex Mono', monospace">
            {formatSciCompact(meanWedge, 2, true)}σ
          </text>
          <text x="247" y="56" fill={EDITORIAL_PALETTE.footerSlate} fontSize="7.4" fontFamily="'IBM Plex Sans', sans-serif">
            Peer-standardized
          </text>
        </g>
      </g>
      </EditorialFigureFrame>
    </div>
  );
};
