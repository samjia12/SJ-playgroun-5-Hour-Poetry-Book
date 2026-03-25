# 5-Hour Poetry Book

A polished static microsite that turns weekend road-trip inspiration into a swipeable editorial poetry book.

## Stack

- Semantic HTML
- Modern CSS with custom properties
- Vanilla JavaScript
- Local JS data for 20 poems
- Local SVG placeholder artwork for every scene

No framework, build step, package manager, or dependency is required.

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

## Interaction model

- The experience has three route states:
  - `#cover`
  - `#poem-01` through `#poem-20`
  - `#end`
- The cover opens into the reading flow.
- The reading state includes:
  - sticky top chrome with current index and title
  - previous / next / shuffle controls
  - overview drawer for quick jumping to any poem
  - read aloud controls for the current page
- The closing section keeps `Start Again` and `Share This Book` inside the same flow.

## Hash routes and persistence

- The URL hash updates as the user moves through the book.
- Reloading a deep link restores the correct state.
- If no hash is present, the site restores the last visited route from `localStorage`.
- Theme choice is also persisted in `localStorage`.

## Copy and read-aloud behavior

- `Copy Quote` prefers selected text inside the current poem.
- If no text is selected, it copies the featured line for that poem.
- `Read Aloud` uses the browser Web Speech API.
- Moving to a different page stops the current reading session to avoid overlap.

## Accessibility and UX notes

- Keyboard navigation works with left and right arrow keys.
- The overview drawer can be closed with `Escape`.
- Focus states are preserved and `aria-live` regions announce page and speech changes.
- Reduced-motion users are respected through `prefers-reduced-motion`.

## Swapping the placeholder images

Each poem entry in `data/poems.js` points to a local image file in `assets/images/scene-XX.svg`.

To replace placeholders with final cinematic stills later:

1. Export or save your final image into `assets/images/`
2. Update the matching `image` field inside `data/poems.js`
3. Keep the existing `imagePrompt` field as creative metadata for future image generation

The runtime also adjusts image priority so the active page and nearby pages are favored over distant ones.
