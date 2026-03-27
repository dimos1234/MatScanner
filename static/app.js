/* --------------------------------------------------------
   Cut-Plan Optimizer — Frontend logic
   -------------------------------------------------------- */

const COLOURS = [
    "#6ca89b", "#e8a87c", "#85a5c4", "#d4a5a5", "#a3b18a",
    "#c9b1d0", "#f0c987", "#89b0ae", "#ddb892", "#b5c7a3",
    "#c2a0d2", "#e6c88a", "#8fb3b0", "#d1a68c", "#a8c5a0",
];
const SCRAP_COLOUR = "#e8e8e8";

// ---- Cuts table management ------------------------------------------------

function addRow(length = "", qty = "") {
    const tbody = document.getElementById("cuts-body");
    const tr = document.createElement("tr");
    tr.innerHTML = `
        <td><input type="number" class="cut-length" value="${length}" min="0.1" step="0.1" placeholder="0.0"></td>
        <td><input type="number" class="cut-qty" value="${qty}" min="1" step="1" placeholder="0"></td>
        <td><button class="btn-remove" onclick="this.closest('tr').remove()" title="Remove row">&times;</button></td>
    `;
    tbody.appendChild(tr);
}

function getCuts() {
    const rows = document.querySelectorAll("#cuts-body tr");
    const cuts = [];
    rows.forEach(row => {
        const length = parseFloat(row.querySelector(".cut-length").value);
        const qty = parseInt(row.querySelector(".cut-qty").value, 10);
        if (length > 0 && qty > 0) {
            cuts.push({ length, qty });
        }
    });
    return cuts;
}

// ---- Optimization ---------------------------------------------------------

async function optimize() {
    const errorEl = document.getElementById("error-banner");
    const resultsEl = document.getElementById("results");
    errorEl.style.display = "none";
    resultsEl.style.display = "none";

    const stockLength = parseFloat(document.getElementById("stock-length").value);
    const cuts = getCuts();

    if (!stockLength || stockLength <= 0) {
        showError("Enter a valid stock length.");
        return;
    }
    if (cuts.length === 0) {
        showError("Add at least one cut.");
        return;
    }

    const btn = document.getElementById("btn-optimize");
    btn.disabled = true;
    btn.textContent = "Working...";

    try {
        const resp = await fetch("/optimize", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stock_length: stockLength, cuts }),
        });

        const data = await resp.json();

        if (!resp.ok) {
            showError(data.error || "Something went wrong.");
            return;
        }

        renderResults(data);
    } catch (err) {
        showError("Could not reach the server.");
    } finally {
        btn.disabled = false;
        btn.textContent = "Optimize Cut Plan";
    }
}

function showError(msg) {
    const el = document.getElementById("error-banner");
    el.textContent = msg;
    el.style.display = "block";
}

// ---- Render results -------------------------------------------------------

function renderResults(data) {
    // Metrics
    document.getElementById("metric-pieces").textContent = data.total_pieces;
    document.getElementById("metric-yield").textContent = data.yield_pct + "%";
    document.getElementById("metric-waste").textContent = data.total_waste + " ft";

    // Chart
    renderChart(data);

    // Floor cut sheet
    renderSheet(data);

    document.getElementById("results").style.display = "block";
    document.getElementById("results").scrollIntoView({ behavior: "smooth" });
}

function renderChart(data) {
    const traces = [];
    let colourIdx = 0;

    data.pieces.forEach(piece => {
        const yLabel = "Piece " + piece.id;
        let offset = 0;

        piece.cuts.forEach(cut => {
            const colour = COLOURS[colourIdx % COLOURS.length];
            traces.push({
                type: "bar",
                orientation: "h",
                y: [yLabel],
                x: [cut],
                base: [offset],
                marker: { color: colour },
                text: [cut + " ft"],
                textposition: "inside",
                insidetextanchor: "middle",
                hovertemplate: "Cut: " + cut + " ft<extra>" + yLabel + "</extra>",
                showlegend: false,
            });
            offset += cut;
            colourIdx++;
        });

        if (piece.scrap > 0) {
            traces.push({
                type: "bar",
                orientation: "h",
                y: [yLabel],
                x: [piece.scrap],
                base: [offset],
                marker: { color: SCRAP_COLOUR },
                text: ["Scrap " + piece.scrap.toFixed(1) + " ft"],
                textposition: "inside",
                insidetextanchor: "middle",
                hovertemplate: "Scrap: " + piece.scrap.toFixed(1) + " ft<extra>" + yLabel + "</extra>",
                showlegend: false,
            });
        }
    });

    const layout = {
        barmode: "stack",
        xaxis: {
            title: "Length (ft)",
            range: [0, data.stock_length * 1.02],
        },
        yaxis: {
            autorange: "reversed",
        },
        height: Math.max(260, data.pieces.length * 56 + 80),
        margin: { l: 80, r: 20, t: 16, b: 44 },
        paper_bgcolor: "transparent",
        plot_bgcolor: "transparent",
        font: { family: "Inter, sans-serif", size: 13 },
    };

    Plotly.newPlot("chart", traces, layout, { responsive: true, displayModeBar: false });
}

function renderSheet(data) {
    const tbody = document.getElementById("sheet-body");
    tbody.innerHTML = "";

    let prevPiece = "";
    data.sheet.forEach(row => {
        const tr = document.createElement("tr");
        if (row.piece !== prevPiece && prevPiece !== "") {
            tr.classList.add("piece-start");
        }
        prevPiece = row.piece;
        tr.innerHTML = `
            <td>${row.piece}</td>
            <td>${row.cut_num}</td>
            <td>${row.length} ft</td>
            <td>${row.start} ft</td>
            <td>${row.end} ft</td>
        `;
        tbody.appendChild(tr);
    });
}

// ---- Init default rows on load -------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
    addRow(12, 2);
    addRow(7, 4);
    addRow(5, 5);
    addRow(3, 3);
});
