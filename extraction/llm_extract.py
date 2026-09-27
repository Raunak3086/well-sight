import os
import json
import jsonschema
import re
import time
import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
from tqdm import tqdm
from utils.llm_client import client, MODEL, EXTRA_BODY

logger = logging.getLogger(__name__)

# Load schema
SCHEMA_PATH = os.path.join(os.path.dirname(__file__), "schema.json")
with open(SCHEMA_PATH, 'r') as f:
    WELL_SCHEMA = json.load(f)

def extract_structured_data(raw_text, max_retries=3):
    """
    Calls LLM to extract structured data from raw text using JSON schema.
    Supports both native tool calling (GPT-4o, Llama 3.1) and fallback JSON mode (Llama 3, Qwen, etc.).
    Uses EXTRA_BODY (num_ctx: 8192) for 100% GPU offload on RTX 4060.
    """
    system_prompt = f"""You are an expert drilling engineer and data extractor.
Extract the well information from the provided text and format it EXACTLY according to this JSON schema:
{json.dumps(WELL_SCHEMA, indent=2)}

If a field is missing in the text, omit it if it's optional, or provide a reasonable default/null if required.
IMPORTANT: Return ONLY a valid JSON object matching the schema. Do not include markdown formatting like ```json, and do not wrap it in a function call object."""

    prompt = f"Extract well data from the following text:\n\n{raw_text}"
    
    use_tools = True
    for attempt in range(max_retries + 1):
        try:
            _llm_t0 = time.perf_counter()
            
            kwargs = {
                "model": MODEL,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": prompt}
                ],
                **EXTRA_BODY
            }
            
            if use_tools:
                try:
                    kwargs["tools"] = [{
                        "type": "function",
                        "function": {
                            "name": "extract_well_data",
                            "description": "Extracts structured well data from report text",
                            "parameters": WELL_SCHEMA
                        }
                    }]
                    kwargs["tool_choice"] = {"type": "function", "function": {"name": "extract_well_data"}}
                    response = client.chat.completions.create(**kwargs)
                except Exception as tool_err:
                    err_str = str(tool_err).lower()
                    if "does not support tools" in err_str or "tool" in err_str or "400" in err_str:
                        # Model doesn't support tools, permanently switch to direct JSON extraction
                        use_tools = False
                        kwargs.pop("tools", None)
                        kwargs.pop("tool_choice", None)
                        try:
                            kwargs["response_format"] = {"type": "json_object"}
                        except Exception:
                            pass
                        response = client.chat.completions.create(**kwargs)
                    else:
                        raise tool_err
            else:
                try:
                    kwargs["response_format"] = {"type": "json_object"}
                except Exception:
                    pass
                response = client.chat.completions.create(**kwargs)

            _llm_elapsed = time.perf_counter() - _llm_t0
            
            # Parse the function call arguments or direct content
            message = response.choices[0].message
            extracted_json = None
            
            if message.tool_calls:
                tool_call = message.tool_calls[0]
                extracted_json = json.loads(tool_call.function.arguments)
                if isinstance(extracted_json, dict) and "parameters" in extracted_json and "name" in extracted_json:
                    extracted_json = extracted_json["parameters"]
            elif message.content:
                content = message.content.strip()
                # Strip markdown codeblocks if model returned them
                if content.startswith("```json"):
                    content = content[7:]
                elif content.startswith("```"):
                    content = content[3:]
                if content.endswith("```"):
                    content = content[:-3]
                content = content.strip()
                
                try:
                    start_idx = content.find('{')
                    end_idx = content.rfind('}')
                    if start_idx != -1 and end_idx != -1:
                        extracted_json = json.loads(content[start_idx:end_idx+1])
                    else:
                        extracted_json = json.loads(content)
                    if isinstance(extracted_json, dict) and "parameters" in extracted_json and "name" in extracted_json:
                        extracted_json = extracted_json["parameters"]
                except Exception as e:
                    raise Exception(f"Failed to parse JSON: {e}. Raw: {content[:200]}")
            
            if not extracted_json:
                raise Exception(f"Failed to extract JSON from response. Raw: {message.content}")
            
            # Clean up all None and empty values
            def remove_empty(data):
                if isinstance(data, dict):
                    cleaned = {}
                    for k, v in data.items():
                        if v is None or v == "" or (isinstance(v, str) and v.strip().upper() in ["N/A", "NULL", "NONE"]):
                            continue
                        cleaned[k] = remove_empty(v)
                    return cleaned
                elif isinstance(data, list):
                    return [remove_empty(item) for item in data if item is not None]
                else:
                    return data
            
            extracted_json = remove_empty(extracted_json)
            
            # Cast coordinates to float if they were parsed as strings
            for key in ["latitude", "longitude"]:
                if key in extracted_json and isinstance(extracted_json[key], str):
                    try:
                        extracted_json[key] = float(extracted_json[key])
                    except ValueError:
                        del extracted_json[key]

            # Auto-parse stringified JSON that the LLM may have improperly escaped
            def parse_stringified_json(data):
                if isinstance(data, dict):
                    for k, v in data.items():
                        if isinstance(v, str):
                            v_strip = v.strip()
                            if (v_strip.startswith('[') and v_strip.endswith(']')) or \
                               (v_strip.startswith('{') and v_strip.endswith('}')):
                                try:
                                    data[k] = json.loads(v_strip)
                                except json.JSONDecodeError:
                                    pass
                        data[k] = parse_stringified_json(data[k])
                elif isinstance(data, list):
                    for i, v in enumerate(data):
                        if isinstance(v, str):
                            v_strip = v.strip()
                            if (v_strip.startswith('[') and v_strip.endswith(']')) or \
                               (v_strip.startswith('{') and v_strip.endswith('}')):
                                try:
                                    data[i] = json.loads(v_strip)
                                except json.JSONDecodeError:
                                    pass
                        data[i] = parse_stringified_json(data[i])
                return data
                
            extracted_json = parse_stringified_json(extracted_json)
            
            # Since well_id is required by schema, provide a default if missing
            if "well_id" not in extracted_json:
                extracted_json["well_id"] = "unknown"
            
            # Validate against schema
            jsonschema.validate(instance=extracted_json, schema=WELL_SCHEMA)
            
            return extracted_json
            
        except json.JSONDecodeError as e:
            print(f"Attempt {attempt + 1}: JSON parsing failed: {e}")
            prompt += f"\n\nPrevious attempt failed with JSON error: {e}. Please ensure valid JSON."
        except jsonschema.exceptions.ValidationError as e:
            print(f"Attempt {attempt + 1}: Schema validation failed: {e.message}")
            prompt += f"\n\nPrevious attempt failed schema validation: {e.message}. Please fix it."
        except Exception as e:
            print(f"Attempt {attempt + 1}: API call failed: {e}")
            
    print("Failed to extract valid data after retries.")
    return None

