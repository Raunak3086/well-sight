"""
Synthetic Indian Well Data Generator for well-sight NWIS project
=================================================================

Generates realistic (but SYNTHETIC / NOT REAL) well records for Indian
sedimentary basins (Upper Assam, Assam-Arakan, Cambay, KG Basin) matching
the exact `_structured.json` schema expected by graph/loader.py.

WHY THIS EXISTS:
Real Indian well data (DGH/NDR, OIL, ONGC) is NOT freely downloadable in
bulk - it requires institutional access. This script produces geologically
plausible synthetic wells so you can:
  1. Test/demo your full pipeline (ingestion -> Neo4j -> feature build -> ML)
  2. Show a working prototype with realistic Indian basin parameters
  3. Swap in real OIL data later without changing any downstream code

IMPORTANT: Clearly disclose to judges/evaluators that this data is
synthetic, generated to mimic Assam/Cambay basin geology - not real
OIL/ONGC well records.

USAGE:
    python generate_synthetic_indian_wells.py --num_wells 150 --out data/structured

Each well is written as its own file: data/structured/<well_id>_structured.json
"""

import argparse
import json
import os
import random
from datetime import datetime, timedelta

random.seed(42)  # reproducible synthetic data

# ---------------------------------------------------------------------------
# Basin definitions: realistic geographic + geological envelopes for India
# ---------------------------------------------------------------------------

BASINS = {
    "Upper_Assam": {
        "lat_range": (26.9, 27.6),
        "lon_range": (94.5, 95.6),
        "formations": [
            ("Alluvium", "Clay/Sand", 0, 150),
            ("Girujan Clay", "Clay", 150, 600),
            ("Tipam Sandstone", "Sandstone", 600, 1400),
            ("Barail Group", "Shale/Sandstone", 1400, 2600),
            ("Kopili Shale", "Shale", 2600, 3100),
            ("Sylhet Limestone", "Limestone", 3100, 3600),
        ],
        "pore_pressure_range": (8.9, 11.5),
        "frac_gradient_range": (13.0, 16.5),
        "reactive_shale_formations": ["Girujan Clay", "Kopili Shale"],
        "field_names": ["Nahorkatiya", "Moran", "Lakwa", "Geleki", "Rajgarh", "Jorajan"],
    },
    "Assam_Arakan": {
        "lat_range": (24.0, 25.6),
        "lon_range": (92.5, 93.8),
        "formations": [
            ("Surma Group", "Shale/Sandstone", 0, 900),
            ("Bhuban Formation", "Sandstone", 900, 2200),
            ("Bokabil Formation", "Shale", 2200, 3400),
            ("Barail Group", "Sandstone/Shale", 3400, 4200),
        ],
        "pore_pressure_range": (9.5, 13.8),
        "frac_gradient_range": (14.0, 18.0),
        "reactive_shale_formations": ["Bokabil Formation"],
        "field_names": ["Tripura", "Baramura", "Rokhia", "Konaban"],
    },
    "Cambay": {
        "lat_range": (21.5, 23.8),
        "lon_range": (72.0, 73.3),
        "formations": [
            ("Alluvium", "Clay/Sand", 0, 200),
            ("Kalol Formation", "Sandstone/Shale", 200, 1200),
            ("Kadi Formation", "Sandstone", 1200, 2300),
            ("Cambay Shale", "Shale", 2300, 3000),
            ("Olpad Formation", "Sandstone/Trap", 3000, 3600),
        ],
        "pore_pressure_range": (8.6, 10.8),
        "frac_gradient_range": (12.5, 15.5),
        "reactive_shale_formations": ["Cambay Shale"],
        "field_names": ["Ankleshwar", "Kalol", "Nawagam", "Sanand"],
    },
    "KG_Basin": {
        "lat_range": (15.5, 17.2),
        "lon_range": (81.0, 82.6),
        "formations": [
            ("Deltaic Sediments", "Sand/Clay", 0, 400),
            ("Razole Formation", "Sandstone", 400, 1600),
            "",  # placeholder removed below
        ],
        "pore_pressure_range": (9.0, 15.5),
        "frac_gradient_range": (14.5, 19.5),
        "reactive_shale_formations": ["Raghavapuram Shale"],
        "field_names": ["Razole", "Narsapur", "Tatipaka", "Pasarlapudi"],
    },
}
# Fix KG_Basin formations properly (avoid messy inline placeholder above)
BASINS["KG_Basin"]["formations"] = [
    ("Deltaic Sediments", "Sand/Clay", 0, 400),
    ("Razole Formation", "Sandstone", 400, 1600),
    ("Raghavapuram Shale", "Shale", 1600, 2800),
    ("Golapalli Sandstone", "Sandstone", 2800, 3800),
]

