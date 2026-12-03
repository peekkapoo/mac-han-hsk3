#!/usr/bin/env python3
"""
Tạo kho âm thanh MP3 giọng chuẩn Bắc Kinh (zh-CN-XiaoxiaoNeural) bằng edge-tts.
Lưu vào:
  - resources/audio/pinyin/{syllable}{tone}.mp3
  - resources/audio/vocab/{hanzi}.mp3

Cài đặt trước:
  pip install edge-tts

Ví dụ chạy:
  python scripts/generate_audio.py --scope vocab --limit 50
  python scripts/generate_audio.py --scope all
"""

import argparse
import asyncio
import sqlite3
from pathlib import Path
import re

ROOT_DIR = Path(__file__).resolve().parent.parent
DB_PATH = ROOT_DIR / "data" / "chinese_learning.db"
AUDIO_PINYIN_DIR = ROOT_DIR / "resources" / "audio" / "pinyin"
AUDIO_VOCAB_DIR = ROOT_DIR / "resources" / "audio" / "vocab"

PINYIN_SAMPLES = [
    ("ma1", "妈"), ("ma2", "麻"), ("ma3", "马"), ("ma4", "骂"),
    ("ni3", "你"), ("hao3", "好"), ("nin2", "您"), ("xie4", "谢"),
    ("qi1", "七"), ("ji1", "鸡"), ("xi1", "西"), ("zhi1", "知"),
    ("chi1", "吃"), ("shi1", "诗"), ("ri4", "日"), ("zi1", "资"),
    ("ci4", "次"), ("si4", "四"), ("lv4", "绿"), ("nv3", "女"),
]


async def synthesize_batch(items, out_dir: Path, voice: str, concurrency: int = 4):
    try:
        import edge_tts
    except ImportError:
        print("Chưa cài edge-tts. Chạy: pip install edge-tts")
        return

    out_dir.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(concurrency)

    async def worker(filename: str, text: str):
        target = out_dir / filename
        if target.exists() and target.stat().st_size > 0:
            return
        async with sem:
            try:
                communicate = edge_tts.Communicate(text, voice)
                await communicate.save(str(target))
                print(f"[OK] {target.relative_to(ROOT_DIR)}")
            except Exception as exc:
                print(f"[ERR] {filename}: {exc}")

    await asyncio.gather(*(worker(fn, txt) for fn, txt in items))


def load_vocab_items(limit: int | None):
    if not DB_PATH.exists():
        print(f"Không tìm thấy CSDL tại {DB_PATH}. Hãy chạy `npm run seed` trước.")
        return []
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    rows = cur.execute("SELECT DISTINCT hanzi FROM vocabulary ORDER BY id").fetchall()
    conn.close()
    items = []
    for (hanzi,) in rows:
        clean = re.sub(r'[\\/:*?"<>|]', "", hanzi).strip()
        if clean:
            items.append((f"{clean}.mp3", hanzi))
    if limit is not None:
        items = items[:limit]
    return items


async def main():
    parser = argparse.ArgumentParser(description="Sinh audio MP3 cục bộ cho Mặc Hán")
    parser.add_argument("--scope", choices=["pinyin", "vocab", "all"], default="vocab")
    parser.add_argument("--voice", default="zh-CN-XiaoxiaoNeural")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()

    if args.scope in ("pinyin", "all"):
        pinyin_items = [(f"{k}.mp3", ch) for k, ch in PINYIN_SAMPLES]
        await synthesize_batch(pinyin_items, AUDIO_PINYIN_DIR, args.voice)

    if args.scope in ("vocab", "all"):
        vocab_items = load_vocab_items(args.limit)
        if vocab_items:
            await synthesize_batch(vocab_items, AUDIO_VOCAB_DIR, args.voice)


if __name__ == "__main__":
    asyncio.run(main())
