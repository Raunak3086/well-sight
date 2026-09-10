"""Deterministic Engineering Rules Layer for Drilling Mitigation.

Provides standard, physics-based operational guidance compliant with API RP 59,
IADC drilling manual, and established well-engineering practices.

Every rule generated here is strictly tagged with:
  source_type = "ENGINEERING_RULE"
Rules never override empirical historical evidence silently.
"""

from typing import Dict, List, Optional, Any
from .models import RecommendationItem, ScoreBreakdown


def get_engineering_rules_for_hazard(
    hazard_type: str,
    severity: Optional[str] = "moderate",
    current_depth_m: float = 2500.0,
    formation: Optional[str] = None,
    risk_context: Optional[Dict[str, Any]] = None
) -> List[RecommendationItem]:
    """Evaluates deterministic engineering rules based on hazard class and severity."""
    ht = (hazard_type or "all").strip().lower()
    sev = (severity or "moderate").strip().lower()
    rules: List[RecommendationItem] = []

    check_all = ht in ["all", "any", "multiple", ""]

    # ──────────────────────────────────────────────────────────────────────────
    # 1. KICK / WELL CONTROL RULES (API RP 59)
    # ──────────────────────────────────────────────────────────────────────────
    if check_all or ht in ["kick", "gas_influx", "well_control"]:
        # Mandatory Level 1 Well Control Rule
        rules.append(
            RecommendationItem(
                recommendation_id="RULE-KICK-001",
                rule_id="RULE-KICK-001",
                title="Execute Mandatory Space-Out and Hard Shut-In Procedure",
                hazard_type="kick",
                priority="critical",
                action="Execute Mandatory Space-Out and Hard Shut-In Procedure",
                rationale=(
                    "Standard well control procedure per API RP 59: Stop rotary table/top drive, "
                    "stop mud pumps, pick up off bottom until tool joint clears rotary table, "
                    "shut in annular BOP (or pipe rams), open choke HCR valve to remote choke, "
                    "confirm well is shut in and record stabilized SIDPP, SICP, and pit gain."
                ),
                confidence=1.0,
                ranking_score=1.0,
                source_type="ENGINEERING_RULE",
                provenance="ENGINEERING_SOP",
                source="API RP 59",
                source_reference="API RP 59 Section 4.2 - Well Control Procedures",
                confidence_basis=["API RP 59 Standard Shut-In Procedure", "Certified Well Control Protocol"],
                applicable_depth_from_m=max(0.0, current_depth_m - 50.0),
                applicable_depth_to_m=current_depth_m + 50.0,
                formation=formation,
                warnings=[
                    "CRITICAL WELL CONTROL: Operational decision support only. Rig crew must execute drillers method or wait-and-weight per certified well control supervisor.",
                    "Do NOT attempt dynamic control or continue drilling ahead during active influx."
                ],
                requires_well_control_approval=True,
                requires_superintendent_escalation=True
            )
        )
        # Kill Mud Weight Calculation Rule
        rules.append(
            RecommendationItem(
                recommendation_id="RULE-KICK-002",
                rule_id="RULE-KICK-002",
                title="Calculate Kill Mud Weight (KMW) using Stabilized SIDPP",
                hazard_type="kick",
                priority="high",
                action="Calculate Kill Mud Weight (KMW) using Stabilized SIDPP",
                rationale=(
                    "KMW formula: KMW (ppg) = Current MW (ppg) + [SIDPP (psi) / (0.052 * True Vertical Depth (ft))]. "
                    "Prepare kill mud in suction pits and execute Driller's Method or Wait-and-Weight method as directed by Company Man."
                ),
                confidence=0.95,
                ranking_score=0.90,
                source_type="ENGINEERING_RULE",
                provenance="ENGINEERING_SOP",
                source="API RP 59",
                source_reference="API RP 59 Section 5.1 - Kill Sheet Computations",
                confidence_basis=["Standard Well Control Formula", "Deterministic Pressure Balance"],
                applicable_depth_from_m=max(0.0, current_depth_m - 100.0),
                applicable_depth_to_m=current_depth_m + 100.0,
                formation=formation,
                warnings=[
                    "Verify surface lines and manifold pressure limits before initiating kill circulation."
                ],
                requires_well_control_approval=True
            )
        )

    # ──────────────────────────────────────────────────────────────────────────
    # 2. LOST CIRCULATION RULES (API RP 13D / IADC)
    # ──────────────────────────────────────────────────────────────────────────
    if check_all or ht in ["loss_circulation", "lost_circulation"]:
        if check_all or sev in ["severe", "total"]:
            rules.append(
                RecommendationItem(
                    recommendation_id="RULE-LOSS-001",
                    rule_id="RULE-LOSS-001",
                    title="Halt Drilling Ahead and Pull Bit into Casing Shoe / Safe Zone",
                    hazard_type="loss_circulation",
                    priority="critical",
                    action="Immediately Halt Drilling Ahead and Pull Bit into Casing Shoe / Safe Zone",
                    rationale=(
                        "For severe or total lost circulation (>100 bbl/hr or complete loss of returns), "
                        "continuing to drill ahead risks severe hydrostatic head reduction and secondary kick. "
                        "Pull bit above the loss zone to prevent mechanical pack-off or sticking."
                    ),
                    confidence=1.0,
                    ranking_score=0.95,
                    source_type="ENGINEERING_RULE",
                    provenance="ENGINEERING_SOP",
                    source="API RP 13D",
                    source_reference="API RP 13D / IADC Lost Circulation Mitigation Manual",
                    confidence_basis=["API RP 13D Loss Management Protocol", "Hydrostatic Head Preservation Standard"],
                    applicable_depth_from_m=max(0.0, current_depth_m - 200.0),
                    applicable_depth_to_m=current_depth_m + 50.0,
                    formation=formation,
                    warnings=[
                        "Monitor annulus continuously; keep annulus full with water or base oil if mud falls below surface.",
                        "Escalate immediately to Drilling Superintendent and Lead Mud Engineer."
                    ],
                    requires_superintendent_escalation=True
                )
            )
            rules.append(
                RecommendationItem(
                    recommendation_id="RULE-LOSS-002",
                    rule_id="RULE-LOSS-002",
                    title="Spot Engineered Coarse LCM Pill across Loss Interval",
                    hazard_type="loss_circulation",
                    priority="high",
                    action="Spot Engineered Coarse LCM Pill (40-60 bbl) or Hesitation Squeeze",
                    rationale=(
                        "Spot balanced pill of coarse bridging blend (coarse mica, walnut shell, calcium carbonate "
                        "at 35-50 ppb concentration) across the loss interval. Apply hesitation squeeze (50-100 psi increments) "
                        "to pack the fracture network without exceeding formation breakdown pressure."
                    ),
                    confidence=0.92,
                    ranking_score=0.88,
                    source_type="ENGINEERING_RULE",
                    provenance="ENGINEERING_SOP",
                    source="IADC Guidance",
                    source_reference="IADC Drilling Manual - Lost Circulation Squeeze Procedures",
                    confidence_basis=["IADC Loss Control Best Practice", "Engineered Bridging Blend Specification"],
                    applicable_depth_from_m=max(0.0, current_depth_m - 100.0),
                    applicable_depth_to_m=current_depth_m + 50.0,
                    formation=formation,
                    warnings=[
                        "Ensure BHA nozzles are large enough (>14/32 in) or bypass valve installed to avoid plugging MWD/bit."
                    ]
                )
            )
        if check_all or sev in ["minor", "moderate"]:
            rules.append(
                RecommendationItem(
                    recommendation_id="RULE-LOSS-003",
                    rule_id="RULE-LOSS-003",
                    title="Pre-Treat Active System with Sized Calcium Carbonate",
                    hazard_type="loss_circulation",
                    priority="medium",
                    action="Pre-Treat Active System with Sized Calcium Carbonate (20-30 ppb)",
                    rationale=(
                        "For seepage or partial losses (<50 bbl/hr), continuously add fine and medium sized "
                        "bridging agents to active mud pits to establish an impermeable filter cake across permeable sandstones."
                    ),
                    confidence=0.90,
                    ranking_score=0.82,
                    source_type="ENGINEERING_RULE",
                    provenance="ENGINEERING_SOP",
                    source="API RP 13D",
                    source_reference="API RP 13D Section 6 - Bridging Agent Maintenance",
                    confidence_basis=["API RP 13D Bridging Protocol", "Continuous Seepage Control"],
                    applicable_depth_from_m=max(0.0, current_depth_m - 100.0),
                    applicable_depth_to_m=current_depth_m + 100.0,
                    formation=formation,
                    warnings=[]
                )
            )

    # ──────────────────────────────────────────────────────────────────────────
    # 3. STUCK PIPE RULES (IADC Stuck Pipe Manual)
    # ──────────────────────────────────────────────────────────────────────────
    if check_all or ht in ["stuck_pipe", "pipe_stuck"]:
        rules.append(
            RecommendationItem(
                recommendation_id="RULE-STUCK-001",
                rule_id="RULE-STUCK-001",
                title="Identify Sticking Mechanism and Apply Opposite Direction Jarring",
                hazard_type="stuck_pipe",
                priority="critical",
                action="Identify Sticking Mechanism and Apply Opposite Direction Jarring",
                rationale=(
                    "If drillstring was moving UP prior to sticking, jar DOWN with maximum allowable jarring impact. "
                    "If moving DOWN, jar UP. Do NOT exceed maximum allowable drillpipe tensile limit or tool joint overpull. "
                    "Maintain maximum allowable circulating pressure to verify annular clearance."
                ),
                confidence=0.95,
                ranking_score=0.92,
                source_type="ENGINEERING_RULE",
                provenance="ENGINEERING_SOP",
                source="IADC Guidance",
                source_reference="IADC Stuck Pipe Prevention & Freeing Guidelines",
                confidence_basis=["IADC Primary Freeing Protocol", "Drillstring Mechanics Limits"],
                applicable_depth_from_m=max(0.0, current_depth_m - 150.0),
                applicable_depth_to_m=current_depth_m + 50.0,
                formation=formation,
                warnings=[
                    "Check jar placement and delay time before cocking. Do not exceed string yield strength."
                ]
            )
        )
        rules.append(
            RecommendationItem(
                recommendation_id="RULE-STUCK-002",
                rule_id="RULE-STUCK-002",
                title="Spot Pipe-Freeing Soak Pill across Stuck Interval",
                hazard_type="stuck_pipe",
                priority="high",
                action="Spot Pipe-Freeing Soak Pill across Stuck Interval",
                rationale=(
                    "For suspected differential sticking (static pipe against permeable formation with overbalance): "
                    "Spot 30-50 bbl pipe-freeing surfactant / oil-base soak pill across the stuck zone to disrupt the "
                    "filter cake bond and reduce differential friction coefficient. Work torque into string while soaking."
                ),
                confidence=0.88,
                ranking_score=0.84,
                source_type="ENGINEERING_RULE",
                provenance="ENGINEERING_SOP",
                source="IADC Guidance",
                source_reference="IADC Differential Sticking Remediation Protocol",
                confidence_basis=["IADC Chemical Soak Procedure", "Differential Pressure Release"],
                applicable_depth_from_m=max(0.0, current_depth_m - 100.0),
                applicable_depth_to_m=current_depth_m + 50.0,
                formation=formation,
                warnings=[
                    "Account for hydrostatic pressure reduction during soak pill placement to prevent secondary influx."
                ]
            )
        )

    # ──────────────────────────────────────────────────────────────────────────
    # 4. HIGH TORQUE / TIGHT HOLE RULES (IADC Drilling Manual)
    # ──────────────────────────────────────────────────────────────────────────
    if check_all or ht in ["high_torque", "tight_hole"]:
        rules.append(
            RecommendationItem(
                recommendation_id="RULE-TORQUE-001",
                rule_id="RULE-TORQUE-001",
                title="Condition Mud Lubricity and Conduct Controlled Wiper Trip",
                hazard_type="high_torque",
                priority="high",
                action="Condition Mud Lubricity and Conduct Controlled Wiper Trip",
                rationale=(
                    "When rotational torque exceeds baseline trends by >30% or drag increases during connections: "
                    "Condition drilling fluid with specialized boundary lubricants, verify hole cleaning efficiency "
                    "via tandem high-vis / low-vis sweeps, and conduct a short wiper trip back into the casing shoe."
                ),
                confidence=0.90,
                ranking_score=0.83,
                source_type="ENGINEERING_RULE",
                provenance="ENGINEERING_SOP",
                source="IADC Guidance",
                source_reference="IADC Torque & Drag Management Manual",
                confidence_basis=["IADC Hole Cleaning Protocol", "Lubricity Conditioning Standard"],
                applicable_depth_from_m=max(0.0, current_depth_m - 100.0),
                applicable_depth_to_m=current_depth_m + 50.0,
                formation=formation,
                warnings=[
                    "Monitor standpipe pressure during wiper trip to detect any early pack-off indicators."
                ]
            )
        )

    # ──────────────────────────────────────────────────────────────────────────
    # 5. WELLBORE INSTABILITY / PACK-OFF RULES
    # ──────────────────────────────────────────────────────────────────────────
    if check_all or ht in ["wellbore_instability", "tight_hole", "high_torque"]:
        rules.append(
            RecommendationItem(
                recommendation_id="RULE-INSTAB-001",
                rule_id="RULE-INSTAB-001",
                title="Optimize Mud Weight within Safe Window and Limit Tripping Speeds",
                hazard_type="wellbore_instability",
                priority="high",
                action="Optimize Mud Weight within Safe Window and Limit Tripping Speeds",
                rationale=(
                    "Maintain equivalent circulating density (ECD) above collapse pressure gradient but below "
                    "formation fracture gradient. Reduce running speeds to limit swab/surge pressure surges, "
                    "and pump high-viscosity sweeps to clean large cavings from the hole."
                ),
                confidence=0.90,
                ranking_score=0.85,
                source_type="ENGINEERING_RULE",
                provenance="ENGINEERING_SOP",
                source="API RP 13B-1",
                source_reference="API RP 13B-1 / IADC Wellbore Stability Standards",
                confidence_basis=["Wellbore Stability Envelope Protocol", "Surge/Swab Minimization"],
                applicable_depth_from_m=max(0.0, current_depth_m - 200.0),
                applicable_depth_to_m=current_depth_m + 100.0,
                formation=formation,
                warnings=[
                    "Inspect shale shaker for splintery or blocky cavings to diagnose shear failure vs underbalanced breakout."
                ]
            )
        )

    # ──────────────────────────────────────────────────────────────────────────
    # 6. CEMENT / CASING INTEGRITY RULES
    # ──────────────────────────────────────────────────────────────────────────
    if check_all or ht in ["cement_failure", "casing_problem"]:
        rules.append(
            RecommendationItem(
                recommendation_id="RULE-CEMENT-001",
                rule_id="RULE-CEMENT-001",
                title="Verify Shoe Pressure Integrity with Leak-Off Test (LOT/FIT)",
                hazard_type="cement_failure",
                priority="high",
                action="Verify Shoe Pressure Integrity with Leak-Off Test (LOT/FIT)",
                rationale=(
                    "If casing shoe leak-off test yields equivalent mud weight below planned formation pressure "
                    "or regulatory minimums, perform low-pressure cement squeeze remediation and re-test shoe integrity "
                    "prior to deepening the wellbore into high-pressure intervals."
                ),
                confidence=0.92,
                ranking_score=0.88,
                source_type="ENGINEERING_RULE",
                provenance="ENGINEERING_SOP",
                source="API Spec 10A",
                source_reference="API Spec 10A / Well Integrity Verification Standards",
                confidence_basis=["API Spec 10A Casing Shoe Integrity Standard"],
                applicable_depth_from_m=max(0.0, current_depth_m - 50.0),
                applicable_depth_to_m=current_depth_m + 50.0,
                formation=formation,
                warnings=[
                    "Do not exceed casing collapse rating or burst pressure of surface connections during squeeze."
                ],
                requires_superintendent_escalation=True
            )
        )

    return rules
