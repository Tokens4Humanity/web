# Tokens4Humanity

The [Tokens4Humanity homepage](https://tokens4humanity.com) introduces the community, links to open research projects and explains how to contribute.

## Preview locally

The site is plain HTML, CSS and JavaScript. No build step or API key is needed.

```sh
python3 -m http.server 5198 --bind 127.0.0.1 --directory public
```

Open [the local homepage](http://127.0.0.1:5198/).

## Contribute

- Edit the manifesto, projects and contributor credits in [public/index.html](public/index.html).
- Adjust layout and typography in [public/style.css](public/style.css).
- Update section navigation in [public/page.js](public/page.js).

Read the [contribution guidelines](https://github.com/Tokens4Humanity/.github/blob/main/CONTRIBUTING.md). Check your change on a phone and a desktop, test section links and include screenshots for visible changes. Open a pull request against `main`.

## Deployment

Cloudflare serves the contents of `public/` at [tokens4humanity.com](https://tokens4humanity.com). Merging a pull request does not automatically deploy the site.

Maintainers can check the package locally with `wrangler deploy --dry-run`. To publish a reviewed revision, run `wrangler deploy` from the repository root while authenticated to the Cloudflare account that owns the domain. The [Worker configuration](wrangler.jsonc) targets only the root domain.

## Assets

The wordmark and globe are Tokens4Humanity brand assets. The portrait and Giza illustration were created for this manifesto. The GitHub and X icons come from [Simple Icons](https://simpleicons.org/). License files for DM Sans, Newsreader and Source Serif 4 are included alongside the fonts in `public/`.
