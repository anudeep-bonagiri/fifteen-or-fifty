// Made by scripts/build_table.py from the CMU pronouncing dictionary. Do not edit by hand.
export type Partner = { word: string; distance: number };
export type Entry = { group: 'number' | 'unit' | 'clock' | 'negation'; partners: Partner[] };
export const LIMIT = 0.36;
export const SOUNDALIKE: Record<string, Entry> = {
 "a.m.": {
  "group": "clock",
  "partners": []
 },
 "are": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "aren't"
   }
  ]
 },
 "aren't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "are"
   }
  ]
 },
 "can": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.25,
    "word": "can't"
   }
  ]
 },
 "can't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.25,
    "word": "can"
   }
  ]
 },
 "could": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "couldn't"
   }
  ]
 },
 "couldn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "could"
   }
  ]
 },
 "did": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "didn't"
   }
  ]
 },
 "didn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "did"
   }
  ]
 },
 "do": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.533,
    "word": "don't"
   }
  ]
 },
 "does": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "doesn't"
   }
  ]
 },
 "doesn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "does"
   }
  ]
 },
 "don't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.533,
    "word": "do"
   }
  ]
 },
 "drop": {
  "group": "unit",
  "partners": []
 },
 "drops": {
  "group": "unit",
  "partners": []
 },
 "eight": {
  "group": "number",
  "partners": [
   {
    "distance": 0.333,
    "word": "eighty"
   },
   {
    "distance": 0.5,
    "word": "eighteen"
   }
  ]
 },
 "eighteen": {
  "group": "number",
  "partners": [
   {
    "distance": 0.25,
    "word": "eighty"
   },
   {
    "distance": 0.32,
    "word": "thirteen"
   },
   {
    "distance": 0.5,
    "word": "eight"
   }
  ]
 },
 "eighty": {
  "group": "number",
  "partners": [
   {
    "distance": 0.25,
    "word": "eighteen"
   },
   {
    "distance": 0.333,
    "word": "eight"
   }
  ]
 },
 "eleven": {
  "group": "number",
  "partners": [
   {
    "distance": 0.333,
    "word": "seven"
   }
  ]
 },
 "fifteen": {
  "group": "number",
  "partners": [
   {
    "distance": 0.167,
    "word": "fifty"
   },
   {
    "distance": 0.267,
    "word": "fourteen"
   }
  ]
 },
 "fifty": {
  "group": "number",
  "partners": [
   {
    "distance": 0.167,
    "word": "fifteen"
   },
   {
    "distance": 0.32,
    "word": "forty"
   }
  ]
 },
 "five": {
  "group": "number",
  "partners": []
 },
 "forty": {
  "group": "number",
  "partners": [
   {
    "distance": 0.167,
    "word": "fourteen"
   },
   {
    "distance": 0.32,
    "word": "fifty"
   },
   {
    "distance": 0.4,
    "word": "four"
   }
  ]
 },
 "four": {
  "group": "number",
  "partners": [
   {
    "distance": 0.4,
    "word": "forty"
   },
   {
    "distance": 0.5,
    "word": "fourteen"
   }
  ]
 },
 "fourteen": {
  "group": "number",
  "partners": [
   {
    "distance": 0.167,
    "word": "forty"
   },
   {
    "distance": 0.267,
    "word": "fifteen"
   },
   {
    "distance": 0.5,
    "word": "four"
   }
  ]
 },
 "gram": {
  "group": "unit",
  "partners": []
 },
 "grams": {
  "group": "unit",
  "partners": []
 },
 "has": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "hasn't"
   }
  ]
 },
 "hasn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "has"
   }
  ]
 },
 "have": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "haven't"
   }
  ]
 },
 "haven't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.4,
    "word": "have"
   }
  ]
 },
 "hundred": {
  "group": "number",
  "partners": []
 },
 "is": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "isn't"
   }
  ]
 },
 "isn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "is"
   }
  ]
 },
 "kilogram": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.125,
    "word": "milligram"
   }
  ]
 },
 "kilograms": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.111,
    "word": "milligrams"
   }
  ]
 },
 "liter": {
  "group": "unit",
  "partners": []
 },
 "liters": {
  "group": "unit",
  "partners": []
 },
 "microgram": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.356,
    "word": "milligram"
   }
  ]
 },
 "micrograms": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.32,
    "word": "milligrams"
   }
  ]
 },
 "milligram": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.125,
    "word": "kilogram"
   },
   {
    "distance": 0.356,
    "word": "microgram"
   }
  ]
 },
 "milligrams": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.111,
    "word": "kilograms"
   },
   {
    "distance": 0.32,
    "word": "micrograms"
   }
  ]
 },
 "milliliter": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.125,
    "word": "millimeter"
   }
  ]
 },
 "milliliters": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.111,
    "word": "millimeters"
   }
  ]
 },
 "millimeter": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.125,
    "word": "milliliter"
   }
  ]
 },
 "millimeters": {
  "group": "unit",
  "partners": [
   {
    "distance": 0.111,
    "word": "milliliters"
   }
  ]
 },
 "nine": {
  "group": "number",
  "partners": [
   {
    "distance": 0.4,
    "word": "ninety"
   },
   {
    "distance": 0.5,
    "word": "nineteen"
   }
  ]
 },
 "nineteen": {
  "group": "number",
  "partners": [
   {
    "distance": 0.167,
    "word": "ninety"
   },
   {
    "distance": 0.5,
    "word": "nine"
   }
  ]
 },
 "ninety": {
  "group": "number",
  "partners": [
   {
    "distance": 0.167,
    "word": "nineteen"
   },
   {
    "distance": 0.4,
    "word": "nine"
   }
  ]
 },
 "one": {
  "group": "number",
  "partners": []
 },
 "p.m.": {
  "group": "clock",
  "partners": []
 },
 "percent": {
  "group": "unit",
  "partners": []
 },
 "pill": {
  "group": "unit",
  "partners": []
 },
 "pills": {
  "group": "unit",
  "partners": []
 },
 "seven": {
  "group": "number",
  "partners": [
   {
    "distance": 0.167,
    "word": "seventy"
   },
   {
    "distance": 0.333,
    "word": "eleven"
   },
   {
    "distance": 0.375,
    "word": "seventeen"
   }
  ]
 },
 "seventeen": {
  "group": "number",
  "partners": [
   {
    "distance": 0.125,
    "word": "seventy"
   },
   {
    "distance": 0.375,
    "word": "seven"
   }
  ]
 },
 "seventy": {
  "group": "number",
  "partners": [
   {
    "distance": 0.125,
    "word": "seventeen"
   },
   {
    "distance": 0.167,
    "word": "seven"
   }
  ]
 },
 "should": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "shouldn't"
   }
  ]
 },
 "shouldn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "should"
   }
  ]
 },
 "six": {
  "group": "number",
  "partners": [
   {
    "distance": 0.333,
    "word": "sixty"
   },
   {
    "distance": 0.429,
    "word": "sixteen"
   }
  ]
 },
 "sixteen": {
  "group": "number",
  "partners": [
   {
    "distance": 0.143,
    "word": "sixty"
   },
   {
    "distance": 0.429,
    "word": "six"
   }
  ]
 },
 "sixty": {
  "group": "number",
  "partners": [
   {
    "distance": 0.143,
    "word": "sixteen"
   },
   {
    "distance": 0.333,
    "word": "six"
   }
  ]
 },
 "tablet": {
  "group": "unit",
  "partners": []
 },
 "tablets": {
  "group": "unit",
  "partners": []
 },
 "ten": {
  "group": "number",
  "partners": []
 },
 "thirteen": {
  "group": "number",
  "partners": [
   {
    "distance": 0.2,
    "word": "thirty"
   },
   {
    "distance": 0.32,
    "word": "eighteen"
   }
  ]
 },
 "thirty": {
  "group": "number",
  "partners": [
   {
    "distance": 0.2,
    "word": "thirteen"
   }
  ]
 },
 "thousand": {
  "group": "number",
  "partners": []
 },
 "three": {
  "group": "number",
  "partners": []
 },
 "twelve": {
  "group": "number",
  "partners": []
 },
 "twenty": {
  "group": "number",
  "partners": []
 },
 "two": {
  "group": "number",
  "partners": []
 },
 "unit": {
  "group": "unit",
  "partners": []
 },
 "units": {
  "group": "unit",
  "partners": []
 },
 "was": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "wasn't"
   }
  ]
 },
 "wasn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "was"
   }
  ]
 },
 "were": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "weren't"
   }
  ]
 },
 "weren't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "were"
   }
  ]
 },
 "would": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "wouldn't"
   }
  ]
 },
 "wouldn't": {
  "group": "negation",
  "partners": [
   {
    "distance": 0.5,
    "word": "would"
   }
  ]
 },
 "zero": {
  "group": "number",
  "partners": []
 }
};
