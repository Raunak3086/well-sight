import os
import time
import pandas as pd
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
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

# Expanded feature set — matches columns produced by build_features.py
FEATURE_COLUMNS = [
    # Original features
    'total_depth',
    'num_offset_wells',
    'num_offset_kicks',
    'num_offset_losses',
    'avg_offset_npt',
    # New: additional event type counts
    'num_offset_stuck_pipe',
    'num_offset_blowouts',
    # New: mud weight statistics
    'max_offset_mud_weight',
    'min_offset_mud_weight',
    'mud_weight_range',
    # New: event depth analysis
    'max_offset_event_depth',
    'event_depth_ratio',
    # New: NPT totals and event density
    'total_offset_npt',
    'num_offset_events_total',
    # New: formation and lithology features
    'num_formations_avg',
    'has_reactive_shale',
    # New: equipment and complexity indicators
    'num_equipment_avg',
    'num_casing_strings',
    'num_equipment',
    # New: spatial features
    'nearest_offset_distance_km',
    # New: well property features
    'trajectory_encoded',
    'pore_pressure_ppg',
    'fracture_gradient_ppg',
    'num_target_formations',
]


def train_risk_model(features_path=None, model_dir=None):
    """Trains a Random Forest classifier for risk (3-tier) and regressor for NPT.

    Improvements over original:
    - 20+ features instead of 5
    - 3-tier risk classification (Low/Medium/High)
    - Stratified cross-validation for small datasets
    - class_weight='balanced' for imbalanced risk labels
    """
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

    # Use all available feature columns, gracefully handling missing ones
    available_features = [f for f in FEATURE_COLUMNS if f in df.columns]
    if not available_features:
        print("Error: No feature columns found in the dataset.")
        return

    missing = set(FEATURE_COLUMNS) - set(available_features)
    if missing:
        print(f"Note: {len(missing)} feature columns not in dataset, skipping: "
              f"{sorted(missing)}")

    X       = df[available_features].fillna(0)
    y_class = df['risk_label']
    y_reg   = df['target_npt_hours']

    os.makedirs(model_dir, exist_ok=True)

    # Adjust test_size if dataset is very small
    test_size = 0.2 if len(df) > 5 else 0.5
    _train_t0 = time.perf_counter()
    try:
        # ── Classifier ───────────────────────────────────────────────────────
        X_train, X_test, y_train, y_test = train_test_split(
            X, y_class, test_size=test_size, random_state=42,
            stratify=y_class if len(y_class.unique()) > 1 and len(df) >= 10 and y_class.value_counts().min() >= 2 else None)

        clf = RandomForestClassifier(
            n_estimators=200,
            max_depth=10,
            min_samples_split=3,
            min_samples_leaf=2,
            class_weight='balanced',  # Handle imbalanced risk labels
            random_state=42,
        )
        clf.fit(X_train, y_train)
        _clf_elapsed = time.perf_counter() - _train_t0
        print(f"  [Timer]  Classifier training: {_clf_elapsed:.2f}s")

        print("\nClassifier Performance:")
        if len(np.unique(y_test)) > 1:
            print(classification_report(y_test, clf.predict(X_test)))

        # Cross-validation if enough data
        if len(df) >= 20 and len(y_class.unique()) > 1:
            cv = StratifiedKFold(n_splits=min(5, len(df) // 4), shuffle=True,
                                 random_state=42)
            cv_scores = cross_val_score(clf, X, y_class, cv=cv, scoring='f1')
            print(f"Cross-validation F1 scores: {cv_scores}")
            print(f"Mean CV F1: {cv_scores.mean():.3f} (+/- {cv_scores.std():.3f})")

        joblib.dump(clf, os.path.join(model_dir, "risk_classifier.pkl"))

        # ── Regressor ────────────────────────────────────────────────────────
        _reg_t0 = time.perf_counter()
        X_train_r, X_test_r, y_train_r, y_test_r = train_test_split(
            X, y_reg, test_size=test_size, random_state=42)

        reg = RandomForestRegressor(
            n_estimators=200,
            max_depth=10,
            min_samples_split=3,
            min_samples_leaf=2,
            random_state=42,
        )
        reg.fit(X_train_r, y_train_r)
        _reg_elapsed = time.perf_counter() - _reg_t0
        print(f"  [Timer]  Regressor training: {_reg_elapsed:.2f}s")

        print("\nRegressor Performance:")
        # FIX #8: use root_mean_squared_error (no deprecated squared=False)
        print(f"RMSE: {root_mean_squared_error(y_test_r, reg.predict(X_test_r))}")

        joblib.dump(reg, os.path.join(model_dir, "npt_regressor.pkl"))

        # ── Feature importances ──────────────────────────────────────────────
        importances = pd.DataFrame({
            'feature':    available_features,
            'importance': clf.feature_importances_
        }).sort_values('importance', ascending=False)

        importances.to_csv(
            os.path.join(model_dir, "feature_importances.csv"), index=False)

        # Also save the feature list for inference compatibility
        with open(os.path.join(model_dir, "feature_columns.txt"), 'w') as f:
            f.write('\n'.join(available_features))

        _total_elapsed = time.perf_counter() - _train_t0
        print(f"  [Timer]  ML Training Total: {_total_elapsed:.2f}s | {len(available_features)} features | {len(df)} samples")
        print(f"  Top 5 features: "
              f"{importances.head(5)[['feature','importance']].to_string(index=False)}")
    except Exception as e:
        print(f"Error training models: {e}. You may need more data rows.")


def predict_risk(features_dict, model_dir=None):
    """Runs prediction for a new well given a feature dictionary.

    Returns 3-tier risk classification:
    - Low:    probability < 0.3
    - Medium: probability 0.3 - 0.6
    - High:   probability > 0.6
    """
    # FIX #13: fall back to BASE_DIR-resolved absolute default
    if model_dir is None:
        model_dir = _DEFAULT_MODEL_DIR

    clf_path = os.path.join(model_dir, "risk_classifier.pkl")
    reg_path = os.path.join(model_dir, "npt_regressor.pkl")
    features_path = os.path.join(model_dir, "feature_columns.txt")

    if not os.path.exists(clf_path):
        return {"error": "Model not trained yet."}

    clf = joblib.load(clf_path)
    reg = joblib.load(reg_path)

    # Load the feature list the model was trained with
    if os.path.exists(features_path):
        with open(features_path) as f:
            expected_features = [line.strip() for line in f if line.strip()]
    else:
        # Fallback to full feature list
        expected_features = FEATURE_COLUMNS

    X = pd.DataFrame([features_dict])

    for f_name in expected_features:
        if f_name not in X.columns:
            X[f_name] = 0.0

    X = X[expected_features]

    if hasattr(clf, "predict_proba"):
        probs = clf.predict_proba(X)[0]
        risk_prob = float(probs[1]) if len(probs) > 1 else (
            1.0 if clf.classes_[0] == 1 else 0.0)
    else:
        risk_prob = 0.0

    pred_npt = reg.predict(X)[0]

    # 3-tier risk classification
    if risk_prob > 0.6:
        risk_category = "High"
    elif risk_prob > 0.3:
        risk_category = "Medium"
    else:
        risk_category = "Low"

    return {
        "high_risk_probability": float(risk_prob),
        "predicted_npt_hours":   float(pred_npt),
        "risk_category":         risk_category,
    }
