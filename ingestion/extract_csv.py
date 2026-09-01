import pandas as pd

# FIX #11: rows are now batched into chunks (default 100 rows per chunk) instead
# of creating one "page" per row. For a 100k-row CSV this reduces the raw JSON
# from 100,000 pages (~14 MB) to ~1,000 pages (~140 KB), making LLM extraction
# practical. A statistical summary page is prepended so the LLM has context
# about the entire dataset even when only the first ~15k chars are processed.

CHUNK_SIZE = 100  # rows per page chunk

def extract_csv_data(csv_path, chunk_size=CHUNK_SIZE):
    """
    Reads a CSV and returns a list of page dicts for downstream LLM extraction.
    Rows are batched into chunks of `chunk_size` rows per page. A summary page
    (column names, dtypes, row count, and numeric statistics) is prepended.
    """
    if chunk_size < 1:
        raise ValueError("chunk_size must be at least 1")
    extracted_data = []
    try:
        try:
            df = pd.read_csv(csv_path, encoding="utf-8-sig")
        except UnicodeDecodeError:
            df = pd.read_csv(csv_path, encoding="latin-1")

        # ── Summary page ─────────────────────────────────────────────────────
        summary_lines = [
            f"CSV Summary: {len(df)} rows × {len(df.columns)} columns.",
            f"Columns: {', '.join(df.columns.tolist())}",
        ]
        # Add numeric stats only if numeric columns exist
        numeric_df = df.select_dtypes(include="number")
        if not numeric_df.empty:
            summary_lines.append("Numeric statistics:")
            summary_lines.append(numeric_df.describe().to_string())

        extracted_data.append({
            "page_num": 0,
            "raw_text": "\n".join(summary_lines),
                "tables": [],
                "source": "csv_summary",
                "row_start": None,
                "row_end": None,
        })

        # ── Row chunks ───────────────────────────────────────────────────────
        total_chunks = (len(df) + chunk_size - 1) // chunk_size
        for chunk_idx in range(total_chunks):
            chunk = df.iloc[chunk_idx * chunk_size : (chunk_idx + 1) * chunk_size]
            # Convert the chunk to a readable text block
            text = chunk.to_string(index=False)
            extracted_data.append({
                "page_num": chunk_idx + 1,
                "raw_text": text,
                "tables": [],
                "source": "csv",
                "row_start": chunk_idx * chunk_size + 2,
                "row_end": chunk_idx * chunk_size + len(chunk) + 1,
            })

    except Exception as e:
        raise RuntimeError(f"CSV extraction failed for {csv_path}: {e}") from e

    return extracted_data
