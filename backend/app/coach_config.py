"""Every threshold of the coach in one place. The rules are in services/coach_rules.py."""

# Progressive overload (double progression): first more reps, then more weight
REP_MIN, REP_MAX = 8, 12
MIN_RIR_TO_ADD_WEIGHT = 2
MAX_INCREASE = 0.10  # a suggestion is never more than 10% above the last top set
LONG_BREAK_DAYS = 28  # after this, repeat the last workout before progressing

# Strength plateau: the best e1RM has not risen by 1% over 4 workouts and 3 weeks
PLATEAU_MIN_SESSIONS = 4
PLATEAU_MIN_DAYS = 21
PLATEAU_MIN_GAIN = 0.01
PLATEAU_LOOKBACK_DAYS = 56  # older workouts say nothing about now
DELOAD = 0.10

# Weight plateau: the 7-day average moved less than 0.2 kg in 21 days, with a goal to lose or gain
WEIGHT_PLATEAU_DAYS = 21
WEIGHT_PLATEAU_KG = 0.2
WEIGHT_PLATEAU_SLACK_DAYS = 7  # how far the first and last weigh-in may be from the ideal days
WEIGHT_PLATEAU_MIN_WEIGH_INS = 4

# What is looked at
RECENT_DAYS = 28  # exercises trained since then get a suggestion
MAX_EXERCISES = 30
HISTORY_SESSIONS = 24
CHAT_HISTORY_MESSAGES = 10
CHAT_WORKOUTS = 3
CHAT_LIFTS = 12

# AI notes. The rules are ready at once, so nobody waits long for the wording.
NOTES_DEADLINE_SECONDS = 25
RETRY_TEMPLATE_NOTE_MINUTES = 60
SUMMARY_DEADLINE_SECONDS = 40
