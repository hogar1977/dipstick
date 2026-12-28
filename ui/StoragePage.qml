import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "../Model.js" as Model

Column {
  id: root

  property var host: null
  property var pickedKernels: []
  property var pickedSnapshots: []
  property var pickedLeftovers: []

  readonly property var service: host.service
  readonly property var live: host.live
  readonly property var cfg: host.cfg
  readonly property var ctx: host.ctx
  readonly property var pools: live.pools || []
  readonly property var bootPool: pools.filter(function(pool) { return pool.role === "boot" })[0] || null
  readonly property var scan: service ? service.bootScan : null
  readonly property var info: service ? service.bootInfo : null
  readonly property var leftovers: Model.leftoverKernels(scan, info)
  readonly property var kernels: (service ? service.kernels : []).map(function(kernel) {
    var next = Object.assign({}, kernel)
    var folder = info ? Model.kernelFolder(info.entryToken, kernel.version) : ""
    next.bootSize = info ? Model.kernelBootSize(kernel, scan, info.entryToken) : null
    next.hasFolder = !!scan && scan.rows.some(function(row) { return row.path === folder })
    return next
  })
  readonly property var snapshots: scan && scan.snapshots ? scan.snapshots : []
  readonly property var usage: scan ? Model.bootSummary(scan.rows) : []
  readonly property var result: service ? service.bootResult : null
  readonly property bool running: !!service && service.bootRunning
  // Only what is still listed counts, so a refresh cannot leave a hidden selection behind.
  readonly property var selection: ({
    kernels: kernels.filter(function(entry) { return entry.removable && pickedKernels.indexOf(entry.package) >= 0 }).map(function(entry) { return entry.package }),
    snapshots: snapshots.filter(function(entry) { return pickedSnapshots.indexOf(entry.number) >= 0 }).map(function(entry) { return entry.number }),
    leftovers: leftovers.filter(function(entry) { return pickedLeftovers.indexOf(entry.version) >= 0 }).map(function(entry) { return entry.version })
  })
  readonly property string command: Model.bootCommand(selection, kernels, snapshots, leftovers)
  readonly property int selectedCount: selection.kernels.length + selection.snapshots.length + selection.leftovers.length
  readonly property bool actionEnabled: command !== "" && !!service && !service.bootBusy
  readonly property string actionLabel: selectedCount > 0
    ? ctx.t("boot.removeSelected").arg(host.itemCount(selectedCount))
    : ctx.t("boot.selectToRemove")

  function poolNote(pool) {
    var parts = [host.bytes(pool.used) + " / " + host.bytes(pool.total), pool.fs, pool.device]
    if (pool.mounts.length > 1) parts.push(pool.mounts.join(" "))
    if (pool.metadata) parts.push(ctx.t("storage.metadata").arg(host.bytes(pool.metadata.used)).arg(host.bytes(pool.metadata.total)))
    if (pool.readOnly) parts.push(ctx.t("storage.readOnly"))
    return parts.join("  ·  ")
  }

  function kernelNote(kernel) {
    var role = kernel.running ? "boot.running" : kernel.default ? "boot.default" : kernel.removable ? "boot.unused" : "boot.last"
    var parts = [kernel.version, ctx.t(role)]
    if (kernel.bootSize !== null) parts.push(ctx.t("boot.onBoot").arg(host.bytes(kernel.bootSize)))
    return parts.join("  ·  ")
  }

  function percentOf(used) {
    return ctx.number(bootPool ? Model.percent(used, bootPool.total) || 0 : 0, 0)
  }

  function snapshotNote() {
    if (!scan) return ""
    if (!scan.snapshots) return ctx.t("boot.snapshotsUnavailable")
    return scan.snapshots.length === 0 ? ctx.t("boot.noSnapshots") : ""
  }

  function resultText() {
    if (running) return ctx.t("boot.waiting")
    if (!result) return ""
    if (!Model.isNumber(result.code)) return ctx.t("boot.resultUnknown")
    var freed = Math.max(0, result.before - result.after)
    if (result.code !== 0) return ctx.t("boot.resultFailed").arg(ctx.number(result.code, 0)).arg(host.bytes(freed))
    if (freed === 0) return ctx.t("boot.resultNothing")
    return ctx.t("boot.result").arg(host.bytes(freed)).arg(percentOf(result.before)).arg(percentOf(result.after))
  }

  function runAction() {
    if (!actionEnabled) return
    var chosen = command
    var picked = selection
    var mount = bootPool.mount
    host.confirm(ctx.t("boot.confirm").arg(chosen), function() {
      service.removeBootItems(mount, chosen, picked)
      pickedLeftovers = []
      pickedKernels = []
      pickedSnapshots = []
    })
  }

  function activateCursor() {
    runAction()
  }

  spacing: Style.space(10)

  PanelSectionHeader { text: root.ctx.t("storage.disks") }

  Repeater {
    model: root.pools

    MetricRow {
      required property var modelData
      readonly property var usedLevel: Model.poolPercent(modelData)
      readonly property int limit: Model.diskLimit(modelData, root.cfg, root.live.bootLimit)
      icon: Model.glyph(modelData.role)
      title: modelData.mount
      value: root.ctx.t("storage.free").arg(root.host.bytes(modelData.free))
      level: usedLevel || 0
      marker: limit
      over: Model.isOver(usedLevel, limit)
      alertColor: root.host.alertColor
      note: root.poolNote(modelData)
    }
  }

  PanelSeparator { width: parent.width }

  PanelSectionHeader {
    visible: !!root.bootPool
    text: root.ctx.t("boot.title")
  }

  TextLabel {
    visible: !!root.bootPool
    width: parent.width
    wrapMode: Text.WordWrap
    muted: true
    font.pixelSize: Style.font.caption
    text: Model.isNumber(root.live.bootLimit)
      ? root.ctx.t("boot.limitNote").arg(root.ctx.number(root.live.bootLimit, 0))
      : root.ctx.t("boot.noLimitNote")
  }

  TextLabel {
    visible: text !== ""
    width: parent.width
    wrapMode: Text.WordWrap
    text: root.resultText()
    font.bold: true
    color: !root.running && !!root.result && root.result.code !== 0 ? root.host.alertColor : Commons.Color.foreground
  }

  PanelSectionHeader {
    visible: root.kernels.length > 0
    text: root.ctx.t("boot.kernels")
  }

  Repeater {
    model: root.kernels

    SwitchRow {
      required property var modelData
      title: modelData.package
      note: root.kernelNote(modelData)
      selectable: modelData.removable
      checked: root.pickedKernels.indexOf(modelData.package) >= 0
      onToggled: if (modelData.removable) root.pickedKernels = Model.toggled(root.pickedKernels, modelData.package)
    }
  }

  Row {
    visible: !!root.bootPool
    spacing: Style.space(10)

    Button {
      id: scanButton
      text: root.ctx.t(root.service && root.service.bootScanning ? "boot.scanning" : "boot.scan")
      bordered: true
      enabled: !!root.service && !root.service.bootBusy
      onClicked: root.service.scanBoot()
    }

    TextLabel {
      visible: !root.scan && !!root.result && !root.running
      anchors.verticalCenter: scanButton.verticalCenter
      muted: true
      text: root.ctx.t("boot.scanAgain")
    }
  }

  TextLabel {
    visible: !!root.service && root.service.bootDenied
    width: parent.width
    text: root.ctx.t("boot.denied")
    color: root.host.alertColor
  }

  PanelSectionHeader {
    visible: !!root.scan
    text: root.ctx.t("boot.leftovers")
  }

  TextLabel {
    visible: !!root.scan
    width: parent.width
    wrapMode: Text.WordWrap
    muted: true
    font.pixelSize: Style.font.caption
    text: root.ctx.t(root.leftovers.length > 0 ? "boot.leftoversNote" : "boot.noLeftovers")
  }

  Repeater {
    model: root.leftovers

    SwitchRow {
      required property var modelData
      title: modelData.version
      note: root.ctx.t("boot.onBoot").arg(root.host.bytes(modelData.size))
      checked: root.pickedLeftovers.indexOf(modelData.version) >= 0
      onToggled: root.pickedLeftovers = Model.toggled(root.pickedLeftovers, modelData.version)
    }
  }

  PanelSectionHeader {
    visible: !!root.scan
    text: root.ctx.t("boot.snapshots")
  }

  TextLabel {
    visible: text !== ""
    width: parent.width
    wrapMode: Text.WordWrap
    muted: true
    font.pixelSize: Style.font.caption
    text: root.snapshotNote()
  }

  Repeater {
    model: root.snapshots

    SwitchRow {
      required property var modelData
      title: "#" + modelData.number + "  " + modelData.date
      note: modelData.newest ? root.ctx.t("boot.newest") + "  ·  " + modelData.description : modelData.description
      checked: root.pickedSnapshots.indexOf(modelData.number) >= 0
      onToggled: root.pickedSnapshots = Model.toggled(root.pickedSnapshots, modelData.number)
    }
  }

  PanelSectionHeader {
    visible: root.usage.length > 0
    text: root.ctx.t("boot.usage")
  }

  Repeater {
    model: root.usage.slice(0, 12)

    MetricRow {
      required property var modelData
      title: modelData.path
      value: root.host.bytes(modelData.size)
      level: root.bootPool ? (Model.percent(modelData.size, root.bootPool.total) || 0) : 0
    }
  }
}
