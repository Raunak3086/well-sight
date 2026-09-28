# 🎙️ Well-Sight (eRTMAC-NWIS) — Narration & Video Script

**Platform:** eRTMAC-NWIS (Nearby Wells Intelligence & Ahead-of-Bit Decision Support Platform)  
**Client:** Oil India Limited (SIH 2026 • Problem Statement 26121)  
**Target Video:** `D:\PROJECTS\ERTMAC_DEMO_FINAL_SIH.mp4`  
**Total Duration:** 16 minutes 05 seconds  
**Pacing:** Natural Presenter Cadence (~148 WPM)  

---

## 📌 YouTube Description Chapters (Copy & Paste Ready)

```text
00:00 - Authentication & Role-Based Access
00:26 - Operations Dashboard & Live Telemetry
01:18 - Key Performance Indicators (KPIs)
01:58 - Hazard Incidents & Depth Trajectory
02:47 - Risk Distribution & Offset Statistics
03:23 - Hazard Corridor & Attention Queue
04:32 - Nearby Wells & Geospatial Exploration
05:43 - Offset Well Filtering & Map Inspection
06:08 - Stratigraphic Well Correlation
07:14 - Formation Risk Matrix
08:04 - Offset Comparison & Drilling Mechanics
09:21 - Real-Time Telemetry & ML Anomaly Detection
10:34 - Ask NWIS — GraphRAG Intelligence Assistant
11:47 - Incident Archive & Knowledge Repository
12:22 - Pre-Drill Risk Report Studio
13:10 - Document Ingestion Hub
13:38 - User & Access Management (Admin RBAC)
13:58 - Role Switching — Engineer Access
14:46 - Role Switching — Analyst Access
15:16 - Command Palette & Dark/Light Themes
15:40 - Platform Summary & Vision
```

---

## 📜 Full Master Video Script

### Section 1: Authentication & Role-Based Access
**Timestamp:** `00:00 – 00:26`  
**Visual Focus:** *Login console, Admin / Engineer / Analyst roles, handshake*

Welcome to eRTMAC-NWIS — the Nearby Wells Intelligence and Ahead-of-Bit Decision Support Platform, developed for Oil India Limited. What you're seeing is the authentication console.

The system supports three distinct operator roles — Admin with full platform control, Engineer with drilling operations access, and Analyst with read-only intelligence privileges. Each role is pre-seeded for rapid evaluation.

We'll begin by signing in as the Admin user. Credentials are auto-filled from the instant demo panel, and you can see the authentication spinner confirming a secure session handshake.

---

### Section 2: Operations Dashboard & Live Telemetry
**Timestamp:** `00:26 – 01:18`  
**Visual Focus:** *Hero card, well OIL-ASSAM-0012, Tipam Sandstone, Sync Telemetry*

And we land on the Operations Dashboard — the command center for ahead-of-bit decision-making. Right at the top, the hero card establishes your operational context: we're monitoring well OIL-ASSAM-0012, currently drilling through the Tipam Sandstone formation at 2,850 meters measured depth out of a planned 3,000-meter target, with a 10-kilometer offset analysis radius centered in the Assam Basin.

Notice the three action buttons on the right — Sync Telemetry to pull the latest sensor data, Explore Spatial Map to jump into GIS analysis, and Generate Pre-Drill Brief to compile an engineering report on demand. The Quick Access toolbar below provides one-click shortcuts to every major workflow — Ahead-of-Bit Radar, Offset Logs Correlation, Spatial Well Explorer, Lessons Learned, and the Pre-Drill Report Studio.

There's also an integrated natural language search bar where you can query the NWIS intelligence engine directly. Now watch as we click Sync Telemetry — the dashboard enters a skeleton loading state while fresh offset data is synchronized, and a toast notification confirms: "Corridor refreshed — Operating telemetry and offset data synchronized."

---

### Section 3: Key Performance Indicators (KPIs)
**Timestamp:** `01:18 – 01:58`  
**Visual Focus:** *Corridor Offset Wells, Ahead-of-Bit Risk 36%, Predicted NPT 61h, Zero Alerts*

