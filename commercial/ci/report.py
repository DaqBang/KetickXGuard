"""Publish only counters, build milestones and Playwright action metadata."""
import json
import os
from pathlib import Path
import shutil
import sys
from zipfile import ZipFile

output = Path("reports")
output.mkdir(exist_ok=True)


def safe_trace(source, target):
    # Even without snapshots, Playwright stores fill values and network traffic.
    keys = ("type", "version", "origin", "browserName", "playwrightVersion",
            "platform", "wallTime", "monotonicTime", "sdkLanguage", "contextId",
            "callId", "startTime", "endTime", "class", "method", "pageId")
    with ZipFile(source) as raw, ZipFile(target, "w") as clean:
        for name in raw.namelist():
            if not name.endswith("-trace.trace"):
                continue
            events = []
            for line in raw.read(name).splitlines():
                event = json.loads(line)
                if event["type"] not in {"context-options", "before", "after"}:
                    continue
                item = {k: event[k] for k in keys if k in event}
                if item["type"] == "context-options":
                    item["options"] = {}
                if item["type"] == "before":
                    item["params"] = {}
                if event.get("error"):
                    item["error"] = {"name": "Error", "message": "Action failed"}
                events.append(json.dumps(item))
            clean.writestr(name, "\n".join(events) + "\n")
            clean.writestr(name.replace(".trace", ".network"), "")


def report(kind, log, code, seconds):
    lines = [f"### {kind} · {'failed' if code else 'passed'} · {seconds}s"]
    if kind == "browser":
        results = Path("test-results")
        for index, trace in enumerate(results.glob("*/trace.zip")):
            safe_trace(trace, output / f"actions-{index}.zip")
        for index, image in enumerate(results.glob("*/masked.png")):
            shutil.copyfile(image, output / f"masked-{index}.png")
        data = results / "results.json"
        if not data.exists():
            raise SystemExit("Browser report missing")
        stats = json.loads(data.read_text())["stats"]
        passed, failed, skipped = stats["expected"], stats["unexpected"] + stats["flaky"], stats["skipped"]
        if not code and (passed != 5 or failed or skipped):
            raise SystemExit("Expected all five viewport tests to pass")
    elif kind in ("legacy", "integration"):
        markers = (["ALL PASS", "PASS sessions, roles"] if kind == "legacy" else
                   ["PASS MyInvois", "PASS MFA confirmation", "PASS four concurrent"])
        passed = sum(any(line.startswith(m) for line in log) for m in markers)
        if not code and passed != len(markers):
            raise SystemExit("Missing regression suite completion")
        failed = int(bool(code) and passed < len(markers))
        skipped = len(markers) - passed - failed
    else:
        if kind == "build":
            for milestone in ("Creating an optimized production build", "Compiled successfully",
                              "Running TypeScript", "Generating static pages", "Finalizing page optimization"):
                if any(milestone in line for line in log):
                    lines.append("- " + milestone)
        return lines
    unit = "viewport tests" if kind == "browser" else "script suites"
    lines.append(f"{passed + failed + skipped} {unit} | passed {passed} | failed {failed} | skipped {skipped}")
    return lines


kind, path, status, duration = sys.argv[1:]
lines = report(kind, Path(path).read_text(errors="replace").splitlines(), int(status), int(duration))
summary = "\n".join(lines) + "\n\n"
(output / (kind + ".md")).write_text(summary)
with open(os.environ.get("GITHUB_STEP_SUMMARY", "/dev/stdout"), "a") as stream:
    stream.write(summary)
