# Project format and verification

[Overview](../README.md) · [中文](guide.zh-CN.md) · [Example project](../examples/locker.json) · [Branch map](branch-map.png)

## Model a screen

Choose messages that appear together and share argument meanings. If two screens use `count` for different quantities, separate the screens or rename the variables consistently. Include zero, exceptions and boundary values explicitly. A plan is conditional on the domain you declare.

| Field | Contract |
| --- | --- |
| `format` | Exactly `pluraldeck/1` |
| `domains` | One nonempty list of distinct numbers or strings per variable, or an inclusive integer range such as `{"from":0,"to":24}` |
| `values` | Optional fixed strings or numbers for ordinary placeholders, such as `{"host":"Kit"}` |
| `messages` | Locale to a flat dictionary of nonempty ICU strings. Use the same message keys in every locale |
| `paths` | Alternative to `messages` for separate files. An array of JSON Pointers beginning with `/` |
| `exclude` | Optional array of partial assignments. All fields in one assignment must match. Any matching assignment excludes the state |
| `tests` | Optional array of distinct saved inputs. Specify exactly one allowed value per variable |
| `pins` | Optional array of distinct one-based test numbers. The entire input must be retained |

The [guest list](../examples/invites.json) excludes `{"guests":0,"session":"private"}`. Public sessions with zero guests and private sessions with guests are still allowed.

Use a UTF-8 JSON file. A leading byte order mark is accepted. Duplicate keys, unknown project fields, mixed types in a domain and invalid cases stop the run. JSON numeric inputs use ordinary decimal spelling with at most three fractional digits and absolute value ≤ 1,000,000,000. JavaScript numbers discard trailing zeros. Use `0` in place of signed negative zero. JSON export cannot preserve that sign. Do not rely on a difference between `1` and `1.0`.

## Read real catalogs

Select [screen.json](../examples/screen.json), [en.json](../examples/en.json) and [zh-CN.json](../examples/zh-CN.json) together. In the browser the catalog filenames supply the locales. On the command line, name them explicitly.

```sh
node pluraldeck.cjs examples/screen.json --catalog en examples/en.json --catalog zh-CN examples/zh-CN.json --format project --plan saved
```

The output is a self-contained copy of [the photo project](../examples/prints.json). A pointer `/cart/title` selects a nested field. `/cart.title` selects the literal key `cart.title`. Use `~1` for a slash and `~0` for a tilde. Array indices start at zero. Every path must resolve to a string in every catalog. Flatten custom formats into ordinary JSON before loading. Catalog metadata outside selected keys can use general JSON numbers.

## Which paths count

- Each saved input is evaluated once for each locale and message. Branch IDs are one-based in reports and fixtures. IDs depend on dictionary order and parser output. Review new IDs after reordering files.
- A selector occurrence is a distinct site. Its options count separately, including identical text. A nested option requires its parent path. A message without selectors still renders for fixture comparison.
- `select` matches the string form of an input and falls back to `other`. For `plural` and `selectordinal`, exact `=n` options win first. Otherwise the locale's cardinal or ordinal rule is applied to the number minus the offset. If the category is missing, the selected body is `other`.
- Use plain arguments, numbers, `integer`, `percent` or supported number skeletons such as `::currency/EUR`. ICU syntax and skeleton behavior follow the bundled FormatJS version. Custom named formats and live dates or times are unsupported. Pass preformatted strings instead. Give rich tags their own names. Tag contents render as plain text.
- `domain` means no declared value ever selects the option. `parent` means a matching value cannot satisfy its ancestors. `excluded` means all otherwise possible states are forbidden. All three are outside the coverage denominator. Reachability does not imply that a branch should exist or be translated a particular way.

## Why a plan is small

