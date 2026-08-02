(() => {
  "use strict";

  const STORAGE_KEY = "pmo-control-tower-state-v1";
  const THEME_KEY = "pmo-control-tower-theme";
  const XLSX_CDN = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const deepClone = value => JSON.parse(JSON.stringify(value));
  const app = $("#app");
  const modal = $("#modalBackdrop");
  const memoryStorage = {};
  function storageGet(key) {
    try { return window.localStorage ? window.localStorage.getItem(key) : (memoryStorage[key] || null); }
    catch (_) { return memoryStorage[key] || null; }
  }
  function storageSet(key, value) {
    memoryStorage[key] = value;
    try { if (window.localStorage) window.localStorage.setItem(key, value); } catch (_) {}
  }

  let state = ensureStateSchema(loadState());

  const NAV = [
    { group: "Control Tower", items: [
      ["dashboard", "▦", "Executive Dashboard"],
      ["projects", "▣", "Projects"],
      ["demand", "◎", "Demand & Roadmap"],
      ["delivery", "▤", "Delivery Plan"],
      ["capacity", "◫", "Resources & Capacity"]
    ]},
    { group: "Governance", items: [
      ["releases", "◈", "Release Management"],
      ["customers", "◇", "Customer Portfolio"],
      ["customer-notes", "✎", "Customer Notes"],
      ["commitments", "◉", "Commitments"],
      ["raid", "△", "RAID Register"],
      ["decisions", "✓", "Decisions & Approvals"],
      ["disruptions", "↯", "Change & Disruption"]
    ]},
    { group: "Management", items: [
      ["reports", "▥", "Reports & Exports"],
      ["admin", "⚙", "Administration"],
      ["subscription", "★", "Subscription Plans"]
    ]}
  ];

  const TITLES = Object.fromEntries(NAV.flatMap(g => g.items.map(i => [i[0], i[2]])));

  let ui = {
    view: getRoute(),
    search: "",
    tableSearch: "",
    deliveryMode: "gantt",
    raidTab: "risks",
    adminTab: "setup",
    billing: state.subscription.billing || "annual",
    filters: {},
    selectedProjectId: state.meta.activeProjectId || "",
    selectedNotes: new Set(),
    noteFilterCustomer: "",
    scenario: { release: "26.4.0", effort: 12, resource: "RES-006", priority: "High" }
  };

  const FORM_CONFIG = {
    projects: {
      title: "Project", prefix: "PRJ", fields: [
        ["code", "Project code", "text"], ["name", "Project name", "text", null, "full"],
        ["customer", "Customer", "select", () => state.customers.map(x => x.name)], ["portfolio", "Portfolio / programme", "text"],
        ["owner", "Project manager", "select", () => ["", ...state.resources.map(x => x.name), "Ananth", "Product PMO", "Portfolio Office", "Release Office", "PMO Head"]], ["sponsor", "Executive sponsor", "text"],
        ["type", "Project type", "select", ["Customer Programme", "Platform Programme", "Product Initiative", "Portfolio Initiative", "Operational Programme", "Transformation"]], ["methodology", "Methodology", "select", ["Agile", "Hybrid", "Kanban", "Stage Gate", "Waterfall"]],
        ["status", "Project status", "select", ["Proposed", "Planned", "In Progress", "At Risk", "On Hold", "Completed", "Cancelled"]], ["priority", "Priority", "select", ["P0", "P1", "P2", "P3"]],
        ["rag", "Health / RAG", "select", ["Red", "Amber", "Green"]], ["release", "Target release", "select", () => ["Internal", "TBD", ...state.releases.map(x => x.version)]],
        ["start", "Planned start", "date"], ["end", "Planned finish", "date"],
        ["budget", "Approved budget", "number"], ["spent", "Actual spend", "number"], ["progress", "Overall progress %", "number"],
        ["objective", "Business objective", "textarea", null, "full"], ["description", "Project description", "textarea", null, "full"],
        ["scope", "Scope", "textarea", null, "full"], ["benefits", "Expected benefits", "textarea", null, "full"]
      ]
    },
    customerNotes: {
      title: "Customer note", prefix: "NOTE", fields: [
        ["customerId", "Customer", "select", () => state.customers.map(x => `${x.id}|${x.name}`)],
        ["title", "Note title", "text", null, "full"],
        ["category", "Record type", "select", ["Enhancement", "Requirement", "Customer Feedback", "Support Issue", "Defect", "Integration", "Report", "Question", "Decision Request"]],
        ["details", "Original customer note", "textarea", null, "full"],
        ["priority", "Priority", "select", ["P0", "P1", "P2", "P3"]],
        ["status", "Intake status", "select", ["Draft", "Open", "Under Review", "Needs Clarification", "Ready for Roadmap", "Moved to Roadmap", "Closed"]],
        ["owner", "PO / BA owner", "select", () => ["", ...state.resources.map(x => x.name), "Ananth", "Product PMO", "Portfolio Office"]],
        ["targetDate", "Requested target date", "date"],
        ["tags", "Tags (comma separated)", "text", null, "full"]
      ]
    },
    roadmap: {
      title: "Demand request",
      prefix: "REQ",
      fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["externalId", "External ID", "text"], ["received", "Received date", "date"],
        ["type", "Request type", "select", ["Enhancement", "Support Issue", "Defect", "Integration", "Report", "Analysis"]],
        ["title", "Request description", "textarea", null, "full"],
        ["customer", "Customer", "select", () => state.customers.map(x => x.name)],
        ["owner", "Owner", "select", () => ["", ...state.resources.map(x => x.name)]],
        ["readiness", "Requirement readiness", "select", ["Intake", "Requirements Pending", "Refinement", "Ready", "NA"]],
        ["priority", "Priority", "select", ["P0", "P1", "P2", "P3"]],
        ["estimateL0", "Level 0 estimate", "number"], ["estimateL1", "Level 1 estimate", "number"],
        ["estimateL2", "Level 2 estimate", "number"], ["planning", "Planning state", "select", ["Unplanned", "Planned", "Deferred", "Rejected"]],
        ["iteration", "Planned iteration", "select", () => ["TBD", ...state.releases.map(x => x.version)]],
        ["deliveryStatus", "Delivery status", "select", ["Backlog", "Candidate", "Not Started", "In Progress", "QA", "Ready for Release", "Delivered", "On Hold"]],
        ["commitment", "Original commitment", "date"], ["revisedCommitment", "Revised commitment", "date"],
        ["score", "Priority score", "number"], ["notes", "Notes", "textarea", null, "full"]
      ]
    },
    tasks: {
      title: "Delivery assignment", prefix: "TSK", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["workItemId", "Linked demand ID", "select", () => ["", ...state.roadmap.map(x => x.id)]],
        ["externalId", "External ID", "text"], ["type", "Work type", "select", ["PBI", "Defect", "QA", "Analysis", "Training", "BAU"]],
        ["title", "Assignment description", "textarea", null, "full"],
        ["resourceId", "Resource", "select", () => state.resources.map(x => `${x.id}|${x.name}`)],
        ["squad", "Squad", "select", () => [...new Set(state.resources.map(x => x.squad))]],
        ["allocation", "Allocation %", "number"], ["release", "Release", "select", () => ["TBD", "Common", ...state.releases.map(x => x.version)]],
        ["start", "Forecast start", "date"], ["end", "Forecast finish", "date"],
        ["baselineStart", "Baseline start", "date"], ["baselineEnd", "Baseline finish", "date"],
        ["actual", "Actual finish", "date"], ["progress", "Progress %", "number"],
        ["effort", "Effort days", "number"], ["status", "Status", "select", ["Unscheduled", "Not Started", "In Progress", "At Risk", "Overdue", "Ready for Release", "Completed", "On Hold", "Deferred"]],
        ["readiness", "Requirement readiness", "select", ["Ready", "Refinement", "Requirements Pending", "NA"]],
        ["customer", "Customer", "select", () => state.customers.map(x => x.name)],
        ["commitment", "Commitment date", "date"], ["dependency", "Dependencies", "text", null, "full"]
      ]
    },
    resources: {
      title: "Resource", prefix: "RES", fields: [
        ["name", "Resource name", "text"], ["role", "Role", "text"],
        ["squad", "Squad", "text"], ["skills", "Skills (comma separated)", "text", null, "full"],
        ["capacity", "Delivery days / week", "number"], ["bauReserve", "BAU reserve days", "number"],
        ["leaveDays", "Planned leave days", "number"], ["nextAvailable", "Next available", "date"],
        ["status", "Capacity status", "select", ["Available", "Tight", "Over Capacity", "Unavailable"]], ["utilization", "Utilization %", "number"]
      ]
    },
    releases: {
      title: "Release", prefix: "REL", fields: [
        ["projectId", "Primary project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["version", "Release version", "text"], ["owner", "Release owner", "text"],
        ["devCutoff", "Development cutoff", "date"], ["qaSignoff", "QA sign-off", "date"],
        ["prod", "Production deployment", "date"], ["replannedQa", "Replanned QA", "date"],
        ["replannedProd", "Replanned production", "date"], ["status", "Release status", "select", ["Planned", "In Progress", "At Risk", "Ready", "Deployed", "Cancelled"]],
        ["readiness", "Readiness %", "number"], ["scope", "Scope (comma separated)", "textarea", null, "full"],
        ["customers", "Customers (comma separated)", "text", null, "full"]
      ]
    },
    commitments: {
      title: "Commitment", prefix: "COM", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["date", "Commitment date", "date"], ["customer", "Customer", "select", () => state.customers.map(x => x.name)],
        ["feature", "Feature / outcome", "textarea", null, "full"], ["effort", "Effort days", "number"],
        ["status", "Status", "select", ["Candidate", "Planned", "In Delivery", "Delivered", "Revised", "Cancelled"]],
        ["confidence", "Confidence", "select", ["High", "Medium", "Low"]], ["risk", "Risk", "select", ["Low", "Medium", "High"]],
        ["owner", "Owner", "text"], ["lastCommunicated", "Last communicated", "date"],
        ["dependencies", "Dependencies", "textarea", null, "full"]
      ]
    },
    customers: {
      title: "Customer", prefix: "CUS", fields: [
        ["name", "Customer name", "text"], ["segment", "Segment", "select", ["Strategic", "Growth", "Platform", "Internal"]],
        ["owner", "Portfolio owner", "text"], ["risk", "RAG status", "select", ["Red", "Amber", "Green"]],
        ["health", "Health score", "number"]
      ]
    },
    risks: {
      title: "Risk", prefix: "RSK", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["category", "Category", "select", ["Portfolio", "Capacity", "Customer", "Data Quality", "Release", "Technical", "Commercial"]],
        ["title", "Risk statement", "textarea", null, "full"], ["probability", "Probability (1-5)", "number"], ["impact", "Impact (1-5)", "number"],
        ["owner", "Owner", "text"], ["due", "Review date", "date"], ["status", "Status", "select", ["Open", "Monitoring", "Mitigated", "Closed"]],
        ["trend", "Trend", "select", ["Up", "Stable", "Down"]], ["linkedTo", "Linked record", "text"],
        ["mitigation", "Mitigation", "textarea", null, "full"], ["contingency", "Contingency", "textarea", null, "full"], ["evidence", "Evidence", "textarea", null, "full"]
      ]
    },
    issues: {
      title: "Issue", prefix: "ISS", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["title", "Issue", "textarea", null, "full"], ["severity", "Severity", "select", ["Critical", "High", "Medium", "Low"]],
        ["owner", "Owner", "text"], ["opened", "Opened", "date"], ["due", "Due date", "date"],
        ["status", "Status", "select", ["Open", "Monitoring", "Resolved", "Closed"]], ["linkedTo", "Linked record", "text"],
        ["resolution", "Resolution", "textarea", null, "full"]
      ]
    },
    assumptions: {
      title: "Assumption", prefix: "ASM", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["statement", "Assumption", "textarea", null, "full"], ["owner", "Owner", "text"],
        ["reviewDate", "Review date", "date"], ["status", "Status", "select", ["Valid", "At Risk", "Invalid", "Closed"]], ["linkedTo", "Linked record", "text"]
      ]
    },
    dependencies: {
      title: "Dependency", prefix: "DEP", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["title", "Dependency", "textarea", null, "full"], ["provider", "Provider", "text"], ["consumer", "Consumer", "text"],
        ["neededBy", "Needed by", "date"], ["owner", "Owner", "text"], ["status", "Status", "select", ["On Track", "At Risk", "Blocked", "Complete"]],
        ["impact", "Impact if late", "textarea", null, "full"]
      ]
    },
    decisions: {
      title: "Decision", prefix: "DEC", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["title", "Decision needed", "textarea", null, "full"], ["owner", "Decision owner", "text"], ["due", "Due date", "date"],
        ["impact", "Impact if delayed", "textarea", null, "full"], ["status", "Status", "select", ["Open", "Approved", "Rejected", "Deferred"]],
        ["recommendation", "PMO recommendation", "textarea", null, "full"], ["decision", "Decision outcome", "textarea", null, "full"]
      ]
    },
    disruptions: {
      title: "Change / disruption", prefix: "CHG", fields: [
        ["projectId", "Project", "select", () => state.projects.map(x => `${x.id}|${x.code} — ${x.name}`)],
        ["date", "Date", "date"], ["release", "Release", "select", () => state.releases.map(x => x.version)],
        ["request", "Unplanned request", "textarea", null, "full"], ["requestedBy", "Requested by", "text"],
        ["customer", "Customer", "select", () => state.customers.map(x => x.name)], ["priority", "Priority", "select", ["Critical", "High", "Medium", "Low"]],
        ["effort", "Effort days", "number"], ["capacityImpact", "Capacity impact %", "number"], ["deferred", "What is deferred", "textarea", null, "full"],
        ["decisionBy", "Decision owner", "text"], ["status", "Status", "select", ["Pending", "Approved", "Rejected"]], ["rationale", "Rationale", "textarea", null, "full"]
      ]
    },
    leave: {
      title: "Leave record", prefix: "LEV", fields: [
        ["resourceId", "Resource", "select", () => state.resources.map(x => `${x.id}|${x.name}`)],
        ["type", "Leave type", "select", ["Planned", "Unplanned", "Maternity", "Holiday"]],
        ["start", "Start date", "date"], ["end", "End date", "date"], ["days", "Days", "number"], ["status", "Status", "select", ["Requested", "Approved", "Rejected"]]
      ]
    }
  };

  function loadState() {
    try {
      const saved = storageGet(STORAGE_KEY);
      return saved ? JSON.parse(saved) : deepClone(window.PMO_SAMPLE_DATA);
    } catch (e) {
      console.warn("State load failed", e);
      return deepClone(window.PMO_SAMPLE_DATA);
    }
  }

  function ensureStateSchema(input) {
    const s = input || {};
    const base = window.PMO_SAMPLE_DATA || {};
    if (!Array.isArray(s.projects) || !s.projects.length) s.projects = deepClone(base.projects || []);
    ["roadmap","tasks","resources","releases","commitments","customers","customerNotes","risks","issues","assumptions","dependencies","decisions","disruptions","leave","audit","plans"].forEach(k => { if (!Array.isArray(s[k])) s[k] = deepClone(base[k] || []); });
    const byCustomer = {
      "Atlantis Bahamas":"PRJ-001", "IGP":"PRJ-002", "Hermitage":"PRJ-003",
      "Broadmoor":"PRJ-005", "Salter Brothers Hospitality":"PRJ-005", "Lone Mountain Ranch":"PRJ-005", "Tetherow":"PRJ-005"
    };
    const infer = x => {
      if (x.projectId && s.projects.some(p => p.id === x.projectId)) return x.projectId;
      if (byCustomer[x.customer]) return byCustomer[x.customer];
      const text = `${x.title||""} ${x.feature||""} ${x.request||""} ${x.category||""} ${x.linkedTo||""} ${x.release||""}`.toLowerCase();
      if (/pmo|capacity|data quality|planning gate|portfolio/.test(text)) return "PRJ-007";
      if (/release|qa|deployment|environment|report/.test(text)) return "PRJ-006";
      if (/portal|owner|guest|member|calendar|communication/.test(text)) return "PRJ-005";
      return "PRJ-004";
    };
    ["roadmap","tasks","releases","commitments","risks","issues","assumptions","dependencies","decisions","disruptions"].forEach(k => s[k].forEach(x => { if (!x.projectId) x.projectId = infer(x); }));
    s.meta = s.meta || deepClone(base.meta || {});
    s.meta.activeProjectId = s.meta.activeProjectId || "";
    s.meta.currentUser = s.meta.currentUser || "Ananth";
    s.meta.currentRole = ["BA","PO","PMO"].includes(s.meta.currentRole) ? s.meta.currentRole : "BA";
    s.customerNotes.forEach(n => {
      n.comments = Array.isArray(n.comments) ? n.comments : [];
      if (!n.customer && n.customerId) n.customer = s.customers.find(c => c.id === n.customerId)?.name || "";
      if (!n.customerId && n.customer) n.customerId = s.customers.find(c => c.name === n.customer)?.id || "";
    });
    for (const n of s.customerNotes.filter(n => n.roadmapId && !s.roadmap.some(r => r.id === n.roadmapId))) {
      const source = (base.roadmap || []).find(r => r.id === n.roadmapId);
      if (source) s.roadmap.push(deepClone(source));
      else { n.roadmapId = ""; n.movedDate = ""; n.movedBy = ""; n.movedByRole = ""; if (n.status === "Moved to Roadmap") n.status = "Ready for Roadmap"; }
    }
    return s;
  }

  function saveState(message) {
    state = ensureStateSchema(state);
    storageSet(STORAGE_KEY, JSON.stringify(state));
    if (message) toast(message, "success");
  }

  function getRoute() {
    const v = location.hash.replace(/^#\/?/, "").split("?")[0];
    return TITLES[v] ? v : "dashboard";
  }

  function route(view, replace = false) {
    if (!TITLES[view]) return;
    ui.view = view;
    ui.tableSearch = "";
    try {
      const method = replace ? "replaceState" : "pushState";
      if (window.history && typeof window.history[method] === "function") window.history[method](null, "", `#${view}`);
      else location.hash = `#${view}`;
    } catch (_) { try { location.hash = `#${view}`; } catch (_) {} }
    render();
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
  }

  function fmtDate(value, fallback = "—") {
    if (!value || value === "0") return fallback;
    const d = new Date(`${String(value).slice(0,10)}T12:00:00`);
    if (Number.isNaN(d.getTime())) return esc(value);
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtShortDate(value) {
    if (!value) return "—";
    const d = new Date(`${String(value).slice(0,10)}T12:00:00`);
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  }

  function daysBetween(a, b) {
    if (!a || !b) return 0;
    return Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000);
  }

  function snapshotToday() { return new Date(`${state.meta.snapshotDate}T12:00:00`); }
  function isPast(value) { return value && new Date(`${value}T23:59:59`) < snapshotToday(); }
  function pct(n, d) { return d ? Math.round(n / d * 100) : 0; }
  function sum(list, key) { return list.reduce((a, x) => a + (Number(typeof key === "function" ? key(x) : x[key]) || 0), 0); }
  function initials(name) { return String(name || "?").split(/[ ,]+/).filter(Boolean).slice(0,2).map(x => x[0]).join("").toUpperCase(); }
  function nextId(entity, prefix) {
    const nums = (state[entity] || []).map(x => Number(String(x.id || "").split("-").pop())).filter(Number.isFinite);
    return `${prefix}-${String(Math.max(0, ...nums) + 1).padStart(3,"0")}`;
  }

  function badge(value) {
    const v = String(value || "Not Set");
    const lower = v.toLowerCase();
    let cls = "badge-neutral";
    if (/complete|delivered|approved|ready|on track|available|high confidence|valid|green/.test(lower)) cls = "badge-green";
    if (/progress|planned|candidate|medium|monitor|qa|blue/.test(lower)) cls = "badge-blue";
    if (/risk|tight|amber|pending|low confidence|revised|at risk/.test(lower)) cls = "badge-amber";
    if (/overdue|blocked|critical|high risk|rejected|over capacity|red|invalid/.test(lower)) cls = "badge-red";
    if (/deferred|hold|purple/.test(lower)) cls = "badge-purple";
    return `<span class="badge badge-dot ${cls}">${esc(v)}</span>`;
  }

  function priorityBadge(p) {
    return `<span class="badge ${p === "P0" ? "badge-red" : p === "P1" ? "badge-amber" : p === "P2" ? "badge-blue" : "badge-neutral"}">${esc(p || "—")}</span>`;
  }

  function riskScore(r) { return Number(r.probability || 0) * Number(r.impact || 0); }

  function sparkline(values, color = "var(--accent)") {
    const nums = values.map(Number);
    const min = Math.min(...nums), max = Math.max(...nums), range = max - min || 1;
    const pts = nums.map((v,i) => `${i * (96/(nums.length-1 || 1)) + 2},${26 - ((v-min)/range)*22}`).join(" ");
    return `<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none"><polyline fill="none" stroke="${color}" stroke-width="2" points="${pts}"/></svg>`;
  }

  function pageHead(title, subtitle, actions = "") {
    return `<div class="page-head"><div class="page-title"><h1>${esc(title)}</h1><p>${subtitle}</p></div><div class="page-actions">${actions}</div></div>`;
  }

  function kpi(label, value, sub, tone = "accent", icon = "◆") {
    const t = tone === "accent" ? "kpi-accent" : `kpi-${tone}`;
    const bg = tone === "danger" ? "var(--danger-soft)" : tone === "warning" ? "var(--warning-soft)" : tone === "teal" ? "var(--teal-soft)" : tone === "purple" ? "var(--purple-soft)" : "var(--accent-soft)";
    const color = tone === "danger" ? "var(--danger)" : tone === "warning" ? "var(--warning)" : tone === "teal" ? "var(--teal)" : tone === "purple" ? "var(--purple)" : "var(--accent)";
    return `<div class="card kpi-card ${t}"><div class="kpi-top"><span class="kpi-label">${label}</span><span class="kpi-icon" style="background:${bg};color:${color}">${icon}</span></div><div class="kpi-value">${value}</div><div class="kpi-sub">${sub}</div></div>`;
  }

  function renderNav() {
    const counts = {
      projects: state.projects.filter(x => ["At Risk","On Hold"].includes(x.status) || x.rag === "Red").length,
      demand: state.roadmap.filter(x => x.planning === "Unplanned").length,
      "customer-notes": state.customerNotes.filter(x => !x.roadmapId && !["Closed","Draft"].includes(x.status)).length,
      decisions: state.decisions.filter(x => x.status === "Open").length,
      commitments: state.commitments.filter(x => x.risk === "High").length,
      raid: state.risks.filter(x => x.status === "Open").length,
      disruptions: state.disruptions.filter(x => x.status === "Pending").length
    };
    $("#nav").innerHTML = NAV.map(group => `<div class="nav-label">${group.group}</div>${group.items.map(([id,icon,label]) => `<button class="nav-item ${ui.view === id ? "active" : ""}" data-route="${id}"><span class="nav-icon">${icon}</span><span>${label}</span>${counts[id] ? `<span class="nav-badge">${counts[id]}</span>` : ""}</button>`).join("")}`).join("");
    $("#workspaceName").textContent = state.meta.workspace;
    $("#pageCrumb").textContent = TITLES[ui.view] || TITLES.dashboard;
  }

  function render() {
    renderNav();
    const renderer = VIEWS[ui.view] || VIEWS.dashboard;
    app.innerHTML = renderer();
    document.body.classList.remove("sidebar-open");
    bindViewInputs();
  }

  const VIEWS = {
    dashboard: renderDashboard,
    projects: renderProjects,
    demand: renderDemand,
    delivery: renderDelivery,
    capacity: renderCapacity,
    releases: renderReleases,
    customers: renderCustomers,
    "customer-notes": renderCustomerNotes,
    commitments: renderCommitments,
    raid: renderRaid,
    decisions: renderDecisions,
    disruptions: renderDisruptions,
    reports: renderReports,
    admin: renderAdmin,
    subscription: renderSubscription
  };

  function projectName(projectId) {
    const p = state.projects.find(x => x.id === projectId);
    return p ? `${p.code} · ${p.name}` : "Unassigned project";
  }

  function formatMoney(value) {
    const currency = state.meta.settings.currency || "USD";
    try { return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value) || 0); }
    catch (_) { return `${currency} ${(Number(value)||0).toLocaleString()}`; }
  }

  function projectMetrics(projectId) {
    const demands = state.roadmap.filter(x => x.projectId === projectId);
    const tasks = state.tasks.filter(x => x.projectId === projectId);
    const commitments = state.commitments.filter(x => x.projectId === projectId);
    const risks = state.risks.filter(x => x.projectId === projectId && x.status !== "Closed");
    const issues = state.issues.filter(x => x.projectId === projectId && !["Resolved","Closed"].includes(x.status));
    const decisions = state.decisions.filter(x => x.projectId === projectId && x.status === "Open");
    const disruptions = state.disruptions.filter(x => x.projectId === projectId);
    const effort = sum(tasks, "effort");
    const weighted = effort ? Math.round(sum(tasks, x => Number(x.effort||0) * Number(x.progress||0)) / effort) : null;
    return { demands, tasks, commitments, risks, issues, decisions, disruptions, effort, progress: weighted };
  }

  function renderProjects() {
    const f = ui.filters.projects || {};
    let rows = state.projects.filter(x => matches(x, ui.tableSearch, ["id","code","name","customer","portfolio","owner","sponsor","status","objective","description"]));
    if (f.status) rows = rows.filter(x => x.status === f.status);
    if (f.rag) rows = rows.filter(x => x.rag === f.rag);
    if (f.customer) rows = rows.filter(x => x.customer === f.customer);
    rows.sort((a,b) => String(a.priority||"P9").localeCompare(String(b.priority||"P9")) || String(a.end||"").localeCompare(String(b.end||"")));
    const active = state.projects.filter(x => ["Planned","In Progress","At Risk"].includes(x.status)).length;
    const atRisk = state.projects.filter(x => x.rag === "Red" || x.status === "At Risk").length;
    const budget = sum(state.projects, "budget"), spent = sum(state.projects, "spent");
    const avg = state.projects.length ? Math.round(sum(state.projects, x => projectMetrics(x.id).progress ?? x.progress ?? 0) / state.projects.length) : 0;
    const selected = state.projects.find(x => x.id === ui.selectedProjectId);
    return `${pageHead("Projects", "Create and govern complete projects with connected demand, assignments, commitments, RAID, decisions, releases and financial controls.", `
      <button class="btn" data-action="export-csv" data-entity="projects">⇩ CSV</button>
      <button class="btn btn-primary" data-action="add" data-entity="projects">＋ New project</button>`)}
      <div class="grid grid-4 mb-16">
        ${kpi("Projects", state.projects.length, `${active} active or planned`, "accent", "▣")}
        ${kpi("At risk", atRisk, "Red health or at-risk status", "danger", "!")}
        ${kpi("Portfolio budget", formatMoney(budget), `${formatMoney(spent)} spent`, "teal", "¤")}
        ${kpi("Average progress", `${avg}%`, "Weighted by linked assignment effort", "purple", "◷")}
      </div>
      ${selected ? renderProjectWorkspace(selected) : ""}
      <div class="card flush">
        <div class="toolbar">
          <input class="input table-search" data-table-search placeholder="Search projects..." value="${esc(ui.tableSearch)}">
          ${filterSelect("projects","status","All status",["Proposed","Planned","In Progress","At Risk","On Hold","Completed","Cancelled"],f.status)}
          ${filterSelect("projects","rag","All health",["Red","Amber","Green"],f.rag)}
          ${filterSelect("projects","customer","All customers",state.customers.map(x=>x.name),f.customer)}
          <span class="spacer"></span><span class="muted">${rows.length} projects</span>
        </div>
        <div class="table-wrap"><table><thead><tr><th>Project</th><th>Customer / Portfolio</th><th>Owner</th><th>Schedule</th><th>Progress</th><th>Budget</th><th>Health</th><th>Linked records</th><th>Actions</th></tr></thead><tbody>
          ${rows.map(p=>{const m=projectMetrics(p.id);const progress=m.progress??Number(p.progress||0);const variance=Number(p.spent||0)-Number(p.budget||0);return `<tr>
            <td><div class="cell-title">${esc(p.name)}</div><div class="cell-sub mono">${esc(p.code||p.id)} · ${esc(p.type||"Project")}</div></td>
            <td>${esc(p.customer||"Internal")}<div class="cell-sub">${esc(p.portfolio||"—")}</div></td>
            <td>${esc(p.owner||"Unassigned")}<div class="cell-sub">Sponsor: ${esc(p.sponsor||"—")}</div></td>
            <td>${fmtShortDate(p.start)} → ${fmtShortDate(p.end)}<div class="cell-sub">${esc(p.release||"TBD")}</div></td>
            <td><div class="progress ${progress<40?'danger':progress<75?'warning':'success'}"><span style="width:${Math.min(100,progress)}%"></span></div><div class="cell-sub">${progress}% · ${m.effort} effort days</div></td>
            <td>${formatMoney(p.spent)} / ${formatMoney(p.budget)}<div class="cell-sub ${variance>0?'text-danger':''}">${variance>0?`${formatMoney(variance)} over`:`${Math.max(0,Math.round((1-(Number(p.spent)||0)/Math.max(1,Number(p.budget)||1))*100))}% remaining`}</div></td>
            <td>${badge(p.status)}<div class="cell-sub"><span class="rag ${esc(p.rag||'Green')}"></span> ${esc(p.rag||'Green')}</div></td>
            <td>${m.demands.length} demand · ${m.tasks.length} assignments<div class="cell-sub">${m.risks.length+m.issues.length} open RAID · ${m.decisions.length} decisions</div></td>
            <td><div class="actions"><button class="btn btn-sm btn-teal" data-action="view-project" data-id="${p.id}">View</button><button class="btn btn-sm" data-action="edit" data-entity="projects" data-id="${p.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="projects" data-id="${p.id}">×</button></div></td>
          </tr>`}).join("") || `<tr><td colspan="9" class="empty">No projects match the filters.</td></tr>`}
        </tbody></table></div>
      </div>`;
  }

  function renderProjectWorkspace(p) {
    const m = projectMetrics(p.id);
    const progress = m.progress ?? Number(p.progress||0);
    const openGovernance = [...m.risks.map(x=>({id:x.id,entity:"risks",type:"Risk",title:x.title,status:x.status,due:x.due})), ...m.issues.map(x=>({id:x.id,entity:"issues",type:"Issue",title:x.title,status:x.status,due:x.due})), ...m.decisions.map(x=>({id:x.id,entity:"decisions",type:"Decision",title:x.title,status:x.status,due:x.due}))].slice(0,6);
    return `<div class="card mb-16" style="border-top:4px solid ${p.rag==='Red'?'var(--danger)':p.rag==='Amber'?'var(--warning)':'var(--success)'}">
      <div class="card-head"><div><div class="cell-sub mono">${esc(p.code||p.id)} · ${esc(p.portfolio||"Portfolio")}</div><h2 style="font-size:20px;margin-top:3px">${esc(p.name)}</h2><p>${esc(p.objective||p.description||"")}</p></div><div class="actions"><button class="btn" data-action="edit" data-entity="projects" data-id="${p.id}">Edit project</button><button class="btn btn-ghost" data-action="close-project">Close</button></div></div>
      <div class="card-body">
        <div class="grid grid-4 mb-16">
          <div class="impact-box"><span>Status and health</span><strong>${esc(p.status)} · ${esc(p.rag)}</strong></div>
          <div class="impact-box"><span>Progress</span><strong>${progress}%</strong></div>
          <div class="impact-box"><span>Schedule</span><strong>${fmtShortDate(p.start)} → ${fmtShortDate(p.end)}</strong></div>
          <div class="impact-box"><span>Financials</span><strong>${formatMoney(p.spent)} / ${formatMoney(p.budget)}</strong></div>
        </div>
        <div class="grid grid-main">
          <div>
            <div class="toolbar" style="padding-left:0;padding-right:0"><strong>Connected project records</strong><span class="spacer"></span>
              <button class="btn btn-sm" data-action="add-linked" data-entity="roadmap" data-project="${p.id}">＋ Demand</button>
              <button class="btn btn-sm" data-action="add-linked" data-entity="tasks" data-project="${p.id}">＋ Assignment</button>
              <button class="btn btn-sm" data-action="add-linked" data-entity="risks" data-project="${p.id}">＋ Risk</button>
              <button class="btn btn-sm" data-action="add-linked" data-entity="commitments" data-project="${p.id}">＋ Commitment</button>
              <button class="btn btn-sm" data-action="add-linked" data-entity="decisions" data-project="${p.id}">＋ Decision</button>
            </div>
            <div class="grid grid-5 mb-16">
              ${kpi("Demand",m.demands.length,`${m.demands.filter(x=>x.planning==='Planned').length} planned`,"accent","◎")}
              ${kpi("Assignments",m.tasks.length,`${m.tasks.filter(x=>x.progress>=100).length} completed`,"teal","▤")}
              ${kpi("Commitments",m.commitments.length,`${m.commitments.filter(x=>x.risk==='High').length} high risk`,"purple","◉")}
              ${kpi("Open RAID",m.risks.length+m.issues.length,"Risks and issues","warning","△")}
              ${kpi("Decisions",m.decisions.length,"Awaiting action","danger","✓")}
            </div>
            <div class="table-wrap"><table><thead><tr><th>Current assignments</th><th>Resource</th><th>Release</th><th>Progress</th><th>Status</th><th>Actions</th></tr></thead><tbody>${m.tasks.slice(0,8).map(x=>`<tr><td><div class="cell-title">${esc(x.title)}</div><div class="cell-sub mono">${esc(x.externalId||x.id)}</div></td><td>${esc(x.resource||"Unassigned")}</td><td>${badge(x.release)}</td><td>${x.progress}%</td><td>${badge(inferredTaskStatus(x))}</td><td><button class="btn btn-sm" data-action="edit" data-entity="tasks" data-id="${x.id}">Edit</button></td></tr>`).join("")||`<tr><td colspan="6" class="empty">No assignments linked to this project.</td></tr>`}</tbody></table></div>
            <div class="mt-16"><div class="toolbar" style="padding-left:0;padding-right:0"><strong>Demand and customer commitments</strong><span class="spacer"></span></div><div class="table-wrap"><table><thead><tr><th>Type</th><th>Outcome</th><th>Status</th><th>Date / Iteration</th><th>Actions</th></tr></thead><tbody>${[...m.demands.slice(0,5).map(x=>({entity:'roadmap',id:x.id,type:'Demand',title:x.title,status:x.planning,date:x.iteration||x.revisedCommitment||x.commitment})),...m.commitments.slice(0,5).map(x=>({entity:'commitments',id:x.id,type:'Commitment',title:x.feature,status:x.status,date:x.date}))].map(x=>`<tr><td>${badge(x.type)}</td><td><div class="cell-title">${esc(x.title)}</div><div class="cell-sub mono">${esc(x.id)}</div></td><td>${badge(x.status)}</td><td>${x.date&&String(x.date).match(/^\d{4}-/)?fmtShortDate(x.date):esc(x.date||'—')}</td><td><button class="btn btn-sm" data-action="edit" data-entity="${x.entity}" data-id="${x.id}">Edit</button></td></tr>`).join('')||`<tr><td colspan="5" class="empty">No demand or commitments linked to this project.</td></tr>`}</tbody></table></div></div>
          </div>
          <div>
            <div class="card" style="box-shadow:none"><div class="card-head"><div><h3>Project charter</h3></div></div><div class="card-body"><div class="split-stat"><span>Customer</span><strong>${esc(p.customer||"Internal")}</strong></div><div class="split-stat"><span>Project manager</span><strong>${esc(p.owner||"Unassigned")}</strong></div><div class="split-stat"><span>Sponsor</span><strong>${esc(p.sponsor||"—")}</strong></div><div class="split-stat"><span>Methodology</span><strong>${esc(p.methodology||"—")}</strong></div><div class="split-stat"><span>Target release</span><strong>${esc(p.release||"TBD")}</strong></div><h3 class="mt-16">Scope</h3><p class="muted">${esc(p.scope||"No scope recorded.")}</p><h3>Benefits</h3><p class="muted">${esc(p.benefits||"No benefits recorded.")}</p></div></div>
            <div class="card mt-16" style="box-shadow:none"><div class="card-head"><div><h3>Governance attention</h3></div></div><div class="card-body">${openGovernance.map(x=>`<div class="split-stat"><div><strong>${esc(x.title)}</strong><div class="cell-sub">${esc(x.type)} · due ${fmtShortDate(x.due)}</div></div><div class="actions">${badge(x.status)}<button class="btn btn-sm" data-action="edit" data-entity="${x.entity}" data-id="${x.id}">Edit</button></div></div>`).join("")||`<div class="empty">No open risks, issues or decisions.</div>`}</div></div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function renderDashboard() {
    const s = state.meta.sourceSummary;
    const planned = state.roadmap.filter(x => x.planning === "Planned").length;
    const unplanned = state.roadmap.filter(x => x.planning === "Unplanned").length;
    const openRisks = state.risks.filter(x => x.status === "Open");
    const highCommitments = state.commitments.filter(x => x.risk === "High");
    const overdue = state.tasks.filter(x => x.progress < 100 && (x.status === "Overdue" || isPast(x.end)));
    const avgCompletion = Math.round(sum(state.tasks, "progress") / state.tasks.length);
    const overRes = state.resources.filter(x => x.utilization > 100);
    const topCustomers = [...state.customers].sort((a,b) => b.requests-a.requests).slice(0,6);
    const maxReq = Math.max(...topCustomers.map(x=>x.requests));
    const missingOwner = state.roadmap.filter(x => !x.owner).length;
    const missingEstimate = state.roadmap.filter(x => ![x.estimateL2,x.estimateL1,x.estimateL0].some(v => Number(v)>0)).length;
    const missingPriority = state.roadmap.filter(x => !x.priority).length;
    const plannedPct = pct(planned, planned + unplanned);
    return `
      ${pageHead("Executive Dashboard", `Leadership control tower for demand, capacity, customer commitments and delivery. Sample snapshot: ${fmtDate(state.meta.snapshotDate)}.`, `
        <button class="btn" data-action="export-xlsx">⇩ Export portfolio</button>
        <button class="btn" data-route="projects">Open projects</button>
        <button class="btn btn-primary" data-action="add" data-entity="projects">＋ New project</button>`)}
      <div class="notice info mb-16"><strong>Workbook benchmark:</strong> ${s.roadmapRecords} roadmap records, ${s.activeAssignments} active assignments, ${s.resources} resources, ${s.plannedEffortDays.toLocaleString()} planned person-days and ${s.overAllocatedResourceDays} overallocated resource-days across ${s.workbookSheets} PMO sheets.</div>
      <div class="grid grid-5 mb-16">
        ${kpi("Portfolio demand", s.roadmapRecords.toLocaleString(), `${s.unplannedRequests} unplanned in source workbook`, "accent", "◎")}
        ${kpi("Active delivery", s.activeAssignments, `${s.remainingEffortDays.toLocaleString()} remaining person-days`, "teal", "▤")}
        ${kpi("Overdue assignments", s.overdueAssignments, `${overdue.length} visible in sample data`, "danger", "!")}
        ${kpi("Capacity exceptions", s.overAllocatedResourceDays, `${overRes.length} sample resources >100%`, "warning", "↯")}
        ${kpi("High-risk commitments", highCommitments.length, `${openRisks.length} open portfolio risks`, "purple", "◉")}
      </div>
      <div class="grid grid-main mb-16">
        <div class="card">
          <div class="card-head"><div><h2>Portfolio demand</h2><p>Planned versus unplanned sample requests</p></div>${badge(`${plannedPct}% planned`)}</div>
          <div class="card-body donut-wrap">
            <div class="donut" style="--p:${plannedPct}"><div class="donut-label"><strong>${planned+unplanned}</strong><span>sample requests</span></div></div>
            <div class="legend-list">
              <div class="legend-row"><span class="legend-dot" style="background:var(--accent)"></span><span>Planned</span><strong>${planned}</strong></div>
              <div class="legend-row"><span class="legend-dot" style="background:var(--teal)"></span><span>Unplanned</span><strong>${unplanned}</strong></div>
              <div class="legend-row"><span class="legend-dot" style="background:var(--warning)"></span><span>P0 / Critical</span><strong>${state.roadmap.filter(x=>x.priority==="P0").length}</strong></div>
              <div class="legend-row"><span class="legend-dot" style="background:var(--purple)"></span><span>Commitment revised</span><strong>${state.roadmap.filter(x=>Number(x.changeCount)>0).length}</strong></div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Delivery health</h2><p>Live sample plan indicators</p></div>${sparkline([52,59,61,68,72,76,avgCompletion])}</div>
          <div class="card-body">
            <div class="split-stat"><span>Average completion</span><strong>${avgCompletion}%</strong></div>
            <div class="split-stat"><span>At-risk / overdue tasks</span><strong class="text-danger">${state.tasks.filter(x=>["At Risk","Overdue"].includes(x.status)).length}</strong></div>
            <div class="split-stat"><span>Completed assignments</span><strong class="text-success">${state.tasks.filter(x=>x.progress>=100).length}</strong></div>
            <div class="split-stat"><span>Baseline slips</span><strong class="text-warning">${state.tasks.filter(x=>x.baselineEnd && x.end && x.end>x.baselineEnd).length}</strong></div>
            <div class="split-stat"><span>Releases at risk</span><strong>${state.releases.filter(x=>x.status==="At Risk").length}</strong></div>
          </div>
        </div>
      </div>
      <div class="grid grid-3 mb-16">
        <div class="card">
          <div class="card-head"><div><h2>Top customer backlog</h2><p>Requests by portfolio customer</p></div><button class="btn btn-sm" data-route="customers">View portfolio</button></div>
          <div class="card-body bar-chart">${topCustomers.map(x=>`<div class="bar-row"><div class="bar-label">${esc(x.name)}</div><div class="bar-track"><div class="bar-fill" style="width:${x.requests/maxReq*100}%"></div></div><div class="bar-value">${x.requests}</div></div>`).join("")}</div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Upcoming commitments</h2><p>Customer promises requiring attention</p></div><button class="btn btn-sm" data-route="commitments">Open tracker</button></div>
          <div class="card-body timeline">${[...state.commitments].sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5).map(x=>`<div class="timeline-item"><strong>${esc(x.customer)} · ${esc(x.feature)}</strong><small>${fmtDate(x.date)} · ${x.confidence} confidence · ${x.risk} risk</small></div>`).join("")}</div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Decisions required</h2><p>Leadership actions affecting delivery</p></div><button class="btn btn-sm" data-route="decisions">Open decisions</button></div>
          <div class="card-body">${state.decisions.filter(x=>x.status==="Open").slice(0,4).map(x=>`<div class="split-stat"><div><strong>${esc(x.title)}</strong><div class="cell-sub">Due ${fmtShortDate(x.due)} · ${esc(x.owner)}</div></div>${isPast(x.due)?badge("Overdue"):badge("Open")}</div>`).join("") || `<div class="empty">No open decisions</div>`}</div>
        </div>
      </div>
      <div class="grid grid-main">
        <div class="card">
          <div class="card-head"><div><h2>Resource capacity</h2><p>Utilization against the 100% planning threshold</p></div><button class="btn btn-sm" data-route="capacity">Capacity model</button></div>
          <div class="card-body bar-chart">${[...state.resources].sort((a,b)=>b.utilization-a.utilization).slice(0,8).map(x=>`<div class="bar-row"><div class="bar-label">${esc(x.name)}</div><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100,x.utilization)}%;background:${x.utilization>100?'var(--danger)':x.utilization>85?'var(--warning)':'var(--teal)'}"></div></div><div class="bar-value ${x.utilization>100?'text-danger':''}">${x.utilization}%</div></div>`).join("")}</div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Data-quality gates</h2><p>Planning readiness of sample demand</p></div>${badge(missingOwner+missingEstimate+missingPriority ? "Action needed" : "Healthy")}</div>
          <div class="card-body data-quality">
            ${qualityRow("Missing owner", missingOwner, state.roadmap.length)}
            ${qualityRow("Missing approved estimate", missingEstimate, state.roadmap.length)}
            ${qualityRow("Missing priority", missingPriority, state.roadmap.length)}
            ${qualityRow("Requirements not ready", state.roadmap.filter(x=>!["Ready","NA"].includes(x.readiness)).length, state.roadmap.length)}
          </div>
          <div class="card-foot">Planning gates prevent incomplete demand from becoming a customer commitment.</div>
        </div>
      </div>`;
  }

  function qualityRow(label, count, total) {
    const good = Math.max(0, total-count); const score = pct(good,total);
    return `<div class="quality-row"><strong>${label}</strong><span>${count}</span><div class="progress ${score<70?'danger':score<90?'warning':'success'}"><span style="width:${score}%"></span></div></div>`;
  }

  function renderDemand() {
    const f = ui.filters.demand || {};
    let rows = state.roadmap.filter(x => matches(x, ui.tableSearch, ["id","externalId","title","customer","owner","notes","sourceNoteId"]));
    if (f.planning) rows = rows.filter(x=>x.planning===f.planning);
    if (f.priority) rows = rows.filter(x=>x.priority===f.priority);
    if (f.readiness) rows = rows.filter(x=>x.readiness===f.readiness);
    if (f.customer) rows = rows.filter(x=>x.customer===f.customer);
    if (f.projectId) rows = rows.filter(x=>x.projectId===f.projectId);
    rows.sort((a,b)=>(b.score||0)-(a.score||0));
    const planned = state.roadmap.filter(x=>x.planning==="Planned").length;
    const ready = state.roadmap.filter(x=>x.readiness==="Ready").length;
    const critical = state.roadmap.filter(x=>x.priority==="P0").length;
    const revised = state.roadmap.filter(x=>Number(x.changeCount)>0).length;
    return `${pageHead("Demand & Portfolio Roadmap", "Capture requests, enforce planning gates, score priority, manage roadmap scenarios and preserve commitment history.", `
      <button class="btn" data-action="export-csv" data-entity="roadmap">⇩ CSV</button>
      <button class="btn btn-primary" data-action="add" data-entity="roadmap">＋ New request</button>`)}
      <div class="grid grid-4 mb-16">
        ${kpi("Sample requests", state.roadmap.length, `${planned} planned / ${state.roadmap.length-planned} unplanned`, "accent", "◎")}
        ${kpi("Ready for planning", ready, "Requirement and estimate gates", "teal", "✓")}
        ${kpi("Critical demand", critical, "P0 items requiring portfolio control", "danger", "!")}
        ${kpi("Commitments revised", revised, "Original date remains protected", "warning", "↻")}
      </div>
      <div class="card flush">
        <div class="toolbar">
          <input class="input table-search" data-table-search placeholder="Search roadmap..." value="${esc(ui.tableSearch)}">
          ${filterSelect("demand","planning","All planning",["Planned","Unplanned","Deferred","Rejected"],f.planning)}
          ${filterSelect("demand","priority","All priorities",["P0","P1","P2","P3"],f.priority)}
          ${filterSelect("demand","readiness","All readiness",["Intake","Requirements Pending","Refinement","Ready","NA"],f.readiness)}
          ${filterSelect("demand","customer","All customers",state.customers.map(x=>x.name),f.customer)}
          ${filterSelect("demand","projectId","All projects",state.projects.map(x=>`${x.id}|${x.code} — ${x.name}`),f.projectId)}
          <span class="spacer"></span><span class="muted">${rows.length} records</span>
        </div>
        <div class="table-wrap"><table><thead><tr><th>Demand</th><th>Project</th><th>Customer</th><th>Readiness</th><th>Estimate</th><th>Planning</th><th>Iteration</th><th>Status</th><th>Priority</th><th>Commitment</th><th>Owner</th><th>Actions</th></tr></thead><tbody>
          ${rows.map(x=>`<tr>
            <td><div class="cell-title">${esc(x.title)}</div><div class="cell-sub mono">${esc(x.id)} · ${x.sourceNoteId?`Source ${esc(x.sourceNoteId)}`:`TFS ${esc(x.externalId || "—")}`} · received ${fmtShortDate(x.received)}</div></td>
            <td><div class="cell-title">${esc(projectName(x.projectId).split(" · ")[0])}</div><div class="cell-sub">${esc(state.projects.find(p=>p.id===x.projectId)?.name||"Unassigned")}</div></td>
            <td>${esc(x.customer)}</td><td>${badge(x.readiness)}</td><td class="numeric">${bestEstimate(x) || "—"} d<div class="cell-sub">L2 › L1 › L0</div></td>
            <td>${badge(x.planning)}</td><td>${esc(x.iteration || "TBD")}</td><td>${badge(x.deliveryStatus)}</td><td>${priorityBadge(x.priority)}</td>
            <td>${fmtShortDate(x.revisedCommitment || x.commitment)}${x.changeCount?`<div class="cell-sub text-warning">Revised ${x.changeCount}×</div>`:""}</td>
            <td>${esc(x.owner || "Unassigned")}</td><td><div class="actions">${x.sourceNoteId?`<button class="btn btn-sm" data-action="view-note" data-id="${x.sourceNoteId}">Source</button>`:""}${x.planning!=="Planned"?`<button class="btn btn-sm btn-teal" data-action="plan-demand" data-id="${x.id}">Plan</button>`:""}<button class="btn btn-sm" data-action="edit" data-entity="roadmap" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="roadmap" data-id="${x.id}">×</button></div></td>
          </tr>`).join("") || `<tr><td colspan="12" class="empty">No roadmap items match the filters.</td></tr>`}
        </tbody></table></div>
      </div>`;
  }

  function renderDelivery() {
    const f = ui.filters.delivery || {};
    let tasks = state.tasks.filter(x => matches(x, ui.tableSearch, ["id","externalId","title","resource","squad","release","customer","status"]));
    if (f.release) tasks = tasks.filter(x=>x.release===f.release);
    if (f.status) tasks = tasks.filter(x=>x.status===f.status);
    if (f.squad) tasks = tasks.filter(x=>x.squad===f.squad);
    if (f.resource) tasks = tasks.filter(x=>x.resourceId===f.resource);
    if (f.projectId) tasks = tasks.filter(x=>x.projectId===f.projectId);
    const remaining = Math.round(sum(state.tasks, x => x.effort*(1-x.progress/100))*10)/10;
    const overdue = state.tasks.filter(x=>x.progress<100 && (x.status==="Overdue" || isPast(x.end))).length;
    const slips = state.tasks.filter(x=>x.baselineEnd && x.end>x.baselineEnd).length;
    return `${pageHead("Delivery Plan", "Assignment-level schedule with baseline protection, resource allocation, leave-aware dates and work-item traceability.", `
      <button class="btn" data-action="export-csv" data-entity="tasks">⇩ CSV</button>
      <button class="btn btn-primary" data-action="add" data-entity="tasks">＋ New assignment</button>`)}
      <div class="grid grid-4 mb-16">
        ${kpi("Assignments", state.tasks.length, `${state.tasks.filter(x=>x.progress>=100).length} completed`, "accent", "▤")}
        ${kpi("Remaining effort", `${remaining} d`, "Effort adjusted by progress", "teal", "◷")}
        ${kpi("Overdue", overdue, "Past forecast finish and incomplete", "danger", "!")}
        ${kpi("Baseline slips", slips, "Forecast later than approved baseline", "warning", "↗")}
      </div>
      <div class="notice info mb-16"><strong>Data model:</strong> a demand item is a customer outcome; an assignment is the portion allocated to a specific resource. Multiple assignments can link to one work item without duplicating the requirement.</div>
      <div class="card flush">
        <div class="toolbar">
          <div class="segmented"><button data-delivery-mode="gantt" class="${ui.deliveryMode==="gantt"?"active":""}">Gantt</button><button data-delivery-mode="table" class="${ui.deliveryMode==="table"?"active":""}">Table</button></div>
          <input class="input table-search" data-table-search placeholder="Search delivery plan..." value="${esc(ui.tableSearch)}">
          ${filterSelect("delivery","release","All releases",["Common","TBD",...state.releases.map(x=>x.version)],f.release)}
          ${filterSelect("delivery","status","All status",["Not Started","In Progress","At Risk","Overdue","Ready for Release","Completed","On Hold","Deferred"],f.status)}
          ${filterSelect("delivery","squad","All squads",[...new Set(state.tasks.map(x=>x.squad))],f.squad)}
          ${filterSelect("delivery","projectId","All projects",state.projects.map(x=>`${x.id}|${x.code} — ${x.name}`),f.projectId)}
          <span class="spacer"></span><span class="muted">${tasks.length} assignments</span>
        </div>
        ${ui.deliveryMode === "gantt" ? renderGantt(tasks) : renderTaskTable(tasks)}
      </div>`;
  }

  function renderTaskTable(tasks) {
    return `<div class="table-wrap"><table><thead><tr><th>Assignment</th><th>Project</th><th>Resource</th><th>Allocation</th><th>Release</th><th>Forecast</th><th>Baseline variance</th><th>Progress</th><th>Status</th><th>Customer</th><th>Actions</th></tr></thead><tbody>${tasks.map(x=>{
      const variance = daysBetween(x.baselineEnd,x.end);
      return `<tr><td><div class="cell-title">${esc(x.title)}</div><div class="cell-sub mono">${esc(x.id)} · ${esc(x.externalId)}</div></td><td><div class="cell-title">${esc(state.projects.find(p=>p.id===x.projectId)?.code||"—")}</div><div class="cell-sub">${esc(state.projects.find(p=>p.id===x.projectId)?.name||"Unassigned")}</div></td><td>${esc(x.resource)}<div class="cell-sub">${esc(x.squad)}</div></td><td class="numeric">${x.allocation}%</td><td>${badge(x.release)}</td><td>${fmtShortDate(x.start)} → ${fmtShortDate(x.end)}<div class="cell-sub">${x.effort} effort days</div></td><td class="${variance>0?'text-danger':variance<0?'text-success':''}">${variance>0?'+':''}${variance} days</td><td><div class="progress ${x.progress<40?'danger':x.progress<75?'warning':'success'}"><span style="width:${x.progress}%"></span></div><div class="cell-sub">${x.progress}%</div></td><td>${badge(inferredTaskStatus(x))}</td><td>${esc(x.customer)}</td><td><div class="actions"><button class="btn btn-sm" data-action="edit" data-entity="tasks" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="tasks" data-id="${x.id}">×</button></div></td></tr>`;
    }).join("") || `<tr><td colspan="11" class="empty">No assignments match the filters.</td></tr>`}</tbody></table></div>`;
  }

  function renderGantt(tasks) {
    const start = new Date("2026-07-13T12:00:00");
    const weeks = Array.from({length:12},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i*7);return d;});
    const totalDays = 84;
    const todayOffset = Math.max(0,Math.min(totalDays,daysBetween("2026-07-13",state.meta.snapshotDate)));
    return `<div class="gantt"><div class="gantt-grid">
      <div class="gantt-header"><div>Assignment / Resource</div>${weeks.map(d=>`<div>${d.toLocaleDateString("en-GB",{day:"2-digit",month:"short"})}</div>`).join("")}</div>
      ${tasks.map(x=>{
        const leftDays = Math.max(0, daysBetween("2026-07-13",x.start));
        const duration = Math.max(2, daysBetween(x.start,x.end)+1);
        const left = 290 + leftDays/totalDays*860;
        const width = Math.max(18,duration/totalDays*860);
        const cls = inferredTaskStatus(x)==="Overdue"?"overdue":inferredTaskStatus(x)==="At Risk"?"risk":"";
        return `<div class="gantt-row"><div class="gantt-name"><strong>${esc(x.title)}</strong><small>${esc(x.resource)} · ${x.allocation}% · ${esc(x.release)}</small></div>${weeks.map(()=>`<div class="gantt-cell"></div>`).join("")}<div class="gantt-bar ${cls}" style="left:${left}px;width:${width}px" title="${esc(x.title)}"><div class="gantt-progress" style="width:${x.progress}%"></div>${x.progress}%</div><div class="gantt-today" style="left:${290+todayOffset/totalDays*860}px"></div></div>`;
      }).join("") || `<div class="empty">No assignments match the filters.</div>`}
    </div></div>`;
  }

  function renderCapacity() {
    const over = state.resources.filter(x=>x.utilization>100);
    const tight = state.resources.filter(x=>x.utilization>85 && x.utilization<=100);
    const avg = Math.round(sum(state.resources,"utilization")/state.resources.length);
    const capacity = state.meta.sourceSummary.resources * state.meta.settings.capacityDaysPerWeek * 13.333;
    const demand = 1215;
    const reserve = 576;
    const gap = Math.round(capacity-demand-reserve);
    const weeks = Array.from({length:8},(_,i)=>{const d=new Date("2026-08-03T12:00:00");d.setDate(d.getDate()+i*7);return d;});
    return `${pageHead("Resources & Capacity", "Working calendars, leave, resource availability, allocation heat maps and capacity-versus-demand scenarios.", `
      <button class="btn" data-action="add" data-entity="leave">＋ Add leave</button>
      <button class="btn btn-primary" data-action="add" data-entity="resources">＋ Add resource</button>`)}
      <div class="grid grid-4 mb-16">
        ${kpi("Resources", state.meta.sourceSummary.resources, `${state.resources.length} represented in prototype`, "accent", "◫")}
        ${kpi("Average utilization", `${avg}%`, `${over.length} over capacity`, avg>100?"danger":"teal", "◷")}
        ${kpi("Tight / over capacity", tight.length+over.length, `${tight.length} tight · ${over.length} over`, "warning", "↯")}
        ${kpi("Quarter capacity gap", `${gap} d`, "After hotfix and ad-hoc reserve", gap<0?"danger":"teal", "∑")}
      </div>
      <div class="grid grid-main mb-16">
        <div class="card">
          <div class="card-head"><div><h2>Quarter capacity model</h2><p>Effort-based planning, not task-count proxy</p></div>${badge(gap<0?"Deficit":"Surplus")}</div>
          <div class="card-body">
            <div class="impact-meter"><div class="impact-box"><span>Available capacity</span><strong>${Math.round(capacity).toLocaleString()} d</strong></div><div class="impact-box"><span>Committed demand</span><strong>${demand.toLocaleString()} d</strong></div><div class="impact-box"><span>Hotfix / BAU reserve</span><strong>${reserve} d</strong></div></div>
            <div class="bar-chart">
              <div class="bar-row"><div class="bar-label">Committed delivery</div><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100,demand/capacity*100)}%"></div></div><div class="bar-value">${pct(demand,capacity)}%</div></div>
              <div class="bar-row"><div class="bar-label">Hotfix / ad-hoc</div><div class="bar-track"><div class="bar-fill" style="width:${reserve/capacity*100}%;background:var(--warning)"></div></div><div class="bar-value">${pct(reserve,capacity)}%</div></div>
            </div>
            <div class="notice warning mt-16">The source workbook assumes 4.5 delivery days per resource per week. This prototype subtracts leave, BAU reserve and assigned remaining effort before recommending a commitment.</div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Availability summary</h2><p>Resource load and next free workday</p></div><button class="btn btn-sm" data-action="export-csv" data-entity="resources">Export</button></div>
          <div class="card-body">${[...state.resources].sort((a,b)=>a.nextAvailable.localeCompare(b.nextAvailable)).slice(0,7).map(x=>`<div class="split-stat"><div><strong>${esc(x.name)}</strong><div class="cell-sub">${esc(x.role)} · ${x.utilization}% allocated</div></div><div class="nowrap">${fmtShortDate(x.nextAvailable)}</div></div>`).join("")}</div>
        </div>
      </div>
      <div class="card mb-16">
        <div class="card-head"><div><h2>Eight-week allocation heat map</h2><p>Weekly planned allocation; leave overrides are marked in purple</p></div><span class="badge badge-neutral">Green &lt; 80% · Amber 80–100% · Red &gt;100%</span></div>
        <div class="heatmap"><div class="heatmap-grid"><div class="head">Resource</div>${weeks.map(w=>`<div class="head">${fmtShortDate(w.toISOString().slice(0,10))}</div>`).join("")}
          ${state.resources.slice(0,12).map(r=>`<div class="resource-name">${esc(r.name)}<div class="cell-sub">${esc(r.squad)}</div></div>${weeks.map(w=>{const v=weekUtilization(r,w);const leave=hasLeave(r,w);return `<div><span class="heat ${leave?'leave':v>100?'high':v>=80?'mid':'low'}">${leave?'Leave':v+'%'}</span></div>`}).join("")}`).join("")}
        </div></div>
      </div>
      <div class="grid grid-3">
        ${state.resources.map(r=>`<div class="card resource-card"><div class="resource-head"><div class="resource-avatar">${initials(r.name)}</div><div class="resource-meta"><strong>${esc(r.name)}</strong><small>${esc(r.role)} · ${esc(r.squad)}</small></div>${badge(r.status)}</div><div class="util-row"><span>Utilization</span><strong class="${r.utilization>100?'text-danger':r.utilization>85?'text-warning':'text-success'}">${r.utilization}%</strong></div><div class="progress ${r.utilization>100?'danger':r.utilization>85?'warning':'success'}"><span style="width:${Math.min(100,r.utilization)}%"></span></div><div class="skill-list">${r.skills.map(s=>`<span class="badge badge-neutral">${esc(s)}</span>`).join("")}</div><div class="card-foot" style="margin:14px -15px -15px">Available ${fmtDate(r.nextAvailable)} <span class="actions" style="float:right"><button class="btn btn-sm" data-action="edit" data-entity="resources" data-id="${r.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="resources" data-id="${r.id}">×</button></span></div></div>`).join("")}
      </div>`;
  }

  function renderReleases() {
    const atRisk = state.releases.filter(x=>x.status==="At Risk").length;
    const upcoming = state.releases.filter(x=>!isPast(x.prod)).length;
    const blockedTasks = state.tasks.filter(t=>{const r=state.releases.find(x=>x.version===t.release);return r&&t.end>r.prod&&t.progress<100}).length;
    const avgReadiness = Math.round(sum(state.releases,"readiness")/state.releases.length);
    return `${pageHead("Release Management", "Structured release milestones, scope, readiness gates, customer commitments and deployment outcomes.", `
      <button class="btn" data-action="export-csv" data-entity="releases">⇩ CSV</button>
      <button class="btn btn-primary" data-action="add" data-entity="releases">＋ New release</button>`)}
      <div class="grid grid-4 mb-16">
        ${kpi("Upcoming releases", upcoming, `${state.releases.length} total releases`, "accent", "◈")}
        ${kpi("Average readiness", `${avgReadiness}%`, "Across scope, QA, security and approval", "teal", "✓")}
        ${kpi("Releases at risk", atRisk, "Readiness or commitment exceptions", "danger", "!")}
        ${kpi("Tasks beyond release", blockedTasks, "Forecast finish after production date", "warning", "↗")}
      </div>
      <div class="release-list">${state.releases.map(r=>{
        const late=state.tasks.filter(t=>t.release===r.version&&t.end>r.prod&&t.progress<100);
        return `<div class="release-card"><div class="release-main"><div><div class="release-version">${esc(r.version)}</div>${badge(r.status)}</div><div><div class="cell-title">${r.scope.map(esc).join(" · ")}</div><div class="release-date-row"><span>Dev cutoff <strong>${fmtShortDate(r.devCutoff)}</strong></span><span>QA <strong>${fmtShortDate(r.replannedQa||r.qaSignoff)}</strong></span><span>Production <strong>${fmtShortDate(r.replannedProd||r.prod)}</strong></span><span>Owner <strong>${esc(r.owner)}</strong></span></div>${late.length?`<div class="cell-sub text-danger mt-16">${late.length} assignment(s) forecast after production: ${late.map(x=>esc(x.externalId)).join(", ")}</div>`:""}</div><div><div class="util-row"><span>Readiness</span><strong>${r.readiness}%</strong></div><div class="progress ${r.readiness<60?'danger':r.readiness<85?'warning':'success'}"><span style="width:${r.readiness}%"></span></div><div class="actions mt-16"><button class="btn btn-sm" data-action="edit" data-entity="releases" data-id="${r.id}">Edit release</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="releases" data-id="${r.id}">Delete</button></div></div></div><div class="release-gates">${Object.entries(r.gates||{}).map(([gate,done])=>`<button class="gate ${done?'done':''}" data-action="toggle-gate" data-id="${r.id}" data-gate="${gate}">${done?'✓':'○'} ${gateLabel(gate)}</button>`).join("")}</div></div>`;
      }).join("")}</div>`;
  }

  function renderCustomers() {
    const red = state.customers.filter(x=>x.risk==="Red").length;
    const critical = sum(state.customers,"critical");
    const unplanned = sum(state.customers,"unplanned");
    const avgHealth = Math.round(sum(state.customers,"health")/state.customers.length);
    const sorted=[...state.customers].sort((a,b)=>b.requests-a.requests);
    const max=Math.max(...sorted.map(x=>x.requests));
    return `${pageHead("Customer Portfolio", "Customer demand, commitment exposure, delivery health and heat-map reporting.", `
      <button class="btn" data-action="export-csv" data-entity="customers">⇩ CSV</button>
      <button class="btn btn-primary" data-action="add" data-entity="customers">＋ Add customer</button>`)}
      <div class="grid grid-4 mb-16">
        ${kpi("Customers", state.customers.length, `${red} in red health`, "accent", "◇")}
        ${kpi("Critical requests", critical, "P0 customer asks", "danger", "!")}
        ${kpi("Unplanned exposure", unplanned, "Demand not protected by capacity", "warning", "◎")}
        ${kpi("Average health", `${avgHealth}/100`, "Composite commitment and delivery score", "teal", "♥")}
      </div>
      <div class="grid grid-main mb-16">
        <div class="card"><div class="card-head"><div><h2>Customer heat map</h2><p>Requests, criticality and planned coverage</p></div></div><div class="table-wrap"><table><thead><tr><th>Customer</th><th>Segment</th><th>Requests</th><th>Critical</th><th>Planned</th><th>Unplanned</th><th>Health</th><th>Risk</th><th>Notes</th><th>Action</th></tr></thead><tbody>${sorted.map(x=>`<tr><td><div class="cell-title">${esc(x.name)}</div><div class="cell-sub">${esc(x.owner)}</div></td><td>${badge(x.segment)}</td><td class="numeric">${x.requests}</td><td class="numeric text-danger">${x.critical}</td><td class="numeric text-success">${x.planned}</td><td class="numeric text-warning">${x.unplanned}</td><td><div class="progress ${x.health<60?'danger':x.health<75?'warning':'success'}"><span style="width:${x.health}%"></span></div><div class="cell-sub">${x.health}/100</div></td><td><span class="rag ${x.risk}"></span> ${x.risk}</td><td><button class="comment-count" data-action="customer-notes" data-id="${x.id}">${state.customerNotes.filter(n=>n.customerId===x.id).length} records</button></td><td><div class="actions"><button class="btn btn-sm btn-teal" data-action="add-customer-note" data-customer="${x.id}">Add note</button><button class="btn btn-sm" data-action="edit" data-entity="customers" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="customers" data-id="${x.id}">×</button></div></td></tr>`).join("")}</tbody></table></div></div>
        <div class="card"><div class="card-head"><div><h2>Demand concentration</h2><p>Largest customer backlogs</p></div></div><div class="card-body bar-chart">${sorted.map(x=>`<div class="bar-row"><div class="bar-label">${esc(x.name)}</div><div class="bar-track"><div class="bar-fill" style="width:${x.requests/max*100}%;background:${x.risk==='Red'?'var(--danger)':x.risk==='Amber'?'var(--warning)':'var(--teal)'}"></div></div><div class="bar-value">${x.requests}</div></div>`).join("")}</div></div>
      </div>
      <div class="grid grid-4">${sorted.map(x=>`<div class="card kpi-card" style="border-top:3px solid ${x.risk==='Red'?'var(--danger)':x.risk==='Amber'?'var(--warning)':'var(--success)'}"><div class="kpi-top"><span class="kpi-label">${esc(x.segment)}</span><span class="rag ${x.risk}"></span></div><div class="cell-title mt-16">${esc(x.name)}</div><div class="kpi-sub">${x.planned}/${x.requests} planned · ${x.critical} critical</div><div class="util-row"><span>Portfolio health</span><strong>${x.health}%</strong></div><div class="progress ${x.health<60?'danger':x.health<75?'warning':'success'}"><span style="width:${x.health}%"></span></div></div>`).join("")}</div>`;
  }

  function canMoveCustomerNotes() { return ["PO", "BA"].includes(state.meta.currentRole); }

  function noteCustomer(note) {
    return state.customers.find(c => c.id === note.customerId) || state.customers.find(c => c.name === note.customer) || null;
  }

  function renderCustomerNotes() {
    const f = ui.filters.customerNotes || {};
    let rows = state.customerNotes.filter(x => matches(x, ui.tableSearch, ["id","title","details","customer","category","owner","priority","status","tags"]));
    if (ui.noteFilterCustomer) rows = rows.filter(x => x.customerId === ui.noteFilterCustomer);
    if (f.customer) rows = rows.filter(x => x.customerId === f.customer);
    if (f.status) rows = rows.filter(x => x.status === f.status);
    if (f.priority) rows = rows.filter(x => x.priority === f.priority);
    if (f.roadmap === "Moved") rows = rows.filter(x => !!x.roadmapId);
    if (f.roadmap === "Not moved") rows = rows.filter(x => !x.roadmapId);
    rows.sort((a,b) => String(a.roadmapId ? 1 : 0).localeCompare(String(b.roadmapId ? 1 : 0)) || String(a.priority||"P9").localeCompare(String(b.priority||"P9")) || String(b.createdDate||"").localeCompare(String(a.createdDate||"")));
    const selected = [...ui.selectedNotes].filter(id => rows.some(x => x.id === id && !x.roadmapId));
    const unmoved = state.customerNotes.filter(x => !x.roadmapId).length;
    const ready = state.customerNotes.filter(x => !x.roadmapId && x.status === "Ready for Roadmap").length;
    const moved = state.customerNotes.filter(x => !!x.roadmapId).length;
    const comments = sum(state.customerNotes, x => (x.comments || []).length);
    const permission = canMoveCustomerNotes();
    const selectedCustomer = ui.noteFilterCustomer ? state.customers.find(c => c.id === ui.noteFilterCustomer) : null;
    return `${pageHead("Customer Notes", "PMO, PO and BA capture customer conversations as permanent intake records. PO or BA can copy one or many records into the roadmap without removing the originals.", `
      <button class="btn" data-action="export-csv" data-entity="customerNotes">⇩ CSV</button>
      <button class="btn" data-action="add" data-entity="customers">＋ Add customer</button>
      <button class="btn btn-primary" data-action="add-customer-note" ${selectedCustomer ? `data-customer="${selectedCustomer.id}"` : ""}>＋ New customer note</button>`)}
      ${selectedCustomer ? `<div class="notice info mb-16"><strong>Filtered customer:</strong> ${esc(selectedCustomer.name)} <button class="btn btn-sm btn-ghost" data-action="clear-note-customer">Clear filter</button></div>` : ""}
      <div class="grid grid-4 mb-16">
        ${kpi("Intake records", state.customerNotes.length, `${unmoved} remain in customer intake`, "accent", "✎")}
        ${kpi("Ready for roadmap", ready, "Reviewed by Product Owner or Business Analyst", "teal", "✓")}
        ${kpi("Roadmap copies", moved, "Original notes are retained", "purple", "↗")}
        ${kpi("Discussion comments", comments, "Chronological collaboration history", "warning", "☰")}
      </div>
      <div class="card flush">
        <div class="toolbar note-toolbar">
          <input class="input table-search" data-table-search placeholder="Search customer notes..." value="${esc(ui.tableSearch)}">
          ${filterSelect("customerNotes","customer","All customers",state.customers.map(x=>`${x.id}|${x.name}`),f.customer,true)}
          ${filterSelect("customerNotes","status","All status",["Draft","Open","Under Review","Needs Clarification","Ready for Roadmap","Moved to Roadmap","Closed"],f.status)}
          ${filterSelect("customerNotes","priority","All priorities",["P0","P1","P2","P3"],f.priority)}
          ${filterSelect("customerNotes","roadmap","All roadmap state",["Moved","Not moved"],f.roadmap)}
          <button class="btn btn-teal" data-action="move-selected-notes" ${!selected.length || !permission ? "disabled" : ""}>Move selected to roadmap (${selected.length})</button>
          ${!permission ? `<span class="permission-hint">Switch role to PO or BA to move records.</span>` : ""}
        </div>
        <div class="table-wrap"><table class="notes-table"><thead><tr>
          <th class="check-cell"><input type="checkbox" data-note-select-all ${rows.filter(x=>!x.roadmapId).length && rows.filter(x=>!x.roadmapId).every(x=>ui.selectedNotes.has(x.id)) ? "checked" : ""}></th>
          <th>Customer note</th><th>Customer</th><th>Type / Priority</th><th>Owner</th><th>Created</th><th>Comments</th><th>Roadmap</th><th>Actions</th>
        </tr></thead><tbody>${rows.map(n=>{
          const c=noteCustomer(n); const commentCount=(n.comments||[]).length; const movable=!n.roadmapId;
          return `<tr>
            <td class="check-cell"><input type="checkbox" data-note-select="${n.id}" ${ui.selectedNotes.has(n.id)?"checked":""} ${!movable?"disabled":""}></td>
            <td><div class="cell-title">${esc(n.title)}</div><div class="cell-sub note-excerpt">${esc(n.details)}</div><div class="note-tags">${(n.tags||[]).map(t=>`<span>${esc(t)}</span>`).join("")}</div></td>
            <td><div class="cell-title">${esc(c?.name || n.customer || "Unassigned")}</div><div class="cell-sub">${esc(c?.segment || "")}</div></td>
            <td>${badge(n.category)}<div class="mt-8">${priorityBadge(n.priority)}</div></td>
            <td><div class="cell-title">${esc(n.owner||"Unassigned")}</div><div class="cell-sub">Created by ${esc(n.createdBy||"Unknown")} · ${esc(n.createdRole||"—")}</div></td>
            <td>${fmtShortDate(n.createdDate)}<div class="cell-sub">Target ${fmtShortDate(n.targetDate)}</div></td>
            <td><button class="comment-count" data-action="view-note" data-id="${n.id}">${commentCount} comment${commentCount===1?"":"s"}</button></td>
            <td>${n.roadmapId ? `${badge("Moved to Roadmap")}<div class="cell-sub">${esc(n.roadmapId)} · ${fmtShortDate(n.movedDate)}</div>` : badge(n.status)}</td>
            <td><div class="actions">
              <button class="btn btn-sm" data-action="view-note" data-id="${n.id}">Open</button>
              <button class="btn btn-sm" data-action="edit" data-entity="customerNotes" data-id="${n.id}">Edit</button>
              ${n.roadmapId ? `<button class="btn btn-sm btn-teal" data-action="open-roadmap-copy" data-id="${n.roadmapId}">Roadmap</button>` : `<button class="btn btn-sm btn-teal" data-action="move-note-roadmap" data-id="${n.id}" ${!permission?"disabled title=\"Only PO or BA can move records\"":""}>Move</button>`}
              <button class="btn btn-sm btn-ghost" data-action="delete" data-entity="customerNotes" data-id="${n.id}">×</button>
            </div></td>
          </tr>`;
        }).join("") || `<tr><td colspan="9" class="empty">No customer notes match the filters.</td></tr>`}</tbody></table></div>
      </div>`;
  }

  function openCustomerNote(noteId) {
    const n=state.customerNotes.find(x=>x.id===noteId); if(!n) return;
    const c=noteCustomer(n); const comments=[...(n.comments||[])].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    $('#modalTitle').textContent=`${n.id} · ${n.title}`;
    $('#modalBody').innerHTML=`<div class="note-detail">
      <div class="note-detail-head"><div><span class="eyebrow">${esc(c?.name||n.customer||"Customer")}</span><h3>${esc(n.title)}</h3></div><div>${priorityBadge(n.priority)} ${badge(n.status)}</div></div>
      <div class="notice info"><strong>Original note</strong><div class="note-original">${esc(n.details)}</div></div>
      <div class="note-meta-grid"><div><span>Type</span><strong>${esc(n.category)}</strong></div><div><span>Owner</span><strong>${esc(n.owner||"Unassigned")}</strong></div><div><span>Created by</span><strong>${esc(n.createdBy||"Unknown")} · ${esc(n.createdRole||"—")}</strong></div><div><span>Roadmap copy</span><strong>${esc(n.roadmapId||"Not moved")}</strong></div></div>
      <div class="discussion-head"><div><h3>Comments and follow-up notes</h3><p>The original note stays unchanged. Comments create a dated discussion trail.</p></div><span>${comments.length}</span></div>
      <div class="comment-thread">${comments.map(c=>`<div class="comment-item"><div class="comment-avatar">${initials(c.author)}</div><div><div class="comment-by"><strong>${esc(c.author)}</strong><span>${esc(c.role)} · ${fmtDate(c.date)}</span></div><p>${esc(c.text)}</p><button class="text-button text-danger" data-action="delete-note-comment" data-note="${n.id}" data-comment="${c.id}">Delete</button></div></div>`).join("") || `<div class="empty">No comments yet.</div>`}</div>
      <div class="comment-compose"><label>Add comment or follow-up note</label><textarea class="textarea" id="noteCommentText" placeholder="Add clarification, customer response, acceptance criteria, or PMO observation..."></textarea></div>
    </div>`;
    $('#modalFoot').innerHTML=`<button class="btn" data-action="close-modal">Close</button><button class="btn btn-primary" data-action="add-note-comment" data-id="${n.id}">Add comment</button>${n.roadmapId?`<button class="btn btn-teal" data-action="open-roadmap-copy" data-id="${n.roadmapId}">Open roadmap copy</button>`:""}`;
    modal.classList.add('open');
  }

  function moveCustomerNotesToRoadmap(ids) {
    if (!canMoveCustomerNotes()) { toast("Only PO or BA can move customer notes", "warning", "Use the role selector in the top bar."); return; }
    const notes=ids.map(id=>state.customerNotes.find(n=>n.id===id)).filter(n=>n&&!n.roadmapId);
    if(!notes.length){toast("No eligible notes selected","warning");return;}
    const created=[];
    notes.forEach(n=>{
      const customer=noteCustomer(n); const project=state.projects.find(p=>p.customer===(customer?.name||n.customer)) || state.projects.find(p=>p.customer==="Internal Product") || state.projects[0];
      const roadmapId=nextId("roadmap","REQ");
      const copy={
        id:roadmapId, projectId:project?.id||"", externalId:n.id, received:n.createdDate||state.meta.snapshotDate,
        type:["Requirement","Customer Feedback","Question","Decision Request"].includes(n.category)?"Enhancement":n.category,
        title:n.title, customer:customer?.name||n.customer||"Unassigned", owner:n.owner||"", readiness:"Intake",
        estimateL0:null, estimateL1:null, estimateL2:null, planning:"Unplanned", iteration:"TBD", deliveryStatus:"Backlog",
        priority:n.priority||"P2", commitment:n.targetDate||"", revisedCommitment:"", changeCount:0,
        score:({P0:95,P1:80,P2:60,P3:40})[n.priority]||50,
        notes:n.details, sourceType:"Customer Note", sourceNoteId:n.id, sourceCustomerId:n.customerId,
        sourceSnapshot:{title:n.title,details:n.details,category:n.category,priority:n.priority,createdBy:n.createdBy,createdRole:n.createdRole,createdDate:n.createdDate,commentsCount:(n.comments||[]).length}
      };
      state.roadmap.push(copy);
      n.roadmapId=roadmapId; n.movedDate=state.meta.snapshotDate; n.movedBy=state.meta.currentUser; n.movedByRole=state.meta.currentRole; n.status="Moved to Roadmap";
      created.push(roadmapId); addAudit("Copied customer note to roadmap",roadmapId,`${n.id} retained in intake; roadmap copy created`);
    });
    ui.selectedNotes.clear(); saveState(`${created.length} customer note${created.length===1?"":"s"} copied to roadmap`); render();
  }

  function renderCommitments() {
    const high=state.commitments.filter(x=>x.risk==="High").length;
    const lowConfidence=state.commitments.filter(x=>x.confidence==="Low").length;
    const next30=state.commitments.filter(x=>daysBetween(state.meta.snapshotDate,x.date)>=0&&daysBetween(state.meta.snapshotDate,x.date)<=30).length;
    const totalEffort=sum(state.commitments,"effort");
    return `${pageHead("Customer Commitments", "Original and revised promises, confidence, dependency exposure and communication history.", `
      <button class="btn" data-action="export-csv" data-entity="commitments">⇩ CSV</button>
      <button class="btn btn-primary" data-action="add" data-entity="commitments">＋ New commitment</button>`)}
      <div class="grid grid-4 mb-16">${kpi("Active commitments",state.commitments.length,`${next30} due within 30 days`,"accent","◉")}${kpi("High risk",high,"Leadership attention required","danger","!")}${kpi("Low confidence",lowConfidence,"Delivery evidence is insufficient","warning","?")}${kpi("Committed effort",`${totalEffort} d`,`Across the visible customer portfolio`,"teal","∑")}</div>
      <div class="card flush"><div class="table-wrap"><table><thead><tr><th>Date</th><th>Customer / Outcome</th><th>Effort</th><th>Status</th><th>Confidence</th><th>Risk</th><th>Dependencies</th><th>Owner</th><th>Communication</th><th>Actions</th></tr></thead><tbody>${[...state.commitments].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<tr><td class="nowrap">${fmtDate(x.date)}${isPast(x.date)&&x.status!=="Delivered"?`<div class="cell-sub text-danger">Past due</div>`:""}</td><td><div class="cell-title">${esc(x.customer)}</div><div class="cell-sub">${esc(x.feature)}</div></td><td class="numeric">${x.effort||"—"} d</td><td>${badge(x.status)}</td><td>${badge(`${x.confidence} confidence`)}</td><td>${badge(`${x.risk} risk`)}</td><td>${esc(x.dependencies||"—")}</td><td>${esc(x.owner)}</td><td>${fmtShortDate(x.lastCommunicated)}</td><td><div class="actions"><button class="btn btn-sm" data-action="edit" data-entity="commitments" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="commitments" data-id="${x.id}">×</button></div></td></tr>`).join("")}</tbody></table></div></div>`;
  }

  function renderRaid() {
    const tabs=[['risks','Risks'],['issues','Issues'],['assumptions','Assumptions'],['dependencies','Dependencies']];
    const entity=ui.raidTab;
    const stats={risks:state.risks.filter(x=>x.status==='Open').length,issues:state.issues.filter(x=>!['Resolved','Closed'].includes(x.status)).length,assumptions:state.assumptions.filter(x=>x.status==='At Risk').length,dependencies:state.dependencies.filter(x=>['At Risk','Blocked'].includes(x.status)).length};
    return `${pageHead("RAID Register", "Connected risks, assumptions, issues and dependencies with owners, dates, evidence and escalation.", `<button class="btn btn-primary" data-action="add" data-entity="${entity}">＋ New ${entity.slice(0,-1)}</button>`)}
      <div class="grid grid-4 mb-16">${kpi("Open risks",stats.risks,`${state.risks.filter(x=>riskScore(x)>=20).length} severe`,"danger","△")}${kpi("Active issues",stats.issues,"Delivery blockers and incidents","warning","!")}${kpi("At-risk assumptions",stats.assumptions,"Validate before next commitment","purple","?")}${kpi("Dependency exceptions",stats.dependencies,"External or cross-team blockers","accent","↔")}</div>
      <div class="card flush"><div class="tabs">${tabs.map(([id,label])=>`<button class="tab ${entity===id?'active':''}" data-raid-tab="${id}">${label} <span class="badge badge-neutral">${state[id].length}</span></button>`).join("")}</div>${renderRaidTable(entity)}</div>`;
  }

  function renderRaidTable(entity) {
    if(entity==='risks') return `<div class="table-wrap"><table><thead><tr><th>Risk</th><th>Score</th><th>Owner</th><th>Mitigation</th><th>Review</th><th>Status</th><th>Trend</th><th>Actions</th></tr></thead><tbody>${state.risks.sort((a,b)=>riskScore(b)-riskScore(a)).map(x=>`<tr><td><div class="cell-title">${esc(x.title)}</div><div class="cell-sub">${esc(x.category)} · linked to ${esc(x.linkedTo)}</div></td><td><span class="badge ${riskScore(x)>=20?'badge-red':riskScore(x)>=12?'badge-amber':'badge-green'}">${riskScore(x)}/25</span></td><td>${esc(x.owner)}</td><td>${esc(x.mitigation)}</td><td>${fmtShortDate(x.due)}</td><td>${badge(x.status)}</td><td>${badge(x.trend)}</td><td><div class="actions"><button class="btn btn-sm" data-action="edit" data-entity="risks" data-id="${x.id}">Edit</button><button class="btn btn-sm" data-action="toggle-risk" data-id="${x.id}">${x.status==='Closed'?'Reopen':'Close'}</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="risks" data-id="${x.id}">×</button></div></td></tr>`).join("")}</tbody></table></div>`;
    if(entity==='issues') return `<div class="table-wrap"><table><thead><tr><th>Issue</th><th>Severity</th><th>Owner</th><th>Opened</th><th>Due</th><th>Status</th><th>Resolution</th><th>Actions</th></tr></thead><tbody>${state.issues.map(x=>`<tr><td><div class="cell-title">${esc(x.title)}</div><div class="cell-sub">${esc(x.linkedTo)}</div></td><td>${badge(x.severity)}</td><td>${esc(x.owner)}</td><td>${fmtShortDate(x.opened)}</td><td>${fmtShortDate(x.due)}</td><td>${badge(x.status)}</td><td>${esc(x.resolution||'—')}</td><td><div class="actions"><button class="btn btn-sm" data-action="edit" data-entity="issues" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="issues" data-id="${x.id}">×</button></div></td></tr>`).join("")}</tbody></table></div>`;
    if(entity==='assumptions') return `<div class="table-wrap"><table><thead><tr><th>Assumption</th><th>Owner</th><th>Review date</th><th>Status</th><th>Linked record</th><th>Actions</th></tr></thead><tbody>${state.assumptions.map(x=>`<tr><td><div class="cell-title">${esc(x.statement)}</div></td><td>${esc(x.owner)}</td><td>${fmtShortDate(x.reviewDate)}</td><td>${badge(x.status)}</td><td>${esc(x.linkedTo)}</td><td><div class="actions"><button class="btn btn-sm" data-action="edit" data-entity="assumptions" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="assumptions" data-id="${x.id}">×</button></div></td></tr>`).join("")}</tbody></table></div>`;
    return `<div class="table-wrap"><table><thead><tr><th>Dependency</th><th>Provider</th><th>Consumer</th><th>Needed by</th><th>Owner</th><th>Status</th><th>Impact</th><th>Actions</th></tr></thead><tbody>${state.dependencies.map(x=>`<tr><td><div class="cell-title">${esc(x.title)}</div></td><td>${esc(x.provider)}</td><td>${esc(x.consumer)}</td><td>${fmtShortDate(x.neededBy)}</td><td>${esc(x.owner)}</td><td>${badge(x.status)}</td><td>${esc(x.impact)}</td><td><div class="actions"><button class="btn btn-sm" data-action="edit" data-entity="dependencies" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="dependencies" data-id="${x.id}">×</button></div></td></tr>`).join("")}</tbody></table></div>`;
  }

  function renderDecisions() {
    const open=state.decisions.filter(x=>x.status==='Open');
    const overdue=open.filter(x=>isPast(x.due));
    const approved=state.decisions.filter(x=>x.status==='Approved').length;
    return `${pageHead("Decisions & Approvals", "Leadership decision queue with due dates, PMO recommendations, outcomes and audit history.", `<button class="btn btn-primary" data-action="add" data-entity="decisions">＋ New decision</button>`)}
      <div class="grid grid-4 mb-16">${kpi("Open decisions",open.length,`${overdue.length} overdue`,"accent","✓")}${kpi("Overdue",overdue.length,"Delivery impact is accumulating","danger","!")}${kpi("Approved",approved,"Recorded with decision history","teal","✓")}${kpi("Average age","4 d","From submission to decision","purple","◷")}</div>
      <div class="grid grid-2">${state.decisions.map(x=>`<div class="card"><div class="card-head"><div><h2>${esc(x.title)}</h2><p>${esc(x.id)} · Owner ${esc(x.owner)} · Due ${fmtDate(x.due)}</p></div>${badge(x.status)}</div><div class="card-body"><div class="notice ${x.status==='Open'&&isPast(x.due)?'warning':'info'}"><strong>Impact if delayed:</strong> ${esc(x.impact)}</div><div class="mt-16"><strong>PMO recommendation</strong><p class="muted">${esc(x.recommendation||'No recommendation recorded.')}</p></div>${x.decision?`<div class="notice success"><strong>Outcome:</strong> ${esc(x.decision)} ${x.decidedBy?`by ${esc(x.decidedBy)} on ${fmtDate(x.decidedDate)}`:''}</div>`:''}</div><div class="card-foot"><button class="btn btn-sm" data-action="edit" data-entity="decisions" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="decisions" data-id="${x.id}">Delete</button>${x.status==='Open'?`<button class="btn btn-sm btn-teal" data-action="decide" data-id="${x.id}" data-value="Approved">Approve</button><button class="btn btn-sm btn-danger" data-action="decide" data-id="${x.id}" data-value="Rejected">Reject</button>`:''}</div></div>`).join("")}</div>`;
  }

  function renderDisruptions() {
    const pending=state.disruptions.filter(x=>x.status==='Pending').length;
    const added=sum(state.disruptions,'effort');
    const avgImpact=Math.round(sum(state.disruptions,'capacityImpact')/state.disruptions.length);
    const sc=calculateScenario();
    return `${pageHead("Change & Disruption", "Quantify unplanned demand, expose displaced commitments and record the approved trade-off.", `<button class="btn btn-primary" data-action="add" data-entity="disruptions">＋ New change request</button>`)}
      <div class="grid grid-4 mb-16">${kpi("Change requests",state.disruptions.length,`${pending} awaiting decision`,"accent","↯")}${kpi("Unplanned effort",`${added} d`,`Added to protected releases`,"warning","＋")}${kpi("Average capacity impact",`${avgImpact}%`,`Across recorded disruptions`,"danger","∑")}${kpi("Deferred items",state.disruptions.filter(x=>x.deferred&&x.deferred!=='TBD').length,"Trade-offs explicitly recorded","teal","↔")}</div>
      <div class="scenario-layout mb-16">
        <div class="card"><div class="card-head"><div><h2>What-if scenario</h2><p>Assess a new urgent request before approving it</p></div></div><div class="card-body form-grid">
          <div class="form-field full"><label>Target release</label><select class="select" id="scenarioRelease">${state.releases.map(x=>`<option ${ui.scenario.release===x.version?'selected':''}>${x.version}</option>`).join('')}</select></div>
          <div class="form-field"><label>Additional effort (days)</label><input class="input" id="scenarioEffort" type="number" min="1" value="${ui.scenario.effort}"></div>
          <div class="form-field"><label>Priority</label><select class="select" id="scenarioPriority">${['Critical','High','Medium','Low'].map(x=>`<option ${ui.scenario.priority===x?'selected':''}>${x}</option>`).join('')}</select></div>
          <div class="form-field full"><label>Primary resource</label><select class="select" id="scenarioResource">${state.resources.map(x=>`<option value="${x.id}" ${ui.scenario.resource===x.id?'selected':''}>${esc(x.name)} · ${x.utilization}%</option>`).join('')}</select></div>
          <div class="form-field full"><button class="btn btn-primary" data-action="recalculate-scenario">Recalculate impact</button></div>
        </div></div>
        <div class="card scenario-result" id="scenarioResult">${renderScenarioResult(sc)}</div>
      </div>
      <div class="card flush"><div class="card-head"><div><h2>Disruption history</h2><p>Approved and pending additions to committed releases</p></div><button class="btn btn-sm" data-action="export-csv" data-entity="disruptions">Export</button></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Release</th><th>Unplanned request</th><th>Customer</th><th>Priority</th><th>Effort</th><th>Deferred scope</th><th>Impact</th><th>Decision</th><th>Actions</th></tr></thead><tbody>${state.disruptions.map(x=>`<tr><td>${fmtShortDate(x.date)}</td><td>${badge(x.release)}</td><td><div class="cell-title">${esc(x.request)}</div><div class="cell-sub">Requested by ${esc(x.requestedBy)}</div></td><td>${esc(x.customer)}</td><td>${badge(x.priority)}</td><td class="numeric">${x.effort} d</td><td>${esc(x.deferred||'TBD')}</td><td>${x.capacityImpact}%</td><td>${badge(x.status)}<div class="cell-sub">${esc(x.decisionBy)}</div></td><td><div class="actions"><button class="btn btn-sm" data-action="edit" data-entity="disruptions" data-id="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" data-action="delete" data-entity="disruptions" data-id="${x.id}">×</button></div></td></tr>`).join('')}</tbody></table></div></div>`;
  }

  function calculateScenario() {
    const release=state.releases.find(x=>x.version===ui.scenario.release) || state.releases[0];
    const resource=state.resources.find(x=>x.id===ui.scenario.resource) || state.resources[0];
    const effort=Number(ui.scenario.effort)||0;
    const releaseTasks=state.tasks.filter(x=>x.release===release.version&&x.progress<100);
    const remaining=sum(releaseTasks,x=>x.effort*(1-x.progress/100));
    const daysToRelease=Math.max(1,daysBetween(state.meta.snapshotDate,release.prod));
    const resourceFree=Math.max(0,(100-resource.utilization)/100 * resource.capacity * Math.max(1,daysToRelease/7));
    const deficit=Math.max(0,effort-resourceFree);
    const impact=Math.min(100,Math.round(effort/Math.max(1,remaining)*100));
    const candidates=releaseTasks.map(t=>({task:t,roadmap:state.roadmap.find(r=>r.id===t.workItemId)})).filter(x=>!x.roadmap||!['P0'].includes(x.roadmap.priority)).sort((a,b)=>(a.roadmap?.score||0)-(b.roadmap?.score||0));
    let covered=0; const defer=[];
    for(const c of candidates){ if(covered>=deficit) break; const rem=c.task.effort*(1-c.task.progress/100); covered+=rem; defer.push(c.task); }
    return {release,resource,effort,remaining,resourceFree,deficit,impact,defer};
  }

  function renderScenarioResult(sc) {
    const safe=sc.deficit<=0;
    return `<div class="card-head"><div><h2>Impact assessment</h2><p>${esc(sc.release.version)} · ${esc(sc.resource.name)}</p></div>${badge(safe?'Capacity available':'Trade-off required')}</div><div class="card-body"><div class="impact-meter"><div class="impact-box"><span>Release remaining effort</span><strong>${Math.round(sc.remaining)} d</strong></div><div class="impact-box"><span>Resource free capacity</span><strong>${sc.resourceFree.toFixed(1)} d</strong></div><div class="impact-box"><span>New capacity deficit</span><strong class="${sc.deficit>0?'text-danger':'text-success'}">${sc.deficit.toFixed(1)} d</strong></div></div><div class="recommendation"><strong>${safe?'Recommendation: approve within current capacity':'Recommendation: require a portfolio trade-off'}</strong><div>${safe?'The selected resource has enough modeled free capacity before production.':'The request would consume '+sc.impact+'% of the remaining release effort and exceed the selected resource’s available capacity.'}</div></div><div class="mt-16"><strong>Suggested deferrals</strong>${sc.defer.length?`<ul>${sc.defer.map(x=>`<li>${esc(x.externalId)} — ${esc(x.title)} (${Math.round(x.effort*(1-x.progress/100))} d remaining)</li>`).join('')}</ul>`:`<p class="muted">No lower-priority assignment is available. Add capacity, split the scope or move the production date.</p>`}</div></div><div class="card-foot"><button class="btn" data-action="save-scenario">Save as pending change</button><button class="btn btn-teal" data-action="approve-scenario" ${!safe&&sc.defer.length===0?'disabled':''}>Approve trade-off</button></div>`;
  }

  function renderReports() {
    const reports=[
      ["Project register and health","Project charters, owners, schedules, budgets, progress and linked governance","projects"],
      ["Executive portfolio snapshot","Leadership KPIs, demand, capacity, commitments and decisions","dashboard"],
      ["Customer notes and discussion trail","Original notes, comments, roadmap movement and source traceability","customerNotes"],
      ["Demand and roadmap report","Priorities, readiness, planning status and customer commitments","roadmap"],
      ["Delivery and baseline variance","Assignment dates, progress, slips and release alignment","tasks"],
      ["Resource capacity plan","Utilization, availability, leave and weekly heat map","resources"],
      ["Release readiness pack","Milestones, scope, gates, late tasks and approvals","releases"],
      ["Commitment and customer risk","Promises, confidence, communication and customer heat map","commitments"],
      ["RAID and decision register","Open governance items and overdue approvals","risks"],
      ["Change and disruption log","Unplanned demand, deferrals and capacity impact","disruptions"]
    ];
    return `${pageHead("Reports & Exports", "Generate portfolio snapshots and export operational data to Excel, CSV, JSON, print or PDF.", `<button class="btn btn-primary" data-action="export-xlsx">⇩ Download full PMO workbook</button>`)}
      <div class="notice info mb-16">Excel import and export uses a browser spreadsheet engine loaded on demand. JSON and CSV remain available without any external service.</div>
      <div class="grid grid-3 mb-16">${reports.map(([name,desc,entity])=>`<div class="card"><div class="card-body"><div class="kpi-icon" style="background:var(--accent-soft);color:var(--accent)">▥</div><h3>${name}</h3><p class="muted">${desc}</p></div><div class="card-foot"><button class="btn btn-sm" data-action="export-csv" data-entity="${entity}">CSV</button><button class="btn btn-sm" data-action="export-entity-xlsx" data-entity="${entity}">Excel</button><button class="btn btn-sm" data-action="print">Print / PDF</button></div></div>`).join('')}</div>
      <div class="grid grid-main">
        <div class="card"><div class="card-head"><div><h2>Portfolio snapshot</h2><p>Source workbook benchmark included with the prototype</p></div><button class="btn btn-sm" data-action="export-json">Backup JSON</button></div><div class="card-body grid grid-3">${Object.entries(state.meta.sourceSummary).map(([k,v])=>`<div class="impact-box"><span>${labelize(k)}</span><strong>${typeof v==='number'?v.toLocaleString():esc(v)}</strong></div>`).join('')}</div></div>
        <div class="card"><div class="card-head"><div><h2>Scheduled reporting</h2><p>Prototype representation of recurring delivery</p></div></div><div class="card-body"><div class="switch-row"><div class="switch-copy"><strong>Monday executive brief</strong><small>Portfolio changes and decisions</small></div><div class="switch on" data-action="toggle-switch"></div></div><div class="switch-row"><div class="switch-copy"><strong>Daily commitment exceptions</strong><small>Only changes requiring action</small></div><div class="switch on" data-action="toggle-switch"></div></div><div class="switch-row"><div class="switch-copy"><strong>Release readiness pack</strong><small>Two business days before QA sign-off</small></div><div class="switch" data-action="toggle-switch"></div></div></div></div>
      </div>`;
  }

  function renderAdmin() {
    const tabs=[['setup','PMO Setup'],['masters','Master Data'],['integrations','Integrations'],['security','Security & Roles'],['data','Data Management']];
    const t=ui.adminTab;
    return `${pageHead("Administration", "Configure PMO standards, calendars, master data, integrations, permissions and storage behaviour.", `<button class="btn" data-action="save-admin">Save configuration</button>`)}
      <div class="card flush"><div class="tabs">${tabs.map(([id,label])=>`<button class="tab ${t===id?'active':''}" data-admin-tab="${id}">${label}</button>`).join('')}</div><div class="card-body">${renderAdminTab(t)}</div></div>`;
  }

  function renderAdminTab(t) {
    if(t==='setup') return `<div class="grid grid-2"><div><h3>Portfolio standards</h3><div class="form-grid"><div class="form-field full"><label>Organisation</label><input class="input admin-setting" data-key="organization" value="${esc(state.meta.organization)}"></div><div class="form-field full"><label>Workspace</label><input class="input admin-setting" data-key="workspace" value="${esc(state.meta.workspace)}"></div><div class="form-field"><label>Workdays per week</label><input class="input admin-setting" data-key="settings.workDaysPerWeek" type="number" value="${state.meta.settings.workDaysPerWeek}"></div><div class="form-field"><label>Delivery capacity days / week</label><input class="input admin-setting" data-key="settings.capacityDaysPerWeek" type="number" step="0.5" value="${state.meta.settings.capacityDaysPerWeek}"></div></div></div><div><h3>Governance automation</h3>${settingSwitch('Lock approved baselines','Prevent silent changes to original dates','baselineLocked',state.meta.settings.baselineLocked)}${settingSwitch('Auto-create risk from rule exceptions','P0 without owner, estimate or capacity','autoCreateRisk',state.meta.settings.autoCreateRisk)}${settingSwitch('Prevent allocation above 100%','Require manager override to overbook','preventOverAllocation',state.meta.settings.preventOverAllocation)}</div></div>`;
    if(t==='masters') return `<div class="grid grid-3"><div><h3>Squads</h3>${[...new Set(state.resources.map(x=>x.squad))].map(x=>`<div class="split-stat"><span>${esc(x)}</span><strong>${state.resources.filter(r=>r.squad===x).length}</strong></div>`).join('')}</div><div><h3>Priorities</h3>${['P0 · Critical','P1 · High','P2 · Medium','P3 · Low'].map(x=>`<div class="split-stat"><span>${x}</span><span class="rag ${x.startsWith('P0')?'Red':x.startsWith('P1')?'Amber':'Green'}"></span></div>`).join('')}</div><div><h3>Customers</h3>${state.customers.map(x=>`<div class="split-stat"><span>${esc(x.name)}</span><span class="rag ${x.risk}"></span></div>`).join('')}</div></div>`;
    if(t==='integrations') return `<div class="grid grid-3">${[
      ['Microsoft Entra ID','Single sign-on and directory sync','Connected','badge-green'],['SharePoint / OneDrive','Customer-owned PMO data storage','Configured','badge-green'],['Microsoft Teams','Approvals and portfolio notifications','Available','badge-blue'],['Azure DevOps','Requirements and work-item synchronization','Connected','badge-green'],['Jira Cloud','Issue and delivery synchronization','Not connected','badge-neutral'],['Power BI','Portfolio semantic model and data feed','Available','badge-blue']
    ].map(([n,d,s,c])=>`<div class="card"><div class="card-body"><h3>${n}</h3><p class="muted">${d}</p><span class="badge ${c}">${s}</span></div><div class="card-foot"><button class="btn btn-sm" data-action="integration-demo">Configure</button></div></div>`).join('')}</div>`;
    if(t==='security') return `<div class="grid grid-main"><div class="card flush"><div class="table-wrap"><table><thead><tr><th>Role</th><th>Portfolio</th><th>Demand</th><th>Delivery</th><th>Approvals</th><th>Admin</th></tr></thead><tbody>${[['Subscription Owner','Full','Full','Full','Full','Full'],['PMO Administrator','Full','Create notes','Full','Full','Full'],['Product Owner','Assigned','Create + move','Full','Recommend','No'],['Business Analyst','Assigned','Create + move','Update','Recommend','No'],['Portfolio Manager','Full','Create notes','Full','Approve','View'],['Project Manager','Assigned','Create notes','Full','Recommend','No'],['Team Member','Assigned','View','Update own','No','No'],['Executive Viewer','All','View','View','Approve','No'],['Customer Viewer','Own','View own','Milestones','No','No']].map(r=>`<tr>${r.map((c,i)=>`<td>${i?badge(c):`<strong>${c}</strong>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div><div class="card"><div class="card-head"><div><h2>Security controls</h2></div></div><div class="card-body">${settingSwitch('Audit all changes','Maintain immutable change history','audit',true)}${settingSwitch('Require SSO','Disable local passwords','sso',false)}${settingSwitch('Customer data isolation','Workspace and portfolio boundaries','isolation',true)}${settingSwitch('Export permissions','Limit data downloads by role','exportSecurity',true)}</div></div></div>`;
    return `<div class="grid grid-2"><div><h3>Import and backup</h3><p class="muted">Load the original PMO workbook, a CSV extract or a previous JSON backup. Known workbook sheets are mapped automatically.</p><div class="page-actions" style="justify-content:flex-start"><button class="btn btn-primary" data-action="open-import">⇧ Import file</button><button class="btn" data-action="export-xlsx">⇩ Export Excel</button><button class="btn" data-action="export-json">⇩ Backup JSON</button></div><div class="notice warning mt-16">The prototype stores working data in your browser using localStorage. Production deployment should use customer-controlled SharePoint, OneDrive or an approved database.</div></div><div><h3>Data controls</h3>${settingSwitch('Preserve sample source metrics','Retain workbook benchmark cards','sourceMetrics',true)}<div class="switch-row"><div class="switch-copy"><strong>Reset prototype</strong><small>Restore all sample records and preferences</small></div><button class="btn btn-danger btn-sm" data-action="reset-data">Reset</button></div></div></div>`;
  }

  function settingSwitch(title,sub,key,on){return `<div class="switch-row"><div class="switch-copy"><strong>${title}</strong><small>${sub}</small></div><div class="switch ${on?'on':''}" data-action="setting-switch" data-key="${key}"></div></div>`;}

  function renderSubscription() {
    const plan=state.plans.find(x=>x.id===state.subscription.planId);
    const seatsPct=pct(state.subscription.seatsUsed,state.subscription.seatsIncluded);
    return `${pageHead("Subscription Plans", "Plan packaging for individual teams, advanced PMOs, Microsoft 365 organisations and enterprise portfolios.", `<div class="segmented"><button data-billing="monthly" class="${ui.billing==='monthly'?'active':''}">Monthly</button><button data-billing="annual" class="${ui.billing==='annual'?'active':''}">Annual · save 17%</button></div>`)}
      <div class="card mb-16"><div class="card-body grid grid-3"><div><span class="badge badge-blue">${esc(state.subscription.status)}</span><h2 style="margin-bottom:3px">Current plan: ${esc(plan.name)}</h2><p class="muted">Trial ends ${fmtDate(state.subscription.trialEnds)}. Prototype billing does not process a payment.</p></div><div><div class="util-row"><span>Seats used</span><strong>${state.subscription.seatsUsed} / ${state.subscription.seatsIncluded}</strong></div><div class="progress ${seatsPct>90?'danger':seatsPct>75?'warning':'success'}"><span style="width:${seatsPct}%"></span></div></div><div class="page-actions"><button class="btn" data-action="manage-billing">Manage billing</button><button class="btn btn-primary" data-action="choose-plan" data-id="m365">Upgrade plan</button></div></div></div>
      <div class="plan-grid">${state.plans.map(p=>`<div class="plan-card ${p.featured?'featured':''}">${p.featured?`<span class="popular">Most popular</span>`:''}<div class="plan-name">${esc(p.name)}</div><div class="plan-price">${p.monthly===null?'Custom':`$${ui.billing==='annual'?Math.round(p.annual/12):p.monthly}`} ${p.monthly===null?'':`<small>/ user / month</small>`}</div><p>${esc(p.description)}</p><div class="split-stat"><span>Users</span><strong>${p.users}</strong></div><div class="split-stat"><span>Projects</span><strong>${p.projects}</strong></div><ul class="plan-features">${p.features.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><button class="btn ${state.subscription.planId===p.id?'':'btn-primary'}" data-action="choose-plan" data-id="${p.id}">${state.subscription.planId===p.id?'Current plan':p.id==='enterprise'?'Contact sales':'Select plan'}</button></div>`).join('')}</div>`;
  }

  function filterSelect(view,key,placeholder,values,current) {
    return `<select class="select" data-filter-view="${view}" data-filter-key="${key}"><option value="">${placeholder}</option>${values.filter(Boolean).map(v=>{let value=v,text=v;if(String(v).includes('|'))[value,text]=String(v).split('|');return `<option value="${esc(value)}" ${current===value?'selected':''}>${esc(text)}</option>`;}).join('')}</select>`;
  }

  function matches(obj, term, keys) {
    if(!term) return true;
    const q=term.toLowerCase();
    return keys.some(k=>String(obj[k]??'').toLowerCase().includes(q));
  }

  function bestEstimate(x) { return [x.estimateL2,x.estimateL1,x.estimateL0].find(v=>Number(v)>0) || 0; }

  function inferredTaskStatus(x) {
    if(Number(x.progress)>=100) return "Completed";
    if(x.status==="On Hold"||x.status==="Deferred") return x.status;
    if(isPast(x.end)) return "Overdue";
    if(x.status==="At Risk") return "At Risk";
    if(Number(x.progress)>0) return "In Progress";
    if(x.start && new Date(`${x.start}T00:00:00`)>snapshotToday()) return "Not Started";
    return x.status || "Not Started";
  }

  function gateLabel(key){ return ({scope:'Scope locked',dev:'Development',qa:'QA sign-off',security:'Security',releaseNotes:'Release notes',approval:'Go-live approval'})[key]||labelize(key); }
  function labelize(key){ return String(key).replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()); }

  function weekUtilization(resource, weekDate) {
    const ws=new Date(weekDate); const we=new Date(weekDate); we.setDate(we.getDate()+6);
    return Math.round(sum(state.tasks.filter(t=>t.resourceId===resource.id&&new Date(`${t.start}T12:00:00`)<=we&&new Date(`${t.end}T12:00:00`)>=ws&&t.progress<100),'allocation'));
  }
  function hasLeave(resource, weekDate){const ws=new Date(weekDate);const we=new Date(weekDate);we.setDate(we.getDate()+6);return state.leave.some(l=>l.resourceId===resource.id&&new Date(`${l.start}T12:00:00`)<=we&&new Date(`${l.end}T12:00:00`)>=ws&&l.status==='Approved');}

  function bindViewInputs() {
    $$('[data-table-search]').forEach(el=>el.addEventListener('input',e=>{ui.tableSearch=e.target.value;debouncedRender();}));
    $$('[data-filter-view]').forEach(el=>el.addEventListener('change',e=>{const v=e.target.dataset.filterView,k=e.target.dataset.filterKey;ui.filters[v]=ui.filters[v]||{};ui.filters[v][k]=e.target.value;render();}));
    $$('[data-note-select]').forEach(el=>el.addEventListener('change',e=>{if(e.target.checked)ui.selectedNotes.add(e.target.dataset.noteSelect);else ui.selectedNotes.delete(e.target.dataset.noteSelect);render();}));
    $('[data-note-select-all]')?.addEventListener('change',e=>{const visible=$$('[data-note-select]:not(:disabled)').map(x=>x.dataset.noteSelect);visible.forEach(id=>e.target.checked?ui.selectedNotes.add(id):ui.selectedNotes.delete(id));render();});
    $('#scenarioRelease')?.addEventListener('change',e=>{ui.scenario.release=e.target.value;updateScenario();});
    $('#scenarioEffort')?.addEventListener('input',e=>{ui.scenario.effort=e.target.value;updateScenario();});
    $('#scenarioPriority')?.addEventListener('change',e=>{ui.scenario.priority=e.target.value;updateScenario();});
    $('#scenarioResource')?.addEventListener('change',e=>{ui.scenario.resource=e.target.value;updateScenario();});
  }

  let renderTimer;
  function debouncedRender(){clearTimeout(renderTimer);renderTimer=setTimeout(render,180);}
  function updateScenario(){const target=$('#scenarioResult');if(target)target.innerHTML=renderScenarioResult(calculateScenario());}

  function openForm(entity,id=null,defaults={}) {
    const config=FORM_CONFIG[entity]; if(!config) return;
    const item=id?state[entity].find(x=>x.id===id):defaults;
    $('#modalTitle').textContent=`${id?'Edit':'New'} ${config.title}`;
    $('#modalBody').innerHTML=`<form id="entityForm" class="form-grid" data-entity="${entity}" data-id="${id||''}">${config.fields.map(fieldHtml.bind(null,item)).join('')}</form>`;
    $('#modalFoot').innerHTML=`<button class="btn" data-action="close-modal">Cancel</button><button class="btn btn-primary" data-action="save-form">${id?'Save changes':'Create record'}</button>`;
    modal.classList.add('open');
  }

  function fieldHtml(item, field) {
    let [key,label,type,values,span]=field; const raw=item[key]??''; const cls=span==='full'?'form-field full':'form-field';
    if(typeof values==='function') values=values();
    if(type==='select') {
      const opts=(values||[]).map(v=>{let value=v,text=v;if(String(v).includes('|')){[value,text]=String(v).split('|');}return `<option value="${esc(value)}" ${String(raw)===String(value)?'selected':''}>${esc(text)}</option>`}).join('');
      return `<div class="${cls}"><label>${label}</label><select class="select" name="${key}"><option value="">Select...</option>${opts}</select></div>`;
    }
    if(type==='textarea') return `<div class="${cls}"><label>${label}</label><textarea class="textarea" name="${key}">${esc(Array.isArray(raw)?raw.join(', '):raw)}</textarea></div>`;
    return `<div class="${cls}"><label>${label}</label><input class="input" name="${key}" type="${type}" ${type==='number'?'step="0.1"':''} value="${esc(Array.isArray(raw)?raw.join(', '):raw)}"></div>`;
  }

  function saveForm() {
    const form=$('#entityForm'); if(!form) return;
    const entity=form.dataset.entity, id=form.dataset.id; const config=FORM_CONFIG[entity];
    const data={}; new FormData(form).forEach((v,k)=>data[k]=v);
    config.fields.forEach(([key,,type])=>{ if(type==='number') data[key]=data[key]===''?null:Number(data[key]); });
    if(entity==='resources') data.skills=String(data.skills||'').split(',').map(x=>x.trim()).filter(Boolean);
    if(entity==='customerNotes') {
      data.tags=String(data.tags||'').split(',').map(x=>x.trim()).filter(Boolean);
      const customer=state.customers.find(x=>x.id===data.customerId); data.customer=customer?.name||data.customer||'';
    }
    if(entity==='releases') {data.scope=String(data.scope||'').split(',').map(x=>x.trim()).filter(Boolean);data.customers=String(data.customers||'').split(',').map(x=>x.trim()).filter(Boolean);}
    if(entity==='tasks' && data.resourceId){const r=state.resources.find(x=>x.id===data.resourceId);if(r){data.resource=r.name;data.squad=data.squad||r.squad;}}
    if(entity==='leave' && data.resourceId){const r=state.resources.find(x=>x.id===data.resourceId);if(r)data.resource=r.name;}
    if(id) Object.assign(state[entity].find(x=>x.id===id),data);
    else {
      data.id=nextId(entity,config.prefix);
      if(entity==='projects'){data.code=data.code||data.id;data.progress=data.progress||0;data.status=data.status||'Planned';data.rag=data.rag||'Green';data.priority=data.priority||'P2';}
      if(entity==='roadmap'){data.changeCount=0;data.deliveryStatus=data.deliveryStatus||'Backlog';data.score=data.score||50;}
      if(entity==='customerNotes'){data.createdBy=state.meta.currentUser;data.createdRole=state.meta.currentRole;data.createdDate=state.meta.snapshotDate;data.comments=[];data.roadmapId='';data.movedDate='';data.movedBy='';data.movedByRole='';data.status=data.status||'Open';}
      if(entity==='tasks'){data.progress=data.progress||0;data.baselineStart=data.baselineStart||data.start;data.baselineEnd=data.baselineEnd||data.end;}
      if(entity==='releases') data.gates={scope:false,dev:false,qa:false,security:false,releaseNotes:false,approval:false};
      state[entity].push(data);
    }
    addAudit(id?'Updated record':'Created record',id||data.id,`${config.title} ${id?'updated':'created'}`);
    saveState(`${config.title} saved`); closeModal(); render();
  }

  function deleteEntity(entity,id) {
    const item=state[entity]?.find(x=>x.id===id); if(!item) return;
    if(entity==='projects') {
      const linked=["roadmap","tasks","commitments","risks","issues","assumptions","dependencies","decisions","disruptions"];
      const counts=linked.map(k=>[k,state[k].filter(x=>x.projectId===id).length]).filter(x=>x[1]);
      const total=sum(counts,x=>x[1]);
      if(!confirm(`Delete project ${item.code||id} and ${total} linked records? This cannot be undone in the prototype.`)) return;
      linked.forEach(k=>state[k]=state[k].filter(x=>x.projectId!==id));
      state.projects=state.projects.filter(x=>x.id!==id);
      if(ui.selectedProjectId===id) ui.selectedProjectId='';
      addAudit('Deleted project',id,`${item.name}; ${total} linked records removed`);saveState('Project and linked records deleted');render();return;
    }
    const warning=entity==='customerNotes'&&item.roadmapId?`Delete ${id}? Its independent roadmap copy ${item.roadmapId} will remain.`:`Delete ${id}? This cannot be undone in the prototype.`;
    if(!confirm(warning)) return;
    state[entity]=state[entity].filter(x=>x.id!==id); addAudit('Deleted record',id,entity); saveState('Record deleted'); render();
  }

  function closeModal(){modal.classList.remove('open');}
  function addAudit(action,object,detail){state.audit.unshift({id:`AUD-${String(state.audit.length+1).padStart(3,'0')}`,time:new Date().toISOString(),user:'Ananth',action,object,detail});}

  function toast(message,type='info',detail='') {
    const el=document.createElement('div');el.className=`toast ${type}`;el.innerHTML=`<strong>${esc(message)}</strong>${detail?`<small>${esc(detail)}</small>`:''}`;$('#toastStack').appendChild(el);setTimeout(()=>el.remove(),3600);
  }

  function openNotifications(){
    const exceptions=[...state.commitments.filter(x=>x.risk==='High').map(x=>({title:`${x.customer}: ${x.feature}`,sub:`Commitment ${fmtDate(x.date)} · ${x.confidence} confidence`})),...state.decisions.filter(x=>x.status==='Open').map(x=>({title:x.title,sub:`Decision due ${fmtDate(x.due)}`}))];
    $('#modalTitle').textContent='Portfolio notifications';$('#modalBody').innerHTML=`<div class="timeline">${exceptions.map(x=>`<div class="timeline-item"><strong>${esc(x.title)}</strong><small>${x.sub}</small></div>`).join('')}</div>`;$('#modalFoot').innerHTML=`<button class="btn btn-primary" data-action="close-modal">Done</button>`;modal.classList.add('open');
  }

  function updateScenarioFromDom(){ui.scenario.release=$('#scenarioRelease')?.value||ui.scenario.release;ui.scenario.effort=Number($('#scenarioEffort')?.value)||ui.scenario.effort;ui.scenario.priority=$('#scenarioPriority')?.value||ui.scenario.priority;ui.scenario.resource=$('#scenarioResource')?.value||ui.scenario.resource;updateScenario();}

  function saveScenario(status='Pending') {
    updateScenarioFromDom(); const sc=calculateScenario();
    const obj={id:nextId('disruptions','CHG'),date:state.meta.snapshotDate,release:sc.release.version,request:`Scenario: ${ui.scenario.priority} unplanned request`,requestedBy:'Prototype user',customer:sc.release.customers?.[0]||'Internal Product',priority:ui.scenario.priority,deferred:sc.defer.map(x=>x.externalId).join(', ')||'Additional capacity required',effort:sc.effort,capacityImpact:sc.impact,decisionBy:status==='Approved'?'Portfolio Manager':'Leadership',status,rationale:status==='Approved'?'Approved using modeled trade-off':'Awaiting portfolio decision'};
    state.disruptions.push(obj);addAudit(`${status} scenario`,obj.id,`${sc.release.version} +${sc.effort} days`);saveState(`Scenario saved as ${status.toLowerCase()}`);render();
  }

  async function loadSheetJS(){
    if(window.XLSX) return window.XLSX;
    return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=XLSX_CDN;s.onload=()=>resolve(window.XLSX);s.onerror=()=>reject(new Error('Spreadsheet library could not be loaded'));document.head.appendChild(s);});
  }

  async function importFile(file) {
    try {
      if(file.name.toLowerCase().endsWith('.json')) {const json=JSON.parse(await file.text());state=mergeImportedState(json);saveState('JSON backup imported');render();return;}
      if(file.name.toLowerCase().endsWith('.csv')) {importCsv(await file.text(), currentEntity());saveState('CSV imported into current module');render();return;}
      const XLSX=await loadSheetJS(); const data=await file.arrayBuffer(); const wb=XLSX.read(data,{type:'array',cellDates:true}); const result=mapWorkbook(wb,XLSX); const summary=[];
      Object.entries(result).forEach(([entity,rows])=>{if(rows.length){state[entity]=rows;summary.push(`${rows.length} ${entity}`);}});
      saveState(`Workbook imported: ${summary.join(', ')||'no known sheets found'}`);render();
    } catch(e){console.error(e);toast('Import failed','error',e.message);}
  }

  function mergeImportedState(json){return json&&json.meta&&json.roadmap?json:{...state,...json};}

  function importCsv(text,entity){
    const rows=parseCsv(text);if(!rows.length)return;const headers=rows[0];const mapped=rows.slice(1).filter(r=>r.some(Boolean)).map((r,i)=>{const o={id:nextId(entity,FORM_CONFIG[entity]?.prefix||'REC')};headers.forEach((h,j)=>o[normalizeHeader(h)]=r[j]??'');return o;});state[entity]=[...state[entity],...mapped];
  }

  function parseCsv(text){let rows=[],row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&q&&n==='"'){cell+='"';i++;}else if(c==='"')q=!q;else if(c===','&&!q){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&n==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}else cell+=c;}if(cell||row.length){row.push(cell);rows.push(row);}return rows;}
  function normalizeHeader(h){return String(h).trim().replace(/[^a-zA-Z0-9]+(.)/g,(_,c)=>c?c.toUpperCase():'').replace(/^./,c=>c.toLowerCase());}

  function mapWorkbook(wb,XLSX){
    const out={}; const sheetRows=name=>{const ws=wb.Sheets[name];return ws?XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false,dateNF:'yyyy-mm-dd'}):[]};
    const table=(name,markers)=>{const rows=sheetRows(name);const idx=rows.findIndex(r=>markers.every(m=>r.some(c=>String(c).trim().toLowerCase()===m.toLowerCase())));if(idx<0)return[];const headers=rows[idx].map(String);return rows.slice(idx+1).filter(r=>r.some(c=>String(c).trim())).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]??''])));};
    const rr=table('Roadmap',['TFS#','Task Description']);if(rr.length)out.roadmap=rr.map((r,i)=>({id:`REQ-${r['TFS#']||i+1}`,externalId:String(r['TFS#']||''),received:dateOnly(r['Req Received  Date']),type:r['Type']||'Enhancement',title:r['Task Description'],customer:r['Customer']||'Unassigned',owner:r['Assigned to']||'',readiness:r['Requirmnt Available ?']==='Yes'?'Ready':r['Requirmnt Available ?']||'Intake',estimateL0:num(r['Level 0 Estimate']),estimateL1:num(r['Level 1 Estimate']),estimateL2:num(r['Level 2 Estimate']),planning:r['Planned/ Unplanned']||'Unplanned',iteration:r['Planned Iteration']||'TBD',deliveryStatus:r['Delivery Status']||'Backlog',priority:r['Priority']||'',commitment:dateOnly(r['Commitment']),revisedCommitment:dateOnly(r['Revised Commitment']),changeCount:num(r['Change Count'])||0,score:50,notes:r['Notes']||''}));
    const pp=table('Project Plan',['Task#','TASK','Resource']);if(pp.length)out.tasks=pp.filter(r=>r['TASK']).map((r,i)=>{let resource=state.resources.find(x=>x.name===r['Resource']);return{id:`TSK-${String(i+1).padStart(3,'0')}`,workItemId:`REQ-${r['Task#']}`,externalId:String(r['Task#']||''),type:r['Type']||'PBI',title:r['TASK'],resourceId:resource?.id||'',resource:r['Resource']||'Unassigned',squad:r['Squad']||'',allocation:Math.round(num(r['% Allocation'])*100)||num(r['% Allocation'])||100,release:r['Release']||'TBD',start:dateOnly(r['START']),end:dateOnly(r['END']),actual:dateOnly(r['Actual']),progress:Math.round(num(r['% DONE'])*100)||num(r['% DONE'])||0,effort:num(r['WORK DAYS'])||0,readiness:r['Req Available ?']||'NA',customer:r['Customer']||'Unassigned',commitment:dateOnly(r['Commitment']),status:r['Status']||'',baselineStart:dateOnly(r['START']),baselineEnd:dateOnly(r['END']),dependency:''}});
    const risks=table('Risk Register',['Risk','Impact','Owner']);if(risks.length)out.risks=risks.map((r,i)=>({id:`RSK-${String(i+1).padStart(3,'0')}`,category:'Portfolio',title:r.Risk,probability:4,impact:r.Impact==='High'?5:r.Impact==='Medium'?3:2,owner:r.Owner,mitigation:r.Mitigation,contingency:'',status:r.Status||'Open',due:'',evidence:r.Evidence||'',linkedTo:'Portfolio',trend:'Stable'}));
    const dec=table('Decisions Required',['Decision Needed','Owner','Due Date']);if(dec.length)out.decisions=dec.map((r,i)=>({id:`DEC-${String(i+1).padStart(3,'0')}`,title:r['Decision Needed'],owner:r.Owner,due:dateOnly(r['Due Date']),impact:r['Impact if Delayed'],status:r.Status||'Open',recommendation:'',decision:'',decidedBy:'',decidedDate:''}));
    const com=table('Commitment Tracker',['Commitment','Customer','Features']);if(com.length)out.commitments=com.map((r,i)=>({id:`COM-${String(i+1).padStart(3,'0')}`,date:dateOnly(r.Commitment),customer:r.Customer,feature:r.Features,effort:num(r['Effort (Days)']),status:r.Status||'Planned',confidence:r.Confidence||'Low',dependencies:r.Dependencies||'',risk:r.Risk||'Low',owner:'',lastCommunicated:''}));
    const rel=table('Release Calendar',['Release Version','Dev Cutoff','QA Signoff ETA']);if(rel.length)out.releases=rel.filter(r=>r['Release Version']).map((r,i)=>({id:`REL-${String(i+1).padStart(3,'0')}`,version:r['Release Version'],devCutoff:dateOnly(r['Dev Cutoff']),qaSignoff:dateOnly(r['QA Signoff ETA']),prod:dateOnly(r['Prod Deployment']),replannedQa:dateOnly(r['Replanned QA ETA']),replannedProd:dateOnly(r['Replanned Prod Deplloyment']),owner:'Release Office',status:'Planned',readiness:25,scope:String(r.Comments||'').split(/\n/).filter(Boolean),customers:r.Customer?[r.Customer]:[],gates:{scope:false,dev:false,qa:false,security:false,releaseNotes:false,approval:false}}));
    return out;
  }
  function dateOnly(v){if(!v)return'';if(v instanceof Date)return v.toISOString().slice(0,10);const s=String(v);const d=new Date(s);return Number.isNaN(d.getTime())?s.slice(0,10):d.toISOString().slice(0,10);}
  function num(v){const n=Number(String(v??'').replace(/[^0-9.-]/g,''));return Number.isFinite(n)?n:null;}

  function currentEntity(){return ({projects:'projects',demand:'roadmap',delivery:'tasks',capacity:'resources',releases:'releases',customers:'customers','customer-notes':'customerNotes',commitments:'commitments',raid:ui.raidTab,decisions:'decisions',disruptions:'disruptions'})[ui.view]||'roadmap';}

  function exportCsv(entity){
    const rows=entity==='dashboard'?[state.meta.sourceSummary]:state[entity];if(!Array.isArray(rows)||!rows.length){toast('Nothing to export','warning');return;}const keys=[...new Set(rows.flatMap(o=>Object.keys(o)))].filter(k=>!['gates'].includes(k));const csv=[keys.join(','),...rows.map(o=>keys.map(k=>csvCell(Array.isArray(o[k])?(o[k].some(v=>v&&typeof v==='object')?JSON.stringify(o[k]):o[k].join('; ')):typeof o[k]==='object'&&o[k]?JSON.stringify(o[k]):o[k])).join(','))].join('\n');download(new Blob([csv],{type:'text/csv;charset=utf-8'}),`${entity}-${state.meta.snapshotDate}.csv`);toast('CSV downloaded','success');
  }
  function csvCell(v){const s=String(v??'');return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}
  function exportJson(){download(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),`pmo-control-tower-backup-${state.meta.snapshotDate}.json`);toast('JSON backup downloaded','success');}

  async function exportXlsx(entity=null){
    try{const XLSX=await loadSheetJS();const wb=XLSX.utils.book_new();const entities=entity?[entity]:['projects','roadmap','tasks','resources','releases','commitments','customers','customerNotes','risks','issues','assumptions','dependencies','decisions','disruptions','leave','audit'];for(const e of entities){let rows=e==='dashboard'?[state.meta.sourceSummary]:state[e];if(!Array.isArray(rows))continue;const clean=rows.map(o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[labelize(k),Array.isArray(v)?(v.some(x=>x&&typeof x==='object')?JSON.stringify(v):v.join('; ')):typeof v==='object'&&v?JSON.stringify(v):v])));const ws=XLSX.utils.json_to_sheet(clean);XLSX.utils.book_append_sheet(wb,ws,labelize(e).slice(0,31));}XLSX.writeFile(wb,`PMO-Control-Tower-${entity||'Portfolio'}-${state.meta.snapshotDate}.xlsx`);toast('Excel workbook downloaded','success');}catch(e){console.error(e);toast('Excel export unavailable','error','Use CSV or JSON, or check internet access for the spreadsheet library.');}
  }

  function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},100);}

  function openCommandPalette(term=''){
    $('#commandPalette').classList.add('open');$('#commandInput').value=term;renderCommandResults(term);setTimeout(()=>$('#commandInput').focus(),0);
  }
  function closeCommandPalette(){$('#commandPalette').classList.remove('open');}
  function renderCommandResults(term){
    const q=term.toLowerCase();let results=[];NAV.flatMap(g=>g.items).forEach(([id,icon,label])=>{if(!q||label.toLowerCase().includes(q))results.push({title:label,sub:'Navigate',view:id,icon});});
    state.projects.forEach(x=>{if(q&&`${x.id} ${x.code} ${x.name} ${x.customer} ${x.owner}`.toLowerCase().includes(q))results.push({title:x.name,sub:`Project · ${x.code} · ${x.status}`,view:'projects',icon:'▣'});});
    state.customerNotes.forEach(x=>{if(q&&`${x.id} ${x.title} ${x.customer} ${x.details}`.toLowerCase().includes(q))results.push({title:x.title,sub:`Customer note · ${x.customer}`,view:'customer-notes',icon:'✎'});});
    state.roadmap.forEach(x=>{if(q&&`${x.id} ${x.title} ${x.customer}`.toLowerCase().includes(q))results.push({title:x.title,sub:`Demand · ${x.customer}`,view:'demand',icon:'◎'});});
    state.tasks.forEach(x=>{if(q&&`${x.externalId} ${x.title} ${x.resource}`.toLowerCase().includes(q))results.push({title:x.title,sub:`Assignment · ${x.resource}`,view:'delivery',icon:'▤'});});
    state.customers.forEach(x=>{if(q&&x.name.toLowerCase().includes(q))results.push({title:x.name,sub:'Customer portfolio',view:'customers',icon:'◇'});});
    $('#commandResults').innerHTML=results.slice(0,14).map(r=>`<div class="command-item" data-command-route="${r.view}"><b>${r.icon}</b><div><strong>${esc(r.title)}</strong><div class="cell-sub">${esc(r.sub)}</div></div><span>Open</span></div>`).join('')||`<div class="empty">No matching PMO records.</div>`;
  }

  document.addEventListener('click',e=>{
    const routeEl=e.target.closest('[data-route]');if(routeEl){route(routeEl.dataset.route);return;}
    const cmd=e.target.closest('[data-command-route]');if(cmd){closeCommandPalette();route(cmd.dataset.commandRoute);return;}
    const el=e.target.closest('[data-action]');if(!el)return;const action=el.dataset.action;
    if(action==='add')openForm(el.dataset.entity);
    else if(action==='add-linked')openForm(el.dataset.entity,null,{projectId:el.dataset.project,customer:state.projects.find(p=>p.id===el.dataset.project)?.customer||'',release:state.projects.find(p=>p.id===el.dataset.project)?.release||'TBD'});
    else if(action==='add-customer-note'){const c=state.customers.find(x=>x.id===el.dataset.customer);openForm('customerNotes',null,{customerId:c?.id||'',customer:c?.name||'',status:'Open',priority:'P2',owner:state.meta.currentUser});}
    else if(action==='customer-notes'){ui.noteFilterCustomer=el.dataset.id;route('customer-notes');}
    else if(action==='clear-note-customer'){ui.noteFilterCustomer='';render();}
    else if(action==='view-note')openCustomerNote(el.dataset.id);
    else if(action==='move-note-roadmap')moveCustomerNotesToRoadmap([el.dataset.id]);
    else if(action==='move-selected-notes')moveCustomerNotesToRoadmap([...ui.selectedNotes]);
    else if(action==='open-roadmap-copy'){closeModal();ui.view='demand';ui.tableSearch=el.dataset.id;try{history.pushState(null,'','#demand');}catch(_){location.hash='#demand';}render();}
    else if(action==='add-note-comment'){const n=state.customerNotes.find(x=>x.id===el.dataset.id);const text=$('#noteCommentText')?.value.trim();if(n&&text){n.comments=n.comments||[];n.comments.push({id:`CMT-${String(Date.now()).slice(-8)}`,author:state.meta.currentUser,role:state.meta.currentRole,date:new Date().toISOString(),text});addAudit('Added customer note comment',n.id,text.slice(0,90));saveState('Comment added');openCustomerNote(n.id);}else toast('Enter a comment first','warning');}
    else if(action==='delete-note-comment'){const n=state.customerNotes.find(x=>x.id===el.dataset.note);if(n&&confirm('Delete this comment?')){n.comments=(n.comments||[]).filter(c=>c.id!==el.dataset.comment);saveState('Comment deleted');openCustomerNote(n.id);}}
    else if(action==='view-project'){ui.selectedProjectId=el.dataset.id;state.meta.activeProjectId=el.dataset.id;saveState();render();window.scrollTo?.({top:0,behavior:'smooth'});}
    else if(action==='close-project'){ui.selectedProjectId='';render();}
    else if(action==='edit')openForm(el.dataset.entity,el.dataset.id);
    else if(action==='delete')deleteEntity(el.dataset.entity,el.dataset.id);
    else if(action==='close-modal')closeModal();
    else if(action==='save-form')saveForm();
    else if(action==='export-csv')exportCsv(el.dataset.entity);
    else if(action==='export-json')exportJson();
    else if(action==='export-xlsx')exportXlsx();
    else if(action==='export-entity-xlsx')exportXlsx(el.dataset.entity);
    else if(action==='print')window.print();
    else if(action==='open-import'){closeModal();$('#fileInput').click();}
    else if(action==='plan-demand'){const x=state.roadmap.find(r=>r.id===el.dataset.id);if(x){x.planning='Planned';x.deliveryStatus=x.deliveryStatus==='Backlog'?'Candidate':x.deliveryStatus;x.iteration=x.iteration==='TBD'?state.releases.find(r=>!isPast(r.prod))?.version||'TBD':x.iteration;addAudit('Planned demand',x.id,`Assigned to ${x.iteration}`);saveState('Demand moved to planned roadmap');render();}}
    else if(action==='toggle-gate'){const r=state.releases.find(x=>x.id===el.dataset.id);r.gates[el.dataset.gate]=!r.gates[el.dataset.gate];r.readiness=Math.round(Object.values(r.gates).filter(Boolean).length/Object.values(r.gates).length*100);addAudit('Changed release gate',r.id,`${el.dataset.gate}: ${r.gates[el.dataset.gate]}`);saveState();render();}
    else if(action==='toggle-risk'){const r=state.risks.find(x=>x.id===el.dataset.id);r.status=r.status==='Closed'?'Open':'Closed';saveState('Risk status updated');render();}
    else if(action==='decide'){const d=state.decisions.find(x=>x.id===el.dataset.id);d.status=el.dataset.value;d.decision=el.dataset.value;d.decidedBy='Ananth';d.decidedDate=state.meta.snapshotDate;addAudit(`${el.dataset.value} decision`,d.id,d.title);saveState(`Decision ${el.dataset.value.toLowerCase()}`);render();}
    else if(action==='recalculate-scenario')updateScenarioFromDom();
    else if(action==='save-scenario')saveScenario('Pending');
    else if(action==='approve-scenario')saveScenario('Approved');
    else if(action==='setting-switch'){el.classList.toggle('on');const key=el.dataset.key;if(key&&Object.prototype.hasOwnProperty.call(state.meta.settings,key)){state.meta.settings[key]=el.classList.contains('on');saveState();}toast('Setting updated','success');}
    else if(action==='toggle-switch'){el.classList.toggle('on');toast('Schedule preference updated','success');}
    else if(action==='integration-demo'){toast('Configuration panel represented in prototype','success');}
    else if(action==='reset-data'){if(confirm('Restore the original prototype sample data?')){state=deepClone(window.PMO_SAMPLE_DATA);saveState('Prototype reset');render();}}
    else if(action==='save-admin'){ $$('.admin-setting').forEach(i=>setNested(state.meta,i.dataset.key,i.type==='number'?Number(i.value):i.value));saveState('Administration settings saved');render();}
    else if(action==='choose-plan'){const p=state.plans.find(x=>x.id===el.dataset.id);if(p?.id==='enterprise'){toast('Enterprise enquiry prepared','success','Connect this button to your sales form.');}else if(p){state.subscription.planId=p.id;state.subscription.seatsIncluded=typeof p.users==='number'?p.users:100;saveState(`${p.name} selected`);render();}}
    else if(action==='manage-billing')toast('Billing portal placeholder','info','Connect Stripe, Chargebee or your preferred billing provider.');
  });

  document.addEventListener('click',e=>{
    const m=e.target.closest('[data-delivery-mode]');if(m){ui.deliveryMode=m.dataset.deliveryMode;render();}
    const r=e.target.closest('[data-raid-tab]');if(r){ui.raidTab=r.dataset.raidTab;render();}
    const a=e.target.closest('[data-admin-tab]');if(a){ui.adminTab=a.dataset.adminTab;render();}
    const b=e.target.closest('[data-billing]');if(b){ui.billing=b.dataset.billing;render();}
  });

  function setNested(obj,path,value){const parts=path.split('.');let cur=obj;while(parts.length>1){const k=parts.shift();cur[k]=cur[k]||{};cur=cur[k];}cur[parts[0]]=value;}

  window.addEventListener('hashchange',()=>{const next=getRoute();if(next!==ui.view){ui.view=next;ui.tableSearch='';render();}});
  window.addEventListener('popstate',()=>{const next=getRoute();if(next!==ui.view){ui.view=next;ui.tableSearch='';render();}});
  const roleSelector=$('#roleSelector');
  if(roleSelector){roleSelector.value=state.meta.currentRole;roleSelector.addEventListener('change',e=>{state.meta.currentRole=e.target.value;saveState(`Role switched to ${e.target.value}`);render();});}
  $('#mobileMenu').addEventListener('click',()=>document.body.classList.toggle('sidebar-open'));
  $('#themeToggle').addEventListener('click',()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(next);});
  $('#notificationButton').addEventListener('click',openNotifications);
  $('#importButton').addEventListener('click',()=>$('#fileInput').click());
  $('#fileInput').addEventListener('change',e=>{const f=e.target.files[0];if(f)importFile(f);e.target.value='';});
  $('#modalClose').addEventListener('click',closeModal);
  modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
  $('#globalSearch').addEventListener('focus',e=>openCommandPalette(e.target.value));
  $('#globalSearch').addEventListener('input',e=>openCommandPalette(e.target.value));
  $('#commandInput').addEventListener('input',e=>renderCommandResults(e.target.value));
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCommandPalette();}
    if(e.key==='Escape'){closeCommandPalette();closeModal();}
  });
  document.addEventListener('click',e=>{if(!e.target.closest('.command-palette')&&!e.target.closest('.global-search'))closeCommandPalette();});

  function applyTheme(theme){document.documentElement.dataset.theme=theme;storageSet(THEME_KEY,theme);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0b1220':'#16324f');}
  applyTheme(storageGet(THEME_KEY)||state.meta.settings.theme||'light');
  if(!location.hash){route('dashboard', true);}else render();
})();
