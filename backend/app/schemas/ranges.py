from datetime import date, timedelta
from typing import Literal

RangeKey = Literal["1w", "1m", "3m", "1y", "all"]
RANGE_DAYS: dict[RangeKey, int] = {"1w": 7, "1m": 30, "3m": 90, "1y": 365}


def range_start(key: RangeKey, today: date) -> date | None:
    """First day of the range, which includes today. None means everything."""
    return today - timedelta(days=RANGE_DAYS[key] - 1) if key in RANGE_DAYS else None