def merge_extractions(results_list):
    if not results_list:
        return None
    
    merged = results_list[0].copy()
    merged.pop("_source_pages", None)
    extraction_sources = []
    for result in results_list:
        for source_page in result.pop("_source_pages", []):
            if source_page not in extraction_sources:
                extraction_sources.append(source_page)
    
    events_seen = set()
    merged_events = []
    for ev in merged.get("drilling_events", []):
        key = (ev.get("event_type"), ev.get("depth_m"))
        if key not in events_seen:
            events_seen.add(key)
            merged_events.append(ev)
    merged["drilling_events"] = merged_events
    
    formations_seen = set()
    merged_formations = []
    for f in merged.get("formations", []):
        key = (f.get("name"), f.get("top_depth_m"))
        if key not in formations_seen:
            formations_seen.add(key)
            merged_formations.append(f)
    merged["formations"] = merged_formations
    
    lesson_field = "lessons_learned_text"
    if isinstance(merged.get(lesson_field), list):
        merged_lessons = list(merged.get(lesson_field, []))
    elif isinstance(merged.get(lesson_field), str) and merged.get(lesson_field):
        merged_lessons = [merged[lesson_field]]
    else:
        merged_lessons = []
    
    for res in results_list[1:]:
        for ev in res.get("drilling_events", []):
            key = (ev.get("event_type"), ev.get("depth_m"))
            if key not in events_seen:
                events_seen.add(key)
                merged["drilling_events"].append(ev)
                
        for f in res.get("formations", []):
            key = (f.get("name"), f.get("top_depth_m"))
            if key not in formations_seen:
                formations_seen.add(key)
                merged["formations"].append(f)
                
        lessons = res.get(lesson_field)
        if isinstance(lessons, list):
            for l in lessons:
                if l not in merged_lessons:
                    merged_lessons.append(l)
        elif isinstance(lessons, str) and lessons and lessons not in merged_lessons:
            merged_lessons.append(lessons)
            
        for field in ["well_id", "well_name", "field_name", "latitude", "longitude"]:
            if not merged.get(field) and res.get(field):
                merged[field] = res[field]

    if merged_lessons:
        merged[lesson_field] = "\n".join(merged_lessons)
    if extraction_sources:
        merged["extraction_sources"] = extraction_sources
        
    return merged

