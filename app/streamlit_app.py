import streamlit as st
import requests
import os
import pandas as pd

st.set_page_config(page_title="NWIS", layout="wide")
st.title("eRTMAC-NWIS — Nearby Wells Intelligence System")

API_URL = "http://localhost:8000"

tab1, tab2, tab3, tab4 = st.tabs(["Map View", "Ask NWIS (Chat)", "Risk Prediction", "Ingest Docs"])

with tab1:
    st.header("Geospatial Offset Wells")
    col1, col2 = st.columns([1, 3])
    
    with col1:
        st.subheader("Target Location")
        lat = st.number_input("Latitude", value=27.4728) # Default somewhere in Assam
        lon = st.number_input("Longitude", value=94.9120)
        radius = st.slider("Radius (km)", 1.0, 50.0, 10.0)
        
        if st.button("Generate Map"):
            try:
                res = requests.get(f"{API_URL}/wells/nearby", params={"lat": lat, "lon": lon, "radius_km": radius})
                wells = res.json().get("wells", [])
                st.write(f"Found {len(wells)} wells within {radius} km.")
                # We can load the map HTML directly if it was saved locally
                if os.path.exists("data/map.html"):
                    with open("data/map.html", 'r') as f:
                        html_data = f.read()
                    st.components.v1.html(html_data, height=500)
            except Exception as e:
                st.error(f"Error connecting to API: {e}")

with tab2:
    st.header("Knowledge Base Chat")
    query = st.text_input("Ask about historical drilling problems...")
    
    if st.button("Ask"):
        if query:
            with st.spinner("Searching..."):
                try:
                    res = requests.post(f"{API_URL}/chat", json={"query": query})
                    data = res.json()
                    st.markdown(f"**Answer:** {data.get('answer', 'No answer')}")
                    st.markdown(f"**Sources:** {', '.join(data.get('sources', []))}")
                except Exception as e:
                    st.error(f"Error connecting to API: {e}")

with tab3:
    st.header("Risk Prediction")
    st.write("Enter parameters for the proposed well.")
    
    depth = st.number_input("Total Depth (m)", value=3000.0)
    n_wells = st.number_input("Number of Offset Wells", value=3, step=1)
    n_kicks = st.number_input("Number of Offset Kicks", value=1, step=1)
    n_losses = st.number_input("Number of Offset Losses", value=0, step=1)
    avg_npt = st.number_input("Avg Offset NPT (hours)", value=12.5)
    
    if st.button("Predict Risk"):
        payload = {
            "total_depth": depth,
            "num_offset_wells": n_wells,
            "num_offset_kicks": n_kicks,
            "num_offset_losses": n_losses,
            "avg_offset_npt": avg_npt
        }
        try:
            res = requests.post(f"{API_URL}/predict_risk", json=payload)
            data = res.json()
            if "error" in data:
                st.error(data["error"])
            else:
                col_a, col_b, col_c = st.columns(3)
                col_a.metric("High Risk Probability", f"{data['high_risk_probability']:.1%}")
                col_b.metric("Predicted NPT (hours)", f"{data['predicted_npt_hours']:.1f}")
                
                risk_cat = data['risk_category']
                col_c.success(f"Risk Category: {risk_cat}") if risk_cat == 'Low' else col_c.error(f"Risk Category: {risk_cat}")
                
                # Show feature importance if available
                if os.path.exists("data/models/feature_importances.csv"):
                    st.subheader("Key Predictive Factors")
                    fi = pd.read_csv("data/models/feature_importances.csv")
                    st.bar_chart(data=fi, x='feature', y='importance')
        except Exception as e:
            st.error(f"Error connecting to API: {e}")

with tab4:
    st.header("Document Ingestion")
    uploaded_file = st.file_uploader("Upload a Drilling Report (PDF or CSV)", type=["pdf", "csv"])
    if uploaded_file is not None:
        if st.button("Upload & Process"):
            with st.spinner("Uploading..."):
                try:
                    # Provide correct mime type based on file extension
                    mime_type = "text/csv" if uploaded_file.name.endswith(".csv") else "application/pdf"
                    files = {"file": (uploaded_file.name, uploaded_file.getvalue(), mime_type)}
                    res = requests.post(f"{API_URL}/ingest", files=files)
                    st.success(res.json().get("message", "Uploaded successfully"))
                except Exception as e:
                    st.error(f"Upload failed: {e}")
