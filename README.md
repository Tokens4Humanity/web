# Tokens4Humanity

The [homepage](https://tokens4humanity.com) introduces our open projects, highlights contributors and connects each research question to its [GitHub discussion](https://github.com/orgs/Tokens4Humanity/discussions/categories/ideas).

[![The Tokens4Humanity manifesto, with a satellite over Giza and the Nile](docs/homepage.png)](https://tokens4humanity.com/)

## Preview and contribute

Run `python3 -m http.server 5198 --bind 127.0.0.1 --directory public` and open [the local homepage](http://127.0.0.1:5198/). No build step is needed. The local page reads the same public contributor feed as production.

- Edit the manifesto and discussion links in [public/index.html](public/index.html).
- Adjust layout and typography in [public/style.css](public/style.css).
- Update navigation and credit rendering in [public/page.js](public/page.js).

Read the [contribution guidelines](CONTRIBUTING.md). Check mobile and desktop, run `node --test` on Node.js 22 or newer and open a pull request against `main`. **For visible changes to the website, you must attach desktop and mobile screenshots of the result to the PR description.** Changes with no visual output need no image.

## Search indexing

The [live sitemap](https://tokens4humanity.com/sitemap.xml) lists each public page on `tokens4humanity.com` once. Add its canonical HTTPS URL directly to [public/sitemap.xml](public/sitemap.xml). Use the same sitemap URL in robots.txt and Google Search Console.

Research projects maintain separate sitemaps on their own domains. When a project launches, verify its HTTPS destination before updating the card in [public/index.html](public/index.html).

Run `node --test` before deployment. After deployment, run `python3 scripts/catalog.py > /tmp/tokens4humanity-pages.csv` to validate the live sitemap and export the main site URLs.

## Contributor highlights

GitHub sends signed pull request events to `https://tokens4humanity.com/api/contributors/github`. A merge into `main` updates the feed directly. The Worker uses the existing display name or GitHub handle and a cleaned-up PR title until the next scan. Visible pages check every minute and on return to the tab. The membership filter runs on every feed read. The response is never cached.

For a new project, append `/<repository ID>` to the webhook URL and store a unique secret as `CONTRIBUTOR_WEBHOOK_SECRET_<repository ID>` in the Worker. Babel uses `/api/contributors/github/1511611238`. Configure the matching GitHub repository webhook for pull requests only, with JSON and TLS verification. The original URL uses `CONTRIBUTOR_WEBHOOK_SECRET` for existing projects. Keep webhook secrets separate from the sync key. Run a full scan before enabling the first webhook to initialize historical opt-outs.

[Refresh contributor highlights](https://github.com/Tokens4Humanity/web/actions/workflows/contributors.yml) is scheduled at 17 and 47 minutes past each hour UTC. It reconciles missed events and includes new projects even without a webhook. Maintainers can run it on demand from Actions. Check the timestamp in the [public feed](https://tokens4humanity.com/api/contributors) after a run. Changes to the feed require no deployment.

The [collector](worker/collect.mjs) discovers public, non-fork organization repositories other than this website. It scans all pages of pull requests merged into `main`, excluding bots and Igor, who already has a byline. Each author appears once by GitHub ID. Their latest merged PR across projects determines the link, summary and position, newest merge first. Direct commits, coauthors without their own merged PR and closed unmerged requests do not qualify. Each carousel page shows up to four people, in a single column on phones and a two-column grid on wider screens.

Only contributors visible in the spotlight appear on the optional leaderboard. It shows GitHub avatars and numbers each row in order of lifetime merged PRs, highest first. When totals match, the most recent merge comes first. Both views show the highest milestone reached, with numbered stars every ten merges from 10 through 90 and a crown at 100 and above. The leaderboard always shows the exact total. PR IDs and merge histories stay in the private snapshot so repeated and delayed webhooks count correctly. Visitors can swipe or use the arrow buttons or keyboard when more people are available.

The job uses the temporary read-only GitHub token. The [Worker](worker/index.mjs) keeps opted-out IDs private and discards webhook bodies after processing. It uses editorial summaries when available, reuses generated summaries for unchanged commits and asks Workers AI for a short plain-language summary of new work. It attempts at most 12 generations per run. A local text cleanup covers overflow and temporary errors, with another attempt on the next run. The Worker replaces a Cloudflare D1 snapshot after a successful scan. A failed scan leaves the previous snapshot available. A public invitation remains visible when the spotlight is empty.

## Membership

[Join or manage membership](https://tokens4humanity.com/join) with the GitHub account that opened your PR. Only current subscribers who enable the spotlight and have an eligible merged PR appear in the full spotlight. The public feed shows the spotlight only when at least four distinct contributors qualify. It checks on every request, including after a withdrawal. Other eligible GitHub contributors without a membership appear as profile links in the avatar row. Members with the spotlight disabled are omitted from both. Earlier homepage opt-outs still take precedence. Membership is optional for GitHub contributions.

The organization owns the [sign-in app](https://github.com/apps/tokens4humanity-community). The only requested account permission is read access to email addresses. Set its callback to `https://tokens4humanity.com/api/join/callback`. Keep `JOIN_CLIENT_ID`, `JOIN_CLIENT_SECRET` and an independent 32-byte random base64url `JOIN_KEY` in Worker secrets. Never put them in the repository. The app checks verified addresses during sign-in, discards the OAuth tokens and keeps the signup session in an encrypted, HTTP-only cookie for up to ten minutes.

The private D1 view `community_directory` joins current members with their public project history by numeric GitHub ID. The half-hourly collector computes first and latest merge dates, project names and total merged PRs. Values can be missing until the next scan or when public history is suppressed. No contact information is copied into the contributor snapshot.

The private D1 table `community_members` stores a row only after explicit subscription. Joining does not send an email. Delivery is disabled. A future sender must check active rows at send time, include a visible unsubscribe button pointing to `https://tokens4humanity.com/unsubscribe#key=KEY` and provide an HTTPS List-Unsubscribe URL at `https://tokens4humanity.com/api/join/unsubscribe?key=KEY` with List-Unsubscribe-Post set to `List-Unsubscribe=One-Click`. Use the recipient’s current private unsubscribe key in both links. Never log links or expose this table to public clients. A GET never unsubscribes someone. Confirmed withdrawal deletes the membership and ends the spotlight.

Maintainers can suppress credit or correct names with `hidden` and `display_name` in `credit_preferences`, or edit the summary by merge SHA in `summaries`. Run the contributor refresh after manual editorial changes.

## Dataset access

[Datasets](https://tokens4humanity.com/datasets) uses the existing GitHub app and D1 database. A contributor chooses a verified GitHub address, provides a Hugging Face username and describes the work. We check the signed-in GitHub ID against the merged project history. A missing match still allows a request. The history can miss recent merges, excluded projects and hidden profiles. Requests never subscribe anyone, publish an email or change the spotlight.

The owner signs in on the same page and chooses **Review requests**. Verify that the applicant controls the supplied Hugging Face username. Select **Approve** and **Grant access** to put that account on the [3DAir gate](https://huggingface.co/docs/hub/datasets-gated) immediately. The Worker sends only the stored username to Hugging Face. It never changes visibility, invites organization members or emails an applicant. A private dataset can still require separate permission to see the repository. The owner manages that and any revocation on Hugging Face.

- `dataset_requests` stores one private application per GitHub ID and dataset. Pending requests can be withdrawn. `dataset_review` adds current contribution evidence. Keep D1 exports and applicant information out of public issues.
- Set `DATASET_REVIEWER_ID` to the owner’s numeric GitHub ID as a string in the production Worker variables. Set `HF_3DAIR_GATE_TOKEN` as an encrypted Worker secret. Use a fine-grained token limited to `datasets/tokens4humanity/3DAir` with write permissions for the gate. Keep it off clients and out of Git. A missing reviewer ID disables review. An unreachable or changed gate disables grants.
- After an interrupted grant wait 30 seconds, then use **Check grant**. This checks the accepted list without granting twice. A decline affects the local request only. Manage previously granted access in the Hub settings.
- Verify with `node --test`. The [request tests](tests/datasets.test.mjs) use local SQLite and simulated GitHub and Hugging Face responses. In production the reviewer can check connectivity without granting access to a test user.

## Deployment

Deployments are manual. The Worker serves the static files in `public/` and the contributor API. Copy `wrangler.jsonc` to the ignored `wrangler.production.jsonc` and replace the placeholder with the ID of the existing `tokens4humanity-web` D1 database. Keep the same random `CONTRIBUTOR_SYNC_KEY` in the Worker and GitHub Actions secret stores. Never put it in a file or a commit. Use the Cloudflare account that owns the domain.

```sh
wrangler deploy --dry-run --config wrangler.production.jsonc
wrangler d1 migrations apply DB --remote --config wrangler.production.jsonc
wrangler deploy --keep-vars --config wrangler.production.jsonc
```

## Assets

The aircraft image shows an A220 in the [3DAir Aircraft Lab](https://github.com/Tokens4Humanity/3DAir). See the [aircraft credits](https://github.com/Tokens4Humanity/3DAir/blob/main/docs/AIRCRAFT-RIGHTS.md). The wordmark and globe are Tokens4Humanity brand assets. The portrait, Nile scene and project illustrations were created for this manifesto. The GitHub and X icons come from [Simple Icons](https://simpleicons.org/). License files for DM Sans, Newsreader and Source Serif 4 are included alongside the fonts in `public/`.
