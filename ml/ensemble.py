import os
import pandas as pd
import numpy as np
import joblib
import logging
from sklearn.model_selection import train_test_split
from ml.train_rf import FEATURE_COLUMNS, _DEFAULT_FEATURES_PATH, _DEFAULT_MODEL_DIR, train_risk_model

logger = logging.getLogger(__name__)

try:
    import xgboost as xgb
    XGB_AVAILABLE = True
except ImportError:
    XGB_AVAILABLE = False
    logger.warning("XGBoost is not installed. Ensemble will fall back to Random Forest only.")

def train_ensemble(features_path=None, model_dir=None):
    if features_path is None:
        features_path = _DEFAULT_FEATURES_PATH
    if model_dir is None:
        model_dir = _DEFAULT_MODEL_DIR

    if not os.path.exists(features_path):
        logger.error("Feature table not found. Run build_features first.")
        return

    df = pd.read_csv(features_path)
    
    available_features = [f for f in FEATURE_COLUMNS if f in df.columns]
    if not available_features:
        logger.error("No feature columns found in dataset.")
        return

    X = df[available_features].fillna(0)
    
    # Train existing RF models via the existing train_risk_model logic to ensure RF models are updated
    train_risk_model(features_path, model_dir)
    
    # Optional XGBoost models
    if XGB_AVAILABLE:
        try:
            # Main risk and NPT models
            y_class = df['risk_label']
            y_reg = df['target_npt_hours']
            
            xgb_clf = xgb.XGBClassifier(n_estimators=200, max_depth=6, eval_metric='logloss')
            xgb_clf.fit(X, y_class)
            joblib.dump(xgb_clf, os.path.join(model_dir, "xgb_risk_classifier.pkl"))
            
            xgb_reg = xgb.XGBRegressor(n_estimators=200, max_depth=6)
            xgb_reg.fit(X, y_reg)
            joblib.dump(xgb_reg, os.path.join(model_dir, "xgb_npt_regressor.pkl"))
            
            # Individual event risk models
            if 'kick_event' in df.columns:
                y_kick = df['kick_event']
            else:
                y_kick = (df['num_offset_kicks'] > 0).astype(int) # Fallback heuristic if not in dataset
                
            if 'loss_event' in df.columns:
                y_loss = df['loss_event']
            else:
                y_loss = (df['num_offset_losses'] > 0).astype(int)
                
            if 'stuck_pipe_event' in df.columns:
                y_stuck = df['stuck_pipe_event']
            else:
                y_stuck = (df['num_offset_stuck_pipe'] > 0).astype(int)

            kick_clf = xgb.XGBClassifier(n_estimators=100, max_depth=4, eval_metric='logloss')
            kick_clf.fit(X, y_kick)
            joblib.dump(kick_clf, os.path.join(model_dir, "xgb_kick_model.pkl"))
            
            loss_clf = xgb.XGBClassifier(n_estimators=100, max_depth=4, eval_metric='logloss')
            loss_clf.fit(X, y_loss)
            joblib.dump(loss_clf, os.path.join(model_dir, "xgb_loss_model.pkl"))
            
            stuck_clf = xgb.XGBClassifier(n_estimators=100, max_depth=4, eval_metric='logloss')
            stuck_clf.fit(X, y_stuck)
            joblib.dump(stuck_clf, os.path.join(model_dir, "xgb_stuck_model.pkl"))
            
            logger.info("XGBoost ensemble models and per-event risk models trained successfully.")
            
        except Exception as e:
            logger.error(f"Error training XGBoost models: {e}")


def predict_ensemble(features_dict, model_dir=None):
    from ml.train_rf import predict_risk
    
    if model_dir is None:
        model_dir = _DEFAULT_MODEL_DIR
        
    # Get base RF predictions
    rf_preds = predict_risk(features_dict, model_dir)
    
    if "error" in rf_preds or not XGB_AVAILABLE:
        # Graceful fallback to RF or heuristic
        # Add stub probabilities if returning RF
        if "error" not in rf_preds:
            rf_preds["kick_probability"] = 0.0
            rf_preds["loss_probability"] = 0.0
            rf_preds["stuck_pipe_probability"] = 0.0
        return rf_preds
        
    # Load XGBoost models
    try:
        xgb_clf = joblib.load(os.path.join(model_dir, "xgb_risk_classifier.pkl"))
        xgb_reg = joblib.load(os.path.join(model_dir, "xgb_npt_regressor.pkl"))
        kick_clf = joblib.load(os.path.join(model_dir, "xgb_kick_model.pkl"))
        loss_clf = joblib.load(os.path.join(model_dir, "xgb_loss_model.pkl"))
        stuck_clf = joblib.load(os.path.join(model_dir, "xgb_stuck_model.pkl"))
        
        # Determine expected features
        features_path = os.path.join(model_dir, "feature_columns.txt")
        if os.path.exists(features_path):
            with open(features_path) as f:
                expected_features = [line.strip() for line in f if line.strip()]
        else:
            expected_features = FEATURE_COLUMNS
            
        X = pd.DataFrame([features_dict])
        for f_name in expected_features:
            if f_name not in X.columns:
                X[f_name] = 0.0
        X = X[expected_features]
        
        # Predict XGB
        if hasattr(xgb_clf, "predict_proba"):
            probs = xgb_clf.predict_proba(X)[0]
            xgb_risk_prob = float(probs[1]) if len(probs) > 1 else (1.0 if xgb_clf.classes_[0] == 1 else 0.0)
        else:
            xgb_risk_prob = 0.0
            
        xgb_npt = float(xgb_reg.predict(X)[0])
        
        kick_prob = float(kick_clf.predict_proba(X)[0][1]) if len(kick_clf.classes_) > 1 else 0.0
        loss_prob = float(loss_clf.predict_proba(X)[0][1]) if len(loss_clf.classes_) > 1 else 0.0
        stuck_prob = float(stuck_clf.predict_proba(X)[0][1]) if len(stuck_clf.classes_) > 1 else 0.0
        
        # Ensemble Average
        rf_risk_prob = rf_preds.get("high_risk_probability", 0.0)
        rf_npt = rf_preds.get("predicted_npt_hours", 0.0)
        
        avg_risk_prob = (rf_risk_prob + xgb_risk_prob) / 2.0
        avg_npt = (rf_npt + xgb_npt) / 2.0
        
        # 3-tier risk classification
        if avg_risk_prob > 0.6:
            risk_category = "High"
        elif avg_risk_prob > 0.3:
            risk_category = "Medium"
        else:
            risk_category = "Low"
            
        return {
            "high_risk_probability": avg_risk_prob,
            "predicted_npt_hours": avg_npt,
            "risk_category": risk_category,
            "kick_probability": kick_prob,
            "loss_probability": loss_prob,
            "stuck_pipe_probability": stuck_prob,
        }
        
    except Exception as e:
        logger.error(f"Error predicting with XGBoost: {e}")
        rf_preds["kick_probability"] = 0.0
        rf_preds["loss_probability"] = 0.0
        rf_preds["stuck_pipe_probability"] = 0.0
        return rf_preds
