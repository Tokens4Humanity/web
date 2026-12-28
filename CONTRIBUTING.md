# Contributing to the Tokens4Humanity website

See the [local preview instructions](README.md#preview-and-contribute). Run `node --test` with Node.js 22 or newer. For a new public HTML page under `public/`, add a self-canonical URL and include it once in [sitemap.xml](public/sitemap.xml). Use clean paths such as `/donate`. Check internal links and the first HTML response. Keep redirects, noindex pages, fragments, filters and other domains out of this sitemap.

## Open a pull request

Fork the repository, create a branch from `main`, commit one focused change and open a pull request back to `main`. Give it a short title describing the change. No prefix, issue number or model name is required in the title.

1. **Summary of changes** — Explain what changed and why. In the description, use `Refs #123` for a related issue or paste the discussion URL. Use `Closes #123` only if merging resolves it. Write `None` if there is no related thread.
2. **Scope of work** — Name the affected pages, data or behavior, what you left out and the primary AI model and version used (`None` for no AI, `Unknown` if unavailable). Explain its role and what you verified yourself.
3. **Verifications and paths** — Give exact URLs or file paths, steps, commands, expected and observed results, and gaps. Attach desktop and mobile screenshots for UI changes or an exported image for other visual results. No image is needed for nonvisual work.
4. **Findings** — Report results, limits and unsuccessful tests. If several attempts ruled out an approach, consider linking a short [experiment record](https://github.com/Tokens4Humanity/.github/blob/main/llm-thought-process.md) in `docs/experiments/<short-topic>/llm-thought-process.md`. Include evidence and what to avoid. Omit private reasoning, raw chats and secrets.

For AI-assisted work we currently recommend **Opus 5.6** or **GPT 6.3 Astra** as the primary model to coordinate the work. Other tools and contributions without AI are welcome.

Use English for original documentation and code comments. Preserve translations, quotations, source data and proper names. PR checks flag likely non-English prose, broken relative Markdown links and whitespace problems.

Leave `Public credit` in the description for homepage credit. To opt out, replace it with `- [x] Keep me off the Tokens4Humanity homepage.` on its own line. Your GitHub activity stays public.

See the [community guide](https://github.com/Tokens4Humanity/.github/blob/main/CONTRIBUTING.md) for shared research and search guidelines.
