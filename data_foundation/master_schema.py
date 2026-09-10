"""Master schema module for eRTMAC-NWIS."""

import os
import json
import glob
import logging
from typing import Optional, Dict, Any, List
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, model_validator
import pathlib

try:
    import pyarrow as pa
    import pyarrow.parquet as pq
except ImportError:
    pass

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MASTER_DIR = os.path.join(BASE_DIR, 'data', 'master')

WELLS_PARQUET = os.path.join(MASTER_DIR, 'wells.parquet')
FORMATIONS_PARQUET = os.path.join(MASTER_DIR, 'formations.parquet')
WIRELINE_PARQUET = os.path.join(MASTER_DIR, 'wireline_logs.parquet')
DRILLING_PARAMS_PARQUET = os.path.join(MASTER_DIR, 'drilling_parameters.parquet')
EVENTS_PARQUET = os.path.join(MASTER_DIR, 'events.parquet')
DOCUMENTS_PARQUET = os.path.join(MASTER_DIR, 'documents.parquet')

def get_wells_path() -> str:
    return os.path.join(MASTER_DIR, 'wells.parquet')

def get_formations_path() -> str:
    return os.path.join(MASTER_DIR, 'formations.parquet')

def get_wireline_path() -> str:
    return os.path.join(MASTER_DIR, 'wireline_logs.parquet')

def get_drilling_params_path() -> str:
    return os.path.join(MASTER_DIR, 'drilling_parameters.parquet')

def get_events_path() -> str:
    return os.path.join(MASTER_DIR, 'events.parquet')

def get_documents_path() -> str:
    return os.path.join(MASTER_DIR, 'documents.parquet')


