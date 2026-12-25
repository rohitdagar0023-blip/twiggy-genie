# MCP Inspector Testing Guide (Twiggy Genie)

The official MCP Python SDK v2 server is mounted inside FastAPI at **exact `/mcp`** using **Streamable HTTP** transport with:
- Mandatory per-user `Authorization: Bearer <token>` authentication (works with both `/api/auth/login` and `/api/eval/token` tokens).
- **DNS rebinding protection always enabled** (`allowed_hosts` and `allowed_origins` validated).
- **Exactly 8 tools:** `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

---

## 1. Start the Backend Server

```powershell
cd C:\Users\rohit\.gemini\antigravity\scratch\Twiggy\backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

## 2. Obtain a Bearer Token

```powershell
$tokenResp = Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/api/eval/token" `
  -ContentType "application/json" `
  -Body '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$TOKEN = $tokenResp.token
$TOKEN
```

## 3. Launch MCP Inspector

```powershell
npx @modelcontextprotocol/inspector
```

Open the URL printed by the inspector (default `http://127.0.0.1:6274` — already allowlisted in `MCP_ALLOWED_ORIGINS`).

## 4. Connect to `/mcp`

- **Transport Type:** `Streamable HTTP`
- **URL:** `http://127.0.0.1:8000/mcp`
- **Authentication / Custom Headers:**
  - Header name: `Authorization`
  - Header value: `Bearer <paste $TOKEN>`
- Click **Connect**.

## 5. Verify Discovery & Tool Execution

1. Open **Tools → List Tools** and verify **exactly 8 tools** appear:
   1. `search_restaurants`
   2. `get_menu`
   3. `add_to_cart`
   4. `view_cart`
   5. `preview_order`
   6. `place_order`
   7. `track_order`
   8. `cancel_order`
2. Verify **none** of the tools accept a `user_id` parameter.
3. Run a full flow:
   - `search_restaurants` with `{"city": "Bengaluru", "is_open": true}`
   - `get_menu` with `{"restaurant_id": "R001"}`
   - `add_to_cart` with `{"dish_id": "D0001", "quantity": 1}`
   - `view_cart` with `{}`
   - `preview_order` with `{}` (copy returned `confirmation_token`)
   - `place_order` with `{"confirmation_id": "<token>", "confirmed": true}`
   - `track_order` with `{"order_id": "<order-id>"}`
   - `cancel_order` with `{"order_id": "<order-id>", "reason": "Inspector test"}`
4. Security checks:
   - Calling `add_to_cart` with `{"dish_id": "D0002"}` (nonveg) must fail for a `veg` user.
   - Calling `add_to_cart` with a dish from `R013` (`is_open: false`) must fail.
   - Calling `place_order` with a fake/reused/expired `confirmation_id` must fail.
   - Calling `/mcp` without the `Authorization` header must return `401 Unauthorized`.

## 6. Production (Render) Configuration

Set these environment variables on Render:
- `RENDER_EXTERNAL_HOSTNAME=<your-service>.onrender.com` *(automatically added to `allowed_hosts`)*
- `MCP_ALLOWED_ORIGINS=https://<your-vercel-frontend>.vercel.app`
- Do **not** disable DNS rebinding protection.
