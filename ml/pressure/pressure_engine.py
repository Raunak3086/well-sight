"""Formation Pressure, Fracture Gradient, and Operational Drilling Window Engine.

Implements:
1. Analytical Eaton / Bowers / Hubbert-Willis engineering models
2. Supervised XGBoost pressure regressor for depth continuous estimation
3. Drilling margin calculations (Kick margin, Trip margin, Fracture margin)
4. Full depth-indexed well pressure profile generation
"""

import os
import json
import logging
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Tuple, Any

import joblib
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_MODEL_DIR = os.path.join(BASE_DIR, "data", "models", "pressure")
DEFAULT_FIXTURE_PATH = os.path.join(BASE_DIR, "data", "fixtures", "pressure_sample.csv")


# ── Analytical Engineering Calculators ─────────────────────────────

def hydrostatic_pressure_psi(depth_m: float, mud_weight_ppg: float) -> float:
    """Hydrostatic pressure P_hyd = 0.052 * depth_ft * mud_weight_ppg."""
    depth_ft = depth_m * 3.28084
    return 0.052 * depth_ft * mud_weight_ppg


def eaton_pore_pressure(
    depth_m: float,
    sonic_dt_us_ft: float,
    normal_compaction_trend: Optional[float] = None,
    overburden_gradient_ppg: Optional[float] = None,
    normal_pore_pressure_ppg: float = 8.95,
    eaton_exponent: float = 3.0,
) -> float:
    """
    Eaton's Method for pore pressure from sonic travel time:
      PP = OBG - (OBG - P_norm) * (dt_norm / dt)^exponent
    """
    if depth_m <= 0:
        return normal_pore_pressure_ppg

    # Default overburden gradient: compacts from 18.5 at surface to 20.5 ppg at depth
    if overburden_gradient_ppg is None:
        overburden_gradient_ppg = 18.5 + 2.0 * (1.0 - np.exp(-depth_m / 1200.0))

    # Normal compaction trend: dt decreases exponentially with compaction
    if normal_compaction_trend is None:
        normal_compaction_trend = 140.0 * np.exp(-depth_m / 3000.0)

    if sonic_dt_us_ft <= 0:
        return normal_pore_pressure_ppg

    ratio = normal_compaction_trend / sonic_dt_us_ft
    # Ratio <= 1.0 indicates normal or overpressure; bounded
    bounded_ratio = np.clip(ratio, 0.2, 1.2)
    pp = overburden_gradient_ppg - (overburden_gradient_ppg - normal_pore_pressure_ppg) * (bounded_ratio ** eaton_exponent)
    return float(np.clip(pp, 8.5, 17.5))


def fracture_gradient_eaton(
    depth_m: float,
    pore_pressure_ppg: float,
    overburden_gradient_ppg: Optional[float] = None,
    poisson_ratio: float = 0.28,
) -> float:
    """
    Eaton / Hubbert-Willis Fracture Gradient calculation:
      FG = (nu / (1 - nu)) * (OBG - PP) + PP
    """
    if overburden_gradient_ppg is None:
        overburden_gradient_ppg = 18.5 + 2.0 * (1.0 - np.exp(-max(10.0, depth_m) / 1200.0))

    effective_stress_ratio = poisson_ratio / (1.0 - poisson_ratio)
    fg = effective_stress_ratio * (overburden_gradient_ppg - pore_pressure_ppg) + pore_pressure_ppg
    return float(np.clip(fg, pore_pressure_ppg + 1.0, 21.5))


# ── Data Models ───────────────────────────────────────────────────

@dataclass
class PressureProfilePoint:
    depth_m: float
    pore_pressure_ppg: float
    fracture_gradient_ppg: float
    mud_weight_ppg: float
    ecd_ppg: float
    kick_margin_ppg: float
    trip_margin_ppg: float
    fracture_margin_ppg: float

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class PressureProfile:
    well_id: str
    points: List[PressureProfilePoint]
    total_depth_m: float
    model_version: str
    is_demo: bool

    def to_dict(self) -> Dict[str, Any]:
        return {
            "well_id": self.well_id,
            "points": [p.to_dict() for p in self.points],
            "total_depth_m": self.total_depth_m,
            "model_version": self.model_version,
            "is_demo": self.is_demo,
        }


@dataclass
class PressurePredictionResult:
    depth_m: float
    pore_pressure_ppg: float
    fracture_gradient_ppg: float
    mud_weight_ppg: float
    ecd_ppg: float
    kick_margin_ppg: float
    trip_margin_ppg: float
    fracture_margin_ppg: float
    model_version: str
    is_demo: bool

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ── Machine Learning Regressor & Engine ───────────────────────────

PRESSURE_FEATURES = ["depth_m", "normal_compaction_trend", "sonic_dt_us_ft", "overburden_gradient_ppg"]