class WellMasterRecord(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    well_id: str
    well_name: str = ''
    field_name: str = ''
    basin: str = ''
    operator: str = 'OIL'
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    spud_date: Optional[str] = None
    total_depth_m: Optional[float] = None
    wellbore_trajectory: Optional[str] = None
    well_type: Optional[str] = None
    status: str = 'historical'
    rig_type: Optional[str] = None
    pore_pressure_ppg: Optional[float] = None
    fracture_gradient_ppg: Optional[float] = None


class FormationRecord(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)
    well_id: str
    formation_name: str = ''
    lithology: str = ''
    top_depth_m: float
    base_depth_m: float

    @model_validator(mode="before")
    @classmethod
    def handle_name_alias(cls, data):
        if isinstance(data, dict):
            if not data.get("formation_name") and data.get("name"):
                data = dict(data)
                data["formation_name"] = data["name"]
        return data


class WirelineLogRecord(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    well_id: str
    depth_m: float
    gr: Optional[float] = None
    rhob: Optional[float] = None
    nphi: Optional[float] = None
    rdep: Optional[float] = None
    dtc: Optional[float] = None
    cali: Optional[float] = None
    pef: Optional[float] = None


class DrillingParameterRecord(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    well_id: str
    depth_m: float
    timestamp: Optional[float] = None
    rop_m_hr: Optional[float] = None
    wob_klb: Optional[float] = None
    rpm: Optional[float] = None
    torque_kft_lb: Optional[float] = None
    spp_psi: Optional[float] = None
    flow_rate_gpm: Optional[float] = None
    mud_weight_in_ppg: Optional[float] = None
    mud_weight_out_ppg: Optional[float] = None
    hook_load_klb: Optional[float] = None
    ecd_ppg: Optional[float] = None


class DocumentMetadata(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    document_id: str
    well_id: str
    well_name: str = ''
    document_type: str = 'daily_drilling_report'
    document_date: Optional[str] = None
    field: str = ''
    basin: str = ''
    formation: Optional[str] = None
    source_file: str = ''
    page_number: Optional[int] = None
    section: Optional[str] = None
    operator: str = 'OIL'
    report_number: Optional[str] = None
    document_title: Optional[str] = None
    depth_from_m: Optional[float] = None
    depth_to_m: Optional[float] = None


class HistoricalEventRecord(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    well_id: str
    event_type: str
    depth_m: float
    severity: str = 'medium'
    npt_hours: Optional[float] = 0.0
    mud_weight_ppg: Optional[float] = None
    description: str = ''
    remedial_action: str = ''
    # Phase 4B loss and kick extensions
    start_depth_m: Optional[float] = None
    end_depth_m: Optional[float] = None
    volume_lost_bbl: Optional[float] = None
    lcm_pill: Optional[str] = None
    influx_volume_bbl: Optional[float] = None
    sicp_psi: Optional[float] = None
    sidpp_psi: Optional[float] = None
    formation: Optional[str] = None
    # Phase 5 DDR & GraphRAG extensions
    event_id: Optional[str] = None
    event_date: Optional[str] = None
    lessons_learned: Optional[str] = None
    source_document: Optional[str] = None
    source_page: Optional[int] = None
    confidence: Optional[float] = 1.0
    parameters: Optional[Dict[str, Any]] = None
    source_bbox: Optional[Dict[str, float]] = None


def _ensure_master_dir():
    os.makedirs(MASTER_DIR, exist_ok=True)


def build_master_from_structured_json(directory: Optional[str] = None) -> Dict[str, int]:
    if directory is None:
        directory = os.path.join(BASE_DIR, 'data', 'structured')
    
    _ensure_master_dir()
    
    wells = []
    formations = []
    events = []
    
    pattern = os.path.join(directory, '*_structured.json')
    files = glob.glob(pattern)
    
    for file_path in files:
        if file_path.endswith('_raw.json'):
            continue
            
        with open(file_path, 'r', encoding='utf-8') as f:
            try:
                data = json.load(f)
            except json.JSONDecodeError:
                logger.error(f"Failed to parse JSON: {file_path}")
                continue
                
        well_id = data.get('well_id')
        if not well_id:
            continue
            
        # Extract well-level fields
        well_data = {k: v for k, v in data.items() if k not in ['formations', 'drilling_events', 'wireline_logs', 'drilling_parameters', 'casing_program', 'equipment']}
        if not well_data.get('basin') and data.get('_basin'):
            well_data['basin'] = data['_basin']
        valid_well_keys = set(WellMasterRecord.model_fields.keys())
        well_data = {k: v for k, v in well_data.items() if k in valid_well_keys}
        wells.append(WellMasterRecord(**well_data).model_dump())
        
        # Extract formations
        valid_fmt_keys = set(FormationRecord.model_fields.keys()) | {'name'}
        for fmt in data.get('formations', []):
            fmt_dict = dict(fmt)
            fmt_dict['well_id'] = well_id
            fmt_dict = {k: v for k, v in fmt_dict.items() if k in valid_fmt_keys}
            formations.append(FormationRecord(**fmt_dict).model_dump())
            
        # Extract events
        valid_evt_keys = set(HistoricalEventRecord.model_fields.keys())
        for evt in data.get('drilling_events', []):
            evt_dict = dict(evt)
            evt_dict['well_id'] = well_id
            evt_dict = {k: v for k, v in evt_dict.items() if k in valid_evt_keys}
            events.append(HistoricalEventRecord(**evt_dict).model_dump())
            
    # Write to parquet
    wells_df = pd.DataFrame(wells)
    if not wells_df.empty:
        wells_df.to_parquet(get_wells_path(), index=False)
        
    formations_df = pd.DataFrame(formations)
    if not formations_df.empty:
        formations_df.to_parquet(get_formations_path(), index=False)
        
    events_df = pd.DataFrame(events)
    if not events_df.empty:
        events_df.to_parquet(get_events_path(), index=False)
        
    counts = {
        'wells': len(wells),
        'formations': len(formations),
        'events': len(events)
    }
    
    logger.info(f"Built master dataset: {counts}")
    print(f"Processed files, extracted {counts}")
    
    return counts


def build_master_from_neo4j() -> Dict[str, int]:
    try:
        from graph.loader import get_driver
    except ImportError:
        logger.warning("graph.loader not found, cannot build from neo4j")
        return {}
        
    try:
        driver = get_driver()
        if not driver:
            logger.warning("Could not connect to Neo4j")
            return {}
    except Exception as e:
        logger.warning(f"Connection error to Neo4j: {e}")
        return {}
        
    _ensure_master_dir()
    
    wells = []
    formations = []
    events = []
    
    try:
        with driver.session() as session:
            # Query wells
            result = session.run("MATCH (w:Well) RETURN w")
            for record in result:
                props = dict(record['w'])
                try:
                    wells.append(WellMasterRecord(**props).model_dump())
                except Exception as e:
                    logger.error(f"Error validating Well node: {e}")

            # Query formations
            result = session.run("MATCH (w:Well)-[:HAS_FORMATION]->(f:Formation) RETURN w.well_id AS well_id, f")
            for record in result:
                props = dict(record['f'])
                props['well_id'] = record['well_id']
                try:
                    formations.append(FormationRecord(**props).model_dump())
                except Exception as e:
                    logger.error(f"Error validating Formation node: {e}")

            # Query events
            result = session.run("MATCH (w:Well)-[:HAS_EVENT]->(e:HistoricalEvent) RETURN w.well_id AS well_id, e")
            for record in result:
                props = dict(record['e'])
                props['well_id'] = record['well_id']
                try:
                    events.append(HistoricalEventRecord(**props).model_dump())
                except Exception as e:
                    logger.error(f"Error validating HistoricalEvent node: {e}")
                    
        # Write to parquet
        wells_df = pd.DataFrame(wells)
        if not wells_df.empty:
            wells_df.to_parquet(WELLS_PARQUET, index=False)
            
        formations_df = pd.DataFrame(formations)
        if not formations_df.empty:
            formations_df.to_parquet(FORMATIONS_PARQUET, index=False)
            
        events_df = pd.DataFrame(events)
        if not events_df.empty:
            events_df.to_parquet(EVENTS_PARQUET, index=False)
            
        counts = {
            'wells': len(wells),
            'formations': len(formations),
            'events': len(events)
        }
        
        logger.info(f"Built master dataset from Neo4j: {counts}")
        return counts
        
    finally:
        driver.close()


def load_wells_master(path: Optional[str] = None) -> pd.DataFrame:
    p = path or get_wells_path()
    if os.path.exists(p):
        return pd.read_parquet(p)
    return pd.DataFrame(columns=list(WellMasterRecord.model_fields.keys()))


def load_formations_master(path: Optional[str] = None) -> pd.DataFrame:
    p = path or get_formations_path()
    if os.path.exists(p):
        return pd.read_parquet(p)
    return pd.DataFrame(columns=list(FormationRecord.model_fields.keys()))


def load_wireline_master(path: Optional[str] = None) -> pd.DataFrame:
    p = path or get_wireline_path()
    if os.path.exists(p):
        return pd.read_parquet(p)
    return pd.DataFrame(columns=list(WirelineLogRecord.model_fields.keys()))


def load_drilling_params_master(path: Optional[str] = None) -> pd.DataFrame:
    p = path or get_drilling_params_path()
    if os.path.exists(p):
        return pd.read_parquet(p)
    return pd.DataFrame(columns=list(DrillingParameterRecord.model_fields.keys()))


def load_events_master(path: Optional[str] = None) -> pd.DataFrame:
    p = path or get_events_path()
    if os.path.exists(p):
        return pd.read_parquet(p)
    return pd.DataFrame(columns=list(HistoricalEventRecord.model_fields.keys()))


def load_documents_master(path: Optional[str] = None) -> pd.DataFrame:
    p = path or get_documents_path()
    if os.path.exists(p):
        return pd.read_parquet(p)
    return pd.DataFrame(columns=list(DocumentMetadata.model_fields.keys()))
