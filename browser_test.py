"""End-to-end checks against the standalone app, with synthetic local data only."""
import json
import os
from pathlib import Path
import subprocess

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "examples"
SITE = "https://pluraldeck.test/"
PRIVATE = "NOT_FOR_SHARING_Ü"


def command(*args):
    raw = subprocess.check_output(["node", "pluraldeck.cjs", "examples/locker.json", *args], cwd=ROOT)
    return json.loads(raw)


def local(data, name="sample.json"):
    return {"name": name, "mimeType": "application/json", "buffer": json.dumps(data).encode()}


def run():
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "webkit", "firefox"):
        raise ValueError("Choose chromium, webkit or firefox")
    problems = []
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper()+"_PATH") or None)
        ctx = browser.new_context(offline=engine == "chromium", color_scheme="light", locale="en-US",
                                  viewport={"width": 1330, "height": 950})
        files = {SITE: (ROOT/"index.html").read_bytes()}

        def serve(route):
            target = route.request.url.split("#", 1)[0]
            if target not in files:
                problems.append(("network", target[:60]))
                return route.abort()
            return route.fulfill(content_type="text/html; charset=utf-8", body=files[target])

        ctx.route("**/*", serve)
        page = ctx.new_page()
        page.set_default_timeout(8500)
        page.on("pageerror", lambda e: problems.append(("page", str(e)[:120])))
        page.on("console", lambda m: problems.append(("console", m.text[:130])) if m.type == "error" else None)
        get, click, press = page.locator, page.click, page.keyboard.press
        choose = page.select_option

        def save(selector, expected):
            with page.expect_download() as event:
                click(selector)
            d = event.value
            assert d.suggested_filename == expected
            return d.path().read_bytes()

        def export(kind, mode=None):
            click("#export")
            if mode:
                choose("#exportPlan", mode)
            name = "pluraldeck-" + ((mode+"-") if mode else "") + kind + ".json"
            data = save("#get-"+kind, name)
            click("#close")
            return json.loads(data)

        def hits(reached, missing):
            expect(get(".score strong")).to_have_text(str(reached))
            expect(get(".track i.left")).to_have_count(missing)
            expect(get("#notice")).to_be_hidden()

        def fit(width, height=840):
            page.set_viewport_size({"width": width, "height": height})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width

        page.goto(SITE)
        hits(32, 1)
        assert export("counts") == command()
        assert export("report") == command("--format", "report")
        for mode in ("compact", "append", "saved"):
            for kind in ("fixtures", "project"):
                data = export(kind, mode)
                assert data == command("--format", kind, "--plan", mode)
        stored = export("fixtures", "compact")
        get("#fixtureFile").set_input_files(local(stored))
        expect(get(".changes")).to_contain_text("33 / 33")
        hits(32, 1)
        stored["cases"][1]["expected"][4]["text"] = PRIVATE
        get("#fixtureFile").set_input_files(local(stored))
        expect(get("#notice")).to_contain_text("Case 2 · Locale 2 · Message 2")
        assert PRIVATE not in page.content()
        click("#guide")
        click("#guideEdit")
        expect(get("#json")).to_be_editable()
        press("Escape")
        click("#licenses")
        expect(get(".license")).to_contain_text("intl-messageformat")
        click("#close")

        for lang, width in (("en", 1330), ("zh-CN", 360)):
            if lang != page.locator("html").get_attribute("lang"):
                click("#lang")
            fit(width)
            hits(32, 1)
            expect(get(".comparison mark")).to_have_text(["12 książek", "22 książki"])
            expect(get(".chosen .caseBtn")).to_have_attribute("id", "case-1")
            expect(get("#changeValue option")).to_have_text(["22", "23", "24", "4", "3", "2"])
            choose("#changeValue", "1")
            expect(get(".after mark")).to_have_text("23 książki")
            click("#impact")
            expect(get(".impactRow")).to_have_count(5)
            expect(get(".impactRow .meta")).to_have_count(2)
            expect(get(".keeps")).to_contain_text("#20")
            assert "23 książki" in get("#dialogBody").inner_text()
            click("#backToGap")
            click("#applySwap")
            hits(33, 0)
            expect(get("#case-1 .field").first).to_have_text("23")
            assert export("counts")["saved"] == 6
            click("#undo")
            hits(32, 1)
            click("#proof")
            expect(get(".stats3 strong")).to_have_text(["96", "12", "6"])
            expect(get(".witness")).to_have_count(6)
            get(".witness").first.click()
            expect(get(".source mark")).to_be_visible()
            click("#filter-missing")
            expect(get(".mapRow")).to_have_count(1)
            expect(get("#branch-18")).to_have_attribute("aria-pressed", "true")
            click("#branch-18")
            expect(get(".source mark")).to_contain_text("książki")
            click("#mapHint")
            click("#outside")
            expect(get(".mapRow")).to_have_count(3)
            choose("#mapLocale", "en")
            expect(get(".mapRow")).to_have_count(0)
            click("#filter-covered")
            get(".branchDetail .chip").first.click()
            expect(get("#previewLocale")).to_have_value("en")
            choose("#previewLocale", "pl")
            click("#showGap")
            click("#pin-2")
            expect(get("#pin-2")).to_have_attribute("aria-pressed", "true")
            expect(get(".chosen .caseBtn")).to_have_attribute("id", "case-2")
            click("#pin-3")
            expect(get("#applySwap")).to_have_count(0)
            expect(get("#mode-compact .counter")).to_have_text("7")
            click("#keepAll")
            click("#applyPlan")
            hits(33, 0)
            assert export("counts")["saved"] == 7
            saved_rows = export("project", "saved")
            assert saved_rows["tests"][:6] == json.loads((DATA/"locker.json").read_bytes())["tests"]
            assert saved_rows["pins"] == [2, 3]
            click("#undo")
            click("#undo")
            click("#undo")
            hits(32, 1)
            expect(get("#mode-compact .counter")).to_have_text("6")
            click("#case-0")
            if width < 880:
                expect(get(".inspector")).to_be_in_viewport()
            click("#misses")
            fit(width)

        fit(1270)
        click("#samples")
        with page.expect_popup() as event:
            click("#openTrial")
        trial = event.value
        trial.on("pageerror", lambda error: problems.append(("example", str(error)[:100])))
        expect(trial.locator("html")).to_have_attribute("lang", "zh-CN")
        expect(trial.locator("#old .changed")).to_contain_text("22 książek")
        expect(trial.locator("#fixed .changed")).to_contain_text("22 książki")
        trial.click("#original")
        expect(trial.locator(".changed")).to_have_count(0)
        trial.click("#suggested")
        expect(trial.locator(".changed")).to_have_count(2)
        trial.click("#open")
        expect(trial.locator(".score strong")).to_have_text("32")
        trial.close()
        click("#demo-prints")
        hits(68, 4)
        expect(get(".chosen")).to_have_count(0)
        get("#gapNext").focus()
        press("Enter")
        expect(get("#gapNext")).to_be_focused()
        expect(get(".gapPager .meta")).to_have_text("2 / 4")
        click("#gapBack")
        click("#seeCompact")
        expect(get("#mode-compact .counter")).to_have_text("5")
        click("#applyPlan")
        hits(72, 0)
        click("#undo")
        click("#nav-map")
        click("#next")
        expect(get("#branch-24")).to_have_attribute("aria-pressed", "true")
        click("#prev")
        click("#backCases")
        click("#samples")
        click("#demo-scope")
        hits(32, 0)
        expect(get("#outside")).to_contain_text("4")
        click("#seeExcluded")
        expect(get(".mapRow")).to_have_count(4)
        expect(get("#branch-18")).to_have_attribute("aria-pressed", "true")
        expect(get(".source mark")).to_contain_text("książki")
        click("#restoreScope")
        hits(32, 1)
        expect(get("#applySwap")).to_be_visible()
        click("#undo")
        hits(32, 0)
        expect(get("#restoreScope")).to_be_visible()
        click("#samples")
        click("#demo-invites")
        hits(10, 6)
        click("#outside")
        reasons = set()
        for row in get(".mapRow").all():
            row.click()
            reasons.add(get(".branchDetail h3").inner_text())
        assert len(reasons) == 3
        click("#backCases")
        get("#upload").set_input_files([DATA / f for f in ("en.json", "screen.json", "zh-CN.json")])
        hits(68, 4)
        click("#edit")
        get("#json").fill('{"a": 1,"\\u0061":2}')
        click("#run")
        expect(get("#formError")).to_contain_text("重复")
        click("#simple")
        click("#run")
        hits(2, 3)
        click("#mode-compact")
        click("#applyPlan")
        hits(5, 0)
        click("#edit")
        fake = {"format": "pluraldeck/1", "domains": {"n":{"from": 1, "to": 16}},
                "values": {"name": PRIVATE+"<img src=x>"},
                "tests": [{"n": i} for i in range(1, 17)],
                "messages": {"en": {"</script>"+PRIVATE: "{name} · {n, plural, one {A} other {B}}"}}}
        get("#json").fill(json.dumps(fake))
        click("#run")
        hits(2, 0)
        expect(get(".rendered").first).to_contain_text("<img src=x>")
        expect(get("img")).to_have_count(0)
        click("#next")
        expect(get("#case-12")).to_have_attribute("aria-pressed", "true")
        click("#pin-16")
        expect(get("#pin-16")).to_have_attribute("aria-pressed", "true")
        click("#mode-compact")
        click("#applyPlan")
        hits(2, 0)
        assert PRIVATE not in json.dumps(export("counts"), ensure_ascii=False)
        assert export("project", "saved")["tests"][-1]["n"] == 16
        saved = save("#saveApp", "PluralDeck.html")
        assert PRIVATE.encode() not in saved
        assert b"default-src 'none'" in saved
        files[SITE+"saved.html"] = saved
        page.goto(SITE+"saved.html#pinned-zh")
        hits(32, 1)
        expect(get("#pin-2")).to_have_attribute("aria-pressed", "true")
        expect(get("#pin-3")).to_have_attribute("aria-pressed", "true")
        expect(get("#mode-compact .counter")).to_have_text("7")
        get("#upload").set_input_files(local({"format":"unknown", "key":PRIVATE}, PRIVATE+".json"))
        expect(get("#notice")).to_be_visible()
        assert PRIVATE not in page.content()
        get("#upload").set_input_files(DATA/"locker.json")
        expect(get("#applySwap")).to_be_visible()
        hits(32, 1)
        page.goto(SITE+"#scope-en")
        hits(32, 0)
        expect(get("#restoreScope")).to_have_text("Restore 96 states")
        click("#restoreScope")
        hits(32, 1)
        page.goto(SITE+"saved.html#map-zh")
        expect(get("#branch-18")).to_have_attribute("aria-pressed", "true")
        expect(get(".source mark")).to_contain_text("książki")
        expect(get("html")).to_have_attribute("lang", "zh-CN")
        click("#nav-compare")
        expect(get(".deltaStat .score strong")).to_have_text("6")
        expect(get(".deltaRow")).to_have_count(8)
        expect(get("#messageProof")).to_contain_text("遗漏 3")
        expect(get(".localeEdit")).to_have_count(2)
        expect(get(".versionLine.before mark").first).to_have_text("邮件")
        expect(get(".versionLine.after mark").first).to_have_text("短信")
        click("#whyDelta")
        expect(get("#dialogBody")).to_contain_text("一条用例至多暴露两条")
        click("#suggest-1")
        expect(get("#input-1")).to_have_attribute("aria-pressed","true")
        choose("#deltaLocale","en")
        expect(get(".sameRow")).to_have_count(3)
        choose("#deltaLocale","zh-CN")
        click("#rawCase")
        input_two=json.loads(save("#saveOne","pluraldeck-input.json"))
        assert input_two=={"delivery":"email","receipts":"email","offers":"sms"}
        click("#close")
        choose("#deltaFilter","saved")
        expect(get(".deltaRow")).to_have_count(2)
        expect(get(".sameBanner")).to_be_visible()
        choose("#deltaFilter","plan")
        expect(get(".deltaRow")).to_have_count(2)
        click("#exportDelta")
        for k,suffix in [("delta","delta"),("review","review"),("before","before"),("after","after")]:
            received=json.loads(save("#get-"+k,"pluraldeck-"+k+".json"))
            assert received==json.loads((DATA/("alerts."+suffix+".json")).read_bytes())
        changes=json.loads(save("#get-changes","pluraldeck-changes.json"))
        assert len(changes["messages"])==3 and len(changes["append"])==2
        click("#close")
        click("#addTests")
        expect(get("#addTests")).to_have_count(0)
        expect(get(".deltaStat .score strong")).to_have_text("6")
        expect(get(".allSeen")).to_contain_text("都已有用例")
        choose("#deltaFilter","saved")
        expect(get(".deltaRow")).to_have_count(4)
        click("#fixDemo")
        expect(get(".deltaStat .score strong")).to_have_text("0")
        click("#undoDelta")
        click("#undoDelta")
        expect(get("#addTests")).to_be_visible()
        click("#compareSamples")
        click("#demo-drift")
        expect(get(".deltaNotice")).to_contain_text("12")
        click("#scopeProof")
        click("#only-before")
        expect(get(".versionDetail")).to_contain_text("新版已不可用")
        choose("#deltaFilter","scope")
        expect(get(".deltaRow")).to_have_count(10)
        click("#deltaNext")
        expect(get(".deltaRow")).to_have_count(2)
        click("#restoreInputs")
        expect(get(".deltaNotice")).to_have_count(0)
        click("#undoDelta")
        click("#lang")
        expect(get("#scopeProof")).to_have_text("Inspect scope")
        click("#editPair")
        click("#flipPair")
        click("#runPair")
        expect(get(".deltaNotice")).to_contain_text("12 inputs added")
        click("#openPair")
        for side in ("before","after"):
            get("#"+side+"Files").set_input_files([DATA/f for f in ("en.json","screen.json","zh-CN.json")])
            expect(get("#"+side+"Text")).not_to_have_value("")
            assert json.loads(get("#"+side+"Text").input_value())==json.loads((DATA/"prints.json").read_bytes())
        click("#runPair")
        expect(get(".deltaStat .score strong")).to_have_text("0")
        click("#editPair")
        get("#beforeText").fill('{"x":42,"x":43}')
        click("#runPair")
        expect(get("#formError")).to_contain_text("Before")
        get("#beforeFiles").set_input_files(local(fake, PRIVATE+".json"))
        expect(get("#beforeText")).to_have_value(json.dumps(fake,ensure_ascii=False,indent=2)+"\n")
        changed=json.loads(json.dumps(fake))
        changed["values"]["name"]=PRIVATE+"<svg/onload=x>"
        changed["tests"]=[]
        get("#afterText").fill(json.dumps(changed))
        click("#runPair")
        expect(get(".versionLine.after")).to_contain_text("<svg/onload=x>")
        expect(get("img,svg[onload]")).to_have_count(0)
        click("#exportDelta")
        assert PRIVATE.encode() not in save("#get-delta","pluraldeck-delta.json")
        click("#close")
        saved=save("#saveApp","PluralDeck.html")
        assert PRIVATE.encode() not in saved
        click("#nav-map")
        expect(get("#branch-18")).to_be_visible()
        click("#nav-compare")
        expect(get(".versionLine.after")).to_contain_text(PRIVATE)
        page.set_viewport_size({"width":360,"height":760})
        page.goto(SITE+"saved.html#compare-zh")
        expect(get("#deltaPeek")).to_contain_text("短信")
        click("#deltaPeek")
        expect(get(".versionDetail")).to_be_in_viewport()
        click("#deltaBack")
        expect(get("#input-2")).to_be_in_viewport()
        click("#input-7")
        expect(get(".sameBanner")).to_contain_text("相同")
        click("#input-1")
        expect(get(".localeEdit")).to_have_count(2)
        click("#fixDemo")
        expect(get(".deltaStat .score strong")).to_have_text("0")
        assert not problems, problems[:3]
        ctx.close()
        browser.close()
        print(engine, "ok · both languages, 4 exports, replay, pins, coverage, proof, map, offline copy, privacy, paired imports, comparison, 5 comparison exports, mobile")


if __name__ == "__main__":
    run()
