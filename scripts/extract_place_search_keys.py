"""Derive the spelling-suggestion lexicon from the packaged GeoNames index."""
import gzip
import json
import re
import sys
import unicodedata
from pathlib import Path

directory = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data")
offsets = json.loads((directory / "india-places-index.json").read_text())
names = set()
with (directory / "india-places.pack").open("rb") as packed:
    for offset, size in offsets:
        packed.seek(offset)
        for key, records in json.loads(gzip.decompress(packed.read(size))).items():
            folded = "".join(char for char in unicodedata.normalize("NFD", key)
                             if not unicodedata.combining(char)).replace(" ", "")
            if re.fullmatch(r"[a-z]{4,64}", folded) and any(row[6].startswith("P") for row in records):
                names.add(key)

output = ("\n".join(sorted(names)) + "\n").encode()
(directory / "india-place-search-keys.txt.gz").write_bytes(gzip.compress(output, compresslevel=9, mtime=0))
print(f"Indexed {len(names):,} Latin-script place names and aliases.")
