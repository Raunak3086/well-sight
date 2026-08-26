import os
import json
import pdfplumber
from .extract_pdf import extract_pdf_data
from .extract_ocr import extract_ocr_data

def process_document(pdf_path, output_dir="data/structured"):
    """
    Routes a document to either digital extraction or OCR based on text density.
    Saves the output as a JSON file.
    """
    doc_id = os.path.basename(pdf_path).replace('.pdf', '')
    
    # Heuristic: check first page for text density
    try:
        with pdfplumber.open(pdf_path) as pdf:
            if len(pdf.pages) > 0:
                first_page = pdf.pages[0]
                text = first_page.extract_text()
                
                if text and len(text.strip()) > 50:
                    # Likely a digital PDF
                    print(f"Routing '{doc_id}' to Digital Extractor")
                    pages_data = extract_pdf_data(pdf_path)
                else:
                    # Likely a scanned PDF
                    print(f"Routing '{doc_id}' to OCR Extractor")
                    pages_data = extract_ocr_data(pdf_path)
            else:
                print(f"Document '{doc_id}' has no pages.")
                return None
    except Exception as e:
        print(f"Failed to process {pdf_path}: {e}")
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
