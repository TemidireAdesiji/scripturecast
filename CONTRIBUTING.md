# Contributing

Thank you for helping. Reports from real services are as useful as code.

## Reporting a problem

[Open an issue](https://github.com/TemidireAdesiji/scripturecast/issues/new/choose). Issues are public, so please do not add recordings, names of members or anything private about your church.

## Changing the code

1. Fork the repository and make a branch.
2. Run `npm install`, then `npm start`.
3. Make one change at a time, with a test where it makes sense.
4. Run `npm run check` (types) and `npm test` (quick tests).
5. Open a pull request that says what changed and how you tried it.

For a large change, open an issue first so we can agree on it.

## Rules that do not change

- Verse text always comes from a stored Bible or its publisher's own service. AI never writes it.
- Text from a publisher's service stays in memory, within the publisher's limits. It never goes to AI, notes, slides or files. No key belongs in this repository.
- Nothing is sent over the internet unless the user has agreed to it.
- A failed microphone, connection or screen must not stop the app.
- A new volunteer must be able to use it without training.
- Only add Bibles, songs, pictures and models whose licence allows it, and list them in `THIRD-PARTY.txt`.

## Tests that drive the app

`npm run test:app` opens the real app. On Linux, run it inside `xvfb-run`. One group also needs the careful listening model: put `encoder.int8.onnx`, `decoder.int8.onnx`, `joiner.int8.onnx` and `tokens.txt` from [this page](https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8) into `build-tmp/speech-careful`. The sound tests use recordings that are not in the repository.

`tools/get_accents.py` and `tools/bench_accents.cjs` compare speech models on accents. `src/shared/learn.ts` holds the voice learning rules.

## Name and packages

The name, id, version and ports are in `app.config.json`. Every package and screen uses it.

Maintainers publish a release from the Actions page: Publish release, then Run workflow. It builds on real Windows and Mac machines. `sh tools/release.sh` builds every package on Linux.

The packages have no publisher certificate. Removing the security warnings needs a Windows code signing certificate and an Apple Developer ID.
