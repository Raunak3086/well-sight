"""FORCE 2020 Machine Learning Competition dataset loader and synthetic generator.

Reference:
  Bormann et al., 2020 - FORCE Machine Learning Competition with Well Logs.
  GitHub: https://github.com/bolgebrygg/Force-2020-Machine-Learning-competition
"""

import os
import numpy as np
import pandas as pd
from typing import Optional, Dict, List, Tuple

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_DATA_DIR = os.path.join(BASE_DIR, "data", "force2020")

# FORCE 2020 Lithology codes and labels
FORCE_LITHOLOGY_MAP: Dict[int, str] = {
    30000: "Sandstone",
    65030: "Sandstone/Shale",
    65000: "Shale",
    80000: "Limestone",
    74000: "Dolomite",
    70000: "Chalk",
    70032: "Marl",
    88000: "Halite",
    86000: "Anhydrite",
    99000: "Tuff",
    90000: "Coal",
    93000: "Basement",
}

LITHOLOGY_CLASSES: List[str] = [
    "Sandstone",
    "Shale",
    "Limestone",
    "Dolomite",
    "Chalk",
    "Marl",
    "Sandstone/Shale",
    "Coal",
    "Halite",
    "Anhydrite",
    "Tuff",
    "Basement",
]

FEATURE_COLUMNS: List[str] = [
    "DEPTH_MD",
    "CALI",
    "RDEP",
    "RHOB",
    "NPHI",
    "GR",
    "DTC",
    "PEF",
]


def download_instructions() -> str:
    """Returns documentation and instructions on how to download the official FORCE 2020 dataset."""
    return (
        "FORCE 2020 Dataset Instructions:\n"
        "1. Download train.csv and test.csv from the competition repository:\n"
        "   https://github.com/bolgebrygg/Force-2020-Machine-Learning-competition\n"
        "2. Place train.csv under: data/force2020/train.csv\n"
        "3. Run train_lithology_model(data_path='data/force2020/train.csv')\n"
        "When real data is not yet downloaded, synthetic FORCE-calibrated data is automatically used."
    )


