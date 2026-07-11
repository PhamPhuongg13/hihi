# VeriAir ESP32 Wokwi Simulator

This project simulates an ESP32 air quality sensor for the VeriAir dashboard demo.

## Parts

- ESP32 DevKit
- DHT22 for temperature and humidity
- Potentiometer on GPIO34 for PM2.5
- Potentiometer on GPIO35 for CO2

## Output

The firmware prints one JSON packet every 3 seconds:

```json
{"deviceId":"VA-FAC-A01","pm25":35,"co2":780,"temperature":31.0,"humidity":68.0,"aqi":72,"status":"Moderate","alert":false}
```

It also prints an `ALERT:` line when PM2.5 is above 75 ug/m3 or CO2 is above 1000 ppm.

## Run in VS Code

1. Install the VS Code extensions:
   - PlatformIO IDE
   - Wokwi Simulator
2. Open this `veriair-esp32` folder in VS Code.
3. Run `PlatformIO: Build`.
4. Open `diagram.json`.
5. Click Start Simulation in the Wokwi diagram view.
6. Open the PlatformIO Serial Monitor.

`platformio.ini` is configured to read Wokwi serial output from:

```ini
monitor_port = rfc2217://localhost:4000
monitor_speed = 115200
```

Keep the Wokwi simulation running before opening the monitor. You should see
startup lines first, then one JSON packet every 3 seconds.

## Run the Dashboard with Wokwi Data

The frontend reads real packets from Wokwi through a small local bridge:

```bash
cd ..
node wokwi_bridge.js
```

Then open:

```text
http://localhost:8787
```

Keep the Wokwi simulation running. The bridge reads serial data from
`localhost:4000`, parses the firmware JSON lines, and streams them to the UI.

## Demo Tip

Move the two potentiometers while the simulation is running:

- PM2.5 knob changes the `pm25` value.
- CO2 knob changes the `co2` value.

Turn either value above the threshold to trigger the alert line.