class PressureEngine:
    """Predicts formation pressures and calculates operational drilling windows."""

    MODEL_VERSION = "pressure-xgb-v1-demo"

    def __init__(self, model_version: str = MODEL_VERSION):
        self.model_version = model_version
        self.model_pp: Optional[Any] = None
        self.model_fg: Optional[Any] = None
        self.is_demo: bool = True
        self.dataset_source: str = "Deterministic Pressure Fixture"
        self.metrics: Dict[str, Any] = {}

    def is_fitted(self) -> bool:
        return self.model_pp is not None and self.model_fg is not None

    def train(
        self,
        df: pd.DataFrame,
        is_demo: bool = True,
        source_name: str = "Deterministic Pressure Fixture",
        test_size: float = 0.20,
    ) -> Dict[str, Any]:
        """Trains dual XGBoost regressors on pore pressure and fracture gradient with an 80/20 train/test split."""
        import xgboost as xgb
        from sklearn.model_selection import train_test_split
        from sklearn.metrics import mean_absolute_error, r2_score
        from sklearn.model_selection import train_test_split

        self.is_demo = is_demo
        self.dataset_source = source_name

        X = df[PRESSURE_FEATURES]
        y_pp = df["pore_pressure_ppg"]
        y_fg = df["fracture_gradient_ppg"]
        X_train, X_test, y_pp_train, y_pp_test, y_fg_train, y_fg_test = train_test_split(
            X, y_pp, y_fg, test_size=0.20, random_state=42
        )

        X_train, X_test, y_pp_train, y_pp_test, y_fg_train, y_fg_test = train_test_split(
            X, y_pp, y_fg, test_size=test_size, random_state=42
        )

        reg_pp = xgb.XGBRegressor(n_estimators=80, max_depth=4, learning_rate=0.08, random_state=42)
        reg_pp.fit(X_train, y_pp_train)
        self.model_pp = reg_pp

        reg_fg = xgb.XGBRegressor(n_estimators=80, max_depth=4, learning_rate=0.08, random_state=42)
        reg_fg.fit(X_train, y_fg_train)
        self.model_fg = reg_fg

