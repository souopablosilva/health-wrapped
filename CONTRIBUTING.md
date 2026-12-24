# Contributing

Thanks for helping. Please keep these rules:

1. **Never commit real health data.** Use `npm run fixtures` or `scripts/make-fixture.ts` to generate synthetic exports. Screenshots and docs must use demo/fictional data only.
2. **Privacy stays intact.** Do not add network calls, analytics, external fonts or storage. The E2E test fails if any request leaves localhost.
3. **Strings are bilingual.** Add every UI string to both `src/i18n/pt-BR.ts` and `src/i18n/en.ts`; `tests/i18n.test.ts` checks parity.
4. **Parser logic stays pure.** `streaming-xml.ts`, `dedup.ts` and `analytics.ts` must not touch the DOM, so they remain unit-testable.
5. **Mobile-first CSS.** Base styles target 360 px and expand with `min-width`.

Before opening a pull request:

```bash
npm run typecheck && npm test && npm run build && npm run test:e2e
```
