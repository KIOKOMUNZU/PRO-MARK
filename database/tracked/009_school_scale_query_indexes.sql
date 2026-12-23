CREATE INDEX IF NOT EXISTS idx_learners_school_class_name
  ON learners(
    school_id,
    class_id,
    (lower(concat_ws(' ',first_name,middle_name,last_name))),
    id
  );

CREATE INDEX IF NOT EXISTS idx_school_fee_allocations_school_charge_payment
  ON school_fee_payment_allocations(school_id,charge_id,payment_id);
