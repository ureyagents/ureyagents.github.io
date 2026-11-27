"""Build the manifest for the Lab Protocols viewer (experimental_protocols/index.html).

Scans the Microsoft Discovery output in ms_disc_output/:
    astro/<Molecule>.md                                  drafted laboratory protocol
    knowledge/molecule_bibliographies/<mol>_sources.md   live literature search
    knowledge/task_prompts/<Molecule>.md                 input prompt (where available)

Pathway metadata (name, critic confidence, reaction sequence) comes from the
selected synthesis network. The network is the gpt6_xhigh_azure /
deep_research_gpt6 / run1 final network listed in pathway_explorer/file_index.csv,
and the build checks that its critic best_pathway_id matches the pathway named
in the protocol heading.

Re-run whenever the Microsoft Discovery output changes:
    python3 experimental_protocols/build_index.py
"""

import csv
import json
import re
from pathlib import Path

BASE = Path(__file__).parent                 # .../experimental_protocols
ROOT = BASE.parent                           # repo root
MSD = BASE / "ms_disc_output"
PROTOCOLS = MSD / "astro"
BIBS = MSD / "knowledge" / "molecule_bibliographies"
PROMPTS = MSD / "knowledge" / "task_prompts"
EXPLORER = ROOT / "pathway_explorer"
OUTPUT = BASE / "protocols_index.json"

MODEL, CONFIG, RUN = "gpt6_xhigh_azure", "deep_research_gpt6", "1"

HEAD_RE = re.compile(r"^#\s*Experimental Protocol Drafting Task:\s*(?P<target>.+?)\s+—\s+Pathway\s+(?P<pid>P\d+)\s*$")


def display_name(stem):
    return stem.replace("_", "-")            # L_Alanine -> L-Alanine


def bib_stem(stem):
    return re.sub(r"^L_", "", stem).lower()  # L_Proline -> proline


def rel(path):
    return path.relative_to(BASE).as_posix()


def load_networks():
    """molecule -> path of the selected final network (no attempt suffix)."""
    out = {}
    with open(EXPLORER / "file_index.csv", newline="") as fh:
        for row in csv.DictReader(fh):
            if (row["model"], row["config"], row["run"], row["attempt"]) == (MODEL, CONFIG, RUN, ""):
                out[row["molecule"]] = row["synthesis_network_path"]
    return out


def bib_stats(text):
    def grab(pattern):
        m = re.search(pattern, text)
        return m.group(1) if m else None
    passing, listed = grab(r"Records passing screening:\s*(\d+)"), grab(r"Listed:\s*(\d+)")
    return {
        "retrieved": grab(r"Retrieved:\s*(\d{4}-\d{2}-\d{2})"),
        "passing": int(passing) if passing else None,
        "listed": int(listed) if listed else len(re.findall(r"^\d+\.\s", text, re.M)),
    }


networks = load_networks()
molecules, warnings = [], []

for proto in sorted(PROTOCOLS.glob("*.md")):
    stem = proto.stem
    text = proto.read_text(encoding="utf-8")
    m = HEAD_RE.match(text.splitlines()[0])
    if not m:
        warnings.append(f"{proto.name}: unrecognised heading")
        continue
    pid = m.group("pid")

    entry = {
        "id": stem,
        "name": display_name(stem),
        "target": m.group("target"),
        "pathway_id": pid,
        "protocol": rel(proto),
        "n_extrapolated": text.count("EXTRAPOLATED"),
        "source_review_date": (re.search(r"Source review \(checked (\d{4}-\d{2}-\d{2})\)", text) or [None, None])[1],
    }

    bib = BIBS / f"{bib_stem(stem)}_sources.md"
    if bib.exists():
        entry["bibliography"] = rel(bib)
        entry["bibliography_stats"] = bib_stats(bib.read_text(encoding="utf-8"))
    else:
        warnings.append(f"{stem}: no bibliography at {bib.name}")

    prompt = PROMPTS / f"{stem}.md"
    if prompt.exists():
        entry["prompt"] = rel(prompt)

    net_rel = networks.get(stem)
    if net_rel:
        net = json.loads((EXPLORER / net_rel).read_text(encoding="utf-8"))
        ev = net.get("evaluation", {})
        if ev.get("best_pathway_id") != pid:
            warnings.append(f"{stem}: protocol pathway {pid} != critic best {ev.get('best_pathway_id')}")
        pw = next((p for p in net["network"]["pathways"] if p["pathway_id"] == pid), None)
        pe = next((p for p in ev.get("pathway_evaluations", []) if p["pathway_id"] == pid), {})
        rxns = {r["id"]: r for r in net["network"]["reactions"]}
        if pw:
            entry["pathway_name"] = pw.get("name")
            entry["pathway_description"] = pw.get("description")
            entry["reactions"] = [
                {"id": rid, "name": rxns.get(rid, {}).get("name", rid),
                 "environment": rxns.get(rid, {}).get("environment")}
                for rid in pw.get("reaction_sequence", [])
            ]
        entry["pathway_confidence"] = pe.get("overall_confidence")
        entry["network_confidence"] = ev.get("overall_confidence")
        entry["n_pathways"] = len(net["network"]["pathways"])
        entry["network"] = net_rel
        entry["explorer_link"] = (f"../pathway_explorer/?molecule={stem}&model={MODEL}"
                                  f"&config={CONFIG}&run={RUN}")
    else:
        warnings.append(f"{stem}: no {MODEL}/{CONFIG} network in pathway_explorer/file_index.csv")

    molecules.append(entry)

molecules.sort(key=lambda e: re.sub(r"^L-", "", e["name"]).lower())
OUTPUT.write_text(json.dumps({"count": len(molecules), "molecules": molecules}, indent=2, ensure_ascii=False) + "\n",
                  encoding="utf-8")

print(f"Wrote {len(molecules)} molecules to {OUTPUT.relative_to(ROOT)}")
for w in warnings:
    print("WARNING:", w)
