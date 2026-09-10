"""Lithology classification ML pipeline calibrated on FORCE 2020 dataset."""

import os
import json
import math
import logging
import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple, Any
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import accuracy_score, f1_score
import joblib

from ml.lithology.force_data_loader import (
    load_force_dataset,
    LITHOLOGY_CLASSES,
    FEATURE_COLUMNS,
    DEFAULT_DATA_DIR,
)

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MODEL_DIR = os.path.join(BASE_DIR, "data", "models", "lithology")

CORE_FEATURES = ["GR", "RHOB", "NPHI", "RDEP", "DTC", "CALI", "PEF"]
ALL_FEATURES = CORE_FEATURES + ["GR_RHOB_ratio", "NPHI_RHOB_diff", "LOG_RDEP"]


def _engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Compute petrophysical crossplot and ratio features."""
    data = df.copy()
    
    # Standardize column naming
    col_map = {c: c.upper() for c in data.columns}
    data.rename(columns=col_map, inplace=True)

    # Impute missing core features with default baselines if absent
    defaults = {"GR": 60.0, "RHOB": 2.45, "NPHI": 0.20, "RDEP": 15.0, "DTC": 85.0, "CALI": 8.5, "PEF": 2.5}
    for col, default_val in defaults.items():
        if col not in data.columns:
            data[col] = default_val
        else:
            data[col] = data[col].fillna(default_val)

    gr = data["GR"].clip(lower=0.0)
    rhob = data["RHOB"].clip(lower=1.0, upper=3.5)
    nphi = data["NPHI"].clip(lower=-0.1, upper=1.0)
    rdep = data["RDEP"].clip(lower=0.1)

    data["GR_RHOB_ratio"] = gr / (rhob + 1e-4)
    # Density porosity assuming sandstone matrix (2.65 g/cc) and fresh water (1.0 g/cc)
    phi_d = (2.65 - rhob) / (2.65 - 1.0)
    data["NPHI_RHOB_diff"] = nphi - phi_d
    data["LOG_RDEP"] = np.log10(rdep)

    return data[ALL_FEATURES]


def _get_classifier():
    """Dynamically get LightGBM, XGBoost, or RandomForest classifier."""
    try:
        import lightgbm as lgb
        return lgb.LGBMClassifier(
            n_estimators=100,
            learning_rate=0.08,
            max_depth=6,
            num_leaves=31,
            random_state=42,
            verbosity=-1,
        ), "LightGBM"
    except ImportError:
        pass

    try:
        import xgboost as xgb
        return xgb.XGBClassifier(
            n_estimators=100,
            learning_rate=0.08,
            max_depth=6,
            random_state=42,
            eval_metric="mlogloss",
        ), "XGBoost"
    except ImportError:
        pass

    from sklearn.ensemble import RandomForestClassifier
    return RandomForestClassifier(
        n_estimators=100,
        max_depth=12,
        random_state=42,
    ), "RandomForest"


def train_lithology_model(
    data_path: Optional[str] = None,
    output_dir: Optional[str] = None,
) -> Dict[str, Any]:
    """Train lithology classification model on FORCE dataset.

    Returns training metrics dictionary.
    """
    target_dir = output_dir or MODEL_DIR
    os.makedirs(target_dir, exist_ok=True)

    logger.info("Loading training data...")
    df = load_force_dataset(data_path)

    # Normalize target column
    target_col = None
    for cand in ["FORCE_2020_LITHO", "LITHOLOGY", "LITHO"]:
        if cand in df.columns:
            target_col = cand
            break

    if not target_col:
        raise ValueError(f"Target lithology column not found in dataset. Columns: {list(df.columns)}")

    df = df.dropna(subset=[target_col]).copy()
    y_raw = df[target_col].astype(str)

    # Engineer features
    X = _engineer_features(df)

    # Encode labels
    le = LabelEncoder()
    y = le.fit_transform(y_raw)

    clf, model_name = _get_classifier()
    logger.info(f"Training lithology model using {model_name} on {len(X)} samples across {len(le.classes_)} classes...")

    clf.fit(X, y)

    y_pred = clf.predict(X)
    acc = float(accuracy_score(y, y_pred))
    f1 = float(f1_score(y, y_pred, average="weighted"))

    # Save artifacts
    model_path = os.path.join(target_dir, "lithology_model.joblib")
    encoder_path = os.path.join(target_dir, "lithology_encoder.joblib")
    metrics_path = os.path.join(target_dir, "lithology_metrics.json")

    joblib.dump(clf, model_path)
    joblib.dump(le, encoder_path)

    metrics = {
        "model_type": model_name,
        "sample_count": len(X),
        "classes": list(le.classes_),
        "accuracy": round(acc, 4),
        "f1_score": round(f1, 4),
        "features": ALL_FEATURES,
    }

    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    logger.info(f"Lithology model saved: accuracy={acc:.4f}, f1={f1:.4f}")
    return metrics


def _heuristic_lithology_predict(gr: float, rhob: float, nphi: float) -> Tuple[str, float]:
    """Petrophysical heuristic fallback when ML artifact is not yet trained."""
    if rhob < 1.8 and nphi > 0.4:
        return "Coal", 0.92
    if gr > 85:
        return "Shale", 0.85
    if gr < 40:
        if rhob > 2.68 and nphi < 0.12:
            return "Limestone", 0.82
        if rhob > 2.80:
            return "Dolomite", 0.80
        return "Sandstone", 0.88
    if 40 <= gr <= 85:
        if rhob > 2.45 and nphi > 0.22:
            return "Marl", 0.72
        return "Sandstone/Shale", 0.75
    return "Sandstone", 0.70


def predict_lithology(
    log_features: Dict[str, Any],
    model_dir: Optional[str] = None,
) -> Dict[str, Any]:
    """Predict lithology given single log depth reading or dict of curves."""
    target_dir = model_dir or MODEL_DIR
    model_path = os.path.join(target_dir, "lithology_model.joblib")
    encoder_path = os.path.join(target_dir, "lithology_encoder.joblib")

    # Map input keys to uppercase
    clean_inputs = {}
    for k, v in log_features.items():
        if v is not None:
            clean_inputs[k.upper()] = float(v)

    gr = clean_inputs.get("GR", 60.0)
    rhob = clean_inputs.get("RHOB", 2.45)
    nphi = clean_inputs.get("NPHI", 0.20)

    if os.path.exists(model_path) and os.path.exists(encoder_path):
        try:
            clf = joblib.load(model_path)
            le = joblib.load(encoder_path)

            input_df = pd.DataFrame([clean_inputs])
            X = _engineer_features(input_df)

            probs = clf.predict_proba(X)[0]
            top_idx = int(np.argmax(probs))
            top_class = str(le.classes_[top_idx])
            confidence = float(probs[top_idx])

            # Class probability dict
            prob_dict = {str(cls_name): round(float(p), 4) for cls_name, p in zip(le.classes_, probs)}

            model_name = getattr(clf, "__class__", type(clf)).__name__
            return {
                "predicted_lithology": top_class,
                "confidence": round(confidence, 4),
                "probabilities": prob_dict,
                "model_type": model_name,
            }
        except Exception as e:
            logger.warning(f"Error executing ML model inference: {e}. Using petrophysical heuristic fallback.")

    # Heuristic fallback
    litho, conf = _heuristic_lithology_predict(gr, rhob, nphi)
    return {
        "predicted_lithology": litho,
        "confidence": conf,
        "probabilities": {litho: conf, "Shale" if litho != "Shale" else "Sandstone": round(1.0 - conf, 2)},
        "model_type": "PetrophysicalHeuristicFallback",
    }