With fresh data loaded, let's walk through the four key performance indicators that drive every drilling decision. First — Corridor Offset Wells: 1 well with one hundred percent digitized log history.

This tells us exactly one offset well falls within our analysis radius and its records are fully indexed. Second — Ahead-of-Bit Risk Level: 36 percent, classified as Medium.

This is a machine-learning synthesized score combining formation proximity, lithology matching, and historical incident density. Third — Predicted Downhole NPT: 61 hours.

That's the model's forecast for non-productive time on this well, benchmarked against an 11-hour average from offset well data. A significant delta that demands attention.

Fourth — Active Corridor Alerts: Zero Warnings — all clear, real-time status is nominal. No active telemetry boundary violations.

---

### Section 4: Hazard Incidents & Depth Trajectory
**Timestamp:** `01:58 – 02:47`  
**Visual Focus:** *Assam Quadrant kicks/losses, lookahead curve 2,700m to 3,000m target*

Moving to the analytical charts. The Hazard Incidents bar chart breaks down the Assam Quadrant's historical incident profile — 3 kicks, 1 loss circulation event, zero stuck pipe, zero well control events.

Each bar is interactive — hover to inspect individual counts. The Corridor Risk Growth gauge shows 36% growth with a model synthesis confidence of 82 percent against the Tipam Sandstone formation.

This is a live model — it updates as new data streams in. Now, the Depth Trajectory chart — this is the ahead-of-bit lookahead curve.

Watch as we trace the risk profile from 2,700 meters where risk is just 18, up through 2,750 meters at 24, to the current bit depth of 2,850 meters at 36 percent risk, then projecting forward to 2,900 meters at 44 and peaking at 3,000 meters — the target depth — at 48 percent risk.

This curve tells the drilling engineer exactly where danger increases as the bit advances.

---

### Section 5: Risk Distribution & Offset Statistics
**Timestamp:** `02:47 – 03:23`  
**Visual Focus:** *Risk factors donut, offset metrics, Assam Basin dossiers (Bogapani, Dikom)*

Scrolling down, the Risk Distribution donut chart quantifies 4 risk factors — 3 classified as High and 1 as Moderate, with 1 offset well in scope. Adjacent, the Offset Statistics panel presents the hard numbers: 1 well, 4 events, 44 hours total NPT, and an 11-hour average NPT per event.

These are the empirical baselines that feed every model prediction. Below these, the Assam Basin Target & Offset Dossiers present three reference wells — the active drill bit target OIL-ASSAM-0012, the offset reference WELL-BOGAPANI-04 at 4.2 kilometers away with recorded differential sticking risk, and the corridor case study WELL-DIKOM-09 at 6.8 kilometers with historical gas influx mitigated via dynamic mud weighting.

---

### Section 6: Hazard Corridor & Attention Queue
**Timestamp:** `03:23 – 04:31`  
**Visual Focus:** *Kick history flag, spatial radar 27.47°N 94.91°E, 100m lookahead corridor*

The Primary Operational Hazard card flags Kick History as the highest-weighted statistical hazard — 3 kick events across nearby wells. Risk model confidence sits at 51 percent, with just 8 percent offset evidence coverage, highlighting the need for more digitized completion logs.

The Assam Basin Spatial Distribution radar provides a geospatial view of risk clusters centered at 27.47 degrees North, 94.91 degrees East — you can see kick evidence at 2,820 meters, loss anomalies at 2,890 meters, and stable offset well positions.

Below, the Corridor Hazard Distribution breaks it down discretely: 3 recorded kicks, 1 circulation loss, zero stuck pipe, zero well control events. The closest offset reference is Rajgarh-13, just 7.8 kilometers away.

