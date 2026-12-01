# Authored application coverage

Use Node 24 or newer and install only the isolated, pinned coverage tools:

```sh
npm ci --prefix tools/coverage --ignore-scripts --no-audit
node tools/coverage/run.mjs
```

An optional output filename collects detailed counters and must not exist.
The report covers all three authored runtime modules, including the original
rules suite and controller tests with synthetic DOM, storage and clock inputs.
CSS-only imports are replaced with no-ops: this is not browser or visual testing.
The runner is report-only and does not replace the existing build or browser jobs.