1. For each variable, group values by all their selector outcomes in every language. Keep values singled out by exclusions separate. This preserves nested choices and rule truth values. Each group contributes its cardinality when counting actual states.
2. Enumerate the resulting combinations. Skip excluded states. Record the full set of options reached by each permitted state. Two different states may have the same coverage pattern while rendering different text. State counts use exact integers.
3. **Keep all** fixes every saved case. **Compact** fixes only pins. For the remaining options, the planner solves set cover. It prioritizes fewer total cases, then fewer new inputs. A fixed case enters the count once even if another has exactly the same coverage.
4. A set of mutually exclusive options gives a lower bound. A single input cannot reach two of them. The planner also uses the maximum number of options per remaining state. Greedy covers give upper bounds. A bounded search branches on rare options and remembers the best cost seen for each remaining set.
5. Every proposed plan must hit all reachable options and preserve the fixed cases. For each selected input a separate FormatJS callback records the options actually used when the text is rendered. The renderer rejects a disagreement with the predicted path.

The library proof has six mutually exclusive options. For each pickup method there is an English singular and a Polish `few` and `many`. The available inputs cannot hit two of these six in the same state. A six-case plan is therefore minimal. With the two locker cases pinned the remaining lower bound is five, on top of those two cases.

The photo proof needs search. Its initial lower bound is four. [An independent test](../plan.test.cjs) checks every four- and five-row subset by pair coverage, without using projected branch masks. Four rows never suffice. Of the 16 working five-row suites, the best can retain three originals.

| Output | Meaning |
| --- | --- |
| `lower` / `cases` | Inclusive lower and upper bounds on the total number including fixed rows |
| `minimal` | The number of cases is proven minimal |
| `reuseProven` | Both minimal count and maximum reuse at that count are proven |
| `exclusive` in a report | A disjointness witness for options left after the fixed cases. It can be smaller than the final bound |
| `kept` / `added` | Inputs kept exactly / new inputs in this plan |

The optional **single edit** is a separate search. It can change one field on one unpinned case, must cover the chosen miss and must preserve all earlier coverage. Within a group it prefers similar string width and then smaller numeric change. This is a heuristic for minimizing visual changes. Check **Review all languages** before accepting. Exhausting this search budget does not change the reachability bounds.

## Use the output

| Format | What to do with it |
| --- | --- |
| [Counts](../examples/locker.counts.json) | Monitor saved coverage, scope, plan sizes and certainty. Counts contain no original strings |
| Report | Inspect the complete branch index, reasons, source lines, input cases and selected plans |
| [Fixtures](../examples/locker.expected.json) | Use each `cases[].input` to drive the screen. Compare each `expected[]` item by locale and key |
| [Project](../examples/locker.compact.json) | Reopen with the selected plan installed. Surviving pins are renumbered |

Replay checks the fixed values and ordered branch index, then re-evaluates the stored inputs under the current rules. Expected text and ordered branch IDs must agree exactly. An intentionally partial set may replay correctly but fail `--check`. Replay assesses the submitted cases independently of pins and does not claim that a particular plan was used. It cannot catch every untested wording change. Locale rules, punctuation and spaces can vary by runtime. Store reviewed expectations and use consistent versions of Node, ICU and the browser.

## Compare versions

Open **Compare → Open two files**. For each version, choose a complete project, or a paths recipe with its locale files. The pencil opens both projects for editing. The **Cases** tab keeps a separate single-screen project. Try [before](../examples/alerts.before.json) and [after](../examples/alerts.after.json) first.

1. Keep the same set of variable names, in any order. Values and exclusions may change. Number `1` and string `"1"` are distinct inputs. Only the intersection of the two permitted sets can have a text difference. Inputs valid on just one side are counted separately. Empty intersections do not pass either check.
2. A message means one exact locale string and one key, regardless of file order. A changed ID counts as removal and addition. A change to source order, branch labels or tags alone can leave plain text identical. Comparison permits selector-free screens with at least one declared variable. Both sides run in the **same** current ICU environment.
3. For each matching pair compare the exact rendered strings. Spaces, case and Unicode composition matter. Use **Input and exact text** to inspect whitespace and branch IDs. Formatting tags contribute their contents. A count represents assignments in the domain, never an estimate of user traffic.
4. Each shared input that changes any text counts once in `states.affected`. Each changed locale and key counts once in `messages.changed`. The number of changed triples of input, locale and key is `messages.occurrences`. Large values are decimal strings.
5. A changed message is unseen if **none of the new project's saved cases** shows its text changing. The plan retains the new project's existing cases and pins. It adds inputs to expose every unseen message at least once. This can still miss other variants of the same message. Use **Saved cases** to inspect actual saved values. A row in the grouped list may be a different representative.

