# shubhvashishth.github.io

Personal website of Shubham Vashishth: research, work experience and projects.
Live at https://shubhvashishth.github.io

Plain HTML, CSS and JavaScript, with no build step.

| Path | Contents |
|---|---|
| `index.html` | All page content |
| `assets/css/style.css` | Styles, including the dark theme |
| `assets/js/main.js` | Navigation and the simulated LiDAR scan |
| `assets/data/` | Music data for the MelodyMesh explorer |
| `assets/img/` | Portrait, share image, icons and research figures |
| `assets/fonts/` | Self-hosted Barlow font files |
| `assets/papers/` | University reports (PDF) |
| `assets/resume/` | CV (PDF) |

Preview locally:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

After changing the CSS or JavaScript, change the `?v=` value of that file in `index.html`,
so returning visitors get the new version.

Licensed under the [MIT License](LICENSE).
