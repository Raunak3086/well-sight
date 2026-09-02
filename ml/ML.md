# Machine Learning Module Documentation (`ml/`)

## 1. Overview

The `ml/` module provides predictive risk intelligence and drilling downtime estimation for the **eRTMAC-NWIS (Nearby Wells Intelligence System)**. By mining relational knowledge and historical drilling incident patterns from the **Neo4j** knowledge graph, this module translates offset well experiences into actionable risk probabilities and Non-Productive Time (NPT) forecasts for planned and active wells.

The machine learning subsystem implements a modular two-tier architecture:
1. **Core Random Forest Pipeline (`train_rf.py`):** Trains a balanced `RandomForestClassifier` for drilling hazard categorization (Low, Medium, High) and a `RandomForestRegressor` for expected NPT hours estimation across 20+ graph-extracted features.
2. **Gradient Boosted Ensemble (`ensemble.py`):** An optional ensemble layer combining Random Forest and **XGBoost** models for general risk, combined NPT forecasts, and dedicated per-incident hazard models for gas kicks, lost circulation, and stuck pipe.

```mermaid
flowchart LR
    subgraph Knowledge_Graph["Neo4j Knowledge Graph"]
        W[Well Nodes]
        E[Event Nodes]
        F[Formation Nodes]
        C[Casing Nodes]
        EQ[Equipment Nodes]
        O[(OFFSET_OF Edges)]
    end

    subgraph Feature_Engineering["Feature Extraction & Engineering"]
        BF["build_features.py<br/>build_feature_table()"]
        CSV[("data/ml_features.csv")]
    end

    subgraph Training_Pipelines["Supervised Training Pipelines"]
        TRF["train_rf.py<br/>train_risk_model()"]
        ENS["ensemble.py<br/>train_ensemble()"]
    end

    subgraph Model_Artifacts["Serialized Artifacts (data/models/)"]
        M1["risk_classifier.pkl<br/>npt_regressor.pkl"]
        M2["xgb_risk_classifier.pkl<br/>xgb_npt_regressor.pkl"]
        M3["xgb_kick_model.pkl<br/>xgb_loss_model.pkl<br/>xgb_stuck_model.pkl"]
        M4["feature_importances.csv<br/>feature_columns.txt"]
    end

    subgraph Inference_Engine["Runtime Inference & API"]
        PR["predict_risk()"]
        PE["predict_ensemble()"]
        API["FastAPI Endpoints<br/>/predict_risk<br/>/predict_ensemble"]
    end

    Knowledge_Graph --> BF
    BF --> CSV
    CSV --> TRF
    CSV --> ENS
    TRF --> M1
    TRF --> M4
    ENS --> M2
    ENS --> M3
    M1 & M4 --> PR
    M1 & M2 & M3 & M4 --> PE
    PR --> API
    PE --> API
```

---

## 2. Directory Structure

```
ml/
├── __init__.py           # Package marker
├── build_features.py     # Graph-to-table ETL: extracts Neo4j subgraphs into ML features
├── train_rf.py           # Random Forest classifier and regressor training + inference
└── ensemble.py           # Optional XGBoost ensemble & event-specific hazard models
```

### File Index

