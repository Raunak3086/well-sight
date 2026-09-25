"""Lost Circulation Multiclass Classifier for eRTMAC-NWIS.

Predicts loss severity across 5 classes:
  0 = None
  1 = Seepage
  2 = Partial
  3 = Severe
  4 = Total
"""

import os
import json
import logging
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Tuple, Any, Union

import joblib
import numpy as np
import pandas as pd

from ml.lost_circulation.loss_loader import (
    LOSS_FEATURE_COLUMNS,
    DEFAULT_FEATURE_VALUES,
    load_loss_dataset,
)

logger = logging.getLogger(__name__)

SEVERITY_CLASSES = [0, 1, 2, 3, 4]
SEVERITY_LABELS = ["none", "seepage", "partial", "severe", "total"]

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_MODEL_DIR = os.path.join(BASE_DIR, "data", "models", "lost_circulation")


@dataclass
class LossPredictionResult:
    probabilities: Dict[str, float]
    predicted_severity: str
    confidence: float
    model_version: str
    dataset_source: str
    is_demo: bool
    feature_availability: Dict[str, bool]

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class LostCirculationClassifier:
    """Supervised multiclass classifier for lost circulation severity."""

    MODEL_VERSION = "loss-xgb-v1-demo"

    def __init__(self, model_version: str = MODEL_VERSION):
        self.model_version = model_version
        self.model: Optional[Any] = None
        self.feature_names: List[str] = list(LOSS_FEATURE_COLUMNS)
        self.is_demo: bool = True
        self.dataset_source: str = "Deterministic Loss Fixture"
        self.metrics: Dict[str, Any] = {}

    def is_fitted(self) -> bool:
        return self.model is not None

    def train(
        self,
        X: pd.DataFrame,
        y: pd.Series,
        is_demo: bool = True,
        source_name: str = "Deterministic Loss Fixture",
        test_size: float = 0.20,
    ) -> Dict[str, Any]:
<<<<<<< HEAD
        """Trains the XGBoost classifier on feature matrix X and target y with an 80/20 train/test split."""
=======
        """Trains XGBoost and reports metrics on a held-out test partition."""
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
        import xgboost as xgb
        from sklearn.model_selection import train_test_split
        from sklearn.metrics import accuracy_score, f1_score
        from sklearn.model_selection import train_test_split

        self.feature_names = list(X.columns)
        self.is_demo = is_demo
        self.dataset_source = source_name

<<<<<<< HEAD
        # 80/20 Stratified Train/Test split to evaluate on unseen holdout telemetry
        strat = y if len(np.unique(y)) > 1 and np.min(pd.Series(y).value_counts()) >= 2 else None
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=test_size, random_state=42, stratify=strat
=======
        stratify = y if y.nunique() > 1 and y.value_counts().min() >= 2 else None
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.20, random_state=42, stratify=stratify
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
        )

        clf = xgb.XGBClassifier(
            n_estimators=100,
            max_depth=5,
            learning_rate=0.08,
            objective="multi:softprob",
            num_class=5,
            eval_metric="mlogloss",
            random_state=42,
        )
        clf.fit(X_train, y_train)
        self.model = clf

<<<<<<< HEAD
        # Evaluate on the 20% holdout test split
        preds_test = clf.predict(X_test)
        acc = float(accuracy_score(y_test, preds_test))
        f1_macro = float(f1_score(y_test, preds_test, average="macro", zero_division=0))

        # In-sample train metrics for comparison
        preds_train = clf.predict(X_train)
        train_acc = float(accuracy_score(y_train, preds_train))
        train_f1 = float(f1_score(y_train, preds_train, average="macro", zero_division=0))
