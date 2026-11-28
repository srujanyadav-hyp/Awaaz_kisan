"""Extract the mandi names and points used by nearby search from Bhuvan GeoJSONL."""

import json
import sys
from collections import defaultdict

STATE_LABELS = {
    "CHHATTISGARH": "Chattisgarh", "DELHI": "NCT of Delhi", "JHARKAND": "Jharkhand",
    "JAMMU AND KASHMIR": "Jammu and Kashmir", "TAMILNADU": "Tamil Nadu",
    "UTTARAKHAND": "Uttrakhand", "DAMAN AND DIU": "Daman and Diu",
    "DADRA AND NAGAR HAVELI": "Dadra and Nagar Haveli",
}

# GHMC Annapurna directory's Bhuvan pins at the named Rythu Bazar sites.
hyderabad_checks = {
    ("Telangana", "Saroornagar,RBZ"): ("Ranga Reddy", 17.3556, 78.546),
    ("Telangana", "Vanasthalipuram,RBZ"): ("Ranga Reddy", 17.3307, 78.575),
    ("Telangana", "RYTHU BAZAR MEHDIPATNAM"): ("Hyderabad", 17.3951, 78.4413),
}
# The Parliament market-yard list and AGMARKNET directory confirm these names.
# Bhuvan supplies area points only: Visakhapatnam shares a city reference point
# and Narasaraopet/Narasaraopeta and Pattikonda/Pahikonda share town points.
approximate_yards = {
    ("Andhra Pradesh", "Visakhapatnam"): ("Visakhapatnam", 17.68682, 83.21848),
    ("Andhra Pradesh", "Narasaraopet"): ("Palnadu", 16.23535, 80.04790),
    ("Andhra Pradesh", "Pattikonda"): ("Kurnool", 15.39682, 77.50072),
}
points = set()
names_at_point = defaultdict(set)
with open(sys.argv[1], encoding="utf-8") as source:
    for line in source:
        row = json.loads(line)
        fields = row["properties"]
        raw_state = fields["State"].strip()
        state = STATE_LABELS.get(raw_state, raw_state.title())
        name = fields["Mandi"].strip()
        longitude, latitude = row["geometry"]["coordinates"]
        if not state or not name:
            continue
        if 6 <= latitude <= 38 and 67 <= longitude <= 99:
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
for (state, name), (district, lat, lon) in approximate_yards.items():
    clean.add((state, district, name, lat, lon, True))

print(json.dumps(sorted(clean), ensure_ascii=False, separators=(",", ":")))
