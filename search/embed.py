import warnings
import logging

# Suppress urllib3 and requests dependency warnings
warnings.filterwarnings("ignore")
logging.getLogger("urllib3").setLevel(logging.ERROR)

# Suppress HuggingFace transformers logging (like UNEXPECTED position_ids)
import transformers
transformers.logging.set_verbosity_error()

import os
os.environ["HF_HUB_OFFLINE"] = "1"

from sentence_transformers import SentenceTransformer

# Load model globally to avoid reloading
model = SentenceTransformer('all-MiniLM-L6-v2')

def get_embedding(text):
    """Returns the embedding vector for a given text."""
    return model.encode(text)

def get_embeddings(texts):
    """Returns the embedding vectors for a list of texts."""
    return model.encode(texts)
