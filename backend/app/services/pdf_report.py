"""Draws a report as a PDF: ReportLab for the page, matplotlib for the charts. Calculates nothing."""
from collections.abc import Callable, Sequence
from io import BytesIO
from math import floor
from pathlib import Path
from threading import Lock
from xml.sax.saxutils import escape

import matplotlib
from matplotlib.figure import Figure
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.schemas.reports import Report, Totals

LB_PER_KG = 2.2046226218
BAR, LINE = "#e8650c", "#16a2c0"
INK, MUTED, GRID = "#1c1b1d", "#6b6462", "#e3dfdd"

# DejaVu ships with matplotlib and covers far more letters than the built-in PDF fonts.
FONTS = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
pdfmetrics.registerFont(TTFont("Body", FONTS / "DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("Body-Bold", FONTS / "DejaVuSans-Bold.ttf"))
pdfmetrics.registerFontFamily("Body", normal="Body", bold="Body-Bold", italic="Body", boldItalic="Body-Bold")

TITLE = ParagraphStyle("title", fontName="Body-Bold", fontSize=18, leading=24, textColor=INK)
HEADING = ParagraphStyle("heading", fontName="Body-Bold", fontSize=11, leading=15, textColor=INK, spaceBefore=10, spaceAfter=4)
BODY = ParagraphStyle("body", fontName="Body", fontSize=9, leading=13, textColor=INK)
NOTE = ParagraphStyle("note", parent=BODY, fontSize=8, leading=11, textColor=MUTED)

DASH = "–"
drawing = Lock()  # matplotlib is not thread-safe, and FastAPI runs these routes in threads


class Units:
    """Weights are stored in kg and shown in the reader's unit."""

    def __init__(self, unit: str):
        self.unit, self.factor = unit, LB_PER_KG if unit == "lb" else 1

    def value(self, kg: float) -> float:
        return kg * self.factor

    def text(self, kg: float | None, decimals: int = 1, sign: bool = False) -> str:
        if kg is None:
            return DASH
        return f"{number(self.value(kg), '', sign, decimals)} {self.unit}"


def day_text(day) -> str:
    return f"{day.day} {day:%b}"


def part_label(part: Totals, weekly: bool) -> str:
    if weekly:
        return f"{part.start:%a} {part.start.day}"
    if part.start == part.end:
        return day_text(part.start)
    return f"{part.start.day}–{day_text(part.end)}"


def number(value: float | None, suffix: str = "", sign: bool = False, decimals: int = 0) -> str:
    if value is None:
        return DASH
    # Halves go up, as in Math.round, so that the PDF and the app show the same number.
    value = floor(value * 10**decimals + 0.5) / 10**decimals or 0  # no "-0"
    return f"{value:{'+' if sign and value else ''},.{decimals}f}{suffix}"


def stat_rows(report: Report, units: Units) -> list[list[str]]:
    now, before = report.metrics.current, report.metrics.previous

    def row(label: str, key: str, show: Callable[..., str]) -> list[str]:
        a, b = getattr(now, key), getattr(before, key)
        change = DASH if a is None or b is None else show(a - b, sign=True)
        return [label, show(a), show(b), change]

    def volume(kg, sign=False):
        return units.text(kg, 0, sign)

    def kcal(value, sign=False):
        return number(value, " kcal", sign)

    def percent(value, sign=False):
        return number(value, " points" if sign else "%", sign)

    rows = [
        row("Workouts", "sessions", number), row("Working sets", "working_sets", number),
        row("Total volume", "volume_kg", volume), row("Personal records", "prs", number),
        row("Average calories per logged day", "avg_calories", kcal),
        row("Days with food logged", "logged_food_days", number),
        row("Adherence (within 10% of target)", "adherence_percent", percent),
        row("Weight at the start", "weight_start_kg", units.text), row("Weight at the end", "weight_end_kg", units.text),
        row("Average weight", "weight_avg_kg", units.text),
        ["Weight change in the period", units.text(now.weight_change_kg, sign=True),
         units.text(before.weight_change_kg, sign=True), DASH],
        row("Longest logging streak (days)", "best_streak_days", number),
    ]
    if report.metrics.volume_change_percent is not None:
        rows[2][3] += f" ({number(report.metrics.volume_change_percent, '%', sign=True)})"
    return rows


def data_table(rows: Sequence[Sequence[str]], widths: Sequence[float]) -> Table:
    table = Table([list(row) for row in rows], colWidths=widths, repeatRows=1)
    table.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, -1), "Body", 8.5), ("FONT", (0, 0), (-1, 0), "Body-Bold", 8),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK), ("TEXTCOLOR", (0, 0), (-1, 0), MUTED),
        ("ALIGN", (1, 0), (-1, -1), "RIGHT"), ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor(GRID)),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (0, -1), 0), ("RIGHTPADDING", (-1, 0), (-1, -1), 0)]))
    return table


def chart(draw: Callable, height_mm: float = 52) -> Image:
    width_mm = 169
    figure = Figure(figsize=(width_mm / 25.4, height_mm / 25.4), dpi=200, layout="constrained")
    axes = figure.subplots()
    axes.spines[["top", "right", "left"]].set_visible(False)
    axes.spines["bottom"].set_color(GRID)
    axes.tick_params(colors=MUTED, labelsize=7, length=0)
    axes.set_axisbelow(True)
    draw(axes)
    png = BytesIO()
    figure.savefig(png, format="png")
    png.seek(0)
    return Image(png, width=width_mm * mm, height=height_mm * mm)


