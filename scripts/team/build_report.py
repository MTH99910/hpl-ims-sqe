#!/usr/bin/env python
"""Assemble the final PDF report from docs/*.md (single source of truth) and print it with Chromium.

    python scripts/team/build_report.py --out Project_<Roll1>_<Roll2>_<Roll3>_<Section>.pdf \
        --set MEMBER_1_NAME="..." --set ROLL_1=23I-0001 --set MEMBER_2_NAME="..." --set ROLL_2=23I-0002 \
        --set MEMBER_3_NAME="..." --set ROLL_3=23I-0003 --set SECTION=A

Chapter order follows the course's required PDF content. CSV tables are rendered as tables,
figures in docs/figures/ are embedded. Requires the Playwright Chromium already used by the E2E tests.
"""
import argparse
import csv
import io
import re
import subprocess
import sys
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "docs"
CHAPTERS = [
    ("00_cover.md", None),
    ("01_test_basis.md", "1. System and scope"),
    ("UPSTREAM.md", None),
    ("02_setup.md", None),
    ("03_static_analysis.md", "2. Static analysis"),
    ("04_test_plan.md", "3. Test management"),
    ("05_estimation.md", None),
    ("06_risk_register.md", None),
    ("07_rtm.csv", None),
    ("rtm_coverage", None),
    ("11_unit_testing.md", "4. White-box unit testing"),
    ("12_api_findings.md", "5. API testing and test-data generation"),
    ("13_mutation.md", "6. Mutation testing and CI quality gate"),
    ("14_ci_gate.md", None),
    ("15_use_cases.md", "7. Use cases"),
    ("16_a11y_findings.md", "8. Usability and accessibility"),
    ("17_security.md", "9. Defensive security"),
    ("18_performance.md", "10. Performance and recovery"),
    ("09_rca.md", "11. Defects, root cause analysis and Pareto"),
    ("defects", None),
    ("weekly", "12. Monitoring"),
    ("10_completion_report.md", "13. Test completion report and release decision"),
    ("19_ai_use_record.md", "14. AI-use record"),
    ("tool_versions.md", "Appendix A: tool versions"),
    ("evidence", "Appendix B: evidence links"),
    ("screenshots", "Appendix C: screenshots"),
]
FIGS = {"06_risk_register.md": ["risk_matrix.png"],
        "09_rca.md": ["fishbone_F13.png", "fishbone_F3.png", "pareto.png"]}
FIG_CAPTIONS = {"risk_matrix.png": "Risk matrix: likelihood × impact (5 × 5) with the product and project risks placed in their cells.",
                "fishbone_F13.png": "Fishbone diagram for RCA-1 (F13, issuing the pre-filled quantity deducts no stock).",
                "fishbone_F3.png": "Fishbone diagram for RCA-2 (F3, any logged-in user can issue items).",
                "pareto.png": "Pareto of the logged defects by category (from the GitHub issue labels)."}
CSS = """
@page { size: Letter; margin: 78pt 66pt 78pt 78pt; }
body { font-family: 'Times New Roman', 'Liberation Serif', Tinos, Times, serif; font-size: 11pt; line-height: 1.23; color: #000; margin: 0; }
p { margin: 0 0 6pt; overflow-wrap: break-word; }
a { color: inherit; text-decoration: none; }
code { font-family: inherit; font-size: inherit; background: none; padding: 0; }
pre { font-family: 'Liberation Mono', 'Courier New', monospace; font-size: 8.5pt; line-height: 1.2; white-space: pre-wrap;
      margin: 2pt 0 8pt 18pt; background: none; padding: 0; }
pre code { font-family: inherit; font-size: inherit; }
ul, ol { margin: 0 0 7pt; padding-left: 22pt; } li { margin: 0 0 2pt; }
/* title block (cover) */
.cover h1 { font-size: 16pt; font-weight: bold; text-align: center; line-height: 1.2; margin: 0 40pt 3pt; border: none; }
.cover p.subtitle { text-align: center; font-size: 11pt; margin: 0 0 6pt; }
/* numbered section headings, then sub-headings */
h1.section { font-size: 13pt; font-weight: bold; margin: 10pt 0 4pt; page-break-after: avoid; }
h1.appendix { page-break-before: always; margin-top: 0; }
h1 { font-size: 11pt; font-weight: bold; margin: 8pt 0 3pt; page-break-after: avoid; }
h2 { font-size: 11pt; font-weight: bold; margin: 7pt 0 3pt; page-break-after: avoid; }
h3, h4 { font-size: 11pt; font-weight: bold; font-style: italic; margin: 6pt 0 3pt; page-break-after: avoid; }
/* tables: thin black grid, bold header row without shading */
table { border-collapse: collapse; width: 100%; margin: 2pt 0 8pt; font-size: 9.5pt; line-height: 1.17; page-break-inside: auto; }
th, td { border: 0.75pt solid #000; padding: 2pt 3pt 3pt; vertical-align: top; text-align: left; overflow-wrap: break-word; }
th { font-weight: bold; background: none; }
tr { page-break-inside: avoid; }
table.dense th, table.dense td { padding: 2pt 1.5pt 3pt; }
/* figures with a bold caption label */
figure { margin: 6pt 0 10pt; page-break-inside: avoid; }
figcaption { font-size: 11pt; margin: 0 0 3pt; }
figcaption b { font-weight: bold; }
figcaption .path { font-size: 9.5pt; }
img { max-width: 100%; display: block; }
figure.shot img { max-height: 7.6in; width: auto; border: 0.5pt solid #000; box-sizing: border-box; }
"""


