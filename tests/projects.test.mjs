import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const assets = new URL('../public/', import.meta.url)
const html = readFileSync(new URL('index.html', assets), 'utf8')
const projects = html.split('<section id="projects"')[1].split('</section>')[0]

test('all projects have static links and local artwork before carousel setup', () => {
  const cards = projects.split('<div class="project" id="').slice(1)
  const ids = new Set()
  for (const card of cards) {
    const id = card.split('"')[0]
    assert.ok(!ids.has(id), 'Duplicate project ' + id)
    ids.add(id)
    assert.ok(card.includes('href="https://github.com/Tokens4Humanity/' + id + '"'))
    assert.match(card, /class="explore" href="https:\/\//)
    if (id === 'project-giza') assert.ok(card.includes('class="explore" href="https://giza.ac/"'))
    const image = card.match(/class="drawing" src="([^"]+)"/)[1]
    assert.equal(readFileSync(new URL(image, assets)).toString('ascii', 8, 12), 'WEBP')
  }
  for (const id of ['project-giza', 'geowatch', 'livewar', 'taxdaq', 'babel', 'via-appia', 'byproduct', 'pricecast']) {
    assert.ok(ids.has(id), 'Missing project ' + id)
  }
})

test('the last column links to the carton breakdown and grocery forecast', () => {
  const cards = projects.split('<div class="project" id="').slice(-2)
  assert.ok(cards[0].startsWith('byproduct"'))
  assert.ok(cards[0].includes('class="explore" href="https://byproduct.io/check/carton"'))
  assert.ok(cards[1].startsWith('pricecast"'))
  assert.ok(cards[1].includes('class="explore" href="https://github.com/Tokens4Humanity/pricecast#five-foods-in-são-paulo-brazil"'))
})
