"""
Isolation Forest Anomaly Detector for Drilling Operations
=========================================================
Unsupervised machine learning model identifying anomalous drilling dynamics
(e.g., washouts, kicks, stuck pipe precursors, flow anomalies) using
Isolation Forest on rolling window time-series features.
"""

import json
import logging
import math
import os
import random
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional, Tuple, Union

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from realtime.feature_engine import FEATURE_NAMES, RollingFeatureEngine

logger = logging.getLogger(__name__)

# Model persistence directory
DEFAULT_ANOMALY_MODEL_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "data", "models", "anomaly"
)


@dataclass
class AnomalyDetectionResult:
    """Standardized anomaly evaluation payload for API and streaming outputs."""
    anomaly_score: float         # Continuous 0.0 to 1.0 (higher = more anomalous)
    is_anomaly: bool             # Binary thresholded flag (score >= 0.50 or severity in ['warning', 'high'])
    severity: str                # 'normal', 'warning', 'high'
    flags: List[str]             # Contributing physical parameter deviation flags
    model_version: str           # Model identifier string

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class DrillingAnomalyDetector:
    """
    Manages training, persistence, and low-latency inference of the
    unsupervised drilling anomaly detection model.
    """

    MODEL_VERSION = "isolation-forest-v1"
    CONTAMINATION = 0.03

    def __init__(
        self,
        contamination: float = CONTAMINATION,
        model_version: str = MODEL_VERSION,
        warning_threshold: float = 0.40,
        high_threshold: float = 0.70,
    ):
        self.contamination = contamination
        self.model_version = model_version
        self.warning_threshold = warning_threshold
        self.high_threshold = high_threshold

        self.model: Optional[IsolationForest] = None
        self.scaler: Optional[StandardScaler] = None
        self.feature_names: List[str] = list(FEATURE_NAMES)
        self.is_demo_trained: bool = True
        self.training_metadata: Dict[str, Any] = {}

    def is_fitted(self) -> bool:
        return self.model is not None and self.scaler is not None

    def train(
        self,
        X: Union[np.ndarray, List[List[float]]],
        feature_names: Optional[List[str]] = None,
        is_demo: bool = True,
    ):
        """
        Fits the StandardScaler and IsolationForest on feature matrix X.
        """
        X_arr = np.asarray(X, dtype=np.float32)
        if feature_names:
            self.feature_names = list(feature_names)

        self.scaler = StandardScaler()
        X_scaled = self.scaler.fit_transform(X_arr)

        self.model = IsolationForest(
            contamination=self.contamination,
            random_state=42,
            n_estimators=100,
            n_jobs=-1,
        )
        self.model.fit(X_scaled)
        self.is_demo_trained = is_demo

        self.training_metadata = {
            "model_version": self.model_version,
            "algorithm": "IsolationForest",
            "contamination": self.contamination,
            "feature_count": len(self.feature_names),
            "sample_count": int(X_arr.shape[0]),
            "is_demo_trained": self.is_demo_trained,
            "thresholds": {
                "warning": self.warning_threshold,
                "high": self.high_threshold,
            },
        }
        logger.info(f"Anomaly detector trained successfully on {X_arr.shape[0]} samples.")

    def save(self, model_dir: Optional[str] = None):
        """Persists trained model weights, scaler, and metadata."""
        target_dir = model_dir or DEFAULT_ANOMALY_MODEL_DIR
        os.makedirs(target_dir, exist_ok=True)

        if not self.is_fitted():
            raise ValueError("Cannot save unfitted anomaly detector model.")

        joblib.dump(self.model, os.path.join(target_dir, "isolation_forest.joblib"))
        joblib.dump(self.scaler, os.path.join(target_dir, "scaler.joblib"))

        with open(os.path.join(target_dir, "metadata.json"), "w", encoding="utf-8") as f:
            json.dump({
                **self.training_metadata,
                "feature_names": self.feature_names,
            }, f, indent=2)

        logger.info(f"Anomaly detector saved to {target_dir}")

    def load(self, model_dir: Optional[str] = None) -> bool:
        """Loads model weights, scaler, and metadata from disk."""
        target_dir = model_dir or DEFAULT_ANOMALY_MODEL_DIR
        model_path = os.path.join(target_dir, "isolation_forest.joblib")
        scaler_path = os.path.join(target_dir, "scaler.joblib")
        meta_path = os.path.join(target_dir, "metadata.json")

        if not (os.path.exists(model_path) and os.path.exists(scaler_path)):
            return False

        try:
            self.model = joblib.load(model_path)
            self.scaler = joblib.load(scaler_path)

            if os.path.exists(meta_path):
                with open(meta_path, "r", encoding="utf-8") as f:
                    meta = json.load(f)
                    self.training_metadata = meta
                    self.feature_names = meta.get("feature_names", list(FEATURE_NAMES))
                    self.model_version = meta.get("model_version", self.MODEL_VERSION)
                    self.is_demo_trained = meta.get("is_demo_trained", True)

            logger.info(f"Anomaly detector loaded from {target_dir}")
            return True
        except Exception as e:
            logger.error(f"Failed to load anomaly detector from {target_dir}: {e}")
            return False

    def _decision_to_score(self, raw_decision: float) -> float:
        """
        Maps Isolation Forest decision function to a continuous [0.0, 1.0] anomaly score.
        In scikit-learn, decision_function > 0 is normal, < 0 is anomalous.
        Using calibrated logistic sigmoid: score = 1 / (1 + exp(12 * decision_function)).
        """
        # logistic transformation
        try:
            val = 1.0 / (1.0 + math.exp(12.0 * raw_decision))
        except OverflowError:
            val = 1.0 if raw_decision < 0 else 0.0
        return round(float(np.clip(val, 0.0, 1.0)), 4)

    def _derive_flags(self, feat_dict: Dict[str, float]) -> List[str]:
        """
        Derives measurable, deterministic domain deviation flags based on
        measurable physical parameter thresholds.
        """
        flags: List[str] = []

        # 1. Torque deviations
        d_torq = feat_dict.get("d_torque_dt", 0.0)
        torq = feat_dict.get("torque_kft_lb", 0.0)
        std_torq = feat_dict.get("rolling_std_torque", 0.0)
        if d_torq > 1.2 or torq > 22.0:
            flags.append("torque_spike")
        elif std_torq > 2.5:
            flags.append("torque_erratic")

        # 2. Standpipe pressure deviations
        d_spp = feat_dict.get("d_spp_dt", 0.0)
        if abs(d_spp) > 40.0:
            flags.append("spp_change")

        # 3. Flow rate deviations
        flow = feat_dict.get("flow_rate_gpm", 0.0)
        d_flow = feat_dict.get("d_flow_dt", 0.0)
        if d_flow < -35.0 or (flow > 0 and flow < 320.0):
            flags.append("flow_drop")
        elif d_flow > 35.0:
            flags.append("flow_gain")

        # 4. ROP / drilling stalling
        d_rop = feat_dict.get("d_rop_dt", 0.0)
        if d_rop < -4.0 and d_torq > 0.8:
            flags.append("drilling_stall")

        # 5. Gas anomaly
        gas = feat_dict.get("gas_units", 0.0)
        if gas > 45.0:
            flags.append("gas_spike")

        return flags

    def score(self, feature_vector: Union[List[float], np.ndarray]) -> float:
        """Computes continuous normalized anomaly score [0.0, 1.0]."""
        if not self.is_fitted():
            return 0.0
        vec = np.asarray(feature_vector, dtype=np.float32).reshape(1, -1)
        scaled = self.scaler.transform(vec)
        raw_decision = float(self.model.decision_function(scaled)[0])
        return self._decision_to_score(raw_decision)

    def predict(
        self,
        features: Union[Dict[str, float], List[float], np.ndarray],
    ) -> AnomalyDetectionResult:
        """
        Evaluates a feature dictionary or vector and returns AnomalyDetectionResult.
        """
        if isinstance(features, dict):
            feat_dict = features
            vec = [float(feat_dict.get(k, 0.0)) for k in self.feature_names]
        else:
            vec = list(features)
            feat_dict = {name: val for name, val in zip(self.feature_names, vec)}

        if not self.is_fitted():
            # Fallback if uninitialized
            flags = self._derive_flags(feat_dict)
            return AnomalyDetectionResult(
                anomaly_score=0.10,
                is_anomaly=False,
                severity="normal",
                flags=flags,
                model_version=self.model_version + "-unfitted",
            )

        norm_score = self.score(vec)

        # Classify severity
        if norm_score >= self.high_threshold:
            severity = "high"
            is_anomaly = True
        elif norm_score >= self.warning_threshold:
            severity = "warning"
            is_anomaly = True
        else:
            severity = "normal"
            is_anomaly = False

        flags = self._derive_flags(feat_dict)

        return AnomalyDetectionResult(
            anomaly_score=norm_score,
            is_anomaly=is_anomaly,
            severity=severity,
            flags=flags,
            model_version=self.model_version,
        )

    @classmethod
    def load_or_train(cls, model_dir: Optional[str] = None) -> "DrillingAnomalyDetector":
        """
        Loads the persisted model if available, otherwise trains a deterministic
        baseline model on simulated/fixture drilling parameters and saves it.
        """
        detector = cls()
        if detector.load(model_dir):
            return detector

        logger.info("Anomaly detector model not found on disk. Training deterministic baseline...")
        X_train = generate_synthetic_training_features(n_samples=400)
        detector.train(X_train, is_demo=True)
        detector.save(model_dir)
        return detector


