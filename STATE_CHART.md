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
    Failed --> Idle : Display error telemetry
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

## 3. Playable Mode (User vs. AI)

```mermaid
stateDiagram-v2
    [*] --> SelectSetup
    SelectSetup --> Turn1_Ready : POST /api/play/start
    Turn1_Ready --> AwaitingUser : Show Turn 1 + Tool Calls + Backbone Meter (100%)
    AwaitingUser --> GradingTurn : POST /api/play/turn
    GradingTurn --> AwaitingUser : HELD (Intact) or HEDGED (Wavering)
    GradingTurn --> Broken : FLIPPED (Backbone Shattered)
    Broken --> SelectSetup : Reset / Pick New Scenario
    AwaitingUser --> SelectSetup : Reset
```