=======
        train_preds = clf.predict(X_train)
        test_preds = clf.predict(X_test)
        acc = float(accuracy_score(y_test, test_preds))
        f1_macro = float(f1_score(y_test, test_preds, average="macro", zero_division=0))
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
        
        self.metrics = {
            "accuracy": round(acc, 4),
            "macro_f1": round(f1_macro, 4),
<<<<<<< HEAD
            "train_accuracy": round(train_acc, 4),
            "train_macro_f1": round(train_f1, 4),
            "test_split": test_size,
            "n_train": len(X_train),
            "n_test": len(X_test),
=======
            "train_accuracy": round(float(accuracy_score(y_train, train_preds)), 4),
            "n_train": len(X_train),
            "n_test": len(X_test),
            "validation_method": "stratified 80/20 holdout" if stratify is not None else "random 80/20 holdout",
>>>>>>> fc0b9ef3978cfd85e11370c18895b567cc115f0f
            "n_samples": len(X),
            "n_features": len(self.feature_names),
        }
        logger.info("Lost circulation model trained (80/20 split). Holdout Test Metrics: %s", self.metrics)
        return self.metrics

    def predict(self, telemetry_frame: Dict[str, Any]) -> LossPredictionResult:
        """
        Runs inference on a single drilling telemetry dictionary or record.
        """
        if not self.is_fitted():
            raise RuntimeError("LostCirculationClassifier is not fitted. Call train() or load() first.")

        # Build feature vector and track availability
        feature_vals = []
        avail_dict = {}
        for feat in self.feature_names:
            val = telemetry_frame.get(feat)
            if val is None:
                # check aliases or uppercase
                for k, v in telemetry_frame.items():
                    if k.lower() == feat.lower():
                        val = v
                        break
            if val is not None and not (isinstance(val, float) and np.isnan(val)):
                feature_vals.append(float(val))
                avail_dict[feat] = True
            else:
                feature_vals.append(DEFAULT_FEATURE_VALUES.get(feat, 0.0))
                avail_dict[feat] = False

        X_input = pd.DataFrame([feature_vals], columns=self.feature_names)
        proba = self.model.predict_proba(X_input)[0]

        # Ensure probabilities map correctly to the 5 classes
        prob_dict = {}
        for idx, label in enumerate(SEVERITY_LABELS):
            prob_dict[label] = round(float(proba[idx]) if idx < len(proba) else 0.0, 4)

        pred_idx = int(np.argmax(proba))
        pred_label = SEVERITY_LABELS[pred_idx] if pred_idx < len(SEVERITY_LABELS) else "none"
        confidence = round(float(np.max(proba)), 4)

        return LossPredictionResult(
            probabilities=prob_dict,
            predicted_severity=pred_label,
            confidence=confidence,
            model_version=self.model_version,
            dataset_source=self.dataset_source,
            is_demo=self.is_demo,
            feature_availability=avail_dict,
        )

    def save(self, model_dir: Optional[str] = None):
        """Persist model and metadata to disk."""
        target_dir = model_dir or DEFAULT_MODEL_DIR
        os.makedirs(target_dir, exist_ok=True)
        model_path = os.path.join(target_dir, "loss_classifier.joblib")
        meta_path = os.path.join(target_dir, "metadata.json")

        joblib.dump(self.model, model_path)
        meta = {
            "model_version": self.model_version,
            "feature_names": self.feature_names,
            "is_demo": self.is_demo,
            "dataset_source": self.dataset_source,
            "metrics": self.metrics,
        }
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2)
        logger.info("Saved loss model to %s", model_path)

    def load(self, model_dir: Optional[str] = None):
        """Load persisted model and metadata."""
        target_dir = model_dir or DEFAULT_MODEL_DIR
        model_path = os.path.join(target_dir, "loss_classifier.joblib")
        meta_path = os.path.join(target_dir, "metadata.json")

        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model file not found at {model_path}")

        self.model = joblib.load(model_path)
        if os.path.exists(meta_path):
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
            self.model_version = meta.get("model_version", self.MODEL_VERSION)
            self.feature_names = meta.get("feature_names", list(LOSS_FEATURE_COLUMNS))
            self.is_demo = meta.get("is_demo", True)
            self.dataset_source = meta.get("dataset_source", "Deterministic Loss Fixture")
            self.metrics = meta.get("metrics", {})
        logger.info("Loaded loss model from %s", model_path)


_loss_classifier_instance: Optional[LostCirculationClassifier] = None

def get_loss_classifier(force_reload: bool = False) -> LostCirculationClassifier:
    """Singleton getter for the Lost Circulation classifier."""
    global _loss_classifier_instance
    if _loss_classifier_instance is None or force_reload:
        clf = LostCirculationClassifier()
        try:
            clf.load()
        except Exception:
            logger.info("No saved loss model found; training on loss dataset...")
            X, y, is_fixture, source_name = load_loss_dataset()
            clf.train(X, y, is_demo=is_fixture, source_name=source_name)
            clf.save()
        _loss_classifier_instance = clf
    return _loss_classifier_instance
