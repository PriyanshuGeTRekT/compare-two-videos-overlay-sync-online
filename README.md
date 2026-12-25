<div align="center">

<img src="docs/icon.png" width="96" alt="MoveGhost icon">

# MoveGhost

**Compare two videos: overlay them, sync them on the same moment and see exactly where they differ**

Your golf swing on top of a reference swing, your dance on top of the original. Free, in the browser, nothing uploaded.

**[Open MoveGhost](https://priyanshugetrekt.github.io/compare-two-videos-overlay-sync-online/)** · [How to use it](#quick-start) · [FAQ](#faq) · [Report a bug](https://github.com/PriyanshuGeTRekT/compare-two-videos-overlay-sync-online/issues/new)

[![Tests](https://img.shields.io/github/actions/workflow/status/PriyanshuGeTRekT/compare-two-videos-overlay-sync-online/test.yml?branch=main&style=flat-square&label=tests)](https://github.com/PriyanshuGeTRekT/compare-two-videos-overlay-sync-online/actions/workflows/test.yml)
[![Stars](https://img.shields.io/github/stars/PriyanshuGeTRekT/compare-two-videos-overlay-sync-online?style=flat-square&color=ff5a48)](https://github.com/PriyanshuGeTRekT/compare-two-videos-overlay-sync-online/stargazers)
[![License: MIT](https://img.shields.io/github/license/PriyanshuGeTRekT/compare-two-videos-overlay-sync-online?style=flat-square&color=ff5a48)](LICENSE)
![Runs in the browser](https://img.shields.io/badge/runs%20in-the%20browser-0b8fa3?style=flat-square)
![No install](https://img.shields.io/badge/-no%20install-0b8fa3?style=flat-square)
![Nothing uploaded](https://img.shields.io/badge/-nothing%20uploaded-0b8fa3?style=flat-square)

<a href="https://priyanshugetrekt.github.io/compare-two-videos-overlay-sync-online/"><img src="docs/banner.png" width="100%" alt="MoveGhost: two golf swings laid over each other, one cyan, one coral, white where they match"></a>

</div>

## Why

You filmed your swing, your dance step or your trick, and you have a clip of how it should look. Side by side, your eyes jump between two pictures and small mistakes slip through. And the clips never start at the same time. MoveGhost lines both up on a moment you choose, such as ball contact, and lays one over the other in two colours: clip A cyan, clip B coral, white where both bodies are in the same place.

## What you get

- **Sync on a moment, not on the start** - mark the same key moment in each clip. Both stay locked to it at every speed, in every loop and in every frame step.
- **A real two-colour ghost** - MoveGhost finds what moves in front of a still background, so you see two bodies and not two muddy pictures. There is also a mode for moving cameras and one with the true colours.
- **Four views** - side by side, ghost with a strength slider, wipe with a line you drag, and difference.
- **Fit one clip on the other** - move, scale, turn, mirror and change the tempo, or press *Fit B on A for me*: same height, feet on the same spot.
- **A jog wheel instead of tiny buttons** - one line on the wheel is one frame. Speed from 0.1x to 1x, and a loop you drag on the time line.
- **It shows you where to look** - a curve over the time line shows how far apart the two bodies are. One button jumps to the biggest gap in the loop.
- **Draw and save** - lines with their angle, circles, a picture up to 1920 pixels, and a video of the loop where the browser can record one.

## Open it

| Where | How |
|---|---|
| Phone, tablet, laptop or PC | **[Open MoveGhost](https://priyanshugetrekt.github.io/compare-two-videos-overlay-sync-online/)**. There is nothing to install and no account |
| Your own copy | Download this repo and open `index.html`, see [Run it yourself](#run-it-yourself) |

## Screenshots

| | |
|---|---|
| <img src="docs/ghost.png" alt="Ghost view of two golf swings" width="420"> | <img src="docs/side.png" alt="Side by side view" width="420"> |
| Ghost: cyan is clip A, coral is clip B, white is both | Side by side, locked on contact |
| <img src="docs/difference.png" alt="Difference view" width="420"> | <img src="docs/mark.png" alt="Marking the moment in clip A" width="420"> |
| Difference: only what does not match lights up | Turn the wheel to the moment, press *This is it* |
| <img src="docs/phone.png" alt="On a phone-size screen" width="220"> | <img src="docs/draw.png" alt="A line and a circle drawn on the skate example" width="420"> |
| On a phone-size screen | Lines with their angle, and circles |

The clips in these pictures are the examples that the page draws itself. No real person was filmed.

## Quick start

1. Press **Open your two clips** and pick both files. The first one is A, the second is B. You can also drop them on the page.
2. Turn the wheel until clip A shows the moment, for example the club meets the ball. Press **This is it**. Do the same for clip B.
3. Press **Fit B on A for me**, or drag clip B in the picture. Mirror it if one clip was filmed in a mirror.
4. Press play, lower the speed, and look at the curve: where it is high, the bodies are far apart.

Keys: `Space` play · `←` `→` one frame, with `Shift` ten · `Home` go to the moment · `1` to `4` views · `M` mark again · `[` `]` loop start and end · `G` biggest gap · `H` `D` `C` hand, line, circle · `Alt`+arrows move clip B · `Ctrl+Z` undo

### Film it so the two clips line up

- Put the phone on something that does not move, at the same spot, height and angle for both clips.
- Leave the picture empty for a second before you walk in. Then use **Colours > Pick an empty frame** for each clip. Now the whole body is picked up, also the parts that stand still.
- Film with 60 frames per second or more if you can.
- Filmed one of them in slow motion? Set **Tempo of B**.

## How it works

- **Sync** ([engine.js](js/engine.js)): time is counted from your marked moment. While files play, MoveGhost keeps the last pictures of both clips in memory with their exact times, and only shows pairs that belong together. If the device drops frames, both clips wait for each other, or stop for a moment and start again together.
- **Moving body** ([clips.js](js/clips.js), [stage.js](js/stage.js)): the empty background is the middle value of 13 pictures spread over the clip, or the empty frame you pick. What differs from it is the body. The colours are mixed on the graphics chip with WebGL 2.
- **Gap curve**: the share of both body outlines that does not overlap. It compares outlines on the picture. It does not know your joints and does not judge technique.

No libraries, no build step.

## FAQ

**Is it really free? Do my videos get uploaded?**
It is free, without account or ads. The videos stay on your device. The page has no server for them, and its own rules (`connect-src 'none'`) forbid it to send data.

**Is this a Kinovea alternative?**
For laying two clips over each other and stepping through them, yes, and it runs in a browser. Kinovea does much more: tracking, measuring, many drawing tools. If you need that on Windows, use Kinovea.

**Why is only part of the body coloured?**
Parts that never move look like background. Use *Pick an empty frame*, or switch to *Whole picture*.

**Can I use it with a moving camera?**
Side by side, wipe and *Whole picture* work. *Moving body*, the trails and the curve need a still camera.

**Which files work?**
What your browser can play. MP4 with H.264 is the safe choice. HEVC clips from an iPhone open in some browsers only.

## Troubleshooting

| Problem | What to do |
|---|---|
| "This browser cannot read this file" | Export or share the clip as MP4 (H.264) and open that |
| The colours are swapped in *Whole picture* | The person is darker than the background. Press *A is darker than its background* or the same for B |
| Too much or too little is coloured | Move **Body pick-up** in *Colours* |
| *Fit B on A for me* is off | Pick an empty frame in both clips first, or go to a frame in which the whole body is visible |
| Playback stops and starts | The device cannot keep up, so both clips wait for each other. Close other heavy programs, or use a lower speed. Frame step does not depend on this |
| Save video says it is not possible | That browser cannot record from a page. Save pictures, or use the screen recording of your device |

## What has been tested

- **Tested:** Chrome on Windows, at 1440 x 900 and in a phone-size window (390 x 844). An automatic test opens two MP4 files with 30 and 60 frames per second, reads frame numbers out of the shown picture, and checks that the contact frames meet at 0.1x, 0.25x, 0.5x and 1x, over ten loops at 0.5x and 1x. The three examples are checked the same way at four speeds and over ten loops. It also opens empty and broken files, chooses other clips while files are still opening, and checks the keys. By hand: 1920 x 1080 and 375 x 660, upright clips, a WebM clip, a half-second clip next to a 20-second one, very long file names, and saving a video in the phone-size window.
- **Not tested yet:** real phones and tablets, Safari, Firefox, Edge, and clips of real people. The test clips are drawn figures, so expect rougher edges with filmed clips.
- **Known limits:** files pause for a moment when the loop starts again. Clips play without sound. Clips are shown at up to 1280 pixels. Saved videos are recorded in real time.

## Privacy

Everything happens on your device. The page remembers your settings and, for pairs you already used, the file names, moments, fit and lines in the local storage of your browser, not the videos. There is no tracking.

## Run it yourself

It is plain HTML, CSS and JavaScript.

```bash
git clone https://github.com/PriyanshuGeTRekT/compare-two-videos-overlay-sync-online.git
cd compare-two-videos-overlay-sync-online
npx serve .
```

Then open the address it prints. You can also open `index.html` directly.

Tests:

```bash
node test/engine.test.js
# in a real Chrome, needs playwright-core:
npm install --no-save playwright-core
node test/browser.test.js
```

## More free tools by PriyanshuGeTRekT

| Tool | What it does |
|---|---|
| [LateMirror](https://github.com/PriyanshuGeTRekT/delayed-mirror-video-delay-app) | A delayed mirror for dance, golf, gym and coaching (browser) |
| [SofaShuffle](https://github.com/PriyanshuGeTRekT/furniture-arrangement-generator-room-layout) | Type in your room and furniture, get layouts that really fit (browser) |
| [NegaPeek](https://github.com/PriyanshuGeTRekT/view-old-film-negatives-with-phone) | See old film negatives as real photos (browser) |
| [ShortsCut](https://github.com/PriyanshuGeTRekT/ShortsCut) | Turn horizontal videos into 9:16 Shorts, TikToks & Reels (Windows) |
| [SoundFlip](https://github.com/PriyanshuGeTRekT/SoundFlip) | Switch audio output with one hotkey (Windows) |
| [PingPulse](https://github.com/PriyanshuGeTRekT/PingPulse) | Live ping, jitter & packet-loss monitor (Windows) |
| [MonitorPin](https://github.com/PriyanshuGeTRekT/open-app-on-specific-monitor-windows) | Make any app always open on the monitor you choose (Windows) |
| [DingDetective](https://github.com/PriyanshuGeTRekT/find-usb-device-disconnect-sound-windows) | Find the device behind the random USB disconnect sound (Windows) |
| [SleepWhenDone](https://github.com/PriyanshuGeTRekT/shutdown-pc-when-download-finishes) | Shut down or sleep when a download or program finishes (Windows) |
| [MicLock](https://github.com/PriyanshuGeTRekT/lock-microphone-volume-windows) | Lock your microphone volume so apps can't change it (Windows) |
| [EarGuard](https://github.com/PriyanshuGeTRekT/windows-max-volume-limiter-headphones) | Set a max volume limit per headphone or speaker (Windows) |
| [CursorCage](https://github.com/PriyanshuGeTRekT/lock-mouse-to-monitor-while-gaming) | Lock your mouse to one monitor while gaming (Windows) |
| [SleepSleuth](https://github.com/PriyanshuGeTRekT/why-wont-my-pc-sleep-windows) | Find out why your PC won't sleep and what woke it (Windows) |
| [WinClicker](https://github.com/PriyanshuGeTRekT/WinClicker) | Auto clicker, key presser and macro recorder (Windows) |
| [Brightness Tray](https://github.com/PriyanshuGeTRekT/Universal-Monitor-Brightness-control) | Brightness slider for every monitor (Windows) |
| [LaneFuse](https://github.com/PriyanshuGeTRekT/use-wifi-and-ethernet-at-the-same-time) | Use Wi-Fi, Ethernet and phone data at the same time (Windows, macOS, Linux) |

Videos on the [GET REKT YouTube channel](https://www.youtube.com/channel/UCMAALSgiUMjkYTxhzrQhMsg).

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 PriyanshuGeTRekT. The font Archivo is stored in `fonts/` under the [SIL Open Font License](fonts/OFL.txt).