The Live Operational Attention Queue shows a green checkmark — "All Clear — Nominal Drilling Window." Real-time parameters, flow balance, and offset proximity rules are all within engineering thresholds. Finally, the Ahead-of-Bit 100-meter Hazard Corridor sequences three anticipated hazards: Loss Circulation at 2,881 meters, Stuck Pipe at 2,888 meters with evidence from 3 wells, and another Loss Circulation at 2,942 meters.

This is the advance warning system that gives drillers time to prepare mitigation protocols.

---

### Section 7: Nearby Wells & Geospatial Exploration
**Timestamp:** `04:32 – 05:42`  
**Visual Focus:** *GIS map, 50km to 92km radius slider adjustment (8 to 14 wells), lithology filter*

Now we navigate to the Nearby Wells & Spatial Exploration module — the geospatial intelligence engine of eRTMAC. The interface opens with configurable search parameters — latitude, longitude, analysis radius, target depth, formation type, and trajectory.

Currently set to a 50-kilometer radius, the system has identified 8 offset wells with a Medium corridor risk posture of 34 percent and 71 hours predicted NPT. Watch what happens when we adjust the Analysis Radius slider — dragging from 50 kilometers to 80, then 96, and settling on 92 kilometers.

The platform instantly recalculates: offset wells jump from 8 to 14, predicted NPT updates to 74 hours, and the geospatial map dynamically redraws the analysis boundary with 14 plotted points across the Assam Basin. The Formation dropdown offers five lithological filters — Sandstone, Shale, Limestone, Carbonate, and Dolomite — allowing engineers to constrain analysis by geological context.

On the map, we zoom out to a regional view showing Upper Subansiri, the Brahmaputra floodplain, and the Naga Hills. Each well is color-coded by risk: blue for the current well, green for low risk, orange for some events, and red for high risk.

The offset wells list can be filtered using hazard-type pills — All, With Events, Kicks, Losses, and Stuck Pipe. Activating "With Events" drops the count from 14 to 13, filtering out the clean well OIL-TIP-002 which has zero recorded incidents.

---

### Section 8: Offset Well Filtering & Map Inspection
**Timestamp:** `05:43 – 06:08`  
**Visual Focus:** *Filtering by Losses/Stuck Pipe, Rajgarh-13 highlight, Jorajan-17 popup*

Continuing in the spatial explorer, we cycle through hazard filters. Filtering by Losses shows 8 wells, switching to Stuck Pipe reveals 11 wells, and resetting to All restores the complete set of 14 offset wells.

Selecting Rajgarh-13 in the list highlights it on the map — our nearest offset at just 7.8 kilometers with 2 recorded events. Clicking the map marker for Jorajan-17 opens an inspection popover showing it's 27.8 kilometers away with historical kick and stuck pipe events, with a direct link to view its detailed dossier.

---

### Section 9: Stratigraphic Well Correlation
**Timestamp:** `06:08 – 07:14`  
**Visual Focus:** *Multi-well cross-section, Rajgarh-13 TVD lithology stack and downhole incident markers*

Navigating to the Well Correlation module — this is where multi-well stratigraphic cross-sections, depth-matched drilling mechanics, and formation risk matrices come together. The system correlates wells within a 15-kilometer search radius, finding 1 offset well — Rajgarh-13 — with a maximum penetration of 3,347.8 meters, 4 downhole incidents, and 6 mapped geological risk horizons.

The Stratigraphy & Casings tab displays a true vertical depth-aligned cross-section for Rajgarh-13. The lithology column shows formations from surface alluvium down through Girujan Clay, Tipam Sandstone, Barail Group, Kopili Shale, to Sylhet Limestone — each color-coded by rock type.

Hovering over the incident markers reveals critical data: a Loss Circulation event at 3,243.5 meters — partial to severe mud losses, 10.66 ppg mud weight, costing 22.3 hours of NPT. Above that, three consecutive kick events — at 2,598 meters with 6.6 hours NPT, at 2,491 meters with 12 hours NPT, and at 2,398 meters with 3.4 hours NPT.

Each tooltip shows the exact depth, mud weight at the event, and a description of the well control response.

---

