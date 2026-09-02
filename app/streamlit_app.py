import streamlit as st
import requests
import pandas as pd

st.set_page_config(page_title="NWIS", layout="wide")
st.title("🛢️ eRTMAC-NWIS — Nearby Wells Intelligence System")

API_URL = "http://localhost:8000"

# ── Shared location state ────────────────────────────────────────────────────
# Persisted in session_state so the Chat tab can inherit the location scope.
if "location_set" not in st.session_state:
    st.session_state.location_set = False
    st.session_state.loc_lat = 27.4728
    st.session_state.loc_lon = 94.9120
    st.session_state.loc_radius = 10.0

tab1, tab2, tab3 = st.tabs(
    ["📍 Location Analysis", "💬 Ask NWIS", "📤 Ingest Docs"])


# ═══════════════════════════════════════════════════════════════════════════
# TAB 1 — Location Analysis  (enhanced with new inputs and risk display)
# ═══════════════════════════════════════════════════════════════════════════
with tab1:
    st.header("Location Analysis")
    st.caption("Enter a proposed well location → see nearby offset wells, "
               "auto-computed risk prediction, and an interactive map.")

    # ── Input form ──
    input_col, spacer, result_col = st.columns([1, 0.1, 2.5])

    with input_col:
        st.subheader("📍 Target Location")
        lat    = st.number_input("Latitude",         value=27.4728,  key="la_lat")
        lon    = st.number_input("Longitude",        value=94.9120,  key="la_lon")
        radius = st.slider("Search Radius (km)",     1.0, 50.0, 10.0, key="la_rad")
        depth  = st.number_input("Total Depth (m)",  value=3000.0,   key="la_dep")

        st.divider()
        st.subheader("🔧 Well Parameters")
        st.caption("Optional — improves risk prediction accuracy")

        target_formation = st.selectbox(
            "Target Formation",
            options=["", "sandstone", "shale", "limestone", "carbonate",
                     "dolomite", "other"],
            index=0,
            key="la_formation",
            help="Primary formation type at target depth"
        )

        mud_weight = st.number_input(
            "Planned Mud Weight (ppg)",
            value=0.0, min_value=0.0, max_value=25.0, step=0.1,
            key="la_mud",
            help="Planned mud weight in pounds per gallon. Leave 0 for auto."
        )

        trajectory = st.selectbox(
            "Well Trajectory",
            options=["", "vertical", "directional", "horizontal", "ERD"],
            index=0,
            key="la_traj",
            help="Planned wellbore trajectory type"
        )

        casing_strings = st.number_input(
            "Number of Casing Strings",
            value=0, min_value=0, max_value=10, step=1,
            key="la_casing",
            help="Number of planned casing strings. Leave 0 for auto."
        )

        analyze_btn = st.button("🔍 Analyze Location", type="primary",
                                use_container_width=True)

    # ── Results ──
    with result_col:
        if analyze_btn:
            # Save to session_state for Chat tab
            st.session_state.location_set = True
            st.session_state.loc_lat = lat
            st.session_state.loc_lon = lon
            st.session_state.loc_radius = radius

            with st.spinner("Analyzing location..."):
                try:
                    payload = {
                        "lat": lat, "lon": lon,
                        "radius_km": radius, "total_depth": depth,
                    }
                    # Add optional parameters only if user provided them
                    if target_formation:
                        payload["target_formation"] = target_formation
                    if mud_weight > 0:
                        payload["planned_mud_weight_ppg"] = mud_weight
                    if trajectory:
                        payload["well_trajectory"] = trajectory
                    if casing_strings > 0:
                        payload["num_casing_strings"] = casing_strings

                    res = requests.post(f"{API_URL}/assess_location",
                                        json=payload, timeout=30)
                    res.raise_for_status()
                    data = res.json()

                    wells  = data.get("nearby_wells", [])
                    stats  = data.get("offset_stats", {})
                    risk   = data.get("risk_prediction", {})
                    feats  = data.get("features_used", {})
                    risk_factors = data.get("risk_factors", [])

                    # ── Risk metrics row ─────────────────────────────────
                    st.subheader("📊 Risk Prediction")

                    if risk.get("note"):
                        st.info(f"ℹ️ {risk['note']}")

                    m1, m2, m3 = st.columns(3)
                    if risk.get("high_risk_probability") is not None:
                        m1.metric("Risk Probability",
                                  f"{risk['high_risk_probability']:.1%}")
                    elif risk.get("heuristic_confidence") is not None:
                        m1.metric("Heuristic Score",
                                  f"{risk['heuristic_score']}/{risk['heuristic_max_score']}")
                    else:
                        m1.metric("Risk Probability", "N/A (no model)")

                    if risk.get("predicted_npt_hours") is not None:
                        m2.metric("Predicted NPT",
                                  f"{risk['predicted_npt_hours']:.1f} hrs")
                    else:
                        m2.metric("Predicted NPT", "N/A")

                    cat = risk.get("risk_category", "Unknown")
                    if cat == "Low":
                        m3.success(f"✅ Risk: {cat}")
                    elif cat == "Medium":
                        m3.warning(f"🟡 Risk: {cat}")
                    else:
                        m3.error(f"🔴 Risk: {cat}")

                    # ── Risk factors breakdown ────────────────────────────
                    if risk_factors:
                        st.subheader("⚠️ Risk Factors")
                        for rf in risk_factors:
                            severity = rf.get("severity", "medium")
                            icon = {"critical": "🔴", "high": "🟠",
                                    "medium": "🟡", "low": "🟢"}.get(
                                        severity, "⚪")
                            st.markdown(
                                f"{icon} **{rf['factor']}** — {rf['detail']}")

                    # ── Auto-computed features (original) ─────────────────
                    st.subheader("⚙️ Features Used (auto-computed)")
                    feat_cols = st.columns(5)
                    feat_labels = [
                        ("Offset Wells", "num_offset_wells"),
                        ("Kicks", "num_offset_kicks"),
                        ("Losses", "num_offset_losses"),
                        ("Avg NPT (hrs)", "avg_offset_npt"),
                        ("Total Depth (m)", "total_depth"),
                    ]
                    for col, (label, key) in zip(feat_cols, feat_labels):
                        val = feats.get(key, stats.get(key, "—"))
                        col.metric(label, val)

                    # ── New enriched features ─────────────────────────────
                    st.subheader("🔬 Enhanced Offset Analysis")
                    e_cols = st.columns(5)
                    enhanced_labels = [
                        ("Stuck Pipe", "num_offset_stuck_pipe"),
                        ("Blowouts", "num_offset_blowouts"),
                        ("Mud Wt Range (ppg)", "mud_weight_range"),
                        ("Total NPT (hrs)", "total_offset_npt_hours"),
                        ("Event Count", "num_offset_events_total"),
                    ]
                    for col, (label, key) in zip(e_cols, enhanced_labels):
                        val = stats.get(key, feats.get(key, "—"))
                        col.metric(label, val)

                    e_cols2 = st.columns(5)
                    enhanced_labels2 = [
                        ("Avg Formations", "num_formations_avg"),
                        ("Reactive Shale", "has_reactive_shale"),
                        ("Max Event Depth", "max_offset_event_depth"),
                        ("Nearest Well (km)", "nearest_offset_distance_km"),
                        ("Dist-Weighted Risk", "offset_distance_weighted_risk"),
                    ]
                    for col, (label, key) in zip(e_cols2, enhanced_labels2):
                        val = stats.get(key, feats.get(key, "—"))
                        if isinstance(val, bool):
                            val = "Yes ⚠️" if val else "No"
                        col.metric(label, val)

                    # ── Feature importances chart ────────────────────────
                    try:
                        fi_res = requests.get(
                            f"{API_URL}/model/feature_importances", timeout=15)
                        fi_res.raise_for_status()
                        fi = pd.DataFrame(fi_res.json())
                        st.subheader("📈 Feature Importance (Top 10)")
                        # Show top 10 features for readability
                        fi_top = fi.head(10)
                        st.bar_chart(data=fi_top, x='feature', y='importance')
                    except Exception:
                        pass  # silently skip if model not trained

                    # ── Map ──────────────────────────────────────────────
                    st.subheader(f"🗺️ Offset Wells Map ({len(wells)} found)")
                    if "map_html" in data:
                        st.components.v1.html(data["map_html"], height=480)

                    # ── Nearby wells table ───────────────────────────────
                    if wells:
                        st.subheader("📋 Nearby Wells Detail")
                        df = pd.DataFrame(wells)
                        # Clean up events column for display
                        if "events" in df.columns:
                            df["events"] = df["events"].apply(
                                lambda e: ", ".join(e) if e else "None")
                        st.dataframe(df, use_container_width=True,
                                     hide_index=True)

                except requests.exceptions.Timeout:
                    st.error("API request timed out. Please try again later.")
                except requests.HTTPError as e:
                    detail = ""
                    try:
                        detail = e.response.json().get("detail", str(e))
                    except Exception:
                        detail = str(e)
                    st.error(f"API error: {detail}")
                except Exception as e:
                    st.error(f"Error connecting to API: {e}")