EVENT_TYPES = ["kick", "loss_circulation", "stuck_pipe"]
SEVERITIES = ["low", "medium", "high"]
RIG_TYPES = ["Land Rig", "Jack-up", "Swamp Barge"]
TRAJECTORIES = ["vertical", "directional", "horizontal"]
EQUIPMENT_POOL = [
    "Top Drive", "Rotary Steerable System", "MWD Tool", "LWD Tool",
    "PDC Bit", "Mud Motor", "Solids Control Unit", "BOP Stack 5000psi",
    "BOP Stack 10000psi", "Rotary Table",
]


def rand_date(start_year=2005, end_year=2023):
    start = datetime(start_year, 1, 1)
    end = datetime(end_year, 12, 31)
    delta = end - start
    return (start + timedelta(days=random.randint(0, delta.days))).strftime("%Y-%m-%d")


def generate_well(well_index: int, basin_name: str, basin: dict) -> dict:
    field = random.choice(basin["field_names"])
    well_id = f"OIL-{basin_name.upper()}-{well_index:04d}"
    well_name = f"{field}-{random.randint(1, 40)}"

    lat = round(random.uniform(*basin["lat_range"]), 4)
    lon = round(random.uniform(*basin["lon_range"]), 4)

    max_formation_depth = basin["formations"][-1][3]
    total_depth = round(max_formation_depth * random.uniform(0.85, 1.05), 1)

    pore_pressure = round(random.uniform(*basin["pore_pressure_range"]), 2)
    frac_gradient = round(random.uniform(*basin["frac_gradient_range"]), 2)

    # Formations (trim to total depth)
    formations = []
    for name, litho, top, base in basin["formations"]:
        if top >= total_depth:
            break
        formations.append({
            "name": name,
            "lithology": litho,
            "top_depth_m": top,
            "base_depth_m": min(base, total_depth),
        })

    # Casing program - simple 3-4 string program scaled to TD
    casing_program = [
        {"casing_type": "Conductor", "setting_depth_m": round(total_depth * 0.03, 1), "size_inches": 20.0},
        {"casing_type": "Surface", "setting_depth_m": round(total_depth * 0.18, 1), "size_inches": 13.375},
        {"casing_type": "Intermediate", "setting_depth_m": round(total_depth * 0.55, 1), "size_inches": 9.625},
        {"casing_type": "Production", "setting_depth_m": round(total_depth * 0.95, 1), "size_inches": 7.0},
    ]

    # Drilling events (0-5 events), weighted toward reactive shale zones
    num_events = random.choices([0, 1, 2, 3, 4, 5], weights=[10, 25, 25, 20, 12, 8])[0]
    drilling_events = []
    reactive_names = basin.get("reactive_shale_formations", [])
    reactive_zones = [f for f in formations if f["name"] in reactive_names]

    for _ in range(num_events):
        event_type = random.choice(EVENT_TYPES)
        # Bias depth toward reactive shale zone if one exists and event is stuck_pipe/loss
        if reactive_zones and event_type in ("stuck_pipe", "loss_circulation") and random.random() < 0.6:
            zone = random.choice(reactive_zones)
            depth = round(random.uniform(zone["top_depth_m"], zone["base_depth_m"]), 1)
        else:
            depth = round(random.uniform(200, total_depth * 0.98), 1)

        severity = random.choices(SEVERITIES, weights=[40, 35, 25])[0]
        npt_hours = round({
            "low": random.uniform(1, 8),
            "medium": random.uniform(8, 24),
            "high": random.uniform(24, 96),
        }[severity], 1)

        mud_weight = round(pore_pressure + random.uniform(0.3, 1.8), 2)

        descriptions = {
            "kick": "Influx observed, well shut in, circulated out using driller's method",
            "loss_circulation": "Partial to severe mud losses into formation, LCM pill pumped",
            "stuck_pipe": "Differential/mechanical sticking, worked pipe and pumped pill to free",
        }

        remedial_actions = {
            "kick": "Shut-in well via annular BOP, performed Driller's Method kill with weighted mud",
            "loss_circulation": "Pumped 40 bbl calcium carbonate + mica LCM pill, reduced circulation rate",
            "stuck_pipe": "Worked string with max allowable overpull, spotted pipe-freeing surfactant pill",
        }

        ev_dict = {
            "event_type": event_type,
            "depth_m": depth,
            "description": descriptions[event_type],
            "npt_hours": npt_hours,
            "mud_weight_ppg": mud_weight,
            "severity": severity,
            "remedial_action": remedial_actions[event_type],
        }

        if event_type == "loss_circulation":
            ev_dict["start_depth_m"] = round(depth - random.uniform(2, 8), 1)
            ev_dict["end_depth_m"] = round(depth + random.uniform(5, 20), 1)
            ev_dict["volume_lost_bbl"] = round(random.uniform(25, 280), 1)
            ev_dict["lcm_pill"] = "Mica + CaCO3 (40 bbl)"
        elif event_type == "kick":
            ev_dict["influx_volume_bbl"] = round(random.uniform(5, 35), 1)
            ev_dict["sicp_psi"] = round(random.uniform(250, 850), 1)
            ev_dict["sidpp_psi"] = round(random.uniform(150, 550), 1)
            ev_dict["formation"] = reactive_zones[0]["name"] if reactive_zones else "Tipam Sandstone"

        drilling_events.append(ev_dict)

    equipment = random.sample(EQUIPMENT_POOL, k=random.randint(3, 6))

    # Generate lessons learned text from events for FAISS RAG indexing
    lessons_parts = []
    for ev in drilling_events:
        etype = ev["event_type"].replace("_", " ")
        depth_str = f"{ev['depth_m']}m"
        npt_str = f"{ev['npt_hours']}h NPT"
        sev = ev.get("severity", "medium")
        lessons_parts.append(
            f"{etype.title()} event at {depth_str} ({sev} severity, {npt_str}): "
            f"{ev['description']}. "
            f"Mud weight at event: {ev['mud_weight_ppg']} ppg."
        )
    lessons_learned_text = (
        " | ".join(lessons_parts)
        if lessons_parts
        else f"No significant incidents recorded for {well_name} in {field} field."
    )

    return {
        "well_id": well_id,
        "well_name": well_name,
        "field_name": field,
        "latitude": lat,
        "longitude": lon,
        "spud_date": rand_date(),
        "total_depth_m": total_depth,
        "wellbore_trajectory": random.choice(TRAJECTORIES),
        "rig_type": random.choice(RIG_TYPES),
        "pore_pressure_ppg": pore_pressure,
        "fracture_gradient_ppg": frac_gradient,
        "formations": formations,
        "casing_program": casing_program,
        "drilling_events": drilling_events,
        "equipment": equipment,
        "lessons_learned_text": lessons_learned_text,
        "_synthetic": True,
        "_basin": basin_name,
        "basin": basin_name,
        "operator": "OIL",
        "status": "historical",
        "well_type": "development",
    }


