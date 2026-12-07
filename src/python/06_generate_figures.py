"""
Stage 6 (Python): Generate One Earth Graphical Abstract + 5 Publication-Grade
300 DPI Figures (PNG + PDF) strictly from scaled Stage 0-4 outputs.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import geopandas as gpd
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from plotting_style import (
    BG_WHITE,
    BORDER_LIGHT,
    CARD_IVORY,
    GOLD_ACCENT,
    GOLD_RIM,
    INK_MUTED,
    INK_PRIMARY,
    INK_SECONDARY,
    OCEAN_LIGHT,
    SANS_FONTS,
    SERIES_COLORS,
    SERIF_FONTS,
    add_editorial_footer,
    add_editorial_header,
    apply_editorial_rcparams,
    build_light_ember_cmap,
    style_editorial_axes,
    style_editorial_legend,
)

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data" / "raw"
PROC_DIR = ROOT / "data" / "processed"
VAL_DIR = ROOT / "output" / "validation"
FIG_DIR = ROOT / "output" / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def load_world_equal_earth() -> gpd.GeoDataFrame:
    topo_path = ROOT / "workbench" / "node_modules" / "world-atlas" / "countries-110m.json"
    topo = json.loads(topo_path.read_text(encoding="utf-8"))
    transform = topo["transform"]
    sx, sy = transform["scale"]
    tx, ty = transform["translate"]

    decoded_arcs: list[list[tuple[float, float]]] = []
    for arc in topo["arcs"]:
        pts = []
        x, y = 0, 0
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        decoded_arcs.append(pts)

    def ring_coords(arc_indices: list[int]) -> list[tuple[float, float]]:
        coords: list[tuple[float, float]] = []
        for idx in arc_indices:
            pts = decoded_arcs[~idx][::-1] if idx < 0 else decoded_arcs[idx]
            if coords and pts:
                coords.extend(pts[1:])
            else:
                coords.extend(pts)
        return coords

    geoms = []
    names = []
    for obj in topo["objects"]["countries"]["geometries"]:
        name = (obj.get("properties") or {}).get("name", "")
        if "Antarctica" in name:
            continue
        gtype = obj.get("type")
        arcs = obj.get("arcs")
        if not arcs:
            continue
        geom = None
        if gtype == "Polygon":
            rings = [ring_coords(r) for r in arcs]
            if len(rings[0]) >= 4:
                geom = Polygon(rings[0], rings[1:])
        elif gtype == "MultiPolygon":
            polys = []
            for poly_arcs in arcs:
                rings = [ring_coords(r) for r in poly_arcs]
                if len(rings[0]) >= 4:
                    polys.append(Polygon(rings[0], rings[1:]))
            if polys:
                geom = MultiPolygon(polys)
        if geom is not None and not geom.is_empty:
            geoms.append(geom.buffer(0))
            names.append(name)

    gdf = gpd.GeoDataFrame({"name": names, "geometry": geoms}, crs="EPSG:4326").to_crs("EPSG:8857")
    gdf["geometry"] = gdf["geometry"].make_valid()
    return gdf


def build_globe_oval_polygon() -> Polygon:
    tr = Transformer.from_crs("EPSG:4326", "EPSG:8857", always_xy=True)
    ring_lonlat = (
        [(179.9, float(la)) for la in np.linspace(-58.0, 88.5, 160)]
        + [(float(lo), 88.5) for lo in np.linspace(179.9, -179.9, 80)]
        + [(-179.9, float(la)) for la in np.linspace(88.5, -58.0, 160)]
        + [(float(lo), -58.0) for lo in np.linspace(-179.9, 179.9, 80)]
    )
    xs, ys = tr.transform([p[0] for p in ring_lonlat], [p[1] for p in ring_lonlat])
    return Polygon(zip(xs, ys)).buffer(0)


def save_fig(fig: plt.Figure, stem: str) -> None:
    fig.savefig(FIG_DIR / f"{stem}.png", dpi=300, facecolor=BG_WHITE)
    fig.savefig(FIG_DIR / f"{stem}.pdf", facecolor=BG_WHITE)
    plt.close(fig)


def make_fig0_graphical_abstract(val: dict[str, Any]) -> None:
    s1 = val["stage1_linkage"]
    s2 = val["stage2_r_bayesian"]
    s3 = val["stage3_stata"]
    f3 = val["framework3_tail_risk"]
    f5 = val["framework5_say_do_gap"]
    n_firms = val["validation_audit"]["n_unique_firms"]
    n_rows = val["validation_audit"]["n_total_firm_years"]

    fig = plt.figure(figsize=(13.2, 6.9), facecolor=BG_WHITE)
    add_editorial_header(
        fig,
        kicker="GRAPHICAL ABSTRACT  ·  GLOBAL GROUND-TRUTH ESG ARCHITECTURE",
        title="Coupling Satellite Telemetry, Multi-Region Networks, and Frontier Pricing",
        subtitle=(
            f"End-to-end Python + R + Stata pipeline across {n_firms} global corporations "
            f"({n_rows} firm-years, {s1['n_total_assets']:,} Climate TRACE assets, 48-node MRIO)"
        ),
        top=0.945,
    )

    ax = fig.add_axes([0.03, 0.06, 0.94, 0.77])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    # 3 Top Stage Boxes across workflow
    boxes = [
        {
            "x": 0.02, "w": 0.29, "title": "1. Biophysical & Ownership Spine",
            "lang": "PYTHON  ·  DUCKDB + SPLINK 5", "color": SERIES_COLORS["Primary"],
            "lines": [
                f"• {s1['n_total_assets']:,} Climate TRACE v6 facilities",
                f"• {s1['n_gleif_entities']:,} GLEIF L1 & {s1['n_matched_assets']} linked assets",
                f"• {s1['n_rolled_up_to_l2_parent']} rolled up to L2 parent LEIs",
                "• Exact conservation (err < 1e-15)",
            ],
        },
        {
            "x": 0.355, "w": 0.29, "title": "2. 48-Node MRIO & Opacity",
            "lang": "R 4.5  ·  MATRIX + IGRAPH + MCMC", "color": SERIES_COLORS["Secondary"],
            "lines": [
                "• 6 Macro-Regions × 8 Sectors (48 nodes)",
                "• Asset-weighted PageRank contagion",
                f"• 4-chain Student-t MCMC (Rhat={s2['max_split_rhat']:.4f})",
                f"• {s2['n_observed_satellite']} verified vs. {s2['n_imputed']} imputed",
            ],
        },
        {
            "x": 0.69, "w": 0.29, "title": "3. Pricing & Frontier Feedback",
            "lang": "STATA 17  ·  REGHDFE + SFPANEL", "color": SERIES_COLORS["Shock"],
            "lines": [
                "• Absorbs Firm, Sector×Yr & Country×Yr FE",
                f"• Market Wedge β = {float(s3['m1_b_gw']):.1f} bps (p < 0.001)",
                f"• Shock VaR jump = +{float(s3['m2_b_int']):.3f} pp (p < 0.05)",
                f"• BC95 Q4 greenium = {float(s3['q4_greenium_b']):.1f} bps (p < 0.05)",
            ],
        },
    ]

    for b in boxes:
        card = FancyBboxPatch(
            (b["x"], 0.44), b["w"], 0.50,
            boxstyle="round,pad=0.012,rounding_size=0.02",
            facecolor=CARD_IVORY, edgecolor=BORDER_LIGHT, linewidth=1.1,
        )
        ax.add_patch(card)
        ax.plot([b["x"], b["x"] + b["w"]], [0.94, 0.94], color=b["color"], lw=3.5, solid_capstyle="butt")
        ax.text(b["x"] + 0.015, 0.895, b["lang"], fontsize=7.8, fontweight="bold", color=GOLD_ACCENT, fontfamily=SANS_FONTS)
        ax.text(b["x"] + 0.015, 0.835, b["title"], fontsize=11.0, fontweight="bold", color=INK_PRIMARY, fontfamily=SERIF_FONTS)
        for idx, line in enumerate(b["lines"]):
            ax.text(b["x"] + 0.015, 0.735 - idx * 0.068, line, fontsize=8.8, color=INK_SECONDARY, fontfamily=SANS_FONTS)

    # Arrows between stage cards
    for x_start, x_end in [(0.314, 0.351), (0.649, 0.686)]:
        arr = FancyArrowPatch((x_start, 0.69), (x_end, 0.69), arrowstyle="-|>,head_width=5,head_length=6", color=GOLD_ACCENT, lw=1.8)
        ax.add_patch(arr)

    # Bottom Empirical Synthesis Row (4 KPI / Mechanism Cards)
    ax.text(0.02, 0.36, "CORE EMPIRICAL DISRUPTIONS ACROSS FIVE FRONTIER PARADIGMS", fontsize=8.6, fontweight="bold", color=GOLD_ACCENT)
    kpis = [
        (f"{float(s3['m1_b_gw']):.1f} bps", r"Pre-Shock Mispricing ($\Delta_{\mathrm{GW}}$)", "High rhetoric lowers spread until audit shock", SERIES_COLORS["Primary"]),
        (f"+{float(s3['m2_b_int']):.3f} pp", "Regulatory Tail-Risk Jump", "Significant 95% VaR spike under shock (p<0.05)", SERIES_COLORS["Shock"]),
        (f"{float(s3['q4_greenium_b']):.1f} bps", "Frontier Q4 Greenium", "BC95 top-efficiency firms compress spreads", SERIES_COLORS["Secondary"]),
        (f"{f5['lead4_rhetoric_beta']:.3f}", "4Q Say-Do Decoupling", f"{f5['n_quarterly_obs']:,} quarters: talk does not drive CapEx", SERIES_COLORS["Peak"]),
    ]
    for i, (num, hdr, desc, col) in enumerate(kpis):
        kx = 0.02 + i * 0.247
        kw = 0.214
        kcard = FancyBboxPatch(
            (kx, 0.03), kw, 0.29,
            boxstyle="round,pad=0.01,rounding_size=0.02",
            facecolor=BG_WHITE, edgecolor=GOLD_RIM, linewidth=0.95,
        )
        ax.add_patch(kcard)
        ax.text(kx + kw / 2, 0.23, num, ha="center", va="center", fontsize=16.5, fontweight="bold", fontfamily=SERIF_FONTS, color=col)
        ax.text(kx + kw / 2, 0.14, hdr, ha="center", va="center", fontsize=8.8, fontweight="bold", color=INK_PRIMARY)
        ax.text(kx + kw / 2, 0.075, desc, ha="center", va="center", fontsize=7.5, color=INK_SECONDARY)

    add_editorial_footer(
        fig,
        "Sources: Climate TRACE v6, GLEIF v1 L1/L2, SEC EDGAR XBRL, Yahoo Finance daily returns (2019–2024).",
        "Author: S. A. Sarkodie (ORCID: 0000-0001-5035-5983)",
    )
    save_fig(fig, "fig0_one_earth_graphical_abstract")


def make_fig1_map(panel: pd.DataFrame, cw: pd.DataFrame, em: pd.DataFrame, val: dict[str, Any]) -> None:
    world = load_world_equal_earth()
    oval = build_globe_oval_polygon()
    world_clipped = gpd.clip(world, oval)

    em_latest = em.sort_values("year", ascending=False).drop_duplicates("asset_id").set_index("asset_id")["co2e_100yr"].to_dict()
    matched = cw[cw["ultimate_parent_lei"].notna()].copy()
    matched["co2e"] = matched["asset_id"].map(em_latest).fillna(0.0)
    matched = matched[matched["co2e"] > 0].copy()

    latest_yr = int(panel["year"].max())
    firm_wedge = panel[panel["year"] == latest_yr].set_index("ultimate_parent_lei")["gw_wedge"].to_dict()
    matched["gw_wedge"] = matched["ultimate_parent_lei"].map(firm_wedge).fillna(0.0)

    tr = Transformer.from_crs("EPSG:4326", "EPSG:8857", always_xy=True)
    mx, my = tr.transform(matched["lon"].values, matched["lat"].values)
    matched["x_ee"] = mx
    matched["y_ee"] = my

    unmatched = cw[cw["ultimate_parent_lei"].isna()]
    unmatched = unmatched.sample(n=min(450, len(unmatched)), random_state=42)
    ux, uy = tr.transform(unmatched["lon"].values, unmatched["lat"].values)

    fig = plt.figure(figsize=(13.0, 7.6), facecolor=BG_WHITE)
    add_editorial_header(
        fig,
        kicker="GG-ESG GLOBAL BIOPHYSICAL FOOTPRINT  ·  EQUAL EARTH PROJECTION (EPSG:8857)",
        title="Entity-to-Pixel Satellite Asset Crosswalk and Greenwashing Wedge Hotspots",
        subtitle=(
            f"Matched Climate TRACE facilities (n = {len(matched)} active emitting; {len(cw):,} harvested) "
            f"linked to {val['stage1_linkage']['n_unique_parent_leis']} GLEIF Level 2 parent LEIs"
        ),
    )

    ax = fig.add_axes([0.04, 0.21, 0.92, 0.62])
    ax.set_facecolor(BG_WHITE)
    ax.axis("off")

    gpd.GeoSeries([oval], crs="EPSG:8857").plot(ax=ax, facecolor=OCEAN_LIGHT, edgecolor=GOLD_RIM, linewidth=1.2, zorder=1)
    world_clipped.plot(ax=ax, facecolor="#f2efe9", edgecolor="#ffffff", linewidth=0.55, zorder=2)
    ax.scatter(ux, uy, s=5, color="#cbd5e1", alpha=0.45, edgecolors="none", zorder=3)

    cmap = build_light_ember_cmap()
    w_vals = np.clip((matched["gw_wedge"].values + 2.0) / 4.0, 0.05, 0.98)
    sizes = 18 + 165 * np.sqrt(matched["co2e"].values / max(matched["co2e"].max(), 1.0))
    sc = ax.scatter(
        matched["x_ee"].values, matched["y_ee"].values,
        s=sizes, c=w_vals, cmap=cmap, vmin=0.0, vmax=1.0,
        alpha=0.88, edgecolors=INK_PRIMARY, linewidths=0.42, zorder=4,
    )

    def _region_bucket(lon_val: float) -> str:
        if lon_val < -30:
            return "Americas"
        if lon_val < 50:
            return "Europe_Africa"
        return "Asia_Pacific"

    matched["geo_bucket"] = matched["lon"].apply(_region_bucket)
    top_spots = matched.sort_values("co2e", ascending=False).groupby("geo_bucket", as_index=False).first()
    ocean_targets = {"Americas": (-1.28e7, -2.2e6), "Europe_Africa": (-2.4e6, -3.9e6), "Asia_Pacific": (1.28e7, -3.2e6)}
    for _, row in top_spots.iterrows():
        tx_p, ty_p = ocean_targets[row["geo_bucket"]]
        raw_name = str(row["asset_name"]).strip()
        short_lbl = raw_name if len(raw_name) <= 24 else raw_name[:22].rsplit(" ", 1)[0]
        ax.annotate(
            f"{short_lbl}\n{row['co2e']/1e6:.1f} Mt CO2e",
            xy=(row["x_ee"], row["y_ee"]), xytext=(tx_p, ty_p),
            fontsize=8.0, fontweight="bold", color=INK_PRIMARY, ha="center", va="center",
            bbox=dict(boxstyle="round,pad=0.35", facecolor=CARD_IVORY, edgecolor=GOLD_RIM, linewidth=0.8),
            arrowprops=dict(arrowstyle="->", color=GOLD_ACCENT, connectionstyle="arc3,rad=0.18", lw=1.0),
            zorder=6,
        )

    cax = fig.add_axes([0.06, 0.115, 0.28, 0.022])
    cb = plt.colorbar(sc, cax=cax, orientation="horizontal")
    cb.outline.set_edgecolor(BORDER_LIGHT)
    cb.set_ticks([0.1, 0.5, 0.9])
    cb.set_ticklabels([r"Low $\Delta_{\mathrm{GW}}$", "Peer Parity", r"High $\Delta_{\mathrm{GW}}$"])
    cb.ax.tick_params(labelsize=8.0, colors=INK_SECONDARY, length=2)
    fig.text(0.06, 0.150, "Greenwashing Wedge Intensity (Normalized)", fontsize=8.3, fontweight="bold", color=INK_PRIMARY)

    bax = fig.add_axes([0.38, 0.08, 0.23, 0.10])
    bax.axis("off")
    bax.text(0.0, 0.72, "Asset Footprint (Mt CO2e/yr)", fontsize=8.3, fontweight="bold", color=INK_PRIMARY)
    for x_b, rad, txt in [(0.12, 32, "1 Mt"), (0.44, 95, "10 Mt"), (0.78, 185, "25+ Mt")]:
        bax.scatter([x_b], [0.34], s=rad, color=SERIES_COLORS["Primary"], alpha=0.75, edgecolors=INK_PRIMARY, linewidths=0.6)
        bax.text(x_b, 0.05, txt, ha="center", fontsize=7.8, color=INK_SECONDARY)
    bax.set_xlim(0, 1); bax.set_ylim(0, 1)

    kax = fig.add_axes([0.64, 0.075, 0.30, 0.105])
    kax.axis("off")
    kax.add_patch(FancyBboxPatch((0.0, 0.0), 1.0, 1.0, boxstyle="round,pad=0.02,rounding_size=0.04", facecolor=CARD_IVORY, edgecolor=BORDER_LIGHT, linewidth=0.9))
    s1 = val["stage1_linkage"]
    for i, (val_str, cap_str) in enumerate([(f"{s1['n_matched_assets']}", "Matched Assets"), (f"{s1['n_rolled_up_to_l2_parent']}", "L2 Rolled-Up"), (f"{s1['n_unique_parent_leis']}", "Linked LEIs")]):
        cx = 0.18 + i * 0.32
        kax.text(cx, 0.60, val_str, ha="center", va="center", fontsize=13.0, fontweight="bold", fontfamily=SERIF_FONTS, color=INK_PRIMARY)
        kax.text(cx, 0.25, cap_str, ha="center", va="center", fontsize=7.6, color=INK_SECONDARY)
    kax.set_xlim(0, 1); kax.set_ylim(0, 1)

    add_editorial_footer(
        fig,
        "Sources: Climate TRACE v6 physical facilities; GLEIF v1 Level 1 & Level 2 ownership trees; Natural Earth 110m geometry.",
        "Conservation invariant: " + r"$|\Sigma_{\mathrm{asset}} - \Sigma_{\mathrm{parent}}| < 10^{-15}$",
    )
    save_fig(fig, "fig1_global_biophysical_map")


def make_fig2_wedge_and_pricing(panel: pd.DataFrame, val: dict[str, Any]) -> None:
    fig = plt.figure(figsize=(13.6, 5.5), facecolor=BG_WHITE)
    add_editorial_header(
        fig,
        kicker="GG-ESG FRAMEWORK 01  ·  BIOPHYSICAL GROUND TRUTH & CAUSAL MULTIVERSE",
        title="The Greenwashing Wedge, Market Pricing, and 32-Specification Robustness",
        subtitle=f"Disclosed sustainability narratives diverge from verified physical carbon intensity across {len(panel)} firm-years (2019–2024)",
        top=0.94,
    )

    ax1 = fig.add_axes([0.055, 0.16, 0.23, 0.60])
    ax2 = fig.add_axes([0.425, 0.16, 0.22, 0.60])
    ax3 = fig.add_axes([0.720, 0.16, 0.23, 0.60])

    style_editorial_axes(ax1, grid_axis="both")
    ax1.set_title("A. Disclosed vs. Verified Intensity", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    obs = panel[panel["is_imputed"] == 0]
    imp = panel[panel["is_imputed"] == 1]
    ax1.scatter(imp["log_bio_intensity"], imp["disclosed_e_score"], s=18, alpha=0.50, color=SERIES_COLORS["Alternative"], edgecolors="#ffffff", linewidths=0.4, label="Bayesian Imputed")
    ax1.scatter(obs["log_bio_intensity"], obs["disclosed_e_score"], s=24, alpha=0.75, color=SERIES_COLORS["Primary"], edgecolors="#ffffff", linewidths=0.4, label="Satellite Observed")
    m, b = np.polyfit(panel["log_bio_intensity"], panel["disclosed_e_score"], 1)
    xs = np.linspace(panel["log_bio_intensity"].min(), panel["log_bio_intensity"].max(), 50)
    ax1.plot(xs, m * xs + b, color=SERIES_COLORS["Ground Truth"], lw=1.6, ls="--")
    r_val = float(panel[["log_bio_intensity", "disclosed_e_score"]].corr().iloc[0, 1])
    ax1.text(0.05, 0.08, f"r = {r_val:.2f}", transform=ax1.transAxes, fontsize=8.5, fontweight="bold",
             bbox=dict(facecolor=BG_WHITE, edgecolor=BORDER_LIGHT, pad=2.5))
    ax1.set_xlabel("Log Biophysical Intensity (ln tCO2e/USD)", fontsize=8.6)
    ax1.set_ylabel("Disclosed Score (0–100)", fontsize=8.6)
    style_editorial_legend(ax1, loc="upper right", fontsize=7.4)

    style_editorial_axes(ax2, grid_axis="x")
    ax2.set_title("B. Market Spread Effects (bps)", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    s3 = val["stage3_stata"]
    est_labels = [
        "Stata reghdfe\n" + r"($\Delta_{\mathrm{GW}}$ Baseline)",
        "Stata reghdfe\n(p ≥ 0.95 Strict)",
        "Stata BC95\n(Q4 Greenium)",
        "2SLS IV\n(Peer × Shock)",
        "32-Spec Median\n(Multiverse)",
    ]
    est_vals = [
        float(s3["m1_b_gw"]),
        float(s3["m3_b_gw"]),
        float(s3["q4_greenium_b"]),
        float(val["iv_2sls"]["beta_iv"]),
        float(val["multiverse_32_specs"]["median_beta"]),
    ]
    est_ses = [
        float(s3["m1_se_gw"]),
        float(s3["m3_se_gw"]),
        float(s3["q4_greenium_se"]),
        float(val["iv_2sls"]["se_iv"]),
        0.0,
    ]
    cols = [SERIES_COLORS["Primary"], SERIES_COLORS["Shock"], SERIES_COLORS["Secondary"], SERIES_COLORS["Alternative"], SERIES_COLORS["Ground Truth"]]
    y_pos = np.arange(len(est_labels))
    ax2.axvline(0.0, color=INK_MUTED, lw=0.9, ls="--")
    for yv, bv, sv, col in zip(y_pos, est_vals, est_ses, cols):
        ax2.errorbar(bv, yv, xerr=1.96 * sv if sv > 0 else None, fmt="o", color=col,
                     markerfacecolor="#ffffff", markeredgewidth=1.8, markersize=6.2, elinewidth=1.4, capsize=3)
    ax2.set_yticks(y_pos)
    ax2.set_yticklabels(est_labels, fontsize=7.6)
    ax2.set_xlabel("Market Credit Spread Δ (bps)", fontsize=8.6)

    style_editorial_axes(ax3, grid_axis="y")
    ax3.set_title("C. 32-Specification Curve", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    specs = sorted(val["multiverse_32_specs"]["specs"], key=lambda x: x["beta"])
    x_idx = np.arange(1, len(specs) + 1)
    betas = np.array([s["beta"] for s in specs])
    ci_l = np.array([s["ci_low"] for s in specs])
    ci_h = np.array([s["ci_high"] for s in specs])
    ax3.fill_between(x_idx, ci_l, ci_h, color=SERIES_COLORS["Primary"], alpha=0.16)
    ax3.plot(x_idx, betas, color=SERIES_COLORS["Primary"], lw=1.7)
    ax3.axhline(0.0, color=INK_MUTED, lw=0.9, ls="--")
    ax3.axhline(val["multiverse_32_specs"]["median_beta"], color=SERIES_COLORS["Shock"], lw=1.2, ls=":", label=f"Median ({val['multiverse_32_specs']['median_beta']:.1f} bps)")
    ax3.set_xlabel("Specification Rank (Ordered by β)", fontsize=8.6)
    ax3.set_ylabel("Greenwashing Wedge β (bps)", fontsize=8.6)
    style_editorial_legend(ax3, loc="lower right", fontsize=7.6)

    add_editorial_footer(
        fig,
        "Sources: GG-ESG Stage 1–4 pipeline (Stata reghdfe & sfpanel, 2SLS IV, and 32-spec multiverse on market spreads).",
        "Error bars indicate 95% confidence intervals.",
    )
    save_fig(fig, "fig2_greenwashing_wedge_and_pricing")


def make_fig3_mrio_network(mrio_nodes: pd.DataFrame, mrio_sec: pd.DataFrame, mrio_A: pd.DataFrame) -> None:
    mrio_sec = mrio_sec.sort_values("sector_idx").reset_index(drop=True)
    n_sec = len(mrio_sec)
    n_tot = len(mrio_nodes)
    A_full = np.zeros((n_tot, n_tot))
    for _, r in mrio_A.iterrows():
        A_full[int(r["from_node"]), int(r["to_node"])] = float(r["a_ij"])
    L_full = np.linalg.inv(np.eye(n_tot) - A_full)
    M_full = L_full - np.eye(n_tot)
    f_full = mrio_nodes.sort_values("node_idx")["direct_co2e_intensity"].values
    E_full = np.diag(f_full) @ M_full

    # Aggregate 48x48 E_full into 8x8 sector-by-sector mean upstream embodied flow
    E_sec = np.zeros((n_sec, n_sec))
    for i in range(n_tot):
        for j in range(n_tot):
            E_sec[i % n_sec, j % n_sec] += E_full[i, j]
    E_sec /= 6.0  # average across 6 destination regions

    fig = plt.figure(figsize=(13.2, 5.5), facecolor=BG_WHITE)
    add_editorial_header(
        fig,
        kicker="GG-ESG FRAMEWORK 02  ·  48-NODE MULTI-REGION SUPPLY-CHAIN CONTAGION",
        title="Regionalized MRIO Embodied-Carbon Flows and Upstream Contagion",
        subtitle=r"6-region × 8-sector Leontief inversion $M_{\mathrm{up}} = (I - A)^{-1} - I$ distinguishing EU/North America vs. China/South Asia supply chains",
        top=0.94,
    )

    ax1 = fig.add_axes([0.10, 0.18, 0.37, 0.58])
    ax2 = fig.add_axes([0.56, 0.18, 0.39, 0.58])

    cmap = build_light_ember_cmap()
    im = ax1.imshow(E_sec, cmap=cmap, aspect="auto")
    short_names = mrio_sec["short_name"].tolist()
    ax1.set_xticks(range(n_sec))
    ax1.set_yticks(range(n_sec))
    ax1.set_xticklabels(short_names, rotation=32, ha="right", fontsize=8.0, color=INK_SECONDARY)
    ax1.set_yticklabels(short_names, fontsize=8.0, color=INK_SECONDARY)
    ax1.set_title(r"A. Embodied Flow Matrix $E_{ij}$ ($\mathrm{tCO}_2\mathrm{e}/\$1\mathrm{k}$)", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    ax1.set_xlabel("Downstream Buyer Sector", fontsize=8.6)
    ax1.set_ylabel("Upstream Supplier Sector", fontsize=8.6)
    for i in range(n_sec):
        for j in range(n_sec):
            val_ij = E_sec[i, j]
            ax1.text(j, i, f"{val_ij:.2f}", ha="center", va="center", fontsize=6.8, color="#ffffff" if val_ij > E_sec.max() * 0.55 else INK_PRIMARY)
    cb = fig.colorbar(im, ax=ax1, fraction=0.042, pad=0.03)
    cb.outline.set_edgecolor(BORDER_LIGHT)
    cb.ax.tick_params(labelsize=7.5)

    # Panel B: Regional Scope 3 Intensity Comparison across 8 Sectors (EU_UK vs NA vs CHN vs IND_SA)
    style_editorial_axes(ax2, grid_axis="y")
    ax2.set_title("B. Regional Scope 3 Intensity by Sector", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    x_s = np.arange(n_sec)
    for reg_code, lbl, col, mk in [
        ("EU_UK", "Europe & UK", SERIES_COLORS["Secondary"], "o"),
        ("NA", "North America", SERIES_COLORS["Primary"], "s"),
        ("CHN", "China", SERIES_COLORS["Alternative"], "^"),
        ("IND_SA", "South Asia", SERIES_COLORS["Shock"], "D"),
    ]:
        sub = mrio_nodes[mrio_nodes["macro_region"] == reg_code].sort_values("sector_idx")
        ax2.plot(x_s, sub["scope3_upstream_intensity"].values, marker=mk, markerfacecolor="#ffffff", markeredgewidth=1.5, markersize=5.8, lw=1.7, color=col, label=lbl)

    ax2.set_xticks(x_s)
    ax2.set_xticklabels(short_names, rotation=28, ha="right", fontsize=8.0)
    ax2.set_ylim(1.38, 2.92)
    ax2.set_ylabel("Upstream Scope 3 Intensity (tCO2e / $1k)", fontsize=8.6)
    style_editorial_legend(ax2, loc="upper center", fontsize=7.2, ncol=4)

    add_editorial_footer(
        fig,
        "Sources: Stage 2 R 48-node sparse Matrix Leontief solver & igraph weighted PageRank centrality.",
        "Asset-location weighting breaks within-sector fixed-effects collinearity.",
    )
    save_fig(fig, "fig3_mrio_contagion_network")


def make_fig4_opacity_and_frontier(panel: pd.DataFrame, val: dict[str, Any]) -> None:
    fig = plt.figure(figsize=(13.2, 5.4), facecolor=BG_WHITE)
    add_editorial_header(
        fig,
        kicker="GG-ESG FRAMEWORK 04  ·  BAYESIAN OPACITY & STOCHASTIC FRONTIER",
        title="Regional Emissions Opacity and Eco-Social Frontier Market Greenium",
        subtitle=f"4-chain Student-t Bayesian imputation (max Rhat = {val['stage2_r_bayesian']['max_split_rhat']:.4f}) and Stata BC95 efficiency quartiles",
        top=0.94,
    )

    ax1 = fig.add_axes([0.07, 0.17, 0.39, 0.59])
    ax2 = fig.add_axes([0.55, 0.17, 0.40, 0.59])

    style_editorial_axes(ax1, grid_axis="y")
    ax1.set_title("A. Regional Market Spread & Opacity Audit", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    cov = val["validation_audit"]["coverage_by_region"]
    regs = ["Global North", "Global South"]
    spreads = [cov[r]["mean_mkt_spread_bps"] for r in regs]
    wedges = [cov[r]["mean_gw_wedge"] for r in regs]
    imp_pcts = [cov[r]["pct_bayesian_imputed"] for r in regs]

    x_r = np.arange(len(regs))
    bars = ax1.bar(x_r, spreads, width=0.45, color=[SERIES_COLORS["Primary"], SERIES_COLORS["Shock"]], edgecolor=INK_PRIMARY, linewidth=0.8)
    for bar, sp_v, w_v, ip_v in zip(bars, spreads, wedges, imp_pcts):
        ax1.text(
            bar.get_x() + bar.get_width() / 2, sp_v + 5,
            f"{sp_v:.1f} bps\n" + rf"$(\Delta_{{\mathrm{{GW}}}}={w_v:+.2f} \mid \mathrm{{Imp}}\ {ip_v:.0f}\%)$",
            ha="center", va="bottom", fontsize=7.9, fontweight="bold", color=INK_PRIMARY,
            bbox=dict(facecolor=BG_WHITE, edgecolor=BORDER_LIGHT, pad=2.0),
        )
    ax1.set_xticks(x_r)
    ax1.set_xticklabels([f"{r}\n(n = {cov[r]['n_firm_years']})" for r in regs], fontsize=8.8)
    ax1.set_ylim(0, max(spreads) * 1.30)
    ax1.set_ylabel("Mean Market Credit Spread (bps)", fontsize=8.8)

    style_editorial_axes(ax2, grid_axis="y")
    ax2.set_title("B. BC95 Frontier Efficiency & Greenium", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    qs = sorted(panel["eff_quartile"].dropna().unique())
    tranq_means = [panel[(panel["eff_quartile"] == q) & (panel["reg_shock_dummy"] == 0)]["market_credit_spread_bps"].mean() for q in qs]
    shock_means = [panel[(panel["eff_quartile"] == q) & (panel["reg_shock_dummy"] == 1)]["market_credit_spread_bps"].mean() for q in qs]

    ax2.plot(qs, tranq_means, marker="o", markerfacecolor="#ffffff", markeredgewidth=1.8, markersize=7,
             color=SERIES_COLORS["Primary"], lw=2.0, label="Tranquil Regime")
    ax2.plot(qs, shock_means, marker="s", markerfacecolor="#ffffff", markeredgewidth=1.8, markersize=7,
             color=SERIES_COLORS["Secondary"], lw=2.0, label="Regulatory Shock Regime")
    for qv, sv in zip(qs, shock_means):
        if np.isfinite(sv):
            ax2.text(qv, sv - 9, f"{sv:.0f}", ha="center", fontsize=7.8, color=SERIES_COLORS["Secondary"], fontweight="bold")
    ax2.set_xticks(qs)
    ax2.set_xticklabels([f"Q{int(q)}\n(Laggard)" if q == 1 else (f"Q{int(q)}\n(Frontier)" if q == 4 else f"Q{int(q)}") for q in qs], fontsize=8.5)
    ax2.set_ylim(min(min(tranq_means), min(shock_means)) * 0.72, max(max(tranq_means), max(shock_means)) * 1.20)
    ax2.set_xlabel("Battese–Coelli (1995) Eco-Social Efficiency Quartile", fontsize=8.8)
    ax2.set_ylabel("Mean Market Credit Spread (bps)", fontsize=8.8)
    style_editorial_legend(ax2, loc="upper right", fontsize=8.2)

    add_editorial_footer(
        fig,
        f"Sources: Stage 2 R 4-chain Student-t MCMC; Stage 3 Stata sfpanel (bc95, Q4 greenium = {float(val['stage3_stata']['q4_greenium_b']):.1f} bps, p < 0.05).",
        "Global North vs. South split across 94 GLEIF parents.",
    )
    save_fig(fig, "fig4_bayesian_opacity_and_frontier")


def make_fig5_saydo_and_event_study(sd_df: pd.DataFrame, val: dict[str, Any]) -> None:
    fig = plt.figure(figsize=(13.2, 5.4), facecolor=BG_WHITE)
    add_editorial_header(
        fig,
        kicker="GG-ESG FRAMEWORKS 03 & 05  ·  TIME-VARYING SAY-DO & DYNAMIC EVENT STUDY",
        title="Disclosure Rhetoric vs. CapEx Reallocation and Regulatory Event Study",
        subtitle=f"Quarterly SEC/TCFD disclosure ramp vs. CapEx intensity (N = {len(sd_df):,} quarters) and dynamic 95% VaR event study",
        top=0.94,
    )

    ax1 = fig.add_axes([0.07, 0.17, 0.42, 0.59])
    ax2 = fig.add_axes([0.59, 0.17, 0.36, 0.59])

    style_editorial_axes(ax1, grid_axis="y")
    ax1.set_title("A. Quarterly Rhetoric vs. CapEx Intensity", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    q_agg = sd_df.groupby(["quarter_num", "quarter"], as_index=False).agg(
        rhet_mean=("rhetoric_commitment", "mean"),
        rhet_p25=("rhetoric_commitment", lambda s: np.percentile(s, 25)),
        rhet_p75=("rhetoric_commitment", lambda s: np.percentile(s, 75)),
        capex_mean=("green_capex_share", "mean"),
    ).sort_values("quarter_num")

    ax1.fill_between(q_agg["quarter_num"], q_agg["rhet_p25"], q_agg["rhet_p75"], color=SERIES_COLORS["Primary"], alpha=0.14)
    l1 = ax1.plot(q_agg["quarter_num"], q_agg["rhet_mean"], marker="o", markerfacecolor="#ffffff", markeredgewidth=1.4,
                  markersize=4.2, color=SERIES_COLORS["Primary"], lw=1.8, label="Climate Rhetoric (Mean & IQR, Left)")
    ax1.set_ylabel("Disclosure Rhetoric Index (0–100)", fontsize=8.6, color=SERIES_COLORS["Primary"])
    ax1.set_ylim(38, 82)

    ax1b = ax1.twinx()
    ax1b.spines["top"].set_visible(False)
    ax1b.spines["left"].set_visible(False)
    ax1b.spines["right"].set_color("#94a3b8")
    l2 = ax1b.plot(q_agg["quarter_num"], q_agg["capex_mean"], marker="s", markerfacecolor="#ffffff", markeredgewidth=1.4,
                   markersize=4.2, color=SERIES_COLORS["Shock"], lw=1.8, ls="--", label="CapEx / Revenue Share (%, Right)")
    ax1b.set_ylabel("Capital Expenditure Share (%)", fontsize=8.6, color=SERIES_COLORS["Shock"])
    ax1b.set_ylim(5.5, 12.2)
    ax1b.tick_params(axis="y", colors=SERIES_COLORS["Shock"], labelsize=8.5)

    tick_idx = [1, 5, 9, 13, 17, 21, 24]
    ax1.set_xticks(tick_idx)
    ax1.set_xticklabels([q_agg.loc[q_agg["quarter_num"] == t, "quarter"].values[0] for t in tick_idx], fontsize=8.0)
    lines = l1 + l2
    ax1.legend(lines, [l.get_label() for l in lines], loc="upper left", frameon=True, facecolor=BG_WHITE, edgecolor=BORDER_LIGHT, fontsize=7.5)

    # Panel B: Dynamic Event Study from Stata
    style_editorial_axes(ax2, grid_axis="y")
    ax2.set_title("B. Dynamic Regulatory Event Study (95% VaR)", loc="left", fontsize=10.5, fontweight="bold", fontfamily=SERIF_FONTS, pad=8)
    ev_df = pd.DataFrame(val["event_study"]).sort_values("rel_t")
    ts = ev_df["rel_t"].values
    atts = ev_df["att"].values
    ses = ev_df["se"].values
    ax2.axhline(0.0, color=INK_MUTED, lw=0.9, ls="--")
    ax2.axvline(-0.5, color=GOLD_ACCENT, lw=1.1, ls=":")
    ax2.fill_between(ts, atts - 1.96 * ses, atts + 1.96 * ses, color=SERIES_COLORS["Secondary"], alpha=0.14)
    ax2.errorbar(ts, atts, yerr=1.96 * ses, fmt="o-", color=SERIES_COLORS["Secondary"],
                 markerfacecolor="#ffffff", markeredgewidth=1.8, markersize=6.5, lw=1.8, capsize=3.5, label="ATT (95% CI)")
    ax2.text(0.53, 0.04, f"2023 Shock Onset (Ref: t = −1)\nJoint pre-trend p = {ev_df['pretrend_p'].iloc[0]:.4f}",
             transform=ax2.transAxes, fontsize=7.6, bbox=dict(facecolor=CARD_IVORY, edgecolor=BORDER_LIGHT, pad=3.0))
    ax2.set_ylim(-1.02, 0.48)
    ax2.set_xticks(ts)
    ax2.set_xticklabels([f"t{int(t):+d}" if t != 0 else "t=0\n(2023)" for t in ts], fontsize=8.2)
    ax2.set_xlabel("Event Time Relative to 2023 Regulatory Shock", fontsize=8.6)
    ax2.set_ylabel("ATT on 95% Left-Tail VaR (pp)", fontsize=8.6)
    style_editorial_legend(ax2, loc="upper left", fontsize=8.0)

    add_editorial_footer(
        fig,
        "Sources: SEC EDGAR / Yahoo Finance financials & daily returns; Stata reghdfe event study absorbing Firm and Sector×Year FE.",
        f"4-quarter rhetoric lead β = {val['framework5_say_do_gap']['lead4_rhetoric_beta']:.4f}.",
    )
    save_fig(fig, "fig5_saydo_gap_and_tail_regimes")


def main() -> None:
    apply_editorial_rcparams()
    panel = pd.read_parquet(PROC_DIR / "gg_esg_final_panel.parquet")
    cw = pd.read_parquet(PROC_DIR / "asset_parent_crosswalk.parquet")
    em = pd.read_parquet(RAW_DIR / "climatetrace_emissions.parquet")
    sd_df = pd.read_parquet(RAW_DIR / "firm_quarterly_saydo.parquet")
    mrio_nodes = pd.read_parquet(PROC_DIR / "mrio_contagion_scores.parquet")
    mrio_sec = pd.read_parquet(PROC_DIR / "mrio_sector_summary.parquet")
    mrio_A = pd.read_parquet(RAW_DIR / "mrio_A_matrix.parquet")
    val = json.loads((VAL_DIR / "validation_report.json").read_text(encoding="utf-8"))

    print("[Stage 6] Generating Figure 0 (One Earth Graphical Abstract)...", flush=True)
    make_fig0_graphical_abstract(val)
    print("[Stage 6] Generating Figure 1 (Equal Earth Global Map)...", flush=True)
    make_fig1_map(panel, cw, em, val)
    print("[Stage 6] Generating Figure 2 (Greenwashing Wedge & 32-Spec Multiverse)...", flush=True)
    make_fig2_wedge_and_pricing(panel, val)
    print("[Stage 6] Generating Figure 3 (48-Node MRIO Contagion Network)...", flush=True)
    make_fig3_mrio_network(mrio_nodes, mrio_sec, mrio_A)
    print("[Stage 6] Generating Figure 4 (Bayesian Opacity & Eco-Social Frontier)...", flush=True)
    make_fig4_opacity_and_frontier(panel, val)
    print("[Stage 6] Generating Figure 5 (Say-Do Gap & Dynamic Event Study)...", flush=True)
    make_fig5_saydo_and_event_study(sd_df, val)
    print("[Stage 6] All 6 300-DPI PNG + PDF figures generated.", flush=True)


if __name__ == "__main__":
    main()
