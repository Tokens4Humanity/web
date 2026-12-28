import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'

const assets = new URL('../public/', import.meta.url)
const read = file => readFileSync(new URL(file, assets), 'utf8')
const origin = 'https://tokens4humanity.com'

test('robots.txt advertises only the main site sitemap', () => {
  assert.deepEqual(read('robots.txt').match(/^Sitemap:.*$/gim), ['Sitemap: ' + origin + '/sitemap.xml'])
})

test('the site publishes one sitemap with a direct list of URLs', () => {
  assert.deepEqual(readdirSync(assets).filter(name => /^sitemap.*\.xml$/i.test(name)), ['sitemap.xml'])
  const xml = read('sitemap.xml')
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
  assert.ok(xml.trimEnd().endsWith('</urlset>'))
  assert.doesNotMatch(xml, /<sitemap/i)
})

function canonicalFor(file, html) {
  const head = html.split(/<\/head>/i)[0].replace(/<!--[\s\S]*?-->/g, '')
  if (/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*\b(?:noindex|none)\b/i.test(head) ||
      /<meta\b[^>]*http-equiv=["']refresh["']/i.test(head)) return null
  const links = [...head.matchAll(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*\bhref=["']([^"']+)["']/gi)]
  assert.equal(links.length, 1, 'Expected one canonical link in ' + file)
  const path = '/' + file.replaceAll('\\', '/').replace(/(^|\/)index\.html$/i, '$1').replace(/\.html$/i, '')
  const expected = new URL(path, origin).href
  assert.equal(links[0][1], expected, 'Incorrect canonical in ' + file)
  return expected
}

test('nested files, directory indexes and noindex pages follow asset routing', () => {
  const link = path => '<link href="' + origin + path + '" rel="canonical">'
  assert.equal(canonicalFor('lab/plot.html', link('/lab/plot')), origin + '/lab/plot')
  assert.equal(canonicalFor('lab/index.html', link('/lab/')), origin + '/lab/')
  assert.equal(canonicalFor('draft.html', '<meta content="noindex" name="robots">'), null)
  assert.throws(() => canonicalFor('lab/new.html', link('/')), /Incorrect canonical/)
})

test('the main sitemap includes each indexable page on the primary domain once', () => {
  const expected = []
  for (const file of readdirSync(assets, {recursive: true}).filter(name => /\.html?$/i.test(name))) {
    const canonical = canonicalFor(file, read(file))
    if (canonical) expected.push(canonical)
  }
  const xml = read('sitemap.xml')
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1])
  assert.equal(xml.split('<url>').length - 1, urls.length)
  assert.equal(new Set(urls).size, urls.length, 'Duplicate sitemap entry')
  assert.deepEqual(urls.sort(), expected.sort())
})
