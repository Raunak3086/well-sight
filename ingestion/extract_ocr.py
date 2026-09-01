import os
from paddleocr import PaddleOCR
import tempfile

# Initialize PaddleOCR (downloads models on first run)
# We set use_angle_cls=True and lang='en'
# For hackathon purpose, initializing it globally to save time on repeated calls
ocr = None

def get_ocr_instance():
    global ocr
    if ocr is None:
        ocr = PaddleOCR(use_angle_cls=True, lang='en', show_log=False)
    return ocr

def extract_ocr_data(pdf_path):
    """Extracts text from a scanned PDF using PaddleOCR."""
    try:
        from pdf2image import convert_from_path
    except ImportError:
        print("Please install pdf2image: pip install pdf2image")
        print("You also need poppler installed on your system.")
        return []

    ocr_instance = get_ocr_instance()
    extracted_data = []
    
    try:
        # Convert PDF to images
        images = convert_from_path(pdf_path)
        
        for i, image in enumerate(images):
            # Save image temporarily
            with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as temp_img:
                temp_img_path = temp_img.name
                image.save(temp_img_path, 'JPEG')
            
            try:
                # Run OCR
                result = ocr_instance.ocr(temp_img_path, cls=True)
                
                # Extract text from result
                text = ""
                if result and result[0]:
                    for line in result[0]:
                        text += line[1][0] + "\n"
            finally:
                # Clean up temp image
                if os.path.exists(temp_img_path):
                    os.remove(temp_img_path)
                
            extracted_data.append({
                "page_num": i + 1,
                "raw_text": text.strip(),
                "tables": [], # Table extraction from OCR is complex, omitted for basic version
                "source": "ocr"
            })
            
    except Exception as e:
        print(f"Error during OCR extraction: {e}")
        
    return extracted_data
