#!/usr/bin/env python3
from __future__ import annotations

import argparse
import sys
from pathlib import Path


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Convert profile PDF files to Markdown using markitdown."
    )
    parser.add_argument(
        "inputs",
        nargs="*",
        help="PDF files to convert. Defaults to all PDFs under ./profiles.",
    )
    parser.add_argument(
        "--output-dir",
        default=str(Path("job_applications") / "profile_md"),
        help="Directory for generated Markdown files.",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Overwrite existing Markdown outputs.",
    )
    return parser


def get_markitdown():
    try:
        from markitdown import MarkItDown  # type: ignore
    except ImportError as exc:
        raise SystemExit(
            "markitdown is not installed. Install it first, for example: pip install markitdown"
        ) from exc
    return MarkItDown


def resolve_inputs(raw_inputs: list[str], repo_root: Path) -> list[Path]:
    if raw_inputs:
        pdfs = [Path(item).expanduser().resolve() for item in raw_inputs]
    else:
        pdfs = sorted((repo_root / "profiles").glob("*.pdf"))

    missing = [str(path) for path in pdfs if not path.exists()]
    if missing:
        raise SystemExit(f"Missing PDF input(s): {', '.join(missing)}")

    return pdfs


def extract_markdown_text(result: object) -> str:
    for attr in ("text_content", "markdown", "text"):
        value = getattr(result, attr, None)
        if isinstance(value, str) and value.strip():
            return value.strip()
    raise RuntimeError("markitdown returned no markdown text content.")


def convert_pdf(markitdown_cls, pdf_path: Path, output_path: Path) -> None:
    converter = markitdown_cls()
    result = converter.convert(str(pdf_path))
    body = extract_markdown_text(result)
    header = [
        f"# {pdf_path.stem}",
        "",
        f"Source PDF: `{pdf_path}`",
        "",
    ]
    output_path.write_text("\n".join(header) + body + "\n", encoding="utf-8")


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    output_dir = Path(args.output_dir).expanduser()
    if not output_dir.is_absolute():
        output_dir = repo_root / output_dir
    output_dir.mkdir(parents=True, exist_ok=True)

    pdfs = resolve_inputs(args.inputs, repo_root)
    markitdown_cls = get_markitdown()

    written = []
    for pdf_path in pdfs:
        output_path = output_dir / f"{pdf_path.stem}.md"
        if output_path.exists() and not args.overwrite:
            print(f"skip {output_path} (already exists)")
            continue
        convert_pdf(markitdown_cls, pdf_path, output_path)
        written.append(output_path)
        print(f"wrote {output_path}")

    if not written:
        print("No Markdown files were written.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

