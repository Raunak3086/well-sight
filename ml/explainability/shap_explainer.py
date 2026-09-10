"""SHAP TreeExplainer Wrapper for Supervised Hazard and Risk Models.

Extracts top risk-contributing and risk-reducing factors for:
1. Lost Circulation (multiclass)
2. Kick Detection (binary)
3. Formation Pressure (regression)
"""

import logging
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Any, Union

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)


@dataclass
class FeatureExplanation:
    feature_name: str
    feature_value: float
    shap_value: float
    direction: str       # 'increases_risk' or 'reduces_risk'
    importance: float    # abs(shap_value)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class SHAPExplainer:
    """Manages tree-based feature attribution using SHAP."""

    def __init__(self, model: Any, feature_names: List[str], model_type: str = "classifier"):
        self.model = model
        self.feature_names = list(feature_names)
        self.model_type = model_type
        self.explainer: Optional[Any] = None
        self._init_explainer()

    def _init_explainer(self):
        try:
            import shap
            self.explainer = shap.TreeExplainer(self.model)
        except Exception as e:
            logger.warning("Could not initialize shap.TreeExplainer: %s. Using heuristic explainer.", e)
            self.explainer = None

    def explain(
        self,
        X_input: Union[pd.DataFrame, np.ndarray],
        target_class_idx: Optional[int] = None,
        top_k: int = 8,
    ) -> List[FeatureExplanation]:
        """
        Computes SHAP values and returns top_k feature explanations sorted by impact.
        """
        if isinstance(X_input, pd.DataFrame):
            raw_values = X_input.iloc[0].to_dict()
            X_mat = X_input.values
        else:
            X_mat = np.asarray(X_input)
            raw_values = {
                (self.feature_names[i] if i < len(self.feature_names) else f"feat_{i}"): float(X_mat[0, i])
                for i in range(X_mat.shape[1])
            }

        explanations: List[FeatureExplanation] = []

        if self.explainer is not None:
            try:
                shap_vals = self.explainer.shap_values(X_mat)
                
                # Handle multiclass vs binary vs regression output structures
                if isinstance(shap_vals, list):
                    # List of arrays [class_0, class_1, ...]
                    cls_idx = target_class_idx if (target_class_idx is not None and target_class_idx < len(shap_vals)) else -1
                    sv = np.asarray(shap_vals[cls_idx])[0]
                elif hasattr(shap_vals, "values"):
                    # shap.Explanation object
                    arr = shap_vals.values
                    if len(arr.shape) == 3:
                        cls_idx = target_class_idx if target_class_idx is not None else -1
                        sv = arr[0, :, cls_idx]
                    else:
                        sv = arr[0]
                elif len(shap_vals.shape) == 3:
                    # (n_samples, n_features, n_classes)
                    cls_idx = target_class_idx if target_class_idx is not None else -1
                    sv = shap_vals[0, :, cls_idx]
                else:
                    sv = shap_vals[0]

                # Map to FeatureExplanation
                for idx, feat in enumerate(self.feature_names):
                    if idx >= len(sv):
                        break
                    s_val = float(sv[idx])
                    val = float(raw_values.get(feat, 0.0))
                    direction = "increases_risk" if s_val > 0 else "reduces_risk"
                    explanations.append(
                        FeatureExplanation(
                            feature_name=feat,
                            feature_value=round(val, 2),
                            shap_value=round(s_val, 4),
                            direction=direction,
                            importance=round(abs(s_val), 4),
                        )
                    )
            except Exception as e:
                logger.warning("SHAP evaluation error: %s; falling back to feature deviations.", e)
                explanations = self._heuristic_explain(raw_values)
        else:
            explanations = self._heuristic_explain(raw_values)

        # Sort by absolute importance descending and take top_k
        explanations.sort(key=lambda x: x.importance, reverse=True)
        return explanations[:top_k]

    def _heuristic_explain(self, raw_values: Dict[str, float]) -> List[FeatureExplanation]:
        """Heuristic fallback based on feature deviations if SHAP is unavailable."""
        explanations = []
        for feat, val in raw_values.items():
            # Estimate heuristic impact from typical deviation
            imp = 0.1
            direction = "increases_risk"
            if "flow" in feat and "diff" in feat:
                imp = 0.25 if abs(val) > 10 else 0.05
                direction = "increases_risk" if val > 0 else "reduces_risk"
            elif "pit" in feat:
                imp = 0.20 if val > 5 else 0.05
            elif "spp" in feat:
                imp = 0.18 if val > 2800 or val < 2000 else 0.04
            explanations.append(
                FeatureExplanation(
                    feature_name=feat,
                    feature_value=round(float(val), 2),
                    shap_value=round(imp if direction == "increases_risk" else -imp, 4),
                    direction=direction,
                    importance=round(imp, 4),
                )
            )
        return explanations


def explain_prediction(model: Any, X_input: Any, feature_names: List[str], target_class_idx: Optional[int] = None, top_k: int = 8) -> List[FeatureExplanation]:
    """Helper function to run SHAP explanation."""
    explainer = SHAPExplainer(model, feature_names)
    return explainer.explain(X_input, target_class_idx=target_class_idx, top_k=top_k)
