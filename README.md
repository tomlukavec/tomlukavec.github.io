# tomlukavec.github.io

Personal website, portfolio and blog of Tomáš Lukavec, analytics engineer.

**Live:** https://tomlukavec.github.io/

## How it is built

Plain static HTML, one stylesheet and two scripts. No framework and no build step.
GitHub Pages serves the site straight from the root of the `main` branch, and
`.nojekyll` switches off the Jekyll build.

```
index.html          home: hero, featured project, list of posts
portfolio/          projects
about/              about me
spz-na-prani/       project write-up: Custom license plates, EN and CS (2026)
students-abroad/    post: Students abroad, CU Denver (2023)
hello_world/        post: Hello World! (2022)
styles.css          all styles, design tokens at the top
hero-bg.js          animated background: a live streamgraph of traffic by channel (WebGL2)
hero-canvas.js      name glitch, scroll reveal, reading progress, language switch, cookie consent
assets/img/         images and favicons
```

The previous Jekyll version of the site is kept in git under the tag
`jekyll-archive`.

## Run locally

```bash
python3 -m http.server 4000
# open http://localhost:4000
```

The pages use root-relative paths (`/styles.css`), so open them through a local
server, not as files.

## Add a post

1. Copy one of the post folders (for example `hello_world/`) to a new folder
   named after the URL slug.
2. Update the `<title>` and Open Graph tags, the title, the publish date
   (`<time datetime="YYYY-MM-DD">`), the reading time, the cover image and the
   content inside `.article-content`.
3. Add a card to `.post-grid` on `index.html` and update the post count.

## Analytics

Google Tag Manager (`GTM-WXMFMXT`) with Google Consent Mode v2. Analytics
storage stays denied until the visitor accepts the cookie banner. The choice is
stored in `localStorage` under `tl_cookie_consent` and can be changed from the
"Cookie settings" button in the footer.

## Design

Dark background with a live streamgraph (history, a dashed "now" line and a
dotted forecast), warm paper cards and the Kadwa, Lora and JetBrains Mono
typefaces. Cyan and magenta belong to the brand only (logo, tagline, chart);
everything else stays neutral.

---

© 2026 Tomáš Lukavec
