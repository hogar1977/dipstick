# Dipstick

Pull the dipstick and check every level on your machine. Dipstick shows CPU, GPU, temperatures, RAM, `/tmp`, disks and network as one compact row of ringed icons in the Omarchy bar.

It covers permanently installed hardware. Use a removable drive plugin for USB and SD media.

## Install

```sh
omarchy plugin add https://github.com/hogar1977/dipstick --enable
```

## Remove

```sh
omarchy plugin remove io.github.hogar1977.dipstick
```

## Using it

- **Left click** any item to open the popup on that item's page.
- **Right click** anywhere on Dipstick to open `btop`.
- **Hover** an item for its exact value.
- In the popup, `Tab` or `h`/`l` changes page, `j`/`k` moves, and `Esc` closes.
- On the Temp page, `x` or `Enter` cleans the selected row, `P` cleans all stale items, `G` rescans, `v` switches view and `/` searches.

A ring uses your theme's normal color and switches to its alert color at the limit you set. Bar icons follow the bar's adaptive foreground, so they stay legible on light, dark and transparent backgrounds. Every limit, visible item and tracked disk can be changed under Settings.

## Disks

Dipstick shows one ring per independent pool of free space. btrfs subvolumes share one ring, while fixed partitions such as `/boot` get their own.

## Cleanup

`/tmp` cleanup never touches items that a running process holds, that belong to another user, or that changed since you reviewed them.

`/boot` cleanup lists kernels, leftover kernel folders and snapshot boot entries for you to pick individually. **Scan /boot** finds the leftovers: folders for kernel versions that are not running, have no modules installed and are not used by the Limine menu. The snapshot list comes from the Limine menu, so it only offers entries that `limine-snapper-remove` can actually remove. Snapper snapshots without a boot entry are not listed; remove those with `snapper` if needed.

Dipstick never deletes files in `/boot` itself. It shows the exact `limine-snapper-remove`, `kernel-install remove` and `pacman -R` commands and runs them in a visible terminal, where you authenticate. When they finish, it shows how much space was freed. The running, default and last remaining kernels cannot be selected.

## Requirements and privileges

- Omarchy Quattro and Python 3 from the base install. No extra Python packages.
- Monitoring needs no root and makes no network requests.
- **Scan /boot** asks for authentication through `pkexec`, because `/boot` and Limine snapshot data are readable by root only.
- `/boot` removal uses `sudo` in a visible terminal.
- Optional tools: `nvidia-smi` for NVIDIA GPUs, `lspci` for GPU names, and `limine-snapper-sync` (which provides `limine-snapper-list`) for snapshot boot entries.

## Tests

```sh
python3 -B tests/test_janitor.py
python3 -B tests/test_bootrun.py
python3 -B tests/test_storage.py
node tests/model.test.js
```

## Changelog

### 0.11.1

- Fixed text and bar colors on Qt 6.12.

### 0.11.0

- One **Scan /boot** button replaces **Measure /boot** and **List boot entries**. A single authentication fills in leftover kernels, snapshot boot entries, kernel sizes and space used.
- If the snapshot entries cannot be listed, the rest of the scan still shows.
- After a removal that needs a fresh look, Dipstick asks you to scan again.
- Locked kernels no longer show a toggle, since they cannot be removed.

### 0.10.0

- `/boot` cleanup lists leftover kernel folders: versions `kernel-install` copied there that are no longer installed. Remove them one by one.
- After a removal, Dipstick shows how much space was freed and how full `/boot` was before and after.
- Installed kernels show the space they use on `/boot` instead of the package size, and locked ones say why.
- Removing a kernel package also removes its `kernel-install` folder, if a measurement found one.

### 0.9.1

- `/boot` cleanup now lists actual Limine snapshot boot entries instead of every Snapper snapshot, and explains when there are none.
- Selected snapshot entries are removed with one grouped `limine-snapper-remove` command.
- Bar icons use the bar's adaptive foreground, matching the rest of the shell on light, dark and transparent backgrounds.

## Inspired by

Dipstick is an independent implementation inspired by the capabilities of [Hardware Monitor](https://github.com/edgarsilva/omarchy-hw-monitor) by Edgar Silva, [Disk Space](https://github.com/ErikBurdett/omarchy-diskspace) by Erik Burdett and [Tmpfs Monitor](https://github.com/Kristijan-K/omarchy-tmpfs-monitor) by Kristijan K.

## License

MIT
