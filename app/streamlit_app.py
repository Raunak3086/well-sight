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
# TAB 1 — Location Analysis  (merged Map + Risk)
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
                    res = requests.post(f"{API_URL}/assess_location", json={
                        "lat": lat, "lon": lon,
                        "radius_km": radius, "total_depth": depth
                    })
                    res.raise_for_status()
                    data = res.json()

                    wells  = data.get("nearby_wells", [])
                    stats  = data.get("offset_stats", {})
                    risk   = data.get("risk_prediction", {})
                    feats  = data.get("features_used", {})

                    # ── Risk metrics row ─────────────────────────────────
                    st.subheader("📊 Risk Prediction")

                    if risk.get("note"):
                        st.info(f"ℹ️ {risk['note']}")

                    m1, m2, m3 = st.columns(3)
                    if risk.get("high_risk_probability") is not None:
                        m1.metric("Risk Probability",
                                  f"{risk['high_risk_probability']:.1%}")
                    else:
                        m1.metric("Risk Probability", "N/A (no model)")

                    if risk.get("predicted_npt_hours") is not None:
                        m2.metric("Predicted NPT", f"{risk['predicted_npt_hours']:.1f} hrs")
                    else:
                        m2.metric("Predicted NPT", "N/A")

                    cat = risk.get("risk_category", "Unknown")
                    if cat == "Low":
                        m3.success(f"✅ Risk: {cat}")
                    else:
                        m3.error(f"🔴 Risk: {cat}")

                    # ── Auto-computed features ───────────────────────────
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

                    # ── Feature importances chart ────────────────────────
                    try:
                        fi_res = requests.get(
                            f"{API_URL}/model/feature_importances")
                        fi_res.raise_for_status()
                        fi = pd.DataFrame(fi_res.json())
                        st.subheader("📈 Feature Importance")
                        st.bar_chart(data=fi, x='feature', y='importance')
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

    query = st.text_input("Ask about historical drilling problems...",
                          key="chat_input")

    if st.button("Ask", key="chat_ask"):
        if query:
            with st.spinner("Searching..."):
                try:
                    payload = {"query": query}

                    # Add location filter if toggled on and location is set
                    if use_location and st.session_state.location_set:
                        payload["lat"]       = st.session_state.loc_lat
                        payload["lon"]       = st.session_state.loc_lon
                        payload["radius_km"] = st.session_state.loc_radius

                    res = requests.post(f"{API_URL}/chat", json=payload)
                    res.raise_for_status()
                    data = res.json()

                    st.markdown(f"**Answer:** {data.get('answer', 'No answer')}")

                    sources = data.get("sources", [])
                    scope   = data.get("scope", "")
                    if sources:
                        st.markdown(f"**Sources:** {', '.join(sources)}")
                    if scope:
                        st.caption(f"Search scope: {scope}")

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
                    res = requests.post(f"{API_URL}/ingest", files=files)
                    res.raise_for_status()
                    st.success(res.json().get("message", "Uploaded successfully"))
                except requests.HTTPError as e:
                    detail = ""
                    try:
                        detail = e.response.json().get("detail", str(e))
                    except Exception:
                        detail = str(e)
                    st.error(f"Upload failed: {detail}")
                except Exception as e:
                    st.error(f"Upload failed: {e}")
