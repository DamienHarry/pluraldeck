# Contributing

A useful report contains a minimal synthetic project, the expected path and the actual path. For a rendered text difference, include the locale and the exact versions of the formatter, Node, ICU and browser. Keep private messages and real screenshots out of issues.

## Development

Use Node.js 22.12+ with full ICU data. Install locked development dependencies only to rebuild or run the separate oracle. The ordinary test suite uses the committed runtime.

```sh
npm test
npm ci --ignore-scripts
npm run build
npm run check
npm test
node dev/compare.mjs 80
node dev/delta.mjs 60
```

- The parser and weighted enumeration live in [trace.mjs](src/trace.mjs). [cover.mjs](src/cover.mjs) handles minimum cover and reuse. [plan.mjs](src/plan.mjs) handles pins, alternatives and edits.
- Change the UI in [src](src) or the deliberately independent [pickup screen](examples/pickup.html). [build.cjs](build.cjs) emits the page, command runtime and third-party notices. Commit the source and regenerated outputs together.
- [compare.mjs](dev/compare.mjs) generates deterministic nested ICU projects. It labels a separate parse with literal markers, renders each uncompressed state with FormatJS, and compares branches, text, plan coverage and pins. Pass an integer from 1 to 20,000 to vary the count.
- [delta.mjs](dev/delta.mjs) directly renders both catalogs, enumerates shared inputs and checks minimum additions via dynamic programming over subsets. The optional trial count is between 1 and 10,000. The comparison logic lives in [src/compare.mjs](src/compare.mjs).
- An optimization change should include a small case whose best result can be checked by hand or by exhaustive search. Keep the distinction between a complete cover and a proven minimum. A lower bound must never exceed the optimum.

## Browser checks

The following commands assume a Python environment with Playwright installed. No web server is needed. Requests are routed only to the local test pages. The tests deliberately insert a synthetic private marker and check the downloaded app.

```sh
python -m pip install playwright
python -m playwright install chromium firefox webkit
python browser_test.py
python examples/check_pickup.py --all
```

Set `TEST_ENGINE` to `firefox` or `webkit` to repeat either test. Use `CHROMIUM_PATH`, `FIREFOX_PATH` or `WEBKIT_PATH` only for compatible browser executables. Before changing the interface, try the narrow layout, a keyboard and both languages. See the [mobile example](docs/mobile-zh.png).
