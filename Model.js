.pragma library

var PROTOCOL = 1
var MAX_LINE = 524288
var MAX_LIST = 200
var MAX_BOOT_ROWS = 5000
var LIMINE_MARKER = "@dipstick-limine@"
var SNAPSHOT_MARKER = "@dipstick-snapshots@"
// Runs as root, so it is fixed and uses only system tools. Without a snapshot marker the list was unavailable.
var BOOT_SCAN = [
  "du -xab --max-depth=3 /boot || exit 1",
  "for f in /boot/limine.conf /boot/limine/limine.conf /boot/EFI/limine/limine.conf /boot/EFI/BOOT/limine.conf; do",
  "  if [ -f \"$f\" ]; then echo " + LIMINE_MARKER + "; cat \"$f\" || exit 1; echo; fi",
  "done",
  "if [ -x /usr/bin/limine-snapper-list ] && list=$(timeout 60 /usr/bin/limine-snapper-list); then",
  "  echo; echo " + SNAPSHOT_MARKER + "; printf '%s\\n' \"$list\"",
  "fi",
  "exit 0"
].join("\n")
var RATE_FLOOR = 1024
var RATE_CEILING = 1073741824
var TEMP_FLOOR = 30
var TEMP_CEILING = 100
var PACKAGE = /^[a-z0-9][a-z0-9@._+-]{0,127}$/
var RELEASE = /^\d+\.\d+[A-Za-z0-9._+-]{0,100}$/
var TOKEN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

var DEFAULTS = {
  ringSize: 18,
  compact: false,
  refreshSec: 2,
  units: "binary",
  fahrenheit: false,
  gpu: "auto",
  staleAlertMiB: 500,
  rightClickCommand: "omarchy-launch-or-focus-tui btop",
  limits: { cpu: 85, gpu: 85, ram: 85, tmp: 50, disk: 85, cpuTemp: 85, gpuTemp: 85 },
  hidden: [],
  hiddenDisks: [],
  diskLimits: {}
}

var ICONS = {
  cpu: 0xF035B, gpu: 0xF08AE, ram: 0xEFC5, tmp: 0xF051F, root: 0xF02CA, home: 0xF02DC,
  data: 0xF02CA, boot: 0xF0425, down: 0xF0045, up: 0xF005D, clean: 0xF00E2
}

function glyph(name) {
  return String.fromCodePoint(ICONS[name])
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value))
}

function isNumber(value) {
  return typeof value === "number" && isFinite(value)
}

function bounded(value, fallback, low, high) {
  if (value === null || value === undefined || value === "") return fallback
  var number = Number(value)
  return isFinite(number) ? clamp(Math.round(number), low, high) : fallback
}

function stringList(value) {
  return Array.isArray(value) ? value.filter(function(item) { return typeof item === "string" }) : []
}

function config(settings) {
  var source = settings || {}
  var sourceLimits = source.limits && typeof source.limits === "object" ? source.limits : {}
  var limits = {}
  for (var key in DEFAULTS.limits)
    limits[key] = bounded(sourceLimits[key], DEFAULTS.limits[key], 1, key.indexOf("Temp") > 0 ? 120 : 100)
  var diskLimits = {}
  var sourceDisks = source.diskLimits && typeof source.diskLimits === "object" ? source.diskLimits : {}
  for (var disk in sourceDisks) diskLimits[disk] = bounded(sourceDisks[disk], DEFAULTS.limits.disk, 1, 100)
  return {
    ringSize: [18, 20, 22].indexOf(Number(source.ringSize)) >= 0 ? Number(source.ringSize) : DEFAULTS.ringSize,
    compact: source.compact === true,
    refreshSec: bounded(source.refreshSec, DEFAULTS.refreshSec, 1, 60),
    units: source.units === "decimal" ? "decimal" : DEFAULTS.units,
    fahrenheit: source.fahrenheit === true,
    gpu: typeof source.gpu === "string" && source.gpu !== "" ? source.gpu : DEFAULTS.gpu,
    staleAlertMiB: bounded(source.staleAlertMiB, DEFAULTS.staleAlertMiB, 1, 1048576),
    rightClickCommand: typeof source.rightClickCommand === "string" ? source.rightClickCommand : DEFAULTS.rightClickCommand,
    limits: limits,
    hidden: stringList(source.hidden),
    hiddenDisks: stringList(source.hiddenDisks),
    diskLimits: diskLimits
  }
}

