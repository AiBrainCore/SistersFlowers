import {
  googleCustomerReviewsOptInScript,
  type GoogleCustomerReviewsOptIn,
} from "@/lib/google-customer-reviews";

/** Server-rendered so the confirmation page source contains the opt-in module. */
export function GoogleCustomerReviewsOptIn({
  optIn,
}: {
  optIn: GoogleCustomerReviewsOptIn;
}) {
  return (
    <>
      <script
        dangerouslySetInnerHTML={{ __html: googleCustomerReviewsOptInScript(optIn) }}
      />
      <script
        src="https://apis.google.com/js/platform.js?onload=renderOptIn"
        async
        defer
      />
    </>
  );
}
