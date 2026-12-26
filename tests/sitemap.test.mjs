import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'

const assets = new URL('../public/', import.meta.url)
const read = file => readFileSync(new URL(file, assets), 'utf8')

test('robots.txt advertises the cross-site sitemap', () => {
  assert.match(read('robots.txt'), /^Sitemap: https:\/\/tokens4humanity\.com\/sitemap\.xml$/im)
})

function locations(file, root, entry) {
  const xml = read(file)
  assert.ok(xml.includes('<'+root+' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
  assert.ok(xml.trimEnd().endsWith('</'+root+'>'))
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1])
  assert.equal(new Set(urls).size, urls.length)
  assert.equal(xml.split('<'+entry+'>').length - 1, urls.length)
  return new Set(urls)
}

test('the index delegates to the main site and all live project sitemaps', () => {
  assert.deepEqual(locations('sitemap.xml', 'sitemapindex', 'sitemap'), new Set([
    'https://tokens4humanity.com/sitemap-main.xml',
    'https://geo.tokens4humanity.com/sitemap.xml',
    'https://babel.tokens4humanity.com/sitemap.xml',
    'https://taxdaq.tokens4humanity.com/sitemap.xml'
  ]))
})

test('the main sitemap includes each indexable page on the primary domain once', () => {
  const expected = new Set()
  for (const file of readdirSync(assets).filter(name => name.endsWith('.html'))) {
    const html = read(file)
    if (/<meta[^>]+name="robots"[^>]+noindex/i.test(html)) continue
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    assert.ok(canonical, 'Missing canonical link in '+file)
    expected.add(canonical)
  }
  assert.deepEqual(locations('sitemap-main.xml', 'urlset', 'url'), expected)
})
