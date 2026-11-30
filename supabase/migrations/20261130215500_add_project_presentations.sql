alter table sigaida.projects
  add column google_slides_url text,
  add column presentation_pdf_id uuid;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-presentations', 'project-presentations', false, 4194304, array['application/pdf']);