<<<<<<< HEAD
        # Evaluate on the 20% holdout test split
        preds_pp_test = reg_pp.predict(X_test)
        preds_fg_test = reg_fg.predict(X_test)

        # In-sample train metrics for comparison
        preds_pp_train = reg_pp.predict(X_train)
        preds_fg_train = reg_fg.predict(X_train)

        self.metrics = {
            "mae_pp": round(float(mean_absolute_error(y_pp_test, preds_pp_test)), 4),
            "r2_pp": round(float(r2_score(y_pp_test, preds_pp_test)), 4),
            "mae_fg": round(float(mean_absolute_error(y_fg_test, preds_fg_test)), 4),
            "r2_fg": round(float(r2_score(y_fg_test, preds_fg_test)), 4),
            "train_mae_pp": round(float(mean_absolute_error(y_pp_train, preds_pp_train)), 4),
            "train_r2_pp": round(float(r2_score(y_pp_train, preds_pp_train)), 4),
            "train_mae_fg": round(float(mean_absolute_error(y_fg_train, preds_fg_train)), 4),
            "train_r2_fg": round(float(r2_score(y_fg_train, preds_fg_train)), 4),
            "test_split": test_size,
            "n_train": len(X_train),
            "n_test": len(X_test),
=======
        train_preds_pp = reg_pp.predict(X_train)
        train_preds_fg = reg_fg.predict(X_train)
        preds_pp = reg_pp.predict(X_test)
        preds_fg = reg_fg.predict(X_test)

        self.metrics = {
            "mae_pp": round(float(mean_absolute_error(y_pp_test, preds_pp)), 4),
            "r2_pp": round(float(r2_score(y_pp_test, preds_pp)), 4),
            "mae_fg": round(float(mean_absolute_error(y_fg_test, preds_fg)), 4),
            "r2_fg": round(float(r2_score(y_fg_test, preds_fg)), 4),
            "train_mae_pp": round(float(mean_absolute_error(y_pp_train, train_preds_pp)), 4),
            "train_mae_fg": round(float(mean_absolute_error(y_fg_train, train_preds_fg)), 4),
            "n_train": len(X_train),
            "n_test": len(X_test),
            "validation_method": "80/20 holdout",
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
            "n_samples": len(df),
        }
        logger.info("Pressure engine trained (80/20 split). Holdout Test Metrics: %s", self.metrics)
        return self.metrics

    def predict(self, frame: Dict[str, Any]) -> PressurePredictionResult:
        """Predicts pore pressure, fracture gradient, and margins at a given depth."""
        depth_m = float(frame.get("depth_m") or frame.get("depth") or 2000.0)
        mw = float(frame.get("mud_weight_ppg") or frame.get("mud_weight_in_ppg") or 11.0)
        ecd = float(frame.get("ecd_ppg") or (mw + 0.4))

        if self.is_fitted():
            nct = float(frame.get("normal_compaction_trend") or (140.0 * np.exp(-depth_m / 3000.0)))
            dt = float(frame.get("sonic_dt_us_ft") or frame.get("dtc") or (nct * 1.1))
            obg = float(frame.get("overburden_gradient_ppg") or (18.5 + 2.0 * (1.0 - np.exp(-depth_m / 1200.0))))
            
            X_input = pd.DataFrame([[depth_m, nct, dt, obg]], columns=PRESSURE_FEATURES)
            pp = float(self.model_pp.predict(X_input)[0])
            fg = float(self.model_fg.predict(X_input)[0])
        else:
            # Fallback to analytical Eaton calculation
            pp = eaton_pore_pressure(depth_m, frame.get("sonic_dt_us_ft", 100.0))
            fg = fracture_gradient_eaton(depth_m, pp)

        kick_margin = round(mw - pp, 2)
        trip_margin = round(mw - pp - 0.5, 2)
        frac_margin = round(fg - ecd, 2)

        return PressurePredictionResult(
            depth_m=round(depth_m, 1),
            pore_pressure_ppg=round(pp, 2),
            fracture_gradient_ppg=round(fg, 2),
            mud_weight_ppg=round(mw, 2),
            ecd_ppg=round(ecd, 2),
            kick_margin_ppg=kick_margin,
            trip_margin_ppg=trip_margin,
            fracture_margin_ppg=frac_margin,
            model_version=self.model_version,
            is_demo=self.is_demo,
        )

    def generate_profile(self, well_id: str, total_depth_m: float = 3500.0, step_m: float = 100.0) -> PressureProfile:
        """Generates continuous depth-indexed pressure profile for visual plotting."""
        points: List[PressureProfilePoint] = []
        depth_grid = list(np.arange(step_m, total_depth_m, step_m))
        if not depth_grid or depth_grid[-1] != total_depth_m:
            depth_grid.append(total_depth_m)

        for d in depth_grid:
            nct = 140.0 * np.exp(-d / 3000.0)
            # Simulated overpressure zone between 2200m and 3200m
            dt = nct * (1.25 if 2200 <= d <= 3200 else 1.0)
            obg = 18.5 + 2.0 * (1.0 - np.exp(-d / 1200.0))

            if self.is_fitted():
                X_row = pd.DataFrame([[d, nct, dt, obg]], columns=PRESSURE_FEATURES)
                pp = float(self.model_pp.predict(X_row)[0])
                fg = float(self.model_fg.predict(X_row)[0])
            else:
                pp = eaton_pore_pressure(d, dt, nct, obg)
                fg = fracture_gradient_eaton(d, pp, obg)

            # Realistic operational mud weight window
            mw = round(pp + 0.8, 2)
            ecd = round(mw + 0.4, 2)

            points.append(
                PressureProfilePoint(
                    depth_m=round(float(d), 1),
                    pore_pressure_ppg=round(pp, 2),
                    fracture_gradient_ppg=round(fg, 2),
                    mud_weight_ppg=mw,
                    ecd_ppg=ecd,
                    kick_margin_ppg=round(mw - pp, 2),
                    trip_margin_ppg=round(mw - pp - 0.5, 2),
                    fracture_margin_ppg=round(fg - ecd, 2),
                )
            )

        return PressureProfile(
            well_id=well_id,
            points=points,
            total_depth_m=round(total_depth_m, 1),
            model_version=self.model_version,
            is_demo=self.is_demo,
        )

    def save(self, model_dir: Optional[str] = None):
        target_dir = model_dir or DEFAULT_MODEL_DIR
        os.makedirs(target_dir, exist_ok=True)
        joblib.dump(self.model_pp, os.path.join(target_dir, "model_pp.joblib"))
        joblib.dump(self.model_fg, os.path.join(target_dir, "model_fg.joblib"))

        meta = {
            "model_version": self.model_version,
            "is_demo": self.is_demo,
            "dataset_source": self.dataset_source,
            "metrics": self.metrics,
        }
        with open(os.path.join(target_dir, "metadata.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2)
        logger.info("Saved pressure engine models to %s", target_dir)

    def load(self, model_dir: Optional[str] = None):
        target_dir = model_dir or DEFAULT_MODEL_DIR
        self.model_pp = joblib.load(os.path.join(target_dir, "model_pp.joblib"))
        self.model_fg = joblib.load(os.path.join(target_dir, "model_fg.joblib"))

        meta_path = os.path.join(target_dir, "metadata.json")
        if os.path.exists(meta_path):
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
            self.model_version = meta.get("model_version", self.MODEL_VERSION)
            self.is_demo = meta.get("is_demo", True)
            self.dataset_source = meta.get("dataset_source", "Deterministic Pressure Fixture")
            self.metrics = meta.get("metrics", {})
        logger.info("Loaded pressure engine from %s", target_dir)


_pressure_engine_instance: Optional[PressureEngine] = None

def get_pressure_engine(force_reload: bool = False) -> PressureEngine:
    """Singleton getter for PressureEngine."""
    global _pressure_engine_instance
    if _pressure_engine_instance is None or force_reload:
        engine = PressureEngine()
        try:
            engine.load()
        except Exception:
            logger.info("No saved pressure model found; training from fixture...")
            df = pd.read_csv(DEFAULT_FIXTURE_PATH)
            engine.train(df, is_demo=True, source_name="Deterministic Pressure Fixture")
            engine.save()
        _pressure_engine_instance = engine
    return _pressure_engine_instance
