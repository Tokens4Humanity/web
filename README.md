# Tokens4Humanity

The [homepage](https://tokens4humanity.com) introduces our open projects, highlights contributors and connects each research question to its [GitHub discussion](https://github.com/orgs/Tokens4Humanity/discussions/categories/ideas).

[![The Tokens4Humanity manifesto, with a satellite over Giza and the Nile](docs/homepage.png)](https://tokens4humanity.com/)

## Preview and contribute

Run `python3 -m http.server 5198 --bind 127.0.0.1 --directory public` and open [the local homepage](http://127.0.0.1:5198/). No build step is needed. The local page reads the same public contributor feed as production.

- Edit the manifesto and discussion links in [public/index.html](public/index.html).
- Adjust layout and typography in [public/style.css](public/style.css).
- Update navigation and credit rendering in [public/page.js](public/page.js).

Read the [contribution guidelines](https://github.com/Tokens4Humanity/.github/blob/main/CONTRIBUTING.md). Check mobile and desktop, run `node --test` on Node.js 22 or newer and open a pull request against `main`. **For visible changes to the website, you must attach desktop and mobile screenshots of the result to the PR description.** Changes with no visual output need no image.

## Search indexing

Submit [the global sitemap index](https://tokens4humanity.com/sitemap.xml) under the verified `tokens4humanity.com` Domain property in Google Search Console. [Google’s cross-site submission instructions](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap#cross-submit) cover ownership requirements. The root [robots.txt](public/robots.txt) advertises the same URL.

- Add main site pages to [sitemap-main.xml](public/sitemap-main.xml). Use the canonical HTTPS URL for each public page.
- [Geowatch](https://geo.tokens4humanity.com/sitemap.xml), [Babel](https://babel.tokens4humanity.com/sitemap.xml) and [TAXDAQ](https://taxdaq.tokens4humanity.com/sitemap.xml) generate their own page lists. New project pages appear through the index as soon as the project publishes its updated sitemap. No homepage deployment is needed for those additions.
- For a new subdomain, add its page sitemap to [the index](public/sitemap.xml) and [the test](tests/sitemap.test.mjs). If it has multiple sitemaps, link each page list directly. Google does not support nested indexes. Leave out aliases, redirects, app fragments and API routes.

Run `node --test` before deployment. After deployment, run `python3 scripts/catalog.py > /tmp/tokens4humanity-pages.csv` to validate the public XML files, count unique URLs by site and export the current catalog. This checks sitemap entries, not the indexing status of individual pages.

## Contributor highlights

GitHub sends signed pull request events to `https://tokens4humanity.com/api/contributors/github`. A merge into `main` updates the feed directly. The Worker uses the existing display name or GitHub handle and a cleaned-up PR title until the next scan. Visible pages check every minute and on return to the tab. Browser caching lasts 15 seconds.

For a new project, append `/<repository ID>` to the webhook URL and store a unique secret as `CONTRIBUTOR_WEBHOOK_SECRET_<repository ID>` in the Worker. Babel uses `/api/contributors/github/1511611238`. Configure the matching GitHub repository webhook for pull requests only, with JSON and TLS verification. The original URL uses `CONTRIBUTOR_WEBHOOK_SECRET` for existing projects. Keep webhook secrets separate from the sync key. Run a full scan before enabling the first webhook to initialize historical opt-outs.

[Refresh contributor highlights](https://github.com/Tokens4Humanity/web/actions/workflows/contributors.yml) is scheduled at 17 and 47 minutes past each hour UTC. It reconciles missed events and includes new projects even without a webhook. Maintainers can run it on demand from Actions. Check the timestamp in the [public feed](https://tokens4humanity.com/api/contributors) after a run. Changes to the feed require no deployment.

The [collector](worker/collect.mjs) discovers public, non-fork organization repositories other than this website. It scans all pages of pull requests merged into `main`, excluding bots and Igor, who already has a byline. Each author appears once by GitHub ID. Their latest merged PR across projects determines the link, summary and position, newest merge first. Direct commits, coauthors without their own merged PR and closed unmerged requests do not qualify. Each carousel page shows up to four people, in a single column on phones and a two-column grid on wider screens. Visitors can swipe or use the arrow buttons or keyboard when more people are available.

The job uses the temporary read-only GitHub token. The [Worker](worker/index.mjs) keeps opted-out IDs private and discards webhook bodies after processing. It uses editorial summaries when available, reuses generated summaries for unchanged commits and asks Workers AI for a short plain-language summary of new work. It attempts at most 12 generations per run. A local text cleanup covers overflow and temporary errors, with another attempt on the next run. The Worker replaces a Cloudflare D1 snapshot after a successful scan. A failed scan leaves the previous snapshot available. Repository credit links remain accessible when the API is unavailable.

Homepage credit is automatic. To opt out across all projects, add `- [x] Keep me off the Tokens4Humanity homepage.` on its own line in the description of a merged PR. Maintainers can also set `hidden` or `display_name` in the D1 table `credit_preferences` by numeric GitHub ID. Store an edited sentence in `summaries` by full merge commit SHA to correct a highlight. Rerun the workflow after edits. Keep private details out of public requests.

## Deployment

Deployments are manual. The Worker serves the static files in `public/` and the contributor API. Copy `wrangler.jsonc` to the ignored `wrangler.production.jsonc` and replace the placeholder with the ID of the existing `tokens4humanity-web` D1 database. Keep the same random `CONTRIBUTOR_SYNC_KEY` in the Worker and GitHub Actions secret stores. Never put it in a file or a commit. Use the Cloudflare account that owns the domain.

```sh
wrangler deploy --dry-run --config wrangler.production.jsonc
wrangler d1 migrations apply DB --remote --config wrangler.production.jsonc
wrangler deploy --config wrangler.production.jsonc
```

## Assets

The wordmark and globe are Tokens4Humanity brand assets. The portrait, Nile scene and four project illustrations were created for this manifesto. The GitHub and X icons come from [Simple Icons](https://simpleicons.org/). License files for DM Sans, Newsreader and Source Serif 4 are included alongside the fonts in `public/`.
