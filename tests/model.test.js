const assert = require("node:assert")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { spawnSync } = require("node:child_process")
const test = require("node:test")
const vm = require("node:vm")

String.prototype.arg = function(value) {
  const match = this.match(/%\d+/g)
  if (!match) return String(this)
  const lowest = match.sort()[0]
  return this.split(lowest).join(String(value))
}

const source = fs.readFileSync(path.join(__dirname, "..", "Model.js"), "utf8").replace(".pragma library", "")
const Model = {}
vm.runInThisContext(`(function(exports) {${source}
Object.assign(exports, { config, parseMessage, buildItems, barItems, bootCommand, parseSnapshots, BOOT_SCAN, parseBootScan, bootSummary, leftoverKernels, kernelBootSize, withoutLeftovers, diskLimit, pickGpu, rateLevel, filterScan })
})`)(Model)

const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "i18n", "en.json"), "utf8"))
const ctx = { t: key => catalog[key] || key, number: (value, decimals) => Number(value).toFixed(decimals) }
const pool = (id, role, mount, used, free, label) => ({ id, role, mount, used, free, total: used + free, label, mounts: [mount], fs: "ext4", device: "/dev/x" })

test("rejects malformed and oversized messages", () => {
  assert.equal(Model.parseMessage("nope"), null)
  assert.equal(Model.parseMessage('{"v":2}'), null)
  assert.equal(Model.parseMessage("x".repeat(600000)), null)
  assert.equal(Model.parseMessage('{"v":1,"t":"fast"}').t, "fast")
})

test("config clamps invalid values", () => {
  const cfg = Model.config({ ringSize: 99, refreshSec: 900, limits: { cpu: -4, gpuTemp: 500 } })
  assert.equal(cfg.ringSize, 18)
  assert.equal(cfg.refreshSec, 60)
  assert.equal(cfg.limits.cpu, 1)
  assert.equal(cfg.limits.gpuTemp, 120)
})

test("boot uses the snapshot limit by default", () => {
  const cfg = Model.config({})
  assert.equal(Model.diskLimit(pool("b", "boot", "/boot", 1, 1, "b"), cfg, 70), 70)
  assert.equal(Model.diskLimit(pool("r", "root", "/", 1, 1, "/"), cfg, 70), 85)
})

test("a missing GPU sensor produces no thermometer", () => {
  const items = Model.buildItems({ gpus: [{ id: "card0", name: "Arc", driver: "xe", load: 5, tempC: null }] }, Model.config({}), ctx)
  assert.equal(items.find(item => item.key === "gpu").temp, null)
})

test("disk labels appear only with several disks", () => {
  const cfg = Model.config({})
  const one = Model.buildItems({ pools: [pool("r", "root", "/", 10, 90, "/")] }, cfg, ctx)
  assert.equal(one.find(item => item.key === "disk:r").label, "")
  const two = Model.buildItems({ pools: [pool("r", "root", "/", 10, 90, "/"), pool("b", "boot", "/boot", 10, 90, "b")] }, cfg, ctx)
  assert.equal(two.find(item => item.key === "disk:b").label, "b")
})

test("hidden disks and compact mode filter the bar", () => {
  const live = { pools: [pool("r", "root", "/", 10, 90, "/"), pool("b", "boot", "/boot", 99, 1, "b")] }
  const hidden = Model.config({ hiddenDisks: ["r"] })
  assert.ok(!Model.barItems(Model.buildItems(live, hidden, ctx), hidden).some(item => item.key === "disk:r"))
  const compact = Model.config({ compact: true })
  assert.deepEqual(Model.barItems(Model.buildItems(live, compact, ctx), compact).map(item => item.key), ["disk:b"])
})

test("boot command only includes verified selections", () => {
  const kernels = [
    { package: "linux", removable: true, headers: "linux-headers" },
    { package: "linux-omarchy", removable: false, headers: null },
    { package: "bad; rm -rf /", removable: true, headers: null }
  ]
  const snapshots = [{ number: 12 }, { number: 13 }]
  const command = Model.bootCommand({ kernels: ["linux", "linux-omarchy", "bad; rm -rf /"], snapshots: [13, 99, "1;x"] }, kernels, snapshots)
  assert.equal(command, "limine-snapper-remove 13 && sudo pacman -R linux linux-headers")
})