function parseMessage(text) {
  if (typeof text !== "string" || text.length === 0 || text.length > MAX_LINE) return null
  try {
    var data = JSON.parse(text)
    return data && typeof data === "object" && !Array.isArray(data) && data.v === PROTOCOL ? data : null
  } catch (error) {
    return null
  }
}

function percent(part, total) {
  return isNumber(part) && isNumber(total) && total > 0 ? clamp(100 * part / total, 0, 100) : null
}

function poolPercent(pool) {
  return percent(pool.used, pool.used + pool.free)
}

function formatPercent(value, ctx) {
  return isNumber(value) ? ctx.number(Math.round(value), 0) + "%" : "–"
}

function formatBytes(bytes, units, ctx) {
  if (!isNumber(bytes) || bytes < 0) return "–"
  var decimal = units === "decimal"
  var names = decimal ? ["B", "kB", "MB", "GB", "TB", "PB"] : ["B", "KiB", "MiB", "GiB", "TiB", "PiB"]
  var base = decimal ? 1000 : 1024
  var value = bytes
  var index = 0
  while (value >= base && index < names.length - 1) {
    value /= base
    index++
  }
  return ctx.number(value, index === 0 || value >= 100 ? 0 : 1) + " " + names[index]
}

function formatRate(bytes, units, ctx) {
  return formatBytes(bytes, units, ctx) + "/s"
}

function formatTemp(celsius, fahrenheit, ctx) {
  if (!isNumber(celsius)) return "–"
  return ctx.number(Math.round(fahrenheit ? celsius * 9 / 5 + 32 : celsius), 0) + (fahrenheit ? "°F" : "°C")
}

function formatAge(seconds, ctx) {
  if (!isNumber(seconds)) return "–"
  if (seconds < 60) return ctx.t("age.seconds").arg(ctx.number(Math.floor(seconds), 0))
  if (seconds < 3600) return ctx.t("age.minutes").arg(ctx.number(Math.floor(seconds / 60), 0))
  if (seconds < 86400) return ctx.t("age.hours").arg(ctx.number(Math.floor(seconds / 3600), 0))
  return ctx.t("age.days").arg(ctx.number(Math.floor(seconds / 86400), 0))
}

function rateLevel(rate) {
  if (!isNumber(rate) || rate <= RATE_FLOOR) return 0
  return clamp(100 * Math.log(rate / RATE_FLOOR) / Math.log(RATE_CEILING / RATE_FLOOR), 0, 100)
}

function tempLevel(celsius) {
  return isNumber(celsius) ? clamp(100 * (celsius - TEMP_FLOOR) / (TEMP_CEILING - TEMP_FLOOR), 0, 100) : 0
}

function pickGpu(gpus, preference) {
  if (!Array.isArray(gpus) || gpus.length === 0) return null
  var wanted = String(preference || "auto").toLowerCase()
  if (wanted !== "auto") {
    for (var i = 0; i < gpus.length; i++) {
      var haystack = [gpus[i].id, gpus[i].driver, gpus[i].name].join(" ").toLowerCase()
      if (haystack.indexOf(wanted) >= 0) return gpus[i]
    }
  }
  for (var j = 0; j < gpus.length; j++) if (isNumber(gpus[j].load) && !gpus[j].suspended) return gpus[j]
  return gpus[0]
}

function tmpPool(tmpfs) {
  var list = Array.isArray(tmpfs) ? tmpfs : []
  for (var i = 0; i < list.length; i++) if (list[i].mount === "/tmp") return list[i]
  return null
}

function staleBytes(scan) {
  return scan && scan.summary && scan.summary.stale ? scan.summary.stale.bytes : 0
}