### Section 10: Formation Risk Matrix
**Timestamp:** `07:14 – 08:03`  
**Visual Focus:** *Barail Group Critical Risk (100/100), Sylhet Limestone (39.8), engineering mitigation*

Switching to the Formation Risk Matrix tab — this aggregates kicks, loss circulation, differential sticking, and non-productive time across all penetrated formations. The Barail Group stands out at Critical Risk — 100 out of 100.

It spans 1,400 to 2,600 meters depth, has recorded 3 kicks and 22 hours of NPT. The primary hazard?

Reactive shale swelling, tight hole conditions, and mechanical stuck pipe. The engineering protocol recommends maintaining potassium-polymer inhibition above 5 percent KCl, controlled tripping speeds, and avoiding overpull beyond 30,000 pounds.

Sylhet Limestone carries a Medium Risk at 39.8 out of 100 — 1 loss event, 22.3 hours NPT. The mitigation calls for pre-mixing a 40-barrel LCM pill with calcium carbonate and mica.

The remaining formations — Alluvium, Girujan Clay, Tipam Sandstone, and Kopili Shale — all register at Low Risk, though each has specific hazard profiles and tailored mitigation protocols documented.

---

### Section 11: Offset Comparison & Drilling Mechanics
**Timestamp:** `08:04 – 09:21`  
**Visual Focus:** *ROP drop at 2,600m transition, Torque spike, WOB, RPM, standpipe pressure*

The Offset Comparison tab presents a technical ledger for Rajgarh-13: 3,347.8 meters total depth, formations including Sylhet Limestone, Kopili Shale, and Barail Group plus three more, 4 casing strings, 4 incidents, and a cumulative 44.3 hours of NPT impact.

Now the Drilling Mechanics tab — this is where offset well engineering telemetry tells the real story. The ROP depth profile for Rajgarh-13 shows strong penetration rates of 29.5 meters per hour at 150 meters depth, maintaining above 20 meters per hour through the upper formations.

But at 2,600 meters, ROP drops sharply to just 9.2 meters per hour — and continues falling to a minimum of 4.9 meters per hour at 3,100 meters. Cycling through the engineering parameters reveals the full diagnostic signature at that 2,600-meter transition zone: Weight on Bit jumps to 160 - 180 kilonewtons, RPM drops to 80 - 100, and Surface Torque spikes dramatically from 11 to over 25 kilonewton-meters — a textbook indicator of severe formation resistance and tight hole conditions.

The Mud Weight profile shows a controlled ramp from 9 to 12.5 ppg. Standpipe Pressure rises from 145 to 210 bar with depth.

And Circulation Flow Rate gradually decreases from 2,600 to 2,200 liters per minute — all consistent with increasing downhole complexity.

---

### Section 12: Real-Time Telemetry & ML Anomaly Detection
**Timestamp:** `09:21 – 10:33`  
**Visual Focus:** *Synthetic Rig stream, 6 sensor channels, Isolation Forest anomaly detector*

Now we enter the Real-Time Drilling Intelligence module — streaming telemetry, predictive hazards, and ahead-of-bit forecasting in a single unified interface. The simulation is configured for Synthetic Rig mode, targeting well WL-442 at 3,500 meters target depth with 1x playback speed.

We click "Launch Live Rig Stream" — and the telemetry comes alive. Six sensor channels update in real-time: ROP fluctuating between 9 and 14 meters per hour, WOB at 18 to 23 thousand pounds, RPM around 102 to 120 revolutions per minute, Torque at 10 to 12 kilo-foot-pounds, Mud Weight steady at 8.9 to 9.1 ppg, and Flow Rate between 422 and 479 gallons per minute.

The ML Anomaly Detector — powered by an Isolation Forest model — continuously monitors 25 rolling sensor parameters. The anomaly index hovers around 0.46 to 0.57, triggering an "Operational Warning" badge.

Watch as "Spp Change" sensor deviations intermittently flag and clear — the system is detecting standpipe pressure anomalies in real time. The Drilling Progress chart tracks measured depth versus time, showing the bit advancing incrementally.

