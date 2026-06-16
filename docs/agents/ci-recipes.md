# CI recipes per stack

The CI workflow (`.github/workflows/ci.yml`) is tech-agnostic: it runs
`scripts/test.sh` and publishes a test report. Per project you make two edits:

1. Add a language **setup step** to `ci.yml` above the `Run tests` step.
2. Fill in `scripts/test.sh` with the test command (emitting a report into `reports/`).
3. If the report isn't JUnit XML, adjust the reporter step's `path:` / `reporter:`.

The default reporter step assumes JUnit XML:

```yaml
      - name: Publish test report
        uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Test results
          path: reports/*.xml
          reporter: java-junit
          fail-on-error: false
```

Goal across all recipes: **no extra test/reporter packages** beyond the test
runner itself, using each ecosystem's native report output.

---

## C# / .NET — native TRX, no extra packages

`ci.yml` setup step:

```yaml
      - uses: actions/setup-dotnet@v4
        with:
          dotnet-version: '8.0'
```

`scripts/test.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir -p reports
dotnet test --logger "trx;LogFileName=results.trx" --results-directory reports
```

`ci.yml` reporter step — change two lines (TRX is native, dorny parses it directly):

```yaml
          path: reports/*.trx
          reporter: dotnet-trx
```

---

## TypeScript / JavaScript — Vitest, native JUnit, no extra packages

Vitest's `junit` reporter is built in. (Jest would require the `jest-junit`
package — prefer Vitest to keep the no-extra-packages rule.)

`ci.yml` setup steps:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: npm
      - run: npm ci
```

`scripts/test.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir -p reports
# Keep console output AND emit JUnit by passing two reporters.
npx vitest run --reporter=default --reporter=junit --outputFile=reports/junit.xml
```

Reporter step: leave the default (`reports/*.xml` + `java-junit`).

---

## Python — pytest, native JUnit, no extra packages

pytest's `--junitxml` is built in. (Plain `unittest` would need
`unittest-xml-reporting` — prefer pytest.)

`ci.yml` setup steps:

```yaml
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: pip install -r requirements.txt   # or your dependency install
```

`scripts/test.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir -p reports
pytest --junitxml=reports/junit.xml
```

Reporter step: leave the default (`reports/*.xml` + `java-junit`).

---

## Rust — no native JUnit; pick one

`cargo test` cannot emit JUnit on its own. Two honest options:

### Option 1 — cargo-nextest (recommended if you want the report UI)

`cargo-nextest` is a CI tool/binary, **not** a crate dependency in `Cargo.toml`,
so it doesn't violate "no extra packages" in your project's dependency tree.

Add `.config/nextest.toml`:

```toml
[profile.ci.junit]
path = "junit.xml"
```

`ci.yml` setup steps:

```yaml
      - uses: dtolnay/rust-toolchain@stable
      - uses: taiki-e/install-action@nextest
```

`scripts/test.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir -p reports
cargo nextest run --profile ci
cp target/nextest/ci/junit.xml reports/junit.xml
```

Reporter step: leave the default (`reports/*.xml` + `java-junit`).

### Option 2 — plain cargo test, log-only (zero tooling)

`ci.yml` setup step:

```yaml
      - uses: dtolnay/rust-toolchain@stable
```

`scripts/test.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
cargo test
```

Then **delete the "Publish test report" step** from `ci.yml`. You still get a
pass/fail build from the exit code and full test output in the job log — you
just won't get inline PR annotations. Add Option 1 later if you want them.
