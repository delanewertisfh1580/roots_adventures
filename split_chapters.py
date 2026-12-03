#!/usr/bin/env python3
"""Разбивает Priklyuchenia_Rutsa.docx на отдельные .md файлы по главам.

Структура результата:
    Приключения Руца/Часть первая/Глава 01.md ...
    Приключения Руца/Часть вторая/Глава 01.md ...
    Приключения Руца/Эпилог/Эпилог.md

Текст глав сохраняется дословно, заголовки берутся из рукописи как есть.
"""
import html
import re
import zipfile
from pathlib import Path

SRC = Path("Priklyuchenia_Rutsa.docx")
OUT = Path("Приключения Руца")

PART_RE = re.compile(r"^Часть\s+[а-яё]+\.?$", re.IGNORECASE)
CHAP_RE = re.compile(r"^Глава\b")
EPILOG_RE = re.compile(r"^Эпилог\b", re.IGNORECASE)


def paragraphs(path: Path) -> list[str]:
    xml = zipfile.ZipFile(path).read("word/document.xml").decode("utf-8")
    result = []
    for p in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S):
        p = p.replace("<w:tab/>", "\t").replace("<w:br/>", "\n")
        text = html.unescape(re.sub(r"<[^>]+>", "", p))
        text = text.replace("\u00a0", " ").strip()
        result.append(text)
    return result


def slug(heading: str) -> str:
    """Имя файла: как в рукописи, числа дополнены нулём для сортировки."""
    name = re.sub(r"^Глава\s+(\d+)$", lambda m: f"Глава {int(m.group(1)):02d}", heading)
    name = re.sub(r"[\\/:*?\"<>|]", "-", name).strip().rstrip(".")
    return name


def body(lines: list[str]) -> str:
    out = []
    for line in lines:
        if not line:
            if out and out[-1] != "":
                out.append("")
            continue
        out.append(line)
    while out and out[-1] == "":
        out.pop()
    return "\n\n".join(out)


def main() -> None:
    lines = paragraphs(SRC)

    part = None
    chapter = None
    buf: list[str] = []
    written = []

    def flush() -> None:
        if chapter is None:
            return
        text = body(buf)
        if not text:
            return
        directory = OUT / part if part else OUT
        directory.mkdir(parents=True, exist_ok=True)
        target = directory / f"{slug(chapter)}.md"
        target.write_text(f"# {chapter}\n\n{text}\n", encoding="utf-8")
        written.append((target, chapter))

    for line in lines:
        if PART_RE.match(line):
            flush()
            chapter, buf = None, []
            part = line.strip().rstrip(".")
            continue
        if EPILOG_RE.match(line):
            flush()
            part = None  # эпилог кладём в корень книги
            chapter, buf = line.strip(), []
            continue
        if CHAP_RE.match(line):
            flush()
            chapter, buf = line.strip(), []
            continue
        if chapter is not None:
            buf.append(line)
    flush()

    for target, heading in written:
        words = len(re.findall(r"\w+", target.read_text(encoding="utf-8")))
        print(f"{target}  ({words} слов)  <- {heading!r}")
    print(f"\nВсего файлов: {len(written)}")


if __name__ == "__main__":
    main()