LONG_TOKEN = re.compile(r"[^\s<>]{12,}")


def soft_breaks(html):
    """Let long unbroken tokens (paths, test-id lists, selectors, URLs) wrap after / _ . ; - = & ? , : and at camelCase joins,
    so wide tables fit the page without shrinking it; ordinary words are never split."""
    def plain(t):
        t = re.sub(r"([/_.;=&?,:-])(?=[^\s])", "\\1\u200b", t)
        return re.sub(r"(?<=[a-z])(?=[A-Z][a-z])", "\u200b", t)          # camelCase joins

    def tokens(m):
        # HTML entities (&lt; &quot; &#8594; ...) are kept intact; only the text around them gets breaks
        parts = re.split(r"(&#?\w+;)", m.group(0))
        return "".join((x + "\u200b" if i < len(parts) - 1 else x) if re.fullmatch(r"&#?\w+;", x) else plain(x)
                       for i, x in enumerate(parts))
    out = []
    for part in re.split(r"(<[^>]+>)", html):
        out.append(part if part.startswith("<") else LONG_TOKEN.sub(tokens, part))
    return "".join(out)


def dense_tables(html):
    """Tables with 9+ columns get narrower cell padding so they fit the text width."""
    def mark(m):
        head = m.group(0)
        return head.replace("<table>", "<table class='dense'>", 1) if head.count("<th") >= 9 else head
    return re.sub(r"<table>.*?</tr>", mark, html, flags=re.S)


def md(text):
    return dense_tables(soft_breaks(markdown.markdown(text, extensions=["tables", "fenced_code", "sane_lists"])))


def csv_table(path):
    rows = list(csv.reader(path.open()))
    head = "".join(f"<th>{h}</th>" for h in rows[0])
    body = "".join("<tr>" + "".join(f"<td>{c.replace(';', '; ')}</td>" for c in r) + "</tr>" for r in rows[1:])
    return soft_breaks(f"<h2>Traceability matrix</h2><table><tr>{head}</tr>{body}</table>")


def defects_table():
    import json
    raw = subprocess.run(["gh", "issue", "list", "-R", "MTH99910/hpl-ims-sqe", "--state", "all", "--limit", "200",
                          "--json", "number,title,state,labels"], capture_output=True, text=True, check=True).stdout
    rows = []
    for i in sorted(json.loads(raw), key=lambda x: x["number"]):
        labs = {l["name"].split(":")[0]: l["name"].split(":", 1)[1] for l in i["labels"] if ":" in l["name"]}
        rows.append(f"<tr><td>#{i['number']}</td><td>{i['title']}</td><td>{labs.get('severity','')}</td><td>{labs.get('priority','')}</td>"
                    f"<td>{labs.get('status','')} ({i['state'].lower()})</td><td>{labs.get('triage','')}</td><td>{labs.get('cat','')}</td></tr>")
    return ("<h2>Defect log (GitHub Issues)</h2><table><tr><th>#</th><th>Title</th><th>Severity</th><th>Priority</th>"
            "<th>Status</th><th>Triage</th><th>Category</th></tr>" + "".join(rows) + "</table>")


def screenshots():
    """Appendix C: every committed screenshot with a 'Screenshot N (area).' caption (docs/screenshots.csv)."""
    rows = list(csv.DictReader((D / "screenshots.csv").open()))
    out = ["<p>Each screenshot is a committed file in the repository (path under the caption), taken from our own runs: "
           "SonarQube on a local container, the GitHub pull requests, checks and issues of the team repository, and the "
           "Playwright runs of the use-case exploration, the axe-core scans and the access matrix. The tests that produced "
           "them and their plain-text results are in the same folders.</p>"]
    for n, r in enumerate(rows, 1):
        out.append(f"<figure class='shot'><figcaption><b>Screenshot {n} ({r['area']}).</b> {soft_breaks(r['caption'])} "
                   f"<span class='path'>{soft_breaks(r['file'])}</span></figcaption>"
                   f"<img src='file://{ROOT / r['file']}'></figure>")
    return "".join(out)


