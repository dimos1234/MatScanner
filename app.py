"""
Construction Material Cut-Plan Optimizer
Flask backend with FFD bin-packing algorithm.
"""

from flask import Flask, render_template, request, jsonify
from dataclasses import dataclass, field

app = Flask(__name__)


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------
@dataclass
class StockPiece:
    """One standard-length stock piece and its placed cuts."""
    piece_id: int
    stock_length: float
    cuts: list[float] = field(default_factory=list)

    @property
    def used(self) -> float:
        return sum(self.cuts)

    @property
    def remaining(self) -> float:
        return self.stock_length - self.used


# ---------------------------------------------------------------------------
# First Fit Decreasing algorithm
# ---------------------------------------------------------------------------
def first_fit_decreasing(
    stock_length: float,
    cuts: list[float],
) -> list[StockPiece]:
    """Place cuts into bins of stock_length using FFD."""
    sorted_cuts = sorted(cuts, reverse=True)
    pieces: list[StockPiece] = []

    for cut in sorted_cuts:
        placed = False
        for piece in pieces:
            if piece.remaining >= cut:
                piece.cuts.append(cut)
                placed = True
                break
        if not placed:
            new_piece = StockPiece(
                piece_id=len(pieces) + 1,
                stock_length=stock_length,
            )
            new_piece.cuts.append(cut)
            pieces.append(new_piece)

    return pieces


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.route("/")
def index() -> str:
    return render_template("index.html")


@app.route("/optimize", methods=["POST"])
def optimize():
    data = request.get_json()
    stock_length: float = float(data["stock_length"])
    rows: list[dict] = data["cuts"]

    # Validate
    all_cuts: list[float] = []
    for row in rows:
        length = float(row["length"])
        qty = int(row["qty"])
        if length <= 0 or qty <= 0:
            continue
        if length > stock_length:
            return jsonify({
                "error": f"Cut length {length} ft exceeds stock length {stock_length} ft."
            }), 400
        all_cuts.extend([length] * qty)

    if not all_cuts:
        return jsonify({"error": "No valid cuts provided."}), 400

    # Run FFD
    pieces = first_fit_decreasing(stock_length, all_cuts)

    total_pieces = len(pieces)
    total_used = sum(p.used for p in pieces)
    total_allocated = total_pieces * stock_length
    yield_pct = round((total_used / total_allocated) * 100, 1) if total_allocated else 0.0
    total_waste = round(total_allocated - total_used, 2)

    # Build response
    pieces_data = []
    sheet_rows = []
    for piece in pieces:
        pieces_data.append({
            "id": piece.piece_id,
            "cuts": piece.cuts,
            "scrap": round(piece.remaining, 2),
        })
        offset = 0.0
        for idx, cut in enumerate(piece.cuts, start=1):
            sheet_rows.append({
                "piece": f"Piece {piece.piece_id}",
                "cut_num": idx,
                "length": cut,
                "start": round(offset, 2),
                "end": round(offset + cut, 2),
            })
            offset += cut

    return jsonify({
        "total_pieces": total_pieces,
        "yield_pct": yield_pct,
        "total_waste": total_waste,
        "total_cuts": len(all_cuts),
        "stock_length": stock_length,
        "pieces": pieces_data,
        "sheet": sheet_rows,
    })


if __name__ == "__main__":
    app.run(debug=True, port=5000)
