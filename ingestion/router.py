import os
import json
import time
import pdfplumber
from pathlib import Path
from .extract_pdf import extract_pdf_data
from .extract_ocr import extract_ocr_data
from .extract_csv import extract_csv_data

def process_document(file_path, output_dir="data/structured"):
    """
    Routes a document to either CSV, digital extraction, or OCR based on extension and text density.
    Saves the output as a JSON file.
    """
    path = Path(file_path)
    if not path.is_file():
        raise FileNotFoundError(f"Document not found: {file_path}")
    if path.suffix.lower() not in {".pdf", ".csv"}:
        raise ValueError(f"Unsupported document type: {path.suffix or '<none>'}")
    doc_id = path.stem
    
    t0 = time.perf_counter()
    if path.suffix.lower() == '.csv':
        print(f"Routing '{doc_id}' to CSV Extractor")
        pages_data = extract_csv_data(file_path)
        extractor_used = "CSV"
    else:
        # Heuristic: check up to 3 pages for text density
        try:
            with pdfplumber.open(file_path) as pdf:
                if len(pdf.pages) > 0:
                    sample_pages = pdf.pages[:min(3, len(pdf.pages))]
                    total_text_len = sum(len((p.extract_text() or "").strip()) for p in sample_pages)
                    
                    if total_text_len > 100:  # Digital PDF
                        print(f"Routing '{doc_id}' to Digital Extractor")
                        pages_data = extract_pdf_data(file_path)
                        extractor_used = "Digital PDF"
                    else:
                        # Likely a scanned PDF
                        print(f"Routing '{doc_id}' to OCR Extractor")
                        pages_data = extract_ocr_data(file_path)
                        extractor_used = "OCR"
                else:
                    print(f"Document '{doc_id}' has no pages.")
                    return None
        except Exception as e:
            raise RuntimeError(f"Failed to process {file_path}: {e}") from e
    parse_time = time.perf_counter() - t0
    num_pages = len(pages_data) if pages_data else 0
    total_chars = sum(len(p.get('raw_text', '')) for p in pages_data) if pages_data else 0
    print(f"  [Timer] Parsing ({extractor_used}): {parse_time:.2f}s | {num_pages} pages | {total_chars:,} chars extracted")

    if not pages_data:
        raise RuntimeError(f"No extractable content found in {path.name}")

    result = {
        "doc_id": doc_id,
        "source_filename": path.name,
        "pages": pages_data
    }
    
    os.makedirs(output_dir, exist_ok=True)
    out_path = os.path.join(output_dir, f"{doc_id}_raw.json")
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2)
        
    return result