function diskLimit(pool, cfg, bootLimit) {
  if (cfg.diskLimits[pool.id] !== undefined) return cfg.diskLimits[pool.id]
  return pool.role === "boot" && isNumber(bootLimit) ? bootLimit : cfg.limits.disk
}

function isOver(level, limit) {
  return isNumber(level) && level >= limit
}

function temperature(celsius, limit, cfg, ctx) {
  if (!isNumber(celsius)) return null
  return {
    level: tempLevel(celsius),
    over: celsius >= limit,
    text: formatTemp(celsius, cfg.fahrenheit, ctx)
  }
}

function makeItem(key, icon, title, level, limit, detail, extra) {
  var item = {
    key: key, icon: glyph(icon), title: title, level: isNumber(level) ? level : 0, available: isNumber(level),
    over: isOver(level, limit), detail: detail, label: "", temp: null, down: 0, up: 0, split: false, page: "overview"
  }
  for (var name in extra) item[name] = extra[name]
  item.alerting = item.over || !!(item.temp && item.temp.over)
  var parts = [item.title]
  if (item.detail) parts.push(item.detail)
  if (item.temp) parts.push(item.temp.text)
  item.tooltip = parts.join("  ")
  return item
}

function diskItems(live, cfg, ctx) {
  var pools = Array.isArray(live.pools) ? live.pools : []
  var shown = pools.filter(function(pool) { return cfg.hiddenDisks.indexOf(pool.id) < 0 })
  return shown.map(function(pool) {
    var level = poolPercent(pool)
    var detail = ctx.t("tooltip.disk").arg(formatPercent(level, ctx)).arg(formatBytes(pool.free, cfg.units, ctx))
    return makeItem("disk:" + pool.id, pool.role, pool.mount, level, diskLimit(pool, cfg, live.bootLimit), detail, {
      label: shown.length > 1 ? pool.label : "",
      page: "storage"
    })
  })
}

function buildItems(live, cfg, ctx) {
  var items = []
  var cpu = live.cpu || {}
  var memory = live.memory || {}
  var gpu = pickGpu(live.gpus, cfg.gpu)
  var tmp = tmpPool(live.tmpfs)
  var network = live.network || {}
  items.push(makeItem("cpu", "cpu", ctx.t("metric.cpu"), cpu.load, cfg.limits.cpu, formatPercent(cpu.load, ctx), {
    temp: temperature(cpu.tempC, cfg.limits.cpuTemp, cfg, ctx),
    page: "system"
  }))
  if (gpu) {
    items.push(makeItem("gpu", "gpu", ctx.t("metric.gpu"), gpu.suspended ? 0 : gpu.load, cfg.limits.gpu,
      gpu.suspended ? ctx.t("gpu.sleeping") : formatPercent(gpu.load, ctx), {
        temp: temperature(gpu.tempC, cfg.limits.gpuTemp, cfg, ctx),
        page: "system"
      }))
  }
  var ramLevel = percent(memory.used, memory.total)
  items.push(makeItem("ram", "ram", ctx.t("metric.ram"), ramLevel, cfg.limits.ram,
    formatBytes(memory.used, cfg.units, ctx) + " / " + formatBytes(memory.total, cfg.units, ctx), { page: "system" }))
  if (tmp) {
    var tmpLevel = percent(tmp.used, tmp.total)
    var stale = staleBytes(live.scan)
    var tmpItem = makeItem("tmp", "tmp", "/tmp", tmpLevel, cfg.limits.tmp,
      ctx.t("tooltip.tmp").arg(formatBytes(tmp.used, cfg.units, ctx)).arg(formatBytes(stale, cfg.units, ctx)), { page: "temp" })
    if (stale >= cfg.staleAlertMiB * 1048576) {
      tmpItem.over = true
      tmpItem.alerting = true
    }
    items.push(tmpItem)
  }
  items = items.concat(diskItems(live, cfg, ctx))
  items.push(makeItem("net", "down", ctx.t("metric.network"), 0, 101,
    "↓ " + formatRate(network.down, cfg.units, ctx) + "  ↑ " + formatRate(network.up, cfg.units, ctx), {
      split: true, down: rateLevel(network.down), up: rateLevel(network.up), available: true, page: "network"
    }))
  return items
}

