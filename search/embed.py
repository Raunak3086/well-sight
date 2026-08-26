from sentence_transformers import SentenceTransformer

# Load model globally to avoid reloading
model = SentenceTransformer('all-MiniLM-L6-v2')

def get_embedding(text):
    """Returns the embedding vector for a given text."""
    return model.encode(text)

def get_embeddings(texts):
    """Returns the embedding vectors for a list of texts."""
    return model.encode(texts)