test("boot command groups consecutive snapshot ids", () => {
  const snapshots = [{ number: 12 }, { number: 13 }, { number: 15 }]
  assert.equal(Model.bootCommand({ kernels: [], snapshots: [13, 12] }, [], snapshots), "limine-snapper-remove 12..13")
  assert.equal(Model.bootCommand({ kernels: [], snapshots: [15, 13] }, [], snapshots), "limine-snapper-remove 13 15")
  assert.equal(Model.bootCommand({ kernels: [], snapshots: [99] }, [], snapshots), "")
})

test("snapshot parser reads Limine table rows and marks newest", () => {
  const table = [
    "",
    " ID │ Date                │ Description",
    "────┼─────────────────────┼─────────────",
    " 9  │ 2026-11-29 16:20:29 │ newest",
    " 4  │ 2026-11-28 08:00:00 │ older",
    " 0  │ 2026-11-28 08:00:00 │ invalid",
    " x  │ 2026-11-28 08:00:00 │ invalid",
    " 4  │ 2026-11-27 08:00:00 │ duplicate",
    " 12 | 2026-11-27 10:00:00 | ascii"
  ].join("\n")
  const rows = Model.parseSnapshots(table)
  assert.deepEqual(rows.map(row => row.number), [12, 9, 4])
  assert.equal(rows[0].newest, true)
  assert.equal(rows[0].description, "ascii")
  assert.equal(rows[1].description, "newest")
})

test("snapshot parser returns nothing for an empty table", () => {
  assert.deepEqual(Model.parseSnapshots(" ID │ Date │ Description"), [])
  assert.deepEqual(Model.parseSnapshots(""), [])
})

const token = "820c1f3fd18343f486e82ef15e6a38f5"
const info = { entryToken: token, running: "7.3.11-ga", modules: ["7.3.11-ga", "7.3.11-1-omarchy"] }
const folder = (version, size) => `${size}\t/boot/${token}/${version}\n${size - 1}\t/boot/${token}/${version}/linux\n`
const scanText = folder("7.3.8-ga", 50) + folder("7.3.9-ga", 60) + folder("7.3.11-ga", 70)
  + `90\t/boot/${token}/limine_history\n5\t/boot/${token}/limine_history/linux\n8\t/boot/${token}/7.0-empty\n`
  + "40\t/boot/EFI/Linux/omarchy_linux-ga-bin.efi\n30\t/boot/EFI/Linux/omarchy_linux-ga.efi\n20\t/boot/vmlinuz-linux-ga\n"
  + `278\t/boot/${token}\n999\t/boot\n7\t/etc/x\nnoise`
const limine = body => `\n@dipstick-limine@\n${body}\n`

test("boot scan keeps only paths in /boot and summarizes two levels", () => {
  const scan = Model.parseBootScan(scanText)
  assert.equal(scan.limine, null)
  assert.ok(scan.rows.every(row => row.path.startsWith("/boot/")))
  assert.ok(!Model.bootSummary(scan.rows).some(row => row.path.endsWith("/linux")))
})

test("leftovers exclude running, installed, snapshot and incomplete folders", () => {
  const scan = Model.parseBootScan(scanText + limine("comment: Kernel version: 7.3.8-ga"))
  assert.deepEqual(Model.leftoverKernels(scan, info), [{ version: "7.3.9-ga", size: 60 }, { version: "7.3.8-ga", size: 50 }])
  assert.deepEqual(Model.leftoverKernels(scan, { ...info, modules: [...info.modules, "7.3.8-ga"] }).map(e => e.version), ["7.3.9-ga"])
})

test("leftovers used by Limine are not offered", () => {
  const scan = Model.parseBootScan(scanText + limine(`path: boot():/${token.toUpperCase()}/7.3.9-ga/linux`))
  assert.deepEqual(Model.leftoverKernels(scan, info).map(e => e.version), ["7.3.8-ga"])
})

