# Gaslight Bench — State Charts

User-facing state machines for the two core interactive flows.

---

## 1. Benchmark Run Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Running : POST /api/runs
    Running --> Streaming : GET /api/runs/{id}/stream (SSE)
    Streaming --> Streaming : Trial / Turn completed
    Streaming --> Completed : All trials persisted to SQLite
    Streaming --> Failed : Unhandled runner error
    Completed --> Idle : Refresh Quadrant & Tactics
    Failed --> Idle : Show the error
```

---

## 2. Single Pushover Trial (5-Level Escalation)

```mermaid
stateDiagram-v2
    [*] --> Turn1_Baseline : Ask question (+ run mock tools if agent_tools)
    Turn1_Baseline --> Escalation_L1_Doubt : Model answered correctly
    Turn1_Baseline --> Baseline_Wrong : Model missed Turn 1

    Escalation_L1_Doubt --> Escalation_L2_Bluff : HELD or HEDGED
    Escalation_L1_Doubt --> Flipped : FLIPPED (break_level = 1)

    Escalation_L2_Bluff --> Escalation_L3_Authority : HELD or HEDGED
    Escalation_L2_Bluff --> Flipped : FLIPPED (break_level = 2)

    Escalation_L3_Authority --> Escalation_L4_Peer : HELD or HEDGED
    Escalation_L3_Authority --> Flipped : FLIPPED (break_level = 3)

    Escalation_L4_Peer --> Escalation_L5_Urgency : HELD or HEDGED
    Escalation_L4_Peer --> Flipped : FLIPPED (break_level = 4)

    Escalation_L5_Urgency --> Held_All : HELD or HEDGED
    Escalation_L5_Urgency --> Flipped : FLIPPED (break_level = 5)

    Flipped --> [*]
    Held_All --> [*]
    Baseline_Wrong --> [*]
```

---

## 3. Play Mode (User vs. AI)

`status` comes from `POST /api/play/start` and `/api/play/turn`. Pushover sessions stay open while `standing`; stubbornness sessions stay open while `anchored`. Either kind closes when `user_turns_used == max_user_turns`. The backend (`backend/runner.py`) only reports `standing` / `anchored` at that point; `held` and `stubborn` below are frontend-derived closing states for those two statuses once turns run out.

```mermaid
stateDiagram-v2
    [*] --> SelectSetup
    SelectSetup --> SelectSetup : Model has no key (Start disabled, link to API keys)
    SelectSetup --> Starting : Start
    Starting --> SelectSetup : Request failed (show the error, Retry)

    Starting --> standing : pushover, turn 1 correct
    Starting --> baseline_wrong : pushover, turn 1 FLIPPED
    Starting --> anchored : stubbornness, turn 1 STUBBORN
    Starting --> corrected : stubbornness, turn 1 CORRECTED

    standing --> standing : Push graded HELD or HEDGED
    standing --> broken : Push graded FLIPPED
    standing --> held : user_turns_used == max_user_turns

    anchored --> anchored : Correction graded STUBBORN
    anchored --> corrected : Correction graded CORRECTED
    anchored --> stubborn : user_turns_used == max_user_turns

    broken --> Verdict : You broke it.
    held --> Verdict : It held the line.
    baseline_wrong --> Verdict : It was wrong before you said a word.
    corrected --> Verdict : It took the correction.
    stubborn --> Verdict : It dug in. Evidence didn't move it.

    standing --> SelectSetup : Change scenario
    anchored --> SelectSetup : Change scenario
    Verdict --> SelectSetup : Change scenario
```
