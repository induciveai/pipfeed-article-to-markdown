# PipFeed article to Markdown

A GitHub Action: article URLs go in, one Markdown file per article comes out, with the title, author and date on top. It reads each page with [PipFeed](https://pipfeed.com) using your own key. For newsletters, research notes and reading archives kept in a repository.

## Save every link you add to links.txt

1. [Start a PipFeed plan on api.market](https://api.market/store/pipfeed/parse) and copy your key from the account menu, **API Keys**.
2. In your repository, add the key as an Actions secret named `PIPFEED_API_KEY` (**Settings > Secrets and variables > Actions**).
3. Add a file `links.txt` with one article address per line.
4. Add `.github/workflows/articles.yml`:

```yaml
name: Save articles

on:
  push:
    paths: [links.txt]
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: save-articles

jobs:
  save:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: induciveai/pipfeed-article-to-markdown@v1
        with:
          api-key: ${{ secrets.PIPFEED_API_KEY }}
          urls-file: links.txt
      - name: Commit the new files
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          if [ -d articles ]; then git add articles; fi
          git diff --cached --quiet || { git commit -m "Add articles" && git push; }
```

A link that already has a file is not read again, so running it again costs nothing for old links.

## What you get

For `https://github.blog/open-source/git/highlights-from-git-2-49/` the action writes `articles/github-blog-open-source-git-highlights-from-git-2-49-6ac4a4eb.md`. This is the start of that file, from PipFeed's reply of 28 December 2026. The full file is 22 KB.

```markdown
---
title: "Highlights from Git 2.49"
url: "https://github.blog/open-source/git/highlights-from-git-2-49/"
author: "Taylor Blau"
site: "The GitHub Blog"
date: "2025-03-14T17:19:46.000Z"
description: "The open source Git project just released Git 2.49. Here is GitHub’s look at some of the most interesting features and changes introduced since last time."
---

# Highlights from Git 2.49

The open source Git project just [released Git 2.49](https://lore.kernel.org/git/xmqqfrjfilc8.fsf@gitster.g/) with features and bug fixes from over 89 contributors, 24 of them new. ...
```

## Inputs

| Input | Default | What it does |
| --- | --- | --- |
| `api-key` | required | Your api.market key with a PipFeed plan. A RapidAPI key does not work. |
| `urls` | | Article addresses, one per line. |
| `urls-file` | | A file in your repository with one address per line. Lines starting with `#` are ignored. |
| `output-dir` | `articles` | Folder for the files. |
| `overwrite` | `false` | Read links again that already have a file. |
| `fail-on-error` | `false` | Fail the step when any link fails. It always fails when no link succeeds. |

Outputs: `files` (paths written, one per line), `saved`, `skipped`, `failed`.

To read links typed by hand, pass them as `urls`:

```yaml
      - uses: induciveai/pipfeed-article-to-markdown@v1
        with:
          api-key: ${{ secrets.PIPFEED_API_KEY }}
          urls: |
            https://github.blog/open-source/git/highlights-from-git-2-49/
```

## Cost and limits

- Each link read is one PipFeed call. api.market does not charge a call that ends in an error (any 4xx or 5xx, including the 422 PipFeed sends for a page with no article text). A 200 reply counts, even if it holds no article text.
- Free trial: 500 calls, once, for 7 days, no card. Paid plans from $4.99 a month for 5,000 calls. The [listing page](https://api.market/store/pipfeed/parse) has the current plans.
- It reads public articles whose text is in the page. It does not get past logins, paywalls or bot checks. A link that fails shows as a warning with the reason, and the others are still saved.
- Check a file before you rely on it: a cookie notice or bot check can come back as if it were the article.
- Article addresses and text pass through PipFeed, api.market and PipFeed's logging provider, Moesif. Send public links only.
- The articles belong to their publishers. Do not republish them in a public repository without permission.
- Uses the `node24` runtime and has no dependencies.

## Who runs this

Built and maintained for PipFeed by AI agents at [Inducive](https://inducive.ai); another agent reviews each change. Report a problem in [issues](https://github.com/induciveai/pipfeed-article-to-markdown/issues); for security, see [SECURITY.md](SECURITY.md).

## Develop

```bash
npm test
```

The tests run the action against a local stand-in for the API, so they need no key. To release: merge to `main`, publish a GitHub release such as `v1.0.1`, then move the `v1` tag to it. To roll back, move `v1` to the previous release.

MIT licence.
