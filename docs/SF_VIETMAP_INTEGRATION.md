# VIETMAP integration

Server-only key: `VIETMAP_API_KEY`.

Endpoints used:

- `GET https://maps.vietmap.vn/api/autocomplete/v4`
- `GET https://maps.vietmap.vn/api/place/v4`
- `GET https://maps.vietmap.vn/api/reverse/v4`
- `GET https://maps.vietmap.vn/api/route/v4` with `vehicle=motorcycle` and `point=lat,lng`

Route distance is read from `paths[0].distance` in metres.

App routes:

- `POST /api/delivery/autocomplete`
- `POST /api/delivery/quote`
- `POST /api/delivery/reprice`
- `GET /api/delivery/policy`

The browser never receives the API key. Logs record the path, not the query string.

If the key is missing, quote and search return `map_not_configured`. No distance is invented.
