# Duncit portal tutorial videos

Feature-by-feature tutorial videos for the seven staff portals, in English and Hindi, each 3 minutes or shorter.
They are the content of the Learning portal (`learning.duncit.com`). Plans and audits live outside the repo; this folder holds the finished output.

| File | What it is |
|---|---|
| `BUGS.md` | Bugs found while recording, with portal, video ID, steps and severity |
| `SUGGESTIONS.md` | Improvement ideas found while recording |
| `LEDGER.md` | Progress per video: English, Hindi, renditions, QA, `needs_decision` |
| `<portal>/<playlist>/<ID>/` | One folder per video, see below |
| `<portal>/index.md`, `<portal>/<playlist>/index.md` | Playlist indexes: ID, EN and HI titles, duration, summary, chapters, "what is shown where" |

## One video folder

```
CRM-001/
  CRM-001.en.1080p.mp4  .720p  .480p  .360p      (H.264 + AAC, 30 fps, Duncit watermark)
  CRM-001.hi.1080p.mp4  .720p  .480p  .360p
  CRM-001.en.srt  .vtt  .transcript.txt  .transcript.json  chapters.en.json
  CRM-001.hi.srt  .vtt  .transcript.txt  .transcript.json  chapters.hi.json
  thumbnail.jpg  description.txt  meta.json
```

## Rules the videos follow

- Recorded read-only on the live portal. Nothing was saved, sent, called, paid or deleted.
- Personal data (names, phones, emails, addresses) is masked. Passwords are never shown.
- Staff-only content: these show internal screens. Do not share them outside the company.

## Git and file size

The video files are large (about 13 MB for one 3-minute 1080p video, roughly twice that with the lower resolutions, about 1,300 videos in total).
`videos/.gitignore` keeps the binaries (`*.mp4`) out of commits so a stray `git add -A` cannot push gigabytes.
The text files (indexes, subtitles, transcripts, ledger, bugs, suggestions) are small and are committed normally.
Decide where the binaries live before removing that ignore line: Git LFS, GitHub release assets, or the VPS media store that the Learning portal already uses.
This repository is public, so internal portal screens must not be pushed to it as plain files.
