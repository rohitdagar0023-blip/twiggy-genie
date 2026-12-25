# Twiggy Genie Local Image Library

All curated photographs and brand assets live locally in this directory.

| Folder | Purpose | Policy |
| --- | --- | --- |
| `brand/` | Twiggy Genie logo mark & wordmark | Original brand assets only |
| `hero/` | Editorial homepage hero photography | Licensed high-res local photos |
| `cuisines/` | 8 cuisine fallback photos | Used for cuisine rails & restaurant fallbacks |
| `dishes/` | 46 base dish photos + `default-food.jpg` | Covers all 3,000 dataset variants via normalization |
| `restaurants/` | Reserved for verified real restaurant photos only | **Do NOT invent logos or fake interiors** |
| `states/` | Empty cart, empty orders, closed, and error SVGs | Consistent warm orange/cream/charcoal palette |
| `illustrations/` | Genie concierge editorial illustrations | Original vector/editorial art |

See `frontend/src/data/dish-image-map.json`, `frontend/src/data/image-credits.json`, and `docs/IMAGE_AUDIT.md`.
Never allow LLM-supplied or random external image URLs.
