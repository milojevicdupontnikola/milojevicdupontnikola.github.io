import json
import geopandas as gpd

df = gpd.read_file("footprints.geojson")
# The site only reads `id` and `year`; drop every other column.
df = df[["id", "year", "geometry"]]
centroid = df.geometry.centroid.unary_union.centroid
df.geometry = df.geometry.translate(xoff=-centroid.x, yoff=-centroid.y)

def round_coords(c, nd=2):
    return [round(v, nd) for v in c] if isinstance(c[0], (int, float)) else [round_coords(x, nd) for x in c]

# Write compact JSON with coordinates rounded to 2 decimals (1 cm in EPSG:3035)
# straight to the repo-root canonical file.
fc = json.loads(df.to_json())
for f in fc["features"]:
    f["geometry"]["coordinates"] = round_coords(f["geometry"]["coordinates"])
with open("../footprints_centered.geojson", "w") as f:
    json.dump(fc, f, separators=(",", ":"))
with open("centroid.json", "w") as f:
    json.dump({"x": centroid.x, "y": centroid.y}, f)

df2 = gpd.read_file("../footprints_centered.geojson")
print(f"Features: {len(df2)}")
print(f"Bounds: {df2.total_bounds}")
