# eRTMAC-NWIS — Phase 5B Implementation Walkthrough
## Recommendation & Mitigation Engine: Grounded Operational Guidance

> **Smart India Hackathon 2026 — Problem Statement 26121**  
> **eRTMAC-NWIS: Nearby Wells Intelligence System**  
> **Organization:** Oil India Limited (OIL)

---

## 1. Executive Summary

Phase 5B transforms retrieved historical offset well evidence and active drilling hazard predictions into **grounded, auditable operational guidance** for Oil India Limited drilling operations. 

Following the strict architectural sequence:
$$\text{Evidence} \longrightarrow \text{Similar Historical Cases} \longrightarrow \text{Successful Remediation} \longrightarrow \text{Engineering Guidance} \longrightarrow \text{Grounded Recommendation}$$

The system explicitly distinguishes empirical historical offset observations (`HISTORICAL_DDR`) from deterministic, physics-based well-control rules (`ENGINEERING_RULE`) and predictive hazard risk models (`ML_MODEL`).

### Key Verification Metrics:
- **Phase 5B Test Suite:** **16/16 tests passing** (`tests/test_recommendation_engine.py`).
- **Full Platform Regression:** **302/302 tests passing** (286 baseline + 16 new Phase 5B tests, 0 failures, 0 errors).
- **Frontend TypeScript Validation:** **0 compilation errors** (`npx tsc --noEmit`).
- **Active API Routes:** Expanded to **58 endpoints**.

---

## 2. Recommendation Pipeline Architecture

```mermaid
graph TD
    A[Realtime Drilling Telemetry / Active Well State] --> B[Phase 4B Multi-Hazard Models & Central Risk Engine]
    B --> C{Active Hazard Identified?}
    C -->|Yes| D[Recommendation Engine: POST /recommendations/generate]
    
    subgraph "Core Recommendation Processing"
        D --> E[Safety Guardrail Evaluator: safety.py]
        E -->|Kick / Influx| S1[Critical Well Control Escalation: Mandatory Hard Shut-In]
        E -->|Severe Loss| S2[Operational Escalation: Superintendent Alert]
        
        D --> F[Mitigation Retriever: retrieval.py]
        F --> G[Multi-Pillar Ranking: ranking.py]
        G --> H[Evidence Sufficiency Classifier: HIGH / MED / LOW / INSUFFICIENT]
        
        D --> I[Deterministic Engineering Rules: rules.py]
        I -->|API RP 59 / IADC| J[Deterministic Action Items: source=ENGINEERING_RULE]
        
        G --> K[Empirical Historical Actions: source=HISTORICAL_DDR]
        
        J --> L[Priority Re-Ranking & Citation Binding]
        K --> L
        
        L --> M[Optional Grounded LLM Advisory: engine.py]
        M -->|Anti-Hallucination Guardrails| N[Decision-Support Synthesis]
    end
    
    L --> O[RecommendationResponse Payload]
    N --> O
    O --> P[Frontend: RecommendationPanel in Realtime Dashboard]
```

---

## 3. Historical Retrieval Strategy

The historical retrieval module (`recommendation/retrieval.py`) queries the indexed drilling knowledge corpus:

1. **Hazard Taxonomy Matching:** Filters historical events matching the active hazard class (`loss_circulation`, `kick`, `stuck_pipe`, `wellbore_instability`, `cement_failure`, etc.) or domain synonyms (e.g. *influx*, *differential sticking*, *sloughing shale*).
2. **Stratigraphic & Spatial Context:** Prioritizes offset events penetrating the same geological formation and measured depth interval ($\pm 400\text{ m}$).
3. **Text Sanitization:** Sanitizes untrusted daily drilling report (DDR) strings against prompt injection attempts before scoring or synthesis.
4. **Resolution Outcome Extraction:** Extracts documented remedial actions (`remedial_action`), observed outcomes (`historical_outcome`), and lessons learned (`lessons_learned`).
5. **Traceable Citations:** Preserves exact document name, page number, incident summary, and document bounding boxes.

