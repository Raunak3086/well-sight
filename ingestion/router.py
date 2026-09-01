import os
import json
import pdfplumber
from .extract_pdf import extract_pdf_data
from .extract_ocr import extract_ocr_data
from .extract_csv import extract_csv_data

def process_document(file_path, output_dir="data/structured"):
    """
    Routes a document to either CSV, digital extraction, or OCR based on extension and text density.
    Saves the output as a JSON file.
    """
    doc_id = os.path.basename(file_path).replace('.pdf', '').replace('.csv', '')
    
    if file_path.lower().endswith('.csv'):
        print(f"Routing '{doc_id}' to CSV Extractor")
        pages_data = extract_csv_data(file_path)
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
                    else:
                        # Likely a scanned PDF
                        print(f"Routing '{doc_id}' to OCR Extractor")
                        pages_data = extract_ocr_data(file_path)
                else:
                    print(f"Document '{doc_id}' has no pages.")
                    return None
        except Exception as e:
            print(f"Failed to process {file_path}: {e}")
            return None

    result = {
        "doc_id": doc_id,
        "pages": pages_data
    }
    
    os.makedirs(output_dir, exist_ok=True)
    out_path = os.path.join(output_dir, f"{doc_id}_raw.json")
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(result, f, indent=2)
        
    return result
