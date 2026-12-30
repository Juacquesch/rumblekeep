# Rumblekeep

*Castles on wheels.* A turn-based artillery game for the Mac: put heroes in the rooms of your rolling keep, drag to aim, and knock the other keep to pieces while the ground breaks up under both of you.

## Install

1. Download `Rumblekeep-<version>.dmg` from the [latest release](https://github.com/Juacquesch/rumblekeep/releases/latest).
2. Open it and drag **Rumblekeep** onto **Applications**.
3. The first time you open it, macOS will refuse because the app is not notarised by Apple. Open **System Settings > Privacy & Security**, scroll down and choose **Open Anyway**.

Needs macOS 13 or later, Apple silicon or Intel.

## Playing

| Do this | Like this |
| --- | --- |
| Aim and fire | Press on or near your hero, drag back like a slingshot, then let go. A plain click does not fire |
| Cancel a shot | Right-click or Esc |
| Pick a hero | Click them or their card, or press 1 to 6 or Tab |
| Drive your keep | Arrow buttons, or A and D, before you shoot |
| Look around | Drag the sky or ground (or right-drag) to pan, scroll or pinch to zoom, C shows both keeps |
| Royal Fury | F, when the meter is full |
| Aim by keyboard | ↑ ↓ angle, ← → power, Space fires |
| Pause | P or Esc |

You win by knocking out every enemy hero or bringing their castle to 0%. After 28 rounds the healthier castle wins.

### Heroes

| Hero | Calling | Rarity | Their shot |
| --- | --- | --- | --- |
| Brom | Cannoneer | common | Heavy iron ball on a high arc. |
| Wren | Bowyer | common | Three arrows in a tight fan. |
| Mortimer | Mason | common | Mortar that repairs your keep or raises a mound. |
| Sela | Sharpshooter | rare | Flat, fast bolt with a long aim line. |
| Pippa | Bombardier | rare | Bouncing keg with a huge blast. |
| Tock | Tinker | rare | Drilling charge for the ground under their wheels. |
| Hemlock | Alchemist | rare | Acid that makes rooms take more damage. |
| Ivy | Druid | rare | Seed that heals your heroes or snares their wheels. |
| Ignatius | Pyromancer | epic | Fire that keeps burning. |
| Yrsa | Frostweaver | epic | Ice that freezes wheels and stuns. |
| Zephyr | Gale Witch | epic | Gust that shoves a whole keep. |
| Kaz | Drake Keeper | legendary | Egg that splits into three hatchlings. |
| Thora | Stormcaller | legendary | Lightning straight down through the floors. |

### The twists

- **Rings and hazards** drift between the keeps. Fly through them to split your shot, hit harder or go faster, or get hexed, weighed down or bounced back.
- **Omens** at rounds 7, 13 and 19: meteors, gales, a low moon, fog, blessings, quakes or a treasure drake.
- **Royal Fury** builds as you deal and take damage.
- **Treasure balloons** drift past; pop one for extra loot.
- **The ground remembers.** Craters strand heavy keeps, and a mason's mound can block the road.

### Between battles

Wood builds the castle and its perks, stone fortifies the walls, guilders pay the workers, and diamonds go on wheels, war gear and workers. Hero cards come mostly for the heroes you actually use. Upgrades are instant. Daily and weekly quests are sized to your level, every win moves you along the season pass, and trophies raise your rank.

## Playing a friend online

Choose **Play a friend online**, create a room and send the 7-character code. Your friend joins with it.

Moves travel through a free public MQTT relay (EMQX, HiveMQ or Mosquitto), encrypted with a key derived from the room code. The relay can see that two connections are talking, but not what they say. What is sent to your friend is your game name, your keep and your moves. Share codes only with the person you want to play. **Fair fight** sets both keeps and heroes to the same level.

This relies on those free services being up. It suits friendly games, not competition: each Mac trusts the other.

## Updates

**Settings > Updates**, or **Check for Updates…** in the app menu. The game also looks once at start-up and shows a note when a new version is out.

An update is installed only if it comes over HTTPS from this repository's releases, is signed with the developer's update key (Ed25519), matches the SHA-256 GitHub reports for it, has the same app identifier and a newer version number, and passes macOS's integrity check. The private key is not in this repository, so publishing a release here is not enough to get an update installed.

This covers updates, not the first install: a `.dmg` downloaded by hand is only as trustworthy as the page it came from.

## Your data

- Save: `~/Library/Application Support/Rumblekeep/save.json` (with a backup beside it)
- Log: `~/Library/Logs/Rumblekeep/game.log`

Nothing is collected or sent anywhere, apart from the update check and online play described above.

## Tweaking it

The game is plain JavaScript, HTML and CSS with no packages to install. The Mac app is a small Swift wrapper. You need Apple's command line tools, and Node for the tests.

```bash
npm run serve          # play in a browser at http://localhost:5178
npm test               # rules, economy and 300 random battles
bash scripts/install.sh  # build and put it in Applications
```

`bash scripts/selftest.sh` starts the built app, fires a shot with a mouse drag and saves a picture. For a picture of every screen, run the app with `--data-dir <empty folder> --tour <folder>`, adding `--size 1040x680` to check the smallest window.

To try changes in the installed app without rebuilding, quit it and point it at your `web` folder:

```bash
open -a Rumblekeep --args --web "$PWD/web"
```

Where to look:

| To change | Edit |
| --- | --- |
| Hero damage and shots | `web/js/core/data/heroes.js` |
| Wheels, perks, rings, worlds | `web/js/core/data/` |
| Prices, rewards, ranks | `web/js/core/economy.js` |
| Quests, chests, season | `web/js/core/quests.js`, `chests.js`, `season.js` |
| Computer opponent | `web/js/core/ai.js` |
| Looks | `web/js/render/`, `web/css/style.css` |
| Sound and music | `web/js/audio/sound.js` |
| Mac window, menus, updater | `mac/Sources/` |

`node tests/sim.mjs 20` plays computer against computer, which is handy after balance changes.

### Releasing an update

1. Put the new number in `VERSION`.
2. Add a `## <number>` section to `CHANGELOG.md`. Those are the release notes players see.
3. Commit, then run `bash scripts/release.sh`.

It tests, builds, checks the app starts, signs the download and publishes. Installed copies then offer the new version.

### The signing key

Releasing needs the private key in `~/.config/rumblekeep/update-signing.key` (or set `RUMBLEKEEP_SIGNING_KEY`). **Keep a copy somewhere safe**, such as a password manager, and never commit it. To put it on the clipboard:

```bash
pbcopy < ~/.config/rumblekeep/update-signing.key
```

If it is lost, installed copies cannot accept new updates. Make a new one with `swift scripts/sign.swift keygen <file>`, put the printed public key in `mac/Sources/UpdateKey.swift`, and install that version by hand once. A fork needs its own key the same way, and its own feed address in `mac/Sources/Options.swift`.