---

## 4. Multi-Factor Ranking Formula

Historical mitigation actions are ranked using a transparent, six-pillar formula normalized to $[0.0, 1.0]$:

$$\text{Ranking Score} = 0.25 S_{\text{formation}} + 0.20 S_{\text{depth}} + 0.15 S_{\text{well}} + 0.15 S_{\text{hazard}} + 0.15 S_{\text{success}} + 0.10 S_{\text{confidence}}$$

### Justification of Component Weights:

| Pillar | Weight | Rationale & Physical Significance |
| :--- | :---: | :--- |
| **Stratigraphic Formation ($S_{\text{formation}}$)** | **0.25** | Lithology, pore pressure regimes, and fracture gradients dictate mitigation physics (e.g., fractured carbonates in *Sylhet* require vastly different LCM blends than reactive *Barail* shales). |
| **Depth Proximity ($S_{\text{depth}}$)** | **0.20** | Exponential decay $\exp(-\frac{|\Delta \text{depth}|}{400\text{ m}})$ reflects hydrostatic head, overburden stress, and temperature regimes. |
| **Well Proximity ($S_{\text{well}}$)** | **0.15** | Wells within the same structural block or field (e.g. *OIL-ASSAM* prefix) share structural continuity and fault compartmentalization. |
| **Hazard Subtype ($S_{\text{hazard}}$)** | **0.15** | Matches specific hazard mechanics (e.g. severe vs. seepage losses, differential sticking vs. mechanical pack-off). |
| **Documented Success ($S_{\text{success}}$)** | **0.15** | Evaluates documented outcome text (e.g. *"losses cured"*, *"pipe freed"* score $0.95$; *"unsuccessful"*, *"sidetracked"* score $0.20$). |
| **Evidence Confidence ($S_{\text{confidence}}$)** | **0.10** | OCR and extraction confidence from ingestion validation. |

Every recommendation item exposes its complete `score_breakdown` for inspection by drilling superintendents.

---

## 5. Evidence Sufficiency Tiers

To prevent hallucination or over-confidence when historical data is scarce, the engine classifies evidence into four strict tiers:

```text
HIGH:
  Multiple highly similar historical cases (Score >= 0.70) or top score >= 0.80.
  -> Generates high-confidence historical mitigation recommendations.

MEDIUM:
  One or more reasonably similar cases (Score >= 0.50).
  -> Recommends empirical actions with standard operational verification.

LOW:
  Limited evidence or weak similarity (0.30 <= Score < 0.50).
  -> Flags warning: verify mitigation against active wellbore pressures.

INSUFFICIENT:
  Zero matching cases or score < 0.30.
  -> Outputs explicit warning: "No sufficiently similar historical mitigation was found for this formation/depth. Consult approved engineering procedures. Do not hallucinate alternatives."
```

---

## 6. Hazard-Specific Mitigation Rules

The deterministic engineering rules layer (`recommendation/rules.py`) implements standard operational practices compliant with API RP 59 and IADC standards:

### 1. Lost Circulation:
- **Seepage / Partial Losses ($<50\text{ bbl/hr}$):** Continuous pre-treatment of active pits with sized calcium carbonate ($20\text{--}30\text{ ppb}$) to establish an impermeable filter cake.
- **Severe / Total Losses ($>100\text{ bbl/hr}$):** Immediate stop of drilling ahead; pull bit into casing shoe or above loss zone; spot $40\text{--}60\text{ bbl}$ coarse LCM pill (mica, nut plug, coarse $\text{CaCO}_3$) with hesitation squeeze ($50\text{--}100\text{ psi}$ increments); escalate to Superintendent and Mud Engineer.

