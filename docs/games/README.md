# AUREON multi-game source catalog

**Game count:** user-confirmed greater than five (at least six).  
**Source inventory:** incomplete. This repository currently exposes one identifiable 5×3 slot demo in `index.html`; separate source files for the other games have not yet been located in this branch. The three worlds in that demo are not counted as separate game engines.

Create one copy of [GAME-MANIFEST-TEMPLATE.md](GAME-MANIFEST-TEMPLATE.md) for every distinct game. Do not invent names, rules, probabilities, paytables or source locations.

| Catalog ID | Game name | Source path/repository | Manifest | Status |
|---|---|---|---|---|
| AUC-GAME-001 | 5×3 slot demo | `index.html` + `hyper-function` | [AUC-GAME-001-SLOT-DEMO.md](AUC-GAME-001-SLOT-DEMO.md) | DEMO_SOURCE_INVENTORIED |
| AUC-GAME-002 | Not yet located | Unknown | Not created | SOURCE_NOT_LOCATED |
| AUC-GAME-003 | Not yet located | Unknown | Not created | SOURCE_NOT_LOCATED |
| AUC-GAME-004 | Not yet located | Unknown | Not created | SOURCE_NOT_LOCATED |
| AUC-GAME-005 | Not yet located | Unknown | Not created | SOURCE_NOT_LOCATED |
| AUC-GAME-006 | Not yet located | Unknown | Not created | SOURCE_NOT_LOCATED |
| AUC-GAME-007+ | Additional games | Unknown | Not created | SOURCE_NOT_LOCATED |

The catalog is intentionally open-ended. Add rows for every additional game; never impose a five- or six-game cap.

## Shared integration rule

All games use the same shared adapter, round controller, verified randomness, treasury, player-protection and settlement infrastructure. Only game-specific immutable rules and deterministic outcome logic are implemented per adapter. The shared suite is run with `npm run test:game-integration`; each game must also supply its own exhaustive math and edge-case tests.

No production adapter is currently evidenced by this source inventory. A green shared-platform test run does not mean every game has been integrated or approved for real-value play.
