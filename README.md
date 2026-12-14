# Proof of Install

When an installer fits a pump controller or a smart bulb at someone's house, the office finds out it's done when he phones in, maybe with a photo on WhatsApp. Payment waits on that call. I've seen this with the people who do installation work for us in Kopargaon, and it's slow for everyone.

The device already knows when it has been installed: it powers up at a new place and something starts drawing current through it. Proof of Install lets the device say so itself.

1. The job is a Jira ticket labelled `install`.
2. On the bench, the device makes an Ed25519 key on first power-up and prints the public key. Someone pastes the device ID and key into the Proof of install panel on the ticket.
3. At the site, the device boots, gets the time over NTP, measures load current, and signs `poi1|device|ticket|firmware|mA|unix time`. It posts that to the app's Forge web trigger.
4. The app checks the signature against the key registered for that ticket, the clock, and that the load is drawing at least 20 mA. Then it comments on the ticket and moves it to "Installed, verified" if the workflow has that status.
5. A Rovo agent answers questions like "which installs this week are still waiting on first boot" and "which installer has the most open jobs".

A record signed by any other key, for another ticket, with an edited reading, or sent a second time is turned away and leaves the ticket alone.

## What's here

| Path | What it is |
| --- | --- |
| `manifest.yml` | Forge app: web trigger, Jira issue panel (UI Kit), Rovo agent with one action |
| `src/record.js` | The signed text, signature check and the rules for accepting a record |
| `src/installs.js` | Receiving a boot, linking a device, panel state, the Rovo listing |
| `src/forge.js` | The only file that calls Forge storage and the Jira REST API |
| `src/webtrigger.js`, `src/panel.js`, `src/rovo.js` | Thin Forge entry points |
| `src/frontend/panel.jsx` | The issue panel |
| `firmware/first_boot/` | ESP32-C3 sketch that makes the key, measures current and posts the signed record |
| `sim/device.js` | Command-line stand-in for the device |
| `sim/demo.js` | The whole flow with Jira and storage replaced by printouts |

## Running it

```
npm install
npm test        # 13 tests
npm run demo    # output saved in demo/demo_output.txt
```

Firmware, with arduino-cli and the rweather Crypto library:

```
arduino-cli lib install Crypto
cp firmware/first_boot/config.example.h firmware/first_boot/config.h   # fill in WiFi, web trigger URL, device ID, ticket
arduino-cli compile --fqbn esp32:esp32:esp32c3 firmware/first_boot
```

It compiles to about 1.1 MB (84% of the default partition). The current reading assumes an ACS712-05B on GPIO2 through a 2:3 divider. It hasn't run on a board yet.

## Putting it on a Jira site

This needs an Atlassian account and a free developer site.

```
npx @forge/cli login
npx @forge/cli register          # replaces the placeholder app id in manifest.yml
npx @forge/cli deploy
npx @forge/cli install           # pick the Jira site
npx @forge/cli webtrigger        # prints the URL for config.h or sim/device.js
```

Then add an "Installed, verified" status to the install workflow, create a ticket with the `install` label, link a device in the panel, and run `node sim/device.js boot SR-12 180 <webtrigger url>`.

## Limits

- Anyone holding a registered device can boot it on a desk with a heater plugged in and pass the current check. The record proves the device ran with a load, not where.
- TLS certificate checks are off on the device. The record is signed, so a man in the middle can read it but can't change it.
- The device sends one record per lifetime. Moving it to a new job means clearing its flash.