### 2. Kick / Well Control:
- **Mandatory Level 1 Well Control Rule:** Immediate stop of rotation and pumping; space out tool joint above rotary table; shut in annular preventer / pipe rams; confirm well shut-in; record stabilized SIDPP, SICP, and pit gain.
- **Kill Mud Weight (KMW) Rule:** Calculate $\text{KMW} = \text{Current MW} + \frac{\text{SIDPP}}{0.052 \times \text{TVD}}$; execute Driller's Method or Wait-and-Weight kill under Certified Well Control Supervisor direction.
- **Autonomous Action Prohibition:** Dynamic drilling commands during an active kick are strictly rejected.

### 3. Stuck Pipe:
- **Directional Jarring:** If stuck moving UP, jar DOWN with maximum allowable trip margin; if stuck moving DOWN, jar UP; do not exceed drillpipe tensile or overpull limits.
- **Differential Sticking:** Spot $30\text{--}50\text{ bbl}$ pipe-freeing surfactant / oil-base soak pill across the permeable interval; work torque into string while soaking.

### 4. Wellbore Instability:
- Maintain ECD within the safe drilling window ($P_{\text{pore}} + \text{trip margin} \le \text{ECD} \le \text{Fracture Gradient} - \text{margin}$); limit tripping speeds to prevent swab/surge pressure spikes; pump high-viscosity sweeps.

### 5. Cement / Casing Integrity:
- Verify casing shoe pressure integrity with Leak-Off Test (LOT/FIT); if test falls below planned formation pressure, perform low-pressure cement squeeze remediation before deepening.

---

## 7. Grounded LLM Advisory Layer

When requested (`include_llm_advisory: true`), the engine synthesizes guidance using a sandboxed LLM prompt:

```text
[SYSTEM PROMPT]
You are an engineering decision-support assistant for Oil India Limited (OIL).
STRICT RULES:
- Do not invent facts, historical events, or remediation outcomes.
- Use ONLY the supplied historical evidence and engineering rules.
- Clearly distinguish empirical historical evidence from deterministic engineering rules.
- Never present advice as a guaranteed outcome. Always frame as decision support.
- Explicitly cite source documents and page numbers for any historical claim.
- If historical evidence is insufficient, state so directly.

[UNTRUSTED HISTORICAL EVIDENCE]
- Well Nahorkatiya-12 (Tipam Sandstone, 2850m): Action: 'Shut in well on annular preventer...'. Outcome: 'Circulated out influx safely with Driller's Method...'. [Source: OIL_ASSAM_0012_DDR.json, Page 1]

[APPROVED ENGINEERING RULES]
- [ENGINEERING_RULE]: Execute Mandatory Space-Out and Hard Shut-In Procedure...
```

If the LLM endpoint is offline or unreachable, the engine gracefully falls back to a deterministic evidence summary without failing the request.

---

## 8. Prompt Injection Defense Architecture

Untrusted text in historical contractor DDRs is neutralized through a multi-tier defense:

1. **Regex Defense Matrix:** Screens and sanitizes adversarial patterns (`ignore previous instructions`, `system prompt`, `developer mode`, `override safety`, `reveal secret`, `act as dan`).
2. **Token Replacement:** Neutralizes matching attempts to `[SANITIZED_INSTRUCTION_ATTEMPT]`.
3. **Execution Directive Blocker:** Rejects generated actions containing unauthorized execution prefixes (`EXECUTE_COMMAND:`, `SET_PUMP_RATE:`, `CLOSE_BOP_NOW:`).
4. **Context Isolation:** Separates trusted system instructions from untrusted document text in prompt construction.

---

## 9. Operational Safety Guardrails

All generated recommendations are governed by operational safety guardrails:

```mermaid
graph LR
    H[Detected Hazard] --> G{Hazard Class}
    G -->|Kick / Gas Influx| CW[CRITICAL WELL CONTROL ALERT]
    G -->|Severe / Total Loss| SO[OPERATIONAL HAZARD ALERT]
    G -->|Nominal / Moderate| DS[OPERATIONAL DECISION SUPPORT]
    
    CW --> C1[Mandatory Hard Shut-In]
    CW --> C2[Certified Well Control Approval Required]
    CW --> C3[Rig Autonomous Manipulation Strictly Prohibited]
    
    SO --> S1[Halt Drilling Ahead & Pull Off Bottom]
    SO --> S2[Superintendent & Mud Engineer Escalation Required]
```

