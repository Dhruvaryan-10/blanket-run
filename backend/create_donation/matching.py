"""Deterministic shelter ranking and the fallback parser used when the agent call fails."""

import re
from datetime import timedelta

CITY_ALIASES = {
    "new delhi": "delhi", "south delhi": "delhi", "north delhi": "delhi", "east delhi": "delhi",
    "west delhi": "delhi", "delhi ncr": "delhi", "dilli": "delhi", "gurgaon": "gurugram",
}
# Recognised so we can say "no drop point there yet" instead of guessing a shelter.
UNCOVERED_CITIES = [
    "greater noida", "ghaziabad", "faridabad", "mohali", "panchkula", "kanpur", "agra", "varanasi",
    "jaipur", "mumbai", "pune", "bengaluru", "bangalore", "kolkata", "chennai", "hyderabad", "patna",
]
ITEM_WORDS = {
    "blankets": "blankets?|kambal|razai|rajai|quilts?|comforters?",
    "jackets": "jackets?|coats?",
    "sweaters": "sweaters?|hoodies?|pullovers?",
    "shawls": "shawls?",
    "woollen caps": "caps?|topi|beanies?",
    "gloves": "gloves?",
    "socks": "socks?",
    "shoes": "shoes?",
    "food packets": "food packets?|meals?|food|khana|tiffins?",
    "clothes": "clothes|kapde",
}
NUMBER_WORDS = {
    "a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "fifteen": 15, "twenty": 20, "fifty": 50,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "paanch": 5, "panch": 5, "das": 10, "bees": 20,
}
DAY_PARTS = {"subah": "morning", "dopahar": "afternoon", "shaam": "evening", "raat": "night"}


def _norm(value):
    return re.sub(r"[\s\-]+", " ", value.lower()).strip()


def _has(phrase, text):
    """Whole-phrase match, so 'Sector 6' never matches 'Sector 62'."""
    return bool(phrase) and re.search(rf"(?<!\w){re.escape(_norm(phrase))}(?!\w)", _norm(text)) is not None


def _number(word):
    return int(word) if word.isdigit() else NUMBER_WORDS[word]


def _covers(shelter, area):
    return any(_has(a, area) or _has(area, a) for a in [shelter["area"], *shelter["serves"]])


def normalise_city(city):
    return CITY_ALIASES.get(_norm(city), _norm(city))


def rank_shelters(shelters, city, area):
    """Best match first. Empty when we have no sensible drop point for this location."""
    city = normalise_city(city)
    in_city = [s for s in shelters if _norm(s["city"]) == city]
    if in_city:
        return sorted(in_city, key=lambda s: (not _has(s["area"], area), not _covers(s, area), s["id"]))

    nearby = [s for s in shelters if _covers(s, area)]
    if city:
        # Sector numbers repeat across cities, so they prove nothing outside a covered city.
        return [] if _norm(area).startswith("sector") else nearby
    return nearby if len({s["city"] for s in nearby}) == 1 else []


def simple_reason(shelter, area):
    if _covers(shelter, area):
        return f"{shelter['name']} covers {area}, so it is the closest match on our list."
    return f"{shelter['name']} in {shelter['area']} is a drop point in your city, {shelter['city']}."


def parse_fallback(text, shelters, now):
    """Rule-based parse returning the same fields as the agent's Donation model."""
    lowered = _norm(text)
    number = r"\d+|" + "|".join(NUMBER_WORDS)
    for_items = re.sub(r"\bsector \d+\b", " ", lowered)
    for_items = re.sub(rf"\b(?:({number}) )?dozen\b", lambda m: str(12 * _number(m.group(1) or "one")), for_items)

    items = []
    for name, words in ITEM_WORDS.items():
        match = re.search(rf"\b({number}) (?:(?!and\b|aur\b|have\b)[a-z]+ ){{0,2}}?(?:{words})\b", for_items)
        if match:
            quantity = _number(match.group(1))
        elif re.search(rf"\b(?:{words})\b", for_items):
            quantity = 1
        else:
            continue
        items.append({"name": name, "quantity": min(max(quantity, 1), 10000)})

    covered = {s["city"] for s in shelters}
    # Longest first, so "Greater Noida" is not read as "Noida".
    names = sorted([*covered, *CITY_ALIASES, *UNCOVERED_CITIES], key=len, reverse=True)
    found = next((n for n in names if _has(n, text)), "")
    city = next((c for c in covered if _norm(c) == normalise_city(found)), found.title())

    sector = re.search(r"\bsector (\d+)\b", lowered)
    known = sorted({a for s in shelters for a in [s["area"], *s["serves"]]}, key=len, reverse=True)
    area = f"Sector {sector.group(1)}" if sector else next((a for a in known if _has(a, text)), "")

    return {"items": items, "city": city, "area": area, "availability": _availability(lowered, now)}


def _availability(lowered, now):
    clock = r"\d{1,2}(?::\d{2})? ?(?:am|pm)"
    time = re.search(rf"\b(?:after|before|by|from|until|till|between|around|at) {clock}(?: (?:and|to) {clock})?", lowered)
    day = ""
    if re.search(r"\b(today|tonight|aaj)\b", lowered):
        day = f"today ({now:%d %b})"
    elif re.search(r"\b(tomorrow|kal)\b", lowered):
        day = f"tomorrow ({now + timedelta(days=1):%d %b})"
    elif match := re.search(r"\b(?:this |on )?(weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b", lowered):
        day = match.group(0)
    part = re.search(rf"\b(morning|afternoon|evening|night|{'|'.join(DAY_PARTS)})\b", lowered)
    when = time.group(0) if time else DAY_PARTS.get(part.group(0), part.group(0)) if part else ""
    phrase = " ".join(p for p in [day, when] if p)
    phrase = re.sub(r"(?<=\d) ?(am|pm)\b", lambda m: " " + m.group(1).upper(), phrase)
    return phrase[:1].upper() + phrase[1:] if phrase else "Not specified"
