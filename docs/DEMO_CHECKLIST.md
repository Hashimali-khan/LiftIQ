# Demo checklist

One page. Tick it off with the demo account.

## The day before

- [ ] Run the demo script again, so its 8 weeks end today: `cd backend && .venv/bin/python scripts/seed_demo_user.py --confirm`. Note the password when it is printed the first time.
- [ ] Set `AI_HOURLY_LIMIT` to 50 and restart the backend. Chat, notes, meals and plans share one limit.
- [ ] Ask the coach one question, to see that the AI key works.

## 10 minutes before

- [ ] Open `/health` on the backend. Deployed on Render, the first answer can take a minute.
- [ ] Supabase project is not paused: sign in as the demo user.
- [ ] Use Chrome, for the microphone. Have a saved PDF ready in case the network fails.

## Show

| | Step | Expect |
|---|---|---|
| [ ] | **Today** | Streak, calories left, and "Overhead Barbell Press (OHP) has stalled" |
| [ ] | **Workouts** -> start **Push A** | "Last time" and "Suggested" under each exercise |
| [ ] | Tick a set, then reload the page | The set is still ticked, the rest timer still runs |
| [ ] | Tick a heavier set than ever | PR banner |
| [ ] | **Finish** | Duration, volume, sets, PRs |
| [ ] | **Nutrition** -> Quick log -> biryani | The totals go up |
| [ ] | "2 rotis with chicken curry" -> Estimate with AI | Editable rows, nothing saved until you confirm |
| [ ] | **View or change your plan** -> other goal -> Regenerate | New numbers, badge "AI" or "Baseline" |
| [ ] | **Analytics** -> Body weight -> save today's weight | Chart and cards follow |
| [ ] | 1RM strength -> Overhead Barbell Press | A flat line: the plateau |
| [ ] | **Reports** -> previous week -> Download PDF | Summary after a few seconds, same numbers in the PDF |
| [ ] | **Coach** -> Plateau, Overload | One plateau, and more weight for the rope pushdown |
| [ ] | Ask "How is my training going?" | An answer with the numbers from the other pages |
| [ ] | **Settings** -> Pounds | Every weight changes |
| [ ] | Log out, open `/reports` | Back at the sign-in page |

## If something fails

- **"You have used your … AI requests":** raise `AI_HOURLY_LIMIT` and restart.
- **The AI does not answer:** show that plan, suggestions and reports still work. That is the design.
- **The server cannot be reached:** open `/health`, wait for the answer, then try again.

## Afterwards

- [ ] Delete the test workout, or run the demo script again.
- [ ] Set `AI_HOURLY_LIMIT` back to 10.
