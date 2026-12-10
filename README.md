# Does higher income make a country more democratic?

An interactive website for Problem Set 4, based on Acemoglu, Johnson, Robinson and Yared (2008), "Income and Democracy", *American Economic Review* 98(3): 808–842.

## Pages

| Page | What it shows |
|---|---|
| `index.html` | The question, a globe coloured by democracy or income, Lipset's 1959 "yes" (1990s scatter plot), the 2008 "no", and the paper summary box |
| `experiment.html` | Checkboxes that change the regression, an animated chart, the regression table with three tabs, the money slider, and the exam questions |
| `about.html` | Links to the paper, the replication package and our code, plus a title page of the original paper that links to it |

## Things to fill in

- **Site name and code link:** edit `SITE_CONFIG` at the top of `js/site.js`.

The plain-language summary is in the `summary` section of `index.html`; the exam questions are the three `question-card` blocks in `experiment.html` (equations are written in LaTeX between `\(` `\)` or `\[` `\]`).

## Publish on GitHub Pages (free)

1. Push the contents of this folder to the root of a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then select `main` and `/ (root)`, and save.
4. After a minute or two the site is live at `https://<user>.github.io/<repository>/`.

## Run it locally

Open `index.html` in a browser, or run a small local server:

```
python3 -m http.server 8000
```

then open `http://localhost:8000`.

## Where the numbers come from

`scripts/prep_data.py` reads the authors' replication file (`Income-and-Democracy-Data-AER-adjustment-data.xlsx`) and writes the files in `data/`:

- every checkbox combination on the experiment page is a separate regression, estimated with the same sample (945 observations, 150 countries; 131 countries for the 500-year data) and standard errors clustered as in the authors' code;
- each dot is drawn at its "partialled-out" position, so the slope of the line equals the regression coefficient exactly;
- the estimates match the paper: 0.072 (0.010) comparing countries, 0.010 (0.035) comparing each country with itself, 0.047 (0.023) for the 500-year changes with all historical factors, and 0.181 for the 1990s scatter plot.

The instrumental variable results and the update to 2025 come from our replication report (Tables 1 and 2).

To rebuild the data:

```
pip install pandas numpy openpyxl pycountry
python3 scripts/prep_data.py path/to/Income-and-Democracy-Data-AER-adjustment-data.xlsx data path/to/world-atlas/countries-110m.json
```

## Credits

- Equations: [KaTeX](https://katex.org) (MIT licence), in `vendor/katex/`.
- Charts: [D3](https://d3js.org) (ISC licence) and [TopoJSON client](https://github.com/topojson/topojson-client) (ISC licence), in `vendor/`.
- Country shapes: [world-atlas](https://github.com/topojson/world-atlas), from Natural Earth (public domain).
- Fonts: Archivo, Source Serif 4 and Caveat (SIL Open Font License), in `fonts/`.
