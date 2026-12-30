"""Exercise both library screens with fixtures from the CLI. No web server required."""
import argparse
from itertools import product
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROJECT = HERE / "locker.json"
URL = "https://library.test/"


def fixtures(plan):
    def build(filename, selection):
        data = subprocess.check_output(["node", str(HERE.parent / "pluraldeck.cjs"),
                                        str(filename), "--format", "fixtures", "--plan", selection])
        doc = json.loads(data)
        assert doc["format"] == "pluraldeck-fixtures/1"
        return doc["cases"]

    if plan != "all":
        return build(PROJECT, plan)
    full = json.loads(PROJECT.read_bytes())
    fields = full["domains"]
    counts = range(fields["books"]["from"], fields["books"]["to"] + 1)
    full["tests"] = [dict(books=n, mode=method, **{"pass": access}) for n, method, access
                     in product(counts, fields["mode"], fields["pass"])]
    with TemporaryDirectory() as temp:
        path = Path(temp) / "all.json"
        path.write_text(json.dumps(full), encoding="utf-8")
        return build(path, "saved")


def review(page, plan):
    issues = {"old": [], "fixed": []}
    checks = 0
    rows = fixtures(plan)
    for i, row in enumerate(rows, 1):
        for field in ("books", "mode", "pass"):
            page.select_option("#" + field, str(row["input"][field]))
        for locale in ("en", "pl", "zh-CN"):
            page.select_option("#locale", locale)
            lines = [r for r in row["expected"] if r["locale"] == locale]
            assert [line["key"] for line in lines] == ["ready", "collect", "access"]
            for version in issues:
                visible = page.locator(f"#{version} [data-message]").all_inner_texts()
                assert len(visible) == len(lines)
                for actual, line in zip(visible, lines):
                    if actual != line["text"]:
                        issues[version].append((i, locale, line["key"]))
            checks += len(lines)
    print(f"{plan:7} · {len(rows):2} cases · {checks:3} text checks per screen · "
          f"{len(issues['old']):2} before · {len(issues['fixed'])} after", flush=True)
    assert not issues["fixed"], issues["fixed"][:3]
    assert all((locale, key) == ("pl", "collect") for _, locale, key in issues["old"])
    if plan == "saved":
        assert len(rows) == 6 and not issues["old"]
    elif plan == "compact":
        assert len(rows) == 6 and issues["old"] == [(2, "pl", "collect")]
    else:
        assert len(rows) == 96 and len(issues["old"]) == 12


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true", help="also visit all 96 possible input rows")
    args = parser.parse_args()
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "webkit", "firefox"):
        raise ValueError("Choose chromium, webkit or firefox")
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper() + "_PATH") or None)
        ctx = browser.new_context(offline=engine == "chromium", locale="en-US")
        html = (HERE/"pickup.html").read_bytes()
        errors = []

        def serve(route):
            if route.request.url == URL:
                return route.fulfill(body=html, content_type="text/html; charset=utf-8")
            errors.append("unexpected connection")
            return route.abort()

        ctx.route("**/*", serve)
        page = ctx.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)[:80]))
        page.goto(URL)
        for plan in ["saved", "compact"] + (["all"] if args.all else []):
            review(page, plan)
        assert not errors, errors[:3]
        browser.close()


if __name__ == "__main__":
    main()
