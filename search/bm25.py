"""Small, dependency-free BM25 implementation for the retrieval corpus."""

from collections import Counter
from math import log
import re


TOKEN_RE = re.compile(r"[a-z0-9]+(?:\.[0-9]+)?")


def tokenize(text):
    return TOKEN_RE.findall(str(text).casefold())


class BM25Index:
    """In-memory Okapi BM25 index, rebuilt from persisted metadata on load."""

    def __init__(self, texts=(), k1=1.5, b=0.75):
        self.k1 = k1
        self.b = b
        self.term_frequencies = []
        self.document_frequencies = Counter()
        self.document_lengths = []
        self.average_document_length = 0.0
        self.build(texts)

    def build(self, texts):
        self.term_frequencies = []
        self.document_frequencies = Counter()
        self.document_lengths = []
        for text in texts:
            frequencies = Counter(tokenize(text))
            self.term_frequencies.append(frequencies)
            self.document_lengths.append(sum(frequencies.values()))
            self.document_frequencies.update(frequencies.keys())
        self.average_document_length = sum(self.document_lengths) / len(self.document_lengths) if self.document_lengths else 0.0

    def scores(self, query):
        total_docs = len(self.term_frequencies)
        if not total_docs:
            return []
        scores = [0.0] * total_docs
        for term in tokenize(query):
            df = self.document_frequencies.get(term, 0)
            if not df:
                continue
            idf = log(1.0 + (total_docs - df + 0.5) / (df + 0.5))
            for index, frequencies in enumerate(self.term_frequencies):
                tf = frequencies.get(term, 0)
                if not tf:
                    continue
                length_normalizer = 1.0 - self.b + self.b * (self.document_lengths[index] / self.average_document_length)
                scores[index] += idf * (tf * (self.k1 + 1.0) / (tf + self.k1 * length_normalizer))
        return scores
