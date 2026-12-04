"""
Reads the menu of the old ordering site (WordPress + WooCommerce + WooFood).

Two sources, both parsed here with no database access:

- The WordPress export (Tools → Export, an XML file): products, prices,
  categories, photos, the xqpos code (`pro_gnosi`, from the time xqpos was
  called Prognosi), the stores that sell each product, and the `foros` flag.
- Each product's public page: the WooFood option groups ("Choose size":
  Double / XLarge +€1.00). The export only lists the group ids, so the names,
  options and prices come from the page's order form.

menu_import.py writes the result to the catalog.
"""

import html
import json
import re
import xml.etree.ElementTree as ET
from collections.abc import Iterable
from dataclasses import dataclass, field
from decimal import Decimal
from html.parser import HTMLParser
from urllib.parse import unquote

NS = {
    "wp": "http://wordpress.org/export/1.2/",
    "excerpt": "http://wordpress.org/export/1.2/excerpt/",
}


@dataclass(frozen=True)
class WooProduct:
    wp_id: int
    sku: str  # the xqpos code
    name: str
    description: str
    price: Decimal
    category_slug: str
    category_name: str
    url: str
    image_url: str  # "" when the product has no photo
    group_ids: tuple[int, ...]  # WooFood option groups, in order
    store_ids: tuple[int, ...]  # WordPress store ids; empty = every store
    includes_environmental_tax: bool  # `foros`: Περιβαλλοντικός φόρος, in our price
    sales: int  # total sales on the old site, used to sort the menu


@dataclass(frozen=True)
class WooOption:
    wp_id: int
    name: str
    price: Decimal
    is_default: bool


@dataclass
class WooGroup:
    wp_id: int
    title: str
    min_choices: int
    max_choices: int
    options: list[WooOption] = field(default_factory=list)


# --- The WordPress export --------------------------------------------------------------


def parse_export(xml_text: str, *, skip_categories: Iterable[str] = ()) -> list[WooProduct]:
    """Published products of the export, except those in `skip_categories` (slugs)."""
    root = ET.fromstring(xml_text)
    items = list(root.iter("item"))
    attachments = {
        item.findtext("wp:post_id", namespaces=NS): item
        for item in items
        if item.findtext("wp:post_type", namespaces=NS) == "attachment"
    }
    skipped = set(skip_categories)
    products = []
    for item in items:
        if item.findtext("wp:post_type", namespaces=NS) != "product":
            continue
        if item.findtext("wp:status", namespaces=NS) != "publish":
            continue
        categories = [c for c in item.findall("category") if c.get("domain") == "product_cat"]
        if not categories or any(c.get("nicename") in skipped for c in categories):
            continue
        meta = _meta(item)
        thumbnail = attachments.get(meta.get("_thumbnail_id", ""))
        products.append(
            WooProduct(
                wp_id=int(item.findtext("wp:post_id", namespaces=NS)),
                sku=(meta.get("pro_gnosi") or "").strip(),
                name=html.unescape(item.findtext("title") or "").strip(),
                description=strip_html(item.findtext("excerpt:encoded", namespaces=NS) or ""),
                price=Decimal(meta.get("_price") or "0").quantize(Decimal("0.01")),
                category_slug=categories[0].get("nicename"),
                category_name=html.unescape(categories[0].text or ""),
                url=item.findtext("link") or "",
                image_url=_image_url(thumbnail) if thumbnail is not None else "",
                group_ids=tuple(int(i) for i in php_array_values(meta.get("extra_options_select"))),
                store_ids=tuple(int(i) for i in php_array_values(meta.get("checked_extra_stores"))),
                includes_environmental_tax=meta.get("foros") == "Yes",
                sales=int(meta.get("total_sales") or 0),
            )
        )
    return products


def _meta(item: ET.Element) -> dict[str, str]:
    """The item's custom fields. Later duplicates win, like WordPress itself."""
    return {
        m.findtext("wp:meta_key", namespaces=NS): m.findtext("wp:meta_value", namespaces=NS) or ""
        for m in item.findall("wp:postmeta", NS)
    }


