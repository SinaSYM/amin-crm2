BEGIN;
ALTER TABLE "Lead" ADD COLUMN phone_key TEXT,
 ADD COLUMN occupation TEXT NOT NULL DEFAULT '',
 ADD COLUMN business_module TEXT NOT NULL DEFAULT '',
 ADD COLUMN workshop TEXT NOT NULL DEFAULT '',
 ADD COLUMN workshop_stage TEXT NOT NULL DEFAULT 'NEW';

CREATE FUNCTION crm_phone_key(value text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT regexp_replace(regexp_replace(translate(value, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'),
 '[^0-9]', '', 'g'), '^(0098|98)?(9[0-9]{9})$', '0\2')
$$;
CREATE FUNCTION crm_set_phone_key() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.phone_key := crm_phone_key(NEW.phone_number);
 RETURN NEW;
END;
$$;
CREATE TRIGGER crm_lead_key BEFORE INSERT OR UPDATE OF phone_number, phone_key ON "Lead"
 FOR EACH ROW EXECUTE FUNCTION crm_set_phone_key();
UPDATE "Lead" SET phone_key = crm_phone_key(phone_number);
-- Abort the entire migration on legacy collisions. Never merge or delete rows.
CREATE UNIQUE INDEX "Lead_phone_key_key" ON "Lead"(phone_key);
COMMIT;
