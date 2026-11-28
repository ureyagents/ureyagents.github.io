/**
 * main.js — Application entry point.
 * Wires together all modules and handles UI events.
 */
(function() {
  'use strict';

  var SV = window.SynthVis;

  var fullGraph = null;      // always holds the complete graph
  var currentGraph = null;   // currently rendered graph (full or filtered)

  // Parsed file index rows from file_index.csv
  var fileIndex = [];
  var selectedRun = null;    // set by an indexed deep link; cleared by selector changes

  function init() {
    var cyContainer = document.getElementById('cy');
    if (!cyContainer) return;

    SV.initCytoscape(cyContainer);
    setupUIHandlers();
    setupCytoscapeCallbacks();

    // Load file index, then populate dropdowns and auto-load default
    loadFileIndex().then(function() {
      // Molecule-first: populate all molecules, then cascade to model/config/attempt
      populateMoleculeDropdownAll();
      var molSelect = document.getElementById('select-molecule');
      if (molSelect.querySelector('option[value="L_Alanine"]')) {
        molSelect.value = 'L_Alanine';
      }
      onMoleculeChange(false);
      applyInitialDatasetLink();
      loadSelectedDataset();
    }).catch(function(err) {
      console.error('Failed to load file_index.csv:', err);
      showStatus('Error loading file index.');
    });
  }

  // ===== File Index =====

  function loadFileIndex() {
    return fetch('file_index.csv')
      .then(function(r) { return r.text(); })
      .then(function(text) {
        var lines = text.trim().split('\n');
        var headers = lines[0].split(',');
        fileIndex = [];
        for (var i = 1; i < lines.length; i++) {
          var cols = lines[i].split(',');
          if (cols.length < headers.length) continue;
          var row = {};
          for (var j = 0; j < headers.length; j++) {
            row[headers[j].trim()] = cols[j].trim();
          }
          fileIndex.push(row);
        }
      });
  }

  // ===== Dataset Selectors =====

  var DEFAULT_MODEL = 'gpt6_xhigh_azure';
  var DEFAULT_CONFIG = 'deep_research_gpt6';

  var MODEL_LABELS = {
    'gpt41_direct_azure': 'GPT 4.1',
    'gpt5.4_xhigh_azure': 'GPT 5.4 (extra-high reasoning)',
    'gpt6_xhigh_azure': 'GPT 6 (extra-high reasoning)'
  };

  var CONFIG_LABELS = {
    'deep_research_claudeopus5.5': 'Deep research \u2013 Claude Opus 5.5 agent',
    'deep_research_gpt6': 'Deep research \u2013 GPT 6 agent',
    'perfect_rag': 'Given reference papers (Perfect RAG)',
    'no_research': 'No research (model knowledge only)',
    'Naive': 'Single prompt (one-shot baseline)'
  };

  // One-line plain-language explanation of each research mode (tooltips + guide).
  var CONFIG_HELP = {
    'deep_research_claudeopus5.5': 'A Claude Opus 5.5 research agent searched the literature first and wrote a report the model could use.',
    'deep_research_gpt6': 'A GPT 6 research agent searched the literature first and wrote a report the model could use.',
    'perfect_rag': 'The model was handed the relevant reference papers directly (an upper bound on retrieval).',
    'no_research': 'The model worked only from what it already knew, in the full multi-step pipeline.',
    'Naive': 'A single prompt with no pipeline, critic loop or research \u2014 the simplest baseline.'
  };
  SV.CONFIG_LABELS = CONFIG_LABELS;
  SV.CONFIG_HELP = CONFIG_HELP;

  function populateMoleculeDropdownAll() {
    var select = document.getElementById('select-molecule');
    var seen = {};
    select.innerHTML = '';
    fileIndex.forEach(function(row) {
      if (!seen[row.molecule]) {
        seen[row.molecule] = true;
        var opt = document.createElement('option');
        opt.value = row.molecule;
        opt.textContent = row.molecule.replace(/_/g, ' ');
        select.appendChild(opt);
      }
    });
  }

  function populateModelDropdown(molecule) {
    var select = document.getElementById('select-model');
    var seen = {};
    select.innerHTML = '';
    fileIndex.forEach(function(row) {
      if (row.molecule === molecule && !seen[row.model]) {
        seen[row.model] = true;
        var opt = document.createElement('option');
        opt.value = row.model;
        opt.textContent = MODEL_LABELS[row.model] || row.model;
        select.appendChild(opt);
      }
    });
    if (seen[DEFAULT_MODEL]) select.value = DEFAULT_MODEL;
  }

  function populateConfigDropdown(model, molecule) {
    var select = document.getElementById('select-config');
    var seen = {};
    select.innerHTML = '';
    fileIndex.forEach(function(row) {
      if (row.model === model && row.molecule === molecule && !seen[row.config]) {
        seen[row.config] = true;
        var opt = document.createElement('option');
        opt.value = row.config;
        opt.textContent = CONFIG_LABELS[row.config] || row.config;
        if (CONFIG_HELP[row.config]) opt.title = CONFIG_HELP[row.config];
        select.appendChild(opt);
      }
    });
    if (seen[DEFAULT_CONFIG]) select.value = DEFAULT_CONFIG;
  }

  // Dim selects that offer only one choice and explain why they look locked.
  function syncStepState() {
    ['select-molecule', 'select-model', 'select-config'].forEach(function(id) {
      var sel = document.getElementById(id);
      var group = sel.closest('.select-group');
      if (!group) return;
      if (!group.dataset.baseTitle) group.dataset.baseTitle = group.title || '';
      var single = sel.options.length <= 1;
      group.classList.toggle('single', single);
      group.title = single
        ? group.dataset.baseTitle + ' (Only one option was run for this molecule.)'
        : group.dataset.baseTitle;
    });
  }

  // Only the latest attempt for each molecule/model/config is shown.
  var selectedAttempt = '';

  function getLatestAttempt(model, molecule, config) {
    var last = '';
    fileIndex.forEach(function(row) {
      if (row.model === model && row.molecule === molecule && row.config === config && row.attempt !== '') {
        if (last === '' || Number(row.attempt) > Number(last)) last = row.attempt;
      }
    });
    return last;
  }

  function updateSelectedAttempt() {
    selectedAttempt = getLatestAttempt(
      document.getElementById('select-model').value,
      document.getElementById('select-molecule').value,
      document.getElementById('select-config').value
    );
  }

  // Accept dataset identifiers only: paths always come from file_index.csv.
  // The embedded review explorer uses f/v/m instead, so its one-row index keeps
  // the existing startup behavior.
  function applyInitialDatasetLink() {
    var params = new URLSearchParams(window.location.search);
    var fields = ['molecule', 'model', 'config', 'run'];
    if (!fields.some(function(field) { return params.has(field); })) return;

    var candidates = fileIndex.filter(function(row) {
      return fields.every(function(field) {
        return !params.has(field) || row[field] === params.get(field);
      });
    });
    if (!candidates.length) return;  // invalid links leave the default selection intact

    var defaults = {
      molecule: document.getElementById('select-molecule').value,
      model: DEFAULT_MODEL,
      config: DEFAULT_CONFIG
    };
    ['molecule', 'model', 'config'].forEach(function(field) {
      if (params.has(field)) return;
      var preferred = candidates.filter(function(row) { return row[field] === defaults[field]; });
      if (preferred.length) candidates = preferred;
    });
    var latest = getLatestAttempt(candidates[0].model, candidates[0].molecule, candidates[0].config);
    candidates = candidates.filter(function(row) {
      return row.model === candidates[0].model && row.molecule === candidates[0].molecule &&
             row.config === candidates[0].config && row.attempt === latest;
    });
    if (!candidates.length) return;

    var row = candidates[0];
    document.getElementById('select-molecule').value = row.molecule;
    onMoleculeChange(false);
    document.getElementById('select-model').value = row.model;
    onModelChange(false);
    document.getElementById('select-config').value = row.config;
    onConfigChange(false);
    selectedRun = params.has('run') ? row.run : null;
  }

  function onMoleculeChange(autoLoad) {
    selectedRun = null;
    var molecule = document.getElementById('select-molecule').value;
    populateModelDropdown(molecule);
    onModelChange(false);
    if (autoLoad !== false) loadSelectedDataset();
  }

  function onModelChange(autoLoad) {
    selectedRun = null;
    var molecule = document.getElementById('select-molecule').value;
    var model = document.getElementById('select-model').value;
    populateConfigDropdown(model, molecule);
    updateSelectedAttempt();
    syncStepState();
    if (autoLoad !== false) loadSelectedDataset();
  }

  function onConfigChange(autoLoad) {
    selectedRun = null;
    updateSelectedAttempt();
    syncStepState();
    if (autoLoad !== false) loadSelectedDataset();
  }

  function findSelectedRow() {
    var model = document.getElementById('select-model').value;
    var molecule = document.getElementById('select-molecule').value;
    var config = document.getElementById('select-config').value;
    var attempt = selectedAttempt;
    for (var i = 0; i < fileIndex.length; i++) {
      var row = fileIndex[i];
      if (row.model === model && row.molecule === molecule && row.config === config && row.attempt === attempt
          && (selectedRun === null || row.run === selectedRun)) {
        return row;
      }
    }
    return null;
  }

  function loadSelectedDataset() {
    var row = findSelectedRow();
    if (!row) {
      showStatus('No matching dataset found.');
      return;
    }
    showStatus('Loading...');
    var chemoriginsPath = 'chemorigins/' + row.molecule + '.json';
    SV.loadFromPaths(row.synthesis_network_path, row.validation_path, chemoriginsPath)
      .then(function(graph) {
        fullGraph = graph;
        currentGraph = graph;
        renderAll(graph);
        if (SV.maybeShowGuide) SV.maybeShowGuide();
      })
      .catch(function(err) {
        showStatus('Error: ' + err.message);
        console.error(err);
      });
  }

  function renderAll(graph, skipPathwayPopulate) {
    currentGraph = graph;
    SV._currentGraph = graph;

    var positions = SV.computeLayout(graph.molecules, graph.reactions, graph.edges);

    // Store positions on model nodes
    positions.forEach(function(pos, id) {
      var node = graph.molecules.get(id) || graph.reactions.get(id);
      if (node) { node.x = pos.x; node.y = pos.y; node.w = pos.w; node.h = pos.h; }
    });

    // Build and render Cytoscape elements
    var elements = SV.buildCytoscapeElements(graph, positions);
    SV.cy.json({ elements: elements });
    SV.cy.layout({ name: 'preset' }).run();
    SV.cy.fit(undefined, 30);

    // Async-load PubChem images
    SV.loadPubChemImages(graph);

    // Update UI
    document.title = 'Synthesis Network: ' + graph.meta.targetMolecule;

    if (!skipPathwayPopulate) {
      populatePathwayFilter(fullGraph || graph);
    }
    renderLegend();
    updateEvalPanel(graph);

    // Re-apply canvas limit if set
    if (SV._canvasLimitW && SV._canvasLimitH) {
      SV.setCanvasLimit(SV._canvasLimitW, SV._canvasLimitH);
    }

    var nMol = graph.molecules.size;
    var nRxn = graph.reactions.size;
    var nEdge = graph.edges.length;
    showStatus(nMol + ' molecules, ' + nRxn + ' reactions, ' + nEdge + ' edges');
  }

  // ===== UI Event Handlers =====

  function setupUIHandlers() {
    // Dataset selectors
    document.getElementById('select-model').addEventListener('change', function() { onModelChange(); });
    document.getElementById('select-molecule').addEventListener('change', function() { onMoleculeChange(); });
    document.getElementById('select-config').addEventListener('change', function() { onConfigChange(); });

    // Buttons
    document.getElementById('btn-reset').addEventListener('click', function() {
      if (!fullGraph) {
        SV.resetView();
        return;
      }
      document.getElementById('pathway-select').value = '__all__';
      renderAll(fullGraph);
    });

    document.getElementById('btn-fit').addEventListener('click', function() {
      SV.resetView();
    });

    // Zoom controls
    document.getElementById('btn-zoom-in').addEventListener('click', function() {
      SV.zoomIn();
    });
    document.getElementById('btn-zoom-out').addEventListener('click', function() {
      SV.zoomOut();
    });

    // Pathway filter
    document.getElementById('pathway-select').addEventListener('change', onPathwayFilter);

    // Evaluation panel minimize/maximize toggle
    document.getElementById('eval-panel-toggle').addEventListener('click', function() {
      var panel = document.getElementById('eval-panel');
      var btn = document.getElementById('eval-panel-toggle');
      panel.classList.toggle('minimized');
      btn.innerHTML = panel.classList.contains('minimized') ? '&#x002B;' : '&#x2212;';
      btn.title = panel.classList.contains('minimized') ? 'Expand' : 'Minimize';
    });

    // Legend collapse toggle (attached once; renderLegend runs on every render)
    var legendToggle = document.getElementById('legend-toggle');
    legendToggle.addEventListener('click', function() {
      var legend = document.getElementById('legend');
      legend.classList.toggle('collapsed');
      var collapsed = legend.classList.contains('collapsed');
      legendToggle.innerHTML = collapsed ? '&#x002B;' : '&#x2212;';
      legendToggle.title = collapsed ? 'Expand' : 'Collapse';
    });

    // Guide button
    document.getElementById('btn-guide').addEventListener('click', function() {
      if (SV.openGuide) SV.openGuide();
    });

    // Keep Cytoscape's size in sync when the toolbar wraps onto more rows
    if (window.ResizeObserver) {
      new ResizeObserver(function() {
        if (SV.cy) SV.cy.resize();
      }).observe(document.getElementById('toolbar'));
    }

    document.addEventListener('keydown', function(e) {
      if (!(e.ctrlKey || e.metaKey) || (e.key !== 'a' && e.key !== 's')) return;
      // Leave browser shortcuts alone unless 2+ nodes are selected on the canvas
      if (SV.guideOpen) return;
      if (e.target && e.target.closest && e.target.closest('input, select, textarea, [contenteditable]')) return;
      if (!SV.cy || SV.cy.$('node:selected').length < 2) return;
      e.preventDefault();
      // Ctrl/Cmd+A: Horizontal align center (same X); Ctrl/Cmd+S: Vertical align center (same Y)
      if (e.key === 'a') SV.alignSelectedHorizontal();
      else SV.alignSelectedVertical();
    });

    // ChemOrigins side panel
    document.getElementById('btn-chemorigins').addEventListener('click', function() {
      var panel = document.getElementById('chemorigins-panel');
      if (panel.classList.contains('open')) {
        panel.classList.remove('open');
        return;
      }
      var molecule = document.getElementById('select-molecule').value;
      if (!molecule) return;
      document.getElementById('chemorigins-panel-img').src = 'chemorigins/' + molecule + '.png';
      panel.classList.add('open');
    });

    document.getElementById('chemorigins-panel-close').addEventListener('click', function() {
      document.getElementById('chemorigins-panel').classList.remove('open');
    });

    // Sidebar close
    document.getElementById('sidebar-close').addEventListener('click', closeSidebar);
  }

  // ===== Cytoscape Event Callbacks =====

  function setupCytoscapeCallbacks() {
    SV._onNodeTap = function(nodeId) {
      if (!currentGraph) return;
      openSidebar(nodeId, currentGraph);
    };

    SV._onBackgroundTap = function() {
      closeSidebar();
    };

    SV._onNodeCxttap = function(nodeId, screenPos) {
      if (SV.showContextMenu) {
        SV.showContextMenu(nodeId, screenPos.x, screenPos.y);
      }
    };
  }

  // ===== Pathway Filter =====

  function populatePathwayFilter(graph) {
    var select = document.getElementById('pathway-select');
    select.innerHTML = '<option value="__all__">All pathways (whole network)</option>';
    var evalMap = graph.pathwayEvalMap || new Map();
    function confidence(pw) {
      var pe = evalMap.get(pw.id);
      return pe && typeof pe.overall_confidence === 'number' ? pe.overall_confidence : null;
    }
    // Rank by critic confidence (highest first); unscored pathways go last, original order kept for ties.
    var ranked = (graph.pathways || []).map(function(pw, i) {
      return { pw: pw, conf: confidence(pw), idx: i };
    }).sort(function(a, b) {
      if (a.conf === b.conf) return a.idx - b.idx;
      if (a.conf === null) return 1;
      if (b.conf === null) return -1;
      return b.conf - a.conf || a.idx - b.idx;
    });
    if (!ranked.length) return;
    var group = document.createElement('optgroup');
    group.label = 'Ranked by critic confidence (highest first)';
    ranked.forEach(function(item, rank) {
      var opt = document.createElement('option');
      opt.value = item.pw.id;
      var confLabel = item.conf !== null
        ? ' \u2014 ' + Math.round(item.conf * 100) + '% confidence'
        : ' \u2014 not scored';
      opt.textContent = '#' + (rank + 1) + ' \u00b7 ' + item.pw.id + ': ' + SV.truncate(item.pw.name, 35) + confLabel;
      opt.title = item.pw.name;
      group.appendChild(opt);
    });
    select.appendChild(group);
  }

  function getViewMode() {
    return 'highlight';
  }

  function onPathwayFilter(e) {
    var val = e.target.value;
    if (!fullGraph) return;

    var mode = getViewMode();

    if (val === '__all__') {
      // Restore full graph
      renderAll(fullGraph, true);
      updateEvalPanel(fullGraph);
      return;
    }

    var pathway = fullGraph.pathways.find(function(p) { return p.id === val; });
    if (!pathway) return;

    if (mode === 'isolate') {
      // Build sub-graph and re-render with fresh layout
      var subgraph = buildPathwaySubgraph(fullGraph, pathway);
      renderAll(subgraph, true);
      updateEvalPanelForPathway(fullGraph, val);
    } else {
      // Highlight mode: render full graph, dim non-pathway nodes
      if (currentGraph !== fullGraph) {
        renderAll(fullGraph, true);
      }

      var rxnSet = new Set(pathway.reactionSequence);
      var molSet = new Set();

      rxnSet.forEach(function(rxnId) {
        var rxn = fullGraph.reactions.get(rxnId);
        if (rxn) {
          rxn.inputs.forEach(function(id) { molSet.add(id); });
          rxn.outputs.forEach(function(id) { molSet.add(id); });
        }
      });

      // Dim all elements, then undim pathway members
      SV.cy.elements().addClass('dimmed');

      molSet.forEach(function(id) {
        SV.cy.getElementById(id).removeClass('dimmed');
      });
      rxnSet.forEach(function(id) {
        var cyNode = SV.cy.getElementById(id);
        cyNode.removeClass('dimmed');
        // Also undim edges connected to pathway reactions
        cyNode.connectedEdges().forEach(function(edge) {
          var otherId = edge.source().id() === id ? edge.target().id() : edge.source().id();
          if (molSet.has(otherId) || rxnSet.has(otherId)) {
            edge.removeClass('dimmed');
          }
        });
      });

      updateEvalPanelForPathway(fullGraph, val);
    }
  }

  /**
   * Build a filtered sub-graph containing only the reactions in a pathway
   * and the molecules they consume/produce.
   */
  function buildPathwaySubgraph(graph, pathway) {
    var rxnIds = new Set(pathway.reactionSequence);
    var molIds = new Set();

    // Collect all molecules referenced by pathway reactions
    rxnIds.forEach(function(rxnId) {
      var rxn = graph.reactions.get(rxnId);
      if (rxn) {
        rxn.inputs.forEach(function(id) { molIds.add(id); });
        rxn.outputs.forEach(function(id) { molIds.add(id); });
      }
    });

    // Build filtered molecules map
    var filteredMols = new Map();
    molIds.forEach(function(id) {
      var mol = graph.molecules.get(id);
      if (mol) {
        // Clone to avoid mutating the original
        filteredMols.set(id, Object.assign({}, mol, { svgEl: null }));
      }
    });

    // Build filtered reactions map
    var filteredRxns = new Map();
    rxnIds.forEach(function(id) {
      var rxn = graph.reactions.get(id);
      if (rxn) {
        filteredRxns.set(id, Object.assign({}, rxn, { svgEl: null }));
      }
    });

    // Build filtered edges (only those connecting nodes in the sub-graph)
    var allNodeIds = new Set(molIds);
    rxnIds.forEach(function(id) { allNodeIds.add(id); });

    var filteredEdges = graph.edges
      .filter(function(e) {
        return allNodeIds.has(e.sourceId) && allNodeIds.has(e.targetId);
      })
      .map(function(e) {
        return Object.assign({}, e, { svgEl: null });
      });

    return {
      molecules: filteredMols,
      reactions: filteredRxns,
      edges: filteredEdges,
      pathways: [pathway],
      validationMap: graph.validationMap,
      evaluation: graph.evaluation,
      pathwayEvalMap: graph.pathwayEvalMap,
      meta: Object.assign({}, graph.meta, {
        targetMolecule: graph.meta.targetMolecule + ' \u2014 ' + pathway.id
      })
    };
  }

  // ===== Node Click → Sidebar =====

  function openSidebar(nodeId, graph) {
    var sidebar = document.getElementById('sidebar');
    var content = document.getElementById('sidebar-content');

    var isMol = graph.molecules.has(nodeId);
    var node = isMol ? graph.molecules.get(nodeId) : graph.reactions.get(nodeId);

    if (isMol) {
      document.getElementById('sidebar-title').textContent = 'Molecule Details';
      content.innerHTML = buildMoleculeSidebar(node);
    } else {
      document.getElementById('sidebar-title').textContent = 'Reaction Details';
      content.innerHTML = buildReactionSidebar(node, graph);
    }

    sidebar.classList.add('open');
  }

  function closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
  }

  function buildMoleculeSidebar(mol) {
    var roleLabel = mol.role.replace(/_/g, ' ');
    var roleClass = mol.role;

    var html = '';

    // PubChem 2D structure image
    var lookupName = mol.commonName || mol.iupacName || mol.formula;
    if (lookupName) {
      var imgUrl = SV.pubchemImageUrl(lookupName, '300x300');
      var imgId = 'sidebar-pubchem-img';
      html += '<div class="sidebar-section" style="text-align:center;">';
      html += '  <img id="' + imgId + '" src="' + escapeHtml(imgUrl) + '" alt="2D structure of ' + escapeHtml(lookupName) + '"';
      html += '    style="max-width:100%;max-height:200px;border-radius:8px;background:#fff;border:1px solid var(--border-color);"';
      html += '    onerror="this.style.display=\'none\'">';
      html += '</div>';
    }

    html += '<div class="sidebar-section">';
    html += '  <h4>Identity</h4>';
    html += '  <div style="font-size:16px;font-weight:700;margin-bottom:4px;">' + escapeHtml(mol.formula) + '</div>';
    html += '  <div style="color:var(--text-secondary);font-size:13px;">' + escapeHtml(mol.commonName) + '</div>';
    if (mol.iupacName && mol.iupacName !== mol.commonName) {
      html += '  <div style="color:var(--text-muted);font-size:11px;margin-top:3px;">' + escapeHtml(mol.iupacName) + '</div>';
    }
    if (mol.inchi) {
      html += '  <div style="color:var(--text-muted);font-size:9px;margin-top:3px;word-break:break-all;">' + escapeHtml(mol.inchi) + '</div>';
    }
    html += '</div>';

    html += '<div class="sidebar-section">';
    html += '  <h4>Role</h4>';
    html += '  <span class="badge badge-role badge-' + roleClass + '">' + roleLabel + '</span>';
    html += '</div>';

    if (mol.environmentFormed) {
      html += '<div class="sidebar-section">';
      html += '  <h4>Environment Formed</h4>';
      html += '  <span class="badge badge-env badge-' + mol.environmentFormed + '">' + mol.environmentFormed + '</span>';
      html += '</div>';
    }

    return html;
  }

  function buildSimScoreBar(label, score) {
    if (score == null) return '';
    var pct = (score * 100).toFixed(0);
    var color = SV.scoreColor(score);
    return '<div class="score-row">' +
           '<span class="score-label">' + escapeHtml(label) + '</span>' +
           '<div class="score-bar-bg"><div class="score-bar-fill" style="width:' + pct + '%;background:' + color + '"></div></div>' +
           '<span class="score-value" style="color:' + color + '">' + pct + '%</span>' +
           '</div>';
  }

  function buildChemoriginsRef(v, graph) {
    var html = '';
    var chemMap = graph && graph.chemoriginsMap;
    if (!chemMap || chemMap.size === 0) return html;
    if (!v.pathway_match) return html;

    // Determine which match to display: best_match if valid, otherwise top from matches[]
    var match = null;
    var bm = v.pathway_match.best_match;
    if (bm && bm.match_type && bm.match_type !== 'none' && bm.matched_reaction_key) {
      match = bm;
    } else if (v.pathway_match.matches && v.pathway_match.matches.length > 0) {
      match = v.pathway_match.matches[0];
    }
    if (!match || !match.matched_reaction_key) return html;

    var ref = chemMap.get(match.matched_reaction_key);
    if (!ref) return html;

    html += '<div class="chemorigins-ref">';
    html += '<h5>ChemOrigins Reference</h5>';

    // Reaction key
    html += '<div class="ref-key">' + escapeHtml(match.matched_reaction_key) + '</div>';

    // Reaction string: Reactants -> Products
    var reactantStrs = (ref.reactants || []).map(function(m) {
      var name = m.title && m.title !== 'None' ? ' (' + m.title + ')' : '';
      return m.formula + name;
    });
    var productStrs = (ref.products || []).map(function(m) {
      var name = m.title && m.title !== 'None' ? ' (' + m.title + ')' : '';
      return m.formula + name;
    });
    if (reactantStrs.length > 0 || productStrs.length > 0) {
      html += '<div class="ref-reaction-str">' +
              escapeHtml(reactantStrs.join(' + ') + ' \u2192 ' + productStrs.join(' + ')) +
              '</div>';
    }

    // Similarity scores
    var prodSim = match.product_similarity;
    var reactSim = match.reactant_similarity;
    var coverage = (prodSim != null && reactSim != null)
      ? (prodSim + reactSim) / 2
      : null;

    html += '<div style="margin-top:6px;">';
    html += buildSimScoreBar('Product Similarity', prodSim);
    html += buildSimScoreBar('Reactant Similarity', reactSim);
    html += buildSimScoreBar('Coverage Score', coverage);
    // Newer validation reports score matches by DRFP Tanimoto similarity
    html += buildSimScoreBar('DRFP Similarity', match.drfp_similarity);
    html += '</div>';

    // Source citation from chemorigins
    if (ref.conditions && ref.conditions.length > 0 && ref.conditions[0].sources) {
      var src = ref.conditions[0].sources;
      html += '<div style="margin-top:6px;">';
      var authorFirst = (src.authors || '').split(',')[0];
      html += '<div class="citation">';
      html += escapeHtml(authorFirst) + ' et al. (' + src.year + '). <em>' + escapeHtml(src.journal || '') + '</em>';
      if (src.doi) {
        html += ' <a href="https://doi.org/' + escapeHtml(src.doi.trim()) + '" target="_blank">DOI</a>';
      }
      html += '</div>';
      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  function buildReactionSidebar(rxn, graph) {
    var v = rxn.validation;
    var html = '';

    // Header
    html += '<div class="sidebar-section">';
    html += '  <h4>Reaction</h4>';
    html += '  <div style="font-size:14px;font-weight:600;margin-bottom:4px;">' + escapeHtml(rxn.shortId) + '</div>';
    html += '  <div style="font-size:12px;color:var(--text-secondary);line-height:1.5;">' + escapeHtml(rxn.name) + '</div>';

    // Reaction string: Reactants → Products
    var inputStrs = (rxn.inputs || []).map(function(id) {
      var mol = graph.molecules.get(id);
      if (!mol) return id;
      var name = mol.commonName && mol.commonName !== mol.formula ? ' (' + mol.commonName + ')' : '';
      return mol.formula + name;
    });
    var outputStrs = (rxn.outputs || []).map(function(id) {
      var mol = graph.molecules.get(id);
      if (!mol) return id;
      var name = mol.commonName && mol.commonName !== mol.formula ? ' (' + mol.commonName + ')' : '';
      return mol.formula + name;
    });
    if (inputStrs.length > 0 || outputStrs.length > 0) {
      html += '<div class="ref-reaction-str" style="margin-top:6px;">' +
              escapeHtml(inputStrs.join(' + ') + ' \u2192 ' + outputStrs.join(' + ')) +
              '</div>';
    }

    html += '</div>';

    // Environment
    html += '<div class="sidebar-section">';
    html += '  <h4>Environment</h4>';
    html += '  <span class="badge badge-env badge-' + rxn.environment + '">' + rxn.environment + '</span>';
    html += '</div>';

    // Validation status
    if (v) {
      html += '<div class="sidebar-section">';
      html += '  <h4>Validation</h4>';

      // ChemOrigins reference reaction
      html += buildChemoriginsRef(v, graph);

      html += '</div>';
    }

    // Conditions
    if (rxn.conditions && Object.keys(rxn.conditions).length > 0) {
      html += '<div class="sidebar-section">';
      html += '  <h4>Conditions</h4>';
      Object.keys(rxn.conditions).forEach(function(k) {
        var val = rxn.conditions[k];
        if (val == null) return;
        var valStr = typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val);
        html += '  <div class="sidebar-kv"><span class="kv-key">' + escapeHtml(k) + '</span><span class="kv-val">' + escapeHtml(valStr) + '</span></div>';
      });
      html += '</div>';
    }

    // Catalysts/Agents
    if (rxn.agents && rxn.agents.length > 0) {
      html += '<div class="sidebar-section">';
      html += '  <h4>Catalysts / Agents</h4>';
      html += '  <p style="font-size:11px;">' + escapeHtml(rxn.agents.join(', ')) + '</p>';
      html += '</div>';
    }

    // Mechanism
    if (rxn.mechanism) {
      html += '<div class="sidebar-section">';
      html += '  <h4>Mechanism</h4>';
      html += '  <p style="font-size:11px;">' + escapeHtml(rxn.mechanism) + '</p>';
      html += '</div>';
    }

    // Reasoning
    if (rxn.reasoning) {
      html += '<div class="sidebar-section">';
      html += '  <h4>Scientific Reasoning</h4>';
      html += '  <p style="font-size:11px;">' + escapeHtml(rxn.reasoning) + '</p>';
      html += '</div>';
    }

    return html;
  }

  // ===== Evaluation Panel =====

  function buildScoreBar(label, score) {
    if (score == null) return '';
    var pct = (score * 100).toFixed(0);
    var color = SV.scoreColor(score);
    return '<div class="eval-score-row">' +
           '<span class="eval-score-label">' + escapeHtml(label) + '</span>' +
           '<div class="eval-score-bar-bg"><div class="eval-score-bar-fill" style="width:' + pct + '%;background:' + color + '"></div></div>' +
           '<span class="eval-score-value" style="color:' + color + '">' + pct + '%</span>' +
           '</div>';
  }

  function updateEvalPanel(graph) {
    var panel = document.getElementById('eval-panel');
    var title = document.getElementById('eval-panel-title');
    var body = document.getElementById('eval-panel-body');

    if (!graph || !graph.evaluation) {
      panel.classList.remove('visible');
      return;
    }

    var ev = graph.evaluation;
    title.textContent = 'Network Evaluation';

    var html = '';

    // Approved/Rejected badge + best pathway
    html += '<div style="margin-bottom:6px;">';
    html += ev.approved
      ? '<span class="eval-badge-approved">Approved</span>'
      : '<span class="eval-badge-rejected">Rejected</span>';
    if (ev.best_pathway_id) {
      html += ' <span style="font-size:9px;color:var(--text-muted);margin-left:6px;">Best: ' + escapeHtml(ev.best_pathway_id) + '</span>';
    }
    html += '</div>';

    // Score bars
    html += buildScoreBar('Overall Confidence', ev.overall_confidence);
    html += buildScoreBar('Hub Quality', ev.hub_quality);
    html += buildScoreBar('Convergence Quality', ev.convergence_quality);

    // Network feedback
    if (ev.network_feedback) {
      html += '<div class="eval-divider"></div>';
      html += '<div class="eval-section-title">Feedback</div>';
      html += '<div class="eval-feedback">' + escapeHtml(ev.network_feedback) + '</div>';
    }

    body.innerHTML = html;
    panel.classList.add('visible');
  }

  function updateEvalPanelForPathway(graph, pathwayId) {
    var panel = document.getElementById('eval-panel');
    var title = document.getElementById('eval-panel-title');
    var body = document.getElementById('eval-panel-body');

    if (!graph || !graph.pathwayEvalMap) {
      panel.classList.remove('visible');
      return;
    }

    var pe = graph.pathwayEvalMap.get(pathwayId);
    if (!pe) {
      updateEvalPanel(graph);
      return;
    }

    title.textContent = pathwayId + ' Evaluation';

    var html = '';

    // Pathway info (name, description, reaction sequence, key intermediates)
    var pw = graph.pathways.find(function(p) { return p.id === pathwayId; });
    if (pw) {
      if (pw.name) {
        html += '<div class="eval-pathway-name">' + escapeHtml(pw.name) + '</div>';
      }
      if (pw.description) {
        html += '<div class="eval-pathway-desc">' + escapeHtml(pw.description) + '</div>';
      }
      if (pw.reactionSequence && pw.reactionSequence.length > 0) {
        html += '<div class="eval-section-title">Reaction Sequence</div>';
        html += '<div class="eval-pathway-seq">';
        html += pw.reactionSequence.map(function(rxnId) {
          var rxn = graph.reactions.get(rxnId);
          var label = rxn ? rxn.shortId : rxnId;
          var name = rxn && rxn.name ? rxn.name : '';
          return '<span class="eval-seq-step" title="' + escapeHtml(name) + '">' + escapeHtml(label) + '</span>';
        }).join('<span class="eval-seq-arrow">\u2192</span>');
        html += '</div>';
      }
      if (pw.keyIntermediates && pw.keyIntermediates.length > 0) {
        html += '<div class="eval-section-title">Key Intermediates</div>';
        html += '<div class="eval-pathway-intermediates">';
        pw.keyIntermediates.forEach(function(molId) {
          var mol = graph.molecules.get(molId);
          var label = mol ? (mol.commonName || mol.formula) : molId;
          html += '<span class="eval-intermediate-chip">' + escapeHtml(label) + '</span>';
        });
        html += '</div>';
      }
      html += '<div class="eval-divider"></div>';
    }

    // Approved/Rejected badge
    html += '<div style="margin-bottom:6px;">';
    html += pe.approved
      ? '<span class="eval-badge-approved">Approved</span>'
      : '<span class="eval-badge-rejected">Rejected</span>';
    html += '</div>';

    // Score bars
    html += buildScoreBar('Overall Confidence', pe.overall_confidence);
    html += buildScoreBar('Chemical Feasibility', pe.chemical_feasibility);
    html += buildScoreBar('Pathway Coherence', pe.pathway_coherence);
    html += buildScoreBar('Env. Progression', pe.environmental_progression);
    html += buildScoreBar('Target Achievement', pe.target_achievement);

    // Per-reaction scores
    if (pe.reaction_scores && Object.keys(pe.reaction_scores).length > 0) {
      html += '<div class="eval-divider"></div>';
      html += '<div class="eval-section-title">Reaction Scores</div>';
      Object.keys(pe.reaction_scores).forEach(function(rxnId) {
        html += buildScoreBar(rxnId.replace('_', ' '), pe.reaction_scores[rxnId]);
      });
    }

    // Problematic reactions
    if (pe.problematic_reactions && pe.problematic_reactions.length > 0) {
      html += '<div class="eval-divider"></div>';
      html += '<div class="eval-problematic">Problematic: ' +
              pe.problematic_reactions.map(function(r) { return escapeHtml(r); }).join(', ') +
              '</div>';
    }

    // Feedback
    if (pe.feedback) {
      html += '<div class="eval-divider"></div>';
      html += '<div class="eval-section-title">Feedback</div>';
      html += '<div class="eval-feedback">' + escapeHtml(pe.feedback) + '</div>';
    }

    // Suggestions
    if (pe.suggestions && pe.suggestions.length > 0) {
      html += '<div class="eval-divider"></div>';
      html += '<div class="eval-section-title">Suggestions</div>';
      html += '<ol class="eval-suggestions">';
      pe.suggestions.forEach(function(s) {
        html += '<li>' + escapeHtml(s) + '</li>';
      });
      html += '</ol>';
    }

    body.innerHTML = html;
    panel.classList.add('visible');
  }

  // ===== Legend =====

  function legendHTML() {
    var html = '';

    // Role colors
    html += '<div class="legend-row"><div class="legend-swatch" style="background:#34495e;border-radius:50%;"></div> Starting Molecule</div>';
    html += '<div class="legend-row"><div class="legend-swatch" style="background:#3498db;border-radius:50%;"></div> Intermediate</div>';
    html += '<div class="legend-row"><div class="legend-swatch" style="background:#e74c3c;border-radius:50%;"></div> Target Molecule</div>';

    html += '<div class="legend-divider"></div>';

    // Arrow types
    html += '<div class="legend-row"><div class="legend-line"></div> Reactant (solid)</div>';
    html += '<div class="legend-row"><div class="legend-line-dashed"></div> Product (dashed)</div>';

    html += '<div class="legend-divider"></div>';

    // Environment colors
    html += '<div class="legend-row"><div class="legend-swatch" style="background:#c692dd;"></div> Hydrothermal rxn</div>';
    html += '<div class="legend-row"><div class="legend-swatch" style="background:#ce9576;"></div> Surface rxn</div>';
    html += '<div class="legend-row"><div class="legend-swatch" style="background:#1abc9c;"></div> Biochemical rxn</div>';

    html += '<div class="legend-divider"></div>';

    // High coverage
    html += '<div class="legend-row"><div class="legend-swatch" style="background:transparent;border:2px solid #888;"></div> High coverage (&gt;75%)</div>';

    return html;
  }
  SV.legendHTML = legendHTML;

  function renderLegend() {
    document.getElementById('legend-body').innerHTML = legendHTML();
  }

  // ===== Helpers =====

  function showStatus(msg) {
    var el = document.getElementById('status-bar');
    if (el) el.textContent = msg;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
