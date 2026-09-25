"""Two-Stage Kick Detection Classifier for eRTMAC-NWIS.

Stage 1: PCA baseline representation of multivariate drilling dynamics.
Stage 2: Supervised XGBoost classifier predicting kick probability with telemetry indicators.
"""

import os
import json
import logging
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Tuple, Any

import joblib
import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

from ml.kick.kick_loader import (
    KICK_FEATURE_COLUMNS,
    DEFAULT_FEATURE_VALUES,
    load_kick_dataset,
)

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_MODEL_DIR = os.path.join(BASE_DIR, "data", "models", "kick")


@dataclass
class KickPredictionResult:
    kick_probability: float
    is_kick_risk: bool
    indicators: List[str]
    model_version: str
    dataset_source: str
    is_demo: bool
    feature_contributions: Dict[str, float]

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class KickDetector:
    """Two-stage kick detection model with PCA and XGBoost."""

    MODEL_VERSION = "kick-xgb-v1-demo"

    def __init__(self, model_version: str = MODEL_VERSION):
        self.model_version = model_version
        self.scaler: Optional[StandardScaler] = None
        self.pca: Optional[PCA] = None
        self.classifier: Optional[Any] = None
        self.feature_names: List[str] = list(KICK_FEATURE_COLUMNS)
        self.is_demo: bool = True
        self.dataset_source: str = "Deterministic Kick Fixture"
        self.metrics: Dict[str, Any] = {}

    def is_fitted(self) -> bool:
        return self.scaler is not None and self.pca is not None and self.classifier is not None

    def train(
        self,
        X: pd.DataFrame,
        y: pd.Series,
        is_demo: bool = True,
        source_name: str = "Deterministic Kick Fixture",
        test_size: float = 0.20,
    ) -> Dict[str, Any]:
<<<<<<< HEAD
        """Fits Scaler, PCA, and XGBoost classifier using an 80/20 train/test split."""
=======
        """Fits the detector and reports metrics on a held-out test partition."""
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
        import xgboost as xgb
        from sklearn.model_selection import train_test_split
        from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
        from sklearn.model_selection import train_test_split

        self.feature_names = list(X.columns)
        self.is_demo = is_demo
        self.dataset_source = source_name

<<<<<<< HEAD
        # 80/20 Stratified Train/Test split to evaluate on unseen holdout telemetry
        strat = y if len(np.unique(y)) > 1 and np.min(pd.Series(y).value_counts()) >= 2 else None
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=test_size, random_state=42, stratify=strat
        )

        # Stage 1: Scale & PCA (fit strictly on 80% training data to prevent data leakage)
=======
        # Keep preprocessing leakage-free: fit it only on the training split.
        stratify = y if y.nunique() > 1 and y.value_counts().min() >= 2 else None
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.20, random_state=42, stratify=stratify
        )

        # Stage 1: Scale & PCA
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
        self.scaler = StandardScaler()
        X_train_scaled = self.scaler.fit_transform(X_train)
        X_test_scaled = self.scaler.transform(X_test)

        n_comp = min(5, X.shape[1])
        self.pca = PCA(n_components=n_comp, random_state=42)
        X_train_pca = self.pca.fit_transform(X_train_scaled)
        X_test_pca = self.pca.transform(X_test_scaled)

        # Concatenate original scaled features and PCA projections for hybrid representation
        X_train_hybrid = np.hstack([X_train_scaled, X_train_pca])
        X_test_hybrid = np.hstack([X_test_scaled, X_test_pca])

        # Stage 2: XGBoost Classifier fit on 80% train split
        clf = xgb.XGBClassifier(
            n_estimators=100,
            max_depth=4,
            learning_rate=0.08,
            eval_metric="logloss",
            random_state=42,
        )
        clf.fit(X_train_hybrid, y_train)
        self.classifier = clf

<<<<<<< HEAD
        # Evaluate on the 20% holdout test split
        preds_test = clf.predict(X_test_hybrid)
        acc = float(accuracy_score(y_test, preds_test))
        prec = float(precision_score(y_test, preds_test, zero_division=0))
        rec = float(recall_score(y_test, preds_test, zero_division=0))
        f1 = float(f1_score(y_test, preds_test, zero_division=0))

        # In-sample train metrics for generalization comparison
        preds_train = clf.predict(X_train_hybrid)
        train_acc = float(accuracy_score(y_train, preds_train))
