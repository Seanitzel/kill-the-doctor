# KTD 3.42

## Starting an assignment

The mobile build prepares the opening view before play and compiles graphics for other floors when they are visited. The menu builds only the ground floor. Mobile anti-aliasing uses FXAA with single-sample render targets.

If startup loses WebGL or the first gameplay frame cannot render, the game replaces the affected graphics context and retries the same assignment with lighter graphics. The fallback uses fewer graphics resources and keeps the saved quality preference. If the browser reloads while startup is pending, the next attempt in that tab starts with lighter graphics.

## Verification

The iPhone-sized WebKit checks cover context loss during the first gameplay frame, context loss just after the first frame, and reloading while preparation is pending.
