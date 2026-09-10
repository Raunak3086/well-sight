"""Unit conversion and normalization utilities for oilfield engineering units.

Supports conversions between metric (SI), imperial, and oilfield unit systems
for depth, pressure, density, and temperature measurements.
"""

from enum import Enum
from typing import Optional, Union
import math

Numeric = Union[int, float]


class UnitSystem(Enum):
    """Supported unit systems."""
    METRIC = "metric"       # m, bar, SG, °C
    IMPERIAL = "imperial"   # ft, psi, lb/gal, °F
    FIELD = "field"          # Oilfield default: ft, psi, ppg


# ── Depth conversions ──────────────────────────────────────────────

def ft_to_m(val: Optional[Numeric]) -> Optional[float]:
    """Convert feet to metres. Returns None for None/NaN input."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) * 0.3048


def m_to_ft(val: Optional[Numeric]) -> Optional[float]:
    """Convert metres to feet. Returns None for None/NaN input."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) / 0.3048


# ── Pressure conversions ──────────────────────────────────────────

def psi_to_bar(val: Optional[Numeric]) -> Optional[float]:
    """Convert pounds per square inch to bar. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) * 0.0689476


def bar_to_psi(val: Optional[Numeric]) -> Optional[float]:
    """Convert bar to pounds per square inch. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) / 0.0689476


def kpa_to_bar(val: Optional[Numeric]) -> Optional[float]:
    """Convert kilopascals to bar. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) * 0.01


def bar_to_kpa(val: Optional[Numeric]) -> Optional[float]:
    """Convert bar to kilopascals. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) * 100.0


# ── Density / Mud Weight conversions ──────────────────────────────

def ppg_to_sg(val: Optional[Numeric]) -> Optional[float]:
    """Convert pounds per gallon to specific gravity. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) * 0.119826


def sg_to_ppg(val: Optional[Numeric]) -> Optional[float]:
    """Convert specific gravity to pounds per gallon. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) / 0.119826


def ppg_to_kg_m3(val: Optional[Numeric]) -> Optional[float]:
    """Convert pounds per gallon to kg/m³. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) * 119.826


def kg_m3_to_ppg(val: Optional[Numeric]) -> Optional[float]:
    """Convert kg/m³ to pounds per gallon. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) / 119.826


# ── Temperature conversions ───────────────────────────────────────

def fahrenheit_to_celsius(val: Optional[Numeric]) -> Optional[float]:
    """Convert Fahrenheit to Celsius. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return (float(val) - 32.0) * 5.0 / 9.0


def celsius_to_fahrenheit(val: Optional[Numeric]) -> Optional[float]:
    """Convert Celsius to Fahrenheit. Returns None for None/NaN."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    return float(val) * 9.0 / 5.0 + 32.0


# ── Normalizers (convert any unit to canonical SI form) ───────────

_DEPTH_CONVERTERS = {
    "m": lambda v: float(v),
    "meter": lambda v: float(v),
    "meters": lambda v: float(v),
    "metre": lambda v: float(v),
    "metres": lambda v: float(v),
    "ft": ft_to_m,
    "feet": ft_to_m,
    "foot": ft_to_m,
}

_PRESSURE_CONVERTERS = {
    "bar": lambda v: float(v),
    "psi": psi_to_bar,
    "kpa": kpa_to_bar,
    "mpa": lambda v: float(v) * 10.0,
}

_DENSITY_CONVERTERS = {
    "sg": lambda v: float(v),
    "ppg": ppg_to_sg,
    "kg/m3": lambda v: float(v) / 1000.0,
    "kg_m3": lambda v: float(v) / 1000.0,
    "g/cc": lambda v: float(v),   # g/cc == SG
    "g_cc": lambda v: float(v),
}


def _safe_convert(val: Optional[Numeric], unit: str,
                   converters: dict) -> Optional[float]:
    """Apply the appropriate converter for the given unit string."""
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    key = unit.strip().lower().replace(" ", "")
    converter = converters.get(key)
    if converter is None:
        raise ValueError(
            f"Unknown unit '{unit}'. Supported: {list(converters.keys())}"
        )
    result = converter(val)
    return result


def normalize_depth(val: Optional[Numeric],
                    unit: str = "m") -> Optional[float]:
    """Normalize a depth value to metres.

    Args:
        val: Numeric depth value (or None).
        unit: Source unit string (e.g. 'm', 'ft', 'feet').

    Returns:
        Depth in metres, or None if input is None/NaN.

    Raises:
        ValueError: If the unit string is not recognised.
    """
    return _safe_convert(val, unit, _DEPTH_CONVERTERS)


def normalize_pressure(val: Optional[Numeric],
                       unit: str = "bar") -> Optional[float]:
    """Normalize a pressure value to bar.

    Args:
        val: Numeric pressure value (or None).
        unit: Source unit string (e.g. 'bar', 'psi', 'kpa').

    Returns:
        Pressure in bar, or None if input is None/NaN.

    Raises:
        ValueError: If the unit string is not recognised.
    """
    return _safe_convert(val, unit, _PRESSURE_CONVERTERS)


def normalize_density(val: Optional[Numeric],
                      unit: str = "sg") -> Optional[float]:
    """Normalize a density/mud weight value to specific gravity (SG).

    Args:
        val: Numeric density value (or None).
        unit: Source unit string (e.g. 'sg', 'ppg', 'kg/m3', 'g/cc').

    Returns:
        Density in SG, or None if input is None/NaN.

    Raises:
        ValueError: If the unit string is not recognised.
    """
    return _safe_convert(val, unit, _DENSITY_CONVERTERS)
