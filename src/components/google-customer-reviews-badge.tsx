import { googleCustomerReviewsBadgeScript } from "@/lib/google-customer-reviews";

/** Optional store widget. Google shows "Rating not available" until a store rating exists. */
export function GoogleCustomerReviewsBadge() {
  return (
    <>
      <script
        id="merchantWidgetScript"
        src="https://www.gstatic.com/shopping/merchant/merchantwidget.js"
        defer
      />
      <script dangerouslySetInnerHTML={{ __html: googleCustomerReviewsBadgeScript() }} />
    </>
  );
}
