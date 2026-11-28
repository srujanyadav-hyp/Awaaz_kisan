"""Extract the covered crop and district rows from the official AGMARKNET XML export."""
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

SOURCE = "https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml"
DATE = "18/10/2023"
CROPS = {
    "Tomato", "Onion", "Green Chilli", "Potato", "Brinjal", "Bhindi(Ladies Finger)",
    "Cabbage", "Cauliflower", "Banana", "Groundnut", "Maize", "Paddy(Dhan)(Common)",
    "Bengal Gram(Gram)(Whole)", "Green Gram (Moong)(Whole)", "Cotton",
}
DISTRICTS = {
    "Telangana": {
        "Warangal", "Warangal (Urban)", "Warangal (Rural)", "Warangal Urban",
        "Warangal Rural", "Hanumakonda", "Hanamkonda", "Jangaon", "Mahabubabad",
        "Hyderabad", "Ranga Reddy", "Rangareddy", "Medchal", "Medchal-Malkajgiri",
    },
    "Andhra Pradesh": {"Chittoor", "Chittor", "Annamayya"},
}
FIELDS = {
    "State": "state", "District": "district", "Market": "market", "Commodity": "commodity",
    "Variety": "variety", "Grade": "grade", "Arrival_Date": "arrival_date",
    "Min_x0020_Price": "min_price", "Max_x0020_Price": "max_price", "Modal_x0020_Price": "modal_price",
}


def extract(xml_path):
    raw = xml_path.read_bytes()
    rows = []
    for item in ET.fromstring(raw).iter("Table"):
        record = {child.tag: child.text for child in item}
        if (
            record.get("Arrival_Date") == DATE and record.get("Commodity") in CROPS
            and record.get("District") in DISTRICTS.get(record.get("State"), set())
        ):
            rows.append({name: record[source] for source, name in FIELDS.items()})
    if not rows:
        raise ValueError(f"No covered records found for {DATE}")
    return {
        "source": SOURCE,
        "publisher": "Directorate of Marketing and Inspection, AGMARKNET, Open Government Data Platform India",
        "report_date": "2023-10-18",
        "raw_sha256": hashlib.sha256(raw).hexdigest(),
        "license": "Government Open Data License – India (GODL-India)",
        "records": rows,
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/extract_snapshot.py OFFICIAL_EXPORT.xml")
    print(json.dumps(extract(Path(sys.argv[1])), indent=2, ensure_ascii=False))
