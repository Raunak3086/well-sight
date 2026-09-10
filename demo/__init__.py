"""
SIH 2026 Presentation & Jury Demo Integration Package
======================================================
Provides the deterministic 10-state demo machine and helper interfaces for eRTMAC-NWIS.
"""
from demo.state_machine import (
    SIHDemoStateMachine,
    DemoStateEnum,
    DemoStateResponse,
    get_demo_state_machine,
    reset_demo_state_machine,
)

__all__ = [
    "SIHDemoStateMachine",
    "DemoStateEnum",
    "DemoStateResponse",
    "get_demo_state_machine",
    "reset_demo_state_machine",
]
