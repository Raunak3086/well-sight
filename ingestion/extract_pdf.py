import pdfplumber

def extract_pdf_data(pdf_path):
    """Extracts text and tables from a digital PDF using pdfplumber."""
    extracted_data = []
    with pdfplumber.open(pdf_path) as pdf:
        for i, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            tables = page.extract_tables() or []
            
            extracted_data.append({
                "page_num": i + 1,
                "raw_text": text,
                "tables": tables,
                "source": "digital"
            })
    return extracted_data
