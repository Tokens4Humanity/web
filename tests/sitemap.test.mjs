import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'

const assets = new URL('../public/', import.meta.url)
const read = file => readFileSync(new URL(file, assets), 'utf8')

test('robots.txt advertises only the main site sitemap index', () => {
  assert.deepEqual(read('robots.txt').match(/^Sitemap:.*$/gim), ['Sitemap: https://tokens4humanity.com/sitemap.xml'])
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

test('the index lists only sitemap-main.xml', () => {
  assert.deepEqual(locations('sitemap.xml', 'sitemapindex', 'sitemap'), new Set([
    'https://tokens4humanity.com/sitemap-main.xml'
  ]))
})

test('the main sitemap includes each indexable page on the primary domain once', () => {
  const expected = new Set()
  for (const file of readdirSync(assets).filter(name => name.endsWith('.html'))) {
    const html = read(file)
    if (/<meta[^>]+name="robots"[^>]+noindex/i.test(html)) continue
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    assert.ok(canonical, 'Missing canonical link in '+file)
    assert.equal(new URL(canonical).origin, 'https://tokens4humanity.com')
    expected.add(canonical)
  }
  assert.deepEqual(locations('sitemap-main.xml', 'urlset', 'url'), expected)
})