| File | Description | Key Components |
| :--- | :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/ml/__init__.py) | Package initialization marker. | Package export namespace |
| [`build_features.py`](file:///d:/PROJECTS/well-sight/ml/build_features.py) | Executes Cypher queries on Neo4j, aggregates offset metrics, computes derived indicators, and saves feature matrix. | [`build_feature_table()`](file:///d:/PROJECTS/well-sight/ml/build_features.py#L10-L191) |
| [`train_rf.py`](file:///d:/PROJECTS/well-sight/ml/train_rf.py) | Trains Random Forest risk classifier and NPT regressor with stratified validation; runs single-model inference. | [`FEATURE_COLUMNS`](file:///d:/PROJECTS/well-sight/ml/train_rf.py#L17-L51), [`train_risk_model()`](file:///d:/PROJECTS/well-sight/ml/train_rf.py#L54-L165), [`predict_risk()`](file:///d:/PROJECTS/well-sight/ml/train_rf.py#L167-L227) |
| [`ensemble.py`](file:///d:/PROJECTS/well-sight/ml/ensemble.py) | Trains and serves ensemble models combining Random Forest and XGBoost with individual event risk estimation. | [`train_ensemble()`](file:///d:/PROJECTS/well-sight/ml/ensemble.py#L18-L87), [`predict_ensemble()`](file:///d:/PROJECTS/well-sight/ml/ensemble.py#L89-L172) |

---

## 3. Feature Table Specification

The feature generation pipeline in [`build_features.py`](file:///d:/PROJECTS/well-sight/ml/build_features.py) extracts **24 input features** and **2 target labels** from Neo4j. Features span well properties, offset event histories, geomechanical boundaries, lithology indicators, and spatial geometry.

### 3.1 Model Features (`FEATURE_COLUMNS`)

| # | Feature Name | Category | Data Type | Source / Calculation | Description |
| :-: | :--- | :--- | :-: | :--- | :--- |
| 1 | `total_depth` | Well Geometry | `float` | `w.total_depth_m` | Planned or actual total measured depth (meters) of the wellbore. |
| 2 | `num_offset_wells` | Offset Aggregates | `int` | `count(DISTINCT offset_w)` | Count of neighboring wells connected via `[:OFFSET_OF]` edges. |
| 3 | `num_offset_kicks` | Offset Incident History | `int` | `sum(oe.type = 'kick')` | Cumulative gas/fluid influx kick incidents across offset wells. |
| 4 | `num_offset_losses` | Offset Incident History | `int` | `sum(oe.type = 'loss_circulation')` | Cumulative lost circulation events across offset wells. |
| 5 | `avg_offset_npt` | Offset NPT & Downtime | `float` | `avg(oe.npt_hours)` | Mean Non-Productive Time (hours) per incident on offset wells. |
| 6 | `num_offset_stuck_pipe` | Offset Incident History | `int` | `sum(oe.type = 'stuck_pipe')` | Cumulative stuck pipe incidents recorded across offset wells. |
| 7 | `num_offset_blowouts` | Offset Incident History | `int` | `sum(oe.type = 'blowout')` | Cumulative well control blowout events across offset wells. |
| 8 | `max_offset_mud_weight` | Drilling / Mud Window | `float` | `max(oe.mud_weight_ppg)` | Maximum mud weight (ppg) utilized during offset well incidents. |
| 9 | `min_offset_mud_weight` | Drilling / Mud Window | `float` | `min(oe.mud_weight_ppg > 0)` | Minimum active mud weight (ppg) utilized during offset incidents. |
| 10 | `mud_weight_range` | Drilling / Mud Window | `float` | `max_mw - min_mw` | Derived spread between maximum and minimum offset mud weights. |
| 11 | `max_offset_event_depth` | Depth & Geometry | `float` | `max(oe.depth_m)` | Deepest measured depth (meters) where an offset incident occurred. |
| 12 | `event_depth_ratio` | Depth & Geometry | `float` | `max_offset_event_depth / total_depth` | Ratio of maximum offset incident depth relative to target well total depth. |
| 13 | `total_offset_npt` | Offset NPT & Downtime | `float` | `sum(oe.npt_hours)` | Cumulative Non-Productive Time (hours) logged across all offset incidents. |
| 14 | `num_offset_events_total`| Offset Incident History | `int` | `count(oe)` | Total count of all drilling incidents occurring across offset wells. |
| 15 | `num_formations_avg` | Geology & Stratigraphy | `float` | `total_offset_formations / num_offset_wells` | Average number of distinct formations penetrated per offset well. |
| 16 | `has_reactive_shale` | Geology & Stratigraphy | `int` (0/1) | String matching on `offset_lithologies` | Flag indicating whether offset formations contain reactive `shale` or `clay`. |
| 17 | `num_equipment_avg` | Drilling Complexity | `float` | `total_offset_equipment / num_offset_wells` | Average number of distinct equipment tools used per offset well. |
| 18 | `num_casing_strings` | Well Design Complexity | `int` | `count(DISTINCT c)` | Total casing strings planned or installed for the target well. |
| 19 | `num_equipment` | Well Design Complexity | `int` | `count(DISTINCT eq)` | Total distinct equipment components utilized on target well. |
| 20 | `nearest_offset_distance_km` | Spatial Proximity | `float` | `min(r.distance_km)` | Haversine distance (km) to the nearest offset well in the graph. |
| 21 | `trajectory_encoded` | Well Geometry | `int` | Categorical Map | Wellbore trajectory profile: `vertical`=0, `directional`=1, `horizontal`=2, `ERD`=3. |
| 22 | `pore_pressure_ppg` | Geomechanics | `float` | `w.pore_pressure_ppg` | Formation pore pressure gradient (ppg) at target location. |
| 23 | `fracture_gradient_ppg` | Geomechanics | `float` | `w.fracture_gradient_ppg` | Formation fracture breakdown gradient (ppg) at target location. |
| 24 | `num_target_formations` | Geology & Stratigraphy | `int` | `size(formations)` | Total distinct geological formations penetrated by the target well. |

### 3.2 Target Variables & Metadata

| Column Name | Type | Target Model | Derivation Rule |
| :--- | :-: | :--- | :--- |
| `well_id` | `str` | Identifier | Unique well identification string (e.g., `"WELL-001"`). Excluded from feature matrix $X$. |
| `risk_label` | `int` (0/1) | Risk Classifiers | `1` if target well experienced `kick`, `loss_circulation`, or `stuck_pipe`; `0` otherwise. |
| `target_npt_hours` | `float` | NPT Regressors | Sum of all incident NPT hours recorded on the target well (`0.0` if none). |
| `kick_event` | `int` (0/1) | Event Risk Model | `1` if target experienced a kick incident; falls back to `(num_offset_kicks > 0)`. |
| `loss_event` | `int` (0/1) | Event Risk Model | `1` if target experienced lost circulation; falls back to `(num_offset_losses > 0)`. |
| `stuck_pipe_event` | `int` (0/1) | Event Risk Model | `1` if target experienced stuck pipe; falls back to `(num_offset_stuck_pipe > 0)`. |

---

## 4. Model Architecture & Ecosystem

```mermaid
graph TD
    subgraph Data_Source["Knowledge Graph Layer"]
        Neo4j[(Neo4j DB)]
    end

    subgraph ETL["Feature Extraction Pipeline"]
        Cypher[Cypher Aggregation Query]
        Transform[Derived Feature Transforms<br/>- mud_weight_range<br/>- event_depth_ratio<br/>- has_reactive_shale<br/>- trajectory_encoded]
        CSV[ml_features.csv]
    end

    subgraph RF_Training["Random Forest Pipeline (train_rf.py)"]
        RFC["RandomForestClassifier<br/>- 200 Estimators<br/>- class_weight='balanced'<br/>- StratifiedKFold CV"]
        RFR["RandomForestRegressor<br/>- 200 Estimators<br/>- max_depth=10<br/>- RMSE Evaluated"]
        Imp["Feature Importance<br/>Calculation"]
    end

    subgraph XGB_Training["Optional XGBoost Pipeline (ensemble.py)"]
        XGBC["XGBClassifier (Risk)"]
        XGBR["XGBRegressor (NPT)"]
        XGBK["XGBClassifier (Kick)"]
        XGBL["XGBClassifier (Loss)"]
        XGBS["XGBClassifier (Stuck Pipe)"]
    end

    subgraph Storage["Model Storage (data/models/)"]
        P1[risk_classifier.pkl]
        P2[npt_regressor.pkl]
        P3[feature_importances.csv]
        P4[feature_columns.txt]
        P5[xgb_risk_classifier.pkl]
        P6[xgb_npt_regressor.pkl]
        P7[xgb_kick_model.pkl]
        P8[xgb_loss_model.pkl]
        P9[xgb_stuck_model.pkl]
    end

    subgraph Inference["Inference & Ensembling"]
        Input[Input Feature Dict]
        Align[Align to feature_columns.txt]
        InferenceRF[RF Prediction Engine]
        InferenceXGB[XGB Prediction Engine]
        EnsembleAvg[Ensemble Averaging]
        TierMap[3-Tier Risk Classifier]
        Output[Output Risk Assessment Payload]
    end

    Neo4j --> Cypher
    Cypher --> Transform
    Transform --> CSV
    CSV --> RFC & RFR
    RFC --> P1 & Imp
    RFR --> P2
    Imp --> P3
    RFC -.-> P4
    CSV --> XGBC & XGBR & XGBK & XGBL & XGBS
    XGBC --> P5
    XGBR --> P6
    XGBK --> P7
    XGBL --> P8
    XGBS --> P9

    Input --> Align
    Align --> InferenceRF & InferenceXGB
    P1 & P2 & P4 --> InferenceRF
    P5 & P6 & P7 & P8 & P9 & P4 --> InferenceXGB
    InferenceRF --> EnsembleAvg
    InferenceXGB --> EnsembleAvg
    EnsembleAvg --> TierMap
    TierMap --> Output
```

---

## 5. 3-Tier Risk Classification

Drilling risk is categorized into three standardized operational tiers based on the model's calibrated positive-class probability $P(\text{Risk})$:

| Risk Category | Probability Range | Severity & Operational Context | Recommended Engineering Actions |
| :---: | :---: | :--- | :--- |
| **Low** | $P(\text{Risk}) < 0.30$ | Low offset incident density. Stable drilling window, standard geopressure margins, and minimal historical downtime in immediate vicinity. | • Standard drilling parameters and routine BHA inspection.<br/>• Standard trip sheet monitoring and routine mud logging.<br/>• Standard casing seat verification. |
| **Medium** | $0.30 \le P(\text{Risk}) \le 0.60$ | Moderate historical incident occurrence (e.g., minor losses or isolated kick events in offsets), narrower mud weight margin, or reactive formations. | • Increase mud logging frequency and monitor real-time ECD.<br/>• Pre-stage lost circulation materials (LCM) on site.<br/>• Implement flow checks before and after penetrating target formations.<br/>• Review offset event depths relative to current bit depth. |
| **High** | $P(\text{Risk}) > 0.60$ | High offset event frequency, significant offset NPT (stuck pipe, severe kicks, loss zones), high mud weight range, or severe pore pressure/fracture gradient convergence. | • Review wellbore stability model and geopressure profile.<br/>• Conduct pre-spud risk workshop with rig superintendent.<br/>• Ensure high-pressure blowout preventer (BOP) certification.<br/>• Maintain high-density LCM and heavy mud pill inventory on location.<br/>• Implement automated trip margin and pit volume deviation alerts. |

---

## 6. Training Pipeline

The training pipeline transforms raw graph relations into validated predictive models using the following structured stages:

```mermaid
sequenceDiagram
    autonumber
    participant Neo4j as Neo4j Graph
    participant BF as build_features.py
    participant CSV as ml_features.csv
    participant TRF as train_rf.py
    participant ENS as ensemble.py
    participant Disk as data/models/

    BF->>Neo4j: Execute Cypher Aggregation Query
    Neo4j-->>BF: Return Tabular Node/Edge Data
    BF->>BF: Compute Derived Ratios, Flags & Encodings
    BF->>CSV: Write DataFrame to data/ml_features.csv
    
    TRF->>CSV: Read Feature Table
    TRF->>TRF: Stratified Train/Test Split (80/20)
    TRF->>TRF: Fit RandomForestClassifier (class_weight='balanced')
    TRF->>TRF: Run 5-fold Stratified Cross-Validation (F1 metric)
    TRF->>TRF: Fit RandomForestRegressor (NPT Hours, RMSE metric)
    TRF->>TRF: Compute Gini Feature Importances
    TRF->>Disk: Persist risk_classifier.pkl, npt_regressor.pkl, feature_importances.csv, feature_columns.txt
    
    OPT XGBoost Installed
        ENS->>CSV: Read Feature Table
        ENS->>ENS: Fit XGBClassifier (Risk) & XGBRegressor (NPT)
        ENS->>ENS: Fit Event Models (Kick, Loss, Stuck Pipe)
        ENS->>Disk: Persist xgb_risk_classifier.pkl, xgb_npt_regressor.pkl, xgb_*_model.pkl
    END
```

### 6.1 Data Extraction & Derived Transformation
[`build_feature_table()`](file:///d:/PROJECTS/well-sight/ml/build_features.py#L10-L191) aggregates offset well incidents, depth metrics, and equipment usage in a single transactional Cypher query. In-memory pandas transformations compute:
- **Mud Weight Range:** `max_offset_mud_weight - min_offset_mud_weight` clipped at `0.0`.
- **Event Depth Ratio:** `max_offset_event_depth / total_depth`.
- **Formation / Equipment Density:** `total_offset_formations / num_offset_wells`.
- **Reactive Shale Flag:** Regex scanning for `'shale'` or `'clay'` across lithology lists.
- **Trajectory Encoding:** Integer categorical mapping (`vertical: 0`, `directional: 1`, `horizontal: 2`, `ERD: 3`).

### 6.2 Class Imbalance Handling
Because drilling incidents are relatively infrequent in standard field datasets, `train_risk_model()` configures `class_weight='balanced'` inside the `RandomForestClassifier`. This automatically adjusts weights inversely proportional to class frequencies:
$$w_j = \frac{n_{\text{samples}}}{n_{\text{classes}} \times n_j}$$

### 6.3 Cross-Validation & Metric Evaluation
- **Classification:** Uses `StratifiedKFold(n_splits=5, shuffle=True, random_state=42)` when dataset size $N \ge 20$, reporting mean F1 score and standard deviation.
- **Regression:** Evaluates out-of-sample error using `sklearn.metrics.root_mean_squared_error` to predict non-productive hours accurately without scale compression.

### 6.4 Model Serialization
All artifacts are saved to `data/models/`:
- `risk_classifier.pkl`: Serialized `RandomForestClassifier`.
- `npt_regressor.pkl`: Serialized `RandomForestRegressor`.
- `feature_importances.csv`: Gini importance ranking of all input features.
- `feature_columns.txt`: Ordered list of expected feature names for inference alignment.

---

## 7. Prediction & Inference Flow

During runtime (invoked via REST API endpoints or autonomous agent workflows), inference follows a deterministic pipeline:

```mermaid
flowchart TD
    Req[Incoming Features Dictionary] --> Check{Models Available?}
    Check -- No --> Err["Return {'error': 'Model not trained yet.'}"]
    Check -- Yes --> LoadCols[Load expected columns from feature_columns.txt]
    LoadCols --> Align[Align DataFrame & Impute Missing with 0.0]
    
    Align --> RF_Class[RF Classifier: predict_proba]
    Align --> RF_Reg[RF Regressor: predict NPT]
    
    Align --> XGB_Check{XGBoost Models<br/>Available?}
    XGB_Check -- Yes --> XGB_Class[XGB Classifier: predict_proba]
    XGB_Check -- Yes --> XGB_Reg[XGB Regressor: predict NPT]
    XGB_Check -- Yes --> XGB_Events[XGB Event Models: Kick, Loss, Stuck]
    
    RF_Class & XGB_Class --> AvgProb["avg_risk = (RF_prob + XGB_prob) / 2.0"]
    RF_Reg & XGB_Reg --> AvgNPT["avg_npt = (RF_npt + XGB_npt) / 2.0"]
    
    XGB_Check -- No / Fallback --> RF_Only["avg_risk = RF_prob<br/>avg_npt = RF_npt<br/>event_probs = 0.0"]
    
    AvgProb --> Categorize{"Categorize Risk"}
    RF_Only --> Categorize
    
    Categorize -- "avg_risk > 0.6" --> High["risk_category = 'High'"]
    Categorize -- "0.3 < avg_risk <= 0.6" --> Med["risk_category = 'Medium'"]
    Categorize -- "avg_risk <= 0.3" --> Low["risk_category = 'Low'"]
    
    High & Med & Low --> Payload["Return JSON Response"]
```

### 7.1 Input Feature Alignment
Inference accepts a dictionary representing planned well parameters and offset summaries. To guarantee model stability:
1. `feature_columns.txt` is loaded to retrieve the exact feature ordering from training.
2. Any missing keys in the dictionary are imputed with `0.0`.
3. Excess keys are discarded, maintaining column alignment.

### 7.2 Ensemble Averaging Formula
When XGBoost artifacts are present, predictions are ensembled using equal weighting:
$$P_{\text{ensemble}}(\text{High Risk}) = \frac{P_{\text{RF}}(\text{Risk}) + P_{\text{XGB}}(\text{Risk})}{2}$$
$$\text{NPT}_{\text{ensemble}} = \frac{\text{NPT}_{\text{RF}} + \text{NPT}_{\text{XGB}}}{2}$$

Individual hazard probabilities ($P_{\text{kick}}$, $P_{\text{loss}}$, $P_{\text{stuck\_pipe}}$) are calculated from dedicated XGBoost binary classifiers.

---

## 8. File Reference & API Signatures

### 8.1 [`build_features.py`](file:///d:/PROJECTS/well-sight/ml/build_features.py)

#### [`build_feature_table(output_path=None)`](file:///d:/PROJECTS/well-sight/ml/build_features.py#L10-L191)
Queries Neo4j knowledge graph, computes aggregates and derived features, and saves the resulting feature matrix to CSV.
- **Parameters:**
  - `output_path` (*Optional[str]*): Destination path for feature CSV (defaults to `data/ml_features.csv` resolved relative to project root).
- **Returns:** `pandas.DataFrame` or `None` if graph contains no well records.
- **Process:**
  - Executes comprehensive Cypher match query collecting well properties, formation counts, equipment counts, casing strings, and offset event aggregates.
  - Generates derived features (`mud_weight_range`, `event_depth_ratio`, `num_formations_avg`, `num_equipment_avg`, `has_reactive_shale`, `trajectory_encoded`, `risk_label`).
  - Drops temporary intermediate columns (`offset_lithologies`, `wellbore_trajectory`, etc.).
  - Creates parent directories and writes CSV.

---

### 8.2 [`train_rf.py`](file:///d:/PROJECTS/well-sight/ml/train_rf.py)

#### `FEATURE_COLUMNS`
Constant list defining the canonical set of 24 numerical and encoded features used across training and inference.

#### [`train_risk_model(features_path=None, model_dir=None)`](file:///d:/PROJECTS/well-sight/ml/train_rf.py#L54-L165)
Trains the primary Random Forest classifier and regressor from the extracted feature dataset.
- **Parameters:**
  - `features_path` (*Optional[str]*): Path to input feature CSV (defaults to `data/ml_features.csv`).
  - `model_dir` (*Optional[str]*): Target directory for saving model binaries and metadata (defaults to `data/models/`).
- **Classifier Hyperparameters:**
  - `n_estimators=200`, `max_depth=10`, `min_samples_split=3`, `min_samples_leaf=2`, `class_weight='balanced'`, `random_state=42`.
- **Regressor Hyperparameters:**
  - `n_estimators=200`, `max_depth=10`, `min_samples_split=3`, `min_samples_leaf=2`, `random_state=42`.
- **Outputs Created:**
  - `risk_classifier.pkl`
  - `npt_regressor.pkl`
  - `feature_importances.csv`
  - `feature_columns.txt`

#### [`predict_risk(features_dict, model_dir=None)`](file:///d:/PROJECTS/well-sight/ml/train_rf.py#L167-L227)
Evaluates drilling risk probability and NPT hours using the trained Random Forest models.
- **Parameters:**
  - `features_dict` (*dict*): Dictionary mapping feature names to numerical values.
  - `model_dir` (*Optional[str]*): Directory containing serialized models (defaults to `data/models/`).
- **Returns:**
  ```python
  {
      "high_risk_probability": float,  # Calibrated probability [0.0 - 1.0]
      "predicted_npt_hours": float,    # Expected Non-Productive Time in hours
      "risk_category": str             # "Low" | "Medium" | "High"
  }
  ```

---

### 8.3 [`ensemble.py`](file:///d:/PROJECTS/well-sight/ml/ensemble.py)

#### [`train_ensemble(features_path=None, model_dir=None)`](file:///d:/PROJECTS/well-sight/ml/ensemble.py#L18-L87)
Trains the complete ensemble suite: updates Random Forest models, trains gradient-boosted XGBoost risk and NPT models, and trains dedicated per-incident event models.
- **Parameters:**
  - `features_path` (*Optional[str]*): Path to feature CSV.
  - `model_dir` (*Optional[str]*): Directory to persist model binaries.
- **Trained Models (when XGBoost is available):**
  - `xgb_risk_classifier.pkl`: `XGBClassifier(n_estimators=200, max_depth=6, eval_metric='logloss')`
  - `xgb_npt_regressor.pkl`: `XGBRegressor(n_estimators=200, max_depth=6)`
  - `xgb_kick_model.pkl`: `XGBClassifier(n_estimators=100, max_depth=4, eval_metric='logloss')`
  - `xgb_loss_model.pkl`: `XGBClassifier(n_estimators=100, max_depth=4, eval_metric='logloss')`
  - `xgb_stuck_model.pkl`: `XGBClassifier(n_estimators=100, max_depth=4, eval_metric='logloss')`

#### [`predict_ensemble(features_dict, model_dir=None)`](file:///d:/PROJECTS/well-sight/ml/ensemble.py#L89-L172)
Performs ensemble inference by combining Random Forest and XGBoost predictions and evaluating specific event hazard probabilities.
- **Parameters:**
  - `features_dict` (*dict*): Input well feature dictionary.
  - `model_dir` (*Optional[str]*): Model storage directory.
- **Returns:**
  ```python
  {
      "high_risk_probability": float,   # Ensemble average probability [0.0 - 1.0]
      "predicted_npt_hours": float,     # Ensemble average NPT hours
      "risk_category": str,             # "Low" | "Medium" | "High"
      "kick_probability": float,        # Gas/fluid kick probability [0.0 - 1.0]
      "loss_probability": float,        # Lost circulation probability [0.0 - 1.0]
      "stuck_pipe_probability": float   # Stuck pipe probability [0.0 - 1.0]
  }
  ```
- **Fallback Behavior:** If XGBoost is unavailable or an error occurs during inference, falls back gracefully to Random Forest predictions with `0.0` for specific event hazard probabilities.

---

### 8.4 [`__init__.py`](file:///d:/PROJECTS/well-sight/ml/__init__.py)
Package marker establishing `ml/` as an importable Python module within the application.

---

## 9. Dependencies & Environment

The `ml/` module relies on standard scientific and machine learning libraries:

| Dependency | Purpose | Key Modules & APIs Used |
| :--- | :--- | :--- |
| **`scikit-learn`** | Core ML algorithms, model validation, and metrics | `RandomForestClassifier`, `RandomForestRegressor`, `StratifiedKFold`, `train_test_split`, `cross_val_score`, `root_mean_squared_error`, `classification_report` |
| **`xgboost`** | Gradient boosted trees for ensemble and incident models | `xgb.XGBClassifier`, `xgb.XGBRegressor` |
| **`joblib`** | Binary model persistence and deserialization | `joblib.dump()`, `joblib.load()` |
| **`pandas`** | Tabular feature engineering, data cleaning, and CSV I/O | `DataFrame`, `read_csv()`, `to_csv()`, `fillna()`, `apply()` |
| **`numpy`** | Numerical array processing and array statistics | `np.unique()`, `np.ndarray` |
| **`neo4j`** | Graph database Bolt driver for feature extraction | `get_driver()`, `session.run()` |

---

## 10. Usage Examples

### 10.1 Building Features and Training Models

```python
from ml.build_features import build_feature_table
from ml.train_rf import train_risk_model
from ml.ensemble import train_ensemble

# Step 1: Extract graph features into CSV
df = build_feature_table()

# Step 2: Train Random Forest models
train_risk_model()

# Step 3: Train XGBoost ensemble and event models (optional)
train_ensemble()
```

### 10.2 Performing Risk Inference

```python
from ml.ensemble import predict_ensemble

well_features = {
    "total_depth": 3500.0,
    "num_offset_wells": 4,
    "num_offset_kicks": 2,
    "num_offset_losses": 1,
    "avg_offset_npt": 18.5,
    "num_offset_stuck_pipe": 1,
    "num_offset_blowouts": 0,
    "max_offset_mud_weight": 14.2,
    "min_offset_mud_weight": 9.8,
    "mud_weight_range": 4.4,
    "max_offset_event_depth": 3200.0,
    "event_depth_ratio": 0.914,
    "total_offset_npt": 74.0,
    "num_offset_events_total": 4,
    "num_formations_avg": 5.0,
    "has_reactive_shale": 1,
    "num_equipment_avg": 6.0,
    "num_casing_strings": 3,
    "num_equipment": 7,
    "nearest_offset_distance_km": 3.2,
    "trajectory_encoded": 1,  # directional
    "pore_pressure_ppg": 11.5,
    "fracture_gradient_ppg": 15.2,
    "num_target_formations": 6,
}

prediction = predict_ensemble(well_features)
print(f"Risk Category: {prediction['risk_category']}")
print(f"High Risk Probability: {prediction['high_risk_probability']:.2%}")
print(f"Predicted NPT: {prediction['predicted_npt_hours']:.1f} hours")
print(f"Kick Probability: {prediction['kick_probability']:.2%}")
print(f"Lost Circulation Probability: {prediction['loss_probability']:.2%}")
print(f"Stuck Pipe Probability: {prediction['stuck_pipe_probability']:.2%}")
```
