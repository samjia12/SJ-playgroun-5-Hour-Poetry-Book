# 5-Hour Poetry Book

A polished static microsite that turns weekend road-trip inspiration into a swipeable digital poetry book.

## Stack

- Semantic HTML
- Modern CSS
- Vanilla JavaScript
- Local JS data for 20 poems
- Local SVG placeholder artwork for every scene

## Run locally

Open `index.html` directly in a browser, or serve the folder with a static server:

```bash
python3 -m http.server 4187
```

Then visit `http://127.0.0.1:4187`.

## Project structure

```text
index.html
styles.css
script.js
data/poems.js
assets/favicon.svg
assets/images/
```

## Swapping the placeholder images

Each poem entry in `data/poems.js` points to a local image file in `assets/images/scene-XX.svg`.

To replace placeholders with final cinematic stills later:

1. Export or save your final image into `assets/images/`
2. Update the matching `image` field inside `data/poems.js`
3. Keep the existing `imagePrompt` field as creative metadata for future image generation

## Features

- Editorial hero cover and closing section
- Horizontal swipe / drag poetry-book navigation
- Keyboard and button navigation
- Web Speech API read-aloud controls
- Shuffle page and copy quote actions
- Responsive layout for desktop and mobile
- Light / Dusk ambient mode toggle
