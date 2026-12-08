# Productivity Dashboard

A single-page productivity web app built with plain HTML, CSS and JavaScript. No build step, no frameworks, no API keys.

## Features

| Feature | What it does | Browser features |
|---|---|---|
| Dashboard Navigation | Card grid; one feature open at a time; Back button, `Esc` key and browser Back all return home | DOM, events, History API |
| Todo List | Add, mark important ★, complete, delete, filter, clear completed | Local Storage, event delegation |
| Daily Planner | 24 hourly slots, auto-save while typing, current hour highlighted, resets each new day | Local Storage, Date |
| Motivation Quote | Live quote from an API with loading state, copy button and offline fallback quotes | Fetch API |
| Pomodoro Timer | Work / Short / Long modes, Start-Pause-Reset, progress ring, sound + notification, custom durations, auto-start option, daily session count, `Space` to start/pause | setInterval |
| Weather Widget | Geolocation weather (temp, feels-like, humidity, wind, precipitation), city search, fallback to New Delhi if location is denied | Fetch API, Geolocation |
| Date & Time | Live clock with 12h/24h toggle | Date, setInterval |
| Dynamic Background | Gradient changes for morning / afternoon / evening / night, rechecked every minute | Date, CSS variables |
| Theme Switch | Light/Dark, saved and applied before first paint (no flash) | CSS variables, Local Storage |
| Daily Goals | Add, complete, delete goals with progress bar and "X of Y completed" | Local Storage |

## Run it

Open `index.html` directly in a browser, or serve the folder (recommended so geolocation works reliably):

```bash
cd productivity-dashboard
python -m http.server 5500
```

Then visit `http://localhost:5500`. VS Code "Live Server" works too.

## APIs used (free, no key needed)

- Weather: [Open-Meteo](https://open-meteo.com/) forecast + geocoding API
- Reverse geocoding (city name): BigDataCloud client API
- Quotes: [DummyJSON quotes](https://dummyjson.com/docs/quotes), with a second API and built-in offline quotes as fallbacks

## Project structure

```
productivity-dashboard/
├── index.html      structure of dashboard and all feature sections
├── style.css       layout, light/dark theme variables, time-of-day backgrounds, responsive rules
├── script.js       navigation, features, Local Storage, API calls, timers
└── assets/
    ├── icons/      SVG logo and feature card icons
    └── fonts/      place custom font files here (Inter & JetBrains Mono load from Google Fonts)
```

## Local Storage keys

`pd-theme`, `pd-todos`, `pd-goals`, `pd-planner`, `pd-clock-format`, `pd-weather-city`, `pd-pomodoro-settings`, `pd-pomodoro-sessions`