function barItems(items, cfg) {
  return items.filter(function(item) {
    var family = item.key.indexOf("disk:") === 0 ? "disk" : item.key
    if (cfg.hidden.indexOf(family) >= 0) return false
    return !cfg.compact || item.alerting
  })
}

function overviewItems(items) {
  return items.slice().sort(function(a, b) {
    return (b.alerting ? 1 : 0) - (a.alerting ? 1 : 0)
  })
}

function keysOf(items) {
  return items.map(function(item) { return item.key })
}

function sameList(a, b) {
  return a.length === b.length && a.every(function(value, index) { return value === b[index] })
}

function itemMap(items) {
  var map = {}
  items.forEach(function(item) { map[item.key] = item })
  return map
}

function filterScan(items, query, status) {
  var needle = String(query || "").trim().toLowerCase()
  return (Array.isArray(items) ? items : []).filter(function(item) {
    if (status !== "all" && item.status !== status) return false
    if (!needle) return true
    var holders = (item.holders || []).map(function(holder) { return holder.process }).join(" ")
    return (item.name + " " + item.category + " " + holders).toLowerCase().indexOf(needle) >= 0
  })
}

function toggled(list, value) {
  var next = list.slice()
  var index = next.indexOf(value)
  if (index >= 0) next.splice(index, 1)
  else next.push(value)
  return next
}

// Output of BOOT_SCAN: du rows, then the Limine config and the snapshot list, each after a marker line.
function parseBootScan(text) {
  var source = String(text || "")
  var listed = source.lastIndexOf("\n" + SNAPSHOT_MARKER + "\n")
  var snapshots = listed < 0 ? null : parseSnapshots(source.slice(listed))
  if (listed >= 0) source = source.slice(0, listed)
  var split = source.indexOf("\n" + LIMINE_MARKER + "\n")
  var lines = (split < 0 ? source : source.slice(0, split)).split("\n")
  var rows = []
  for (var i = 0; i < lines.length && rows.length < MAX_BOOT_ROWS; i++) {
    var match = /^(\d+)\t(\/boot(?:\/.*)?)$/.exec(lines[i])
    if (match && match[2] !== "/boot") rows.push({ size: Number(match[1]), path: match[2] })
  }
  rows.sort(function(a, b) { return b.size - a.size })
  return { rows: rows, limine: split < 0 ? null : source.slice(split).toLowerCase(), snapshots: snapshots }
}

function bootSummary(rows) {
  return (rows || []).filter(function(row) { return row.path.split("/").length <= 4 })
}

function kernelFolder(token, version) {
  return "/boot/" + token + "/" + version
}

// kernel-install folders for versions that are no longer installed. Anything uncertain is left out.
function leftoverKernels(scan, info) {
  if (!scan || !scan.limine || !info || !TOKEN.test(info.entryToken || "")) return []
  if (!info.running || !Array.isArray(info.modules) || info.modules.length === 0) return []
  var paths = {}
  scan.rows.forEach(function(row) { paths[row.path] = true })
  var prefix = "/boot/" + info.entryToken + "/"
  return scan.rows.filter(function(row) {
    if (row.path.indexOf(prefix) !== 0) return false
    var version = row.path.slice(prefix.length)
    return RELEASE.test(version) && paths[row.path + "/linux"] === true
      && version !== info.running && info.modules.indexOf(version) < 0
      && scan.limine.indexOf((info.entryToken + "/" + version + "/").toLowerCase()) < 0
  }).map(function(row) {
    return { version: row.path.slice(prefix.length), size: row.size }
  })
}

// Bytes an installed kernel really uses on /boot, or null before a scan.
function kernelBootSize(kernel, scan, token) {
  if (!scan) return null
  var wanted = [kernelFolder(token, kernel.version), kernelFolder(token, kernel.package)]
  if (kernel.image) {
    wanted.push("/boot/vmlinuz-" + kernel.image, "/boot/initramfs-" + kernel.image + ".img",
      "/boot/initramfs-" + kernel.image + "-fallback.img")
  }
  return scan.rows.reduce(function(total, row) {
    var uki = /^\/boot\/EFI\/Linux\/[^\/_]+_([^\/]+)\.efi$/i.exec(row.path)
    var owned = uki && (uki[1] === kernel.package || uki[1] === kernel.package + "-fallback")
    return owned || wanted.indexOf(row.path) >= 0 ? total + row.size : total
  }, 0)
}

