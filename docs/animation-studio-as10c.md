# Animation Studio AS-10C

Paid fal.ai generation stays disabled. This stage prepares the paid path without sending a real provider request.

Private reference images are handed to the provider through a short-lived HTTPS delivery grant, or through a provider upload when a test transport supplies one. The grant checks approval, private visibility, reference role, mime type, and SHA-256. Grants expire after five minutes and are revoked after finalization. Internal `private-asset:` identifiers are rejected.

Finalization uses the provider result bound to the stored request id. Caller-supplied result URLs and costs are ignored. Verified cost is captured in full, including an overrun above the reservation, and an overrun is marked `cost_overrun`. A second finalization is rejected while the first is in progress.

An ambiguous submission without a provider request id stays ambiguous and keeps its budget hold until lookup finds the request or confirms it was never accepted. A webhook event id reused with a different payload is rejected.
