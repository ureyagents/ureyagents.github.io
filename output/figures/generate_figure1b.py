"""Draw the selected network as a self-contained, editable Illustrator SVG.

Run with Python and RDKit from the repository root. The reference panel is
Fig1.pdf; its insertion rectangle is x=12, y=357, w=238, h=132 PDF points
(top-origin coordinates). Source arrays describe connectivity, not stoichiometry.
"""
from collections import Counter
from copy import deepcopy
from pathlib import Path
import json
import xml.etree.ElementTree as ET

from rdkit import Chem
from rdkit.Chem.Draw import rdMolDraw2D

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path('pathway_explorer/synthesis_networks/gpt6_xhigh_azure/'
              'network_L_Alanine_20261019_035049_deep_research_gpt6_run1_attempt3.json')
VALIDATION = Path('pathway_explorer/validation_report/gpt6_xhigh_azure/'
                  'network_L_Alanine_20261019_035049_deep_research_gpt6_run1_attempt3_validation.json')
OUT = Path(__file__).parent
SVG = 'http://www.w3.org/2000/svg'
ET.register_namespace('', SVG)

def el(parent, tag, attrs=None, text=None):
    item = ET.SubElement(parent, '{%s}%s' % (SVG, tag),
                         {k: str(v) for k, v in (attrs or {}).items()})
    if text is not None:
        item.text = text
    return item

data = json.loads((ROOT / SOURCE).read_text())['network']
molecules = {m['id']: m for m in data['molecules']}
pathway = next(p for p in data['pathways'] if p['pathway_id'] == 'P3')
reactions = {r['id']: r for r in data['reactions'] if r['id'] in pathway['reaction_sequence']}
colors = {'starting': '#34495E', 'intermediate': '#3498DB',
          'hub_intermediate': '#3498DB', 'target': '#E74C3C',
          'Surface': '#CE9576', 'Hydrothermal': '#C692DD',
          'Biochemical': '#1ABC9C', 'edge': '#555566', 'recall': '#888888'}

# Repeated small-molecule occurrences retain the canonical source IDs.
# All 23 source incidences appear exactly once, including H2 and CO returns.
nodes = {
    'methane': ('mol_002', 55, 55, 29, 'CH4', None),
    'ammonia-discharge': ('mol_003', 145, 55, 29, 'NH3', None),
    'water-discharge': ('mol_001', 235, 55, 29, 'H2O', None),
    'hydrogen': ('mol_004', 335, 55, 29, 'H2', None),
    'formaldehyde': ('mol_008', 75, 240, 41, None, 'Formaldehyde'),
    'cyanide': ('mol_006', 375, 157, 34, 'HCN', None),
    'acetylene': ('mol_009', 60, 355, 30, 'C2H2', None),
    'carbon-monoxide': ('mol_010', 160, 465, 29, 'CO', None),
    'water-hydration': ('mol_001', 265, 465, 29, 'H2O', None),
    'acetaldehyde': ('mol_007', 375, 365, 46, None, 'Acetaldehyde'),
    'ammonia-strecker': ('mol_003', 520, 125, 29, 'NH3', None),
    'water-strecker': ('mol_001', 520, 400, 29, 'H2O', None),
    'alaninonitrile': ('mol_011', 650, 260, 49, None, 'Alaninonitrile'),
    'water-hydrolysis': ('mol_001', 785, 125, 29, 'H2O', None),
    'l-alanine': ('mol_012', 925, 195, 49, None, 'L-Alanine'),
    'd-alanine': ('mol_013', 925, 395, 49, None, 'D-Alanine'),
    'ammonia-hydrolysis': ('mol_003', 785, 440, 29, 'NH3', None),
}
rx_positions = {'rxn_001': (205, 163), 'rxn_003': (205, 365),
                'rxn_004': (520, 260), 'rxn_005': (785, 260)}

