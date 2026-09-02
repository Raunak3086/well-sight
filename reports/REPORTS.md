# Report Generation Module (`reports/`)

The `reports/` module generates publication-grade PDF risk assessment reports for the **Oil India NWIS (Near-Wellbore Information System)** platform. It uses [ReportLab](https://www.reportlab.com/) to render well planning risk predictions, offset hazard statistics, and operational mitigation factors into a structured document.

---

## Table of Contents

1. [Overview & Architecture](#overview--architecture)
2. [Directory Structure](#directory-structure)
3. [Report Layout & Sections](#report-layout--sections)
4. [Function Reference](#function-reference)
   - [`generate_assessment_report`](#generate_assessment_reportassessment_data-output_path)
5. [API Integration (`POST /reports/generate`)](#api-integration-post-reportsgenerate)
6. [ReportLab Styling & Layout Engine](#reportlab-styling--layout-engine)
7. [Dependencies & Lazy Loading](#dependencies--lazy-loading)
8. [Usage Examples](#usage-examples)

---

## Overview & Architecture

The report generation pipeline transforms high-dimensional ML predictions, offset well analytics, and spatial risk scoring produced by [`assess_location`](file:///d:/PROJECTS/well-sight/api/main.py#L256-L348) into an official **Well Risk Assessment Report** in PDF format.

```mermaid
flowchart TD
    Client([Drilling Engineer / Frontend Client]) -->|POST /reports/generate| API[FastAPI Gateway]
    
    subgraph Location Assessment Pipeline
        API --> Assess[assess_location req]
        Assess --> Geo[Geo Spatial Offset Query]
        Assess --> ML[ML Risk Predictor]
        Assess --> Factors[Risk Factor Evaluator]
        Factors --> AssessmentData[(assessment_data dict)]
    end
    
    subgraph PDF Generation Pipeline
        AssessmentData --> Temp[Create tempfile .pdf]
        Temp --> Generator[[generate_assessment_report]]
        Generator --> DocTemplate[ReportLab SimpleDocTemplate]
        DocTemplate --> Elements[Flowable Elements: Title, Meta, Table, Disclaimers]
        DocTemplate --> PDFBuild[Build PDF: Letter Size]
    end
    
    PDFBuild --> FileResp[FastAPI FileResponse application/pdf]
    FileResp -->|Download PDF: nwis_assessment_report.pdf| Client
```

---

## Directory Structure

```text
reports/
├── __init__.py          # Package initialization file
├── pdf_generator.py     # PDF generation engine using ReportLab
└── REPORTS.md           # Module documentation (this file)
```

### File Breakdown

| File | Description |
| :--- | :--- |
| [`__init__.py`](file:///d:/PROJECTS/well-sight/reports/__init__.py) | Package initialization marker. |
| [`pdf_generator.py`](file:///d:/PROJECTS/well-sight/reports/pdf_generator.py) | Contains the [`generate_assessment_report`](file:///d:/PROJECTS/well-sight/reports/pdf_generator.py#L4-L86) function that constructs flowable ReportLab document elements (Paragraphs, Tables, Spacers) and exports a styled letter-sized PDF. |

---

## Report Layout & Sections

The generated PDF report follows a clean, structured single/multi-page format with customized brand colors:

```text
+-------------------------------------------------------------------------+
|                                                                         |
|            Oil India NWIS - Well Risk Assessment Report                 | [Navy, Heading1, Centered]
|                                                                         |
|  Location Details                                                       | [Cyan, Heading2]
|  Target Depth: 3200.0 m                                                 |
|                                                                         |
|  Risk Assessment Summary                                                | [Cyan, Heading2]
|  Risk Category: HIGH                                                    |
|  High Risk Probability: 0.84                                            |
|  Predicted NPT (Hours): 36.50                                           |
|  Kick Probability: 0.62                                                 | [Optional / if available]
|  Loss Probability: 0.41                                                 | [Optional / if available]
|  Stuck Pipe Probability: 0.73                                           | [Optional / if available]
|                                                                         |
|  Risk Factors                                                           | [Cyan, Heading2]
|  +---------------------+------------+---------------------------------+ |
|  | Factor              | Severity   | Detail                          | | [Navy Header, Bold White]
|  +---------------------+------------+---------------------------------+ |
|  | Offset Kick History | High       | 2 offset kick events reported   | | [Beige rows, Grid borders]
|  | Reactive Shale Zone | Medium     | Disang shale swelling risks     | |
|  +---------------------+------------+---------------------------------+ |
|                                                                         |
|  Generated at: 2026-09-02 10:28:36                                      | [Italic footer]
|  Disclaimer: This report is auto-generated by the NWIS system...         | [Italic footer]
|                                                                         |
+-------------------------------------------------------------------------+
```

### Section Details

1. **Header & Document Title**:
   - Title: `Oil India NWIS - Well Risk Assessment Report`
   - Styled with `colors.navy`, centered alignment (`alignment=1`), based on ReportLab `Heading1`.
2. **Location Details**:
   - Section heading in `colors.cyan`.
   - Displays `Target Depth: <total_depth> m` extracted from `features_used.total_depth`.
3. **Risk Assessment Summary**:
   - **Risk Category**: Categorized risk level (`LOW`, `MEDIUM`, `HIGH`).
   - **High Risk Probability**: Floating point score (formatted to 2 decimal places).
   - **Predicted NPT (Hours)**: Estimated Non-Productive Time in drilling hours.
   - **Hazard Probabilities** (conditional if present):
     - `Kick Probability`
     - `Loss Probability`
     - `Stuck Pipe Probability`
4. **Risk Factors Table**:
   - Structured table listing all identified risk drivers.
   - Headers: `Factor`, `Severity`, `Detail`.
   - Styled with Navy blue header background, white text, beige content background, and black cell borders.
   - If no factors exist, renders `"No significant risk factors identified."` in normal text.
5. **Timestamp & Disclaimer Footer**:
   - Generation timestamp formatted as `YYYY-MM-DD HH:MM:SS`.
   - Standard disclaimer notice: `"Disclaimer: This report is auto-generated by the NWIS system based on ML predictions and historical data."`

---

## Function Reference

### `generate_assessment_report(assessment_data, output_path)`

[Source: `reports/pdf_generator.py:L4-L86`](file:///d:/PROJECTS/well-sight/reports/pdf_generator.py#L4-L86)

```python
def generate_assessment_report(assessment_data: dict, output_path: str) -> None:
    """Generate a PDF risk assessment report using ReportLab.
    
    Args:
        assessment_data: Dictionary containing risk prediction and location data
                         (matching the /assess_location response schema).
        output_path: Absolute or relative file path where the PDF will be written.
        
    Raises:
        RuntimeError: If reportlab is not installed in the environment.
    """
```

#### Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `assessment_data` | `dict` | Yes | The evaluation result dictionary returned by [`assess_location`](file:///d:/PROJECTS/well-sight/api/main.py#L256-L348). |
| `output_path` | `str` | Yes | Target file system path where the generated `.pdf` file will be saved. |

#### Input Schema (`assessment_data`)

```json
{
  "features_used": {
    "total_depth": 3500.0
  },
  "risk_prediction": {
    "risk_category": "HIGH",
    "high_risk_probability": 0.78,
    "predicted_npt_hours": 42.5,
    "kick_probability": 0.65,
    "loss_probability": 0.35,
    "stuck_pipe_probability": 0.70
  },
  "risk_factors": [
    {
      "factor": "Offset Kick History",
      "severity": "HIGH",
      "detail": "2 kick events recorded within 10 km radius"
    },
    {
      "factor": "Deep Well Drilling",
      "severity": "MEDIUM",
      "detail": "Target depth exceeds 3000m HPHT threshold"
    }
  ]
}
```

---

## API Integration (`POST /reports/generate`)

The report generator is exposed through the FastAPI backend at `POST /reports/generate`.

[Source: `api/main.py:L1008-L1024`](file:///d:/PROJECTS/well-sight/api/main.py#L1008-L1024)

### Execution Flow

1. **Client Request**: Receives target well coordinates and parameters (`LocationQuery`).
2. **Unified Assessment**: Invokes [`assess_location(req)`](file:///d:/PROJECTS/well-sight/api/main.py#L256) to perform geospatial lookups, feature engineering, and model inference.
3. **Temp Directory Allocation**: Creates a temporary directory via `tempfile.mkdtemp()`.
4. **Report Rendering**: Calls [`generate_assessment_report(assessment_data, output_path)`](file:///d:/PROJECTS/well-sight/reports/pdf_generator.py#L4).
5. **Streaming Response**: Returns a `FileResponse` with `media_type="application/pdf"` and download filename `"nwis_assessment_report.pdf"`.

### Endpoint Definition

```python
from fastapi.responses import FileResponse
import tempfile
import os
from reports.pdf_generator import generate_assessment_report

@app.post("/reports/generate")
def generate_report(req: LocationQuery):
    # 1. Run assessment
    assessment_data = assess_location(req)
    
    # 2. Generate PDF in a temporary file
    temp_dir = tempfile.mkdtemp()
    output_path = os.path.join(temp_dir, "assessment_report.pdf")
    
    generate_assessment_report(assessment_data, output_path)
    
    # 3. Stream back as file download
    return FileResponse(
        path=output_path,
        filename="nwis_assessment_report.pdf",
        media_type="application/pdf"
    )
```

### Request Example (`curl`)

```bash
curl -X POST "http://localhost:8000/reports/generate" \
     -H "Content-Type: application/json" \
     -d '{
       "lat": 27.4728,
       "lon": 94.9120,
       "radius_km": 15.0,
       "total_depth": 3400.0,
       "well_trajectory": "directional"
     }' \
     --output well_risk_report.pdf
```

---

## ReportLab Styling & Layout Engine

The module uses ReportLab's flowable architecture ([`SimpleDocTemplate`](https://docs.reportlab.com/)) for dynamic document layout.

### Page Specification

- **Page Size**: Letter (`8.5 x 11 inches` / `612 x 792 points`) via `reportlab.lib.pagesizes.letter`.
- **Flow Control**: `SimpleDocTemplate.build(elements)` with automatic pagination and spacing.

### Color Palette

| Name | ReportLab Color Constant | Hex / RGBA Equivalent | Usage |
| :--- | :--- | :--- | :--- |
| **Navy** | `colors.navy` | `#000080` | Document title text, table header background |
| **Cyan** | `colors.cyan` | `#00FFFF` | Section `H2` subheadings |
| **Whitesmoke** | `colors.whitesmoke` | `#F5F5F5` | Table header text |
| **Beige** | `colors.beige` | `#F5F5DC` | Table row background |
| **Black** | `colors.black` | `#000000` | Table grid lines, normal body text |

### Table Style Rules

```python
TableStyle([
    ('BACKGROUND', (0, 0), (-1, 0), colors.navy),       # Navy header background
    ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),  # White header text
    ('ALIGN', (0, 0), (-1, -1), 'LEFT'),               # Left align all cells
    ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),    # Bold header font
    ('BOTTOMPADDING', (0, 0), (-1, 0), 12),             # Header padding
    ('BACKGROUND', (0, 1), (-1, -1), colors.beige),     # Beige body rows
    ('GRID', (0, 0), (-1, -1), 1, colors.black)        # 1px border grid
])
```

- **Column Widths**: `[150, 100, 250]` points for Factor, Severity, and Detail respectively.

---

## Dependencies & Lazy Loading

### Required Dependency

- **`reportlab`**: Python PDF generation library (`pip install reportlab`).

### Lazy Loading Architecture

To prevent API startup failures in minimal environments or worker processes that do not generate reports, `reportlab` is imported lazily inside [`generate_assessment_report`](file:///d:/PROJECTS/well-sight/reports/pdf_generator.py#L6-L12):

```python
try:
    from reportlab.lib.pagesizes import letter
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
except ImportError as exc:
    raise RuntimeError("PDF generation requires the reportlab package") from exc
```

> [!NOTE]
> This ensures that the FastAPI application starts instantly without requiring ReportLab if report generation endpoints are not called.

---

## Usage Examples

### Standalone Script Generation

```python
import os
from reports.pdf_generator import generate_assessment_report

sample_assessment = {
    "features_used": {
        "total_depth": 3850.0
    },
    "risk_prediction": {
        "risk_category": "HIGH",
        "high_risk_probability": 0.82,
        "predicted_npt_hours": 48.0,
        "kick_probability": 0.74,
        "loss_probability": 0.28,
        "stuck_pipe_probability": 0.65
    },
    "risk_factors": [
        {
            "factor": "Severe Offset Kick",
            "severity": "HIGH",
            "detail": "Well NHK-42 experienced gas influx at 3200m"
        },
        {
            "factor": "High Mud Weight Window",
            "severity": "MEDIUM",
            "detail": "Mud weight variance > 2.5 ppg required in Barail formation"
        }
    ]
}

output_file = os.path.abspath("test_assessment_report.pdf")
generate_assessment_report(sample_assessment, output_file)
print(f"Report successfully written to {output_file}")
```
