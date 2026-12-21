# Delivery Engine V2 architecture

`DELIVERY_ENGINE_V2_ENABLED` defaults to false. While it is false, checkout, cart, and the public delivery page keep the current zone flow.

When the flag is true:

1. The browser calls Sisters Flowers routes only.
2. Those routes call VIETMAP from the server with `VIETMAP_API_KEY`.
3. `priceDelivery` calculates the fee from metres and the flower subtotal.
4. The server signs a quote. Checkout submits the quote token, not a trusted fee.
5. `submitOrderAction` verifies the quote, recalculates the fee, and stores the snapshot on the order.

VIETMAP responses are normalized in `src/lib/delivery-engine/vietmap.ts`. Pricing does not read VIETMAP field names.

Branch coordinates must be confirmed in admin before a quote can be created. City centres are not used.