function withoutLeftovers(scan, token, versions) {
  var gone = scan.rows.filter(function(row) {
    return versions.some(function(version) { return row.path === kernelFolder(token, version) })
  })
  var rows = scan.rows.filter(function(row) {
    return !gone.some(function(folder) { return row.path === folder.path || row.path.indexOf(folder.path + "/") === 0 })
  }).map(function(row) {
    var removed = gone.reduce(function(sum, folder) {
      return folder.path.indexOf(row.path + "/") === 0 ? sum + folder.size : sum
    }, 0)
    return { path: row.path, size: row.size - removed }
  })
  rows.sort(function(a, b) { return b.size - a.size })
  return { rows: rows, limine: scan.limine, snapshots: scan.snapshots }
}

function parseSnapshots(text) {
  var rows = []
  var seen = {}
  var lines = String(text || "").split("\n")
  for (var i = 0; i < lines.length && rows.length < MAX_LIST; i++) {
    var match = /^\s*(\d{1,10})\s*[│|]\s*(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2})\s*[│|]\s*(.*?)\s*$/.exec(lines[i])
    if (!match) continue
    var number = Number(match[1])
    if (!Number.isInteger(number) || number <= 0 || seen[number]) continue
    seen[number] = true
    rows.push({
      number: number,
      date: match[2].slice(0, 32),
      description: match[3].slice(0, 120)
    })
  }
  rows.sort(function(a, b) { return b.number - a.number })
  for (var j = 0; j < rows.length; j++) rows[j].newest = j === 0
  return rows
}

function snapshotRanges(numbers) {
  var ranges = []
  for (var i = 0; i < numbers.length; i++) {
    var last = ranges.length > 0 ? ranges[ranges.length - 1] : null
    if (last && numbers[i] === last.end + 1) last.end = numbers[i]
    else ranges.push({ start: numbers[i], end: numbers[i] })
  }
  return ranges.map(function(range) {
    return range.start === range.end ? String(range.start) : range.start + ".." + range.end
  })
}

function bootCommand(selection, kernels, snapshots, leftovers) {
  var commands = []
  var known = {}
  ;(snapshots || []).forEach(function(entry) { known[entry.number] = entry })
  var numbers = []
  ;(selection.snapshots || []).filter(function(number) {
    return Number.isInteger(number) && known[number] !== undefined
  }).sort(function(a, b) { return a - b }).forEach(function(number) {
    if (numbers.indexOf(number) < 0) numbers.push(number)
  })
  var ranges = snapshotRanges(numbers)
  if (ranges.length > 0) commands.push("limine-snapper-remove " + ranges.join(" "))
  var folders = (leftovers || []).map(function(entry) { return entry.version }).filter(function(version) {
    return RELEASE.test(version) && (selection.leftovers || []).indexOf(version) >= 0
  })
  folders.forEach(function(version) { commands.push("sudo kernel-install remove " + version) })
  var packages = []
  var orphaned = []
  ;(kernels || []).forEach(function(kernel) {
    if (!kernel.removable || (selection.kernels || []).indexOf(kernel.package) < 0) return
    if (!PACKAGE.test(kernel.package)) return
    packages.push(kernel.package)
    if (kernel.headers && PACKAGE.test(kernel.headers)) packages.push(kernel.headers)
    if (kernel.hasFolder && RELEASE.test(kernel.version)) orphaned.push(kernel.version)
  })
  if (packages.length > 0) commands.push("sudo pacman -R " + packages.join(" "))
  // Package scripts can leave this folder behind, so remove it explicitly.
  orphaned.forEach(function(version) { commands.push("sudo kernel-install remove " + version) })
  return commands.join(" && ")
}
