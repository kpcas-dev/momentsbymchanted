-- Links each payment to its storage object so approved turnover can delete the proof image.
alter table public.payments add column if not exists proof_of_payment_path text;

-- The project already uses the Photoproofs bucket. Keep it public only if receipt reviewers need direct image URLs.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png']
where id = 'Photoproofs';
