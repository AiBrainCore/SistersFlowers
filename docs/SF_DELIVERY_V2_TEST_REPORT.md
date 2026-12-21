# Delivery Engine V2 test report

## Unit

- Pricing boundaries: 4,999 m, 5,000 m, 5,001 m, 6,000 m, 10,000 m, 50,000 m
- Thresholds: 999,999, 1,000,000, 1,000,001
- Both free-delivery modes
- Pickup, invalid distance, max distance, negative admin values
- VIETMAP response normalization fixtures

## Not run

- Live VIETMAP calls, because the API key was not configured
- Production payment
- Production migration

## Production state

The feature flag remains off unless the environment sets `DELIVERY_ENGINE_V2_ENABLED=true`. This branch does not change the live zone checkout by itself.
