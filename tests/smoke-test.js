const fs = require("fs");
const vm = require("vm");
const path = require("path");

const root = path.resolve(__dirname, "..");
const dataCode = fs.readFileSync(path.join(root, "assets/sample-data.js"), "utf8");
const appCode = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
const views = ["dashboard", "projects", "demand", "delivery", "capacity", "releases", "customers", "customer-notes", "commitments", "raid", "decisions", "disruptions", "reports", "admin", "subscription"];
let failed = false;

for (const view of views) {
  const nodes = new Map();
  const node = selector => {
    if (!nodes.has(selector)) {
      nodes.set(selector, {
        innerHTML: "", textContent: "", value: "", dataset: {}, style: {}, files: [],
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        addEventListener() {}, setAttribute() {}, appendChild() {}, remove() {}, focus() {}, click() {}, closest() { return null; }
      });
    }
    return nodes.get(selector);
  };

  const document = {
    querySelector: node,
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: tag => node(`created:${tag}`),
    documentElement: { dataset: { theme: "light" } },
    body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} },
    head: { appendChild() {} }
  };
  const storage = {};
  const context = {
    console,
    document,
    location: { hash: `#${view}` },
    localStorage: { getItem: key => storage[key] || null, setItem: (key, value) => { storage[key] = value; } },
    window: { addEventListener() {}, print() {}, PMO_SAMPLE_DATA: null },
    confirm: () => true,
    setTimeout: fn => { if (typeof fn === "function") fn(); return 1; },
    clearTimeout() {},
    Blob: function Blob() {},
    URL: { createObjectURL: () => "blob:", revokeObjectURL() {} },
    FormData: function FormData() { this.forEach = () => {}; },
    Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Intl, Error, Promise
  };
  context.globalThis = context;
  vm.createContext(context);

  try {
    vm.runInContext(dataCode, context);
    vm.runInContext(appCode, context, { timeout: 3000 });
    const html = node("#app").innerHTML;
    if (!html || html.length < 100) throw new Error("View produced no rendered output");
    console.log(`PASS ${view.padEnd(14)} ${String(html.length).padStart(6)} rendered characters`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${view}:`, error.stack);
  }
}

if (failed) process.exit(1);
console.log("\nAll PMO prototype routes passed.");
