#!/usr/bin/env bash
#
# Tech-agnostic test entry point.
# CI (.github/workflows/ci.yml) runs this on every pull request and on every
# push to main. It is intentionally language-neutral: replace the body below
# with your project's real test command once the stack is chosen.
#
# Convention: write a JUnit XML report into reports/ (the CI reporter step
# reads reports/*.xml to produce inline PR annotations and a Checks summary).
# Almost every test runner can emit JUnit XML:
#
#   pytest --junitxml=reports/junit.xml                         # Python
#   JEST_JUNIT_OUTPUT=reports/junit.xml \
#     npx jest --reporters=default --reporters=jest-junit       # Node / Jest
#   npx vitest run --reporter=junit --outputFile=reports/junit.xml
#   gotestsum --junitfile reports/junit.xml -- ./...            # Go
#   cargo nextest run --profile ci                              # Rust (JUnit profile)
#   ./gradlew test   # writes build/test-results/**/*.xml -> point path at it
#
# See CLAUDE.md -> Engineering rules ("CI first").

set -euo pipefail

mkdir -p reports

echo "::warning::scripts/test.sh is the template stub and has no tests wired in yet."
echo "Replace it with this project's test command (emitting reports/*.xml) before relying on CI."

# Exit 0 so a freshly-generated repo starts green. Flip to 'exit 1' if you'd
# rather force the pipeline red until real tests are added.
exit 0
