"""Verify published bytes, alignment, decode, duration and levels for every Mandarin clip."""
import hashlib
import io
import json
import os
from pathlib import Path
import numpy as np
import soundfile as sf

published = Path("public/assets/data/mandarin.js").read_text("utf8")
audio = json.loads(published.removeprefix("window.JP_MANDARIN=").strip().removesuffix(";"))
rows = json.loads(Path("artifacts/mandarin.json").read_text("utf8"))
plan = json.loads(Path("artifacts/zh-plan.json").read_text("utf8"))
assert rows.keys() == audio["index"].keys()
lookup = {}
for word_id, texts in rows.items():
    for slot, text in zip(audio["index"][word_id], texts, strict=True):
        spoken, key = plan[text]
        assert hashlib.sha256(spoken.encode()).hexdigest() == key
        assert lookup.setdefault(slot, (key, spoken)) == (key, spoken)

checked = 0
rates = []
for url, positions in zip(audio["packs"], audio["offsets"], strict=True):
    path, version = url.split("?v=")
    pack = Path("public", path).read_bytes()
    assert hashlib.sha256(pack).hexdigest()[:16] == version
    assert positions[-1] == len(pack)
    for start, end in zip(positions, positions[1:]):
        key, spoken = lookup[checked]
        clip = pack[start:end]
        assert clip == Path(os.environ["ZH"], "baker", key+".mp3").read_bytes()
        x, rate = sf.read(io.BytesIO(clip))
        assert rate == 22050 and x.ndim == 1 and .15 < len(x)/rate < 36, spoken
        assert .005 < np.sqrt(np.mean(x*x)) < .6 and np.max(np.abs(x)) < 1.3, spoken
        rates.append((len(x)/rate/max(1,len(spoken)-1), spoken))
        checked += 1

assert checked == len(lookup)
Path("artifacts/mandarin-durations.json").write_text(json.dumps(sorted(rates), ensure_ascii=False), "utf8")
print("Checked MP3 alignment, decoded samples and levels for", checked, "recordings")