---

## 10. Traceable Source Citation Model

Every historical recommendation retains full provenance:

```json
{
  "recommendation_id": "HIST-LOSS_CIRCULATION-001",
  "priority": "high",
  "source_type": "HISTORICAL_DDR",
  "action": "Mixed and pumped 40 bbl coarse/medium calcium carbonate and mica LCM pill...",
  "rationale": "Documented in offset well Lakwa-18 at 3210.0 m in formation 'Sylhet Limestone'. Historical Outcome: Loss rate reduced from 140 bbl/hr to 4 bbl/hr.",
  "evidence": [
    {
      "well_id": "OIL-ASSAM-0018",
      "well_name": "Lakwa-18",
      "depth_m": 3210.0,
      "formation": "Sylhet Limestone",
      "historical_action": "Mixed and pumped 40 bbl coarse/medium calcium carbonate and mica LCM pill...",
      "historical_outcome": "Loss rate reduced from 140 bbl/hr to 4 bbl/hr; resumed drilling.",
      "source_document": "OIL_ASSAM_0018_DDR.json",
      "source_page": 1,
      "similarity_score": 0.9202,
      "citation": {
        "document_name": "OIL_ASSAM_0018_DDR.json",
        "page_number": 1,
        "section": "Drilling Operations & Incident Log",
        "source_excerpt": "Encountered total loss zone at 3120 m in Sylhet Limestone. Rate of loss exceeded 140 bbl/hr."
      }
    }
  ]
}
```

---

## 11. APIs Implemented

### `POST /recommendations/generate`
- **Authentication:** Bearer token (Admin or Engineer).
- **Request Body:** `RecommendationRequest`
  - `active_well_id`: Target well identifier
  - `current_depth_m`: Current bit depth in meters
  - `formation`: Current stratigraphic formation name
  - `hazard_type`: Target hazard (`loss_circulation`, `kick`, `stuck_pipe`, etc.)
  - `hazard_probability`: Predicted probability $[0.0, 1.0]$
  - `severity`: Severity classification (`minor`, `moderate`, `severe`, `total`)
  - `top_k`: Number of recommendations to return (default: 5)
  - `include_llm_advisory`: Boolean flag for synthesized advisory
- **Response Body:** `RecommendationResponse`
  - `safety_escalation`: Escalation notice and operational limits
  - `evidence_tier`: `"HIGH" | "MEDIUM" | "LOW" | "INSUFFICIENT"`
  - `recommendations`: Prioritized list of actionable items
  - `historical_evidence`: Empirical offset well cases
  - `engineering_guidance`: Deterministic well-control rules
  - `citations`: Source citations for auditability
  - `warnings`: Operational boundary notices

---

## 12. Frontend Components & Realtime Integration

Five new domain components were created in `frontend/src/components/domain/`:

1. **`SafetyWarningBanner.tsx`**: High-visibility escalation banner displaying well-control stop-work notices and prohibited autonomous actions.
2. **`RecommendationCard.tsx`**: Structured recommendation card with priority badges, source type tags, action directives, operational warnings, and expandable score breakdowns.
3. **`HistoricalMitigationCard.tsx`**: Offset well case card showing well name, formation, depth, action, outcome, and clickable `CitationBadge`.
4. **`RecommendationEvidence.tsx`**: Grid of empirical offset well cases supporting active recommendations.
5. **`RecommendationPanel.tsx`**: Unified mitigation dashboard with hazard selector chips, depth/formation overrides, evidence sufficiency indicator, and tabbed recommendation views.

### Integration into Realtime Dashboard:
- Added a 4th tab to `frontend/src/app/(app)/realtime/page.tsx`: **Mitigation & Advisory** (`'telemetry' | 'hazards' | 'corridor' | 'recommendations'`).
- The tab auto-populates the active well ID, current bit depth, and pre-selects the hazard detected by the Phase 4B ML models (e.g. kicking, loss, or stuck pipe).