And the persistent bottom status bar provides constant awareness: current depth 0.1 meters, equivalent circulating density 9.0 to 9.2 ppg, return temperature 34 to 35 degrees Celsius, drilling through Surface Alluvium, with system status at Warning.

---

### Section 13: Ask NWIS — GraphRAG Intelligence Assistant
**Timestamp:** `10:34 – 11:46`  
**Visual Focus:** *Neo4j traversal + FAISS 384-d vector search, Tipam Sandstone query, citations*

Next, the Ask NWIS module — a GraphRAG-powered drilling intelligence assistant that combines Neo4j knowledge graph traversal with FAISS vector similarity search across 384-dimensional embeddings. The interface is split into two panels: the Intelligence Thread on the left for conversation, and Evidence Behind Answer on the right for verifiable citations.

We submit the query: "What hazards are most likely ahead of the bit in Tipam Sandstone?" The system displays: "Traversing knowledge graph and retrieving offset records..." — and after processing, returns a comprehensive synthesized assessment.

The response identifies three primary hazards: 1. Mud Losses — citing the loss circulation event at 3,243.5 meters in well OIL-UPPER_ASSAM-0011.

2. Kick Events — referencing multiple kick incidents across OIL-UPPER_ASSAM-0011 and Cambay Basin wells.

3. Increased Mud Weight Requirements — recommending preparation of 11.0 to 11.5 ppg mud weight.

The recommendations include pumping an LCM pill ahead of the bit and closely monitoring drilling parameters for formation-related anomalies. On the right panel, 3 verified citations appear with vector similarity distance scores — 1.123, 1.149, and 1.177 — each linking directly to historical DDR logs from OIL-UPPER_ASSAM-0011, OIL-CAMBAY-0029, and OIL-CAMBAY-0037.

Every answer is traceable back to source evidence — no hallucination, no guesswork.

---

### Section 14: Incident Archive & Knowledge Repository
**Timestamp:** `11:47 – 12:22`  
**Visual Focus:** *100 archived records, 2,306h NPT, faceted drill-down, Jorajan-17 & Jorajan-4*

The Knowledge Repository houses the platform's complete incident archive. The numbers are striking: 100 archived records, 3 distinct incident types, 20 mapped geological formations, and a cumulative 2,306.8 hours of total NPT loss across all indexed wells.

Faceted filters allow search by well identifier, incident type, and geological formation. The records feed shows individual incident cards — here's Jorajan-17 at 212.2 meters TVD with a kick event costing 77.4 hours of NPT, and Jorajan-4 at 345.1 meters with 90.7 hours NPT.

Each card lists the well's complete formation stack and any recorded mitigation actions.

---

### Section 15: Pre-Drill Risk Report Studio
**Timestamp:** `12:22 – 13:10`  
**Visual Focus:** *7-section engineering sequence, 15km envelope, automated PDF brief generation*

The Pre-Drill Risk Report Studio transforms all available offset data into a field-ready engineering brief. The assessment envelope is configured: 27.47 degrees North, 94.91 degrees East, 15-kilometer search radius, 3,500-meter target depth, with the Assam Basin regional preset applied.

Every generated document follows a 7-section engineering sequence: Executive Summary, Offset Evidence & Similarity, Formation Outlook, Downhole Hazard Register, Operational Pressure Window, Casing & Well Control Review, and Engineering Mitigation Playbook.

We click "Generate Pre-Drill Brief" — the system compiles, and within seconds a toast notification confirms: "Pre-drill brief compiled. PDF generation complete." The browser triggers a download for nwis_assessment_report.pdf — a comprehensive engineering document ready for field review.

The archive section shows previously generated briefs stored locally for re-evaluation.

---

### Section 16: Document Ingestion Hub
**Timestamp:** `13:10 – 13:37`  
**Visual Focus:** *NLP entity extraction, DDR pre-ingestion validation, pipeline logs*

