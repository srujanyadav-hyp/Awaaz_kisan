"""Build a seekable gzip index of Indian settlements from the GeoNames country extract."""

import collections
import gzip
import json
import re
import sys
import unicodedata
import zipfile

def name_key(text):
    normalized = unicodedata.normalize("NFKC", text).lower()
    return " ".join("".join(ch if unicodedata.category(ch)[0] in "LMN" else " "
                            for ch in normalized).split())

def bucket(key):
    value = 0
    for char in key:
        value = (value * 31 + ord(char)) % 128
    return value

def codes(path):
    with open(path, encoding="utf-8") as source:
        return {line.split("\t")[0]: line.split("\t")[1]
                for line in source if line.startswith("IN.")}

admin1, admin2 = map(codes, sys.argv[2:4])
settlements = 0
groups = [collections.defaultdict(list) for _ in range(128)]
with zipfile.ZipFile(sys.argv[1]).open("IN.txt") as source:
    for line in source:
        fields = line.decode().rstrip("\n").split("\t")
        name, ascii_name, alternates, latitude, longitude = fields[1:6]
        feature, feature_code = fields[6:8]
        if feature == "P":
            if feature_code in {"PPLQ", "PPLH", "PPLW"}:
                continue
        elif feature != "A" or feature_code not in {"ADM1", "ADM2"}:
            continue
        settlements += 1
        state_code = "IN." + fields[10]
        state = admin1.get(state_code, "")
        district = admin2.get(state_code + "." + fields[11], "")
        record = [name, district, state, round(float(latitude), 5), round(float(longitude), 5),
                  int(fields[14] or 0), feature_code]
        aliases = {name_key(name), name_key(ascii_name)}
        for alias in alternates.split(","):
            if alias and len(alias) <= 64 and not re.search(r"[:/@]", alias) and any(c.isalpha() for c in alias):
                aliases.add(name_key(alias))
        for alias in aliases:
            if alias:
                groups[bucket(alias)][alias].append(record)
offsets = []
with open(sys.argv[4], "wb") as output:
    for group in groups:
        contents = json.dumps(group, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
        blob = gzip.compress(contents, compresslevel=9, mtime=0)
        offsets.append([output.tell(), len(blob)])
        output.write(blob)
with open(sys.argv[5], "w", encoding="utf-8") as output:
    json.dump(offsets, output, separators=(",", ":"))
    output.write("\n")

print(f"Indexed {settlements} places under {sum(map(len, groups))} names.", file=sys.stderr)