def main():
    parser = argparse.ArgumentParser(description="Generate synthetic Indian well data")
    parser.add_argument("--num_wells", type=int, default=150, help="Total number of wells to generate")
    parser.add_argument("--out", type=str, default="data/structured", help="Output directory")
    args = parser.parse_args()

    os.makedirs(args.out, exist_ok=True)

    basin_names = list(BASINS.keys())
    wells_per_basin = args.num_wells // len(basin_names)
    remainder = args.num_wells % len(basin_names)

    counter = 1
    total_written = 0
    for i, basin_name in enumerate(basin_names):
        n = wells_per_basin + (1 if i < remainder else 0)
        for _ in range(n):
            well = generate_well(counter, basin_name, BASINS[basin_name])
            filename = f"{well['well_id']}_structured.json"
            path = os.path.join(args.out, filename)
            with open(path, "w") as f:
                json.dump(well, f, indent=2)
            counter += 1
            total_written += 1

    print(f"Generated {total_written} synthetic Indian well files in '{args.out}/'")
    print("Basins used:", ", ".join(basin_names))
    print("\nREMINDER: This is SYNTHETIC data mimicking Indian basin geology.")
    print("Disclose this clearly in your SIH demo/report. Replace with real")
    print("OIL/ONGC data (via NDR/DGH or data provided by the PS mentor) when available.")


if __name__ == "__main__":
    main()
