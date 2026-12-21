# Delivery Engine V2 activation checklist

Do not turn the flag on until all of these are done:

1. Owner confirms the extra-kilometre fee.
2. Owner confirms the maximum delivery distance, or confirms that there is no automatic cap.
3. Both studio coordinates are confirmed in admin.
4. A production VIETMAP key is set on the server, not the trial key.
5. Real address tests pass in Da Nang and Da Lat.
6. Checkout payment totals are checked in a safe test environment.
7. All five locales are checked.
8. Owner gives permission to set `DELIVERY_ENGINE_V2_ENABLED=true`.

## Rollback

Set `DELIVERY_ENGINE_V2_ENABLED=false` and restart the app. Zone checkout returns. Historical orders keep their stored fees. Do not reverse the additive migration.
