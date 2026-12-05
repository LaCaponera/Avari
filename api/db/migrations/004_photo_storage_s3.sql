-- Photos move from Cloudinary (not available in Nicaragua) to any
-- S3-compatible bucket (Neon Object Storage today). The API now makes the
-- 4:5 sizes itself, so a photo's key is a folder: items/<uuid>/{card,large,
-- instagram,original}.jpg. No garment ever used Cloudinary in production.
ALTER TABLE photos DROP CONSTRAINT photos_provider_check;
ALTER TABLE photos ADD CONSTRAINT photos_provider_check CHECK (provider IN ('s3', 'local', 'sample', 'placeholder'));