=======
        train_preds = clf.predict(X_train_hybrid)
        test_preds = clf.predict(X_test_hybrid)
        acc = float(accuracy_score(y_test, test_preds))
        prec = float(precision_score(y_test, test_preds, zero_division=0))
        rec = float(recall_score(y_test, test_preds, zero_division=0))
        f1 = float(f1_score(y_test, test_preds, zero_division=0))
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f

        self.metrics = {
            "accuracy": round(acc, 4),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
<<<<<<< HEAD
            "train_accuracy": round(train_acc, 4),
            "test_split": test_size,
            "n_train": len(X_train),
            "n_test": len(X_test),
=======
            "train_accuracy": round(float(accuracy_score(y_train, train_preds)), 4),
            "n_train": len(X_train),
            "n_test": len(X_test),
            "validation_method": "stratified 80/20 holdout" if stratify is not None else "random 80/20 holdout",
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
            "pca_explained_variance_ratio": [round(float(v), 4) for v in self.pca.explained_variance_ratio_],
            "n_samples": len(X),
        }
        logger.info("Kick detector trained (80/20 split). Holdout Test Metrics: %s", self.metrics)
        return self.metrics

    def _extract_indicators(self, frame: Dict[str, Any]) -> List[str]:
        """Extracts physically verifiable indicator flags from telemetry."""
        indicators = []
        flow_in = float(frame.get("flow_rate_in_gpm") or frame.get("flow_rate_gpm") or 500.0)
        flow_out = float(frame.get("flow_rate_out_gpm") or frame.get("flow_out") or flow_in)
        delta_flow = float(frame.get("delta_flow_gpm") or (flow_out - flow_in))
        
        delta_pit = float(frame.get("delta_pit_volume_bbl") or 0.0)
        spp = float(frame.get("spp_psi") or frame.get("standpipe_pressure_psi") or 2500.0)
        gas = float(frame.get("gas_pct") or frame.get("gas") or 0.5)

        if delta_flow > 15.0 or (flow_in > 0 and flow_out > flow_in * 1.05):
            indicators.append("flow_out_gain")
        if delta_pit > 5.0:
            indicators.append("pit_volume_gain")
        if spp < 2200.0:
            indicators.append("spp_change")
        if gas > 3.0:
            indicators.append("gas_increase")

        return indicators

    def predict(self, telemetry_frame: Dict[str, Any]) -> KickPredictionResult:
        """Evaluates kick probability and indicators for a single telemetry frame."""
        if not self.is_fitted():
            raise RuntimeError("KickDetector is not fitted. Call train() or load() first.")

        # Build feature vector
        row = []
        raw_vals = {}
        for feat in self.feature_names:
            val = telemetry_frame.get(feat)
            if val is None:
                # check aliases
                for k, v in telemetry_frame.items():
                    if k.lower() == feat.lower():
                        val = v
                        break
            # Handle computed delta_flow if missing
            if feat == "delta_flow_gpm" and val is None:
                fin = telemetry_frame.get("flow_rate_in_gpm", telemetry_frame.get("flow_rate_gpm", 500.0))
                fout = telemetry_frame.get("flow_rate_out_gpm", fin)
                val = float(fout) - float(fin)

            clean_val = float(val) if val is not None and not np.isnan(float(val)) else DEFAULT_FEATURE_VALUES.get(feat, 0.0)
            row.append(clean_val)
            raw_vals[feat] = clean_val

        X_input = pd.DataFrame([row], columns=self.feature_names)
        X_scaled = self.scaler.transform(X_input)
        X_pca = self.pca.transform(X_scaled)
        X_hybrid = np.hstack([X_scaled, X_pca])

        proba = float(self.classifier.predict_proba(X_hybrid)[0][1])
        indicators = self._extract_indicators(telemetry_frame)

        # Risk flag if probability >= 0.50 or multiple critical indicators present
        is_risk = proba >= 0.50 or len(indicators) >= 2

        return KickPredictionResult(
            kick_probability=round(proba, 4),
            is_kick_risk=bool(is_risk),
            indicators=indicators,
            model_version=self.model_version,
            dataset_source=self.dataset_source,
            is_demo=self.is_demo,
            feature_contributions=raw_vals,
        )

    def save(self, model_dir: Optional[str] = None):
        target_dir = model_dir or DEFAULT_MODEL_DIR
        os.makedirs(target_dir, exist_ok=True)
        joblib.dump(self.classifier, os.path.join(target_dir, "kick_classifier.joblib"))
        joblib.dump(self.scaler, os.path.join(target_dir, "scaler.joblib"))
        joblib.dump(self.pca, os.path.join(target_dir, "pca.joblib"))

        meta = {
            "model_version": self.model_version,
            "feature_names": self.feature_names,
            "is_demo": self.is_demo,
            "dataset_source": self.dataset_source,
            "metrics": self.metrics,
        }
        with open(os.path.join(target_dir, "metadata.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2)
        logger.info("Saved kick detector to %s", target_dir)

    def load(self, model_dir: Optional[str] = None):
        target_dir = model_dir or DEFAULT_MODEL_DIR
        self.classifier = joblib.load(os.path.join(target_dir, "kick_classifier.joblib"))
        self.scaler = joblib.load(os.path.join(target_dir, "scaler.joblib"))
        self.pca = joblib.load(os.path.join(target_dir, "pca.joblib"))

        meta_path = os.path.join(target_dir, "metadata.json")
        if os.path.exists(meta_path):
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
            self.model_version = meta.get("model_version", self.MODEL_VERSION)
            self.feature_names = meta.get("feature_names", list(KICK_FEATURE_COLUMNS))
            self.is_demo = meta.get("is_demo", True)
            self.dataset_source = meta.get("dataset_source", "Deterministic Kick Fixture")
            self.metrics = meta.get("metrics", {})
        logger.info("Loaded kick detector from %s", target_dir)


_kick_detector_instance: Optional[KickDetector] = None

def get_kick_detector(force_reload: bool = False) -> KickDetector:
    """Singleton getter for KickDetector."""
    global _kick_detector_instance
    if _kick_detector_instance is None or force_reload:
        detector = KickDetector()
        try:
            detector.load()
        except Exception:
            logger.info("No saved kick model found; training on kick dataset...")
            X, y, is_fixture, source_name = load_kick_dataset()
            detector.train(X, y, is_demo=is_fixture, source_name=source_name)
            detector.save()
        _kick_detector_instance = detector
    return _kick_detector_instance