# Edges are explicit to preserve semantic connectivity while hand-routing the
# two precursor branches for the available small panel. Paths end on rings.
edges = [
    ('methane', 'rxn_001', 'reactant', 'M 69 81 C 99 113 155 137 184 155'),
    ('ammonia-discharge', 'rxn_001', 'reactant', 'M 158 81 L 197 145'),
    ('water-discharge', 'rxn_001', 'reactant', 'M 227 83 L 210 145'),
    ('hydrogen', 'rxn_001', 'reactant', 'M 311 72 C 290 102 249 131 226 151'),
    ('rxn_001', 'hydrogen', 'product', 'M 226 163 C 301 157 349 129 339 84'),
    ('rxn_001', 'cyanide', 'product', 'M 226 163 L 341 157'),
    ('rxn_001', 'formaldehyde', 'product', 'M 184 173 C 157 187 131 203 109 217'),
    ('rxn_001', 'acetaldehyde', 'product', 'M 226 175 C 282 217 317 281 353 325'),
    ('acetylene', 'rxn_003', 'reactant', 'M 90 357 L 184 364'),
    ('carbon-monoxide', 'rxn_003', 'reactant', 'M 172 439 C 192 415 201 397 203 383'),
    ('water-hydration', 'rxn_003', 'reactant', 'M 248 442 C 236 422 218 402 211 383'),
    ('rxn_003', 'carbon-monoxide', 'product', 'M 184 374 C 148 389 139 415 153 437'),
    ('rxn_003', 'acetaldehyde', 'product', 'M 226 365 L 329 365'),
    ('cyanide', 'rxn_004', 'reactant', 'M 407 170 C 450 187 473 223 499 251'),
    ('acetaldehyde', 'rxn_004', 'reactant', 'M 414 341 C 451 319 476 288 499 269'),
    ('ammonia-strecker', 'rxn_004', 'reactant', 'M 520 154 L 520 242'),
    ('rxn_004', 'alaninonitrile', 'product', 'M 541 260 L 601 260'),
    ('rxn_004', 'water-strecker', 'product', 'M 520 278 L 520 371'),
    ('alaninonitrile', 'rxn_005', 'reactant', 'M 699 260 L 764 260'),
    ('water-hydrolysis', 'rxn_005', 'reactant', 'M 785 154 L 785 242'),
    ('rxn_005', 'l-alanine', 'product', 'M 806 253 C 833 240 853 210 877 202'),
    ('rxn_005', 'd-alanine', 'product', 'M 806 272 C 851 302 852 369 877 384'),
    ('rxn_005', 'ammonia-hydrolysis', 'product', 'M 785 278 L 785 411'),
]

canonical = lambda n: nodes[n][0] if n in nodes else n
actual = Counter((canonical(a), canonical(b), kind) for a, b, kind, _ in edges)
expected = Counter()
for rid, r in reactions.items():
    expected.update((mid, rid, 'reactant') for mid in r['inputs'])
    expected.update((rid, mid, 'product') for mid in r['outputs'])
assert actual == expected, (actual - expected, expected - actual)
assert len({n[0] for n in nodes.values()}) == 12

root = ET.Element('{%s}svg' % SVG, {
    'version': '1.1', 'width': '238pt', 'height': '132pt',
    'viewBox': '0 0 1000 554.621849', 'role': 'img',
    'aria-labelledby': 'figure-title figure-description',
    'font-family': 'Helvetica, Arial, sans-serif',
})
el(root, 'title', {'id': 'figure-title'},
   'Figure 1b — GPT-6, Deep Research GPT, attempt 3, pathway P3')
el(root, 'desc', {'id': 'figure-description'},
   'Acetylene–NiS carbonyl supply followed by Strecker chemistry. '
   'Four reactions connect twelve unique molecules through twenty-three directed edges. '
   'Starting molecules have dark rings, intermediates blue rings, and L-alanine a red ring. '
   'Reactant edges are solid; product edges dashed. Surface reactions are brown and '
   'hydrothermal reactions purple. Reaction 5 has the high-recall gray outline. '
   'Shared water and ammonia molecules are repeated for legibility. '
   'The products are an unresolved L/D-alanine mixture.')
metadata = {'network_source': str(SOURCE), 'validation_source': str(VALIDATION),
            'model': 'gpt6_xhigh_azure', 'research': 'deep_research_gpt6',
            'attempt': 3, 'pathway': pathway, 'colors_from': 'Fig1.pdf panel-b legend',
            'placement_pdf_points': {'x': 12, 'y_from_top': 357, 'width': 238, 'height': 132},
            'reaction_ids': list(reactions), 'unique_molecules': 12, 'edges': 23,
            'high_recall_reactions': ['rxn_005'],
            'recall_note': 'Validation weighted_score fallback, consistent with explorer data-loader.js.',
            'hub_style': 'Mapped to blue Intermediate, as specified by the printed legend.'}
