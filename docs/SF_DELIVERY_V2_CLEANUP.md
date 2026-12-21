# Delivery V2 cleanup

## Removed from the V2 customer path when the flag is on

- Zone cards on checkout
- Manual kilometre choice
- Old public fee band table

## Kept

- `DeliveryZone` model and rows, for rollback and history
- Legacy zone checkout while the flag is off
- Historical order fees and zones
- `DeliveryBooking`

## Later removal

After the owner confirms V2 in production, remove the unused zone checkout path in a separate change.
