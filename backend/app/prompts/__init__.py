from functools import lru_cache
from pathlib import Path


@lru_cache
def load_prompt(name: str) -> str:
    """Shared safety rules followed by the feature's own instructions."""
    folder = Path(__file__).parent
    return "\n\n".join((folder / f"{part}.md").read_text(encoding="utf-8").strip() for part in ("_rules", name))