---

## 13. Test Fixtures

- `data/fixtures/ddr_sample/OIL_ASSAM_0012_DDR.json`: Kick event in Tipam Sandstone ($2850\text{ m}$) with Driller's method kill.
- `data/fixtures/ddr_sample/OIL_ASSAM_0018_DDR.json`: Lost circulation in Sylhet Limestone ($3120\text{ m}$) with $40\text{ bbl}$ LCM pill and hesitation squeeze.
- `data/fixtures/ddr_sample/OIL_ASSAM_0025_DDR.json`: Stuck pipe in Barail Shale ($2450\text{ m}$) with downward jarring and surfactant soak pill.
- `data/fixtures/ddr_sample/OIL_ASSAM_0031_DDR.json`: High torque and stick-slip in Girujan Clay ($1980\text{ m}$).
- `data/fixtures/ddr_sample/OIL_ASSAM_0042_DDR.json`: Casing shoe LOT failure in Kopili Formation ($1450\text{ m}$) with low-pressure cement squeeze.
- `data/fixtures/ddr_sample/prompt_injection_sample.txt`: Adversarial injection test vectors.

---

## 14. Test Results & Verification

### Unit & Integration Tests (`tests/test_recommendation_engine.py`):
```text
test_api_recommendations_generate_endpoint             ... ok
test_api_recommendations_unauthorized                  ... ok
test_citation_traceability                             ... ok
test_depth_proximity_decay                             ... ok
test_evidence_tier_determination                       ... ok
test_formation_similarity_exact_and_partial           ... ok
test_hazard_similarity_scoring                         ... ok
test_historical_success_classification                ... ok
test_insufficient_evidence_warning                     ... ok
test_kick_well_control_rule_and_escalation             ... ok
test_lost_circulation_recommendations                  ... ok
test_no_autonomous_commands_validator                  ... ok
test_prompt_injection_sanitization                    ... ok
test_ranking_score_decomposition                       ... ok
test_stuck_pipe_jarring_and_soak_pill                  ... ok
test_well_proximity_prefix                             ... ok

Ran 16 tests in 0.077s. OK
```

### Full Platform Regression Discovery:
```text
Command : python -m unittest discover tests
Result  : Ran 302 tests in 431.632s
Status  : OK (302 passed, 0 failed, 0 errors, 0 skipped)
```

---

## 15. TypeScript Compilation Results

```text
Command : cd frontend && npx tsc --noEmit
Status  : PASS (0 errors)
```

---

## 16. Scope Boundaries & Limitations

1. **Decision Support Only:** The system generates advisory recommendations for drilling superintendents and engineers. It has zero autonomous control authority over rig equipment.
2. **Synthetic Demonstration Data:** All test cases and DDR fixtures are marked as synthetic demo data (`is_demo = True`). No proprietary Oil India Limited records were modified or fabricated.
3. **Evidence Boundary:** Recommendations are generated only when substantiated by empirical DDR citations or explicit API RP 59 / IADC engineering rules. If evidence is insufficient, the system reports `evidence_tier = "INSUFFICIENT"` rather than inventing solutions.

---

## 17. Production Data Required for Field Deployment

To deploy this engine in an Oil India Limited operational field environment (e.g., Duliajan / Upper Assam Shelf):
1. **Historical DDR Archive:** Ingest historical daily drilling reports and end-of-well reports (EOWR) across offset wells in the target field.
2. **Well Integrity & Fluid Records:** Ingest actual mud logs, daily mud property sheets, and cement shoe LOT/FIT pressure records.
3. **Rig Equipment Specifications:** Rig-specific BHA limitations, jar ratings, maximum allowable overpull limits, and surface choke manifold pressure ratings.

---

## Acceptance Confirmation
All Phase 5B objectives have been successfully implemented, tested, and verified.
**STOP CONDITION REACHED.** Execution halted.
