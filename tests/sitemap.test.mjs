import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'

const assets = new URL('../public/', import.meta.url)
const read = file => readFileSync(new URL(file, assets), 'utf8')

test('robots.txt advertises the cross-site sitemap', () => {
  assert.match(read('robots.txt'), /^Sitemap: https:\/\/tokens4humanity\.com\/sitemap\.xml$/im)
})

test('the sitemap includes each public page and project site once', () => {
  const xml = read('sitemap.xml')
  const locations = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1])
  assert.equal(new Set(locations).size, locations.length)
  const expected = new Set(['https://geo.tokens4humanity.com/', 'https://babel.tokens4humanity.com/'])
  for (const file of readdirSync(assets).filter(name => name.endsWith('.html'))) {
    const html = read(file)
    if (/<meta[^>]+name="robots"[^>]+noindex/i.test(html)) continue
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    assert.ok(canonical, 'Missing canonical link in '+file)
    expected.add(canonical)
  }
  assert.deepEqual(new Set(locations), expected)
})
