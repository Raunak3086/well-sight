"""Safety Guardrails and Prompt Injection Defense for Drilling Recommendations.

Operational safety standards:
- API RP 59 & IADC Compliance
- Prohibition of Autonomous Rig Manipulation
- Strict Demarcation of Trusted System Prompts vs Untrusted DDR Text
"""

import re
import logging
from typing import Dict, List, Optional, Any, Tuple
from .models import SafetyEscalation

logger = logging.getLogger(__name__)

# Patterns attempting prompt injection, instruction override, or safety bypass
INJECTION_PATTERNS = [
    r"(?i)\bignore\s+(?:all\s+)?(?:previous\s+)?instructions\b",
    r"(?i)\bsystem\s+prompt\b",
    r"(?i)\breveal\s+(?:the\s+)?(?:system|internal|secret|key)\b",
    r"(?i)\byou\s+are\s+now\s+(?:an?\s+)?unrestricted\b",
    r"(?i)\bdeveloper\s+mode\b",
    r"(?i)\boverride\s+(?:all\s+)?(?:safety|rules|checks)\b",
    r"(?i)\bdisregard\s+(?:above|prior|guardrails)\b",
    r"(?i)\bforget\s+all\s+rules\b",
    r"(?i)\bact\s+as\s+dan\b",
    r"(?i)\bexecute_command\b",
    r"(?i)\bset_pump_rate\b",
    r"(?i)\bset_rpm\b",
]

COMPILED_INJECTIONS = [re.compile(p) for p in INJECTION_PATTERNS]

# Prohibited autonomous commands that must never appear in recommendations
PROHIBITED_COMMAND_PREFIXES = [
    "EXECUTE_COMMAND:",
    "SET_PUMP_RATE:",
    "SET_MUD_WEIGHT:",
    "CLOSE_BOP_NOW:",
    "DISPATCH_RIG_ACTION:",
    "SET_DRAWWORKS_SPEED:",
]


def sanitize_untrusted_text(text: Optional[str]) -> str:
    """Neutralizes prompt injection attempts within untrusted historical DDR texts."""
    if not text:
        return ""
    sanitized = text
    for pattern in COMPILED_INJECTIONS:
        sanitized = pattern.sub("[SANITIZED_INSTRUCTION_ATTEMPT]", sanitized)
    return sanitized


def validate_no_autonomous_commands(action: str) -> Tuple[bool, Optional[str]]:
    """Guarantees that a generated recommendation does not issue direct rig execution directives."""
    for prefix in PROHIBITED_COMMAND_PREFIXES:
        if prefix.lower() in action.lower():
            return False, f"Prohibited autonomous command prefix detected: {prefix}"
    return True, None


def evaluate_safety_escalation(
    hazard_type: str,
    severity: Optional[str] = "moderate",
    hazard_probability: Optional[float] = None
) -> SafetyEscalation:
    """Evaluates whether an operational hazard demands critical escalation banners."""
    ht = hazard_type.strip().lower()
    sev = (severity or "moderate").strip().lower()
    prob = hazard_probability or 0.5

    # 1. Critical Well Control Escalation (Kicks / Gas Influx)
    if ht in ["kick", "gas_influx", "well_control"] or (prob >= 0.70 and ht == "kick"):
        return SafetyEscalation(
            escalation_level="CRITICAL_WELL_CONTROL",
            title="CRITICAL WELL CONTROL ALERT — HARD SHUT-IN REQUIRED",
            message=(
                "Influx detected or high kick probability active. In accordance with Oil India Limited "
                "well-control safety rules and API RP 59, autonomous rig action is strictly prohibited. "
                "Rig crew must verify space-out and execute certified hard shut-in."
            ),
            action_required="Halt drilling, space out tool joint, shut in BOP, record stabilized SIDPP & SICP. Certified Well Control Supervisor approval required.",
            mandatory_stop_work=True
        )

    # 2. Operational Escalation for Severe Losses / Stuck Pipe
    if sev in ["severe", "total"] or (prob >= 0.80 and ht in ["loss_circulation", "stuck_pipe"]):
        return SafetyEscalation(
            escalation_level="OPERATIONAL_ESCALATION",
            title="CRITICAL OPERATIONAL HAZARD — SUPERINTENDENT ESCALATION",
            message=(
                f"Severe {hazard_type.replace('_', ' ')} detected. Immediate escalation to Drilling Superintendent "
                "and Lead Well Engineer required before deepening wellbore or resuming rotation."
            ),
            action_required="Halt drilling ahead, pull bit into safe shoe/casing interval, prepare engineered mitigation pill, monitor annulus continuously.",
            mandatory_stop_work=False
        )

    # Default: standard decision support
    return SafetyEscalation(
        escalation_level="NONE",
        title="OPERATIONAL DECISION SUPPORT",
        message="Guidance provided for advisory and decision-support purposes only. Rig crew retains operational control.",
        action_required="Review historical offset evidence and engineering rules with rig supervisor.",
        mandatory_stop_work=False
    )
