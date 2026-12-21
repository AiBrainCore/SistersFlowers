# Delivery Engine V2 pricing

Default proposal, not activated in production:

- Base distance: 5,000 m
- Base fee: 30,000 VND
- Extra km: 5,000 VND, preliminary
- Free threshold: 1,000,000 VND of flowers after discounts
- Free distance: 5,000 m
- Default mode: `FREE_BASE_DISTANCE`
- Rounding: 1,000 VND
- Pickup: 0

`FREE_BASE_DISTANCE`: at or above the threshold, the first base distance is free and extra metres are charged.

`FREE_WITHIN_RADIUS`: at or above the threshold, delivery is free only inside the free distance. Outside it, the normal fee applies.

The extra fee uses metres: `(distanceMeters - baseDistanceMeters) * additionalKmFeeVnd / 1000`, then the final fee is rounded to the configured step.

The 5,000 VND extra-km fee and the maximum distance still need owner confirmation.