# ═══════════════════════════════════════════════════════════════════════════
# TAB 2 — Location-Scoped Chat
# ═══════════════════════════════════════════════════════════════════════════
with tab2:
    st.header("Knowledge Base Chat")

    # Location scope toggle
    use_location = st.toggle(
        "🎯 Scope to nearby wells only",
        value=st.session_state.location_set,
        help="When ON, answers come only from wells near the location set in "
             "the Location Analysis tab.")

    if use_location and st.session_state.location_set:
        st.info(f"📍 Scoped to wells within **{st.session_state.loc_radius} km** "
                f"of ({st.session_state.loc_lat}, {st.session_state.loc_lon})")
    elif use_location and not st.session_state.location_set:
        st.warning("No location set yet. Go to **Location Analysis** first, "
                   "or turn off the location scope.")

    explain_with_llm = st.checkbox(
        "✨ Explain in plain language with LLM",
        value=False,
        help="When unchecked (default), delivers instant, verifiable FAISS excerpts directly from drilling reports with zero hallucination."
    )

    query = st.text_input("Ask about historical drilling problems...",
                          key="chat_input")

    if st.button("Search Knowledge Base", key="chat_ask"):
        if query:
            with st.spinner("Searching FAISS index..."):
                try:
                    payload = {
                        "query": query,
                        "explain_with_llm": explain_with_llm
                    }

                    # Add location filter if toggled on and location is set
                    if use_location and st.session_state.location_set:
                        payload["lat"]       = st.session_state.loc_lat
                        payload["lon"]       = st.session_state.loc_lon
                        payload["radius_km"] = st.session_state.loc_radius

                    res = requests.post(f"{API_URL}/chat", json=payload, timeout=30)
                    res.raise_for_status()
                    data = res.json()

                    if data.get("llm_explained"):
                        st.success("🤖 **Plain-Language Explanation (LLM):**")
                        st.write(data.get("answer", "No answer"))
                    else:
                        st.info("⚡ **Direct FAISS Excerpt Retrieval (Verifiable Proof):**")
                        st.write(data.get("answer", "No answer"))

                    excerpts = data.get("excerpts", [])
                    if excerpts:
                        with st.expander(f"📄 View Verified Source Report Excerpts ({len(excerpts)})", expanded=True):
                            for idx, exc in enumerate(excerpts, 1):
                                st.markdown(f"**[{idx}] {exc.get('source_label', 'Report')}** *(Distance: {exc.get('similarity_distance')})*")
                                st.caption(f"> \"{exc.get('text', '')}\"")

                    sources = data.get("sources", [])
                    scope   = data.get("scope", "")
                    if sources and not excerpts:
                        st.markdown(f"**Sources:** {', '.join(sources)}")
                    if scope:
                        st.caption(f"Search scope: {scope}")

                except requests.exceptions.Timeout:
                    st.error("API request timed out. Please try again later.")
                except requests.HTTPError as e:
                    detail = ""
                    try:
                        detail = e.response.json().get("detail", str(e))
                    except Exception:
                        detail = str(e)
                    st.error(f"API error: {detail}")
                except Exception as e:
                    st.error(f"Error connecting to API: {e}")


# ═══════════════════════════════════════════════════════════════════════════
# TAB 3 — Document Ingestion  (unchanged)
# ═══════════════════════════════════════════════════════════════════════════
with tab3:
    st.header("Document Ingestion")
    uploaded_file = st.file_uploader(
        "Upload a Drilling Report (PDF or CSV)", type=["pdf", "csv"])

    if uploaded_file is not None:
        if st.button("Upload & Process"):
            with st.spinner("Uploading..."):
                try:
                    mime = ("text/csv" if uploaded_file.name.endswith(".csv")
                            else "application/pdf")
                    files = {"file": (uploaded_file.name,
                                      uploaded_file.getvalue(), mime)}
                    res = requests.post(f"{API_URL}/ingest", files=files, timeout=60)
                    res.raise_for_status()
                    st.success(res.json().get("message", "Uploaded successfully"))
                except requests.exceptions.Timeout:
                    st.error("API request timed out. Please try again later.")
                except requests.HTTPError as e:
                    detail = ""
                    try:
                        detail = e.response.json().get("detail", str(e))
                    except Exception:
                        detail = str(e)
                    st.error(f"Upload failed: {detail}")
                except Exception as e:
                    st.error(f"Upload failed: {e}")
