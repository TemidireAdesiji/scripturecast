# ScriptureCast

Desktop app for churches. It listens to a sermon and shows the matching Bible verse on a second screen.

- Change the name, id, version and ports in `app.config.json`. Every package and screen uses it.
- `npm install`, then `npm start` runs the app.
- `npm run check` checks types. `npm test` runs the quick tests. `npm run test:app` runs the app tests (on Linux, inside `xvfb-run`).
- To publish a release, open Actions on GitHub, choose Publish release and press Run workflow. It builds on real Windows and Mac machines and uses the account's GitHub Actions allowance.
- `sh tools/release.sh` builds the packages into `release/`.
- `src/main` is the app process, `src/ui` the screens, `src/shared` the verse finding code, `resources` the Bibles and models.

## Signing

The packages have no publisher certificate. To remove the security warnings you need a Windows code signing certificate and an Apple Developer ID. On a Mac, sign the app in `out/` with your Developer ID and send it to Apple for notarisation before you zip it. The app needs the audio input entitlement when the hardened runtime is on.

## Speech models

The careful listening model (650 MB) is not in this repository. Put `encoder.int8.onnx`, `decoder.int8.onnx`, `joiner.int8.onnx` and `tokens.txt` from https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 into `build-tmp/speech-careful` to run the tests. In the app, the Download button gets the same files. `tools/get_accents.py` and `tools/bench_accents.cjs` compare models on accents. `src/shared/learn.ts` holds the voice learning rules, and `src/main/voices.ts` keeps the speakers.

## Documents

- [User guide](docs/ScriptureCast%20User%20Guide.pdf)
- [Feature checklist and test report](docs/ScriptureCast%20Feature%20Checklist%20and%20Test%20Report.pdf)
- [Licences and credits](LICENCES.txt) for the Bibles, models and libraries used
