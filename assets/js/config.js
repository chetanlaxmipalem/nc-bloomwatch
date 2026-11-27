// Central configuration. Edit here rather than hunting through the code.
export const CONFIG = {
  liveDataUrl: "data/latest.json",          // written by scripts/fetch_data.py (GitHub Action)
  sampleDataUrl: "data/sample-snapshot.json", // synthetic, clearly labelled fallback
  waterbodiesUrl: "data/waterbodies.json",
  boundaryUrl: "data/nc-boundary.geojson",
  staleAfterHours: 12,       // warn if the live snapshot is older than this
  nearbyKm: 40,              // "nearest stations" radius for water bodies
  openMeteoUrl: "https://api.open-meteo.com/v1/forecast",
  tiles: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  // Map is locked to North Carolina (+ a small margin).
  ncBounds: [[33.75, -84.4], [36.65, -75.4]],
};

// Display labels for reading keys produced by fetch_data.py
export const READING_LABELS = {
  water_temp: "Water temperature",
  chlorophyll: "Chlorophyll (fluorescence)",
  phycocyanin: "Phycocyanin (cyanobacteria pigment)",
  do_pct: "Dissolved oxygen, % saturation",
  do_mgl: "Dissolved oxygen",
  ph: "pH",
  nitrate: "Nitrate + nitrite (as N)",
  discharge: "Streamflow (discharge)",
};
