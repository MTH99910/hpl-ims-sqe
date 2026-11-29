#!/usr/bin/env bash
# Build the final submission: Project_<Roll1>_<Roll2>_<Roll3>_<Section>.pdf and .zip (course section 6).
#   scripts/team/package_submission.sh [out_dir]
# The PDF is built from this checkout, which must be clean and equal to origin/main.
# The zip is a FRESH clone of the public repository (all branches as remote refs, .git included).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$(realpath -m "${1:-$ROOT/../submission}")"
NAME="Project_24I-3087_24I-3001_24I-3057_B"
REPO="https://github.com/MTH99910/hpl-ims-sqe.git"
cd "$ROOT"
git fetch -q origin
if [ -n "$(git status --porcelain)" ] || [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  echo "ERROR: checkout is not clean or not at origin/main" >&2; exit 1
fi
mkdir -p "$OUT"; rm -rf "$OUT/$NAME" "$OUT/$NAME.zip" "$OUT/$NAME.pdf"
.venv/bin/python scripts/team/build_report.py --out "$OUT/$NAME.pdf"
git clone -q "$REPO" "$OUT/$NAME"
git -C "$OUT/$NAME" fetch -q origin '+refs/heads/*:refs/remotes/origin/*'
(cd "$OUT" && zip -qr "$NAME.zip" "$NAME")
rm -rf "$OUT/$NAME"
# verification
CHECK="$(mktemp -d)"; unzip -q "$OUT/$NAME.zip" -d "$CHECK"
echo "commit in zip : $(git -C "$CHECK/$NAME" log -1 --format='%h %s')"
echo "main in local : $(git log -1 --format='%h %s')"
echo "branches      : $(git -C "$CHECK/$NAME" branch -r | grep -vc HEAD)"
echo "commits       : $(git -C "$CHECK/$NAME" rev-list --count HEAD)"
rm -rf "$CHECK"
ls -l "$OUT/$NAME.pdf" "$OUT/$NAME.zip"