el(root, 'metadata', text=json.dumps(metadata, ensure_ascii=False, indent=2))

edge_layer = el(root, 'g', {'id': 'edges', 'fill': 'none', 'stroke': colors['edge'],
                          'stroke-width': '3.1', 'stroke-linecap': 'butt'})
for source, target, kind, path in edges:
    attrs = {'id': f'edge-{source}-{target}', 'd': path,
             'data-source': canonical(source), 'data-target': canonical(target),
             'data-kind': kind}
    if kind == 'product':
        attrs['stroke-dasharray'] = '12.49 8.33'
    p = el(edge_layer, 'path', attrs)
    el(p, 'title', text=f'{canonical(source)} → {canonical(target)} ({kind})')

reaction_layer = el(root, 'g', {'id': 'reactions'})
for rid, (x, y) in rx_positions.items():
    r = reactions[rid]
    g = el(reaction_layer, 'g', {'id': rid, 'data-environment': r['environment']})
    el(g, 'title', text=f'{rid}: {r["name"]}. {r["environment"]}.')
    if rid == 'rxn_005':
        el(g, 'rect', {'x': x-27, 'y': y-24, 'width': 54, 'height': 48,
                      'rx': 7, 'fill': '#FFFFFF', 'stroke': colors['recall'], 'stroke-width': 4.16})
    el(g, 'rect', {'x': x-21, 'y': y-18, 'width': 42, 'height': 36, 'rx': 5,
                  'fill': colors[r['environment']]})
    el(g, 'text', {'x': x, 'y': y+8, 'text-anchor': 'middle', 'font-size': 23,
                  'fill': '#222222'}, str(int(rid.split('_')[1])))

def formula(g, value, x, y):
    el(g, 'text', {'x': x, 'y': y+8, 'text-anchor': 'middle',
                   'fill': '#222222', 'font-size': 24},
       value.translate(str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')))

def structure(g, mid, x, y, radius):
    mol = Chem.MolFromInchi(molecules[mid]['inchi'])
    assert mol is not None
    width, height = (76, 56) if mid == 'mol_008' else (88, 66)
    drawer = rdMolDraw2D.MolDraw2DSVG(width, height)
    options = drawer.drawOptions()
    options.useBWAtomPalette()
    options.clearBackground = False
    options.bondLineWidth = 2.2
    options.fixedFontSize = 21
    options.padding = 0.08
    options.addStereoAnnotation = False
    if mid == 'mol_008':
        options.atomLabels[0] = 'H<sub>2</sub>C'
    drawer.DrawMolecule(mol)
    drawer.FinishDrawing()
    drawing = ET.fromstring(drawer.GetDrawingText())
    scale = 0.84 if mid in ('mol_012', 'mol_013') else 0.94
    group = el(g, 'g', {'transform': f'translate({x-width*scale/2} {y-height*scale/2}) scale({scale})',
                       'data-inchi': molecules[mid]['inchi']})
    for child in drawing:
        group.append(deepcopy(child))

node_layer = el(root, 'g', {'id': 'molecules'})
for occurrence, (mid, x, y, radius, value, label) in nodes.items():
    m = molecules[mid]
    g = el(node_layer, 'g', {'id': occurrence, 'data-molecule-id': mid, 'data-role': m['role']})
    el(g, 'title', text=f'{m["common_name"]} ({mid}; {m["role"]})')
    el(g, 'circle', {'cx': x, 'cy': y, 'r': radius, 'fill': '#FFFFFF',
                    'stroke': colors[m['role']], 'stroke-width': 3.68})
    if value:
        formula(g, value, x, y)
    else:
        structure(g, mid, x, y, radius)
    if label:
        el(g, 'text', {'x': x, 'y': y+radius+24, 'text-anchor': 'middle',
                      'font-size': 21, 'fill': '#333333'}, label)

notes = el(root, 'g', {'id': 'notes', 'fill': '#555555', 'font-size': 19})
el(notes, 'text', {'x': 500, 'y': 533, 'text-anchor': 'middle'},
   'Shared species are repeated; L- and D-alanine form in the same mixture.')

ET.indent(root)
output = OUT / 'figure1b-gpt6-attempt3-pathway3.svg'
ET.ElementTree(root).write(output, encoding='utf-8', xml_declaration=True)
print(f'{output}: 12 unique molecules, 4 reactions, 23 verified edges; 238 × 132 pt.')
