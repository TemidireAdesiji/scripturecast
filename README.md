<div align="center">

<img src="assets/icon-win.png" width="96" alt="">

# ScriptureCast

**Scripture on screen as it is spoken.**

A free app for Windows and Mac that listens to a sermon and shows the matching Bible verse to the church, even when the preacher puts it in their own words.

[![Latest release](https://img.shields.io/github/v/release/TemidireAdesiji/scripturecast?label=download&color=d9a441)](https://github.com/TemidireAdesiji/scripturecast/releases/latest)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-2f6f5e)](LICENSE)
![Windows and Mac](https://img.shields.io/badge/runs%20on-Windows%20%7C%20Mac-33424e)
[![Stars](https://img.shields.io/github/stars/TemidireAdesiji/scripturecast?color=33424e)](https://github.com/TemidireAdesiji/scripturecast/stargazers)

[**Download**](https://github.com/TemidireAdesiji/scripturecast/releases/latest) · [User guide](docs/ScriptureCast%20User%20Guide.pdf) · [Report a problem](https://github.com/TemidireAdesiji/scripturecast/issues/new/choose) · [Contribute](CONTRIBUTING.md)

<img src="docs/img/demo.gif" width="900" alt="The app hears three sentences. John 3:16 appears after a spoken reference, Psalm 23:1 after a quotation, and Isaiah 43:2 after a paraphrase.">

<sub>A recording of the app hearing a computer voice. No one chose the verses by hand.</sub>

</div>

## Why it may suit your church

- **It is free.** No account, no subscription and no advertisements.
- **It works without the internet.** Listening and verse finding happen on your computer. No sound leaves it unless you turn on an online service.
- **Verse text is never written by AI.** Every verse comes word for word from a Bible stored on the computer, or from its publisher.
- **A volunteer can run it.** In Approve mode, press Enter to show a verse. In Automatic mode, clear matches appear by themselves.
- **It keeps going.** If the microphone, the internet or a screen fails, the app recovers or carries on without it.

## What it does

| | |
|---|---|
| **Plans the whole service** | Songs, verses, slides and countdowns in one list, with pictures of every slide and one Next button |
| **Finds verses** | Spoken references, quotations, paraphrases, and phrases such as "next verse" |
| **15 Bibles** | KJV, WEB, ASV, BSB and more in English, plus Spanish, French, German, Portuguese, Russian and Dutch |
| **NIV, NLT, NKJV, ESV** | Read from [Crossway](https://api.esv.org) or [API.Bible](https://api.bible) with your church's own free key. New, and not yet tried with a real key |
| **Up to six screens** | Projector, livestream lower bar, speaker's screen and NDI (video over the network), each with its own design |
| **Songs and slides** | 298 public domain hymns, song imports from other church apps, and slides from an outline, PowerPoint or PDF |
| **Learns voices** | Add your church's names, correct the transcript, or have a speaker read a short passage |
| **After the sermon** | Transcript, notes, devotional, quiz and take home page |
| **Also included** | Themes and a theme designer, service timer, scrolling alerts, phone remote, related verses, Greek and Hebrew word meanings |

<img src="docs/img/service.png" alt="The Service page, with the plan on the left, the screen and slide pictures in the middle, and verses heard on the right">

<table>
<tr>
<td width="50%"><img src="docs/img/live.png" alt="The Live page, with a transcript, the verse on screen and a card that asks whether to show the next verse"></td>
<td width="50%"><img src="docs/img/themes.png" alt="Ten built in themes"></td>
</tr>
<tr>
<td align="center"><sub>Approve mode asks before a verse is shown</sub></td>
<td align="center"><sub>Built in themes, which you can change</sub></td>
</tr>
</table>

## Install

1. Open the [latest release](https://github.com/TemidireAdesiji/scripturecast/releases/latest).
2. Download the file for your computer.

| Computer | File |
|---|---|
| Windows 10 or 11 | `windows-x64-setup.exe` |
| Mac with an M1 chip or later | `mac-apple-silicon.zip` |
| Older Mac with an Intel chip | `mac-intel.zip` |

Windows and macOS will warn that the publisher is unknown, because the app does not have a paid publisher certificate yet. The [user guide](docs/ScriptureCast%20User%20Guide.pdf) shows what to press.

3. In the app, open **Settings, Microphone** and download **careful listening** (about 660 MB, once). It makes fewer mistakes, above all with accents.

## How well it works

We measure it and publish the results, including the poor ones.

| Test | Result |
|---|---|
| 90 paraphrased verses kept aside for testing | 87% shown or offered, 77% shown by themselves. No wrong verse was shown by itself, and two were offered |
| 50 announcements and stories with no verse | None led to a verse on screen, two led to an offer |
| 213 recordings of conversation in 29 accent groups | 14% of words misheard |

**This is a young project.** It has not yet been used in a real service, with a real projector or with a real NDI receiver. Try it at a rehearsal first, use Approve mode, and [tell us what happened](https://github.com/TemidireAdesiji/scripturecast/issues/new/choose). The [full test report](docs/ScriptureCast%20Feature%20Checklist%20and%20Test%20Report.pdf) lists what works, what is partly done and what is missing.

## Help it improve

You do not need to write code.

- **Try it with your church's accent** and report verses it missed.
- **Tell us about your equipment:** projector, sound desk, NDI or OBS.
- **Star the repository** if it is useful, so other churches can find it.

Work that needs someone:

- [ ] Languages other than English for listening
- [ ] Sound from NDI
- [ ] Automatic updates
- [ ] More freely licensed Bibles
- [ ] The app's own text in other languages

## For developers

You need [Node.js](https://nodejs.org) 22 or later.

```bash
git clone https://github.com/TemidireAdesiji/scripturecast
cd scripturecast
npm install
npm start
```

| Folder | Contents |
|---|---|
| `src/main` | The app process: listening, screens, storage |
| `src/ui` | What the volunteer and the church see |
| `src/shared` | Verse finding, song and theme code |
| `resources` | Bibles, hymns and the smaller models |
| `tests` | Quick tests and tests that drive the real app |

It is built with Electron, React and TypeScript. Speech runs on [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) with the Kroko and Parakeet models, and search by meaning uses MiniLM. [CONTRIBUTING.md](CONTRIBUTING.md) explains the tests and how releases are made.

## Licence

The code is under the [MIT licence](LICENSE). Bibles, models, fonts and libraries keep their own licences, listed in [THIRD-PARTY.txt](THIRD-PARTY.txt). Your church needs its own licence to show modern songs.