def columns(labels: Sequence[str], values: Sequence[float], target: Sequence[float | None] = ()) -> Callable:
    def draw(axes):
        axes.bar(range(len(values)), values, width=0.45, color=BAR)
        axes.set_xticks(range(len(labels)), labels)
        axes.set_xlim(-0.6, len(labels) - 0.4)
        axes.margins(y=0.1)
        axes.grid(axis="y", color=GRID, linewidth=0.6)
        axes.yaxis.set_major_formatter(lambda value, _: f"{value:,.0f}")
        if any(target):
            axes.step(range(len(target)), [t if t is not None else float("nan") for t in target], where="mid",
                      color=MUTED, linewidth=1.2, linestyle=(0, (6, 4)), label="Target")
            axes.legend(loc="lower right", bbox_to_anchor=(1, 1), fontsize=7, frameon=False, labelcolor=MUTED)
    return draw


def ranked_bars(labels: Sequence[str], values: Sequence[float]) -> Callable:
    def draw(axes):
        bars = axes.barh(range(len(values)), values, height=0.5, color=BAR)
        axes.bar_label(bars, labels=[number(value) for value in values], padding=3, fontsize=7, color=INK)
        axes.set_yticks(range(len(labels)), labels)
        axes.invert_yaxis()
        axes.set_xticks([])
        axes.margins(x=0.1)
        axes.spines["bottom"].set_visible(False)
    return draw


def weight_line(labels: Sequence[str], values: Sequence[float | None]) -> Callable:
    def draw(axes):
        known = [(i, value) for i, value in enumerate(values) if value is not None]
        axes.plot(*zip(*known), color=LINE, linewidth=1.8, marker="o", markersize=4.5)
        last, value = known[-1]
        axes.annotate(number(value, decimals=1), (last, value), xytext=(0, 6), textcoords="offset points", ha="center",
                      fontsize=7, color=INK)
        axes.set_xticks(range(len(labels)), labels)
        axes.set_xlim(-0.6, len(labels) - 0.4)
        axes.margins(y=0.3)
        axes.grid(axis="y", color=GRID, linewidth=0.6)
        axes.yaxis.set_major_formatter(lambda tick, _: f"{tick:.1f}")
    return draw


def render_pdf(report: Report, name: str, unit: str) -> bytes:
    units = Units(unit)
    metrics, weekly = report.metrics, report.period == "week"
    parts, labels = metrics.parts, [part_label(part, weekly) for part in metrics.parts]
    each = "day" if weekly else "week"

    def section(title: str, *content) -> KeepTogether:
        return KeepTogether([Paragraph(title, HEADING), *content])

    def missing(what: str) -> Paragraph:
        return Paragraph(f"No {what} logged in this period.", NOTE)

    title = "Weekly report" if weekly else "Monthly report"
    heading = f"{day_text(report.start)} – {day_text(report.end)} {report.end.year}"
    story = [Paragraph(f"LiftIQ · {title}", TITLE),
             Paragraph(escape(" · ".join(filter(None, [name, heading]))), BODY)]
    if not report.complete:
        story.append(Paragraph(f"This {report.period} is not over yet, and it is compared with a complete one.", NOTE))
    if report.ai_summary:
        story.append(section("Summary", Paragraph(escape(report.ai_summary).replace("\n", "<br/>"), BODY)))
    story += [Spacer(1, 6), data_table(
        [["", f"This {report.period}", f"{report.period.capitalize()} before", "Change"], *stat_rows(report, units)],
        [67 * mm, 32 * mm, 32 * mm, 38 * mm])]

    with drawing:
        has_volume = metrics.current.volume_kg > 0
        story.append(section(
            f"Training volume per {each} ({unit})",
            chart(columns(labels, [units.value(p.volume_kg) for p in parts])) if has_volume else missing("weighted sets")))
        muscles = [m for m in metrics.muscles if m.volume_kg > 0]
        if muscles:
            names = [m.muscle_group.value.replace("_", " ").capitalize() for m in muscles]
            story.append(section(
                f"Volume by muscle group ({unit})",
                chart(ranked_bars(names, [units.value(m.volume_kg) for m in muscles]), height_mm=10 + 6 * len(muscles))))
        story.append(section(
            "Calories per day" if weekly else "Average calories per logged day, by week",
            chart(columns(labels, [p.avg_calories or 0 for p in parts], [p.avg_target_calories for p in parts]))
            if metrics.current.logged_food_days else missing("food")))
        story.append(section(
            f"Body weight ({unit})" if weekly else f"Average body weight by week ({unit})",
            chart(weight_line(labels, [p.weight_avg_kg and units.value(p.weight_avg_kg) for p in parts]))
            if metrics.current.weigh_ins else missing("weigh-ins")))

    story.append(section(f"Every {each}", data_table(
        [[each.capitalize(), "Workouts", "Sets", "Volume", "PRs", "Avg kcal", "Avg weight"],
         *([label, number(p.sessions), number(p.working_sets), units.text(p.volume_kg, 0), number(p.prs),
            number(p.avg_calories), units.text(p.weight_avg_kg)] for label, p in zip(labels, parts))],
        [29 * mm, 22 * mm, 17 * mm, 31 * mm, 15 * mm, 25 * mm, 30 * mm])))
    story += [Spacer(1, 8), Paragraph(
        "Volume is weight × reps of working sets. Warm-ups are not counted. Adherence only counts days with food logged "
        "and an active plan. LiftIQ gives estimates, not medical advice.", NOTE)]

    def footer(canvas, document):
        canvas.setFont("Body", 7.5)
        canvas.setFillColor(MUTED)
        canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {document.page}")

    output = BytesIO()
    SimpleDocTemplate(output, pagesize=A4, title=f"LiftIQ {title.lower()} {report.start}", author="LiftIQ",
                      leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm,
                      ).build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()
