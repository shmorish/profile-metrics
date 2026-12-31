# profile-metrics

**English** | [日本語](README.ja.md)

A GitHub Action that renders your GitHub profile stats as SVG.

<img src="https://raw.githubusercontent.com/shmorish/shmorish/main/assets/terminal.svg" width="100%" alt="Example of terminal.svg" />

## Usage

Add `.github/workflows/metrics.yml` to your profile repository (`<your-login>/<your-login>`):

```yaml
name: Metrics

on:
  schedule: [{ cron: "0 0 * * *" }]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7.0.1

      - uses: shmorish/profile-metrics@v1.1.0
        with:
          token: ${{ secrets.METRICS_TOKEN || secrets.GITHUB_TOKEN }}
          user: <your-login>

      - name: Commit terminal.svg
        run: |
          mkdir -p assets && cp terminal.svg assets/terminal.svg
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add assets/terminal.svg
          git diff --cached --quiet || { git commit -m "chore: update terminal.svg"; git push; }
```

Then show the image in your README:

```md
<img src="assets/terminal.svg" width="100%" />
```

The action writes two files to the workspace: `terminal.svg` (terminal window) and
`metrics.svg` (card). Commit whichever you want to use.

## Inputs

| Input | Default | Description |
|---|---|---|
| `token` | **required** | GitHub token |
| `user` | **required** | GitHub login to render |
| `terminal` | `profile,activity \| repositories,languages` | Blocks in `terminal.svg` |
| `order` | `header,activity \| repositories,languages` | Sections in `metrics.svg` |
| `activity` | `commits,reviews,prs,issues,comments` | Activity rows |
| `languages` | `bytes` | Language weighting: `bytes` or `commits` |
| `languages-exclude` | | Languages to leave out, e.g. `CSS,HTML` (case-insensitive) |
| `terminal-output` | `terminal.svg` | Path of the terminal image |
| `output` | `metrics.svg` | Path of the card |

- In `terminal` and `order`, `,` sets the order and `|` splits into side-by-side panes.
  Leave out a name to hide it.
- `languages: commits` counts your commits by each repository's primary language, so a
  single large repository does not dominate the chart.

## Private contributions

The built-in `GITHUB_TOKEN` only sees public data. To count private contributions, create a
[personal access token (classic)](https://github.com/settings/tokens/new?scopes=repo,read:user&description=profile-metrics)
with `repo` and `read:user`, and save it as a repository secret named `METRICS_TOKEN`.

Private repository names are not shown, but their numbers appear in the public image.

## Development

```bash
npm install
GITHUB_TOKEN=$(gh auth token) METRICS_USER=<your-login> npm start
```

After changing `src/`, run `npm run build` and commit `dist/`.

## License

[MIT](LICENSE). Forked from [Ishi-eenn/profile-metrics](https://github.com/Ishi-eenn/profile-metrics).