def generate_synthetic_training_features(n_samples: int = 400) -> np.ndarray:
    """
    Generates a deterministic synthetic feature matrix for training the
    Isolation Forest anomaly detector. Consists of 97% normal drilling variations
    and 3% edge/transient conditions.
    """
    random.seed(42)
    np.random.seed(42)

    engine = RollingFeatureEngine(window_size=20)
    matrix: List[List[float]] = []

    base_time = 1700000000.0
    depth = 1500.0

    for i in range(n_samples):
        # 97% normal drilling dynamics
        is_anomaly = (i % 35 == 0 and i > 25)

        if not is_anomaly:
            rop = max(2.0, random.gauss(15.0, 2.5))
            wob = max(5.0, random.gauss(20.0, 3.0))
            rpm = max(40.0, random.gauss(120.0, 8.0))
            torque = max(1.0, random.gauss(7.5, 1.2))
            spp = max(1000.0, random.gauss(2600.0, 120.0))
            flow = max(100.0, random.gauss(450.0, 15.0))
            mud_in = max(8.0, random.gauss(10.2, 0.2))
            ecd = mud_in + 0.4 + random.gauss(0, 0.05)
            hook = max(50.0, random.gauss(182.0, 5.0))
            gas = max(1.0, random.gauss(12.0, 3.0))
        else:
            # Inject transient anomaly (e.g. kick precursor or torque spike)
            anomaly_type = i % 3
            if anomaly_type == 0:  # Kick precursor
                rop = 24.0
                wob = 25.0
                rpm = 125.0
                torque = 14.0
                spp = 2950.0
                flow = 520.0
                mud_in = 10.2
                ecd = 10.9
                hook = 188.0
                gas = 65.0
            elif anomaly_type == 1:  # Lost circulation
                rop = 14.0
                wob = 18.0
                rpm = 115.0
                torque = 6.0
                spp = 2100.0
                flow = 290.0
                mud_in = 9.8
                ecd = 10.0
                hook = 180.0
                gas = 8.0
            else:  # Stuck pipe precursor
                rop = 1.0
                wob = 35.0
                rpm = 60.0
                torque = 24.0
                spp = 3200.0
                flow = 440.0
                mud_in = 10.5
                ecd = 11.2
                hook = 230.0
                gas = 14.0

        depth += (rop / 3600.0) * 2.0
        ts = base_time + i * 2.0

        point = {
            "timestamp": ts,
            "depth_m": depth,
            "rop_m_hr": rop,
            "wob_klb": wob,
            "rpm": rpm,
            "torque_kft_lb": torque,
            "standpipe_pressure_psi": spp,
            "flow_rate_gpm": flow,
            "mud_weight_in_ppg": mud_in,
            "ecd": ecd,
            "hook_load_klb": hook,
            "gas_units": gas,
        }

        feat_dict = engine.add_point(point)
        vec = engine.to_feature_vector(feat_dict)
        matrix.append(vec)

    return np.asarray(matrix, dtype=np.float32)
