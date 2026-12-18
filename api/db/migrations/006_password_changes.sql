-- Owners can change their password from the app. Changing it ends every
-- session opened before the change (a lost or shared phone is logged out):
-- a token issued before password_changed_at is refused.
ALTER TABLE users ADD COLUMN password_changed_at timestamptz;