def process_raw_json(raw_json_path, output_dir="data/structured"):
    """Reads raw JSON from ingestion, extracts structured data, and saves it."""
    with open(raw_json_path, 'r', encoding='utf-8') as f:
        doc_data = json.load(f)
        
    doc_id = doc_data['doc_id']
    
    # Combine text from all pages for extraction (or chunk if too large)
    full_text = ""
    page_offsets = []
    for page in doc_data['pages']:
        page_start = len(full_text)
        full_text += f"\n--- Page {page['page_num']} ---\n"
        full_text += page['raw_text']
        # also include table text roughly
        for table in page['tables']:
            for row in table:
                full_text += " | ".join(str(cell) if cell else "" for cell in row) + "\n"
        page_offsets.append((page_start, len(full_text), page['page_num']))
                
    print(f"Extracting structured data for {doc_id} in chunks...")
    chunk_size = int(os.environ.get("LLM_CHUNK_SIZE", "12000"))
    overlap = int(os.environ.get("LLM_CHUNK_OVERLAP", "500"))
    max_workers = max(1, int(os.environ.get("LLM_MAX_WORKERS", "3")))
    if chunk_size <= overlap:
        raise ValueError("LLM_CHUNK_SIZE must be greater than LLM_CHUNK_OVERLAP")
    results_list = []
    extraction_errors = []
    
    if len(full_text) == 0:
        return None

    # Prepare chunks
    chunks = []
    i = 0
    while i < len(full_text):
        chunk = full_text[i:i + chunk_size]
        source_pages = [page for start, end, page in page_offsets if start < i + len(chunk) and end > i]
        chunks.append((chunk, source_pages))
        if i + chunk_size >= len(full_text):
            break
        i += (chunk_size - overlap)
        
    print(f"[Pipeline] Found {len(chunks)} chunks (chunk_size={chunk_size}, overlap={overlap}, workers={max_workers})")
    
    # Process chunks in parallel with tqdm progress bar
    _extract_t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_to_idx = {
            executor.submit(extract_structured_data, chunk): (i, source_pages)
            for i, (chunk, source_pages) in enumerate(chunks)
        }
        with tqdm(total=len(chunks), desc="  LLM Extraction", unit="chunk",
                  bar_format="  {l_bar}{bar}| {n_fmt}/{total_fmt} [{elapsed}<{remaining}, {rate_fmt}]") as pbar:
            for future in as_completed(future_to_idx):
                idx, source_pages = future_to_idx[future]
                try:
                    res = future.result()
                except Exception as exc:
                    # A single oversized/invalid chunk must not erase successful
                    # chunks or leave large-file ingestion without a reason.
                    extraction_errors.append({
                        "chunk": idx,
                        "source_pages": source_pages,
                        "error": str(exc),
                    })
                    logger.warning("LLM extraction failed for chunk %s (pages %s): %s", idx, source_pages, exc)
                    pbar.update(1)
                    continue
                if res:
                    res["_source_pages"] = source_pages
                    results_list.append(res)
                pbar.update(1)
    _extract_elapsed = time.perf_counter() - _extract_t0
    print(f"  [Timer]  LLM Extraction: {_extract_elapsed:.2f}s total | {len(chunks)} chunks | {_extract_elapsed/max(len(chunks),1):.2f}s avg/chunk")
            
    structured_data = merge_extractions(results_list)
    if extraction_errors:
        logger.warning(
            "%s/%s extraction chunks failed for %s",
            len(extraction_errors), len(chunks), doc_id,
        )
    if not results_list and extraction_errors:
        raise RuntimeError(
            f"LLM extraction failed for all {len(chunks)} chunks of {doc_id}. "
            f"First error: {extraction_errors[0]['error']}"
        )
    if not results_list:
        raise RuntimeError(f"LLM extraction returned no structured records for {doc_id}.")
    
    if structured_data:
        os.makedirs(output_dir, exist_ok=True)
        out_path = os.path.join(output_dir, f"{doc_id}_structured.json")
        
        # Add the doc_id to the structured data if not present
        if "well_id" not in structured_data or not structured_data["well_id"]:
            structured_data["well_id"] = doc_id
        if doc_data.get("source_filename"):
            structured_data["source_filename"] = doc_data["source_filename"]
        if extraction_errors:
            structured_data["extraction_warnings"] = extraction_errors
            
        with open(out_path, 'w', encoding='utf-8') as f:
            json.dump(structured_data, f, indent=2)
            
        print(f"Successfully saved structured data to {out_path}")
        return structured_data
    return None
