-- Keep pending payment requests consistent with the current order state.
CREATE FUNCTION sf_payment_intent_current(o "Order", p "PaymentIntent") RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  total integer := greatest(0, o."deliveryTotal");
  required integer := least(greatest(0, o."deliveryTotal"), greatest(0, o."depositRequired"));
  received integer;
  balance integer;
BEGIN
  IF o."status" = 'cancelled' OR o."paymentStatus" IN ('paid', 'refunded', 'expired') THEN
    RETURN false;
  END IF;
  IF o.source = 'studio' THEN
    IF o."paymentStatus" = 'cod' OR total <= 0 THEN RETURN false; END IF;
    received := CASE WHEN o."paymentStatus" = 'deposit'
      THEN greatest(0, CASE WHEN o."depositAmount" <> 0 THEN o."depositAmount" ELSE o."deliveryTotal" END)
      ELSE 0 END;
    IF p."sellerId" IS NOT NULL AND o."sellerId" IS NOT NULL AND p."sellerId" <> o."sellerId" THEN
      RETURN false;
    END IF;
    IF required > 0 AND received < required THEN
      IF p.purpose = (CASE WHEN required >= total THEN 'full' ELSE 'deposit' END) AND p.amount = required THEN
        RETURN true;
      END IF;
      balance := total - required;
    ELSE
      balance := total - received;
    END IF;
    IF required <= 0 AND received <= 0 THEN
      RETURN p.purpose = 'full' AND p.amount = total;
    END IF;
    RETURN balance > 0 AND coalesce(nullif(o."balanceMethod", ''), 'vietqr') = 'vietqr'
      AND p.purpose = (CASE WHEN required > 0 THEN 'balance' ELSE 'full' END)
      AND p.amount = balance;
  END IF;
  IF o."paymentStatus" = 'cod' THEN RETURN false; END IF;
  RETURN true;
END $$;

CREATE FUNCTION sf_guard_payment_intent() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE o "Order";
BEGIN
  IF NEW.status <> 'pending' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'pending'
     AND NEW.amount = OLD.amount AND NEW.purpose = OLD.purpose AND NEW."orderId" = OLD."orderId" THEN
    RETURN NEW;
  END IF;

  SELECT * INTO o FROM "Order" WHERE id = NEW."orderId" FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'payment_order_not_found'; END IF;
  IF NOT sf_payment_intent_current(o, NEW) THEN
    RAISE EXCEPTION 'payment_intent_not_current';
  END IF;
  IF NEW."expiresAt" IS NOT NULL AND NEW."expiresAt" <= (clock_timestamp() AT TIME ZONE 'UTC') THEN
    RAISE EXCEPTION 'payment_intent_expired';
  END IF;
  IF o.source = 'studio' AND EXISTS (
    SELECT 1 FROM "PaymentIntent" p
    WHERE p."orderId" = NEW."orderId" AND p.status = 'pending'
      AND p.purpose = NEW.purpose AND p.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'payment_intent_duplicate';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "PaymentIntent_guard_current"
BEFORE INSERT OR UPDATE ON "PaymentIntent"
FOR EACH ROW EXECUTE FUNCTION sf_guard_payment_intent();

CREATE FUNCTION sf_close_obsolete_payment_intents() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE "PaymentIntent" p
     SET status = 'cancelled', "updatedAt" = (clock_timestamp() AT TIME ZONE 'UTC')
   WHERE p."orderId" = NEW.id AND p.status = 'pending'
     AND NOT sf_payment_intent_current(NEW, p);
  RETURN NEW;
END $$;

CREATE TRIGGER "Order_close_obsolete_payment_intents"
AFTER UPDATE OF status, "paymentStatus", "depositAmount", "depositRequired", "deliveryTotal", "balanceMethod", "sellerId"
ON "Order"
FOR EACH ROW EXECUTE FUNCTION sf_close_obsolete_payment_intents();

-- Close only obsolete pending requests. Paid requests and payment records are untouched.
UPDATE "PaymentIntent" p
   SET status = 'cancelled', "updatedAt" = (clock_timestamp() AT TIME ZONE 'UTC')
  FROM "Order" o
 WHERE o.id = p."orderId" AND p.status = 'pending'
   AND NOT sf_payment_intent_current(o, p);

-- Preserve every order that has financial or handover history.
CREATE FUNCTION sf_order_has_financial_history(order_id text) RETURNS boolean
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE o "Order";
BEGIN
  SELECT * INTO o FROM "Order" WHERE id = order_id;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN o."depositAmount" > 0
    OR o."paymentStatus" IN ('paid', 'deposit', 'refunded', 'cod')
    OR o.status IN ('delivered', 'completed')
    OR EXISTS (SELECT 1 FROM "OrderPayment" WHERE "orderId" = order_id)
    OR EXISTS (SELECT 1 FROM "OrderFinanceEvent" WHERE "orderId" = order_id)
    OR EXISTS (SELECT 1 FROM "Invoice" WHERE "orderId" = order_id)
    OR EXISTS (SELECT 1 FROM "PaymentIntent" WHERE "orderId" = order_id AND status = 'paid')
    OR EXISTS (SELECT 1 FROM "OrderStatusHistory" WHERE "orderId" = order_id AND "toStatus" IN ('delivered', 'completed'));
END $$;

CREATE FUNCTION sf_prevent_financial_order_delete() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF sf_order_has_financial_history(OLD.id) THEN
    RAISE EXCEPTION 'order_financial_history';
  END IF;
  RETURN OLD;
END $$;

CREATE TRIGGER "Order_prevent_financial_delete"
BEFORE DELETE ON "Order"
FOR EACH ROW EXECUTE FUNCTION sf_prevent_financial_order_delete();

-- Serialize insertion of financial child records with deletion of their order.
CREATE FUNCTION sf_lock_order_for_financial_record() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM "Order" WHERE id = NEW."orderId" FOR KEY SHARE;
  RETURN NEW;
END $$;

CREATE TRIGGER "OrderPayment_lock_order"
BEFORE INSERT ON "OrderPayment"
FOR EACH ROW EXECUTE FUNCTION sf_lock_order_for_financial_record();

CREATE FUNCTION sf_prevent_financial_record_delete() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'order_financial_history';
END $$;

CREATE TRIGGER "OrderPayment_prevent_delete"
BEFORE DELETE ON "OrderPayment"
FOR EACH ROW EXECUTE FUNCTION sf_prevent_financial_record_delete();

CREATE TRIGGER "OrderFinanceEvent_prevent_delete"
BEFORE DELETE ON "OrderFinanceEvent"
FOR EACH ROW EXECUTE FUNCTION sf_prevent_financial_record_delete();

ALTER TABLE "OrderFinanceEvent" DROP CONSTRAINT "OrderFinanceEvent_orderId_fkey";
ALTER TABLE "OrderFinanceEvent" ADD CONSTRAINT "OrderFinanceEvent_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderPayment" DROP CONSTRAINT "OrderPayment_orderId_fkey";
ALTER TABLE "OrderPayment" ADD CONSTRAINT "OrderPayment_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