test("nothing is offered when the facts are incomplete", () => {
  const scan = Model.parseBootScan(scanText + limine("x"))
  assert.deepEqual(Model.leftoverKernels(Model.parseBootScan(scanText), info), [])
  assert.deepEqual(Model.leftoverKernels(scan, { ...info, modules: [] }), [])
  assert.deepEqual(Model.leftoverKernels(scan, { ...info, entryToken: "" }), [])
  assert.deepEqual(Model.leftoverKernels(null, info), [])
})

test("installed kernels count only their own boot files", () => {
  const scan = Model.parseBootScan(scanText)
  const kernel = { package: "linux-ga-bin", version: "7.3.11-ga", image: "linux-ga" }
  assert.equal(Model.kernelBootSize(kernel, scan, token), 40 + 70 + 20)
  assert.equal(Model.kernelBootSize(kernel, null, token), null)
})

test("removed leftovers disappear and shrink their parent", () => {
  const next = Model.withoutLeftovers(Model.parseBootScan(scanText + limine("x")), token, ["7.3.9-ga"])
  assert.ok(!next.rows.some(row => row.path.includes("7.3.9-ga")))
  assert.equal(next.rows.find(row => row.path === `/boot/${token}`).size, 218)
  assert.deepEqual(Model.leftoverKernels(next, info).map(e => e.version), ["7.3.8-ga"])
})

function runScan(lister) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dipstick-scan-"))
  try {
    fs.mkdirSync(path.join(root, "boot", token, "7.3.9-ga"), { recursive: true })
    fs.writeFileSync(path.join(root, "boot", token, "7.3.9-ga", "linux"), "x".repeat(100))
    fs.writeFileSync(path.join(root, "boot", "limine.conf"), "timeout: 3")
    const tool = path.join(root, "list")
    if (lister) fs.writeFileSync(tool, "#!/bin/sh\n" + lister, { mode: 0o755 })
    const script = Model.BOOT_SCAN.replaceAll("/usr/bin/limine-snapper-list", tool).replaceAll("/boot", root + "/boot")
    const result = spawnSync("/usr/bin/sh", ["-c", script], { encoding: "utf8" })
    assert.equal(result.status, 0)
    return Model.parseBootScan(result.stdout.replaceAll(root, ""))
  } finally {
    fs.rmSync(root, { recursive: true })
  }
}

test("one scan returns leftovers and snapshots", () => {
  const scan = runScan("echo ' 9 │ 2026-11-29 16:20:29 │ newest'")
  assert.deepEqual(Model.leftoverKernels(scan, info).map(e => e.version), ["7.3.9-ga"])
  assert.deepEqual(scan.snapshots.map(row => row.number), [9])
  assert.equal(Model.withoutLeftovers(scan, token, ["7.3.9-ga"]).snapshots.length, 1)
})

test("a missing, failing or empty snapshot list keeps the measurements", () => {
  for (const [lister, expected] of [[null, null], ["echo ' 9 │ 2026-11-29 16:20:29 │ x'; exit 1", null], ["true", []]]) {
    const scan = runScan(lister)
    assert.deepEqual(scan.snapshots, expected)
    assert.equal(Model.leftoverKernels(scan, info).length, 1)
  }
})

test("boot command removes only listed leftovers and cleans up after packages", () => {
  const leftovers = [{ version: "7.3.8-ga" }, { version: "7.3.9-ga" }, { version: "7.1; reboot" }]
  const picked = { kernels: ["linux"], leftovers: ["7.3.9-ga", "7.1; reboot", "7.3.11-ga"] }
  const kernels = [{ package: "linux", version: "7.2.1-arch1", removable: true, headers: null, hasFolder: true }]
  assert.equal(Model.bootCommand(picked, kernels, [], leftovers),
    "sudo kernel-install remove 7.3.9-ga && sudo pacman -R linux && sudo kernel-install remove 7.2.1-arch1")
})

test("network level stays in range", () => {
  assert.equal(Model.rateLevel(0), 0)
  assert.equal(Model.rateLevel(1e15), 100)
})

test("untrusted names cannot inject placeholders into confirmations", () => {
  const message = catalog["temp.confirmItem"].arg("4 KiB").arg("%1<img src=x>")
  assert.equal(message, "Delete %1<img src=x> (4 KiB)?")
})
