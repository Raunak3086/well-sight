import os
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
# FIX #8: root_mean_squared_error replaces mean_squared_error(squared=False)
# which was deprecated in scikit-learn >=1.4 and removed in >=1.6
from sklearn.metrics import classification_report, root_mean_squared_error
import joblib
import numpy as np

# FIX #13: resolve BASE_DIR so default paths work from any working directory
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_DEFAULT_FEATURES_PATH = os.path.join(BASE_DIR, "data", "ml_features.csv")
_DEFAULT_MODEL_DIR     = os.path.join(BASE_DIR, "data", "models")


def train_risk_model(features_path=None, model_dir=None):
    """Trains a Random Forest classifier for risk and regressor for NPT."""
    # FIX #13: fall back to BASE_DIR-resolved absolute defaults
    if features_path is None:
        features_path = _DEFAULT_FEATURES_PATH
    if model_dir is None:
        model_dir = _DEFAULT_MODEL_DIR

    if not os.path.exists(features_path):
        print("Feature table not found. Run build_features first.")
        return

    df = pd.read_csv(features_path)
    if len(df) < 10:
        print("Warning: Not enough data to train a robust model. "
              "Need at least 10 wells for meaningful results.")
        # Proceeding anyway to create a model for demo purposes

    features = ['total_depth', 'num_offset_wells', 'num_offset_kicks',
                'num_offset_losses', 'avg_offset_npt']

    X       = df[features]
    y_class = df['risk_label']
    y_reg   = df['target_npt_hours']

    os.makedirs(model_dir, exist_ok=True)

    # Adjust test_size if dataset is very small
    test_size = 0.2 if len(df) > 5 else 0.5
    try:
        # ── Classifier ───────────────────────────────────────────────────────
        X_train, X_test, y_train, y_test = train_test_split(
            X, y_class, test_size=test_size, random_state=42)
        clf = RandomForestClassifier(n_estimators=100, random_state=42)
        clf.fit(X_train, y_train)

        print("\nClassifier Performance:")
        if len(np.unique(y_test)) > 1:
            print(classification_report(y_test, clf.predict(X_test)))

        joblib.dump(clf, os.path.join(model_dir, "risk_classifier.pkl"))

        # ── Regressor ────────────────────────────────────────────────────────
        X_train_r, X_test_r, y_train_r, y_test_r = train_test_split(
            X, y_reg, test_size=test_size, random_state=42)
        reg = RandomForestRegressor(n_estimators=100, random_state=42)
        reg.fit(X_train_r, y_train_r)

        print("\nRegressor Performance:")
        # FIX #8: use root_mean_squared_error (no deprecated squared=False)
        print(f"RMSE: {root_mean_squared_error(y_test_r, reg.predict(X_test_r))}")

        joblib.dump(reg, os.path.join(model_dir, "npt_regressor.pkl"))

        # ── Feature importances ──────────────────────────────────────────────
        importances = pd.DataFrame({
            'feature':    features,
            'importance': clf.feature_importances_
        }).sort_values('importance', ascending=False)

        importances.to_csv(
            os.path.join(model_dir, "feature_importances.csv"), index=False)
        print("\nModels trained and saved successfully.")
    except Exception as e:
        print(f"Error training models: {e}. You may need more data rows.")


def predict_risk(features_dict, model_dir=None):
    """Runs prediction for a new well given a feature dictionary."""
    # FIX #13: fall back to BASE_DIR-resolved absolute default
    if model_dir is None:
        model_dir = _DEFAULT_MODEL_DIR

    clf_path = os.path.join(model_dir, "risk_classifier.pkl")
    reg_path = os.path.join(model_dir, "npt_regressor.pkl")

    if not os.path.exists(clf_path):
        return {"error": "Model not trained yet."}

    clf = joblib.load(clf_path)
    reg = joblib.load(reg_path)

    X = pd.DataFrame([features_dict])

    expected_features = ['total_depth', 'num_offset_wells', 'num_offset_kicks',
                         'num_offset_losses', 'avg_offset_npt']
    for f in expected_features:
        if f not in X.columns:
            X[f] = 0.0

    X = X[expected_features]

    if hasattr(clf, "predict_proba"):
        probs = clf.predict_proba(X)[0]
        risk_prob = float(probs[1]) if len(probs) > 1 else (
            1.0 if clf.classes_[0] == 1 else 0.0)
    else:
        risk_prob = 0.0

    pred_npt = reg.predict(X)[0]

    return {
        "high_risk_probability": float(risk_prob),
        "predicted_npt_hours":   float(pred_npt),
        "risk_category":         "High" if risk_prob > 0.5 else "Low"
    }
