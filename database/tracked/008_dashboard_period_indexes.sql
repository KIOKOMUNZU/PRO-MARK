CREATE INDEX IF NOT EXISTS idx_attendance_dashboard_period
  ON attendance_records(school_id,academic_year_id,term_id,attendance_date DESC,class_id);

CREATE INDEX IF NOT EXISTS idx_school_fee_charges_dashboard_period
  ON school_fee_charges(school_id,academic_year_id,term_id)
  WHERE voided_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_school_fee_payments_dashboard_period
  ON school_fee_payments(school_id,academic_year_id,term_id,payment_date DESC,created_at DESC)
  WHERE status='CONFIRMED';

CREATE INDEX IF NOT EXISTS idx_school_finance_adjustments_dashboard_period
  ON school_finance_adjustments(school_id,academic_year_id,term_id,direction)
  WHERE status='APPROVED';
