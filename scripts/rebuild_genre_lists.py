#!/usr/bin/env python3
"""rebuild_genre_lists.py

Backup songs.json, reset git to origin/main, read songs.json, split entries
by top-level genre keys, produce genre_<genre>.json and missing_<genre>.json,
write summary.json, commit and push.
"""

import json
import os
import shutil
import subprocess
import datetime

REPO_ROOT = r"D:/Projekte/Gesellschaftsspiele2"
PUBLIC_DIR = os.path.join(REPO_ROOT, "games/kenn-den-song/public")
SCRIPTS_DIR = os.path.join(REPO_ROOT, "scripts")

GENERICATYPES = [
    "international",
    "deutsch",
    "klassik",
    "soundtrack",
    "allgemeine",
    "weihnachten",
    "onehitwonder",
]


def backup_songs():
    """Backup current songs.json to /tmp/songs.json.bak-YYYYMMDD-HHMMSS."""
    songs_path = os.path.join(PUBLIC_DIR, "songs.json")
    backup_date = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_path = f"/tmp/songs.json.bak-{backup_date}"
    shutil.copy2(songs_path, backup_path)
    print(f"Backup written to {backup_path}")


def git_reset():
    """Reset working tree: checkout HEAD -- songs.json, hard-reset origin/main, clean."""
    subprocess.run(
        ["git", "checkout", "HEAD --", "games/kenn-den-song/public/songs.json"],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        ["git", "reset", "--hard", "origin/main"],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        ["git", "clean", "-fd"],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print("Git reset done.")


def process_genre(songs_data, genre):
    """Return (kept_list, omitted_list) for a given genre key."""
    entries = songs_data.get(genre, [])
    kept = []
    omitted = []
    for e in entries:
        title = e.get("title")
        artist = e.get("artist")
        year = e.get("year")
        tags = e.get("tags", [])
        videoId = e.get("videoId")
        core_ok = (
            bool(title)
            and bool(artist)
            and (isinstance(year, (int, float)) or str(year).strip() != "")
            and isinstance(tags, list)
            and len(tags) >= 1
            and isinstance(videoId, str)
            and videoId.strip() != ""
        )
        if core_ok:
            kept.append({
                "title": title,
                "artist": artist,
                "year": year,
                "tags": tags,
                "videoId": videoId,
                "guessable": True,
            })
        else:
            omitted.append(e)
    return kept, omitted


def main():
    # Step 1: backup current songs.json
    backup_songs()

    # Step 2: reset git
    git_reset()

    # Load songs.json (after reset)
    with open(os.path.join(PUBLIC_DIR, "songs.json"), "r", encoding="utf-8") as f:
        songs_data = json.load(f)

    # Process each genre
    summary_total = {}
    summary_kept = {}
    summary_omitted = {}

    for genre in GENERICATYPES:
        kept, omitted = process_genre(songs_data, genre)
        total = len(songs_data.get(genre, []))
        summary_total[genre] = total
        summary_kept[genre] = len(kept)
        summary_omitted[genre] = len(omitted)
        # Write genre file
        out_dir = os.path.join(PUBLIC_DIR, "genre_")
        os.makedirs(out_dir, exist_ok=True)
        out_file = os.path.join(out_dir, f"genre_{genre}.json")
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump(kept, f, ensure_ascii=False, indent=2)
        miss_file = os.path.join(out_dir, f"missing_{genre}.json")
        with open(miss_file, "w", encoding="utf-8") as f:
            json.dump(omitted, f, ensure_ascii=False, indent=2)
        print(f"{genre}: kept={len(kept)} omitted={len(omitted)} total={total}")

    # Build summary.json
    summary = {
        "total_entries_processed_per_genre": summary_total,
        "kept_entries_per_genre": summary_kept,
        "omitted_entries_per_genre": summary_omitted,
    }
    summary_path = os.path.join(PUBLIC_DIR, "summary.json")
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print(f"Summary written to {summary_path}")

    # Stage new/changed files and commit
    subprocess.run(
        ["git", "add", "-A"],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.run(
        ["git", "commit", "-m", "chore(kenn-den-song): rebuild genre lists, filter incomplete songs"],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print("Committed.")
    subprocess.run(
        ["git", "push", "origin/main"],
        cwd=REPO_ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print("Pushed.")

    # Verify git status is clean
    result = subprocess.run(
        ["git", "status", "--short"],
        cwd=REPO_ROOT,
        stdout=subprocess.PIPE,
        text=True,
    )
    print("Git status after commit/push:")
    print(result.stdout)


if __name__ == "__main__":
    main()