def _image_url(attachment: ET.Element) -> str:
    """The 600×600 copy WooCommerce made of the photo, or the original if there is none."""
    original = attachment.findtext("wp:attachment_url", namespaces=NS) or ""
    metadata = _meta(attachment).get("_wp_attachment_metadata", "")
    match = re.search(r's:18:"woocommerce_single";a:\d+:\{s:4:"file";s:\d+:"([^"]+)"', metadata)
    if not (match and original):
        return original
    return original.rsplit("/", 1)[0] + "/" + match.group(1)


def php_array_values(serialized: str | None) -> list[str]:
    """
    The values of a PHP-serialized array, the format WordPress stores lists in:
    a:2:{i:0;s:3:"152";i:1;s:3:"153";} -> ["152", "153"]. Keys are skipped.
    """
    if not serialized or not serialized.startswith("a:"):
        return []
    tokens = re.findall(r'i:(-?\d+);|s:\d+:"([^"]*)";', serialized)
    values = [string if string or not number else number for number, string in tokens]
    return values[1::2]  # key, value, key, value...


def strip_html(text: str) -> str:
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


# --- A product page's option groups ------------------------------------------------------


class _OptionGroupParser(HTMLParser):
    """
    Collects the WooFood groups of a product page. Each group is an
    <li id="extra_option_category_id[152]" required min-options="1" max-options=..>
    with a title link and radio or checkbox inputs whose value is URL-encoded
    JSON: {"id": 3849, "name": "Διπλός", "price_float": 0, ...}.
    """

    def __init__(self) -> None:
        super().__init__()
        self.groups: list[WooGroup] = []
        self._group: WooGroup | None = None
        self._required = False
        self._min = self._max = 0
        self._radio = False
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag == "li" and (values.get("id") or "").startswith("extra_option_category_id["):
            self._group = WooGroup(
                wp_id=int(values["cat-id"]), title="", min_choices=0, max_choices=1
            )
            self.groups.append(self._group)
            self._required = "required" in values
            self._min = _int(values.get("min-options"))
            self._max = _int(values.get("max-options"))
            self._radio = False
        elif self._group is None:
            return
        elif tag == "a" and "wf-flat-style-title" in (values.get("class") or ""):
            self._in_title = True
        elif tag == "input" and values.get("type") in ("radio", "checkbox") and values.get("value"):
            self._radio = self._radio or values["type"] == "radio"
            data = json.loads(unquote(values["value"]))
            self._group.options.append(
                WooOption(
                    wp_id=int(data["id"]),
                    name=html.unescape(str(data["name"])).strip(),
                    price=Decimal(str(data.get("price_float") or 0)).quantize(Decimal("0.01")),
                    is_default="checked_by_default" in (values.get("class") or ""),
                )
            )

    def handle_data(self, data: str) -> None:
        if self._in_title and self._group is not None:
            self._group.title += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "a":
            self._in_title = False
        elif tag == "li" and self._group is not None:  # groups contain no other <li>
            self._finish_group()

    def close(self) -> None:
        super().close()
        if self._group is not None:
            self._finish_group()

    def _finish_group(self) -> None:
        group = self._group
        group.title = " ".join(group.title.split())
        count = max(len(group.options), 1)
        if self._radio:
            group.max_choices = 1
            group.min_choices = 1 if self._required else 0
        else:
            group.max_choices = min(self._max or count, count)
            group.min_choices = min(self._min, group.max_choices) if self._required else 0
        self._group = None


def _int(value: str | None) -> int:
    try:
        return int((value or "").strip())
    except ValueError:
        return 0


def parse_option_groups(page_html: str) -> list[WooGroup]:
    parser = _OptionGroupParser()
    parser.feed(page_html)
    parser.close()
    return parser.groups


def customer_group_name(title: str) -> str:
    """
    'Επιλέξτε μέγεθος' -> 'Μέγεθος': the popup already says what is required.
    A title with no words left ('Επιλέξτε .') becomes 'Έξτρα'.
    """
    name = re.sub(r"^(Επιλέξτε|Επιλογή|Choose|Select)\s*", "", title, flags=re.IGNORECASE)
    name = name.strip().rstrip(".:").strip()
    if not any(char.isalpha() for char in name):
        return "Έξτρα"
    return name[:1].upper() + name[1:]
