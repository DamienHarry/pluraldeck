# PluralDeck

**Six tests passed. None would catch the wrong Polish word.**

[Try PluralDeck](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#en) · [Compare the two screens](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#pickup-en) · [Compare versions](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#compare-en) · [中文](README.zh-CN.md) · [Single-file HTML](index.html)

PluralDeck finds the branches of ICU MessageFormat strings that your test inputs miss. Give it a screen, its translations and allowed inputs. It shows what would render, suggests a small set of cases and exports fixtures for UI tests. It runs locally in a browser or Node.js.

[![The six saved cases reach 32 of 33 options. Changing 12 books to 22 reaches Polish few in the locker message.](docs/locker.png)](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#en)

## Change one number

1. Open the demo. It starts with the [library project](examples/locker.json). Six cases cover every translated message key. They reach only 32 of the 33 possible selector options.
2. Select **Review all languages**. Moving case 02 from 12 to 22 books changes five visible strings and two branch paths. Case 03 still tests the old locker wording.
3. Select **Update case 02**. Check the new 33/33 score, then **Undo**. Pin cases 02 and 03. The minimum rises to seven. **Why 7 cases?** shows the lower bound.

The issue hides inside a selector. Both 12 and 22 are plural in English. In Polish, 12 takes `many` and 22 takes `few`. The original suite already tested 22 books **at the desk**. That did nothing for the plural nested inside the **locker** option.

The middle column gives the case count and how many original inputs survive.

| Plan | Cases (kept) | Hits |
| --- | ---: | ---: |
| Saved | 6 (6) | 32/33 |
| Keep all | 7 (6) | 33/33 |
| Compact | 6 (5) | 33/33 |
| Pins 02 & 03 | 7 (6) | 33/33 |

## Run the tests against a screen

The [sample page](examples/pickup.html) implements two versions of the same UI, independently of the coverage engine. One deliberately uses the wrong noun. Try **Saved case 02** and **Suggested** at the bottom.

[![At 22 books the heading is identical, but the old pickup instruction says książek and the new one says książki.](docs/pickup.png)](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#pickup-en)

[The Playwright example](examples/check_pickup.py) selects each input, switches languages and compares the visible strings to the exported fixtures.

The last column shows mismatches before and after the fix. Each version gets the same number of checks.

| Cases | Checks | Errors |
| --- | ---: | ---: |
| 6 saved | 54 | 0 → 0 |
| 6 compact | 54 | 1 → 0 |
| All 96 | 864 | 12 → 0 |

```sh
python -m pip install playwright
python -m playwright install chromium
python examples/check_pickup.py --all
```

A covered option can still contain a bad translation. Coverage helps choose inputs. A separate screen test, a reviewed expectation or a human reader decides whether the output is right.

## Two versions, both at 18/18. Do they say the same thing?

[Try the notification settings](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#compare-en). Delivery, receipts and offers each use email or SMS. Both versions pass the two existing text snapshots, all email and all SMS. **Six of eight settings still show changes.**

[![Only receipts use SMS in input 03. The new Chinese delivery message incorrectly says SMS as well.](docs/versions.png)](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#compare-en)

1. Select input 03. Only receipts use SMS. In Chinese, delivery now reads the receipt switch. Select English to see three unchanged messages.
2. Select **Why 2 more?** Each label reads the next switch in a cycle. With three switches and two channels, two must agree. One input exposes at most two crossed labels. Two mixed settings expose all three.
3. **Add 2 tests** gives every changed message a test. Six settings still differ. **Fix the wiring** brings that number to zero.

Use the new project as the main file and pass the earlier version to `--before`. The default [counts](examples/alerts.delta.json) omit text. The detailed report includes actual strings. Use `--format project` to append the suggested cases, keeping the saved tests and pins.

```sh
node pluraldeck.cjs examples/alerts.after.json --before examples/alerts.before.json
node pluraldeck.cjs examples/alerts.after.json --before examples/alerts.before.json --format changes
node pluraldeck.cjs examples/alerts.review.json --before examples/alerts.before.json --check-unseen
```

The last command passes. Running it with `--check` instead exits 1 because the text still changed. The [comparison guide](docs/guide.md#compare-versions) includes a real-catalog example and explains how changes in scope are handled.

## Can the same tests reach 100%?

[Try the narrower scope](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#scope-en). The [modified project](examples/locker.narrow.json) keeps all six cases. It excludes locker pickups for 2, 3, 4, 22, 23 and 24 books with either pass. That removes all 12 ways to reach the Polish `few` option inside the locker instruction. The score is now **32/32**.

Select **See the hidden branch**, then **Restore 96 states**. The original gap returns. Update case 02 to reach **33/33** without dropping an input combination.

[BuildSlip can check both numbers](https://damienharry.github.io/DamienHarry/demos/buildslip/#icu). Export **Counts** from the saved cases, or redirect the default CLI output to a file. Use a known good run to choose your minimum number of reachable branches. Two sets of the same size may still cover different options. Review changes to messages and inputs.

## Start with your own catalog

Save [index.html](index.html) using GitHub's **Download raw file** button. Open it locally, select the pencil, then **Simple example**. Try this small project.

```json
{
  "format": "pluraldeck/1",
  "domains": {"n": [0, 1, 2]},
  "messages": {
    "en": {"cart": "{n, plural, =0 {Empty} one {# item} other {# items}}"},
    "zh-CN": {"cart": "{n, plural, =0 {空} other {# 件}}"}
  },
  "tests": [{"n": 1}]
}
```

One saved case reaches two branches. The other three need `0` and `2`. Select **Compact → Export → Test fixtures** for expected text and paths. Use **Editable project** to save a project you can open again.

Already have a JSON file per language? Open the [recipe](examples/screen.json), [en.json](examples/en.json) and [zh-CN.json](examples/zh-CN.json) together. The `paths` list picks strings with JSON Pointers. Unrelated strings stay out of the project.

## Command line

Use Node.js 22.12+ with full ICU support. The checked-in command and runtime work without package installation.

```sh
node pluraldeck.cjs examples/locker.json
node pluraldeck.cjs examples/locker.json --format fixtures --output cases.local.json
node pluraldeck.cjs examples/locker.json --replay cases.local.json --check
node pluraldeck.cjs examples/screen.json --catalog en examples/en.json --catalog zh-CN examples/zh-CN.json --format report
```

- `--check` evaluates the saved cases or the cases in `--replay`. The original locker project exits 1. Its [compact fixtures](examples/locker.expected.json) exit 0. A different plan in the output cannot make the check pass.
- `--format counts` is the default. The detailed `report` lists branch IDs, source positions and plans. For `fixtures` and `project` choose `--plan saved`, `append` or `compact` (default).
- `--output FILE` creates a new file. Existing files are left alone. `--zh` selects Chinese diagnostics. Input and usage errors exit 2. Fixture mismatches exit 1.

## GitHub Action

This is a local action example for a checkout of PluralDeck. In another project use `DamienHarry/pluraldeck@<reviewed-full-commit-sha>` and point `project` at a file in your own checkout. [All inputs and outputs](action.yml) · [Working workflow](.github/workflows/verify.yml)

```yaml
name: Check translations
on: [push, pull_request]
permissions:
  contents: read
jobs:
  coverage:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: ./
        with:
          project: examples/locker.json
          replay: examples/locker.expected.json
```

Remove `replay` to check saved inputs. Set `check: "false"` to report misses without failing the job. Invalid input and replay drift still fail. The action writes numeric and boolean outputs and a count summary.

## What gets counted

A branch is one option at one occurrence of a selector for one locale and message. Each test sets all variables once and runs across the selected languages and messages. Unreachable options stay visible in the [branch map](docs/branch-map.png) with a reason. Keep any required `other` fallback even if the current domain misses it.

- [Photo prints](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#prints-en) has four binary settings. All 1,820 possible four-case suites fall short. Exactly 16 five-case suites work. The best one retains three of the four saved inputs.
- [Guest list](https://damienharry.github.io/DamienHarry/demos/pluraldeck/#invites-en) separates an out-of-range value, a conflicting parent and an excluded state. It uses an offset, ordinal suffixes and rich text.

Compact minimizes case count, then maximizes reuse. If search reaches its work limit, read the bounds. A plan can cover the entire domain of reachable options while its minimum size is still unknown. See [input rules, limits and solver details](docs/guide.md).

## Privacy and development

The HTML reads local files in memory. It has no analytics, remote scripts or storage. Only **Counts** omits text, keys and argument values. Counts can still reveal the size of a project. Review other exports before sharing. [Security and scope](SECURITY.md)

```sh
npm test
npm ci --ignore-scripts
npm run check
node dev/compare.mjs
node dev/delta.mjs
```

The [source](src/core.mjs) uses the FormatJS ICU parser and formatter under their [original licenses](THIRD_PARTY.md). PluralDeck's own code is [MIT](LICENSE). [Contributing](CONTRIBUTING.md)
