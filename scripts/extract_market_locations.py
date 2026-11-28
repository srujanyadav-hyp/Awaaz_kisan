"""Extract the mandi names and points used by nearby search from Bhuvan GeoJSONL."""

import json
import sys
from collections import defaultdict

STATES = {
    "ANDHRA PRADESH": "Andhra Pradesh", "TELANGANA": "Telangana",
    "KARNATAKA": "Karnataka", "TAMILNADU": "Tamil Nadu",
    "MAHARASHTRA": "Maharashtra", "ODISHA": "Odisha", "CHHATTISGARH": "Chhattisgarh",
}

# GHMC Annapurna directory's Bhuvan pins at the named Rythu Bazar sites.
hyderabad_checks = {
    ("Telangana", "Saroornagar,RBZ"): ("Ranga Reddy", 17.3556, 78.546),
    ("Telangana", "Vanasthalipuram,RBZ"): ("Ranga Reddy", 17.3307, 78.575),
    ("Telangana", "RYTHU BAZAR MEHDIPATNAM"): ("Hyderabad", 17.3951, 78.4413),
}
points = set()
names_at_point = defaultdict(set)
with open(sys.argv[1], encoding="utf-8") as source:
    for line in source:
        row = json.loads(line)
        fields = row["properties"]
        state = STATES.get(fields["State"])
        name = fields["Mandi"].strip()
        longitude, latitude = row["geometry"]["coordinates"]
        if not state or not name:
            continue
        if 7 <= latitude <= 24 and 72 <= longitude <= 88:
            latitude, longitude = round(latitude, 5), round(longitude, 5)
            points.add((state, fields["District"].title(), name, latitude, longitude))
            names_at_point[(latitude, longitude)].add(name.casefold())

# Shared coordinates for different market names often denote a district/city fallback.
clean = {
    (state, district, name, lat, lon)
    for state, district, name, lat, lon in points
    if len(names_at_point[(lat, lon)]) == 1 and (state, name) not in hyderabad_checks
}
for (state, name), (district, lat, lon) in hyderabad_checks.items():
    clean.add((state, district, name, lat, lon))

print(json.dumps(sorted(clean), ensure_ascii=False, separators=(",", ":")))
