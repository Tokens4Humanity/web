import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const assets = new URL('../public/', import.meta.url)
const html = readFileSync(new URL('index.html', assets), 'utf8')
const projects = html.split('<section id="projects"')[1].split('</section>')[0]
const cards = projects.split('<div class="project" id="').slice(1)
const sites = {
  'project-giza': 'https://giza.ac/',
  livewar: 'https://livewar.org/',
  geowatch: 'https://geowatch.cc/',
  taxdaq: 'https://taxdaq.org/',
  babel: 'https://babel.ac/',
  'via-appia': null,
  byproduct: 'https://byproduct.io/',
  pricecast: null,
  '3dair': 'https://3dair.org/',
}

test('project cards open official sites or fall back to their own repositories', () => {
  assert.deepEqual(cards.slice(0, -1).map(card => card.split('"')[0]).sort(), Object.keys(sites).sort())
  for (const card of cards.slice(0, -1)) {
    const id = card.split('"')[0]
    const repo = 'https://github.com/Tokens4Humanity/' + (id === '3dair' ? '3DAir' : id)
    assert.ok(card.includes('class="explore" href="' + (sites[id] || repo) + '"'), id)
    assert.ok(card.includes('class="repo" href="' + repo + '"'), id)
    assert.equal(card.match(/<a /g).length, 2)
  }
})

test('the last column pairs experimental 3DAir with a link to community ideas', () => {
  assert.equal(cards.length % 2, 0)
  assert.ok(cards.at(-2).startsWith('3dair"'))
  assert.match(cards.at(-2), /class="project-tag">Experimental</)
  assert.equal(cards.at(-1).match(/<a /g).length, 1)
  assert.ok(cards.at(-1).includes('class="explore" href="https://github.com/orgs/Tokens4Humanity/discussions/categories/ideas"'))
})

test('every card has local artwork before carousel setup', () => {
  for (const card of cards) {
    const image = card.match(/class="drawing" src="([^"]+)"/)[1]
    assert.equal(readFileSync(new URL(image, assets)).toString('ascii', 8, 12), 'WEBP')
  }
})
