import os
import tempfile
import logging

logger = logging.getLogger(__name__)

ocr = None

def get_ocr_instance():
    global ocr
    if ocr is None:
        from paddleocr import PaddleOCR
        ocr = PaddleOCR(use_angle_cls=True, lang='en', show_log=False)
    return ocr

def _fallback_pdfplumber(pdf_path: str):
    """Graceful text extraction fallback when Poppler or PaddleOCR is unavailable."""
    import pdfplumber
    extracted = []
    try:
        with pdfplumber.open(pdf_path) as pdf:
            for i, page in enumerate(pdf.pages):
                text = (page.extract_text() or "").strip()
                tables = page.extract_tables() or []
                extracted.append({
                    "page_num": i + 1,
                    "raw_text": text,
                    "tables": tables,
                    "source": "ocr_fallback"
                })
    except Exception as e:
        logger.warning(f"Fallback pdfplumber extraction failed for {pdf_path}: {e}")
    return extracted

def extract_ocr_data(pdf_path):
    """Extracts text from a scanned PDF using PaddleOCR with graceful pdfplumber fallback."""
    try:
        from pdf2image import convert_from_path
        images = convert_from_path(pdf_path)
    except Exception as exc:
        logger.warning(f"Poppler/pdf2image unavailable for {pdf_path}: {exc}. Using pdfplumber fallback.")
        return _fallback_pdfplumber(pdf_path)

    try:
        ocr_instance = get_ocr_instance()
    except Exception as exc:
        logger.warning(f"PaddleOCR initialization failed: {exc}. Using pdfplumber fallback.")
        return _fallback_pdfplumber(pdf_path)

    extracted_data = []
    try:
        for i, image in enumerate(images):
            with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as temp_img:
                temp_img_path = temp_img.name
                image.save(temp_img_path, 'JPEG')
            
            try:
                result = ocr_instance.ocr(temp_img_path, cls=True)
                text = ""
                if result and result[0]:
                    for line in result[0]:
                        text += line[1][0] + "\n"
            finally:
                if os.path.exists(temp_img_path):
                    os.remove(temp_img_path)
                
            extracted_data.append({
                "page_num": i + 1,
                "raw_text": text.strip(),
                "tables": [],
                "source": "ocr"
            })
    except Exception as e:
        logger.warning(f"PaddleOCR scan error for {pdf_path}: {e}. Using pdfplumber fallback.")
        return _fallback_pdfplumber(pdf_path)

    return extracted_data
