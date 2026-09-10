"""Model explainability and SHAP attribution module."""

from ml.explainability.shap_explainer import (
    FeatureExplanation,
    SHAPExplainer,
    explain_prediction,
)

__all__ = [
    "FeatureExplanation",
    "SHAPExplainer",
    "explain_prediction",
]
