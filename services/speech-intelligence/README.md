# Duncit Speech Intelligence

Self-hosted speech to text (Faster-Whisper) behind a private HTTP API. The Duncit
server is its only client; nothing here is reachable from the internet.

```
CRM calls, Reel Studio, Ask Duncit and Intel voice, Tech > Transcription Studio, MCP
        │
server/src/modules/ai/speech   provider interface, queue (Mongo), transcripts, analysis
        │  x-internal-key, file streamed
whisper:8000 (this service)    FFmpeg → pieces cut at silence → Faster-Whisper → JSON
        └─ /data (settings, key hashes, results)   /models (downloaded models)
```

- The service never fetches anything: recordings are streamed to it, and FFmpeg is
  fenced to local files and a list of containers.
- Two lanes: recordings wait while the machine is busy; a voice message never does.
- Settings arrive from the Tech portal (`PUT /v1/config`) and survive a restart.
- Live test (`POST /v1/models/{name}/live`, Tech > Speech Intelligence > Live Test): up to
  30 seconds of raw 16 kHz 16-bit mono sound in, what that model heard out, nothing kept.
  The active model is the one already loaded; any other downloaded one is held beside it
  while there is memory for both, gives way to real work, and is dropped after two idle
  minutes. One piece is read at a time. The container's 8 GB limit is what lets the largest
  model be tested beside the active one.
- The first key is made on the host by the deploy (`whisper.env`); the server then
  replaces it with its own. Only hashes are stored.

## Benchmark (2026-12-01, production host, 4 of 8 vCPU EPYC 9354P, int8, beam 5)

| Model | Memory | Hindi WER / CER | Hindi speed | English WER | English speed |
|---|---|---|---|---|---|
| small | 1.1 GB | 54.7% / 27.3% | 0.44x | 6.5% | 0.22x |
| **turbo** (default) | 1.9 GB | 30.9% / 12.4% | 0.69x | 5.1% | 0.62x |

FLEURS test recordings, 40 clips each; speed is processing time over playing time
(below 1 is faster than real time), measured while production was running.
OpenSLR 104 (Hinglish) scored 84.9% (small) and 69.2% (turbo) WER and ran slower than
real time, but its reference spells English words in Latin script while the model
writes Devanagari, so treat that as a lower bound. `turbo` cannot translate.
Reproduce with `benchmark/prepare.py` and `benchmark/run.py`.

## Run

```
pip install -r requirements-dev.txt && python -m pytest --cov   # needs ffmpeg
docker build -t duncit-speech-intelligence .
docker build --build-arg EXTRAS="gpu" .            # NVIDIA
docker build --build-arg EXTRAS="diarization" .    # speakers; needs HF_TOKEN in the container
```

A separate machine: run the image there with `WHISPER_INTERNAL_API_KEY`, and set Base
URL and Internal key in Tech > Environment Variables > Speech Intelligence / Whisper.

## Roll back

Switch `Enabled` off in that entry. Every feature goes back to the provider it used
before; nothing needs a redeploy and no transcript is lost.
