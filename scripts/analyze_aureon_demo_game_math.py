#!/usr/bin/env python3
"""Exact finite-outcome audit of the current AUREON 5x3 demo slot server game.

Uses only the Python standard library. This is an analysis tool, not production
randomness, payout, contract, or AUC game code.
"""
from fractions import Fraction
from itertools import product

SYMBOLS = ("diamond", "orb", "moon", "key", "coin", "star", "joker")
PAYOUTS = {
    "diamond": Fraction(52, 10),
    "orb": Fraction(39, 10),
    "moon": Fraction(325, 100),
    "key": Fraction(26, 10),
    "coin": Fraction(195, 100),
    "star": Fraction(13, 10),
}

def uniform_index_probabilities(maximum: int):
    if not isinstance(maximum, int) or maximum <= 0:
        raise ValueError("maximum must be a positive integer")
    # secureRandomIndex uses rejection sampling, so every accepted index
    # has exactly equal probability (no modulo-reduction bias).
    return tuple(Fraction(1, maximum) for _ in range(maximum))


def row_multiplier(row):
    best = Fraction(0)
    for target, coefficient in PAYOUTS.items():
        col = 0
        while col < 5:
            if row[col] not in (target, "joker"):
                col += 1
                continue
            begin = col
            while col < 5 and row[col] in (target, "joker"):
                col += 1
            run = col - begin
            if run >= 3:
                has_joker = "joker" in row[begin:col]
                value = coefficient * (run - 2) * (2 if has_joker else 1)
                best = max(best, value)
    return best


def exact_row_distribution():
    # Mirrors secureRandomIndex(10_000) < 550, then secureRandomIndex(6).
    # Both bounded draws use rejection sampling and are exactly uniform.
    threshold_probabilities = uniform_index_probabilities(10_000)
    joker_probability = sum(threshold_probabilities[:550])
    six_way_probabilities = uniform_index_probabilities(6)

    symbol_probabilities = {"joker": joker_probability}
    for i, symbol in enumerate(SYMBOLS[:-1]):
        symbol_probabilities[symbol] = (
            (1 - joker_probability) * six_way_probabilities[i]
        )

    distribution = {}
    for row in product(SYMBOLS, repeat=5):
        probability = Fraction(1)
        for symbol in row:
            probability *= symbol_probabilities[symbol]
        multiplier = row_multiplier(row)
        distribution[multiplier] = distribution.get(multiplier, Fraction(0)) + probability

    assert sum(distribution.values()) == 1
    return joker_probability, distribution


def expected_whole_credit_payout(stake, selected_lines, distribution):
    # Mirrors exact rational stake allocation and integer-floor settlement.
    expected = Fraction(0)
    entries = tuple(distribution.items())
    for rows in product(entries, repeat=selected_lines):
        probability = Fraction(1)
        raw_total = Fraction(0)
        for multiplier, row_probability in rows:
            probability *= row_probability
            raw_total += Fraction(stake, selected_lines) * multiplier
        expected += probability * (raw_total.numerator // raw_total.denominator)
    return expected


def main():
    joker_probability, distribution = exact_row_distribution()
    expected_multiplier = sum(
        multiplier * probability for multiplier, probability in distribution.items()
    )
    maximum_multiplier = max(distribution)
    assert joker_probability == Fraction(11, 200)
    assert expected_multiplier == Fraction(2583665170437, 3200000000000)
    assert maximum_multiplier == Fraction(156, 5)

    print("AUREON 5x3 DEMO slot exact finite-outcome audit (not AUC-approved)")
    print(f"five-cell row states: {len(SYMBOLS) ** 5}")
    print(f"distinct row payout multipliers: {len(distribution)}")
    print(f"exact Joker probability: {joker_probability} ({float(joker_probability):.12%})")
    print(f"unrounded expected return: {float(expected_multiplier):.10%}")
    print(f"maximum row multiplier: {maximum_multiplier} ({float(maximum_multiplier):.4f}x)")
    print()
    print("stake,selected_rows,expected_whole_credit_return,expected_RTP,max_win")
    all_rtps = []
    for stake in (5, 10, 20, 25, 50, 100, 250, 500, 1000):
        for selected_lines in (1, 2, 3):
            expected = expected_whole_credit_payout(stake, selected_lines, distribution)
            max_win = (maximum_multiplier * stake).numerator // (
                maximum_multiplier * stake
            ).denominator
            all_rtps.append(expected / stake)
            print(
                f"{stake},{selected_lines},{float(expected):.10f},"
                f"{float(expected / stake):.10%},{max_win}"
            )

    minimum_rtp = min(all_rtps)
    maximum_rtp = max(all_rtps)
    assert minimum_rtp == Fraction(2086190406485728707427950065266522141179, 2684354560000000000000000000000000000000)
    assert maximum_rtp == Fraction(2583665170437, 3200000000000)
    print(f"whole-credit RTP range: {float(minimum_rtp):.10%} to {float(maximum_rtp):.10%}")


if __name__ == "__main__":
    main()
