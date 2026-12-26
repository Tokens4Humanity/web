import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'

const assets = new URL('../public/', import.meta.url)
const read = file => readFileSync(new URL(file, assets), 'utf8')

test('robots.txt advertises only the main site sitemap', () => {
  assert.deepEqual(read('robots.txt').match(/^Sitemap:.*$/gim), ['Sitemap: https://tokens4humanity.com/sitemap.xml'])
})

test('the site publishes one sitemap with a direct list of URLs', () => {
  assert.deepEqual(readdirSync(assets).filter(name => /^sitemap.*\.xml$/i.test(name)), ['sitemap.xml'])
  const xml = read('sitemap.xml')
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
  assert.ok(xml.trimEnd().endsWith('</urlset>'))
  assert.doesNotMatch(xml, /<sitemap/i)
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
  const xml = read('sitemap.xml')
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1])
  assert.equal(xml.split('<url>').length - 1, urls.length)
  assert.deepEqual(urls.sort(), [...expected].sort())
})
