"""
A DEMO menu for local development: made-up prices and DEMO- codes, NOT the
real Mondays menu (that will be imported from xqpos). Loaded with:

    python manage.py seed_demo_menu
"""

from decimal import Decimal as D

CATALOGUE_NAME = "Greece (demo)"
SKU_PREFIX = "DEMO-"

CATEGORIES = [
    # slug, Greek name, English name
    ("coffee", "Καφέδες", "Coffee"),
    ("tea-chocolate", "Τσάι & σοκολάτα", "Tea & chocolate"),
    ("food", "Φαγητό", "Food"),
    ("sweets", "Γλυκά", "Sweets"),
]

# internal name -> (Greek, English, min, max, options)
# option: (Greek, English, price, is_default, nested group internal name or None)
MODIFIER_GROUPS = {
    "Syrup flavour": (
        "Γεύση σιροπιού",
        "Syrup flavour",
        1,
        1,
        [
            ("Καραμέλα", "Caramel", D("0.00"), False, None),
            ("Βανίλια", "Vanilla", D("0.00"), False, None),
            ("Φουντούκι", "Hazelnut", D("0.00"), False, None),
        ],
    ),
    "Sugar": (
        "Ζάχαρη",
        "Sugar",
        1,
        1,
        [
            ("Σκέτος", "No sugar", D("0.00"), True, None),
            ("Μέτριος", "Medium", D("0.00"), False, None),
            ("Γλυκός", "Sweet", D("0.00"), False, None),
        ],
    ),
    "Milk": (
        "Γάλα",
        "Milk",
        0,
        1,
        [
            ("Φρέσκο γάλα", "Fresh milk", D("0.00"), False, None),
            ("Γάλα βρώμης", "Oat milk", D("0.40"), False, None),
            ("Γάλα αμυγδάλου", "Almond milk", D("0.40"), False, None),
        ],
    ),
    "Extras (coffee)": (
        "Έξτρα",
        "Extras",
        0,
        3,
        [
            ("Έξτρα σφηνάκι", "Extra shot", D("0.50"), False, None),
            ("Σιρόπι", "Syrup", D("0.30"), False, "Syrup flavour"),
            ("Σαντιγί", "Whipped cream", D("0.40"), False, None),
        ],
    ),
}

COFFEE_GROUPS = ["Sugar", "Milk", "Extras (coffee)"]

PRODUCTS = [
    # sku suffix, category slug, Greek, English, price, VAT, modifier groups
    ("001", "coffee", "Freddo Espresso", "Freddo Espresso", D("3.00"), 13, COFFEE_GROUPS),
    ("002", "coffee", "Freddo Cappuccino", "Freddo Cappuccino", D("3.40"), 13, COFFEE_GROUPS),
    ("003", "coffee", "Espresso", "Espresso", D("2.20"), 13, COFFEE_GROUPS),
    ("004", "coffee", "Cappuccino", "Cappuccino", D("3.00"), 13, COFFEE_GROUPS),
    ("005", "coffee", "Φίλτρου", "Filter coffee", D("2.50"), 13, COFFEE_GROUPS),
    ("006", "tea-chocolate", "Τσάι", "Tea", D("2.50"), 13, ["Sugar"]),
    ("007", "tea-chocolate", "Ζεστή σοκολάτα", "Hot chocolate", D("3.50"), 13, ["Milk"]),
    ("008", "food", "Τοστ γαλοπούλα-τυρί", "Turkey & cheese toast", D("3.00"), 13, []),
    ("009", "food", "Κουλούρι Θεσσαλονίκης", "Sesame bread ring", D("1.20"), 13, []),
    ("010", "sweets", "Μπισκότο σοκολάτας", "Chocolate cookie", D("1.80"), 13, []),
    ("011", "sweets", "Brownie", "Brownie", D("2.80"), 13, []),
]
