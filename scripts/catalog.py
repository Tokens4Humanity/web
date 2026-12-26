"""Validate the public sitemap and export its page URLs as CSV on stdout."""
import csv
import sys
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

HOST = "tokens4humanity.com"
SITEMAP = f"https://{HOST}/sitemap.xml"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
MAX_BYTES = 50 * 1024 * 1024


def locations(address):
    request = Request(address, headers={
        "User-Agent": "Tokens4Humanity-SitemapCheck/1.0 (+https://github.com/Tokens4Humanity/web)",
        "Accept": "application/xml",
    })
    with urlopen(request, timeout=30) as response:
        if response.status != 200 or response.geturl() != address:
            raise ValueError(f"Check sitemap response for {address}")
        data = response.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError(f"Oversized sitemap at {address}")
    tree = ET.fromstring(data)
    if tree.tag != NS + "urlset" or not 1 <= len(tree) <= 50000:
        raise ValueError(f"Expected a populated urlset at {address}")
    for child in tree:
        url = child.findtext(NS + "loc", "").strip()
        parts = urlsplit(url)
        if (child.tag != NS + "url" or parts.scheme != "https" or parts.fragment
                or parts.username or parts.password or parts.port
                or parts.netloc != HOST):
            raise ValueError(f"Invalid entry in {address}: {url}")
        yield url


def catalog():
    pages = set()
    for url in locations(SITEMAP):
        if url in pages:
            raise ValueError(f"Duplicate URL in {SITEMAP}: {url}")
        pages.add(url)
        yield HOST, urlsplit(url).path.strip("/").split("/")[0] or "/", url
    print(f"Total: {len(pages):,}", file=sys.stderr)


if __name__ == "__main__":
    rows = list(catalog())
    writer = csv.writer(sys.stdout)
    writer.writerow(["Site", "Section", "URL"])
    writer.writerows(rows)
