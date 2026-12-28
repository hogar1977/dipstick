# Changelog

Dipstick follows [Semantic Versioning](https://semver.org/). Bug fixes raise the patch number, new features raise the minor number, and breaking changes raise the major number. The version in `manifest.json` is the source of truth, and each release is tagged `vX.Y.Z`.

## 0.11.1

- Fixed text and bar colors on Qt 6.12.

## 0.11.0

- One **Scan /boot** button replaces **Measure /boot** and **List boot entries**. A single authentication fills in leftover kernels, snapshot boot entries, kernel sizes and space used.
- If the snapshot entries cannot be listed, the rest of the scan still shows.
- After a removal that needs a fresh look, Dipstick asks you to scan again.
- Locked kernels no longer show a toggle, since they cannot be removed.

## 0.10.0

- `/boot` cleanup lists leftover kernel folders: versions `kernel-install` copied there that are no longer installed. Remove them one by one.
- After a removal, Dipstick shows how much space was freed and how full `/boot` was before and after.
- Installed kernels show the space they use on `/boot` instead of the package size, and locked ones say why.
- Removing a kernel package also removes its `kernel-install` folder, if a measurement found one.

## 0.9.1

- `/boot` cleanup lists Limine snapshot boot entries instead of every Snapper snapshot, so only removable entries are offered.
- An empty state explains when the Limine menu has no snapshot entries.
- Snapshot removal runs as one grouped `limine-snapper-remove` command.
- Bar icons follow the bar's adaptive foreground on light, dark and transparent backgrounds.

## 0.9.0

First public release.

- One compact row of ringed icons for CPU, GPU, RAM, `/tmp`, disks and network.
- CPU and GPU thermometers where a sensor exists.
- Automatic disk discovery, with one ring per independent pool of free space.
- Popup with Overview, System, Storage, Temp, Network and Settings pages.
- Safe `/tmp` cleanup and guided, item-by-item `/boot` cleanup.
- Right click anywhere on Dipstick to open `btop`.
