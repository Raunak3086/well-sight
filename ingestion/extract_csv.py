import pandas as pd
def extract_csv_data(csv_path):
    extracted_data = []
    try:
        df = pd.read_csv(csv_path)
        for i, row in df.iterrows():
            text = " | ".join(f"{col}: {val}" for col, val in row.items() if pd.notna(val))
            extracted_data.append({
                "page_num": i + 1,
                "raw_text": text,
                "tables": [], 
                "source": "csv"
            })
    except Exception as e:
        print(f"Error during CSV extraction: {e}")
    return extracted_data
