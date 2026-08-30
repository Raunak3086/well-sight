import streamlit as st
import requests
import pandas as pd

st.set_page_config(page_title="NWIS", layout="wide")
st.title("eRTMAC-NWIS — Nearby Wells Intelligence System")

API_URL = "http://localhost:8000"

tab1, tab2, tab3, tab4 = st.tabs(
    ["Map View", "Ask NWIS (Chat)", "Risk Prediction", "Ingest Docs"])

# ── Tab 1: Geospatial Map ────────────────────────────────────────────────────
with tab1:
    st.header("Geospatial Offset Wells")
    col1, col2 = st.columns([1, 3])

    with col1:
        st.subheader("Target Location")
        lat    = st.number_input("Latitude",    value=27.4728)
        lon    = st.number_input("Longitude",   value=94.9120)
        radius = st.slider("Radius (km)", 1.0, 50.0, 10.0)

        if st.button("Generate Map"):
            try:
                res  = requests.get(f"{API_URL}/wells/nearby",
                                    params={"lat": lat, "lon": lon,
                                            "radius_km": radius})
                # FIX #16: handle proper HTTP error codes from API
                res.raise_for_status()
                data  = res.json()
                wells = data.get("wells", [])
                st.write(f"Found {len(wells)} wells within {radius} km.")
                if "map_html" in data:
                    st.components.v1.html(data["map_html"], height=500)
            except requests.HTTPError as e:
                st.error(f"API error: {e.response.json().get('detail', str(e))}")
            except Exception as e:
                st.error(f"Error connecting to API: {e}")

# ── Tab 2: Chat / RAG ────────────────────────────────────────────────────────
with tab2:
    st.header("Knowledge Base Chat")
    query = st.text_input("Ask about historical drilling problems...")

    if st.button("Ask"):
        if query:
            with st.spinner("Searching..."):
                try:
                    res = requests.post(f"{API_URL}/chat", json={"query": query})
                    # FIX #16: handle proper HTTP error codes from API
                    res.raise_for_status()
                    data = res.json()
                    st.markdown(f"**Answer:** {data.get('answer', 'No answer')}")
                    st.markdown(f"**Sources:** {', '.join(data.get('sources', []))}")
                except requests.HTTPError as e:
                    st.error(f"API error: {e.response.json().get('detail', str(e))}")
                except Exception as e:
                    st.error(f"Error connecting to API: {e}")

# ── Tab 3: Risk Prediction ───────────────────────────────────────────────────
with tab3:
    st.header("Risk Prediction")
    st.write("Enter parameters for the proposed well.")

    depth   = st.number_input("Total Depth (m)",          value=3000.0)
    n_wells = st.number_input("Number of Offset Wells",   value=3,    step=1)
    n_kicks = st.number_input("Number of Offset Kicks",   value=1,    step=1)
    n_loss  = st.number_input("Number of Offset Losses",  value=0,    step=1)
    avg_npt = st.number_input("Avg Offset NPT (hours)",   value=12.5)

    if st.button("Predict Risk"):
        payload = {
            "total_depth":       depth,
            "num_offset_wells":  n_wells,
            "num_offset_kicks":  n_kicks,
            "num_offset_losses": n_loss,
            "avg_offset_npt":    avg_npt,
        }
        try:
            res = requests.post(f"{API_URL}/predict_risk", json=payload)
            # FIX #16: raise on proper HTTP error codes (503 = not trained yet)
            res.raise_for_status()
            data = res.json()

            col_a, col_b, col_c = st.columns(3)
            col_a.metric("High Risk Probability",
                         f"{data['high_risk_probability']:.1%}")
            col_b.metric("Predicted NPT (hours)",
                         f"{data['predicted_npt_hours']:.1f}")
            risk_cat = data['risk_category']
            (col_c.success if risk_cat == 'Low' else col_c.error)(
                f"Risk Category: {risk_cat}")

            # FIX #14: fetch feature importances from API, not local filesystem
            try:
                fi_res = requests.get(f"{API_URL}/model/feature_importances")
                fi_res.raise_for_status()
                fi = pd.DataFrame(fi_res.json())
                st.subheader("Key Predictive Factors")
                st.bar_chart(data=fi, x='feature', y='importance')
            except requests.HTTPError:
                # Models not trained yet or not available — skip chart silently
                pass

        except requests.HTTPError as e:
            st.error(f"API error: {e.response.json().get('detail', str(e))}")
        except Exception as e:
            st.error(f"Error connecting to API: {e}")

# ── Tab 4: Ingest Documents ──────────────────────────────────────────────────
with tab4:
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
                    st.error(f"Upload failed: {e.response.json().get('detail', str(e))}")
                except Exception as e:
                    st.error(f"Upload failed: {e}")