def evidence():
    items = [
        ("Repository", "https://github.com/MTH99910/hpl-ims-sqe"),
        ("CI runs", "https://github.com/MTH99910/hpl-ims-sqe/actions"),
        ("Pull requests (fix PRs, blocked PR, a11y fix, regeneration demo)", "https://github.com/MTH99910/hpl-ims-sqe/pulls?q=is%3Apr"),
        ("Defects", "https://github.com/MTH99910/hpl-ims-sqe/issues"),
        ("Fix PR F13 (fails before / passes after)", "https://github.com/MTH99910/hpl-ims-sqe/pull/15"),
        ("Fix PR F3 + F4 (fails before / passes after)", "https://github.com/MTH99910/hpl-ims-sqe/pull/16"),
        ("Pull request blocked by the pipeline", "https://github.com/MTH99910/hpl-ims-sqe/pull/17"),
        ("Branch protection of main (export)", "reports/ci/branch-protection-main.json"),
    ]
    files = ["reports/playwright/index.html", "reports/coverage/index.html", "reports/api_coverage.md", "reports/rtm_coverage.md",
             "reports/mutation/", "reports/security/", "reports/security/after-fix/", "reports/ci/", "reports/a11y/before/", "reports/a11y/after/", "reports/screenshots/",
             "tests/team/perf/results/", "docs/figures/"]
    out = "".join(f"<li>{t}: <a href='{u}'>{u}</a></li>" for t, u in items)
    out += "".join(f"<li><code>{f}</code> (in the repository / zip)</li>" for f in files)
    return f"<ul>{out}</ul>"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--set", action="append", default=[])
    a = ap.parse_args()
    values = dict(s.split("=", 1) for s in a.set)
    parts, first, missing, fig_no = [], True, [], 0
    for name, title in CHAPTERS:
        if title:
            cls = "section appendix" if title.startswith("Appendix") else "section"
            parts.append(f"<h1 class='{cls}'>{title}</h1>")
        if name == "rtm_coverage":
            p = ROOT / "reports/rtm_coverage.md"
            if p.exists():
                parts.append("<h2>Requirements coverage</h2>" + md(p.read_text()))
            continue
        if name == "defects":
            parts.append(defects_table()); continue
        if name == "weekly":
            for w in sorted((D / "weekly").glob("*.md")):
                parts.append(md(w.read_text()))
            continue
        if name == "evidence":
            parts.append(evidence()); continue
        if name == "screenshots":
            parts.append(screenshots()); continue
        path = D / name
        if not path.exists():
            missing.append(name); continue
        if name.endswith(".csv"):
            parts.append(csv_table(path)); continue
        text = path.read_text()
        for k, v in values.items():
            text = text.replace("{{" + k + "}}", v)
        html = md(text)
        if first:
            html = f"<div class='cover'>{html}</div>"; first = False
        for fig in FIGS.get(name, []):
            fig_no += 1
            html += (f"<figure><figcaption><b>Figure {fig_no}.</b> {FIG_CAPTIONS[fig]}</figcaption>"
                     f"<img src='file://{D / 'figures' / fig}'></figure>")
        parts.append(html)
    left = re.findall(r"\{\{[A-Z_]+\}\}", "".join(parts))
    if left:
        print("WARNING: unfilled placeholders:", sorted(set(left)))
    if missing:
        print("WARNING: missing chapters:", missing)
    html_path = ROOT / "reports/tmp/report.html"
    html_path.parent.mkdir(parents=True, exist_ok=True)
    html_path.write_text(f"<!doctype html><html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{''.join(parts)}</body></html>")
    js = (f"const {{chromium}}=require('@playwright/test');(async()=>{{const b=await chromium.launch({{channel:'chromium'}});"
          f"const p=await b.newPage();await p.goto('file://{html_path}');await p.pdf({{path:'{Path(a.out).resolve()}',format:'Letter',"
          f"printBackground:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:"
          f"'<div style=\"font-family:Times New Roman,Liberation Serif,serif;font-size:9.5pt;width:100%;text-align:center;margin-bottom:22pt\"><span class=pageNumber></span></div>',"
          f"margin:{{top:\"1.0833in\",bottom:\"1.0833in\",left:\"1.0833in\",right:\"0.9167in\"}}}});await b.close();}})();")
    subprocess.run(["node", "-e", js], cwd=ROOT / "tests/team/e2e", check=True)
    print("PDF written:", Path(a.out).resolve())
    return 0


if __name__ == "__main__":
    sys.exit(main())
