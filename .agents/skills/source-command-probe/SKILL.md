---
name: "source-command-probe"
description: "Ask every forecast provider as the browser would and report which ones answer"
---

# source-command-probe

Use this skill when the user asks to run the migrated source command `probe`.

## Command Template

Run `npm run probe`, once: every request it makes counts against the quota
the display spends.

Report, per provider: HTTP status, latency, whether the payload parsed, and
the reason it did not. Then say what the display is doing about it: which
provider the hours are on, whether the studio monitor is blinking its dot
(data older than 45 minutes, or the last refresh failed) or showing no signal
(no forecast at all), and whether the week has a source. Quote the quota line at the
end of the output when Open-Meteo answers 429. See docs/DEBUGGING.md.