def generate_synthetic_force_data(
    n_wells: int = 10,
    n_samples_per_well: int = 250,
    output_path: Optional[str] = None,
    random_state: int = 42,
) -> pd.DataFrame:
    """Generate realistic wireline logs with FORCE 2020 lithology distributions.

    Log signatures reflect petrophysical realities:
    - Sandstone: Low GR (20-60 API), RHOB ~2.3-2.5 g/cc, NPHI ~0.15-0.25, RDEP ~10-100 ohm-m
    - Shale: High GR (85-150 API), RHOB ~2.4-2.7 g/cc, NPHI ~0.30-0.45, RDEP ~2-10 ohm-m
    - Limestone: Low GR (15-40 API), High RHOB ~2.65-2.8 g/cc, Low NPHI ~0.02-0.12, High PEF ~5.0
    - Coal: Very low RHOB (~1.2-1.6 g/cc), very high NPHI (~0.45-0.65), low GR
    - Dolomite: Low GR, RHOB ~2.8-2.9 g/cc, NPHI ~0.08-0.18, PEF ~3.1
    """
    rng = np.random.default_rng(random_state)
    records = []

    litho_signatures = {
        "Sandstone": {"gr": (40, 15), "rhob": (2.35, 0.08), "nphi": (0.20, 0.04), "rdep": (25, 10), "dtc": (80, 10), "cali": (8.5, 0.3), "pef": (2.1, 0.3)},
        "Shale": {"gr": (110, 20), "rhob": (2.55, 0.10), "nphi": (0.35, 0.05), "rdep": (4.5, 2.0), "dtc": (110, 15), "cali": (9.2, 0.6), "pef": (3.2, 0.4)},
        "Limestone": {"gr": (25, 10), "rhob": (2.71, 0.06), "nphi": (0.08, 0.03), "rdep": (80, 30), "dtc": (55, 8), "cali": (8.5, 0.2), "pef": (5.0, 0.4)},
        "Dolomite": {"gr": (22, 8), "rhob": (2.85, 0.07), "nphi": (0.12, 0.03), "rdep": (120, 40), "dtc": (50, 7), "cali": (8.5, 0.2), "pef": (3.1, 0.3)},
        "Chalk": {"gr": (30, 12), "rhob": (2.40, 0.10), "nphi": (0.22, 0.04), "rdep": (30, 12), "dtc": (75, 12), "cali": (8.8, 0.4), "pef": (4.8, 0.5)},
        "Marl": {"gr": (75, 18), "rhob": (2.50, 0.09), "nphi": (0.28, 0.05), "rdep": (12, 5), "dtc": (90, 12), "cali": (9.0, 0.5), "pef": (3.8, 0.5)},
        "Sandstone/Shale": {"gr": (75, 15), "rhob": (2.45, 0.08), "nphi": (0.27, 0.04), "rdep": (15, 6), "dtc": (95, 12), "cali": (8.8, 0.4), "pef": (2.6, 0.4)},
        "Coal": {"gr": (35, 15), "rhob": (1.45, 0.12), "nphi": (0.52, 0.06), "rdep": (50, 20), "dtc": (135, 18), "cali": (9.5, 0.8), "pef": (0.8, 0.2)},
        "Halite": {"gr": (15, 6), "rhob": (2.04, 0.04), "nphi": (0.01, 0.01), "rdep": (250, 50), "dtc": (67, 5), "cali": (8.6, 0.2), "pef": (4.6, 0.3)},
        "Anhydrite": {"gr": (18, 7), "rhob": (2.96, 0.05), "nphi": (0.02, 0.01), "rdep": (200, 40), "dtc": (50, 5), "cali": (8.5, 0.2), "pef": (5.1, 0.3)},
        "Tuff": {"gr": (90, 25), "rhob": (2.30, 0.15), "nphi": (0.24, 0.06), "rdep": (8, 4), "dtc": (105, 15), "cali": (9.1, 0.5), "pef": (3.0, 0.6)},
        "Basement": {"gr": (140, 30), "rhob": (2.75, 0.10), "nphi": (0.05, 0.02), "rdep": (300, 80), "dtc": (48, 6), "cali": (8.5, 0.2), "pef": (4.0, 0.5)},
    }

    available_lithos = list(litho_signatures.keys())
    weights = [0.25, 0.35, 0.10, 0.05, 0.05, 0.05, 0.05, 0.03, 0.02, 0.02, 0.02, 0.01]

    for well_idx in range(1, n_wells + 1):
        well_name = f"WELL-FORCE-{well_idx:02d}"
        depth_start = rng.integers(1200, 2500)

        # Generate block-like lithology layers (geological formations)
        current_depth = float(depth_start)
        for _ in range(n_samples_per_well):
            # Select lithology for layer
            litho = rng.choice(available_lithos, p=weights)
            sig = litho_signatures[litho]

            gr = float(np.clip(rng.normal(sig["gr"][0], sig["gr"][1]), 5.0, 250.0))
            rhob = float(np.clip(rng.normal(sig["rhob"][0], sig["rhob"][1]), 1.1, 3.2))
            nphi = float(np.clip(rng.normal(sig["nphi"][0], sig["nphi"][1]), -0.05, 0.75))
            rdep = float(max(0.2, rng.normal(sig["rdep"][0], sig["rdep"][1])))
            dtc = float(np.clip(rng.normal(sig["dtc"][0], sig["dtc"][1]), 35.0, 180.0))
            cali = float(np.clip(rng.normal(sig["cali"][0], sig["cali"][1]), 6.0, 16.0))
            pef = float(np.clip(rng.normal(sig["pef"][0], sig["pef"][1]), 0.5, 8.0))

            records.append({
                "WELL": well_name,
                "DEPTH_MD": round(current_depth, 2),
                "GR": round(gr, 2),
                "RHOB": round(rhob, 3),
                "NPHI": round(nphi, 3),
                "RDEP": round(rdep, 3),
                "DTC": round(dtc, 2),
                "CALI": round(cali, 2),
                "PEF": round(pef, 2),
                "FORCE_2020_LITHO": litho,
            })
            current_depth += rng.uniform(0.5, 3.0)

    df = pd.DataFrame(records)
    if output_path:
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
        df.to_csv(output_path, index=False)

    return df


def load_force_dataset(data_path: Optional[str] = None) -> pd.DataFrame:
    """Load and preprocess the FORCE 2020 dataset or generate synthetic fallback."""
    p = data_path or os.path.join(DEFAULT_DATA_DIR, "train.csv")
    if os.path.exists(p):
        df = pd.read_csv(p)
        # Normalize column names
        df.columns = [c.strip().upper() for c in df.columns]
        # Standardize lithology column
        if "FORCE_2020_LITHO" not in df.columns and "FORCE_2020_LITHO_FACIES_STYLE_3" in df.columns:
            df["FORCE_2020_LITHO"] = df["FORCE_2020_LITHO_FACIES_STYLE_3"].map(FORCE_LITHOLOGY_MAP)
        return df

    # Fallback to generated dataset
    return generate_synthetic_force_data(n_wells=12, n_samples_per_well=200)