The solver refines each axis by both versions' selectors and exclusion tests. It cancels equal leading and trailing output tokens on the selected paths. For example, identical interpolated prefixes on both sides cannot affect equality. Any remaining interpolated variable is split into individual values, including the argument of a plural `#`. The renderer checks a representative of each group and replays each actual saved case. Group weights give exact input counts. Grouping guarantees the same set of changed messages, even when the actual text varies. The cover solver then targets changed messages instead of branches. A search limit yields lower and upper bounds.

### Command line and Actions

**Counts** uses `pluraldeck-delta/1`. The [example](../examples/alerts.delta.json) has 6 affected inputs, 3 changed messages and 12 changed triples. The two extra tests in [the extended project](../examples/alerts.review.json) expose all three. `--format changes` includes private strings and inputs. `--format project` appends the proposed tests to the new project. Comparison is separate from `--plan` and `--replay`. Use two runs to check both coverage and wording.

- `--check` or action `gate: all` fails if any shared text changes or the permitted inputs or message identities change.
- `--check-unseen` or `gate: unseen` fails if scope changes or a changed message is unseen. A previously tested message can change again and pass. Review the actual strings.
- Neither check compares test lists, pins, source positions or runtime versions. Changes affecting only unreachable outputs are outside this comparison. The default exit without a gate is 0 for valid input. Failed checks exit 1 and invalid input exits 2.

Use this step after checking out PluralDeck. For separate recipes supply `catalogs` and `before_catalogs`, one locale and file per line. In comparison mode the outputs are `pass`, `different`, `scope_changed`, `affected`, `changed_messages`, `unseen`, `add` and `proven`. Set `check: "false"` to report the decision without failing on differences.

```yaml
- uses: ./
  with:
    project: examples/alerts.review.json
    before: examples/alerts.before.json
    gate: unseen
```

### Try a public example

The [follower recipe](../examples/followers.screen.json) contains test values and a pointer. Save Mastodon's [earlier Italian catalog](https://github.com/mastodon/mastodon/blob/5478ef9b32be0c7ac8f86330760485a7531d218a/app/javascript/mastodon/locales/it.json) and [later catalog](https://github.com/mastodon/mastodon/blob/aa681189f3ef03f319cdb8674c3bdb623f6da4f1/app/javascript/mastodon/locales/it.json) as `earlier/it.json` and `newer/it.json` using the raw download. Keep the files outside version control. They are not included here.

```sh
node pluraldeck.cjs examples/followers.screen.json --catalog it newer/it.json --before examples/followers.screen.json --before-catalog it earlier/it.json --format changes
```

On these snapshots the text agrees at `othersCount=1`, the saved case. The other 12 declared counts differ. One suggested input is `2`. This illustrates a wording change. It says nothing about the project's own tests or whether the edit was intended.

Comparisons allow up to 50,000 final groups, 4,096 distinct nonempty change patterns, 6 million estimated structural steps, 500,000 budgeted message renders and 64 Mi UTF-16 output units during the comparison. Exceeding a limit stops the comparison without reporting partial results.

## Work limits

| Resource | Maximum |
| --- | --- |
| UTF-8 input | 2 MiB per file, 8 MiB for stored fixtures. The assembled project must fit 2 MiB to export |
| JSON | 48 nesting levels, 80,000 object fields per input or 680,000 in a fixture |
| Screen | 12 locales, 32 keys, 12 variables, 5,001 values per variable, 128 fixed arguments |
| Message | 8,192 UTF-16 code units, 80 options per selector, nesting depth 24 |
| Project | 384 selector options, 12,000 parsed nodes, 64 exclusions, 512 saved or exported cases |
| Coverage | 50,000 group combinations, 6 million estimated traversal steps, 4,096 different reachable masks |
| Search | Up to 45,000 memo entries and 1.8 million work units per plan, 1.2 million for an edit |
| Export | 8 MiB for fixtures and reports, with a separate limit of 262,144 rendered code units per case |

A bound on reachability or input size stops the run. A planning cutoff can still yield a full cover with bounds. Oversized replacement projects or fixtures are refused even if the count summary fits. Split by screen or reduce variables when needed.

[Back to PluralDeck](../README.md)
