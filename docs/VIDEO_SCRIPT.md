# Demo video, under 3 minutes

1. (0:00) Phone video of a pump controller box on a wall in Kopargaon, or a bench with an ESP32-C3, an ACS712 and a bulb. Voice: "When an installer finishes a job, we find out when he calls."
2. (0:15) Jira ticket SR-12 "Pump controller, ground tank", status In progress. The Proof of install panel asks for a device. Paste device ID and public key from the serial log. Panel says "Waiting for first boot".
3. (0:45) Power the board with the bulb on its line. Serial monitor shows the signed line and "-> 200".
4. (1:05) Refresh the ticket: the comment from the app, status "Installed, verified", panel shows device, firmware and load.
5. (1:25) Terminal: `node sim/device.js boot SR-12` with a different key, answer 401, ticket untouched. Unplug and replug the board: it stays quiet, and a replayed record gets 409.
6. (1:50) Rovo chat: "Which installs from the last 7 days have no device record?" The agent lists SR-14 and SR-15 with installer names.
7. (2:20) Close on the README's limits section. Voice: "The device says it's installed. Payment can follow that instead of a phone call."