The Document Ingestion module handles automated NLP entity parsing and GraphRAG indexing. It accepts PDFs, CSVs, JSON, and TXT files up to 100 megabytes — Daily Drilling Reports, WITSML sensor dumps, and structured completion records.

A DDR Pre-Ingestion Verification toggle enables entity inspection before indexing, ensuring data quality. The Recent Ingestions panel shows pipeline execution history with status indicators — completed runs, active vector index updates, and graph database loading operations.

---

### Section 17: User & Access Management (Admin RBAC)
**Timestamp:** `13:38 – 13:58`  
**Visual Focus:** *Admin account controls, user permissions table*

Under the Administration section — visible only to Admin users — the User & Access Management console controls operator accounts and role-based permissions. Three accounts are registered: Admin with full RBAC control, Engineer with drilling operations scope, and Analyst with read-only access.

Each row displays the username, assigned role, active status, creation date, and action controls for credential management and account deletion.

---

### Section 18: Role Switching — Engineer Access
**Timestamp:** `13:58 – 14:46`  
**Visual Focus:** *Sign in as Engineer: Administration hidden, operational tools accessible*

Now we demonstrate the platform's role-based access control in action. Opening the profile menu reveals the current session — Admin Access — with options for the Operations Dashboard, Live Simulator, and Sign Out.

We also see the Active Alerts system — a notification popover shows 1 Warning: "ML Operational Deviation — Anomaly score 0.55, parameter drift detected", with direct links to the live simulator and Assam Basin context. Signing out and re-authenticating as Engineer — notice what changes.

The sidebar still shows Operations and Intelligence & Tools sections, but the Administration section is completely hidden. This is RBAC enforcement in real-time — the Engineer role cannot access User Management.

We quickly navigate through the Engineer's view: Dashboard with the same operational data, Nearby Wells with full GIS analysis capability, Correlation module, Reports Studio — all functional. The Engineer has operational access to every drilling intelligence tool, but zero administrative control.

---

### Section 19: Role Switching — Analyst Access
**Timestamp:** `14:46 – 15:16`  
**Visual Focus:** *Read-only view: Reports compilation restricted, 3-tier RBAC security*

Signing out once more and logging in as the Analyst — the read-only role. Again, no Administration section in the sidebar.

The Analyst can view the Dashboard, explore Nearby Wells, examine Correlation data, query the NWIS assistant, browse the Knowledge Repository, and review Reports — but notice the Reports Studio metrics show "Awaiting scope analysis" and "Awaiting execution" — indicating the Analyst cannot trigger new report compilations.

This three-tier permission model — Admin, Engineer, Analyst — ensures that sensitive operations like user management and certain data modifications are restricted to authorized personnel, while intelligence and monitoring remain broadly accessible.

---

### Section 20: Command Palette & Dark/Light Themes
**Timestamp:** `15:16 – 15:40`  
**Visual Focus:** *Ctrl+K keyboard palette, daytime light theme & control room dark theme*

Finally, the Command Palette — activated with Ctrl+K — provides instant access to every page and feature via keyboard search. Type a command, page name, or well identifier, and the platform navigates directly.

Navigation items, tool actions, and quick links are all indexed and searchable. And the theme toggle switches between dark and light modes — here we see the entire platform rendered in a clean light theme with optimized contrast for daylight field conditions, then back to the dark theme preferred for control room environments.

---

### Closing: Platform Summary & Vision
**Timestamp:** `15:40 – 16:04`  
**Visual Focus:** *Comprehensive recap of ahead-of-bit decision intelligence for Oil India Limited*

What you've witnessed is a complete, end-to-end drilling intelligence platform — from authentication and role-based access control, through real-time telemetry monitoring and machine-learning anomaly detection, to knowledge graph-powered question answering and automated engineering report generation.

Every feature is designed for one purpose: giving drilling engineers the evidence they need to make safer, faster, better decisions ahead of the bit. This is eRTMAC-NWIS — Nearby Wells Intelligence for Oil India Limited.

---
