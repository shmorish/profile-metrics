# profile-metrics

[English](README.md) | **日本語**

GitHub プロフィールの統計を SVG 画像にする GitHub Action です。

<img src="https://raw.githubusercontent.com/shmorish/shmorish/main/assets/terminal.svg" width="100%" alt="terminal.svg の例" />

## 使い方

プロフィールリポジトリ（`<ログイン名>/<ログイン名>`）に `.github/workflows/metrics.yml` を追加します:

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
          user: <ログイン名>

      - name: Commit terminal.svg
        run: |
          mkdir -p assets && cp terminal.svg assets/terminal.svg
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add assets/terminal.svg
          git diff --cached --quiet || { git commit -m "chore: update terminal.svg"; git push; }
```

README に画像を表示します:

```md
<img src="assets/terminal.svg" width="100%" />
```

ワークスペースには `terminal.svg`（ターミナル風）と `metrics.svg`（カード）の 2 つが
出力されます。使うほうをコミットしてください。

## 入力

| 入力 | デフォルト | 説明 |
|---|---|---|
| `token` | **必須** | GitHub トークン |
| `user` | **必須** | 対象の GitHub ログイン名 |
| `terminal` | `profile,activity \| repositories,languages` | `terminal.svg` に表示するブロック |
| `order` | `header,activity \| repositories,languages` | `metrics.svg` に表示するセクション |
| `activity` | `commits,reviews,prs,issues,comments` | Activity に表示する行 |
| `languages` | `bytes` | 言語の集計方法。`bytes` または `commits` |
| `languages-exclude` | | 除外する言語。例: `CSS,HTML`（大文字小文字の区別なし） |
| `terminal-output` | `terminal.svg` | ターミナル画像の出力先 |
| `output` | `metrics.svg` | カードの出力先 |

- `terminal` と `order` では、`,` で順序を指定し、`|` で左右に分割します。書かなかった項目は
  表示されません。
- `languages: commits` は、自分のコミット数をリポジトリの主言語ごとに集計します。大きな
  リポジトリ 1 つに比率が偏るのを防げます。

## プライベートリポジトリも集計する

標準の `GITHUB_TOKEN` で取得できるのは公開データだけです。プライベートの分も集計するには、
`repo` と `read:user` を付けた
[Personal Access Token (classic)](https://github.com/settings/tokens/new?scopes=repo,read:user&description=profile-metrics)
を作成し、`METRICS_TOKEN` という名前でリポジトリの Secrets に登録してください。

プライベートリポジトリの名前は表示されませんが、集計した数字は公開される画像に含まれます。

## 開発

```bash
npm install
GITHUB_TOKEN=$(gh auth token) METRICS_USER=<ログイン名> npm start
```

`src/` を変更したら `npm run build` を実行し、`dist/` もコミットしてください。

## ライセンス

[MIT](LICENSE)。[Ishi-eenn/profile-metrics](https://github.com/Ishi-eenn/profile-metrics) の fork です。
